import { Drawing, GRIP, boundsOf, inkOf, mapPoints } from '../drawing/ink';
import { RULES } from '../rules';
import { Figure, Line, lines } from './figure';

/** Ce qu'on tient dessiné dans la main : une arme, qui tape, ou un sort, qui s'envole. */
export interface Move { windup: number; active: number; recover: number; damage: number }
export type Blow = 'quick' | 'heavy';
export type ToolKind = 'weapon' | 'spell';

/** 0 pour une plume, 1 pour une enclume. */
export const weightOf = (drawing: Drawing) => Math.min(1, inkOf(drawing) / RULES.massiveInk);

const mix = ({ light, massive }: { light: number; massive: number }, k: number) => light + (massive - light) * k;
const moveAt = ({ light, massive }: { light: Move; massive: Move }, k: number): Move => {
  const at = (key: keyof Move) => Math.round(mix({ light: light[key], massive: massive[key] }, k));
  return { windup: at('windup'), active: at('active'), recover: at('recover'), damage: at('damage') };
};

/** Sa force et sa lenteur viennent du crayon usé ; ce qu'il touche, du dessin lui-même. */
export class Tool {
  readonly weight: number;
  readonly lines: Line[];
  readonly moves: Record<Blow, Move>;
  /** Battements de recharge après un coup. */
  readonly reload: number;
  /** Vitesse d'un sort qui s'envole. */
  readonly speed: number;
  /** Le point du dessin tenu dans la main. */
  private pivot: { x: number; y: number };

  constructor(readonly kind: ToolKind, drawing: Drawing) {
    const rules = RULES[kind];
    this.weight = weightOf(drawing);
    this.moves = { quick: moveAt(rules.quick, this.weight), heavy: moveAt(rules.heavy, this.weight) };
    this.reload = Math.round(mix(rules.reload, this.weight));
    this.speed = mix(RULES.spell.speed, this.weight);
    const own = kind === 'weapon' ? intoHand(drawing) : drawing, box = boundsOf(own);
    this.lines = lines(own, 14);
    this.pivot = kind === 'weapon' || !own.length ? GRIP : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  /** Pose le dessin dans le décor. `size` : échelle ; `face` : 1 vers la droite, -1 vers la gauche. */
  place([hx, hy]: readonly [number, number], angle: number, size: number, face: number) {
    const c = Math.cos(angle) * size, s = Math.sin(angle) * size, { x: px, y: py } = this.pivot;
    for (const { rest, points } of this.lines) for (let i = 0; i < rest.length; i += 2) {
      const x = rest[i] - px, y = rest[i + 1] - py;
      points[i] = hx + (c * x - s * y) * face;
      points[i + 1] = hy + s * x + c * y;
    }
  }

  /** Les points qui peuvent toucher, à la suite. */
  tips() {
    const out: number[] = [];
    for (const { points } of this.lines) for (let i = 0; i < points.length; i += 4) out.push(points[i], points[i + 1]);
    return out;
  }
}

/** Une arme dessinée loin de la poignée est ramenée dans la main. */
function intoHand(drawing: Drawing): Drawing {
  let best = Infinity, dx = 0, dy = 0;
  for (const { points: p } of drawing) for (let i = 0; i < p.length; i += 2) {
    const d = Math.hypot(p[i] - GRIP.x, p[i + 1] - GRIP.y);
    if (d < best) [best, dx, dy] = [d, GRIP.x - p[i], GRIP.y - p[i + 1]];
  }
  return best < 40 || best === Infinity ? drawing : mapPoints(drawing, (x, y) => [x + dx, y + dy]);
}

/** Un joueur pour une manche : ses dessins, puis ce qu'on en a fait. */
export interface Kit { fighter: Drawing; tool: { kind: ToolKind; drawing: Drawing } | null }
export interface Body { figure: Figure; tool: Tool | null }
export const bodyOf = ({ fighter, tool }: Kit): Body => ({ figure: new Figure(fighter), tool: tool && new Tool(tool.kind, tool.drawing) });
