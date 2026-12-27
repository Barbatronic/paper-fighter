import { wait } from '../clock';
import { anyFighter, anyStub, anyWeapon } from '../drawing/doodles';
import type { OnTrait } from '../drawing/desk';
import type { SheetKind } from '../drawing/ink';
import type { Body } from '../fight/figure';
import { KEY, World, moveOf } from '../fight/world';
import type { Player } from './player';

/** Le robot : il avance, il tape, il se protège parfois. `wit` de 0 (rêveur) à 1 (redoutable). */
export class Bot implements Player {
  private plan = 0;
  private until = 0;

  constructor(private wit = 0.45) {}

  async draw(kind: SheetKind, _seconds: number, onTrait: OnTrait) {
    if (kind === 'fighter') return anyFighter();
    const weapon = kind === 'weapon' ? anyWeapon() : anyStub();
    for (const [i, stroke] of weapon.entries()) {
      await wait(0.5);
      onTrait(i, stroke);
    }
    await wait(0.9);
    return weapon;
  }

  keys(world: World, me: number, bodies: [Body, Body]) {
    const f = world.f[me], other = world.f[1 - me], gap = Math.abs(other.x - f.x), chance = Math.random();
    if (world.tick < this.until) return this.plan;
    const toward = other.x > f.x ? KEY.right : KEY.left, away = toward === KEY.left ? KEY.right : KEY.left;
    const reach = bodies[me].weapons[f.weapon] && f.load === 0 ? 215 : 125;
    const threat = (other.act === 'quick' || other.act === 'heavy') && other.t < moveOf(other, bodies[1 - me], other.act).windup && gap < 290;
    const choose = (plan: number, beats: number) => {
      this.plan = plan;
      this.until = world.tick + beats;
      return plan;
    };
    if (threat && chance < this.wit) return choose(other.act === 'heavy' ? away : KEY.guard, 16);
    if (gap > reach) return choose(chance < 0.05 ? toward | KEY.jump : chance < 0.2 ? 0 : toward, 9);
    if (chance < 0.2 + this.wit * 0.4) return choose(other.guard || chance < 0.1 ? KEY.heavy : KEY.quick, 3);
    if (chance < 0.6) return choose(0, 8);
    return choose(chance < 0.75 ? away : chance < 0.82 ? KEY.jump | toward : KEY.guard, 14);
  }
}
