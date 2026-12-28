// The stage: the stack as a tower, the processor as a doorman, the input as a letter painted red.
import { bake, C, P, rng } from './kit.ts';
import { answer, bleeds, heaps, hex, lockerOf, lockers, talks, type Event, type Moment, type Run } from './machine.ts';
import { SLOTS } from './texts.ts';

export const W = 336, H = 208;
/** The cloakroom: where the lockers start, and how big each one is. */
const LX = 84, LW = 150, LY = 54, LH = 33;
const GROUND = 190, FLOOR = 13, TX = 126, TW = 92, VX = 292;
export interface View { run: Run; moment: Moment; event: Event; read: number; selected: number; lang: 0 | 1; foe: boolean; still: boolean }

const sky = () => bake(W, H, p => {
  const R = rng(11);
  ['#0a0d1c', '#0e1328', '#141b38', '#1d2648', '#2a3158'].forEach((c, i) => { const h = Math.ceil(GROUND / 5); p.r(0, i * h, W, h, c); if (i) { p.dots(0, i * h - 3, W, 3, c); p.dots(0, i * h - 6, W, 3, c, 4); } });
  for (let i = 0; i < 70; i++) p.r(R() * W, R() * 110, 1, 1, R() > 0.7 ? '#cfd8ff' : '#5a6699');
  p.disc(40, 32, 11, '#f0e6b4'); p.disc(36, 29, 9, '#0e1328');
  for (const [min, max, col, win] of [[40, 90, '#121a33', '#2b3966'], [16, 50, '#18223f', '#d8a657']] as [number, number, string, string][])
    for (let x = -4; x < W;) {
      const w = 13 + Math.floor(R() * 18), h = min + Math.floor(R() * (max - min)), y = GROUND - h;
      p.r(x, y, w, h, col); if (R() > 0.6) p.r(x + w / 2, y - 6, 1, 6, col);
      for (let j = y + 4; j < GROUND - 4; j += 5) for (let i = x + 3; i < x + w - 3; i += 4) if (R() < 0.22) p.r(i, j, 2, 2, win);
      x += w + Math.floor(R() * 3);
    }
  // Street lamp: it keeps the visitor readable against the city
  for (let y = 0; y < 34; y++) p.dots(16 - y / 2.4, GROUND - 34 + y, y / 1.2 + 4, 1, '#8a7d3a', y % 2 ? 2 : 3);
  p.r(0, GROUND - 38, 2, 38, '#4a5896'); p.r(0, GROUND - 38, 20, 2, '#4a5896'); p.r(14, GROUND - 36, 8, 2, C.y);
  p.r(0, GROUND, W, H - GROUND, '#0b0f1e'); p.r(0, GROUND, W, 2, '#3a4675');
  for (let i = 0; i < W; i += 12) p.r(i + 3, GROUND + 8, 6, 1, '#1d2747');
});

const printable = (b: number) => b > 32 && b < 127;
/** Top edge of a floor; floor 0 is at street level. */
export const floorY = (i: number) => GROUND - 5 - (i + 1) * FLOOR;
export function floorAt(run: Run, x: number, y: number) {
  if (heaps(run.setup.program)) { const n = Math.floor((y - LY) / LH), w = Math.floor((x - LX) / (LW / 4)); return n >= 0 && n < 4 && w >= 0 && w < 4 ? n * 4 + w : -1; }
  const i = Math.floor((GROUND - 5 - y) / FLOOR);
  return x > TX - 46 && x < TX + TW + 24 && i >= 0 && i < run.slots.length ? i : -1;
}

export class Scene {
  private p: P; private sky = sky(); private x = TX + TW + 6; private y = GROUND; private door = 0; private since = 0; private kind = '';
  constructor(canvas: HTMLCanvasElement) { canvas.width = W; canvas.height = H; this.p = new P(canvas.getContext('2d')!); }

  draw(v: View, t: number, dt: number) {
    const { p } = this, { run, event, moment } = v, k = event.kind, n = run.slots.length, stackBase = run.stackTop - 0x1000;
    if (k !== this.kind) { this.kind = k; this.since = 0; } else this.since += dt;
    const s = this.since, blink = !v.still && Math.floor(t * 5) % 2 === 0, ease = v.still ? 1 : 1 - Math.exp(-14 * dt);
    p.img(this.sky);

    // Vault building
    const open = k === 'vault'; this.door += ((open ? 1 : 0) - this.door) * (v.still ? 1 : 1 - Math.exp(-6 * dt));
    p.box(VX - 32, GROUND - 74, 70, 74, '#26305a', '#4a5896', '#1a2142'); p.r(VX - 36, GROUND - 78, 78, 5, '#4a5896'); p.r(VX - 36, GROUND - 78, 78, 1, '#8090d0');
    p.tc(v.lang ? 'VAULT' : 'CAJA', VX + 3, GROUND - 69, C.y);
    p.disc(VX + 3, GROUND - 31, 24, C.k); p.disc(VX + 3, GROUND - 31, 22, open ? '#5a3a12' : '#0b0f1e');
    if (this.door > 0.2) { for (let i = 0; i < 6; i++) p.box(VX - 14 + i * 6, GROUND - 18, 7, 4, C.a, C.A); for (let i = 0; i < 4; i++) p.box(VX - 8 + i * 6, GROUND - 22, 7, 4, C.a, C.y); }
    const sx = 1 - this.door * 0.8, dx = VX + 3 - this.door * 22;
    p.disc(dx, GROUND - 31, 21, '#5a689f', sx); p.disc(dx, GROUND - 31, 17, '#7f8dc4', sx); p.disc(dx, GROUND - 31, 7, '#39457a', sx);
    p.r(dx - 9 * sx, GROUND - 32, 18 * sx, 2, C.y); p.r(dx - 1, GROUND - 40, 2, 18, C.y);
    if (open && !v.still) for (let i = 0; i < 14; i++) { const u = (s * 0.9 + i / 14) % 1, a = i * 2.4; p.r(VX + 3 + Math.cos(a) * u * 34, GROUND - 32 - Math.sin(u * Math.PI) * 38 + u * 20, 2, 2, i % 3 ? C.y : C.A); }

    // Visitor and the part of the letter still to be read
    const cut = talks(run.setup.program) ? run.bytes.indexOf(10, v.read) : -1, heap = heaps(run.setup.program), rest = run.bytes.subarray(v.read, cut < 0 ? undefined : cut), left = rest.subarray(0, 7);
    p.spr(v.foe ? (left.length && !v.still && Math.floor(t * 4) % 2 ? 'run2' : 'run1') : 'guest', 8, GROUND - 17);
    left.forEach((b, i) => { const x = 27 + i * 9, y = GROUND - 11; p.box(x, y, 9, 10, C.w); if (printable(b)) p.t(String.fromCharCode(b), x + 3, y + 3, v.foe ? C.R : C.C); else p.dots(x + 2, y + 2, 5, 6, v.foe ? C.R : C.C); });
    if (rest.length > 7) p.t(`+${rest.length - 7}`, 28, GROUND - 19, C.w);

    // What the doorman says aloud, with what slips out in yellow
    const letters = bleeds(run.setup.program), said = talks(run.setup.program) ? answer(run, event.step).slice(-24) : [];
    if (said.length && !['hijack', 'key', 'chain', 'vault'].includes(k)) {
      const lines: (typeof said)[] = [[]]; let x = 0;
      for (const c of said) { const w = c.secret && !letters ? 10 : 4; if (x + w > 66) { lines.push([]); x = 0; } lines.at(-1)!.push(c); x += w; }
      const y = 52; p.box(3, y, 74, lines.length * 8 + 5, C.w); p.r(77, y + 5, 3, 3, C.w);
      lines.forEach((l, j) => { let at = 7; for (const c of l) { if (c.secret && letters) { p.r(at - 1, y + 2 + j * 8, 5, 7, C.y); p.t(String.fromCharCode(c.byte), at, y + 3 + j * 8, C.k); at += 4; } else if (c.secret) { p.r(at - 1, y + 2 + j * 8, 9, 7, C.y); p.t(hex(c.byte, 2), at, y + 3 + j * 8, C.k); at += 10; } else { p.t(c.byte > 31 && c.byte < 127 ? String.fromCharCode(c.byte) : '·', at, y + 3 + j * 8, '#39457a'); at += 4; } } });
    }

    // The key: a lamp over the vault that turns green
    if (run.setup.program === 'safe') {
      const turned = run.events.some(e => e.kind === 'key' && e.step <= event.step), on = turned ? C.n : C.r;
      p.box(VX - 20, GROUND - 95, 46, 14, '#26305a', '#4a5896'); p.t(v.lang ? 'KEY' : 'LLAVE', VX - 15, GROUND - 90, on); p.disc(VX + 17, GROUND - 88, 3, on);
    }

    if (heap) { this.cloakroom(v, t, blink, ease); return; }

    // Tower
    const top = floorY(n - 1);
    p.box(TX - 4, top - 6, TW + 8, 7, '#4a5896', '#8090d0'); p.r(TX + TW / 2, top - 18, 1, 12, '#8090d0'); p.r(TX + TW / 2 - 1, top - 20, 3, 3, ['alarm', 'vault'].includes(k) && blink ? C.r : '#5a2030');
    p.r(TX - 1, top, TW + 2, n * FLOOR + 5, C.k);
    run.slots.forEach((slot, i) => {
      const y = floorY(i), at = slot.addr - stackBase, chosen = i === v.selected, key = slot.kind === 'return', own = slot.kind !== 'other';
      const heard = k === 'leak' && event.addr! >= slot.addr && event.addr! < slot.addr + 4, red = [0, 1, 2, 3].filter(j => moment.origin[at + j]).length;
      p.r(TX, y, TW, FLOOR - 1, own ? '#26305a' : '#171e3a'); p.r(TX, y, TW, 1, own ? '#3c4a82' : '#232c52');
      for (let j = 0; j < 4; j++) {
        const b = moment.stack[at + j], mine = moment.origin[at + j] > 0, wx = TX + 5 + j * 21, fresh = event.addr === slot.addr + j && 'write overflow vip canary forged saved return leak'.includes(k);
        p.r(wx, y + 2, 19, 9, fresh ? C.w : mine ? C.r : '#0b0f1e'); p.r(wx + 1, y + 3, 17, 7, mine ? '#7a1424' : slot.kind === 'canary' ? '#4a3d10' : own ? '#182044' : '#10162c');
        const ink = mine ? '#ffd0d6' : slot.kind === 'canary' ? C.y : b ? '#a9b8f0' : '#3c4a82';
        if (printable(b) && (mine || slot.kind === 'name')) p.t(String.fromCharCode(b), wx + 8, y + 4, ink); else p.t(hex(b, 2), wx + 6, y + 4, ink);
      }
      const tag = SLOTS[slot.kind].tag[v.lang], first = run.slots.findIndex(o => o.kind === slot.kind) === i, wide = tag.length * 4 + 5;
      if (first || slot.kind !== 'name') { p.box(TX - 5 - wide, y + 1, wide, 10, red ? '#7a1424' : key ? '#5a4312' : '#1d2648'); p.t(tag, TX - 2 - wide, y + 4, red ? C.w : key || slot.kind === 'canary' ? C.y : '#a9b8f0'); }
      if (heard) p.frame(TX - 1, y - 1, TW + 2, FLOOR + 1, C.y);
      if (chosen) p.frame(TX - 1, y - 1, TW + 2, FLOOR + 1, C.c);
      if (slot.kind === 'canary') {
        const flown = k === 'alarm', cy = flown && !v.still ? y - 2 - Math.min(s * 40, y - 24) : y + 1;
        p.spr(flown && Math.floor(t * 8) % 2 ? 'canary2' : 'canary', TX + TW + 2 + (flown ? Math.sin(s * 5) * 4 : 0), cy, { ink: red && !flown ? C.r : C.k });
        if (flown) p.t('!', TX + TW + 17, cy + 1, blink ? C.r : C.y, 2);
      }
    });
    if (run.setup.nx) { p.spr('lock', TX + TW / 2 - 5, top - 17, { col: C.a }); }
    if (run.setup.aslr) for (let i = 0; i < 4; i++) { const y = GROUND - 9 + i * 3, x = TX - 24 + i * 9 + (v.still ? 0 : Math.sin(t * 0.7 + i) * 7); p.dots(x, y, 104, 4, '#c3cdf5'); p.dots(x + 9, y - 2, 74, 2, '#8f9dd6'); }

    // Doorman
    const slotOf = (a?: number) => a === undefined ? -1 : run.slots.findIndex(o => a >= o.addr && a < o.addr + 4);
    const lastWrite = run.events.findLast(e => e.step <= event.step && e.addr !== undefined && !['hijack', 'inject', 'chain'].includes(e.kind) && slotOf(e.addr) >= 0);
    const back = run.slots.findIndex(o => o.kind === 'return'), lift = TX + TW + 16;
    let to: [number, number] = [lift, GROUND - 14];
    if (event.step && lastWrite && !['greet', 'exit', 'alarm', 'ask', 'waiting', 'echo'].includes(k)) to = [lift, floorY(slotOf(lastWrite.addr)) - 1];
    if (k === 'hijack') to = [lift, floorY(back) - 1];
    if (k === 'chain') to = [lift, floorY(Math.min(n - 1, back + 4)) - 1];
    if (k === 'vault' || k === 'key') to = [VX - 40, GROUND - 14];
    if (k === 'inject' || k === 'noexec') to = [lift, floorY(0) - 1];
    if (['badjump', 'illegal', 'badaccess'].includes(k)) to = [lift + 6, v.still || s > 0.15 ? H + 24 : floorY(back)];
    this.x += (to[0] - this.x) * ease; this.y += (to[1] - this.y) * ease;
    p.r(lift + 7, top, 2, GROUND - top, '#3a4675'); for (let y = top; y < GROUND; y += 6) p.r(lift + 4, y, 8, 1, '#3a4675');
    if (['hijack', 'inject', 'noexec', 'badjump', 'vault', 'key', 'chain'].includes(k) && run.events.some(e => e.kind === 'hijack')) {
      const jump = run.events.findLast(e => e.step <= event.step && (e.kind === 'hijack' || e.kind === 'chain'))!, target = jump.addr!, y = floorY(jump.kind === 'chain' ? Math.min(n - 1, back + 4) : back) + 6, off = v.still ? 0 : Math.floor(-t * 14) & 7, inside = slotOf(target);
      const [ex, ey] = target === run.base + run.symbols.open_vault ? [VX - 34, GROUND - 50] : target === run.base + run.symbols.turn_key + 16 ? [VX - 20, GROUND - 88] : inside >= 0 ? [TX + TW + 2, floorY(inside) + 6] : [W - 8, 24];
      p.line(TX + TW + 2, y, TX + TW + 40, y, C.r, 4, off); p.line(TX + TW + 40, y, inside >= 0 ? TX + TW + 40 : ex, ey, C.r, 4, off); if (inside >= 0) p.line(TX + TW + 40, ey, ex, ey, C.r, 4, off);
      if (k === 'badjump') { p.spr('skull', W - 20, 16, { col: C.r }); p.t('?', W - 28, 18, C.w); }
    }
    p.spr('robot', this.x, this.y);
    if (k === 'noexec') { p.spr('lock', this.x + 20, this.y + 2, { col: blink ? C.r : C.y }); p.t('NX', this.x + 34, this.y + 5, C.w); }
    if (k === 'exit') p.spr('tick', this.x + 18, this.y + 2, { col: C.n });
    if (['badjump', 'illegal', 'badaccess', 'toolong'].includes(k)) p.spr('skull', lift + 8, GROUND - 14, { col: '#a9b8f0' });
    if (v.selected >= 0 && run.slots[v.selected]) p.t(hex(run.slots[v.selected].addr), TX + TW / 2 - 16, GROUND + 9, C.c);
  }
  /** Four lockers of sixteen bytes, who owns each and which keys the doorman still carries. */
  private cloakroom({ run, moment, event, selected, lang, still }: View, t: number, blink: boolean, ease: number) {
    const { p } = this, k = event.kind, s = this.since, dataBase = run.base + 0x1000, bleeding = bleeds(run.setup.program), aloud = new Set(bleeding ? answer(run, event.step).filter(c => c.secret).map(c => c.addr) : []), rowOf = (n: number) => LY + (n - 1) * LH, lift = LX + LW + 5;
    p.box(LX - 5, LY - 7, LW + 10, 5, '#4a5896', '#8090d0'); p.r(LX - 3, LY - 2, LW + 6, GROUND - LY + 2, C.k);
    p.tc(lang ? 'CLOAKROOM' : 'GUARDARROPA', LX + LW / 2, LY - 15, C.y);
    lockers(run, event.step, moment).forEach((l, i) => {
      const y = rowOf(i + 1), stale = l.keys.some(key => key !== l.owner), hot = event.addr !== undefined && lockerOf(run, event.addr) === i + 1 && !['ask', 'waiting'].includes(k), free = !l.owner || l.owner === 'free';
      p.box(LX, y, LW, LH - 1, free ? '#171e3a' : l.owner === 'guest' ? '#26406a' : l.owner === 'word' ? '#5a4312' : '#4a2f5e', free ? '#232c52' : '#6a7ac0');
      const name = `${i + 1} ${l.owner ? SLOTS[l.owner].tag[lang] : ''}`; p.t(name, LX + 4, y + 4, free ? '#7f8dc4' : C.w);
      let right = LX + LW - 3;
      if (!bleeding) for (const key of l.keys) {
        const tag = `${lang ? 'KEY' : 'LLAVE'} ${SLOTS[key].tag[lang]}`, w = tag.length * 4 + 5, old = key !== l.owner; right -= w;
        p.box(right, y + 2, w, 9, old ? (blink && k === 'stale' ? C.r : '#7a1424') : '#5a4312'); p.t(tag, right + 3, y + 4, old ? '#ffd0d6' : C.y); right -= 2;
      }
      for (let j = 0; j < 16; j++) {
        const at = l.addr - dataBase + j, b = moment.data[at], mine = moment.dataOrigin[at] > 0, wx = LX + 3 + j * 9 + (j >> 2), fresh = k === 'write' && event.addr === l.addr + j, out = aloud.has(l.addr + j);
        p.r(wx, y + 14, 8, 13, fresh ? C.w : out ? C.y : mine ? C.r : '#0b0f1e'); p.r(wx, y + 15, 8, 11, out ? '#5a4312' : mine ? '#7a1424' : free ? '#10162c' : '#182044');
        const ink = mine ? '#ffd0d6' : b ? (out || j < 4 && !bleeding ? C.y : '#a9b8f0') : '#3c4a82';
        if (printable(b) && (mine || bleeding)) p.t(String.fromCharCode(b), wx + 3, y + 18, ink); else p.t(hex(b, 2), wx, y + 18, ink);
      }
      if (hot || stale && k === 'dangling') p.frame(LX - 1, y - 1, LW + 2, LH + 1, ['stale', 'reuse', 'double', 'dangling', 'leak', 'overread'].includes(k) ? C.r : C.y);
      if (selected >> 2 === i && selected >= 0) p.frame(LX - 1, y - 1, LW + 2, LH + 1, C.c);
    });
    if (run.setup.nx) p.spr('lock', LX + 2, LY - 18, { col: C.a });
    if (run.setup.late) p.spr('shield', LX + LW - 13, LY - 18, { col: C.c });
    if (run.setup.aslr) for (let i = 0; i < 4; i++) p.dots(LX - 8 + i * 9 + (still ? 0 : Math.sin(t * 0.7 + i) * 7), GROUND - 4 + i * 3, 140, 3, '#c3cdf5');

    const last = run.events.findLast(e => e.step <= event.step && e.addr !== undefined && !['hijack', 'inject'].includes(e.kind) && lockerOf(run, e.addr) > 0), n = last ? lockerOf(run, last.addr!) : 0;
    const crash = ['badjump', 'illegal', 'badaccess', 'toolong'].includes(k);
    let to: [number, number] = [lift, GROUND - 14];
    if (n && !['ask', 'waiting', 'echo', 'greet', 'exit'].includes(k)) to = [lift, rowOf(n) + 12];
    if (k === 'vault' || k === 'login') to = [VX - 40, GROUND - 14];
    if (crash) to = [lift, still || s > 0.15 ? H + 24 : rowOf(n || 1) + 12];
    this.x += (to[0] - this.x) * ease; this.y += (to[1] - this.y) * ease;
    const jump = run.events.find(e => e.kind === 'hijack' && e.step <= event.step);
    if (jump && n && ['hijack', 'vault', 'badjump', 'inject', 'noexec'].includes(k)) {
      const y = rowOf(n) + 8, inside = lockerOf(run, jump.addr!), [ex, ey] = jump.addr === run.base + run.symbols.open_vault ? [VX - 22, GROUND - 50] : inside ? [LX + LW, rowOf(inside) + 22] : [W - 8, 24];
      p.line(LX + LW, y, ex, ey, C.r, 4, still ? 0 : Math.floor(-t * 14) & 7);
    }
    if (k === 'badjump') { p.spr('skull', W - 20, 16, { col: C.r }); p.t('?', W - 28, 18, C.w); }
    p.spr('robot', this.x, this.y);
    if (k === 'noexec') { p.spr('lock', this.x + 20, this.y + 2, { col: blink ? C.r : C.y }); p.t('NX', this.x + 34, this.y + 5, C.w); }
    if (k === 'exit') p.spr('tick', this.x + 4, this.y - 8, { col: C.n });
    if (crash) p.spr('skull', lift, GROUND - 14, { col: '#a9b8f0' });
    if (selected >= 0) p.t(hex(run.slots[selected & ~3].addr), LX + LW / 2 - 16, GROUND + 9, C.c);
  }
}
