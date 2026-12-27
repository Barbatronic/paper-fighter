import { ARENA, RULES } from '../rules';
import { BONE, JOINTS, Matrix, Pose, apply, blend, pose, solve } from './skeleton';
import type { Body } from './tools';
import { Fighter, Shot, kicks, moveOf } from './world';

/** Un dessin de feuille entière devient un personnage de cette taille dans le décor. */
export const SIZE = 0.42;
/** Une arme est un peu réduite par rapport à celui qui la tient. */
const WEAPON_SIZE = SIZE * 0.85;

/** Un sort en attente au-dessus de la main, et le même en vol. */
export const HELD_SIZE = 0.15;
export const sizeOf = (shot: Shot) => 0.24 * (shot.heavy ? RULES.spell.big.size : 1);

const GUARD = pose({ torso: 0.08, armF: -1.0, foreF: -1.3, armB: -1.7, foreB: -1.2, thighB: 0.25, shinB: 0.1, thighF: -0.3, shinF: 0.35, squash: 0.93, blade: 0.15 });
const JUMP = pose({ armF: -0.7, armB: 0.7, thighB: 0.5, shinB: 0.6, thighF: -0.7, shinF: 0.9, squash: 1.06, blade: 0.2 });
const HURT = pose({ lean: -0.32, torso: -0.15, head: -0.45, armF: -0.9, foreF: 0.3, armB: 0.6, thighF: -0.4, shinF: 0.3, blade: -0.5 });
const FLAT = pose({ lean: -1.5, torso: 0.05, head: 0.1, armF: -1.1, armB: 0.5, thighF: -0.15, thighB: 0.1, drop: -20, blade: -1 });

/** Pour chaque coup : l'élan, puis la fin du geste. */
const BLOWS = {
  armed: {
    quick: [pose({ lean: -0.12, torso: -0.12, head: 0.1, armF: -2.3, foreF: -0.5, armB: 0.3, thighB: 0.2, thighF: -0.1, blade: -1.1 }), pose({ lean: 0.16, torso: 0.18, head: -0.1, armF: -0.95, foreF: -0.1, armB: 0.7, thighB: 0.35, thighF: -0.4, shinF: 0.3, blade: 1.5 })],
    heavy: [pose({ lean: -0.14, torso: -0.2, head: 0.15, armF: 1.3, foreF: -1.5, armB: -0.6, thighB: -0.1, shinB: 0.3, blade: 1.35, squash: 0.94 }), pose({ lean: 0.24, torso: 0.2, head: -0.2, armF: -1.3, foreF: -0.1, armB: 0.9, thighB: 0.5, thighF: -0.65, shinF: 0.5, blade: 1.25 })],
  },
  bare: {
    quick: [pose({ torso: -0.12, armF: 0.9, foreF: -2.1, armB: -0.6, foreB: -1, blade: 0.4 }), pose({ lean: 0.12, torso: 0.15, armF: -0.95, foreF: -0.12, armB: 0.4, foreB: -0.6, thighB: 0.35, thighF: -0.35, shinF: 0.3 })],
    heavy: [pose({ lean: -0.05, torso: 0.1, armF: 0.4, foreF: -0.8, thighF: -1, shinF: 1.7, squash: 0.95 }), pose({ lean: -0.3, torso: -0.1, armF: -0.4, armB: 0.6, thighF: -1.75, shinF: 0.05, thighB: 0.15, squash: 1.03 })],
  },
} as const;

/** Accroupi : les genoux se plient et la feuille se tasse. */
function crouch(p: Pose): Pose {
  const bones = [...p.bones];
  [bones[6], bones[7], bones[8], bones[9]] = [0.75, 0.5, -0.95, 1.25];
  bones[0] += 0.12;
  return { ...p, bones, drop: 50, squash: p.squash * 0.6, lean: p.lean * 0.6 };
}

const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number) => Math.max(0, Math.min(1, k));

function stand(f: Fighter, tick: number): Pose {
  const pace = clamp(Math.abs(f.vx) / 4), s = Math.sin(f.walk * 3.1), breath = Math.sin(tick * 0.07);
  return pose({
    lean: f.vx * f.face * 0.018, torso: breath * 0.02, head: breath * 0.05 + s * pace * 0.05,
    armF: -0.45 + breath * 0.04 - s * pace * 0.35, foreF: -0.55, armB: 0.05 + s * pace * 0.6, foreB: -0.3,
    thighF: -s * pace * 0.6, shinF: pace * 0.35 * (1 + s), thighB: s * pace * 0.6, shinB: pace * 0.35 * (1 - s),
    drop: -Math.abs(s) * pace * 16, squash: 1 + breath * 0.012, blade: 0.45 + breath * 0.05,
  });
}

/** La pose voulue à cet instant. Elle ne dépend que de l'état du combat : les deux joueurs voient la même. */
export function poseOf(f: Fighter, body: Body, tick: number): Pose {
  if (f.act === 'ko') {
    const k = clamp(f.t / 38), fall = blend(HURT, FLAT, ease(k));
    // Il se couche comme une feuille qui tombe.
    fall.lean += Math.sin(f.t * 0.2) * 0.12 * (1 - k);
    return fall;
  }
  if (f.act === 'hurt') return HURT;
  const low = (p: Pose) => (f.low ? crouch(p) : p);
  const base = f.guard ? GUARD : f.y < ARENA.ground ? JUMP : stand(f, tick);
  if (f.act === 'free') return low(base);
  const m = moveOf(f, body, f.act), [wind, end] = !f.armed ? BLOWS.bare[kicks(f, body) ? 'heavy' : 'quick'] : BLOWS.armed[body.tool?.kind === 'spell' && f.act === 'quick' ? 'heavy' : body.tool?.kind === 'spell' ? 'quick' : f.act];
  if (f.t < m.windup) return low(blend(base, wind, ease(clamp(f.t / (m.windup * 0.75)))));
  if (f.t < m.windup + m.active) return low(blend(wind, end, clamp((f.t - m.windup + 1) / (m.active - 1))));
  return low(blend(end, base, ease(clamp((f.t - m.windup - m.active) / m.recover - 0.15))));
}

export interface Place { bones: Matrix[]; hand: [number, number]; foot: [number, number]; blade: number; size: number }

/** Où sont les os, la main et le pied dans le décor. */
export function placeOf(f: Fighter, body: Body, tick: number, wanted = poseOf(f, body, tick)): Place {
  const s = SIZE, root: Matrix = [s * f.face, 0, 0, s, f.x - 300 * s * f.face, f.y - 650 * s];
  const bones = solve(wanted, root);
  return { bones, hand: apply(bones[BONE.foreF], ...JOINTS.handF), foot: apply(bones[BONE.shinF], ...JOINTS.footF), blade: wanted.blade + wanted.lean, size: WEAPON_SIZE };
}
