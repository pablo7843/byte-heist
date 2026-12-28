import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { load, run } from '../src/machine.ts';
import { BLEED, cost, fine, GHOSTS, HEIST, marked, MISSIONS, NONE, solved, visit, type Attack, type Case, type Guard } from '../src/missions.ts';
import { shieldsOf } from '../src/texts.ts';

await load(readFileSync(new URL('../src/core.wasm', import.meta.url)));
const get = <T>(id: string) => MISSIONS.find(m => m.id === id) as T;
const A = (n: number) => 'A'.repeat(n);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

test('every attack can be won, and not with an ordinary name', () => {
  const answers: Record<string, string> = { neighbour: 'A'.repeat(17), return: `${'A'.repeat(20)}{vault}`, trojan: `{code}${'A'.repeat(12)}{buffer}`, asleep: 'A'.repeat(17),
    chatty: `${A(17)}\n${A(16)}{canary}${A(8)}{vault}\n\n`, lighthouse: `${A(16)}\n${A(20)}{vault}\n\n`, errands: `${A(20)}{key}${A(12)}{vault}\n\n`, heist: HEIST,
    'forgotten-key': `eA\nl\nn${A(13)}\nc\n`, 'wrong-number': 'eA\nl\nn{vault}\nc\n', queue: `eA\nl\n${'n{vault}\n'.repeat(4)}c\n`, 'two-ghosts': GHOSTS, 'still-there': BLEED };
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
  // Each cloakroom mission closes the door that the one before left open.
  const short = (id: string, input: string, seed: number) => { const m = get<Attack>(id); return run({ ...m.defences, program: m.program, input, seed }).outcome; };
  for (const seed of SEEDS) {
    assert.notEqual(short('forgotten-key', `eA\nl\nn${A(12)}\nc\n`, seed), 'vault');
    for (const id of ['queue', 'two-ghosts']) assert.notEqual(short(id, answers['wrong-number'], seed), 'vault', id);
    assert.notEqual(short('two-ghosts', answers.queue, seed), 'vault');
  }
  // One letter less and the last letter of the password stays in.
  for (const seed of SEEDS) assert.notEqual(short('still-there', BLEED.replace('40', '39'), seed), 'vault');
  // Reusing the vault address is not enough where the lesson is injecting code.
  assert.ok(!solved(get<Attack>('trojan'), run({ ...NONE, program: 'door', input: answers.return })));
});

const every = [0, 1].flatMap(patch => Array.from({ length: 32 }, (_, b) => ({ canary: !!(b & 1), nx: !!(b & 2), aslr: !!(b & 4), late: !!(b & 8), rotate: !!(b & 16), patch: patch as 0 | 1 })));
function winners(m: Guard) {
  return every.filter(d => (['late', 'rotate'] as const).every(k => !d[k] || shieldsOf(m.program).includes(k)) && cost(d) <= m.coins && !(m.locked?.canary && d.canary) && !(m.locked?.patch && d.patch))
    .filter(d => SEEDS.every(seed => m.visitors.every(v => fine(v, visit(m.program, d, v, seed)))))
    .map(d => (['canary', 'nx', 'aslr', 'late', 'rotate', 'patch'] as const).filter(k => d[k]).join('+'));
}
test('each night has exactly the solutions its lesson explains', () => {
  assert.deepEqual(winners(get('first-night')), ['canary', 'aslr']);
  assert.deepEqual(winners(get('informer')), ['nx']);
  assert.deepEqual(winners(get('bug')), ['patch']);
  assert.deepEqual(winners(get('one-question')), ['canary+aslr']);
  assert.deepEqual(winners(get('lost-property')), ['aslr+late']);
  assert.deepEqual(winners(get('day-after')), ['rotate+patch']);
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
  assert.equal(run(get<Case>('ghost-guest').setup).outcome, 'vault');
  assert.equal(run(get<Case>('no-trace').setup).outcome, 'vault');
  assert.ok(run(get<Case>('innocent').setup).events.some(e => e.kind === 'forged'));
});
