import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { disasm } from '../src/disasm.ts';
import { answer, build, consumed, encode, letterAt, load, lockers, output, run, seek, turns, where, type Setup } from '../src/machine.ts';
import { BLEED, GHOSTS, HEIST, NONE } from '../src/missions.ts';

await load(readFileSync(new URL('../src/core.wasm', import.meta.url)));
const go = (s: Partial<Setup>) => run({ ...NONE, program: 'door', input: '', ...s });
const A = (n: number) => 'A'.repeat(n);
const kinds = (s: Partial<Setup>) => go(s).events.map(e => e.kind).filter(k => k !== 'write');
const RETURN = `${A(20)}{vault}`, CODE = `{code}${A(12)}{buffer}`;

test('a normal customer is greeted by every version of the program', () => {
  for (const program of ['door', 'vip'] as const) for (const patch of [0, 1, 2, 3] as const) for (const bits of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const r = go({ program, patch, canary: !!(bits & 1), nx: !!(bits & 2), aslr: !!(bits & 4), input: 'ANA' });
    assert.equal(r.outcome, 'exit');
    assert.equal(output(r, r.steps), 'Hello, ANA. Next!');
    assert.deepEqual(kinds({ program, patch, input: 'ANA' }), ['start', 'enter', 'greet', 'exit']);
  }
});

test('each defence stops what it should and nothing else', () => {
  const table: [string, Partial<Setup>, string][] = [
    [RETURN, {}, 'vault'], [RETURN, { canary: true }, 'alarm'], [RETURN, { nx: true }, 'vault'], [RETURN, { aslr: true }, 'badjump'], [RETURN, { aslr: true, leaked: true }, 'vault'],
    [CODE, {}, 'vault'], [CODE, { canary: true }, 'alarm'], [CODE, { nx: true }, 'noexec'], [CODE, { aslr: true }, 'badjump'], [CODE, { aslr: true, leaked: true }, 'vault'],
    [RETURN, { patch: 1 }, 'exit'], [RETURN, { patch: 2 }, 'vault'], [RETURN, { patch: 3 }, 'vault'],
    [A(24), {}, 'badjump'], [A(160), {}, 'badaccess'],
    [A(17), { program: 'vip', canary: true, nx: true, aslr: true }, 'vault'], [A(17), { program: 'vip', patch: 1 }, 'exit'],
  ];
  for (const [input, s, want] of table) assert.equal(go({ input, ...s }).outcome, want, JSON.stringify([input, s]));
});

test('moved addresses never open the vault by luck', () => {
  for (let seed = 1; seed <= 300; seed++) for (const input of [RETURN, CODE]) assert.notEqual(go({ aslr: true, seed, input }).outcome, 'vault', `seed ${seed}`);
});

test('the canary changes every night and starts with a zero', () => {
  const guards = [1, 2, 3].map(seed => go({ canary: true, seed }).guard);
  assert.equal(new Set(guards).size, 3);
  assert.ok(guards.every(g => (g & 255) === 0));
});

test('the attack is told as it happens', () => {
  assert.deepEqual(kinds({ input: RETURN }), ['start', 'enter', 'overflow', 'saved', 'return', 'greet', 'hijack', 'vault']);
  assert.deepEqual(kinds({ input: CODE }), ['start', 'enter', 'overflow', 'saved', 'return', 'greet', 'hijack', 'inject', 'vault']);
  const r = go({ input: RETURN });
  assert.equal(r.events.find(e => e.kind === 'overflow')!.byte, 17);
  assert.equal(r.events.find(e => e.kind === 'return')!.byte, 21);
  assert.equal(r.events.find(e => e.kind === 'hijack')!.addr, r.known.vault);
});

test('sixteen letters leave only the closing zero outside', () => {
  for (const program of ['door', 'vip'] as const) {
    assert.deepEqual(kinds({ program, input: A(16) }), ['start', 'enter', 'overflow', 'greet', 'exit']);
    assert.equal(go({ program, input: A(16) }).events.find(e => e.kind === 'overflow')!.byte, 0);
  }
  assert.deepEqual(kinds({ input: A(15) }), ['start', 'enter', 'greet', 'exit']);
  assert.equal(go({ input: '' }).outcome, 'exit');
});

test('every step can be revisited and the red bytes are where they should be', () => {
  const r = go({ input: RETURN });
  const at = r.slots.find(s => s.kind === 'return')!.addr - (r.stackTop - 0x1000);
  const event = (k: string) => r.events.find(e => e.kind === k)!.step;
  assert.ok(seek(event('overflow')).origin.subarray(at, at + 4).every(o => o === 0));
  assert.deepEqual([...seek(event('hijack')).origin.subarray(at, at + 4)], [21, 22, 23, 24]);
  assert.ok(seek(1).origin.every(o => o === 0));
  assert.equal(consumed(r, event('overflow')), 17);
  assert.equal(consumed(r, r.steps), 24);
});

test('the letter is encoded byte by byte', () => {
  const at = { vault: 0x10258, buffer: 0x7fffef80, key: 0x10280, canary: 0x44332200, word: 'SESAME' };
  assert.deepEqual([...encode('A\\x00{vault}ñ{buffer}', at)], [65, 0, 0x58, 2, 1, 0, 0xc3, 0xb1, 0x80, 0xef, 0xff, 0x7f]);
  assert.deepEqual([...encode('{canary}{key}', at)], [0, 0x22, 0x33, 0x44, 0x80, 2, 1, 0]);
  assert.equal(encode('{code}', at).length, 8);
  assert.equal(encode('{nope}\\xg', at).length, 9);
  assert.equal(String.fromCharCode(...encode('p{password}', at)), 'pSESAME');
  assert.equal(encode(A(999), at).length, 160);
});

test('all the compiled code can be shown as assembly', () => {
  for (const canary of [false, true]) {
    const b = build({ program: canary ? 'bell' : 'vip', canary, patch: 0 }), view = new DataView(b.text.buffer);
    for (let i = 0; i < b.text.length; i += 4) assert.notEqual(disasm(view.getInt32(i, true), i), '???', `at ${i}`);
  }
  assert.equal(disasm(0x3e800893, 0), 'li a7, 1000');
  assert.equal(disasm(0x73, 0), 'ecall');
  assert.equal(disasm(0x8067, 0), 'ret');
  assert.equal(disasm(0x41414141, 0), '???');
});

test('every step inside the program has a source line', () => {
  const r = go({ input: 'ANA' });
  for (let i = 0; i < r.steps; i++) assert.ok(where(r, r.trace[i * 4])!.line > 0);
  assert.equal(where(r, r.symbols.greet + r.base)!.fn, 'greet');
  assert.equal(where(r, 0x41414141), null);
});

const ALL = { canary: true, nx: true, aslr: true };

test('the doorman who talks serves ordinary customers in every version and on any night', () => {
  for (const program of ['echo', 'safe'] as const) for (const patch of [0, 1, 2, 3] as const) for (const bits of [0, 1, 2, 3, 4, 5, 6, 7]) for (const seed of [1, 2, 3]) {
    const r = go({ program, patch, seed, canary: !!(bits & 1), nx: !!(bits & 2), aslr: !!(bits & 4), input: 'ANNA\nANA\n\n' });
    assert.equal(r.outcome, 'exit');
    assert.equal(output(r, r.steps), 'Did you say ANNA? Did you say ANAA? Welcome! Next!'.replace('ANAA', patch % 2 ? 'ANA' : 'ANAA'));
    assert.ok(r.said.every(c => !c.secret));
  }
});

test('the recording waits for the next letter and earlier turns do not change', () => {
  const first = go({ program: 'safe', ...ALL, input: `${A(17)}\n` }), later = go({ program: 'safe', ...ALL, input: HEIST });
  assert.equal(first.outcome, 'waiting');
  assert.equal(go({ program: 'echo' }).outcome, 'waiting');
  assert.deepEqual(later.trace.slice(0, first.steps * 4), first.trace.slice());
  assert.equal(turns(later).length, 4);
  assert.equal(letterAt(later, turns(later)[1] - 1).length, 17);
  assert.equal(answer(first, first.steps).filter(c => c.secret).length, 3);
});

test('an attacker knows only what was said aloud, and it is true', () => {
  const at = (input: string) => go({ program: 'safe', ...ALL, input });
  const blind = at('ANA\n').known, canary = at(`${A(17)}\n`), all = at(`${A(17)}\n${A(24)}\n`);
  assert.deepEqual(blind.sure, { canary: false, code: false, stack: false, word: false });
  assert.deepEqual(canary.known.sure, { canary: true, code: false, stack: false, word: false });
  assert.equal(canary.known.canary, canary.guard);
  assert.deepEqual(all.known.sure, { canary: true, code: true, stack: true, word: false });
  assert.equal(all.known.vault, all.base + all.symbols.open_vault);
  assert.equal(all.known.buffer, all.buffer);
  assert.notEqual(blind.vault, all.known.vault);
  assert.deepEqual(all.knownAt(0).sure, blind.sure);
  // The canary's zero does its job: sixteen letters get nothing out.
  assert.ok(at(`${A(16)}\n`).said.every(c => !c.secret));
});

test('the chain needs every link, and works on any night', () => {
  for (let seed = 1; seed <= 100; seed++) assert.equal(go({ program: 'safe', ...ALL, seed, input: HEIST }).outcome, 'vault', `seed ${seed}`);
  assert.equal(go({ program: 'safe', ...ALL, input: HEIST.replace(`${A(24)}\n`, '') }).outcome, 'badjump');
  assert.equal(go({ program: 'safe', ...ALL, input: HEIST.replace(`${A(17)}\n`, '') }).outcome, 'alarm');
  assert.notEqual(go({ program: 'safe', input: `${A(20)}{vault}\n\n` }).outcome, 'vault');
  assert.equal(go({ program: 'safe', ...ALL, patch: 1, input: HEIST }).outcome, 'exit');
  assert.deepEqual(go({ program: 'safe', ...ALL, input: HEIST }).events.map(e => e.secret ? `${e.kind} ${e.secret}` : e.kind).filter(k => k !== 'write'), [
    'start', 'enter', 'overflow', 'canary', 'echo', 'leak canary', 'ask', 'overflow', 'canary', 'saved', 'echo', 'leak saved', 'leak return',
    'ask', 'overflow', 'forged', 'saved', 'return', 'echo', 'ask', 'greet', 'hijack', 'key', 'chain', 'vault']);
});

const orders = (...lines: string[]) => lines.map(l => `${l}\n`).join('');

test('the cloakroom serves ordinary guests in every version and on any night', () => {
  for (const program of ['desk', 'bell'] as const) for (const patch of [0, 1, 2, 3] as const) for (const late of [false, true]) for (const aslr of [false, true]) for (const seed of [1, 2, 3]) {
    const r = go({ program, patch, late, aslr, seed, nx: true, input: orders('eANA', 'nSCARF', 'r', 'c', 't', 'l', '') });
    assert.equal(r.outcome, 'exit');
    assert.equal(output(r, r.steps), 'SCARFGood evening, ANA. Good night!');
    assert.ok(r.said.every(c => !c.secret) && !r.events.some(e => ['stale', 'reuse', 'double'].includes(e.kind)));
  }
});

test('a forgotten key is a problem only when the locker changes hands', () => {
  const squat = orders('eA', 'l', 'n{vault}', 'c'), kinds = (r: ReturnType<typeof go>) => r.events.map(e => e.kind).filter(k => k !== 'write' && k !== 'ask');
  assert.deepEqual(kinds(go({ program: 'bell', nx: true, input: squat })), ['start', 'enter', 'alloc', 'free', 'dangling', 'reuse', 'stale', 'hijack', 'vault']);
  const table: [string, Partial<Setup>, string][] = [
    [squat, { nx: true, canary: true }, 'vault'], [squat, { patch: 1 }, 'waiting'], [squat, { patch: 3 }, 'vault'], [squat, { late: true }, 'badjump'], [squat, { aslr: true }, 'badjump'],
    [orders('eA', 'l', 'n{vault}', 'n{vault}', 'n{vault}', 'n{vault}', 'c'), { late: true }, 'vault'],
    [orders('eA', 'l', 'n{buffer}{code}', 'c'), {}, 'vault'], [orders('eA', 'l', 'n{buffer}{code}', 'c'), { nx: true }, 'noexec'],
    // Freed twice, handed out twice: throwing away only one of the keys is not enough.
    [orders('nA', 't', 't', 'eA', 'n{vault}', 'c'), { patch: 2 }, 'vault'], [orders('nA', 't', 't', 'eA', 'n{vault}', 'c'), { patch: 1 }, 'waiting'],
    [GHOSTS, { nx: true, aslr: true }, 'vault'], [GHOSTS, { aslr: true, late: true }, 'badjump'], [GHOSTS, { patch: 1 }, 'exit'],
  ];
  for (const [input, s, want] of table) assert.equal(go({ program: 'bell', input, ...s }).outcome, want, JSON.stringify([input, s]));
});

test('one address read through the old key places the whole program', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const r = go({ program: 'bell', nx: true, aslr: true, seed, input: orders('nAAAA', 't', 'eA', 'r') });
    assert.ok(r.known.sure.code && !r.knownAt(turns(r)[3]).sure.code);
    assert.equal(r.known.vault, r.base + r.symbols.open_vault);
    assert.deepEqual(lockers(r, r.steps, seek(r.steps))[0], { addr: r.base + r.symbols.heap, owner: 'guest', keys: ['guest', 'note'] });
    assert.equal(go({ program: 'bell', nx: true, aslr: true, seed, input: GHOSTS }).outcome, 'vault', `seed ${seed}`);
  }
  assert.ok(!go({ program: 'bell', aslr: true, input: orders('nAAAA', 'r') }).known.sure.code);
});

test('Heartbleed: he repeats what he is asked for, not what he got', () => {
  const pulse = (s: Partial<Setup>) => go({ program: 'pulse', canary: true, nx: true, aslr: true, ...s }), secrets = (r: ReturnType<typeof go>) => String.fromCharCode(...r.said.filter(c => c.secret).map(c => c.byte));
  for (const patch of [0, 1, 2, 3] as const) for (const seed of [1, 2, 3]) {
    const r = pulse({ patch, seed, input: orders('h4:HOLA', 'h0:', 'h16:ABCDEFGHIJKLMNOP', 'pNOTTHIS', '') });
    assert.equal(r.outcome, 'exit');
    assert.equal(output(r, r.steps), 'Still here: HOLAStill here: Still here: ABCDEFGHIJKLMNOPWrong password. Good night!');
    assert.ok(!r.events.some(e => ['overread', 'leak', 'login'].includes(e.kind)));
  }
  const words = new Set<string>();
  for (let seed = 1; seed <= 100; seed++) {
    const r = pulse({ seed, input: BLEED });
    assert.equal(r.outcome, 'vault', `seed ${seed}`);
    assert.equal(secrets(r), `ROSA, ROOM 12${r.known.word}`);
    assert.ok(!r.knownAt(turns(r)[0]).word);
    words.add(r.known.word);
  }
  assert.equal(words.size, 100);
  assert.deepEqual(pulse({ input: BLEED }).events.map(e => e.kind).filter(k => k !== 'write'), ['start', 'enter', 'echo', 'overread', 'leak', 'leak', 'ask', 'login', 'vault']);
  // The real fix discards the message in silence. A cap only makes the leak shorter, and wiping the note does nothing for its neighbours.
  assert.equal(output(pulse({ patch: 1, input: orders('h40:A') }), Infinity), '');
  assert.equal(secrets(pulse({ patch: 2, input: BLEED })), 'ROSA, ROOM 12');
  assert.equal(pulse({ patch: 3, input: BLEED }).outcome, 'vault');
  // Yesterday's password works until it is changed.
  const old = { patch: 1 as const, leaked: true, input: orders('p{password}', '') };
  assert.equal(pulse(old).outcome, 'vault'); assert.equal(pulse({ ...old, rotate: true }).outcome, 'exit');
  assert.equal(pulse({ rotate: true, input: BLEED }).outcome, 'vault');
  // Asking for as much as possible, as often as possible, still fits in a recording.
  assert.equal(pulse({ input: orders(...Array(5).fill('h255:A')) }).outcome, 'waiting');
});
