import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { load, run } from '../src/machine.ts';
import { cost, fine, marked, MISSIONS, NONE, solved, visit, type Attack, type Case, type Fix, type Guard } from '../src/missions.ts';

await load(readFileSync(new URL('../src/core.wasm', import.meta.url)));
const get = <T>(id: string) => MISSIONS.find(m => m.id === id) as T;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

test('every attack can be won, and not with an ordinary name', () => {
  const answers: Record<string, string> = { neighbour: 'A'.repeat(17), return: `${'A'.repeat(20)}{vault}`, trojan: `{code}${'A'.repeat(12)}{buffer}`, asleep: 'A'.repeat(17) };
  for (const m of MISSIONS) if (m.role === 'attacker') for (const seed of SEEDS) {
    const play = (input: string): boolean => solved(m, run({ ...m.defences, program: m.program, input, seed }));
    assert.ok(play(answers[m.id]), m.id);
    assert.ok(!play('ANA') && !play(''), m.id);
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
});

test('only the good fix passes', () => {
  const m = get<Fix>('repair');
  const pass = ([1, 2, 3] as const).filter(patch => m.visitors.every(v => fine(v, visit(m.program, { ...NONE, patch }, v, 1))));
  assert.deepEqual(pass, [1]);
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
});
