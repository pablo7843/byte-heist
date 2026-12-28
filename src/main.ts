import './style.css';
import wasmUrl from './core.wasm?url';
import { answer, bleeds, consumed, encode, heaps, hex, load, lockers, MAX_INPUT, maxLetters, output, run, seek, talks, turns, type Event, type Moment, type Patch, type Run, type Said, type Setup } from './machine.ts';
import { cost, fine, marked, MISSIONS, NONE, patchesFor, PRICE, solved, visit, type Mission, type Piece, type Role, type Shield, type Text, type Visitor } from './missions.ts';
import { fill, lensPanel, report } from './lenses.ts';
import { floorAt, H, Scene, W } from './scene.ts';
import { PAL, S } from './sprites.ts';
import { LENSES, ORDERS, ordersOf, ROLES, shieldFor, shieldsOf, SLOTS, UI, voice as voiceOf, type Lens } from './texts.ts';

const app = document.querySelector<HTMLElement>('#app')!;
const store = {
  // The game has had other names: progress saved then still counts.
  get: (k: string) => { try { return ['byteheist', 'robabyte', 'canario'].map(n => localStorage.getItem(`${n}.${k}`)).find(v => v !== null) ?? null; } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(`byteheist.${k}`, v); } catch { /* private mode: play on without saving */ } },
};
let lang: 0 | 1 = (store.get('lang') ?? (navigator.language.startsWith('es') ? 'es' : 'en')) === 'es' ? 0 : 1;
const done = new Set((store.get('done') ?? '').split(',').filter(id => MISSIONS.some(m => m.id === id)));
const T = (t: Text) => t[lang];
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const still = matchMedia('(prefers-reduced-motion: reduce)');

const LAB = 'lab';
interface Night { visitor: Visitor; run: Run }
interface State {
  mission: Mission | null; lens: Lens; run: Run; moment: Moment; step: number; playing: boolean; selected: number; foe: boolean;
  input: string; setup: Setup; nights: Night[]; watching: number; question: number; note: string; hints: number; verdict: '' | 'won' | 'lost'; told: '' | 'won' | 'lost'; sent: boolean; seed: number;
  /** Letters already delivered in this conversation, and how many of their answers have been heard. */
  talk: string[]; heard: number;
}
let s: State | null = null;
/** The front page plays a real robbery in a loop. */
let demo: { run: Run; moment: Moment; event: Event; step: number } | null = null;
let scene: Scene | null = null;

const icon = (name: string, size = 2, col: string = PAL.y) => {
  const rows = S[name];
  const cells = rows.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map(m => `<path fill="${m[1] === 'x' ? col : PAL[m[1]]}" d="M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z"/>`)).join('');
  return `<svg class="px" width="${rows[0].length * size}" height="${rows.length * size}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${cells}</svg>`;
};

// ── Screens ────────────────────────────────────────────────────────────────
const top = (inside: string) => `<header><a class="logo" href="#">${icon('run1', 2)}<span>BYTE HEIST</span></a><nav>${inside}<button data-do="lang" lang="${lang ? 'es' : 'en'}">${lang ? 'Español' : 'English'}</button></nav></header>`;

function home() {
  s = null;
  const column = (role: Role) => `<section class="role ${role}"><h2>${icon(ROLES[role].sprite, 3, PAL.c)}${T(ROLES[role].name)}</h2><p>${T(ROLES[role].what)}</p><ol>${MISSIONS.filter(m => m.role === role).map(m => `<li><a href="#${m.id}"${done.has(m.id) ? ' class="done"' : ''}><span>${T(m.title)}</span>${done.has(m.id) ? `<small>${icon('tick', 2, PAL.n)}${T(UI.done)}</small>` : ''}</a></li>`).join('')}</ol></section>`;
  app.innerHTML = `${top(`<a class="btn" href="#${LAB}">${T(UI.lab)}</a>`)}<main class="home"><div class="hero"><div><h1>${T(UI.tagline)}</h1><p class="intro">${T(UI.intro)}</p><p><a class="btn main" href="#${(MISSIONS.find(m => !done.has(m.id)) ?? MISSIONS[0]).id}">${T(UI.start)}</a></p></div><canvas role="img" aria-label="${T(UI.demo)}"></canvas></div><div class="board">${(Object.keys(ROLES) as Role[]).map(column).join('')}</div><p class="safe">${T(UI.safe)}</p></main>`;
  scene = new Scene($('canvas'));
  const r = run({ ...NONE, program: 'door', input: `${'A'.repeat(20)}{vault}` }), e = still.matches ? r.events.at(-1)! : r.events[1];
  demo = { run: r, event: e, step: e.step, moment: seek(e.step) }; wait = 1;
}

function open(mission: Mission | null) {
  demo = null;
  const setup: Setup = { ...NONE, ...(mission?.role === 'attacker' ? mission.defences : {}), ...(mission?.role === 'analyst' ? mission.setup : { input: '' }), program: mission?.program ?? 'door' };
  s = { mission, lens: mission ? ROLES[mission.role].lens : 'story', setup, input: '', nights: [], watching: -1, question: 0, note: '', hints: 0, verdict: '', told: '', sent: false, talk: [], heard: 0, seed: 1 + Math.floor(Math.random() * 1e9), selected: -1, foe: true, playing: false, step: 0, run: null!, moment: null! };
  if (mission?.role === 'coder') s.setup.patch = patchesFor(mission.program)[0].patch;
  app.innerHTML = `${top(`<a class="btn" href="#">${T(UI.missions)}</a>`)}<main class="play"><section id="side" class="panel"></section>
    <section id="stage"><canvas role="img" aria-label="${T(heaps(setup.program) ? UI.cloakroom : UI.tower)}"></canvas><p id="voice"></p>
      <div id="time"><input type="range" min="0" aria-label="${T(UI.time)}"><div class="marks" aria-hidden="true"></div><div class="keys">
        ${[['back', UI.back, '«'], ['stepBack', UI.stepBack, '‹'], ['play', UI.play, '▶'], ['stepFwd', UI.stepFwd, '›'], ['fwd', UI.fwd, '»']].map(([d, l, c]) => `<button data-do="${d}" title="${T(l as Text)}" aria-label="${T(l as Text)}">${c}</button>`).join('')}<output></output></div></div>
      <p id="pick"></p></section>
    <section id="lens" class="panel"><div class="tabs" role="tablist" aria-label="${T(UI.view)}">${(Object.keys(LENSES) as Lens[]).map(l => `<button role="tab" data-lens="${l}" aria-controls="view">${icon(LENSES[l].sprite, 1.5, PAL.c)}<span>${T(LENSES[l].name)}</span></button>`).join('')}</div><div id="view" role="tabpanel"></div></section></main>`;
  const canvas = $<HTMLCanvasElement>('canvas'); scene = new Scene(canvas);
  canvas.addEventListener('click', e => { const b = canvas.getBoundingClientRect(); pick(floorAt(s!.run, (e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H)); });
  $<HTMLInputElement>('#time input').addEventListener('input', e => { s!.playing = false; go(+(e.target as HTMLInputElement).value); });
  show({ ...s.setup, seed: s.seed }, mission?.role !== 'guard' && mission?.role !== 'coder');
  side();
  scrollTo(0, 0);
}
const $ = <E extends HTMLElement>(q: string) => app.querySelector<E>(q)!;

/** Loads a run and leaves it where the letter starts being read. */
function show(setup: Setup, foe: boolean, play = false, turn = 0) {
  const r = s!.run = run(setup);
  Object.assign(s!, { foe, playing: play, selected: -1 });
  $<HTMLInputElement>('#time input').max = String(r.steps);
  $('#time .marks').innerHTML = r.events.filter(e => e.kind !== 'write').map(e => `<i class="${tone(e)}" style="left:${e.step / r.steps * 100}%"></i>`).join('');
  go(turns(r)[turn] ?? r.events[1].step);
}
const tone = (e: Event) => ['start', 'enter', 'greet', 'exit', 'ask', 'waiting', 'echo', 'alloc', 'free', 'login'].includes(e.kind) ? 'calm' : ['alarm', 'noexec'].includes(e.kind) ? 'guarded' : 'bad';
const now = () => s!.run.events.findLast(e => e.step <= s!.step)!;

let wait = 0;
function go(step: number) {
  const { run: r } = s!;
  s!.step = Math.max(0, Math.min(r.steps, step));
  s!.moment = seek(s!.step);
  const e = now(); wait = e.kind === 'write' ? 0.11 : 1.5;
  if (s!.step === r.steps) { s!.playing = false; finish(); }
  moment();
}

function moment() {
  const { run: r, step, lens } = s!, e = now();
  const line = voiceOf(r.setup.program, e, lens), heap = heaps(r.setup.program);
  const voice = $('#voice');
  voice.className = tone(e); voice.setAttribute('aria-live', s!.playing && e.kind === 'write' ? 'off' : 'polite');
  voice.innerHTML = `${icon(LENSES[lens].sprite, 2, PAL.c)}<span>${fill(T(line), e, lang).replace('{a}', `<code>0x${hex(e.addr ?? 0)}</code>`)}</span>`;
  $<HTMLInputElement>('#time input').value = String(step);
  $('#time output').textContent = `${T(UI.instruction)} ${step} ${T(UI.of)} ${r.steps}`;
  const play = $('[data-do=play]'); play.textContent = s!.playing ? '❚❚' : '▶'; play.setAttribute('aria-label', T(s!.playing ? UI.pause : UI.play)); play.title = T(s!.playing ? UI.pause : UI.play);
  const own = heap && s!.selected >= 0 ? lockers(r, step, s!.moment)[s!.selected >> 2] : null, slot = own ? { kind: own.owner ?? 'locker' as const } : r.slots[s!.selected], said = output(r, step);
  $('#pick').innerHTML = slot ? `<b>${T(SLOTS[slot.kind].tag)}</b> ${T(SLOTS[slot.kind].what)}` : said ? `<b>${T(UI.said)}:</b> <q>${talks(r.setup.program) ? aloud(answer(r, step)) : esc(said)}</q>` : T(heap ? UI.pickLocker : UI.pickFloor);
  app.querySelectorAll('[data-lens]').forEach(b => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.lens === lens)));
  const view = $('#view'); view.dataset.kind = lens;
  view.innerHTML = lensPanel(lens, { run: r, step, moment: s!.moment, lang, selected: s!.selected });
  const line2 = view.querySelector<HTMLElement>('.source .now'); if (line2) { const box = line2.parentElement!; box.scrollTop = line2.offsetTop - box.offsetTop - box.clientHeight / 2; }
}
/** What he said, with the bytes that slipped out in yellow. */
const aloud = (said: Said[]) => {
  let html = '', plain: number[] = [];
  const flush = () => { html += esc(new TextDecoder().decode(Uint8Array.from(plain)).replace(/[\p{Cc}\ufffd]/gu, '·')); plain = []; };
  for (const c of said) if (c.secret) { flush(); html += `<mark class="secret">${bleeds(s!.setup.program) && c.byte > 31 && c.byte < 127 ? esc(String.fromCharCode(c.byte)) : hex(c.byte, 2)}</mark>`; } else plain.push(c.byte);
  flush();
  return html;
};
function pick(i: number) { s!.selected = i === s!.selected ? -1 : i; moment(); }

function win() { s!.verdict = 'won'; if (s!.mission) { done.add(s!.mission.id); store.set('done', [...done].join(',')); } }
/** The end of a recording: an attack is judged here; nights and fixes were already judged. */
function finish() {
  const m = s!.mission, waiting = s!.run.outcome === 'waiting';
  if (s!.sent && s!.heard < s!.talk.length) { s!.heard = s!.talk.length; if (waiting || !m) return side(); }
  if (waiting || m?.role !== 'attacker' || !s!.sent || s!.verdict === 'won') return;
  if (solved(m, s!.run)) win(); else { s!.verdict = 'lost'; s!.note = s!.run.outcome === 'vault' ? T(UI.otherWay) : T(UI.tryAgain); }
  side();
}

// ── Left panel ─────────────────────────────────────────────────────────────
const PIECES: Record<Piece, Text> = { vault: ['Caja', 'Vault'], buffer: ['Mi nombre', 'My name'], code: ['Órdenes', 'Orders'], key: ['Llave', 'Key'], canary: ['Canario', 'Canary'], password: ['Contraseña', 'Password'] };
const pieceName = (p: Piece) => T(p === 'buffer' && heaps(s!.setup.program) ? ['Mi nota', 'My note'] : PIECES[p]);
/** An order of the cloakroom reads as what it does, not as the letter that asks for it. */
const spoken = (text: string) => heaps(s!.setup.program) && text ? `<b>${T(ORDERS[text[0]]?.name ?? UI.nothing)}</b> ${esc(text.slice(1))}` : esc(text) || `<em>${T(heaps(s!.setup.program) ? UI.bye : UI.empty)}</em>`;
/** A conversation is over when the program has ended or the doorman has read all the letters he accepts. */
const over = () => s!.talk.length >= maxLetters(s!.setup.program) || s!.talk.length > 0 && s!.run.outcome !== 'waiting';
const ready = (p: Piece) => {
  if (p !== 'canary' && p !== 'password') return true;
  const known = s!.run.knownAt(turns(s!.run)[s!.heard] ?? Infinity);
  return p === 'password' ? !!s!.setup.leaked || !over() && known.sure.word : !over() && known.sure.canary;
};
function conversation() {
  if (!s!.talk.length) return '';
  const from = turns(s!.run), said = (i: number) => aloud(s!.run.said.filter(c => c.step > from[i] && c.step <= (from[i + 1] ?? Infinity)));
  return `<h3>${T(UI.talk)}</h3><p class="small"><i class="key"></i>${T(UI.secretKey)}</p><ol class="talk">${s!.talk.map((text, i) => `<li><span class="mine">${spoken(text)}</span>${text && (!heaps(s!.setup.program) || text.length > 1) ? `<button type="button" data-reuse="${i}">${T(UI.reuse)}</button>` : ''}<q>${i < s!.heard ? said(i) || T(UI.nothing) : T(UI.hears)}</q></li>`).join('')}</ol>`;
}
const letter = (pieces: Piece[], chat = talks(s!.setup.program)) => `${chat ? conversation() : ''}<form data-form="letter"><label for="letter">${T(bleeds(s!.setup.program) ? UI.pulseText : heaps(s!.setup.program) ? UI.actText : UI.letter)}${chat ? ` (${over() ? 1 : s!.talk.length + 1} ${T(UI.of)} ${maxLetters(s!.setup.program)})` : ''}</label><input id="letter" value="${esc(s!.input)}" maxlength="400" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="size">
  <div class="row"><button type="button" data-add="AAAA">+ ${T(UI.filler)}</button>${pieces.map(p => `<button type="button" class="piece" data-add="{${p}}"${ready(p) ? '' : ` disabled title="${T(UI.unknown)}"`}>+ ${pieceName(p)}</button>`).join('')}<button type="button" data-do="clear">${T(UI.clear)}</button></div>
  <p class="small"><b id="size">${size()}</b>. ${T(UI.raw)}</p>${chat && over() ? `<p class="small">${T(UI.nightOver)}</p>` : ''}${heaps(s!.setup.program) ? `<p class="small">${T(bleeds(s!.setup.program) ? UI.pulseHelp : UI.actHelp)}</p><h3>${T(UI.act)}</h3>` : ''}<div class="row">${heaps(s!.setup.program) ? ordersOf(s!.setup.program).map(([k, o]) => `<button type="button" data-order="${k}"${o.text ? ' class="main"' : ''}>${T(o.name)}</button>`).join('') : `<button class="main">${T(UI.send)}</button>`}${chat && s!.talk.length ? `${over() ? '' : `<button type="button" data-do="agree">${T(heaps(s!.setup.program) ? UI.bye : UI.agree)}</button>`}<button type="button" data-do="newNight">${T(UI.newNight)}</button>` : ''}</div></form>`;
const size = () => { const n = encode(s!.input, { vault: 0, buffer: 0, key: 0, canary: 0, word: '' }).length; return `${n}${n >= MAX_INPUT ? ' (max.)' : ''} ${T(UI.bytes)}`; };

function shields(locked: Partial<Record<Shield, Text>> = {}, priced = false) {
  return `<div class="shields">${shieldsOf(s!.setup.program).map(k => {
    const on = k === 'patch' ? s!.setup.patch === 1 : !!s!.setup[k], shield = shieldFor(k, s!.setup.program);
    return `<button type="button" data-shield="${k}" aria-pressed="${on}"${locked[k] ? ' disabled' : ''}>${icon(shield.sprite, 2, PAL.a)}<span><b>${T(shield.name)}</b> <small>${shield.real}</small><br>${T(locked[k] ?? shield.what)}</span>${priced ? `<em>${PRICE[k]}</em>` : ''}</button>`;
  }).join('')}</div>`;
}
const patches = () => `<div class="shields">${patchesFor(s!.setup.program).map(p => `<button type="button" data-patch="${p.patch}" aria-pressed="${s!.setup.patch === p.patch}"><span><b>${T(p.name)}</b><pre>${esc(p.code)}</pre></span></button>`).join('')}</div>`;

function visitors(list: Visitor[]) {
  return `<h3>${T(UI.tonight)}</h3><ul class="visitors">${list.map((v, i) => {
    const night = s!.nights[i], ok = night && fine(v, night.run);
    const what = !night ? UI.waiting : v.foe ? (!ok ? night.run.outcome === 'vault' ? UI.robbed : UI.spied : night.run.outcome === 'exit' ? UI.harmless : UI.stopped) : ok ? UI.served : night.run.outcome === 'vault' ? UI.accident : UI.crashed;
    return `<li class="${night ? ok ? 'good' : 'bad' : ''}">${icon(v.foe ? 'run1' : 'guest', 2)}<span><b>${T(v.name)}</b> <small>${T(v.spy ? UI.spy : v.foe ? UI.thief : UI.customer)}${v.leaked ? `, ${T(bleeds(s!.setup.program) ? UI.hadWord : UI.informed)}` : ''}</small><br>${T(what)}</span>${night ? `<button type="button" data-watch="${i}" aria-pressed="${s!.watching === i}">${T(UI.watch)}</button>` : ''}</li>`;
  }).join('')}</ul>`;
}

function controls(m: Mission | null): string {
  if (!m) return `<fieldset><legend>${T(UI.program)}</legend><div class="row">${(['door', 'vip', 'echo', 'safe', 'desk', 'bell', 'pulse'] as const).map(p => `<button type="button" data-program="${p}" aria-pressed="${s!.setup.program === p}">${T({ door: UI.doorProg, vip: UI.vipProg, echo: UI.chatProg, safe: UI.safeProg, desk: UI.deskProg, bell: UI.bellProg, pulse: UI.pulseProg }[p])}</button>`).join('')}</div></fieldset><h3>${T(UI.defences)}</h3>${shields()}<label class="check"><input type="checkbox" data-leak${s!.setup.leaked ? ' checked' : ''}> ${T(bleeds(s!.setup.program) ? UI.knowsWord : UI.leaked)}</label>${letter(bleeds(s!.setup.program) ? ['password'] : ['vault', 'buffer', 'code', ...(s!.setup.program === 'safe' ? ['key'] as const : []), ...(talks(s!.setup.program) && !heaps(s!.setup.program) && s!.setup.canary ? ['canary'] as const : [])])}`;
  if (m.role === 'attacker') return letter(m.pieces);
  if (m.role === 'guard') {
    const left = m.coins - cost(s!.setup);
    return `<p class="coins">${T(UI.coins)}: <b>${left}</b> ${T(UI.of)} ${m.coins}</p>${shields(m.locked, true)}${visitors(m.visitors)}<button class="main" data-do="night">${T(UI.open)}</button>`;
  }
  if (m.role === 'coder') return `${patches()}${visitors(m.visitors)}<button class="main" data-do="night">${T(UI.compile)}</button>`;
  return `<ol class="questions">${m.questions.slice(0, s!.question + 1).map((q, i) => {
    const past = i < s!.question || s!.verdict === 'won';
    return `<li class="${past ? 'good' : ''}"><p>${T(q.ask)}</p>${past ? `<p class="why">${T(q.why)}</p>` : q.mark ? `<button class="main" data-do="mark">${T(UI.mark)}</button>` : q.options!.map((o, j) => `<button type="button" data-answer="${j}">${T(o)}</button>`).join('')}</li>`;
  }).join('')}</ol>`;
}

function side() {
  const m = s!.mission, next = MISSIONS[MISSIONS.indexOf(m!) + 1], won = s!.verdict === 'won';
  const verdict = s!.verdict ? `<div class="verdict ${s!.verdict}" tabindex="-1"><h3>${T(won ? UI.won : UI.lost)}</h3><p>${won && m ? T(m.lesson) : s!.note}</p>${won ? `<p class="row">${next ? `<a class="btn main" href="#${next.id}">${T(UI.next)}</a>` : `<a class="btn main" href="#${LAB}">${T(UI.lab)}</a>`}</p>` : ''}</div>` : s!.note ? `<p class="note" role="status">${s!.note}</p>` : '';
  const hints = m ? `<div class="hints">${m.hints.slice(0, s!.hints).map(h => `<p>${T(h)}</p>`).join('')}${s!.hints < m.hints.length && !won ? `<button type="button" data-do="hint">${T(UI.hint)}</button>` : ''}</div>` : '';
  const typing = document.activeElement?.id === 'letter' ? $<HTMLInputElement>('#letter').selectionStart : null;
  $('#side').innerHTML = `<h1>${T(m ? m.title : UI.lab)}</h1><p>${T(m ? m.brief : UI.labBrief)}</p>${verdict}${controls(m)}${hints}`;
  if (typing !== null && !s!.verdict) { const f = app.querySelector<HTMLInputElement>('#letter'); f?.focus({ preventScroll: true }); f?.setSelectionRange(typing, typing); }
  // On a phone the panels are stacked: bring the result into view, but only when it is news.
  if (s!.verdict && s!.verdict !== s!.told) { const v = $('.verdict'); v.focus({ preventScroll: true }); if (innerWidth < 900) v.scrollIntoView({ block: 'center' }); }
  s!.told = s!.verdict;
}

// ── What people do ─────────────────────────────────────────────────────────
const fresh = () => Object.assign(s!, { verdict: '', note: '', nights: [], watching: -1 });
function watch(i: number, play: boolean) {
  const { visitor, run: r } = s!.nights[i]; s!.watching = i;
  show(r.setup, !!visitor.foe, play); side();
}
function beat(direction: 1 | -1) {
  const { run: r, step } = s!; s!.playing = false;
  go(direction > 0 ? (r.events.find(e => e.step > step)?.step ?? r.steps) : (r.events.findLast(e => e.step < step)?.step ?? 0));
}
const actions: Record<string, () => void> = {
  lang() { lang = lang ? 0 : 1; store.set('lang', lang ? 'en' : 'es'); route(); },
  back: () => beat(-1), fwd: () => beat(1),
  stepBack() { s!.playing = false; go(s!.step - 1); }, stepFwd() { s!.playing = false; go(s!.step + 1); },
  play() { const again = s!.step >= s!.run.steps; s!.playing = !s!.playing; if (again) go(s!.run.events[1].step); else moment(); },
  clear() { s!.input = ''; const f = $<HTMLInputElement>('#letter'); f.value = ''; $('#size').textContent = size(); f.focus(); },
  agree: () => deliver(''),
  newNight() { fresh(); startNight(); side(); show({ ...s!.setup, input: '', seed: s!.seed }, true); $('#letter').focus(); },
  hint() { s!.hints++; side(); },
  night() {
    const m = s!.mission; if (m?.role !== 'guard' && m?.role !== 'coder') return;
    fresh(); s!.seed++;
    s!.nights = m.visitors.map(visitor => ({ visitor, run: visit(m.program, s!.setup, visitor, s!.seed) }));
    const bad = s!.nights.findIndex(n => !fine(n.visitor, n.run));
    if (bad < 0) win(); else { s!.verdict = 'lost'; s!.note = T(UI.tryAgain); }
    watch(bad < 0 ? m.visitors.findIndex(v => v.foe) : bad, true);
  },
  mark() {
    const m = s!.mission; if (m?.role !== 'analyst') return;
    const kind = m.questions[s!.question].mark!, at = s!.run.events.find(e => e.kind === kind)!.step;
    if (marked(s!.run, kind, s!.step)) advance(); else { s!.note = T(s!.step < at ? UI.notYet : UI.tooLate); side(); }
  },
  async copy() {
    const button = $('[data-do=copy]');
    try { await navigator.clipboard.writeText(report(s!.run, lang)); button.textContent = T(UI.copied); } catch { button.textContent = T(UI.copyFail); }
  },
};
const startNight = () => Object.assign(s!, { seed: s!.seed + 1, talk: [], heard: 0, sent: false });
/** One letter: the whole program, or one turn of the conversation. The night stays the same until it ends. */
function deliver(text: string) {
  if (!s) return;
  const chat = talks(s.setup.program);
  if (!chat || over()) startNight();
  fresh(); s.sent = true;
  if (chat) { s.talk.push(text); if (!heaps(s.setup.program) || text.length > 1) s.input = ''; }
  show({ ...s.setup, input: chat ? s.talk.map(l => `${l}\n`).join('') : text, seed: s.seed }, true, true, s.talk.length - 1);
  side(); toStage();
}
const toStage = () => { if (innerWidth < 900) $('#stage').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' }); };
function advance() {
  const m = s!.mission; if (m?.role !== 'analyst') return;
  s!.note = ''; if (s!.question + 1 < m.questions.length) s!.question++; else win();
  side();
}

app.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return;
  const d = b.dataset;
  if (d.do) return void actions[d.do]?.();
  if (!s) return;
  if (d.lens) { s.lens = d.lens as Lens; return moment(); }
  if (d.slot) return pick(+d.slot);
  if (d.watch) { watch(+d.watch, true); return toStage(); }
  if (d.order) return deliver(d.order + (ORDERS[d.order].text ? s.input : ''));
  if (d.reuse) { s.input = heaps(s.setup.program) ? s.talk[+d.reuse].slice(1) : s.talk[+d.reuse]; const f = $<HTMLInputElement>('#letter'); f.value = s.input; $('#size').textContent = size(); return f.focus(); }
  if (d.add) {
    const f = $<HTMLInputElement>('#letter'); f.setRangeText(d.add, f.selectionStart ?? f.value.length, f.selectionEnd ?? f.value.length, 'end');
    s.input = f.value; $('#size').textContent = size(); return f.focus();
  }
  if (d.answer) {
    const m = s.mission; if (m?.role !== 'analyst') return;
    if (+d.answer === m.questions[s.question].answer) advance(); else { s.note = T(UI.wrong); side(); }
    return;
  }
  // Any other button, such as the one that sends the letter, must leave the conversation alone.
  if (!d.patch && !d.program && !d.shield) return;
  Object.assign(s, { talk: [], heard: 0, sent: false });
  const before = s.setup, refocus = (q: string) => { side(); $(q)?.focus(); };
  if (d.patch) { fresh(); s.setup = { ...before, patch: +d.patch as Patch }; refocus(`[data-patch="${d.patch}"]`); }
  else if (d.program) { s.setup = { ...before, program: d.program as Setup['program'] }; refocus(`[data-program="${d.program}"]`); }
  else {
    const k = d.shield as Shield, after = { ...before, [k]: k === 'patch' ? (before.patch ? 0 : 1) : !before[k] };
    const m = s.mission; if (m) fresh();
    if (m?.role === 'guard' && cost(after) > m.coins) s.note = T(UI.tooDear); else s.setup = after;
    refocus(`[data-shield="${k}"]`);
  }
  show({ ...s.setup, input: '', seed: s.seed }, s.foe);
});
app.addEventListener('input', e => { const f = e.target as HTMLInputElement; if (!s) return; if (f.id === 'letter') { s.input = f.value; $('#size').textContent = size(); } else if (f.matches('[data-leak]')) { s.setup = { ...s.setup, leaked: f.checked }; if (bleeds(s.setup.program)) side(); } });
app.addEventListener('submit', e => {
  e.preventDefault(); if (s && !heaps(s.setup.program)) deliver(s.input);
});

let last = 0;
function frame(t: number) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (s && scene) {
    if (s.playing && (wait -= dt) <= 0) { const n = s.run.events.find(e => e.step > s!.step); go(n ? n.step : s.run.steps); }
    scene.draw({ run: s.run, moment: s.moment, event: now(), read: consumed(s.run, s.step), selected: s.selected, lang, foe: s.foe, still: still.matches }, t / 1000, dt);
  }
  if (demo && scene) {
    if (!still.matches && (wait -= dt) <= 0) {
      const e = demo.run.events[demo.run.events.indexOf(demo.event) + 1] ?? demo.run.events[1];
      demo = { ...demo, event: e, step: e.step, moment: seek(e.step) }; wait = e.kind === 'write' ? 0.16 : e.kind === 'vault' ? 4 : 0.8;
    }
    scene.draw({ ...demo, read: consumed(demo.run, demo.step), selected: -1, lang, foe: true, still: still.matches }, t / 1000, dt);
  }
  requestAnimationFrame(frame);
}

function route() {
  document.documentElement.lang = lang ? 'en' : 'es';
  const id = location.hash.slice(1), m = MISSIONS.find(x => x.id === id);
  document.title = `${m ? `${T(m.title)} · ` : id === LAB ? `${T(UI.lab)} · ` : ''}Byte Heist`;
  if (m || id === LAB) open(m ?? null); else home();
}

try {
  await load(await (await fetch(wasmUrl)).arrayBuffer());
  addEventListener('hashchange', route); route(); requestAnimationFrame(frame);
} catch (error) { console.error(error); app.innerHTML = `<main class="home"><p>${T(UI.broken)}</p></main>`; }
