import { ARENA, RULES } from '../rules';
import type { Blow, Body, Move } from './figure';
import { placeOf } from './poses';
import { BONE, BONES, apply } from './skeleton';

/** Les commandes tiennent dans un nombre : facile à envoyer à l'autre joueur. */
export const KEY = { left: 1, right: 2, jump: 4, guard: 8, quick: 16, heavy: 32, swap: 64 } as const;

export type Act = 'free' | 'quick' | 'heavy' | 'hurt' | 'ko';
export interface Fighter {
  x: number; y: number; vx: number; vy: number;
  /** 1 : regarde à droite. */
  face: 1 | -1;
  hp: number;
  /** La vie au départ : 100, plus le scotch. */
  most: number;
  act: Act;
  /** Battements passés dans `act`. */
  t: number;
  /** Combien de temps dure une douleur. */
  stun: number;
  guard: boolean;
  /** Le coup en cours a déjà touché. */
  landed: boolean;
  /** Arme en main ; -1 pour les poings. */
  weapon: number;
  /** Battements avant que l'arme soit de nouveau prête. */
  load: number;
  /** Le coup en cours est donné avec l'arme, pas avec les poings ou les pieds. */
  armed: boolean;
  walk: number;
  keys: number;
}
/** Tout l'état d'un combat, en simples nombres : il s'envoie, se copie et se rejoue. */
export interface World { tick: number; left: number; freeze: number; over: boolean; f: [Fighter, Fighter] }

export type FightEvent =
  | { kind: 'hit' | 'guard'; who: number; x: number; y: number; damage: number }
  | { kind: 'swing'; who: number; weight: number }
  | { kind: 'jump' | 'land' | 'swap' | 'ready' | 'ko'; who: number };

const fresh = (x: number, face: 1 | -1, weapons: number, hp: number): Fighter => ({
  x, y: ARENA.ground, vx: 0, vy: 0, face, hp, most: hp, act: 'free', t: 0, stun: 0, guard: false, landed: false, weapon: weapons - 1, load: 0, armed: false, walk: 0, keys: 0,
});
/** Combien de manches de retard : autant de morceaux de scotch. */
export const lateBy = (wins: readonly [number, number], who: number) => Math.max(0, wins[1 - who] - wins[who]);
/** On commence avec la dernière arme dessinée en main. */
export const newWorld = (bodies: [Body, Body], wins: readonly [number, number] = [0, 0]): World => ({
  tick: 0, left: RULES.roundSeconds * 60, freeze: 0, over: false,
  f: [fresh(ARENA.width * 0.3, 1, bodies[0].weapons.length, RULES.health + RULES.tape * lateBy(wins, 0)), fresh(ARENA.width * 0.7, -1, bodies[1].weapons.length, RULES.health + RULES.tape * lateBy(wins, 1))],
});

export const moveOf = (f: Fighter, body: Body, blow: Blow): Move => (f.armed ? body.weapons[f.weapon].moves : RULES.bare)[blow];
/** Une main prise par l'arme qui recharge : on tape du pied. */
export const kicks = (f: Fighter) => f.act === 'heavy' || f.weapon >= 0;
export const grounded = (f: Fighter) => f.y >= ARENA.ground;

/** Le plus en forme, à proportion de sa vie de départ. -1 : égalité. */
export const winnerOf = ({ f: [a, b] }: World) => {
  const gap = a.hp * b.most - b.hp * a.most;
  return gap === 0 ? -1 : gap > 0 ? 0 : 1;
};

/** Un battement de combat. Rien d'autre ne change `world`. */
export function step(world: World, keys: [number, number], bodies: [Body, Body]): FightEvent[] {
  const events: FightEvent[] = [];
  world.tick++;
  // Les touches restent « tenues » pendant l'arrêt sur image : un appui n'est jamais perdu.
  if (world.freeze > 0) {
    world.freeze--;
    return events;
  }
  world.f.forEach((f, i) => move(f, world.f[1 - i], i, world.over ? 0 : keys[i], bodies[i], events));
  part(world.f);
  // Deux coups au même instant : chacun son tour d'avoir la priorité, sinon l'hôte serait avantagé.
  for (const i of world.tick % 2 ? [0, 1] : [1, 0]) strike(world, i, bodies, world.f[i], events);
  if (!world.over) {
    if (world.left > 0) world.left--;
    // À égalité au bout du temps, le prochain coup décide.
    if (world.f.some((f) => f.hp <= 0) || (world.left === 0 && winnerOf(world) !== -1)) world.over = true;
  }
  return events;
}

function move(f: Fighter, other: Fighter, who: number, keys: number, body: Body, events: FightEvent[]) {
  const pressed = keys & ~f.keys, onGround = grounded(f);
  f.keys = keys;
  f.t++;
  if (f.load > 0 && --f.load === 0) events.push({ kind: 'ready', who });
  if (f.act === 'quick' || f.act === 'heavy') {
    const m = moveOf(f, body, f.act);
    // Le coup lourd emporte vers l'avant.
    if (f.t === m.windup) {
      if (onGround) f.vx = f.face * (f.act === 'heavy' ? 9 : 4);
      events.push({ kind: 'swing', who, weight: f.armed ? body.weapons[f.weapon].weight : 0 });
    }
    if (f.t >= m.windup + m.active + m.recover) rest(f);
  } else if (f.act === 'hurt' && f.t >= f.stun) rest(f);

  f.guard = f.act === 'free' && onGround && !!(keys & KEY.guard);
  if (f.act === 'free') {
    if (Math.abs(other.x - f.x) > 8 && onGround) f.face = other.x > f.x ? 1 : -1;
    const drag = 1 - RULES.weapon.drag * (body.weapons[f.weapon]?.weight ?? 0);
    const want = f.guard ? 0 : ((keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0)) * RULES.walk * drag;
    f.vx += (want - f.vx) * (onGround ? 0.35 : 0.12);
    if (onGround) f.walk += Math.abs(f.vx) * 0.034;
    if (pressed & KEY.jump && onGround && !f.guard) {
      f.vy = -RULES.jump;
      events.push({ kind: 'jump', who });
    }
    if (pressed & KEY.swap && body.weapons.length) {
      f.weapon = f.weapon + 1 >= body.weapons.length ? -1 : f.weapon + 1;
      events.push({ kind: 'swap', who });
    }
    const blow = pressed & KEY.heavy ? 'heavy' : pressed & KEY.quick ? 'quick' : null;
    if (blow) {
      f.act = blow;
      f.t = 0;
      f.landed = f.guard = false;
      const weapon = body.weapons[f.weapon];
      f.armed = !!weapon && f.load === 0;
      if (f.armed) {
        const m = moveOf(f, body, blow);
        f.load = m.windup + m.active + m.recover + weapon.reload;
      }
    }
  } else if (onGround) f.vx *= f.act === 'ko' ? 0.9 : 0.86;

  // Il tombe à la renverse : près du bord, on le garde sur la page.
  if (f.act === 'ko') f.x += (f.face > 0 ? Math.max(0, 330 - f.x) : Math.min(0, ARENA.width - 330 - f.x)) * 0.09;

  f.vy += RULES.gravity;
  f.x = Math.max(ARENA.margin, Math.min(ARENA.width - ARENA.margin, f.x + f.vx));
  f.y += f.vy;
  if (f.y >= ARENA.ground) {
    if (f.vy > 6) events.push({ kind: 'land', who });
    f.y = ARENA.ground;
    f.vy = 0;
  }
}

function rest(f: Fighter) {
  f.act = 'free';
  f.t = 0;
}

/** Deux feuilles de papier ne se traversent pas, sauf en sautant par-dessus. */
function part([a, b]: [Fighter, Fighter]) {
  const gap = b.x - a.x, room = 70;
  if (Math.abs(gap) >= room || Math.abs(a.y - b.y) > 170 || a.act === 'ko' || b.act === 'ko') return;
  const push = ((room - Math.abs(gap)) / 2) * (gap >= 0 ? 1 : -1) * 0.5;
  a.x = Math.max(ARENA.margin, Math.min(ARENA.width - ARENA.margin, a.x - push));
  b.x = Math.max(ARENA.margin, Math.min(ARENA.width - ARENA.margin, b.x + push));
}

function strike(world: World, who: number, bodies: [Body, Body], f: Fighter, events: FightEvent[]) {
  if ((f.act !== 'quick' && f.act !== 'heavy') || f.landed) return;
  const m = moveOf(f, bodies[who], f.act), other = world.f[1 - who];
  if (f.t < m.windup || f.t >= m.windup + m.active || other.act === 'ko') return;
  const target = placeOf(other, bodies[1 - who], world.tick);
  bodies[1 - who].figure.bend(target.bones);
  // Une arme va vite : on regarde aussi entre deux battements.
  for (let sub = 0; sub < 3; sub++) {
    const at = touch({ ...f, t: f.t + sub / 3 }, bodies[who], bodies[1 - who], target.bones, world.tick);
    if (at) return land(world, who, m.damage, at, events);
  }
}

/** Là où le crayon de l'un touche le crayon de l'autre, ou son cœur. */
function touch(f: Fighter, mine: Body, theirs: Body, bones: ReturnType<typeof placeOf>['bones'], tick: number): [number, number] | null {
  const place = placeOf(f, mine, tick), weapon = f.armed ? mine.weapons[f.weapon] : null;
  const tips: number[] = [];
  if (weapon) {
    weapon.hold(place.hand, place.blade, place.size, f.face);
    for (const line of weapon.lines) for (let i = 0; i < line.points.length; i += 4) tips.push(line.points[i], line.points[i + 1]);
  } else tips.push(...(kicks(f) ? place.foot : place.hand));
  const reach = weapon ? 13 : RULES.fist;
  // Le cœur : même un tout petit dessin peut être touché.
  const hearts = [BONE.torso, BONE.head].flatMap((b) => [0.15, 0.5, 0.85].map((k) => {
    const { from, to } = BONES[b];
    return apply(bones[b], from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k);
  }));
  for (let t = 0; t < tips.length; t += 2) {
    const x = tips[t], y = tips[t + 1];
    for (const [hx, hy] of hearts) if ((hx - x) ** 2 + (hy - y) ** 2 < (reach + 16) ** 2) return [x, y];
    for (const { points } of theirs.figure.lines) for (let i = 0; i < points.length; i += 4) {
      if ((points[i] - x) ** 2 + (points[i + 1] - y) ** 2 < reach ** 2) return [x, y];
    }
  }
  return null;
}

function land(world: World, who: number, damage: number, [x, y]: [number, number], events: FightEvent[]) {
  const f = world.f[who], other = world.f[1 - who], heavy = f.act === 'heavy';
  // La garde arrête les coups rapides venus de face. Le coup lourd la perce.
  const parried = other.guard && !heavy && other.face !== f.face;
  const dealt = parried ? Math.max(1, Math.round(damage * RULES.guardLeak)) : damage;
  f.landed = true;
  other.hp = Math.max(0, other.hp - dealt);
  world.freeze = parried ? 3 : Math.min(11, 4 + Math.round(damage / 4));
  events.push({ kind: parried ? 'guard' : 'hit', who: 1 - who, x, y, damage: dealt });
  if (other.hp === 0) {
    other.act = 'ko';
    other.t = 0;
    other.vx = f.face * 9;
    other.vy = -9;
    events.push({ kind: 'ko', who: 1 - who });
  } else if (parried) {
    f.vx = -f.face * 7;
    other.vx = f.face * 4;
  } else {
    other.act = 'hurt';
    other.t = 0;
    other.stun = 13 + Math.round(damage * 0.6);
    other.vx = f.face * (5 + damage * 0.4);
    other.vy = -(2 + damage * 0.25);
  }
}
