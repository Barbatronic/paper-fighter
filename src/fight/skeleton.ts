/**
 * Le squelette caché sous le dessin. Il est posé sur la feuille à l'endroit du modèle en pointillé ;
 * chaque point de crayon suit les os les plus proches.
 */
type Spot = readonly [number, number];
export const JOINTS = {
  hip: [300, 420], neck: [300, 245], crown: [300, 85],
  shoulderB: [275, 270], elbowB: [205, 340], handB: [150, 420],
  shoulderF: [325, 270], elbowF: [395, 340], handF: [450, 420],
  hipB: [285, 425], kneeB: [265, 535], footB: [250, 650],
  hipF: [315, 425], kneeF: [335, 535], footF: [350, 650],
} as const satisfies Record<string, Spot>;
export const FEET: Spot = [300, 650];

interface Bone { from: Spot; to: Spot; parent: number; radius: number }
const J = JOINTS;
/** « F » : devant, du côté où l'on regarde (à droite sur la feuille). « B » : derrière. */
export const BONES: readonly Bone[] = [
  { from: J.hip, to: J.neck, parent: -1, radius: 55 },
  { from: J.neck, to: J.crown, parent: 0, radius: 80 },
  { from: J.shoulderB, to: J.elbowB, parent: 0, radius: 14 },
  { from: J.elbowB, to: J.handB, parent: 2, radius: 14 },
  { from: J.shoulderF, to: J.elbowF, parent: 0, radius: 14 },
  { from: J.elbowF, to: J.handF, parent: 4, radius: 14 },
  { from: J.hipB, to: J.kneeB, parent: -1, radius: 14 },
  { from: J.kneeB, to: J.footB, parent: 6, radius: 14 },
  { from: J.hipF, to: J.kneeF, parent: -1, radius: 14 },
  { from: J.kneeF, to: J.footF, parent: 8, radius: 14 },
];
export const BONE = { torso: 0, head: 1, foreF: 5, shinF: 9 } as const;

/** Angles ajoutés à la pose de la feuille, dans l'ordre des os. Un angle négatif lève ce qui est devant. */
export interface Pose { bones: number[]; lean: number; drop: number; squash: number; /** Angle de l'arme : 0 vers le ciel, 1,57 droit devant. */ blade: number }

const NAMES = ['torso', 'head', 'armB', 'foreB', 'armF', 'foreF', 'thighB', 'shinB', 'thighF', 'shinF'] as const;
type Named = Partial<Record<(typeof NAMES)[number] | 'lean' | 'drop' | 'squash' | 'blade', number>>;
export const pose = (named: Named): Pose => ({
  bones: NAMES.map((n) => named[n] ?? 0), lean: named.lean ?? 0, drop: named.drop ?? 0, squash: named.squash ?? 1, blade: named.blade ?? 0.4,
});

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const blend = (a: Pose, b: Pose, k: number): Pose => ({
  bones: a.bones.map((v, i) => mix(v, b.bones[i], k)), lean: mix(a.lean, b.lean, k), drop: mix(a.drop, b.drop, k), squash: mix(a.squash, b.squash, k), blade: mix(a.blade, b.blade, k),
});

/** x' = a·x + c·y + e ; y' = b·x + d·y + f */
export type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const turnAround = ([x, y]: Spot, angle: number): Matrix => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y];
};
export const apply = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** La position de chaque os. `root` place toute la feuille dans le décor. */
export function solve(p: Pose, root: Matrix): Matrix[] {
  const [fx, fy] = FEET, wide = 1 / Math.sqrt(p.squash);
  const whole = times(times(root, [1, 0, 0, 1, 0, p.drop]), times(turnAround(FEET, p.lean), [wide, 0, 0, p.squash, fx - fx * wide, fy - fy * p.squash]));
  const out: Matrix[] = [];
  BONES.forEach((bone, i) => out.push(times(bone.parent < 0 ? whole : out[bone.parent], turnAround(bone.from, p.bones[i]))));
  return out;
}

const toSegment = (x: number, y: number, [ax, ay]: Spot, [bx, by]: Spot) => {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k);
};

/** Les deux os qui tirent sur un point, et la part du premier. */
export function bind(x: number, y: number): [number, number, number] {
  const pull = BONES.map((b, i) => ({ i, w: 1 / (Math.max(0, toSegment(x, y, b.from, b.to) - b.radius) + 8) ** 2 })).sort((a, b) => b.w - a.w);
  return [pull[0].i, pull[1].i, pull[0].w / (pull[0].w + pull[1].w)];
}
