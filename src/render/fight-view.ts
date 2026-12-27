import type { Body } from '../fight/figure';
import { placeOf, poseOf } from '../fight/poses';
import { Pose, blend } from '../fight/skeleton';
import { FightEvent, World } from '../fight/world';
import { ARENA, RULES } from '../rules';
import { Effects, lettering } from './effects';
import { paintPage } from './page';
import { INK, boilFrame, drawCutout, grain, ring, sketchLine } from './pencil';

export interface Score { names: [string, string]; wins: [number, number] }
const RED = '#b8503f', BLUE = '#4f7696';

/** Dessine un combat. Ne décide de rien. */
export class FightView {
  readonly effects = new Effects();
  private c: CanvasRenderingContext2D;
  private page: HTMLCanvasElement | null = null;
  private paper: CanvasPattern;
  private poses: [Pose | null, Pose | null] = [null, null];
  /** La vie affichée rattrape la vraie : on voit ce qu'on vient de perdre. */
  private shown = [RULES.health, RULES.health];
  private scale = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
    this.paper = this.c.createPattern(grain(), 'repeat')!;
    const fit = () => {
      this.scale = Math.min(innerWidth / ARENA.width, innerHeight / ARENA.height);
      const sharp = Math.min(2, devicePixelRatio || 1) * this.scale;
      canvas.width = Math.round(ARENA.width * sharp);
      canvas.height = Math.round(ARENA.height * sharp);
      canvas.style.width = `${ARENA.width * this.scale}px`;
      this.page = null;
    };
    addEventListener('resize', fit);
    fit();
  }

  reset(clean = false) {
    this.poses = [null, null];
    this.shown = [RULES.health, RULES.health];
    if (clean) this.effects.clear();
  }

  event(event: FightEvent, bodies: [Body, Body]) {
    const lines = bodies[event.who].figure.lines;
    this.effects.add(event, lines.length ? lines.map((l) => l.color) : [0]);
  }

  /** Une image, `score` absent quand le combat ne sert que de décor au menu. */
  draw(world: World, bodies: [Body, Body], seconds: number, score: Score | null) {
    const { c, canvas, effects } = this, zoom = canvas.width / ARENA.width, frame = boilFrame(seconds);
    this.page ??= paintPage(zoom);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.page, 0, 0);
    c.setTransform(zoom, 0, 0, zoom, Math.sin(seconds * 71) * effects.shake * zoom, Math.cos(seconds * 83) * effects.shake * zoom);
    effects.drawStains(c);
    this.leaves(seconds);
    // Celui qui frappe passe devant.
    const order = world.f[0].act === 'free' || world.f[0].act === 'hurt' || world.f[0].act === 'ko' ? [0, 1] : [1, 0];
    for (const i of order) this.fighter(world, bodies, i, frame);
    effects.draw(c);
    if (score) this.board(world, bodies, score, frame);
    c.fillStyle = this.paper;
    c.globalAlpha = 0.8;
    c.fillRect(-20, -20, ARENA.width + 40, ARENA.height + 40);
    c.globalAlpha = 1;
  }

  private fighter(world: World, bodies: [Body, Body], i: number, frame: number) {
    const { c } = this, f = world.f[i], body = bodies[i];
    const wanted = poseOf(f, body, world.tick), last = this.poses[i];
    const shown = (this.poses[i] = last ? blend(last, wanted, f.act === 'quick' || f.act === 'heavy' ? 0.85 : 0.35) : wanted);
    const jolt = world.freeze > 0 && f.act === 'hurt' ? Math.sin(world.freeze * 2.4) * 6 : 0;
    const place = placeOf({ ...f, x: f.x + jolt }, body, world.tick, shown);
    const high = Math.max(0.3, 1 - (ARENA.ground - f.y) / 260);
    for (let k = 0; k < 5; k++) sketchLine(c, [f.x - 46 * high + k * 5, ARENA.ground + 6 + k * 4, f.x + 46 * high - k * 6, ARENA.ground + 5 + k * 4], { alpha: 0.2, passes: 1, width: 2 });
    // Plus il est blessé, plus le trait tremble et s'efface.
    const hurt = 1 - f.hp / RULES.health, look = { size: place.size / 0.85, frame, shake: 0.9 + hurt * 2.6, fade: 1 - hurt * 0.4 };
    body.figure.bend(place.bones);
    const weapon = body.weapons[f.weapon];
    weapon?.hold(place.hand, place.blade, place.size, f.face);
    if (weapon) drawCutout(c, weapon.lines, { size: place.size, frame, shake: 0.8 });
    drawCutout(c, body.figure.lines, look);
    if (f.guard) sketchLine(c, ring(f.x + f.face * 18, f.y - 135, 82, 150, -1 + (f.face < 0 ? Math.PI : 0), 1 + (f.face < 0 ? Math.PI : 0)), { color: BLUE, alpha: 0.6, width: 4 });
    if (f.act === 'ko' && f.t > 50) for (let k = 0; k < 3; k++) {
      const a = world.tick * 0.06 + k * 2.1;
      lettering(c, '✶', f.x - f.face * 200 + Math.cos(a) * 46, ARENA.ground - 95 + Math.sin(a) * 14, 28, '#d59a3a');
    }
  }

  /** Quelques feuilles mortes, qui ne s'arrêtent jamais. */
  private leaves(seconds: number) {
    const { c } = this;
    for (let i = 0; i < 7; i++) {
      const t = seconds * (0.05 + i * 0.006) + i * 0.37, k = t % 1, x = ((i * 211 + Math.floor(t) * 331) % 1200) + Math.sin(k * 14 + i) * 46, y = -20 + k * 640;
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(k * 14 + i + 1) * 0.9);
      sketchLine(c, [-9, 0, -2, -6, 9, 0, -2, 6, -9, 0, 11, 1], { color: i % 2 ? '#b8503f' : '#c08a35', alpha: 0.5 * Math.min(1, (1 - k) * 6), passes: 1, shake: 0.6 });
      c.restore();
    }
  }

  /** La vie se gomme de l'extérieur vers le milieu ; les manches se comptent en bâtons. */
  private board(world: World, bodies: [Body, Body], { names, wins }: Score, frame: number) {
    const { c } = this, long = 420;
    for (const i of [0, 1]) {
      const f = world.f[i], side = i ? -1 : 1, edge = i ? ARENA.width - 86 : 86, color = i ? BLUE : RED;
      this.shown[i] += (f.hp - this.shown[i]) * 0.06;
      const at = (hp: number) => edge + side * long * (1 - hp / RULES.health);
      const inner = edge + side * long, full = at(f.hp), late = at(Math.max(f.hp, this.shown[i]));
      const fill = (from: number, to: number, tint: string, alpha: number) => {
        c.beginPath();
        for (let x = Math.min(from, to), k = 0; x < Math.max(from, to); x += 7, k++) c[k ? 'lineTo' : 'moveTo'](x, k % 2 ? 62 : 36);
        c.strokeStyle = tint;
        c.globalAlpha = alpha;
        c.lineWidth = 6;
        c.stroke();
        c.globalAlpha = 1;
      };
      fill(late, full, '#d59a3a', 0.6);
      fill(full, inner, color, 0.85);
      sketchLine(c, [edge, 31, inner, 31, inner, 67, edge, 67, edge, 31], { width: 3 });
      lettering(c, names[i], edge, 90, 30, color, i ? 'right' : 'left');
      for (let w = 0; w < RULES.winsNeeded; w++) {
        const x = inner - side * (12 + w * 24);
        sketchLine(c, w < wins[i] ? [x + 3, 80, x - 3, 106] : ring(x, 93, 3), { color, width: w < wins[i] ? 5 : 2, alpha: w < wins[i] ? 0.9 : 0.4 });
      }
      // L'arsenal, en petit sous le nom.
      bodies[i].weapons.forEach((weapon, k) => {
        const held = f.weapon === k;
        c.save();
        c.translate(edge + side * (20 + k * 54), 178);
        c.scale(0.12, 0.12);
        drawCutout(c, weapon.lines.map((l) => ({ ...l, points: l.rest.map((v, n) => v - (n % 2 ? 590 : 300)) })), { frame: held ? frame : 0, shake: held ? 6 : 0, fade: held ? 1 : 0.35, shadow: 0 });
        c.restore();
      });
    }
    const left = Math.ceil(world.left / 60), late = world.left === 0;
    sketchLine(c, ring(ARENA.width / 2, 54, 44, 38), { width: 3, fill: '#fbf5e6' });
    lettering(c, late ? '!!' : String(left), ARENA.width / 2, 57, 48, left <= 10 ? RED : INK);
    if (late && !world.over) lettering(c, 'Le prochain coup décide !', ARENA.width / 2, 118, 34, RED);
  }
}
