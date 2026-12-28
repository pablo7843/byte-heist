# Canario

**A robbery inside a computer, one letter at a time.** A 2D pixel art game about a real stack overflow: rob the program, defend it, investigate it or fix it.

[Español](README.es.md)

![The Trojan horse mission from the developer's point of view](docs/trojan.jpg)

A doorman writes down visitors' names without counting the letters. The tower is his memory: every floor is four bytes of the stack. Whatever the visitor wrote is painted red, and when the red reaches the return note, the doorman works for someone else.

**Nothing is scripted.** Under the game there is a RISC-V processor, written in Rust, running a C program compiled with Clang. The missions do not know who wins: they run the attack and look.

## Four sides

| Side | What you do |
| --- | --- |
| **Attack** (4 missions) | Write the letter that opens the vault: change a neighbouring variable, hijack the return address, inject code |
| **Defence** (3) | Spend a few coins on a canary, non-executable memory (NX), random addresses (ASLR) or fixing the bug, without losing customers |
| **Analysis** (2) | Rewind a recording, find the exact moment it went wrong and tell a crash from an attack |
| **Code** (1) | Three fixes that compile. Only one holds |

There is also a lab with no rules.

## Four points of view

The same instant can be seen as a **game**, as an **attacker** (offsets, addresses, registers), as an **analyst** (alerts, CWE, a report you can copy) or as a **developer** (the C line and the assembly being run). You can switch at any time, and move back and forth one instruction at a time.

## What is real and what is not

- Real: RV32IM instructions, Clang's stack layout and stack protector, page permissions, position-independent code moved by ASLR.
- Simplified: one process, 4 KB pages for everything, four system calls of its own and no libc. ASLR is weaker than in a real system. A 32-bit RISC-V is easier to read than x86-64, but offsets and instructions differ there.
- Following the red bytes is an approximation: shifts and comparisons mark the whole result, and decisions taken because of the input are not followed.

Everything happens inside the page. There is no server and nothing is sent anywhere.

## Run it

Node 22.18 or later:

```sh
npm install
npm run dev
```

The compiled core and programs are in the repository. To rebuild them:

```sh
npm run core                                  # Rust with the wasm32-unknown-unknown target
pip install -r programs/requirements.txt
python programs/build.py                      # Clang, through the ziglang package
```

## Tests

```sh
npm test                 # attacks against every defence, and that every mission has the solution it teaches
cd core && cargo test    # the processor
```

## How it is built

| | |
| --- | --- |
| `programs/` | The vulnerable C program and its 16 builds |
| `core/` | The processor, in Rust compiled to WebAssembly (no dependencies) |
| `src/machine.ts` | Runs a program and finds the moments that matter |
| `src/missions.ts` | The ten missions |
| `src/scene.ts` | The tower, on a canvas |
| `src/lenses.ts` | The four points of view |

Going back in time is running again from the start: the machine is deterministic and a run takes less than a frame.

## Roadmap

1. ~~Stack overflow, three defences, four points of view~~
2. Beating the defences: leaking an address and chaining pieces of the program (ROP)
3. Heap: using memory that was already freed
4. A small replica of a real, known vulnerability

MIT licence. The `PC Sec Head` font is under the [SIL Open Font License](src/fonts/pcsec-head-OFL.txt).
