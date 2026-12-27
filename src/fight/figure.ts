import { Drawing, boundsOf, inkOf, isClosed, mapPoints, resample } from '../drawing/ink';
import { stickman } from '../drawing/doodles';
import { FEET, Matrix, bind } from './skeleton';

/** Un trait prêt à bouger : `points` change à chaque image, `rest` jamais. */
export interface Line { color: number; width: number; closed: boolean; rest: number[]; points: Float32Array }

export const lines = (drawing: Drawing, step: number): Line[] => drawing.map((s) => {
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
