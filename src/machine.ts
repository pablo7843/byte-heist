// Runs a program on the Rust core and turns the raw trace into things people can talk about:
// which part of the stack is what, and the moments that matter.
import programs from './programs.json' with { type: 'json' };

/** `echo` and `safe` talk: they read several letters and repeat each one aloud. `safe` also needs its key turned first. */
export type Program = 'door' | 'vip' | 'echo' | 'safe' | 'desk' | 'bell' | 'pulse';
/** The replica of Heartbleed: he repeats as many letters as he is told, whether they came or not. */
export const bleeds = (p: Program) => p === 'pulse';
/** The cloakroom: the action is on the heap. The first character of each letter is an order. In `bell` the card keeps a function pointer; in `desk`, whether the guest is a VIP. */
export const heaps = (p: Program) => p === 'desk' || p === 'bell' || bleeds(p);
export const talks = (p: Program) => p === 'echo' || p === 'safe' || heaps(p);
/** 0 is the program as written and 1 the good fix. What 2 and 3 do depends on the program: see its C file. */
export type Patch = 0 | 1 | 2 | 3;
export interface Defences { canary: boolean; nx: boolean; aslr: boolean; patch: Patch; /** Quarantine: freed memory is not reused at once. Only the cloakroom has a heap. */ late?: boolean; /** The password was changed today: the one from yesterday is useless. Only `pulse` has one. */ rotate?: boolean }
/** In a program that talks, every letter in `input` ends with a line break, and the last one is still to be written. */
export interface Setup extends Defences { program: Program; input: string; seed?: number; /** The attacker already knows tonight's addresses or, in `pulse`, yesterday's password. */ leaked?: boolean }

export const OUTCOMES = ['running', 'exit', 'vault', 'alarm', 'badjump', 'noexec', 'badaccess', 'illegal', 'toolong', 'waiting'] as const;
export type Outcome = (typeof OUTCOMES)[number];
export type SlotKind = 'name' | 'vip' | 'canary' | 'saved' | 'return' | 'other' | 'locker' | 'guest' | 'note' | 'word' | 'free';
export interface Slot { kind: SlotKind; addr: number }
export type EventKind = 'start' | 'enter' | 'write' | 'overflow' | 'vip' | 'canary' | 'saved' | 'return' | 'greet' | 'hijack' | 'inject' | 'ask' | 'echo' | 'leak' | 'forged' | 'chain' | 'key' | 'alloc' | 'reuse' | 'free' | 'double' | 'dangling' | 'stale' | 'overread' | 'login' | Exclude<Outcome, 'running'>;
/** `step` is how many instructions have run when it has just happened. */
export interface Event { step: number; kind: EventKind; /** Byte of the current letter, or number of the locker, counting from 1. */ byte?: number; addr?: number; /** What was given away, or whose locker it is. */ secret?: SlotKind }
export interface Symbols { read_name: number; greet: number; open_vault: number; print: number; [name: string]: number }

export interface Run {
  setup: Setup; steps: number; outcome: Outcome; trace: Uint32Array;
  base: number; stackTop: number; guard: number; buffer: number;
  slots: Slot[]; events: Event[]; bytes: Uint8Array; symbols: Symbols; /** At the end of the recording, and at any earlier step. */
  known: Known; knownAt: (step: number) => Known; said: Said[];
}
export interface Moment { regs: Uint32Array; pc: number; regOrigin: Uint32Array; stack: Uint8Array; origin: Uint16Array; data: Uint8Array; dataOrigin: Uint16Array }
export interface Addresses { vault: number; buffer: number; /** The end of turn_key(), past its first instructions: a piece that does one job and returns. */ key: number; canary: number; /** The vault's password, if it is known. */ word: string }
/** What the attacker believes, and which parts are true tonight. */
export interface Known extends Addresses { sure: { canary: boolean; code: boolean; stack: boolean; word: boolean } }
/** A character the program said. It is secret if it came from the stack and the visitor had not written it. */
export interface Said { step: number; byte: number; addr: number; secret: boolean }

const FLAG = { STORE: 1 << 8, EXEC: 1 << 9, JUMP: 1 << 10, OUTPUT: 1 << 11, INPUT: 1 << 12 };
const STACK_SIZE = 0x1000, LIMIT = 40000, BASE = 0x10000, STACK_TOP = 0x7ffff000;
export const NAME_SIZE = 16, MAX_INPUT = 160, LOCKERS = 4, LOCKER = 16;
export const maxLetters = (p: Program) => bleeds(p) ? 5 : heaps(p) ? 12 : 8;
const files: Record<string, string[]> = Object.fromEntries(Object.entries(programs.sources).map(([name, text]) => [name, text.trimEnd().split('\n')]));
export const fileOf = (p: Program) => bleeds(p) ? 'pulse.c' : heaps(p) ? 'desk.c' : talks(p) ? 'echo.c' : 'door.c';
export const source = (p: Program) => files[fileOf(p)];

interface Core {
  memory: WebAssembly.Memory;
  inbox(len: number): number;
  boot(text: number, data: number, base: number, top: number, nx: number, guardAt: number, guard: number, limit: number): number;
  outcome(): number; trace(): number; seek(step: number): number; stack_bytes(): number; stack_origins(): number; data_bytes(): number; data_origins(): number;
}
let core: Core;
export async function load(wasm: BufferSource) {
  core = (await WebAssembly.instantiate(wasm)).instance.exports as unknown as Core;
}

/** Copies out of the core. The pointer comes first: calling into it can grow the memory and replace the buffer. */
const words = (at: number, length: number) => new Uint32Array(core.memory.buffer, at, length).slice();

const decode = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
interface Build { text: Uint8Array; data: Uint8Array; symbols: Symbols; lines: [number, string, number][] }
const cache = new Map<string, Build>();
export function build(s: Pick<Setup, 'program' | 'canary' | 'patch'>): Build {
  const key = `${s.program}-${s.canary && !heaps(s.program) ? 'canary' : 'plain'}-${s.patch}`;
  let b = cache.get(key);
  if (!b) {
    const raw = (programs.builds as unknown as Record<string, { text: string; data: string; symbols: Symbols; lines: Build['lines'] }>)[key];
    cache.set(key, b = { ...raw, text: decode(raw.text), data: decode(raw.data) });
  }
  return b;
}

/** Small and repeatable: the same seed is always the same night. */
function dice(seed: number) {
  let s = seed | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; };
}

const word = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
/** `li a7, 1000` + `ecall`: the smallest program that asks for the vault to be opened. */
export const INJECTED = [...word(0x3e800893), ...word(0x73)];

/** Text, `\x41` for a raw byte, and {vault} {buffer} {code} {key} {canary} {password} for the pieces an attacker prepares. */
export function encode(text: string, at: Addresses): Uint8Array {
  const out: number[] = [];
  for (const [piece, hex, name] of text.matchAll(/\\x([0-9a-f]{2})|\{(vault|buffer|code|key|canary|password)\}|[^]/giu)) {
    if (hex) out.push(parseInt(hex, 16));
    else if (name?.toLowerCase() === 'password') out.push(...new TextEncoder().encode(at.word || '????????'));
    else if (name) out.push(...(name.toLowerCase() === 'code' ? INJECTED : word(at[name.toLowerCase() as 'vault' | 'buffer' | 'key' | 'canary'])));
    else out.push(...new TextEncoder().encode(piece));
  }
  return Uint8Array.from(out.slice(0, MAX_INPUT));
}

/** The same eight letters all day, unless they are changed. */
const password = (s: Setup, changed = !!s.rotate) => { const random = dice((s.seed ?? 1) ^ (changed ? 0x2b1e : 0x7a5)); return Array.from({ length: 8 }, () => String.fromCharCode(65 + random() % 26)).join(''); };

function boot(s: Setup, bytes: Uint8Array, base: number, stackTop: number, guard: number) {
  const b = build(s), chat = talks(s.program), size = b.text.length + b.data.length + bytes.length + +!chat;
  const box = (at => new Uint8Array(core.memory.buffer, at, size))(core.inbox(size));
  box.set(b.text); box.set(b.data, b.text.length); box.set(bytes, b.text.length + b.data.length); if (!chat) box[size - 1] = 10;
  if (s.late && heaps(s.program)) box[b.text.length + b.symbols.quarantine - 0x1000] = 1;
  if (bleeds(s.program)) box.set(new TextEncoder().encode(password(s)), b.text.length + b.symbols.password - 0x1000);
  let steps = core.boot(b.text.length, b.data.length, base, stackTop, +s.nx, b.symbols.__stack_chk_guard - 0x1000, guard, LIMIT);
  if (!steps) throw new Error('The program does not fit in the machine');
  let trace = words(core.trace(), steps * 4), outcome = OUTCOMES[core.outcome()];
  const enter = heaps(s.program) ? trace.findIndex((_, i) => i % 4 === 1 && (trace[i] & FLAG.INPUT) > 0) >> 2 : stepAt(trace, base + b.symbols.read_name);
  // With no letter left to read, a real process would sleep until the next one: the recording stops there.
  if (chat) for (let i = 0; i < steps; i++) if (trace[i * 4 + 1] & FLAG.INPUT && trace[i * 4 + 3] === 0xffffffff) { steps = i; trace = trace.subarray(0, i * 4); outcome = 'waiting'; }
  return { steps, trace, outcome, enter, buffer: seek(enter).regs[10] };
}

function stepAt(trace: Uint32Array, pc: number) { for (let i = 0; i < trace.length; i += 4) if (trace[i] === pc) return i / 4; return 0; }

/** State after `step` instructions of the last program that ran. */
export function seek(step: number): Moment {
  const view = words(core.seek(step), 65);
  return {
    regs: view.subarray(0, 32), pc: view[32], regOrigin: view.subarray(33),
    stack: new Uint8Array(core.memory.buffer, core.stack_bytes(), STACK_SIZE).slice(),
    origin: new Uint16Array(core.memory.buffer, core.stack_origins(), STACK_SIZE).slice(),
    data: new Uint8Array(core.memory.buffer, core.data_bytes(), 0x1000).slice(),
    dataOrigin: new Uint16Array(core.memory.buffer, core.data_origins(), 0x1000).slice(),
  };
}

const has = (n: number, ...bytes: number[]) => word(n).slice(0, 3).some(x => bytes.includes(x));

export function run(setup: Setup): Run {
  const b = build(setup), random = dice(setup.seed ?? 1), at = b.symbols;
  const key = at.turn_key === undefined ? 0 : at.turn_key + 16;
  const assemble = (bytes: Uint8Array, base: number, stackTop: number, guard: number): Run => {
    const ran = boot(setup, bytes, base, stackTop, guard);
    const r: Run = { setup, ...ran, base, stackTop, guard, slots: [], events: [], said: [], bytes, symbols: at, known: null!, knownAt: null! };
    if (heaps(setup.program)) { r.slots = Array.from({ length: LOCKERS * LOCKER / 4 }, (_, i) => ({ kind: 'locker', addr: base + at.heap + i * 4 })); (bleeds(setup.program) ? findPulseEvents : findHeapEvents)(r, ran.enter); }
    else { r.slots = findSlots(r, ran.enter); findEvents(r, ran.enter); }
    return r;
  };
  /** The two values greet() keeps in its frame: where to go back to, and where main() had its own frame. */
  const study = (base: number, stackTop: number, guard: number) => {
    if (heaps(setup.program)) return { buffer: base + at.heap + 4, ret: base + (at.welcome ?? 0), frame: base + at.heap };
    const r = assemble(new Uint8Array(), base, stackTop, guard), ret = r.slots.find(s => s.kind === 'return')!.addr;
    const stack = new DataView(seek(r.events[1].step).stack.buffer), read = (addr: number) => stack.getUint32(addr - stackTop + STACK_SIZE, true);
    return { buffer: r.buffer, ret: read(ret), frame: read(ret - 4) };
  };

  const bad = talks(setup.program) && !heaps(setup.program) ? [0, 10] : [10];
  let guard: number, base = BASE, stackTop = STACK_TOP, tonight: ReturnType<typeof study>;
  do {
    // Like glibc, the canary's first byte is zero: it stops text functions from reading it out.
    guard = (random() & 0xffffff00) >>> 0;
    if (setup.aslr) { base = BASE + ((random() % 255) + 1) * 0x1000; stackTop = STACK_TOP - ((random() % 0xffff) + 1) * 16; }
    tonight = study(base, stackTop, guard);
    // A line break inside a secret would cut the letter and, where he talks, a zero would cut the answer: those nights are drawn again.
  } while (has(guard >>> 8, ...bad) || setup.aslr && (has(tonight.ret, ...bad) || has(tonight.frame, ...bad) || has(tonight.buffer, 10) || has(base + at.open_vault, 10) || has(base + key, 10)));

  // What the attacker knows comes from studying a copy of the program at home, without ASLR, and from what this one says aloud.
  const home = study(BASE, STACK_TOP, guard);
  /** The same visit to the cloakroom at home: whatever is said there differently tonight is an address, and tells how far everything moved. */
  let twin: Run | null = null;
  const learn = (r: Run | null, step = Infinity): Known => {
    const free = !setup.aslr || !!setup.leaked, sure = { canary: false, code: free, stack: free, word: false };
    if (bleeds(setup.program)) {
      const at0 = base + at.heap + 2 * LOCKER, word = [0, 1, 2, 3, 4, 5, 6, 7].map(i => r?.said.find(c => c.secret && c.addr === at0 + i && c.step <= step)?.byte);
      sure.word = word.every(b => b !== undefined);
      return { vault: BASE + at.open_vault, key: 0, buffer: home.buffer, canary: 0, word: sure.word ? String.fromCharCode(...word as number[]) : setup.leaked ? password(setup, false) : '', sure };
    }
    const heard = (addr: number, bytes: number[]) => bytes.reduce<number | null>((n, i) => {
      const c = r!.said.find(c => c.secret && c.addr === addr + i && c.step <= step); return n === null || !c ? null : n + c.byte * 2 ** (8 * i);
    }, 0);
    let code = free ? base - BASE : 0, stack = free ? stackTop - STACK_TOP : 0, canary = 0;
    if (r && twin) {
      r.said.forEach((c, i) => {
        const spoken = [0, 1, 2, 3].map(j => r.said[i + j]), away = twin!.said.slice(i, i + 4);
        if (!spoken.every((x, j) => x?.secret && x.step <= step && x.addr === c.addr + j) || (c.addr - r.slots[0].addr) % LOCKER) return;
        const read = (s: Said[]) => s.reduce((n, x, j) => n + x.byte * 2 ** (8 * j), 0);
        if (read(away) > BASE) { code = read(spoken) - read(away); sure.code = true; }
      });
    } else if (r && !heaps(setup.program)) {
      const guarded = r.slots.find(s => s.kind === 'canary'), ret = r.slots.find(s => s.kind === 'return')!.addr;
      const c = guarded ? heard(guarded.addr, [1, 2, 3]) : null, f = heard(ret - 4, [0, 1, 2, 3]), h = heard(ret, [0, 1, 2]);
      if (c !== null) { canary = c; sure.canary = true; }
      if (f !== null) { stack = f - home.frame; sure.stack = true; }
      if (h !== null) { code = h - home.ret; sure.code = true; }
    }
    if (heaps(setup.program)) { stack = code; sure.stack = sure.code; }
    return { vault: BASE + code + at.open_vault, key: key && BASE + code + key, buffer: home.buffer + stack, canary, word: '', sure };
  };

  let r: Run | null = null;
  const letters = talks(setup.program) ? (setup.input.match(/[^\n]*\n/g) ?? []).slice(0, maxLetters(setup.program)) : [setup.input];
  // Each letter is written knowing what the program answered to the ones before.
  for (const text of letters) {
    const letter = encode(text.replace(/\n$/, ''), learn(r));
    const bytes: Uint8Array = Uint8Array.from(talks(setup.program) ? [...r?.bytes ?? [], ...letter, 10] : letter);
    if (heaps(setup.program) && !bleeds(setup.program) && setup.aslr) twin = assemble(bytes, BASE, STACK_TOP, guard);
    r = assemble(bytes, base, stackTop, guard);
  }
  r ??= assemble(new Uint8Array(), base, stackTop, guard);
  const last = r;
  r.knownAt = step => learn(last, step);
  r.known = learn(r);
  return r;
}

/** Reads the frame of greet() from its own first instructions instead of assuming a layout. */
function findSlots(r: Run, enter: number): Slot[] {
  const { trace, base, symbols, buffer } = r, text = build(r.setup).text;
  const slots: Slot[] = [];
  let top = buffer;
  for (let i = stepAt(trace, base + symbols.greet); i < enter; i++) {
    const [pc, meta, addr, value] = trace.subarray(i * 4, i * 4 + 4);
    if ((meta & 255) !== 4 || addr >= buffer && addr < buffer + NAME_SIZE) continue;
    const at = pc - base, source = ((text[at + 2] >> 4) | (text[at + 3] << 4)) & 31;
    slots.push({ addr, kind: source === 1 ? 'return' : source === 8 || source === 9 ? 'saved' : r.setup.canary && value === r.guard ? 'canary' : 'vip' });
    top = Math.max(top, addr + 4);
  }
  for (let a = buffer; a < buffer + NAME_SIZE; a += 4) slots.push({ kind: 'name', addr: a });
  // Above greet() there are two floors of main(), or as many as a chain of two jumps needs.
  for (let a = buffer; a < top + (r.setup.program === 'safe' ? 16 : 8); a += 4) if (!slots.some(s => s.addr === a)) slots.push({ kind: 'other', addr: a });
  return slots.sort((x, y) => x.addr - y.addr);
}

/** Goes through the trace once and fills in `events` and `said`. */
function findEvents(r: Run, enter: number) {
  const { trace, base, symbols, slots, events, said } = r, chat = talks(r.setup.program), key = symbols.turn_key + 16;
  events.push({ step: 0, kind: 'start' }, { step: enter, kind: 'enter' });
  let seen = new Set<string | number>();
  const once = (e: Event) => { if (!seen.has(e.kind)) { seen.add(e.kind); events.push(e); } };
  const slotAt = (addr: number) => slots.find(s => addr >= s.addr && addr < s.addr + 4);
  /** Whether this letter leaves the canary as it was. */
  const forged = (slot: Slot) => word(r.guard).every((x, i) => r.bytes[first + slot.addr - r.buffer + i] === x);
  const mine = new Set<number>();
  let byte = 0, first = 0, spoke = false, jumped = false, turned = false, loaded = 0;
  for (let i = enter; i < r.steps; i++) {
    const [pc, meta, addr, value] = trace.subarray(i * 4, i * 4 + 4), step = i + 1, at = pc - base;
    if (chat && i > enter && at === symbols.read_name && !jumped) {
      events.push({ step, kind: 'ask' });
      first += byte + 1; byte = 0; spoke = false; seen = new Set();
    }
    if (meta & FLAG.INPUT && value !== 10) byte = Math.min(addr + 1, r.bytes.length) - first;
    if ((meta & 255) === 1 && at >= symbols.read_name && at < symbols.greet) {
      const slot = slotAt(addr);
      if (meta & FLAG.STORE) mine.add(addr);
      if (slot?.kind === 'name') events.push({ step, kind: 'write', byte, addr });
      else if (!value && !(meta & FLAG.STORE)) {
        // The zero that closes the text falls outside: one byte too far, and nobody typed it.
        once({ step, kind: 'overflow', byte: 0, addr });
      } else {
        once({ step, kind: 'overflow', byte, addr });
        if (slot?.kind === 'canary' && forged(slot)) once({ step, kind: 'forged', byte, addr });
        else if (slot && slot.kind !== 'other') once({ step, kind: slot.kind as EventKind, byte, addr });
        else events.push({ step, kind: 'write', byte, addr });
      }
    }
    if (at === symbols.print && !spoke) { spoke = true; events.push({ step, kind: chat && byte ? 'echo' : 'greet' }); }
    if (addr && !(meta & 255) && !(meta & FLAG.INPUT)) loaded = addr;
    if (meta & FLAG.OUTPUT) {
      const slot = slotAt(loaded), secret = !!slot && slot.kind !== 'name' && !mine.has(loaded);
      said.push({ step, byte: value, addr: loaded, secret });
      if (secret && !seen.has(slot.addr)) { seen.add(slot.addr); events.push({ step, kind: 'leak', addr: loaded, secret: slot.kind }); }
    }
    if (at === key && !turned) { turned = true; events.push({ step, kind: 'key' }); }
    if (meta & FLAG.JUMP) {
      if (!jumped) { jumped = true; events.push({ step, kind: 'hijack', addr: value }); }
      else if (chat) once({ step, kind: 'chain', addr: value });
    }
    if (meta & FLAG.EXEC) once({ step, kind: 'inject', addr: pc });
  }
  events.push({ step: r.steps, kind: r.outcome as EventKind });
}

/** Which locker an address is in, counting from 1; 0 if it is in none. */
export const lockerOf = (r: Run, addr: number) => { const n = Math.floor((addr - r.base - r.symbols.heap) / LOCKER) + 1; return n > 0 && n <= LOCKERS ? n : 0; };
export interface Locker { addr: number; /** Who it was given to last; null if it was never used. */ owner: 'guest' | 'note' | 'word' | 'free' | null; /** Pointers the program still keeps to it. */ keys: ('guest' | 'note' | 'word')[] }
/** The program's own pointers into the heap. */
export const pointers = (r: Run) => (['guest', 'note', 'word'] as const).filter(k => r.symbols[k] !== undefined);
export function lockers(r: Run, step: number, moment: Moment): Locker[] {
  const view = new DataView(moment.data.buffer), heap = r.base + r.symbols.heap;
  return Array.from({ length: LOCKERS }, (_, i) => {
    const addr = heap + i * LOCKER, last = r.events.findLast(e => e.step <= step && e.addr === addr && ['alloc', 'reuse', 'free', 'double'].includes(e.kind));
    const keys = pointers(r).filter(k => view.getUint32(r.symbols[k] - 0x1000, true) === addr);
    return { addr, owner: bleeds(r.setup.program) ? keys[0] ?? null : !last ? null : last.kind === 'free' || last.kind === 'double' ? 'free' : last.secret as 'guest' | 'note', keys };
  });
}

/** The same as findEvents() for the cloakroom, where what matters is who owns each locker and who still has its key. */
function findHeapEvents(r: Run, enter: number) {
  const { trace, base, symbols, events, said } = r, char = (c: string) => c.charCodeAt(0);
  events.push({ step: 0, kind: 'start' }, { step: enter, kind: 'enter' });
  const keys = { guest: 0, note: 0 }, owner = new Map<number, string>(), mine = new Set<number>(), leaked = new Set<number>();
  let order = 0, first = 0, fresh = true, spoke = false, jumped = false, loaded = 0, emptied: 'guest' | 'note' | null = null;
  const forgotten = (step: number) => {
    if (emptied && keys[emptied] && owner.get(keys[emptied]) === 'free') events.push({ step, kind: 'dangling', byte: lockerOf(r, keys[emptied]), addr: keys[emptied], secret: emptied });
    emptied = null;
  };
  for (let i = enter; i < r.steps; i++) {
    const [pc, meta, addr, value] = trace.subarray(i * 4, i * 4 + 4), step = i + 1, at = pc - base, size = meta & 255;
    if (meta & FLAG.INPUT) {
      if (fresh) {
        if (i > enter) { forgotten(i - 1); events.push({ step: i, kind: 'ask' }); }
        order = value; first = addr; spoke = false; leaked.clear();
      }
      fresh = value === 10;
    }
    const who = at === symbols.free ? (order === char('l') ? 'guest' : 'note') : addr === base + symbols.guest ? 'guest' : 'note';
    if (size === 4 && (addr === base + symbols.guest || addr === base + symbols.note)) {
      const other = keys[who === 'guest' ? 'note' : 'guest'];
      keys[who] = value;
      if (value) { owner.set(value, who); events.push({ step, kind: value === other ? 'reuse' : 'alloc', byte: lockerOf(r, value), addr: value, secret: who }); }
    }
    if (at === symbols.free && !jumped) {
      events.push({ step, kind: owner.get(keys[who]) === 'free' ? 'double' : 'free', byte: lockerOf(r, keys[who]), addr: keys[who], secret: who });
      owner.set(keys[who], 'free'); emptied = who;
    }
    if (size && lockerOf(r, addr)) {
      for (let j = 0; j < size; j++) if (meta & FLAG.STORE) mine.add(addr + j); else mine.delete(addr + j);
      if (size === 1 && meta & FLAG.STORE) events.push({ step, kind: 'write', byte: letterByte(i), addr });
    }
    if (at === symbols.call && keys.guest && owner.get(keys.guest) !== 'guest') events.push({ step, kind: 'stale', byte: lockerOf(r, keys.guest), addr: keys.guest, secret: 'guest' });
    if (at === symbols.read_note && keys.note && owner.get(keys.note) !== 'note') events.push({ step, kind: 'stale', byte: lockerOf(r, keys.note), addr: keys.note, secret: 'note' });
    if ((at === symbols.print || at === symbols.say) && !spoke) { spoke = true; events.push({ step, kind: order === 10 ? 'greet' : 'echo' }); }
    if (addr && !size && !(meta & FLAG.INPUT)) loaded = addr;
    if (meta & FLAG.OUTPUT) {
      // The program's own words in a locker are addresses, and always the first four bytes.
      const n = lockerOf(r, loaded), last = said.at(-1), inside = n > 0 && !mine.has(loaded) && (loaded - base - symbols.heap) % LOCKER < 4;
      const secret = inside && (value > 0 || !!last?.secret && last.addr === loaded - 1);
      said.push({ step, byte: value, addr: loaded, secret });
      if (secret && !leaked.has(n)) { leaked.add(n); events.push({ step, kind: 'leak', byte: n, addr: loaded, secret: owner.get(loaded - (loaded - base - symbols.heap) % LOCKER) as SlotKind }); }
    }
    if (meta & FLAG.JUMP && !jumped) { jumped = true; events.push({ step, kind: 'hijack', addr: value }); }
    if (meta & FLAG.EXEC && !events.some(e => e.kind === 'inject')) events.push({ step, kind: 'inject', addr: pc });
  }
  if (r.outcome === 'waiting') forgotten(r.steps - 1);
  events.push({ step: r.steps, kind: r.outcome as EventKind });
  function letterByte(i: number) { for (; ; i--) if (trace[i * 4 + 1] & FLAG.INPUT) return trace[i * 4 + 2] - first; }
}

/** The same for the replica of Heartbleed: nothing is written out of place, so what matters is what he reads. */
function findPulseEvents(r: Run, enter: number) {
  const { trace, base, symbols, events, said } = r, heap = base + symbols.heap;
  events.push({ step: 0, kind: 'start' }, { step: enter, kind: 'enter' });
  const mine = new Set<number>(), sent = new Set<number>(), leaked = new Set<number>();
  let order = 0, fresh = true, spoke = false, over = false, loaded = 0;
  for (let i = enter; i < r.steps; i++) {
    const [pc, meta, addr, value] = trace.subarray(i * 4, i * 4 + 4), step = i + 1, at = pc - base, size = meta & 255;
    if (meta & FLAG.INPUT) {
      if (fresh) { if (i > enter) events.push({ step: i, kind: 'ask' }); order = value; spoke = over = false; sent.clear(); leaked.clear(); }
      fresh = value === 10;
    }
    if (size === 1 && lockerOf(r, addr)) {
      if (meta & FLAG.STORE) { mine.add(addr); sent.add(addr); events.push({ step, kind: 'write', byte: addr - heap + 1, addr }); } else mine.delete(addr);
    }
    if (at === symbols.print && !spoke) { spoke = true; events.push({ step, kind: order === 10 ? 'greet' : 'echo' }); }
    if (at === symbols.open_vault) events.push({ step, kind: 'login' });
    if (addr && !size && !(meta & FLAG.INPUT)) loaded = addr;
    if (meta & FLAG.OUTPUT) {
      const n = lockerOf(r, loaded), secret = loaded >= heap && loaded < r.base + 0x2000 && !mine.has(loaded) && value > 0;
      if (n && !sent.has(loaded) && !over) { over = true; events.push({ step, kind: 'overread', byte: sent.size, addr: loaded }); }
      said.push({ step, byte: value, addr: loaded, secret });
      if (secret && n && !leaked.has(n)) { leaked.add(n); events.push({ step, kind: 'leak', byte: n, addr: loaded, secret: (['note', 'guest', 'word'] as const)[n - 1] }); }
    }
  }
  events.push({ step: r.steps, kind: r.outcome as EventKind });
}

/** Steps where the program starts reading each letter. */
export const turns = (r: Run) => r.events.filter(e => e.kind === 'enter' || e.kind === 'ask').map(e => e.step);

/** What the program was answering at this step: the last letter it said anything about. */
export function answer(r: Run, step: number) {
  const said = r.said.filter(c => c.step <= step), from = turns(r).findLast(t => t <= (said.at(-1)?.step ?? 0)) ?? 0;
  return said.filter(c => c.step > from);
}

/** The letter being read at this step or, between letters, the last one read. */
export function letterAt(r: Run, step: number) {
  if (!talks(r.setup.program)) return r.bytes;
  const from = Math.max(0, consumed(r, step) - 1), start = r.bytes.lastIndexOf(10, from - 1) + 1, end = r.bytes.indexOf(10, start);
  return r.bytes.subarray(from ? start : 0, end < 0 ? undefined : end);
}

/** What the program had said after `step` instructions. */
export function output(r: Run, step: number) {
  return new TextDecoder().decode(Uint8Array.from(r.said.filter(c => c.step <= step), c => c.byte));
}

/** How many bytes of the letter have been read after `step` instructions. */
export function consumed(r: Run, step: number) {
  for (let i = step - 1; i >= 0; i--) if (r.trace[i * 4 + 1] & FLAG.INPUT) return Math.min(r.trace[i * 4 + 2] + 1, r.bytes.length);
  return 0;
}

/** Function, file and line for an address; null when it is outside the program. */
export function where(r: Run, pc: number) {
  const b = build(r.setup), at = pc - r.base;
  if (at < 0 || at >= b.text.length) return null;
  const line = b.lines.findLast(l => l[0] <= at)!;
  const fn = Object.entries(b.symbols).filter(([, a]) => a <= at).at(-1)![0];
  return { fn, file: line[1], line: line[2] };
}

export const robbed = (r: Run) => r.outcome === 'vault';
export const hex = (n: number, width = 8) => (n >>> 0).toString(16).padStart(width, '0');
