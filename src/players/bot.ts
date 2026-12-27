import { anyFighter, anySpell, anyWeapon } from '../drawing/doodles';
import type { SheetKind } from '../drawing/ink';
import type { Body, ToolKind } from '../fight/tools';
import { KEY, World, moveOf } from '../fight/world';
import type { Player } from './player';

/** Le robot : il avance, il tape, il se protège parfois. `wit` de 0 (rêveur) à 1 (redoutable). */
export class Bot implements Player {
  private plan = 0;
  private until = 0;

  constructor(private wit = 0.45) {}

  async draw(kind: SheetKind) {
    return { fighter: anyFighter, weapon: anyWeapon, spell: anySpell }[kind]();
  }

  async choose(): Promise<ToolKind> {
    return Math.random() < 0.5 ? 'weapon' : 'spell';
  }

  keys(world: World, me: number, bodies: [Body, Body]) {
    const f = world.f[me], other = world.f[1 - me], gap = Math.abs(other.x - f.x), chance = Math.random();
    if (world.tick < this.until) return this.plan;
    const toward = other.x > f.x ? KEY.right : KEY.left, away = toward === KEY.left ? KEY.right : KEY.left;
    const tool = f.load === 0 ? bodies[me].tool : null, reach = tool?.kind === 'spell' ? 620 : tool ? 215 : 125;
    const shot = world.shots.find((s) => s.who !== me && Math.abs(s.x - f.x) < 210 && s.vx * (f.x - s.x) > 0);
    const threat = (other.act === 'quick' || other.act === 'heavy') && other.t < moveOf(other, bodies[1 - me], other.act).windup && gap < 290;
    const choose = (plan: number, beats: number) => {
      this.plan = plan;
      this.until = world.tick + beats;
      return plan;
    };
    // Un sort arrive : sauter, se protéger, ou le renvoyer.
    if (shot && chance < this.wit) return choose(chance < this.wit * 0.5 ? (shot.low ? KEY.jump : KEY.down) : chance < this.wit * 0.75 ? KEY.guard | (shot.low ? KEY.down : 0) : KEY.quick, 14);
    if (threat && chance < this.wit) return choose(other.act === 'heavy' ? (other.low ? away : KEY.down) : KEY.guard | (other.low === Math.random() < 0.8 ? KEY.down : 0), 16);
    if (gap > reach) return choose(chance < 0.05 ? toward | KEY.jump : chance < 0.2 ? 0 : toward, 9);
    if (chance < 0.2 + this.wit * 0.4) return choose((other.guard || chance < 0.1 ? KEY.heavy : KEY.quick) | (Math.random() < 0.3 ? KEY.down : 0), 3);
    if (chance < 0.6) return choose(0, 8);
    return choose(chance < 0.75 ? away : chance < 0.82 ? KEY.jump | toward : KEY.guard | (chance < 0.9 ? 0 : KEY.down), 14);
  }
}
