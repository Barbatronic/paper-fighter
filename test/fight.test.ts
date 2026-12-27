import { describe, expect, it } from 'vitest';
import { Drawing, inkOf, readDrawing } from '../src/drawing/ink';
import { stickman } from '../src/drawing/doodles';
import { Body, ToolKind, bodyOf, weightOf } from '../src/fight/tools';
import { FightEvent, KEY, World, newWorld, step, winnerOf } from '../src/fight/world';
import { ARENA, RULES } from '../src/rules';

const stick = (top: number): Drawing => [{ color: 0, width: 6, points: [300, 600, 300, top] }];
const heavyClub = (): Drawing => [{ color: 0, width: 34, points: Array.from({ length: 40 }, (_, i) => [i % 2 ? 380 : 220, 600 - i * 12]).flat() }];
const body = (drawing?: Drawing, kind: ToolKind = 'weapon') => bodyOf({ fighter: stickman(), tool: drawing ? { kind, drawing } : null });
const bodies = (a?: Drawing, b?: Drawing): [Body, Body] => [body(a), body(b)];
const ball = (): Drawing => [{ color: 1, width: 14, points: [200, 300, 400, 300, 400, 500, 200, 500, 200, 300] }];
const mages = (): [Body, Body] => [body(ball(), 'spell'), body(ball(), 'spell')];

/** Joue `ticks` battements avec les mêmes touches, et rend ce qui s'est passé. */
function play(world: World, both: [Body, Body], ticks: number, a = 0, b = 0) {
  const events: FightEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...step(world, [a, b], both));
  return events;
}
const facing = (_: [Body, Body], gap: number) => {
  const world = newWorld();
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
    const both = bodies(heavyClub()), world = facing(both, 150);
    expect(play(world, both, 120, KEY.quick).filter((e) => e.kind === 'hit')).toHaveLength(1);
  });

  it('une arme longue porte plus loin qu’une courte', () => {
    const reach = (top: number) => {
      let best = 0;
      for (let gap = 80; gap < 450; gap += 10) {
        const both = bodies(stick(top)), world = facing(both, gap);
        play(world, both, 40, KEY.quick);
        if (lost(world, 1)) best = gap;
      }
      return best;
    };
    expect(reach(60)).toBeGreaterThan(reach(450) + 60);
  });

  it('la garde arrête le coup rapide, le coup lourd la perce', () => {
    for (const weapon of [undefined, stick(200)]) {
      const both = bodies(weapon), a = facing(both, 120), b = facing(both, 120);
      play(a, both, 5, 0, KEY.guard);
      play(a, both, 30, KEY.quick, KEY.guard);
      play(b, both, 5, 0, KEY.guard);
      play(b, both, 40, KEY.heavy, KEY.guard);
      expect(lost(a, 1)).toBeGreaterThan(0);
      expect(lost(a, 1)).toBeLessThan(4);
      expect(lost(b, 1)).toBeGreaterThanOrEqual(10);
    }
  });

  it('garde haute contre coup haut, garde basse contre coup bas', () => {
    const hurt = (attack: number, guard: number) => {
      const both = bodies(), world = facing(both, 95);
      play(world, both, 5, attack & KEY.down, KEY.guard | guard);
      play(world, both, 30, attack, KEY.guard | guard);
      return lost(world, 1);
    };
    const high = KEY.quick, low = KEY.quick | KEY.down, full = RULES.bare.quick.damage;
    expect(hurt(low, 0)).toBe(full);
    expect(hurt(low, KEY.down)).toBeLessThan(full);
    expect(hurt(high, 0)).toBeLessThan(full);
  });

  it('se baisser évite tout ce qui est haut, pas ce qui est bas', () => {
    for (const blow of [KEY.quick, KEY.heavy]) for (const [both, gap] of [[bodies(), 95], [bodies(stick(100)), 150], [mages(), 450]] as const) {
      const high = facing(both, gap), low = facing(both, gap);
      play(high, both, 130, blow, KEY.down);
      expect(lost(high, 1)).toBe(0);
      play(low, both, 130, blow | KEY.down, KEY.down);
      expect(lost(low, 1)).toBeGreaterThan(0);
    }
  });

  it('un sort bas s’évite en sautant, un sort haut touche quelqu’un debout', () => {
    for (const heavy of [false, true]) {
      const both = mages(), shoot = (y: number, low: boolean, late = 99) => {
        const world = facing(both, 200);
        world.shots.push({ who: 0, from: 0, x: 500, y: ARENA.ground - y, vx: 9, vy: 0, heavy, low, age: 0 });
        play(world, both, late);
        play(world, both, 60, 0, KEY.jump);
        return lost(world, 1);
      };
      // Bien synchronisé, le saut suffit.
      expect(Math.min(...[6, 10, 14, 18].map((late) => shoot(RULES.spell.low, true, late)))).toBe(0);
      expect(shoot(RULES.spell.low, true)).toBeGreaterThan(0);
      expect(shoot(RULES.spell.high, false)).toBeGreaterThan(0);
    }
  });

  it('marche aussi vers la gauche', () => {
    const both = bodies(undefined, stick(200)), world = facing(both, 130);
    play(world, both, 40, 0, KEY.quick);
    expect(lost(world, 0)).toBeGreaterThan(0);
  });
});

describe('les armes', () => {
  it('plus de crayon : plus fort et plus lent', () => {
    const [light, heavy] = [body(stick(200)), body(heavyClub())].map((b) => b.tool!);
    expect(heavy.moves.quick.damage).toBeGreaterThan(light.moves.quick.damage);
    expect(heavy.moves.quick.windup).toBeGreaterThan(light.moves.quick.windup);
    expect(weightOf(heavyClub())).toBeLessThanOrEqual(1);
  });

  it('une arme se recharge : en attendant, on donne des coups de pied', () => {
    const both = bodies(heavyClub()), world = facing(both, 600), weapon = both[0].tool!;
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

});

describe('les sorts', () => {
  it('traversent la page et touchent de loin', () => {
    const both = mages(), world = facing(both, 500);
    const events = play(world, both, 120, KEY.quick);
    expect(events.some((e) => e.kind === 'cast')).toBe(true);
    expect(lost(world, 1)).toBeGreaterThan(5);
    expect(world.shots).toHaveLength(0);
  });

  it('la garde arrête le sort rapide', () => {
    const both = mages(), world = facing(both, 400);
    play(world, both, 120, KEY.quick, KEY.guard);
    expect(lost(world, 1)).toBeGreaterThan(0);
    expect(lost(world, 1)).toBeLessThan(5);
  });

  it('un coup bien placé renvoie le sort', () => {
    const both = bodies(stick(150)), world = facing(both, 420);
    both[1] = body(ball(), 'spell');
    world.shots.push({ who: 1, from: 1, x: 800, y: ARENA.ground - RULES.spell.high, vx: -9, vy: 0, heavy: false, low: false, age: 0 });
    const events = play(world, both, 80, KEY.quick);
    expect(events.some((e) => e.kind === 'return')).toBe(true);
    expect(lost(world, 0)).toBe(0);
    expect(lost(world, 1)).toBeGreaterThan(0);
  });

  it('un K.-O. ne peut pas être double', () => {
    const both = mages(), world = facing(both, 300);
    for (const f of world.f) f.hp = 1;
    play(world, both, 120, KEY.quick, KEY.quick);
    expect(world.over).toBe(true);
    expect(world.f.filter((f) => f.hp === 0)).toHaveLength(1);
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
    const both = bodies(), world = newWorld();
    play(world, both, RULES.roundSeconds * 60 + 60);
    expect(world.over).toBe(false);
    world.f[0].hp -= 5;
    play(world, both, 1);
    expect(world.over).toBe(true);
    expect(winnerOf(world)).toBe(1);
  });

  it('se rejoue à l’identique : la prédiction de l’invité en dépend', () => {
    const both = bodies(stick(150));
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
    expect(bodyOf({ fighter: [], tool: null }).figure.lines.length).toBeGreaterThan(3);
    expect(inkOf([])).toBe(0);
  });
});
