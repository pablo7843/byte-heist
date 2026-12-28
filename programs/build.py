"""Compiles every version of the program for RISC-V and packs them into src/programs.json.

Only needed when the C code changes:  pip install -r programs/requirements.txt && python programs/build.py
"""
import base64, itertools, json, pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from elftools.elf.elffile import ELFFile

HERE = pathlib.Path(__file__).parent
ZIG = [sys.executable, "-m", "ziglang"]
FLAGS = ("--target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -mcmodel=medany -mno-relax -O1 -g "
         "-fno-omit-frame-pointer -fno-inline -fno-builtin -ffreestanding -Wall -Werror").split()


def run(*args):
    subprocess.run([*ZIG, *map(str, args)], check=True)


def lines(elf):
    """Address -> [file, line], only where the line changes."""
    table = {}
    dwarf = elf.get_dwarf_info()
    for unit in dwarf.iter_CUs():
        program = dwarf.line_program_for_CU(unit)
        files = program["file_entry"]
        base = 0 if program["version"] >= 5 else 1
        for entry in program.get_entries():
            state = entry.state
            if state and not state.end_sequence and state.line:
                name = files[state.file - base].name.decode()
                table[state.address] = [pathlib.PurePath(name).name, state.line]
    return sorted([address, *where] for address, where in table.items())


# Name -> C file, which functions get a canary, and what is switched on in the file and in rt.c.
# "strong" protects only the functions that keep arrays, as Linux distributions do.
PROGRAMS = {
    "door": ("door.c", "all", [], []), "vip": ("door.c", "all", ["-DVIP"], []),
    "echo": ("echo.c", "strong", [], []), "safe": ("echo.c", "strong", [], ["-DKEY"]),
    # Nothing in the cloakroom keeps an array on the stack: a canary would change nothing, so there is one build.
    "desk": ("desk.c", None, ["-DVIP"], ["-DHEAP"]), "bell": ("desk.c", None, [], ["-DHEAP"]),
    "pulse": ("pulse.c", None, [], ["-DHEAP"]),
}
DATA = {"__stack_chk_guard", "guest", "note", "heap", "quarantine", "word", "password"}


def build(tmp, program, canary, patch):
    key = f"{program}-{'canary' if canary else 'plain'}-{patch}"
    file, guarded, extra, library = PROGRAMS[program]
    out = pathlib.Path(tmp) / key
    guard = [f"-fstack-protector-{guarded}"] if canary else []
    run("clang", "-c", *FLAGS, *guard, f"-DPATCH={patch}", *extra, HERE / file, "-o", f"{out}.d.o")
    run("clang", "-c", *FLAGS, *library, HERE / "rt.c", "-o", f"{out}.r.o")
    run("ld.lld", "-m", "elf32lriscv", "--no-relax", "-T", HERE / "link.ld", f"{out}.d.o", f"{out}.r.o", "-o", f"{out}.elf")
    with open(f"{out}.elf", "rb") as file:
        elf = ELFFile(file)
        section = lambda name: elf.get_section_by_name(name)
        symbols = {s.name: s["st_value"] for s in section(".symtab").iter_symbols()
                   if s["st_info"]["type"] == "STT_FUNC" or s.name in DATA}
        return key, {
            "text": base64.b64encode(section(".text").data()).decode(),
            "data": base64.b64encode(section(".data").data()).decode(),
            "symbols": dict(sorted(symbols.items(), key=lambda s: s[1])),
            "lines": lines(elf),
        }


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor() as pool:
        built = dict(pool.map(lambda v: build(tmp, *v), [(p, c, n) for p, c, n in itertools.product(PROGRAMS, [0, 1], range(4)) if PROGRAMS[p][1] or not c]))
    sources = {name: (HERE / name).read_text(encoding="utf-8") for name in ("door.c", "echo.c", "desk.c", "pulse.c")}
    target = HERE.parent / "src" / "programs.json"
    target.write_text(json.dumps({"sources": sources, "builds": built}, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(len(built), "programs,", target.stat().st_size, "bytes")
