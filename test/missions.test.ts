import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { load, run } from '../src/machine.ts';
import { cost, fine, HEIST, marked, MISSIONS, NONE, solved, visit, type Attack, type Case, type Guard } from '../src/missions.ts';

await load(readFileSync(new URL('../src/core.wasm', import.meta.url)));
const get = <T>(id: string) => MISSIONS.find(m => m.id === id) as T;
const A = (n: number) => 'A'.repeat(n);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

test('every attack can be won, and not with an ordinary name', () => {
  const answers: Record<string, string> = { neighbour: 'A'.repeat(17), return: `${'A'.repeat(20)}{vault}`, trojan: `{code}${'A'.repeat(12)}{buffer}`, asleep: 'A'.repeat(17),
    chatty: `${A(17)}\n${A(16)}{canary}${A(8)}{vault}\n\n`, lighthouse: `${A(16)}\n${A(20)}{vault}\n\n`, errands: `${A(20)}{key}${A(12)}{vault}\n\n`, heist: HEIST };
  for (const m of MISSIONS) if (m.role === 'attacker') for (const seed of SEEDS) {
    const play = (input: string): boolean => solved(m, run({ ...m.defences, program: m.program, input, seed }));
    assert.ok(play(answers[m.id]), m.id);
    assert.ok(!play('ANA') && !play('') && !play('ANA\n\n'), m.id);
  }
  // What phase one taught is not enough against the doorman who talks.
  for (const id of ['chatty', 'lighthouse', 'errands', 'heist']) {
    const m = get<Attack>(id);
    for (const seed of SEEDS) assert.notEqual(run({ ...m.defences, program: m.program, input: `${A(m.defences.canary ? 28 : 20)}{vault}\n\n`, seed }).outcome, 'vault', id);
  }
  // Reusing the vault address is not enough where the lesson is injecting code.
  assert.ok(!solved(get<Attack>('trojan'), run({ ...NONE, program: 'door', input: answers.return })));
});

const every = [0, 1].flatMap(patch => [0, 1, 2, 3, 4, 5, 6, 7].map(b => ({ canary: !!(b & 1), nx: !!(b & 2), aslr: !!(b & 4), patch: patch as 0 | 1 })));
function winners(m: Guard) {
  return every.filter(d => cost(d) <= m.coins && !(m.locked?.canary && d.canary) && !(m.locked?.patch && d.patch))
    .filter(d => SEEDS.every(seed => m.visitors.every(v => fine(v, visit(m.program, d, v, seed)))))
    .map(d => (['canary', 'nx', 'aslr', 'patch'] as const).filter(k => d[k]).join('+'));
}
test('each night has exactly the solutions its lesson explains', () => {
  assert.deepEqual(winners(get('first-night')), ['canary', 'aslr']);
  assert.deepEqual(winners(get('informer')), ['nx']);
  assert.deepEqual(winners(get('bug')), ['patch']);
  assert.deepEqual(winners(get('one-question')), ['canary+aslr']);
});

test('only the good fix passes', () => {
  for (const m of MISSIONS) if (m.role === 'coder') {
    const failed = (patch: 1 | 2 | 3) => m.visitors.filter(v => !fine(v, visit(m.program, { ...NONE, patch }, v, 1))).length;
    assert.equal(failed(1), 0, m.id);
    assert.ok(failed(2) && failed(3), m.id);
  }
});

test('each case can be solved and its answers are true', () => {
  for (const m of MISSIONS) if (m.role === 'analyst') {
    const r = run(m.setup);
    for (const q of m.questions) {
      assert.ok(q.mark || q.options![q.answer!], m.id);
      if (!q.mark) continue;
      const step = r.events.find(e => e.kind === q.mark)!.step;
      assert.ok(marked(r, q.mark, step) && !marked(r, q.mark, step - 1) && !marked(r, q.mark, r.steps));
    }
  }
  const c = get<Case>('robbery');
  assert.equal(run({ ...c.setup, nx: true }).outcome, 'vault');
  assert.equal(run({ ...c.setup, canary: true }).outcome, 'alarm');
  assert.equal(run({ ...c.setup, aslr: true }).outcome, 'badjump');
  assert.equal(run(get<Case>('false-alarm').setup).outcome, 'noexec');
  assert.equal(run(get<Case>('innocent').setup).outcome, 'vault');
  assert.ok(run(get<Case>('innocent').setup).events.some(e => e.kind === 'forged'));
});
