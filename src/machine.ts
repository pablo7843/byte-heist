// Runs a program on the Rust core and turns the raw trace into things people can talk about:
// which part of the stack is what, and the moments that matter.
import programs from './programs.json' with { type: 'json' };

export type Program = 'door' | 'vip';
/** 0 as written, 1 stops at 15 letters, 2 stops at 63, 3 checks after copying. */
export type Patch = 0 | 1 | 2 | 3;
export interface Defences { canary: boolean; nx: boolean; aslr: boolean; patch: Patch }
export interface Setup extends Defences { program: Program; input: string; seed?: number; /** The attacker already knows tonight's addresses. */ leaked?: boolean }

export const OUTCOMES = ['running', 'exit', 'vault', 'alarm', 'badjump', 'noexec', 'badaccess', 'illegal', 'toolong'] as const;
export type Outcome = (typeof OUTCOMES)[number];
export type SlotKind = 'name' | 'vip' | 'canary' | 'saved' | 'return' | 'other';
export interface Slot { kind: SlotKind; addr: number }
export type EventKind = 'start' | 'enter' | 'write' | 'overflow' | 'vip' | 'canary' | 'saved' | 'return' | 'greet' | 'hijack' | 'inject' | Exclude<Outcome, 'running'>;
/** `step` is how many instructions have run when it has just happened. */
export interface Event { step: number; kind: EventKind; /** Input byte involved, counting from 1. */ byte?: number; addr?: number }
export interface Symbols { read_name: number; greet: number; open_vault: number; print: number; [name: string]: number }

export interface Run {
  setup: Setup; steps: number; outcome: Outcome; trace: Uint32Array;
  base: number; stackTop: number; guard: number; buffer: number;
  slots: Slot[]; events: Event[]; bytes: Uint8Array; symbols: Symbols; known: Addresses;
}
export interface Moment { regs: Uint32Array; pc: number; regOrigin: Uint32Array; stack: Uint8Array; origin: Uint16Array }
export interface Addresses { vault: number; buffer: number }

const FLAG = { STORE: 1 << 8, EXEC: 1 << 9, JUMP: 1 << 10, OUTPUT: 1 << 11, INPUT: 1 << 12 };
const STACK_SIZE = 0x1000, LIMIT = 20000, BASE = 0x10000, STACK_TOP = 0x7ffff000;
export const NAME_SIZE = 16, MAX_INPUT = 160;
export const source: string[] = programs.source.trimEnd().split('\n');

interface Core {
  memory: WebAssembly.Memory;
  inbox(len: number): number;
  boot(text: number, data: number, base: number, top: number, nx: number, guardAt: number, guard: number, limit: number): number;
  outcome(): number; trace(): number; seek(step: number): number; stack_bytes(): number; stack_origins(): number;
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
  const key = `${s.program}-${s.canary ? 'canary' : 'plain'}-${s.patch}`;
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

/** Text, `\x41` for a raw byte, and {vault} {buffer} {code} for the pieces an attacker prepares. */
export function encode(text: string, at: Addresses): Uint8Array {
  const out: number[] = [];
  for (const [piece, hex, name] of text.matchAll(/\\x([0-9a-f]{2})|\{(vault|buffer|code)\}|[^]/giu)) {
    if (hex) out.push(parseInt(hex, 16));
    else if (name) out.push(...(name.toLowerCase() === 'code' ? INJECTED : word(at[name.toLowerCase() as 'vault' | 'buffer'])));
    else out.push(...new TextEncoder().encode(piece));
  }
  return Uint8Array.from(out.slice(0, MAX_INPUT));
}

function boot(s: Setup, bytes: Uint8Array, base: number, stackTop: number, guard: number) {
  const b = build(s);
  const at = core.inbox(b.text.length + b.data.length + bytes.length + 1);
  const box = new Uint8Array(core.memory.buffer, at, b.text.length + b.data.length + bytes.length + 1);
  box.set(b.text); box.set(b.data, b.text.length); box.set(bytes, b.text.length + b.data.length); box[box.length - 1] = 10;
  const steps = core.boot(b.text.length, b.data.length, base, stackTop, +s.nx, b.symbols.__stack_chk_guard - 0x1000, guard, LIMIT);
  if (!steps) throw new Error('The program does not fit in the machine');
  const trace = words(core.trace(), steps * 4);
  const outcome = OUTCOMES[core.outcome()];
  const enter = stepAt(trace, base + b.symbols.read_name);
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
  };
}

export function run(setup: Setup): Run {
  const b = build(setup), random = dice(setup.seed ?? 1);
  // Like glibc, the canary's first byte is zero: it stops text functions from reading it out.
  const guard = (random() & 0xffffff00) >>> 0;
  const base = setup.aslr ? BASE + ((random() % 255) + 1) * 0x1000 : BASE;
  const stackTop = setup.aslr ? STACK_TOP - ((random() % 0xffff) + 1) * 16 : STACK_TOP;
  // What the attacker knows comes from studying a copy of the program at home, without ASLR.
  const [knownBase, knownTop] = setup.leaked ? [base, stackTop] : [BASE, STACK_TOP];
  const known = { vault: knownBase + b.symbols.open_vault, buffer: boot(setup, new Uint8Array(), knownBase, knownTop, guard).buffer };
  const bytes = encode(setup.input, known);
  const ran = boot(setup, bytes, base, stackTop, guard);
  const r: Run = { setup, ...ran, base, stackTop, guard, slots: [], events: [], bytes, symbols: b.symbols, known };
  r.slots = findSlots(r, ran.enter);
  r.events = findEvents(r, ran.enter);
  return r;
}

/** Reads the frame of greet() from its own first instructions instead of assuming a layout. */
function findSlots(r: Run, enter: number): Slot[] {
  const { trace, base, symbols, buffer } = r, text = build(r.setup).text;
  const slots: Slot[] = [];
  let top = buffer;
  for (let i = stepAt(trace, base + symbols.greet); i < enter; i++) {
    const [pc, meta, addr, value] = trace.subarray(i * 4, i * 4 + 4);
    if ((meta & 255) !== 4) continue;
    const at = pc - base, source = ((text[at + 2] >> 4) | (text[at + 3] << 4)) & 31;
    slots.push({ addr, kind: source === 1 ? 'return' : source === 8 || source === 9 ? 'saved' : r.setup.canary && value === r.guard ? 'canary' : 'vip' });
    top = Math.max(top, addr + 4);
  }
  for (let a = buffer; a < buffer + NAME_SIZE; a += 4) slots.push({ kind: 'name', addr: a });
  for (let a = buffer; a < top + 8; a += 4) if (!slots.some(s => s.addr === a)) slots.push({ kind: 'other', addr: a });
  return slots.sort((x, y) => x.addr - y.addr);
}

function findEvents(r: Run, enter: number): Event[] {
  const { trace, base, symbols, slots } = r;
  const events: Event[] = [{ step: 0, kind: 'start' }, { step: enter, kind: 'enter' }];
  const seen = new Set<EventKind>();
  const once = (e: Event) => { if (!seen.has(e.kind)) { seen.add(e.kind); events.push(e); } };
  let byte = 0, returned = false;
  for (let i = enter; i < r.steps; i++) {
    const [pc, meta, addr] = trace.subarray(i * 4, i * 4 + 4), step = i + 1, at = pc - base;
    if (meta & FLAG.INPUT) byte = Math.min(addr + 1, r.bytes.length);
    if ((meta & 255) === 1 && at >= symbols.read_name && at < symbols.greet) {
      const slot = slots.find(s => addr >= s.addr && addr < s.addr + 4);
      if (slot?.kind === 'name') events.push({ step, kind: 'write', byte, addr });
      else if (!trace[i * 4 + 3] && byte === r.bytes.length && !(meta & FLAG.STORE)) {
        // The zero that closes the text falls outside: one byte too far, and nobody typed it.
        once({ step, kind: 'overflow', byte: 0, addr });
      } else {
        once({ step, kind: 'overflow', byte, addr });
        if (slot && slot.kind !== 'other') once({ step, kind: slot.kind as EventKind, byte, addr });
        else events.push({ step, kind: 'write', byte, addr });
      }
    }
    if (at === symbols.print && !returned) { returned = true; events.push({ step, kind: 'greet' }); }
    if (meta & FLAG.JUMP) once({ step, kind: 'hijack', addr: trace[i * 4 + 3] });
    if (meta & FLAG.EXEC) once({ step, kind: 'inject', addr: pc });
  }
  events.push({ step: r.steps, kind: r.outcome as EventKind });
  return events;
}

/** What the program had said after `step` instructions. */
export function output(r: Run, step: number) {
  const said: number[] = [];
  for (let i = 0; i < step * 4; i += 4) if (r.trace[i + 1] & FLAG.OUTPUT) said.push(r.trace[i + 3]);
  return new TextDecoder().decode(Uint8Array.from(said));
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
