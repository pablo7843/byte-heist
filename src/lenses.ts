// The four ways of looking at the same instant.
import { disasm, REGISTERS } from './disasm.ts';
import { bleeds, build, fileOf, heaps, hex, letterAt, lockers, pointers, source, talks, where, type Event, type Moment, type Run, type SlotKind } from './machine.ts';
import type { Text } from './missions.ts';
import { REPORT, SHIELDS, SLOTS, UI, voice, type Lens } from './texts.ts';

export interface Look { run: Run; step: number; moment: Moment; lang: 0 | 1; selected: number }
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const QUIET = new Set(['start', 'enter', 'write', 'greet', 'exit', 'ask', 'waiting', 'echo', 'alloc', 'free', 'login']);
const char = (b: number) => b > 32 && b < 127 ? String.fromCharCode(b) : '·';
const list = (b: ArrayLike<number>) => Array.from(b, x => hex(x, 2)).join(' ');

export function level(e: Event): 'info' | 'warn' | 'high' | 'block' {
  if (QUIET.has(e.kind)) return 'info';
  if (e.kind === 'alarm' || e.kind === 'noexec') return 'block';
  return ['return', 'hijack', 'inject', 'vault', 'vip', 'leak', 'forged', 'key', 'chain', 'stale', 'double', 'overread'].includes(e.kind) ? 'high' : 'warn';
}
/** Only what this run proves, not everything that could have been. */
export function classes(r: Run): string[] {
  const has = (k: string) => r.events.some(e => e.kind === k), over = r.events.find(e => e.kind === 'overflow');
  return [...(over ? [over.byte ? 'CWE-121 Stack-based Buffer Overflow' : 'CWE-193 Off-by-one Error'] : []), ...(has('overread') ? ['CWE-126 Buffer Over-read', 'CWE-130 Improper Handling of Length Parameter Inconsistency', 'MITRE ATT&CK T1212 Exploitation for Credential Access', 'CVE-2014-0160 (Heartbleed)'] : []), ...(has('stale') ? ['CWE-416 Use After Free'] : []), ...(has('double') ? ['CWE-415 Double Free'] : []), ...(has('leak') && !heaps(r.setup.program) ? ['CWE-170 Improper Null Termination', 'CWE-126 Buffer Over-read'] : []), ...(has('inject') || has('noexec') ? ['CWE-94 Code Injection'] : []), ...(has('hijack') ? ['MITRE ATT&CK T1203 Exploitation for Client Execution / T1190 Exploit Public-Facing Application'] : [])];
}
export const fill = (text: string, e: Event, lang: 0 | 1) => text.replace('{n}', String(e.byte ?? '')).replace('{s}', e.secret ? SLOTS[e.secret].tag[lang] : '');
const told = (r: Run, e: Event, lang: 0 | 1) => fill(voice(r.setup.program, e, 'analyst')[lang], e, lang).replace('{a}', `0x${hex(e.addr ?? 0)}`);

export function report(r: Run, lang: 0 | 1): string {
  const t = (x: Text) => x[lang], on = (['canary', 'nx', 'aslr', 'late', 'rotate'] as const).filter(k => r.setup[k]).map(k => `${t(SHIELDS[k].name)} (${SHIELDS[k].real})`);
  const c = classes(r);
  return [`# ${t(REPORT.title)}`, '', `**${t(REPORT.verdict)}:** ${told(r, r.events.at(-1)!, lang)}`, '', `**${t(REPORT.input)}:** \`${list(r.bytes) || '-'}\``, '', `**${t(REPORT.defences)}:** ${on.join(', ') || t(REPORT.none)}`, '',
    `## ${t(REPORT.timeline)}`, '', ...r.events.filter(e => e.kind !== 'write').map(e => `- ${String(e.step).padStart(5)}: ${told(r, e, lang)}`), '',
    ...(c.length ? [`## ${t(REPORT.class)}`, '', ...c.map(x => `- ${x}`), ''] : []), `## ${t(REPORT.advice)}`, '', ...(c.length ? [...(r.events.some(e => e.kind === 'overflow') ? [t(REPORT.fix)] : []), ...(bleeds(r.setup.program) ? [t(REPORT.fixBleed)] : heaps(r.setup.program) ? [t(REPORT.fixFree)] : r.said.some(x => x.secret) ? [t(REPORT.fixLeak)] : [])] : [t(REPORT.ok)]), '', `_${t(REPORT.simulated)}_`, ''].join('\n');
}

const panels: Record<Lens, (l: Look, t: (x: Text) => string) => string> = {
  story({ run, moment, selected, step }, t) {
    if (heaps(run.setup.program)) return `<h3>${t(UI.lockers)}</h3>${bleeds(run.setup.program) ? '' : `<p class="small">${t(UI.keysKey)}</p>`}<ul class="floors">${lockers(run, step, moment).map((l, i) => `<li><button type="button" data-slot="${i * 4}" class="${l.keys.some(k => k !== l.owner) ? 'red' : ''}" aria-pressed="${selected >> 2 === i && selected >= 0}"><b>${i + 1}. ${t(l.owner ? SLOTS[l.owner].tag : UI.never)}</b><span>${l.owner ? t(SLOTS[l.owner].what) : ''}</span>${bleeds(run.setup.program) ? '' : l.keys.map(k => `<span class="${k === l.owner ? 'held' : 'old'}">${t(k === l.owner ? UI.keyOf : UI.oldKey)}: ${t(SLOTS[k].tag)}</span>`).join('')}</button></li>`).join('')}</ul>`;
    const base = run.stackTop - 0x1000, kinds: SlotKind[] = [];
    return `<h3>${t(UI.floors)}</h3><p class="small"><i class="red"></i>${t(UI.redKey)}</p><ul class="floors">${run.slots.map((slot, i) => ({ slot, i })).reverse().map(({ slot, i }) => {
      if (kinds.includes(slot.kind)) return ''; kinds.push(slot.kind);
      const same = run.slots.filter(o => o.kind === slot.kind), red = same.some(o => moment.origin.subarray(o.addr - base, o.addr - base + 4).some(Boolean));
      return `<li><button type="button" data-slot="${i}" class="${red ? 'red' : ''}" aria-pressed="${selected === i}"><b>${t(SLOTS[slot.kind].tag)}</b><span>${t(SLOTS[slot.kind].what)}</span></button></li>`;
    }).join('')}</ul>`;
  },
  attacker({ run, moment, step }, t) {
    const base = run.stackTop - 0x1000, moved = run.setup.aslr && !run.setup.leaked, chat = talks(run.setup.program), known = run.knownAt(step), heap = heaps(run.setup.program), sent = letterAt(run, step);
    const target = (name: Text, value: number, sure: boolean) => `<tr class="${sure ? '' : 'guess'}"><th>${t(name)}</th><td>${value ? hex(value) : '????????'}</td><td>${sure ? '' : t(value ? UI.guess : UI.unknown)}</td></tr>`;
    const text = build(run.setup).text, view = new DataView(text.buffer, text.byteOffset), piece: string[] = [];
    if (known.key) for (let o = run.symbols.turn_key + 16; piece.push(`<tr><th>${hex(known.key + (o - run.symbols.turn_key - 16))}</th><td>${disasm(view.getInt32(o, true), o)}</td></tr>`), view.getInt32(o, true) !== 0x8067; o += 4);
    const spans = heap ? [] : run.slots.map(slot => { const from = slot.addr - run.buffer; return { slot, from, bytes: sent.subarray(from, from + 4) }; }).filter(x => x.bytes.length);
    const bytes = (all: Uint8Array, from: Uint16Array, at: number, n: number) => Array.from(all.subarray(at, at + n), (x, j) => from[at + j] ? `<mark>${hex(x, 2)}</mark>` : hex(x, 2)).join(' ');
    const room = heap ? lockers(run, step, moment) : [];
    const memory = heap ? `<h3>${t(UI.pointers)}</h3><table>${pointers(run).map(k => { const l = room.find(l => l.keys.includes(k)), at = new DataView(moment.data.buffer).getUint32(run.symbols[k] - 0x1000, true); return `<tr class="${l && l.owner !== k ? 'red' : ''}"><th>${k}</th><td>${hex(at)}</td><td>${l && l.owner !== k ? t(UI.pastFree) : ''}</td></tr>`; }).join('')}</table><h3>${t(UI.lockers)}</h3>${room.map((l, i) => `<table><tr><th>${hex(l.addr)}</th><td>${i + 1}. ${t(l.owner ? SLOTS[l.owner].tag : UI.never)}</td></tr>${[0, 8].map(o => `<tr><th>+${o}</th><td>${bytes(moment.data, moment.dataOrigin, l.addr - run.base - 0x1000 + o, 8)}</td></tr>`).join('')}</table>`).join('')}`
      : `<h3>${t(UI.memory)}</h3><table>${run.slots.map(slot => `<tr><th>${hex(slot.addr)}</th><td>${bytes(moment.stack, moment.origin, slot.addr - base, 4)}</td><td>${t(SLOTS[slot.kind].tag)}</td></tr>`).join('')}</table>`;
    const reg = (i: number) => `<tr class="${moment.regOrigin[i] ? 'red' : ''}"><th>${REGISTERS[i]}</th><td>${hex(moment.regs[i])}</td></tr>`;
    const aims = bleeds(run.setup.program) ? `<h3>${t(UI.secrets)}</h3><table><tr class="${known.sure.word ? '' : 'guess'}"><th>${t(UI.wordIs)}</th><td>${known.word || '????????'}</td><td>${known.sure.word ? '' : t(known.word ? UI.yesterday : UI.unknown)}</td></tr></table>` : `<h3>${t(UI.targets)}</h3><table>${target(UI.vaultFn, known.vault, known.sure.code)}${known.key ? target(UI.keyAt, known.key, known.sure.code) : ''}${target(heap ? UI.noteAt : UI.bufferAt, known.buffer, known.sure.stack)}${chat && !heap && run.setup.canary ? target(UI.canaryIs, known.canary, known.sure.canary) : ''}</table>${moved && !(known.sure.code && known.sure.stack) ? `<p class="small">${t(UI.stale)}</p>` : ''}`;
    return `${aims}
      ${spans.length ? `<h3>${t(UI.map)}</h3><table>${spans.map(x => `<tr class="${x.slot.kind === 'name' ? '' : 'red'}"><th>+${x.from}</th><td>${list(x.bytes)}</td><td>${esc([...x.bytes].map(char).join(''))}</td><td>${t(SLOTS[x.slot.kind].tag)}</td></tr>`).join('')}</table>` : ''}
      ${piece.length ? `<h3>${t(UI.piece)}</h3><table class="asm">${piece.join('')}</table>` : ''}
      ${memory}
      <h3>${t(UI.registers)}</h3><table class="regs"><tr><th>pc</th><td>${hex(moment.pc)}</td></tr>${[1, 2, 8, 10, 15, 17].map(reg).join('')}</table>`;
  },
  analyst({ run, step, lang }, t) {
    const seen = run.events.filter(e => e.step <= step && e.kind !== 'write'), over = step === run.steps, alerts = seen.filter(e => level(e) !== 'info');
    return `<h3>${t(UI.log)}</h3>${alerts.length ? '' : `<p class="small">${t(UI.none)}</p>`}<ol class="log">${seen.map(e => `<li class="${level(e)}"><time>${e.step}</time><span>${told(run, e, lang)}</span></li>`).join('')}</ol>
      ${over && alerts.length ? `<h3>${t(REPORT.class)}</h3><ul class="small">${classes(run).map(c => `<li>${c.replace('&', '&amp;')}</li>`).join('')}</ul>` : ''}${over ? `<button type="button" data-do="copy">${t(UI.copy)}</button>` : ''}`;
  },
  coder({ run, moment, step }, t) {
    const pc = moment.pc, at = where(run, pc), b = build(run.setup), stackBase = run.stackTop - 0x1000;
    // Inside a system call the C view stays on the line of the program that asked for it.
    let current = 0;
    for (let i = step, w = at; i >= 0 && !current; w = where(run, run.trace[--i * 4])) if (w?.file === fileOf(run.setup.program)) current = w.line;
    const rows = source(run.setup.program).map((line, i) => `<div class="${current === i + 1 ? 'now' : ''}"><i>${i + 1}</i>${esc(line) || ' '}</div>`).join('');
    const dataBase = run.base + 0x1000;
    const code = at ? { bytes: b.text, from: run.base } : pc >= dataBase && pc + 4 <= dataBase + 0x1000 ? { bytes: moment.data, from: dataBase } : pc >= stackBase && pc + 4 <= run.stackTop ? { bytes: moment.stack, from: stackBase } : null;
    let asm = `<p class="small">0x${hex(pc)}: ${t(UI.nowhere)}</p>`;
    if (code) {
      const view = new DataView(code.bytes.buffer, code.bytes.byteOffset, code.bytes.length), here = pc - code.from & ~3;
      asm = (at ? '' : `<p class="small bad">${t(UI.notOurs)}</p>`) + `<table class="asm">${[-2, -1, 0, 1, 2, 3].map(d => here + d * 4).filter(o => o >= 0 && o + 4 <= code.bytes.length).map(o => `<tr class="${o === here ? 'now' : ''}"><th>${hex(code.from + o)}</th><td>${disasm(view.getInt32(o, true), code.from + o)}</td></tr>`).join('')}</table>`;
    }
    return `<h3>${t(UI.sourceCode)}${at ? `: <code>${at.fn}()</code>` : ''}</h3><div class="source" tabindex="0">${rows}</div><h3>${t(UI.assembly)}</h3>${asm}`;
  },
};
export const lensPanel = (lens: Lens, look: Look) => panels[lens](look, x => x[look.lang]);
