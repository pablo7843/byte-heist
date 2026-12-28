// Pixel brush: everything is whole rectangles on a low-resolution canvas.
import { PAL, S } from './sprites.ts';
export { PAL as C };

// 3×5 font: each digit is a row in octal.
const F: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '75557', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55575', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
  '.': '00002', ',': '00024', ':': '02020', '/': '11244', '-': '00700', _: '00007', '!': '22202', '?': '71202', '{': '32623', '}': '62326', '>': '42124', '<': '12421', '#': '57575', '%': '51245', '+': '02720', '=': '07070', '*': '52525', '·': '00200', '$': '36236', '(': '12221', ')': '42224', '[': '64446', ']': '31113', "'": '22000', '@': '75747',
};


export class P {
  c: CanvasRenderingContext2D;
  constructor(c: CanvasRenderingContext2D) { this.c = c; }
  r(x: number, y: number, w: number, h: number, col: string) { this.c.fillStyle = col; this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  /** Box with an outline, light on top and shade below. */
  box(x: number, y: number, w: number, h: number, col: string, hi?: string, lo?: string, line = PAL.k) {
    this.r(x, y, w, h, line); this.r(x + 1, y + 1, w - 2, h - 2, col);
    if (hi) this.r(x + 1, y + 1, w - 2, 1, hi);
    if (lo) this.r(x + 1, y + h - 2, w - 2, 1, lo);
  }
  frame(x: number, y: number, w: number, h: number, col: string) { this.r(x, y, w, 1, col); this.r(x, y + h - 1, w, 1, col); this.r(x, y, 1, h, col); this.r(x + w - 1, y, 1, h, col); }
  dots(x: number, y: number, w: number, h: number, col: string, step = 2) { this.c.fillStyle = col; for (let j = 0; j < h; j++) for (let i = (j * step / 2) % step | 0; i < w; i += step) this.c.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1); }
  spr(name: string, x: number, y: number, o: { flip?: boolean; col?: string; k?: number; ink?: string } = {}) {
    const k = o.k ?? 1; x = Math.round(x); y = Math.round(y);
    const w = S[name][0].length;
    S[name].forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.') continue; this.c.fillStyle = ch === 'x' ? o.col ?? PAL.n : ch === 'k' ? o.ink ?? PAL.k : PAL[ch]; this.c.fillRect(x + (o.flip ? w - 1 - i : i) * k, y + j * k, k, k); } });
  }
  t(txt: string, x: number, y: number, col: string, k = 1) {
    this.c.fillStyle = col; x = Math.round(x); y = Math.round(y);
    for (const ch of txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()) { const g = F[ch]; if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (+g[j] & (4 >> i)) this.c.fillRect(x + i * k, y + j * k, k, k); x += 4 * k; }
  }
  tc(txt: string, cx: number, y: number, col: string, k = 1) { this.t(txt, cx - (txt.length * 4 - 1) * k / 2, y, col, k); }
  line(x0: number, y0: number, x1: number, y1: number, col: string, dash = 0, off = 0) {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); this.c.fillStyle = col;
    for (let i = 0; i <= n; i++) if (!dash || (i + off) % (dash * 2) < dash) this.c.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
  }
  /** Filled circle; sx squashes it sideways, for doors that turn in 2D. */
  disc(cx: number, cy: number, r: number, col: string, sx = 1) { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y + r * 0.6) * sx); this.r(Math.round(cx) - w, cy + y, w * 2 + 1, 1, col); } }
  img(cv: HTMLCanvasElement, x = 0, y = 0) { this.c.drawImage(cv, Math.round(x), Math.round(y)); }
}


/** A still background, painted once. */
export function bake(w: number, h: number, fn: (p: P) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(new P(cv.getContext('2d')!)); return cv;
}
export const rng = (s: number) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
