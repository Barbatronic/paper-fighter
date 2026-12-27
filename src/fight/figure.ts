import { Drawing, GRIP, boundsOf, inkOf, isClosed, mapPoints, resample } from '../drawing/ink';
import { stickman } from '../drawing/doodles';
import { RULES } from '../rules';
import { FEET, Matrix, apply, bind } from './skeleton';

/** Un trait prêt à bouger : `points` change à chaque image, `rest` jamais. */
export interface Line { color: number; width: number; closed: boolean; rest: number[]; points: Float32Array }

const lines = (drawing: Drawing, step: number): Line[] => drawing.map((s) => {
  const rest = resample(s.points, step);
  return { color: s.color, width: s.width, closed: isClosed(s), rest, points: new Float32Array(rest) };
});

/** Un dessin trop petit est agrandi, et tout le monde a les pieds sur la ligne. */
export function fitFighter(drawing: Drawing): Drawing {
  const own = drawing.length && inkOf(drawing) > 120 ? drawing : stickman();
  const box = boundsOf(own), grow = Math.min(3, Math.max(1, 480 / Math.max(box.height, box.width * 0.9, 1)));
  if (grow === 1 && Math.abs(box.bottom - FEET[1]) < 45) return own;
  const middle = grow === 1 ? box.left + box.width / 2 : 300, from = box.left + box.width / 2;
  return mapPoints(own, (x, y) => [middle + (x - from) * grow, FEET[1] + (y - box.bottom) * grow]);
}

/** Le combattant : son dessin, accroché aux os. */
export class Figure {
  readonly lines: Line[];
  private binds: [number, number, number][][];

  constructor(drawing: Drawing) {
    this.lines = lines(fitFighter(drawing), 12);
    this.binds = this.lines.map(({ rest }) => Array.from({ length: rest.length / 2 }, (_, i) => bind(rest[i * 2], rest[i * 2 + 1])));
  }

  /** Plie le dessin selon les os, et range le résultat dans `points`. */
  bend(bones: Matrix[]) {
    this.lines.forEach((line, l) => {
      const { rest, points } = line, binds = this.binds[l];
      for (let i = 0; i < binds.length; i++) {
        const [a, b, k] = binds[i], x = rest[i * 2], y = rest[i * 2 + 1], m = bones[a], n = bones[b];
        points[i * 2] = (m[0] * x + m[2] * y + m[4]) * k + (n[0] * x + n[2] * y + n[4]) * (1 - k);
        points[i * 2 + 1] = (m[1] * x + m[3] * y + m[5]) * k + (n[1] * x + n[3] * y + n[5]) * (1 - k);
      }
    });
  }
}

export interface Move { windup: number; active: number; recover: number; damage: number }
export type Blow = 'quick' | 'heavy';

/** 0 pour une plume, 1 pour une enclume. */
export const weightOf = (drawing: Drawing) => Math.min(1, inkOf(drawing) / RULES.weapon.massiveInk);

const between = (a: Move, b: Move, k: number): Move => {
  const at = (key: keyof Move) => Math.round(a[key] + (b[key] - a[key]) * k);
  return { windup: at('windup'), active: at('active'), recover: at('recover'), damage: at('damage') };
};

/** Une arme : sa portée est celle du dessin, sa force et sa lenteur viennent du crayon usé. */
export class Weapon {
  readonly lines: Line[];
  readonly weight: number;
  readonly moves: Record<Blow, Move>;
  /** Battements de recharge après un coup. */
  readonly reload: number;

  constructor(drawing: Drawing) {
    this.weight = weightOf(drawing);
    this.lines = lines(Weapon.fit(drawing), 14);
    const { quick, heavy, reload } = RULES.weapon;
    this.reload = Math.round(reload.light + (reload.massive - reload.light) * this.weight);
    this.moves = { quick: between(quick.light, quick.massive, this.weight), heavy: between(heavy.light, heavy.massive, this.weight) };
  }

  /** Une arme dessinée loin de la poignée est ramenée dans la main. */
  private static fit(drawing: Drawing): Drawing {
    let best = Infinity, dx = 0, dy = 0;
    for (const { points: p } of drawing) for (let i = 0; i < p.length; i += 2) {
      const d = Math.hypot(p[i] - GRIP.x, p[i + 1] - GRIP.y);
      if (d < best) [best, dx, dy] = [d, GRIP.x - p[i], GRIP.y - p[i + 1]];
    }
    return best < 40 || best === Infinity ? drawing : mapPoints(drawing, (x, y) => [x + dx, y + dy]);
  }

  /** `hand` : où est la main ; `size` : échelle ; `face` : 1 vers la droite, -1 vers la gauche. */
  hold([hx, hy]: [number, number], blade: number, size: number, face: number) {
    const c = Math.cos(blade) * size, s = Math.sin(blade) * size;
    const m: Matrix = [c * face, s, -s * face, c, 0, 0];
    for (const { rest, points } of this.lines) for (let i = 0; i < rest.length; i += 2) {
      const [x, y] = apply(m, rest[i] - GRIP.x, rest[i + 1] - GRIP.y);
      points[i] = hx + x;
      points[i + 1] = hy + y;
    }
  }
}

export interface Body { figure: Figure; weapons: Weapon[] }
export interface Kit { fighter: Drawing; weapons: Drawing[] }
export const bodyOf = (kit: Kit): Body => ({ figure: new Figure(kit.fighter), weapons: kit.weapons.map((w) => new Weapon(w)) });
