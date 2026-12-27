import { ARENA, RULES } from '../rules';
import { placeOf, sizeOf } from './poses';
import { BONE, BONES, apply } from './skeleton';
import type { Blow, Body, Move, Tool } from './tools';

/** Les commandes tiennent dans un nombre : facile à envoyer à l'autre joueur. */
export const KEY = { left: 1, right: 2, jump: 4, guard: 8, quick: 16, heavy: 32, down: 64 } as const;

export type Act = 'free' | 'quick' | 'heavy' | 'hurt' | 'ko';
export interface Fighter {
  x: number; y: number; vx: number; vy: number;
  /** 1 : regarde à droite. */
  face: 1 | -1;
  hp: number;
  act: Act;
  /** Battements passés dans `act`. */
  t: number;
  /** Combien de temps dure une douleur. */
  stun: number;
  guard: boolean;
  /** Accroupi. Le coup donné ainsi est bas, et la garde aussi. */
  low: boolean;
  /** Le coup en cours a déjà touché. */
  landed: boolean;
  /** Battements avant que l'arme ou le sort soit de nouveau prêt. */
  load: number;
  /** Le coup en cours est donné avec l'arme ou le sort, pas avec les poings ou les pieds. */
  armed: boolean;
  walk: number;
  keys: number;
}
/** Un sort en vol. */
/** `who` : à qui il profite ; `from` : qui l'a dessiné. Les deux diffèrent quand il a été renvoyé. */
export interface Shot { who: number; from: number; x: number; y: number; vx: number; vy: number; heavy: boolean; low: boolean; age: number }
/** Tout l'état d'un combat, en simples nombres : il s'envoie, se copie et se rejoue. */
export interface World { tick: number; left: number; freeze: number; over: boolean; f: [Fighter, Fighter]; shots: Shot[] }

export type FightEvent =
  | { kind: 'hit' | 'guard'; who: number; x: number; y: number; damage: number }
  | { kind: 'swing'; who: number; weight: number }
  | { kind: 'jump' | 'land' | 'ready' | 'cast' | 'return' | 'ko'; who: number };

const fresh = (x: number, face: 1 | -1): Fighter => ({
  x, y: ARENA.ground, vx: 0, vy: 0, face, hp: RULES.health, act: 'free', t: 0, stun: 0, guard: false, low: false, landed: false, load: 0, armed: false, walk: 0, keys: 0,
});
export const newWorld = (): World => ({
  tick: 0, left: RULES.roundSeconds * 60, freeze: 0, over: false, shots: [], f: [fresh(ARENA.width * 0.3, 1), fresh(ARENA.width * 0.7, -1)],
});

export const moveOf = (f: Fighter, body: Body, blow: Blow): Move => (f.armed && body.tool ? body.tool.moves : RULES.bare)[blow];
/** Une main prise par l'arme qui recharge : on tape du pied. Un sort laisse les mains libres. */
export const kicks = (f: Fighter, body: Body) => f.act === 'heavy' || body.tool?.kind === 'weapon';
export const grounded = (f: Fighter) => f.y >= ARENA.ground;

/** -1 : égalité. */
export const winnerOf = ({ f: [a, b] }: World) => (a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1);

/** Un battement de combat. Rien d'autre ne change `world`. */
export function step(world: World, keys: [number, number], bodies: [Body, Body]): FightEvent[] {
  const events: FightEvent[] = [];
  world.tick++;
  // Les touches restent « tenues » pendant l'arrêt sur image : un appui n'est jamais perdu.
  if (world.freeze > 0) {
    world.freeze--;
    return events;
  }
  world.f.forEach((f, i) => move(f, world.f[1 - i], i, world.over ? 0 : keys[i], bodies[i], world, events));
  part(world.f);
  // Deux coups au même instant : chacun son tour d'avoir la priorité, sinon l'hôte serait avantagé.
  if (!world.over) {
    for (const i of world.tick % 2 ? [0, 1] : [1, 0]) strike(world, i, bodies, world.f[i], events);
    fly(world, bodies, events);
    if (world.left > 0) world.left--;
    // À égalité au bout du temps, le prochain coup décide.
    if (world.f.some((f) => f.hp <= 0) || (world.left === 0 && winnerOf(world) !== -1)) {
      world.over = true;
      world.shots = [];
    }
  }
  return events;
}

function move(f: Fighter, other: Fighter, who: number, keys: number, body: Body, world: World, events: FightEvent[]) {
  const { tool } = body;
  const pressed = keys & ~f.keys, onGround = grounded(f);
  f.keys = keys;
  f.t++;
  if (f.load > 0 && --f.load === 0) events.push({ kind: 'ready', who });
  if (f.act === 'quick' || f.act === 'heavy') {
    const m = moveOf(f, body, f.act);
    // Le coup lourd emporte vers l'avant.
    if (f.t === m.windup) {
      if (f.armed && tool?.kind === 'spell') {
        cast(world, who, f, body, tool);
        events.push({ kind: 'cast', who });
      } else {
        if (onGround) f.vx = f.face * (f.act === 'heavy' ? 9 : 4);
        events.push({ kind: 'swing', who, weight: f.armed && tool ? tool.weight : 0 });
      }
    }
    if (f.t >= m.windup + m.active + m.recover) rest(f);
  } else if (f.act === 'hurt' && f.t >= f.stun) rest(f);

  f.guard = f.act === 'free' && onGround && !!(keys & KEY.guard);
  // On garde sa hauteur pendant tout un coup.
  if (f.act !== 'quick' && f.act !== 'heavy') f.low = f.act === 'free' && onGround && !!(keys & KEY.down);
  if (f.act === 'free') {
    if (Math.abs(other.x - f.x) > 8 && onGround) f.face = other.x > f.x ? 1 : -1;
    const drag = 1 - RULES.weapon.drag * (tool?.weight ?? 0);
    const want = f.guard ? 0 : (f.low ? RULES.crawl : 1) * ((keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0)) * RULES.walk * drag;
    f.vx += (want - f.vx) * (onGround ? 0.35 : 0.12);
    if (onGround) f.walk += Math.abs(f.vx) * 0.034;
    if (pressed & KEY.jump && onGround && !f.guard) {
      f.vy = -RULES.jump;
      events.push({ kind: 'jump', who });
    }
    const blow = pressed & KEY.heavy ? 'heavy' : pressed & KEY.quick ? 'quick' : null;
    if (blow) {
      f.act = blow;
      f.t = 0;
      f.landed = f.guard = false;
      f.armed = !!tool && f.load === 0;
      if (tool && f.armed) {
        const m = moveOf(f, body, blow);
        f.load = m.windup + m.active + m.recover + tool.reload;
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

/** Le sort quitte la main. Lancé debout, il passe au-dessus de quelqu'un d'accroupi. */
function cast(world: World, who: number, f: Fighter, body: Body, tool: Tool) {
  const [x] = placeOf(f, body, world.tick).hand, heavy = f.act === 'heavy', { big, high, low } = RULES.spell;
  world.shots.push({ who, from: who, x: x + f.face * 20, y: f.y - (f.low ? low : high), vx: f.face * tool.speed * (heavy ? big.speed : 1), vy: 0, heavy, low: f.low, age: 0 });
}

function fly(world: World, bodies: [Body, Body], events: FightEvent[]) {
  world.shots = world.shots.filter((s) => {
    const tool = bodies[s.from].tool, other = world.f[1 - s.who];
    s.age++;
    s.x += s.vx;
    s.y += s.vy;
    if (!tool || s.x < -120 || s.x > ARENA.width + 120) return false;
    // Loin de l'autre, inutile de regarder de près. Après un K.-O., plus rien ne touche.
    if (Math.abs(s.x - other.x) > 260 || world.f.some((f) => f.hp <= 0) || (other.low && !s.low)) return true;
    tool.place([s.x, s.y], turnOf(s), sizeOf(s), Math.sign(s.vx));
    const at = touch(tool.tips(), 9, other, bodies[1 - s.who], world.tick);
    if (!at) return true;
    land(world, s.who, tool.moves[s.heavy ? 'heavy' : 'quick'].damage, at, s, s.vx > 0 ? 1 : -1, events);
    return false;
  });
}
/** Un sort roule en volant. */
export const turnOf = (s: Shot) => s.age * (s.heavy ? 0.09 : 0.05);

function strike(world: World, who: number, bodies: [Body, Body], f: Fighter, events: FightEvent[]) {
  if ((f.act !== 'quick' && f.act !== 'heavy') || f.landed) return;
  const body = bodies[who], m = moveOf(f, body, f.act), weapon = f.armed ? body.tool : null, other = world.f[1 - who];
  if (weapon?.kind === 'spell' || f.t < m.windup || f.t >= m.windup + m.active) return;
  // Une arme va vite : on regarde aussi entre deux battements.
  for (let sub = 0; sub < 3; sub++) {
    const now = { ...f, t: f.t + sub / 3 }, place = placeOf(now, body, world.tick);
    weapon?.place(place.hand, place.blade, place.size, f.face);
    const tips = weapon ? weapon.tips() : [...(kicks(f, body) ? place.foot : place.hand)];
    // Bien visé, un coup renvoie le sort de l'autre.
    for (const s of world.shots) if (s.who !== who && near(tips, s.x, s.y, weapon ? 42 : 52)) {
      s.who = who;
      s.vx *= -1.15;
      events.push({ kind: 'return', who });
    }
    // Tout ce qui est haut passe au-dessus de quelqu'un d'accroupi, sauf un coup donné en sautant.
    const over = other.low && !f.low && grounded(f);
    const at = over || other.act === 'ko' ? null : touch(tips, weapon ? 13 : RULES.fist, other, bodies[1 - who], world.tick);
    if (!at) continue;
    f.landed = true;
    return land(world, who, m.damage, at, { heavy: f.act === 'heavy', low: f.low }, f.face, events);
  }
}

function near(tips: ArrayLike<number>, x: number, y: number, reach: number) {
  for (let t = 0; t < tips.length; t += 2) if ((tips[t] - x) ** 2 + (tips[t + 1] - y) ** 2 < reach ** 2) return true;
  return false;
}

/** Là où ces points touchent le crayon de l'autre, ou son cœur. */
function touch(tips: number[], reach: number, other: Fighter, theirs: Body, tick: number): [number, number] | null {
  const { bones } = placeOf(other, theirs, tick);
  theirs.figure.bend(bones);
  // Le cœur : même un tout petit dessin peut être touché.
  const hearts = [BONE.torso, BONE.head].flatMap((b) => [0.15, 0.5, 0.85].map((k) => {
    const { from, to } = BONES[b];
    return apply(bones[b], from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k);
  }));
  for (let t = 0; t < tips.length; t += 2) {
    const x = tips[t], y = tips[t + 1];
    for (const [hx, hy] of hearts) if ((hx - x) ** 2 + (hy - y) ** 2 < (reach + 16) ** 2) return [x, y];
    for (const { points } of theirs.figure.lines) if (near(points, x, y, reach)) return [x, y];
  }
  return null;
}

function land(world: World, who: number, damage: number, [x, y]: [number, number], { heavy, low }: { heavy: boolean; low: boolean }, way: 1 | -1, events: FightEvent[]) {
  const f = world.f[who], other = world.f[1 - who];
  // La garde arrête les coups rapides venus de face, à la bonne hauteur. Le coup lourd la perce.
  const parried = other.guard && !heavy && other.low === low && other.face !== way;
  const dealt = parried ? Math.max(1, Math.round(damage * RULES.guardLeak)) : damage;
  other.hp = Math.max(0, other.hp - dealt);
  world.freeze = parried ? 3 : Math.min(11, 4 + Math.round(damage / 4));
  events.push({ kind: parried ? 'guard' : 'hit', who: 1 - who, x, y, damage: dealt });
  if (other.hp === 0) {
    other.act = 'ko';
    other.t = 0;
    other.vx = way * 9;
    other.vy = -9;
    events.push({ kind: 'ko', who: 1 - who });
  } else if (parried) {
    if (f.landed) f.vx = -way * 7;
    other.vx = way * 4;
  } else {
    other.act = 'hurt';
    other.t = 0;
    other.stun = 13 + Math.round(damage * 0.6);
    other.vx = way * (5 + damage * 0.4);
    other.vy = -(2 + damage * 0.25);
  }
}
