import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { disasm } from '../src/disasm.ts';
import { build, consumed, encode, load, output, run, seek, where, type Setup } from '../src/machine.ts';
import { NONE } from '../src/missions.ts';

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
  const at = { vault: 0x10258, buffer: 0x7fffef80 };
  assert.deepEqual([...encode('A\\x00{vault}ñ{buffer}', at)], [65, 0, 0x58, 2, 1, 0, 0xc3, 0xb1, 0x80, 0xef, 0xff, 0x7f]);
  assert.equal(encode('{code}', at).length, 8);
  assert.equal(encode('{nope}\\xg', at).length, 9);
  assert.equal(encode(A(999), at).length, 160);
});

test('all the compiled code can be shown as assembly', () => {
  for (const canary of [false, true]) {
    const b = build({ program: 'vip', canary, patch: 0 }), view = new DataView(b.text.buffer);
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
