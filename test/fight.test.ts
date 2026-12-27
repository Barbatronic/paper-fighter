import { describe, expect, it } from 'vitest';
import { Drawing, inkOf, readDrawing } from '../src/drawing/ink';
import { stickman } from '../src/drawing/doodles';
import { Body, bodyOf, weightOf } from '../src/fight/figure';
import { FightEvent, KEY, World, newWorld, step, winnerOf } from '../src/fight/world';
import { ARENA, RULES } from '../src/rules';

const stick = (top: number): Drawing => [{ color: 0, width: 6, points: [300, 600, 300, top] }];
const heavyClub = (): Drawing => [{ color: 0, width: 34, points: Array.from({ length: 40 }, (_, i) => [i % 2 ? 380 : 220, 600 - i * 12]).flat() }];
const bodies = (a: Drawing[] = [], b: Drawing[] = []): [Body, Body] => [bodyOf({ fighter: stickman(), weapons: a }), bodyOf({ fighter: stickman(), weapons: b })];

/** Joue `ticks` battements avec les mêmes touches, et rend ce qui s'est passé. */
function play(world: World, both: [Body, Body], ticks: number, a = 0, b = 0) {
  const events: FightEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...step(world, [a, b], both));
  return events;
}
const facing = (both: [Body, Body], gap: number) => {
  const world = newWorld(both);
  world.f[0].x = 600;
  world.f[1].x = 600 + gap;
  return world;
};
const lost = (w: World, who: number) => RULES.health - w.f[who].hp;

describe('les coups', () => {
  it('un poing touche de près, pas de loin', () => {
    const both = bodies(), near = facing(both, 110), far = facing(both, 330);
    play(near, both, 30, KEY.quick);
    play(far, both, 30, KEY.quick);
    expect(lost(near, 1)).toBe(RULES.bare.quick.damage);
    expect(lost(far, 1)).toBe(0);
  });

  it('un coup ne touche qu’une fois, même en gardant la touche', () => {
    const both = bodies([heavyClub()]), world = facing(both, 150);
    expect(play(world, both, 120, KEY.quick).filter((e) => e.kind === 'hit')).toHaveLength(1);
  });

  it('une arme longue porte plus loin qu’une courte', () => {
    const reach = (top: number) => {
      let best = 0;
      for (let gap = 80; gap < 450; gap += 10) {
        const both = bodies([stick(top)]), world = facing(both, gap);
        play(world, both, 40, KEY.quick);
        if (lost(world, 1)) best = gap;
      }
      return best;
    };
    expect(reach(60)).toBeGreaterThan(reach(450) + 60);
  });

  it('la garde arrête le coup rapide, le coup lourd la perce', () => {
    for (const weapons of [[], [stick(200)]]) {
      const both = bodies(weapons), a = facing(both, 120), b = facing(both, 120);
      play(a, both, 5, 0, KEY.guard);
      play(a, both, 30, KEY.quick, KEY.guard);
      play(b, both, 5, 0, KEY.guard);
      play(b, both, 40, KEY.heavy, KEY.guard);
      expect(lost(a, 1)).toBeGreaterThan(0);
      expect(lost(a, 1)).toBeLessThan(4);
      expect(lost(b, 1)).toBeGreaterThanOrEqual(10);
    }
  });

  it('marche aussi vers la gauche', () => {
    const both = bodies([], [stick(200)]), world = facing(both, 130);
    play(world, both, 40, 0, KEY.quick);
    expect(lost(world, 0)).toBeGreaterThan(0);
  });
});

describe('les armes', () => {
  it('plus de crayon : plus fort et plus lent', () => {
    const [light, heavy] = [bodyOf({ fighter: [], weapons: [stick(200)] }), bodyOf({ fighter: [], weapons: [heavyClub()] })].map((b) => b.weapons[0]);
    expect(heavy.moves.quick.damage).toBeGreaterThan(light.moves.quick.damage);
    expect(heavy.moves.quick.windup).toBeGreaterThan(light.moves.quick.windup);
    expect(weightOf(heavyClub())).toBeLessThanOrEqual(1);
  });

  it('une arme se recharge : en attendant, on donne des coups de pied', () => {
    const both = bodies([heavyClub()]), world = facing(both, 600), weapon = both[0].weapons[0];
    play(world, both, 1, KEY.quick);
    expect(world.f[0].armed).toBe(true);
    const { windup, active, recover } = weapon.moves.quick;
    play(world, both, windup + active + recover + 1);
    play(world, both, 1, KEY.quick);
    expect(world.f[0]).toMatchObject({ act: 'quick', armed: false });
    expect(play(world, both, weapon.reload).some((e) => e.kind === 'ready')).toBe(true);
    play(world, both, 1, KEY.quick);
    expect(world.f[0].armed).toBe(true);
  });

  it('on change d’arme, jusqu’aux poings', () => {
    const both = bodies([stick(200), stick(100)]), world = newWorld(both);
    expect(world.f[0].weapon).toBe(1);
    play(world, both, 2, KEY.swap);
    expect(world.f[0].weapon).toBe(-1);
  });
});

describe('la manche', () => {
  it('finit par un K.-O.', () => {
    const both = bodies(), world = facing(both, 110);
    world.f[1].hp = 3;
    const events = play(world, both, 30, KEY.quick);
    expect(events.some((e) => e.kind === 'ko')).toBe(true);
    expect(world.over).toBe(true);
    expect(winnerOf(world)).toBe(0);
  });

  it('au bout du temps, le plus en forme gagne ; à égalité on continue', () => {
    const both = bodies(), world = newWorld(both);
    play(world, both, RULES.roundSeconds * 60 + 60);
    expect(world.over).toBe(false);
    world.f[0].hp -= 5;
    play(world, both, 1);
    expect(world.over).toBe(true);
    expect(winnerOf(world)).toBe(1);
  });

  it('le perdant repart recollé, et le temps compte à proportion', () => {
    const both = bodies(), world = newWorld(both, [2, 0]);
    expect(world.f.map((f) => f.hp)).toEqual([RULES.health, RULES.health + 2 * RULES.tape]);
    expect(winnerOf(world)).toBe(-1);
    world.f[1].hp -= 10;
    expect(winnerOf(world)).toBe(0);
  });

  it('se rejoue à l’identique : la prédiction de l’invité en dépend', () => {
    const both = bodies([stick(150)]);
    const run = () => {
      const world = facing(both, 200);
      for (let i = 0; i < 400; i++) step(world, [(i * 7919) % 128, (i * 104729) % 128], both);
      return world;
    };
    const one = run();
    expect(run()).toEqual(one);
    for (const f of one.f) expect(f.x).toBeGreaterThanOrEqual(ARENA.margin);
  });
});

describe('les dessins venus du réseau', () => {
  it('refuse ce qui n’est pas un dessin', () => {
    expect(readDrawing('non')).toEqual([]);
    expect(readDrawing([null, { color: 99, width: 6, points: [1, 2] }, { color: 0, width: 500, points: [1, 2] }])).toEqual([]);
    expect(readDrawing([{ color: 0, width: 6, points: [1, NaN, 1e9, 4] }])).toEqual([{ color: 0, width: 6, points: [1, 0, 750, 4] }]);
  });
  it('une feuille blanche donne quand même un bonhomme', () => {
    expect(bodyOf({ fighter: [], weapons: [] }).figure.lines.length).toBeGreaterThan(3);
    expect(inkOf([])).toBe(0);
  });
});
