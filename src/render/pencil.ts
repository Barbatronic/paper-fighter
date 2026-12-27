import { createNoise } from '@shared/rng';
import { COLORS } from '../drawing/ink';

/** Le trait du jeu. Tout ce qui est dessiné à l'écran passe par ici. */
type Ctx = CanvasRenderingContext2D;
export const PAPER = '#f6efdd', CUT = '#fffbf0', INK = '#3b3631';

const noise = createNoise(77);
/** Un dessin animé à la main n'est jamais deux fois le même : le trait frémit, 6 fois par seconde. */
const FRAMES = 4;
const boil = Array.from({ length: FRAMES }, (_, f) => Float32Array.from({ length: 1024 }, (_, i) => (noise(i * 0.45, f * 13.7) - 0.5) * 2));
export const boilFrame = (seconds: number) => Math.floor(seconds * 6) % FRAMES;

function path(c: Ctx, points: ArrayLike<number>, frame: number, shake: number, seed: number) {
  const table = boil[frame], n = points.length;
  const x = (i: number) => points[i] + table[(i * 3 + seed * 37) & 1023] * shake, y = (i: number) => points[i + 1] + table[(i * 3 + seed * 91 + 500) & 1023] * shake;
  c.moveTo(x(0), y(0));
  if (n <= 2) return c.lineTo(x(0) + 0.5, y(0) + 0.5);
  for (let i = 2; i < n - 2; i += 2) c.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 2)) / 2, (y(i) + y(i + 2)) / 2);
  c.lineTo(x(n - 2), y(n - 2));
}

/** Crayon, feutre, pastel : le feutre est plein, les deux autres laissent voir le grain du papier. */
const chalks = new Map<string, CanvasPattern>();
function chalk(c: Ctx, color: string, rough: boolean) {
  const key = color + rough, known = chalks.get(key);
  if (known) return known;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const t = tile.getContext('2d')!, image = t.createImageData(128, 128), [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let k = 0; k < image.data.length; k += 4) {
    const x = (k / 4) % 128, y = Math.floor(k / 512);
    // Le pastel accroche par plaques et en biais, le crayon par petits points.
    const depth = rough ? noise(x * 0.28 + y * 0.2, y * 0.42) * 0.65 + Math.random() * 0.35 : Math.random();
    image.data.set([r, g, b, rough ? Math.max(0, Math.min(1, (depth - 0.3) * 4)) * 225 : 255 * (depth < 0.3 ? 0.35 : 0.95)], k);
  }
  t.putImageData(image, 0, 0);
  const pattern = c.createPattern(tile, 'repeat')!;
  chalks.set(key, pattern);
  return pattern;
}

export interface Inked { color: number; width: number; points: ArrayLike<number>; closed?: boolean }
interface Look { size?: number; frame?: number; shake?: number; fade?: number }

/** Les traits seuls. Le crayon est repassé une fois, le feutre déborde un peu, le pastel est posé d'un coup. */
export function drawInk(c: Ctx, strokes: readonly Inked[], { size = 1, frame = 0, shake = 0, fade = 1 }: Look = {}) {
  c.lineCap = c.lineJoin = 'round';
  strokes.forEach((s, i) => {
    const color = COLORS[s.color][0], pencil = s.width < 10, pastel = s.width > 20;
    c.strokeStyle = pencil || pastel ? chalk(c, color, pastel) : color;
    c.lineWidth = Math.max(1.2, s.width * size);
    c.globalAlpha = (pastel ? 0.95 : 0.92) * fade;
    c.beginPath();
    path(c, s.points, frame, shake, i);
    c.stroke();
    if (pastel) return;
    c.globalAlpha = (pencil ? 0.45 : 0.25) * fade;
    c.lineWidth *= pencil ? 0.6 : 1.25;
    c.beginPath();
    path(c, s.points, (frame + 1) % FRAMES, shake + 1.6 * size, i + 7);
    c.stroke();
  });
  c.globalAlpha = 1;
}

/** Le début d'un dessin, dans l'ordre où il a été tracé. */
export function partOf(strokes: readonly Inked[], share: number): Inked[] {
  let left = strokes.reduce((sum, s) => sum + s.points.length / 2, 0) * share;
  const out: Inked[] = [];
  for (const s of strokes) {
    const n = Math.min(s.points.length / 2, Math.ceil(left));
    if (n < 1) break;
    out.push({ ...s, points: Array.from({ length: n * 2 }, (_, i) => s.points[i]) });
    left -= n;
  }
  return out;
}

/** Un dessin découpé aux ciseaux : son ombre, son bord de papier, puis les traits. */
export function drawCutout(c: Ctx, strokes: readonly Inked[], look: Look & { shadow?: number } = {}) {
  const { size = 1, frame = 0, shake = 0, shadow = 5 } = look;
  c.lineCap = c.lineJoin = 'round';
  for (const [color, dx, dy, more] of [['#cfc4ab', shadow, shadow, 11], [CUT, 0, 0, 11]] as const) {
    c.save();
    c.translate(dx, dy);
    c.fillStyle = c.strokeStyle = color;
    strokes.forEach((s, i) => {
      c.beginPath();
      path(c, s.points, frame, shake, i);
      c.lineWidth = s.width * size + more;
      c.stroke();
      if (s.closed) c.fill();
    });
    c.restore();
  }
  drawInk(c, strokes, look);
}

/** Une ligne à main levée, pour le décor. */
export function sketchLine(c: Ctx, points: number[], { color = INK, width = 2, alpha = 0.7, shake = 1.6, passes = 2, fill = '' } = {}) {
  const dense = [points[0], points[1]];
  for (let i = 2; i < points.length; i += 2) {
    const ax = points[i - 2], ay = points[i - 1], n = Math.max(1, Math.round(Math.hypot(points[i] - ax, points[i + 1] - ay) / 14));
    for (let k = 1; k <= n; k++) dense.push(ax + ((points[i] - ax) * k) / n, ay + ((points[i + 1] - ay) * k) / n);
  }
  c.lineCap = c.lineJoin = 'round';
  const seed = Math.round(Math.abs(points[0] * 3 + points[1] * 7));
  for (let p = 0; p < passes; p++) {
    c.beginPath();
    path(c, dense, p % FRAMES, shake, seed + p);
    if (fill && !p) {
      c.globalAlpha = 1;
      c.fillStyle = fill;
      c.fill();
    }
    c.globalAlpha = alpha * (p ? 0.5 : 1);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  c.globalAlpha = 1;
}

export const ring = (x: number, y: number, rx: number, ry = rx, from = 0, to = Math.PI * 2) => {
  const points: number[] = [], n = Math.max(6, Math.ceil(((to - from) * Math.max(rx, ry)) / 14));
  for (let i = 0; i <= n; i++) points.push(x + Math.cos(from + ((to - from) * i) / n) * rx, y + Math.sin(from + ((to - from) * i) / n) * ry);
  return points;
};

export function hatch(c: Ctx, x: number, y: number, w: number, h: number, { gap = 9, color = INK, alpha = 0.25, slant = 0.6, width = 1.5 } = {}) {
  for (let i = 0; i < w; i += gap) sketchLine(c, [x + i + h * slant, y, x + i, y + h], { color, alpha, width, passes: 1 });
}

/** Le grain du papier, posé par-dessus tout le reste. */
export function grain(): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const c = tile.getContext('2d')!, image = c.createImageData(256, 256);
  for (let k = 0; k < image.data.length; k += 4) {
    const v = Math.random();
    image.data.set(v > 0.5 ? [250, 243, 226, (v - 0.5) * 120] : [110, 90, 60, v * 26], k);
  }
  c.putImageData(image, 0, 0);
  return tile;
}

