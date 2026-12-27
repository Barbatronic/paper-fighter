/** Un trait : une couleur de la trousse, une épaisseur, et des points x, y à la suite. */
export interface Stroke { color: number; width: number; points: number[] }
export type Drawing = Stroke[];
export type SheetKind = 'fighter' | 'weapon' | 'spell';

export const COLORS: readonly [string, string][] = [
  ['#3b3631', 'Crayon gris'], ['#b8503f', 'Rouge brique'], ['#d59a3a', 'Ocre'], ['#6d8a55', 'Vert'],
  ['#4f7696', 'Bleu'], ['#80638f', 'Violet'], ['#d98f94', 'Rose'], ['#fffaf0', 'Blanc'],
];
export const WIDTHS: readonly [number, string][] = [[6, 'Crayon'], [14, 'Feutre'], [34, 'Pastel']];

export const SHEETS = {
  fighter: { width: 600, height: 700 },
  weapon: { width: 600, height: 700 },
  spell: { width: 600, height: 700 },
} as const;

/** L'endroit de la feuille où la main tient l'arme. */
export const GRIP = { x: 300, y: 590 } as const;

export const lengthOf = ({ points: p }: Stroke) => {
  let sum = 0;
  for (let i = 2; i < p.length; i += 2) sum += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return sum;
};
export const inkPerPixel = (width: number) => 0.35 + width / 13;
/** La matière posée sur la feuille : un trait de pastel pèse presque quatre traits de crayon. */
export const inkOf = (drawing: Drawing) => drawing.reduce((sum, s) => sum + 10 + lengthOf(s) * inkPerPixel(s.width), 0);

/** Un contour qui revient près de son départ : on y verra du papier, pas le décor. */
export function isClosed(stroke: Stroke) {
  const { points: p } = stroke, n = p.length;
  return n >= 12 && Math.hypot(p[0] - p[n - 2], p[1] - p[n - 1]) < Math.max(30, lengthOf(stroke) * 0.12);
}

export function boundsOf(drawing: Drawing) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const { points: p } of drawing) for (let i = 0; i < p.length; i += 2) {
    left = Math.min(left, p[i]);
    right = Math.max(right, p[i]);
    top = Math.min(top, p[i + 1]);
    bottom = Math.max(bottom, p[i + 1]);
  }
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

export const mapPoints = (drawing: Drawing, to: (x: number, y: number) => [number, number]): Drawing =>
  drawing.map((s) => {
    const points: number[] = [];
    for (let i = 0; i < s.points.length; i += 2) points.push(...to(s.points[i], s.points[i + 1]));
    return { ...s, points };
  });

/** Des points réguliers : le dessin peut alors se plier partout. */
export function resample(points: number[], step: number): number[] {
  const out = [points[0], points[1]];
  for (let i = 2; i < points.length; i += 2) {
    const ax = points[i - 2], ay = points[i - 1], bx = points[i], by = points[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
    for (let k = 1; k <= n; k++) out.push(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
  }
  return out;
}

const MOST_STROKES = 1500, MOST_NUMBERS = 24000;

/** Un dessin venu d'un autre ordinateur : on n'y prend que des nombres raisonnables. */
export function readDrawing(raw: unknown): Drawing {
  if (!Array.isArray(raw)) return [];
  const out: Drawing = [];
  let left = MOST_NUMBERS;
  for (const s of raw.slice(0, MOST_STROKES) as Partial<Stroke>[]) {
    if (!s || !Array.isArray(s.points) || !COLORS[s.color!] || !WIDTHS.some(([w]) => w === s.width)) continue;
    const points = s.points.slice(0, left - (left % 2)).map((v) => (Number.isFinite(v) ? Math.max(-50, Math.min(750, Number(v))) : 0));
    if (points.length < 2 || points.length % 2) continue;
    left -= points.length;
    out.push({ color: s.color!, width: s.width!, points });
  }
  return out;
}
