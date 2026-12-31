# Byte Heist

**A robbery inside a computer, one letter at a time.** A 2D pixel art game about real memory bugs, on the stack and on the heap: rob the program, defend it, investigate it or fix it.

**[Play it in your browser](https://pablo7843.github.io/byte-heist/)** · [Español](README.es.md)

![The Trojan horse mission from the developer's point of view](docs/trojan.jpg)

A doorman writes down visitors' names without counting the letters. The tower is his memory: every floor is four bytes of the stack. Whatever the visitor wrote is painted red, and when the red reaches the return note, the doorman works for someone else.

**Nothing is scripted.** Under the game there is a RISC-V processor, written in Rust, running a C program compiled with Clang. The missions do not know who wins: they run the attack and look.

## Four sides

| Side | What you do |
| --- | --- |
| **Attack** (13 missions) | Write the letter that opens the vault: change a neighbouring variable, hijack the return address, inject code, leak the canary, leak an address, chain pieces of the program (ROP), use memory that was already freed, make a server read out its own secrets |
| **Defence** (6) | Spend a few coins on a canary, non-executable memory (NX), random addresses (ASLR), a quarantine for freed memory, a new password or fixing the bug, without losing customers |
| **Analysis** (5) | Rewind a recording, find the exact moment it went wrong and tell a crash from an attack |
| **Code** (4) | Three fixes that compile. Only one holds |

There is also a lab with no rules.

## Beating every defence at once

![The big heist: canary, NX and ASLR on, and the vault open](docs/heist.jpg)

A second doorman repeats your name aloud and never closes the text with a zero. If the name fills the gap, he keeps reading what comes after it:

1. 17 letters cover the canary's first zero, and he reads out the canary.
2. 24 letters reach the return address, and he reads it out. One real address is enough to work out all the others.
3. The last letter puts the canary back as it was, jumps to the end of `turn_key()` and, from there, to the vault. No code is injected.

The canary, NX and ASLR all stay on and all do their job. The attacker's addresses are worked out only from the bytes the program has said, and they change every night.

## A key nobody threw away

![Two ghosts: the doorman opens a locker with an old key](docs/ghosts.jpg)

The third doorman does count the letters. He runs a cloakroom, the program's heap: four lockers that are lent and given back. When you leave, he clears your locker but keeps the key, a dangling pointer. If something else is stored there, he will trust it as if it were still your card.

- With the old key to a note, he reads aloud an address from inside the program.
- With the old key to a card, he calls whatever number a note has put there.

No letter is ever written out of place, so the canary has nothing to watch. Freeing twice also corrupts the list of free lockers, and that is not scripted either.

## A small Heartbleed

![Are you still there?: the doorman reads on into the next lockers](docs/bleed.jpg)

The fourth program copies a real bug: Heartbleed, [CVE-2014-0160](https://nvd.nist.gov/vuln/detail/CVE-2014-0160). To prove he is still awake, the doorman repeats what you say. You tell him how many letters there are, and he believes you: ask for `40:A` and he reads your letter, another guest's card and the vault's password.

- Nothing is written and nothing jumps, so the canary, NX and ASLR never notice.
- The good fix does what [OpenSSL's](https://github.com/openssl/openssl/commit/96db9023b881d7cd9f379b0c154650d6c108e9a3) did: if the message claims more than what arrived, discard it in silence.
- Patching is not enough. A password that got out yesterday still opens the vault until someone changes it.

It is a replica of the mistake, not of the protocol: there is no TLS, the length takes one byte instead of two, and the secrets sit right next to the message. In a real server, an attacker had to ask many times and see what came out.

## Four points of view

The same instant can be seen as a **game**, as an **attacker** (offsets, addresses, registers), as an **analyst** (alerts, CWE, a report you can copy) or as a **developer** (the C line and the assembly being run). You can switch at any time, and move back and forth one instruction at a time.

## What is real and what is not

- Real: RV32IM instructions, Clang's stack layout and stack protector, page permissions, position-independent code moved by ASLR.
- Simplified: one process, 4 KB pages for everything, four system calls of its own and no libc. ASLR is weaker than in a real system. Nights with a line break inside a secret are drawn again, and with the doorman who talks so are those with a zero in the middle: a real attack would sometimes have to retry. A 32-bit RISC-V is easier to read than x86-64, but offsets and instructions differ there.
- The heap is a small allocator with one size of block, no metadata checks and a quarantine that can be switched on. It lives in the same page as the global variables, so ASLR moves it together with the program: in a real system they move separately. Real allocators have more sizes and more checks.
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
| `programs/` | The four vulnerable C programs and their 44 builds |
| `core/` | The processor, in Rust compiled to WebAssembly (no dependencies) |
| `src/machine.ts` | Runs a program and finds the moments that matter |
| `src/missions.ts` | The twenty-eight missions |
| `src/scene.ts` | The tower and the cloakroom, on a canvas |
| `src/lenses.ts` | The four points of view |

Going back in time is running again from the start: the machine is deterministic and a run takes less than a frame.

## Roadmap

1. ~~Stack overflow, three defences, four points of view~~
2. ~~Beating the defences: leaking an address and chaining pieces of the program (ROP)~~
3. ~~Heap: using memory that was already freed~~
4. ~~A small replica of a real, known vulnerability (Heartbleed)~~

MIT licence. The `PC Sec Head` font is under the [SIL Open Font License](src/fonts/pcsec-head-OFL.txt).

## Author

Made by **Pablo Climent**, full-stack developer specialised in cybersecurity. More projects in [my portfolio](https://pcliment.is-a.dev/en/) · [LinkedIn](https://www.linkedin.com/in/pabloclimentsanfelix) · [GitHub](https://github.com/pablo7843)
