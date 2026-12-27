import { COLORS } from '../drawing/ink';
import { ARENA } from '../rules';
import type { FightEvent } from '../fight/world';
import { CUT, INK, sketchLine } from './pencil';

interface Scrap { x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; color: string; life: number }
interface Shout { x: number; y: number; text: string; age: number; tilt: number; color: string; size: number }

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const SOFT = ['Paf !', 'Tac !', 'Aïe !', 'Pif !', 'Ouille !'], HARD = ['SBAM !', 'BADABOUM !', 'CRAAAC !', 'SCHPLONK !'], PARRIED = ['Même pas mal', 'Tut tut', 'Raté !'];

/** Confettis de papier, onomatopées, et les taches qui restent sur la page d'une manche à l'autre. */
export class Effects {
  shake = 0;
  private scraps: Scrap[] = [];
  private shouts: Shout[] = [];
  private stains = document.createElement('canvas');

  constructor() {
    this.stains.width = ARENA.width;
    this.stains.height = ARENA.height;
  }

  clear() {
    this.stains.getContext('2d')!.clearRect(0, 0, ARENA.width, ARENA.height);
  }

  add(event: FightEvent, colors: number[]) {
    if (event.kind === 'return') this.shouts.push({ x: ARENA.width / 2, y: 210, text: 'Retour à l’envoyeur !', age: 0, tilt: -0.05, color: '#80638f', size: 44 });
    if (event.kind !== 'hit' && event.kind !== 'guard') return;
    const { x, y, damage } = event, hard = damage >= 13, hit = event.kind === 'hit';
    if (hit) this.shake = Math.min(15, damage * 0.7);
    for (let i = 0; i < (hit ? 5 + damage : 4); i++) {
      const a = Math.random() * 6.3, v = 2 + Math.random() * (hit ? 8 : 4);
      this.scraps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, turn: a, spin: (Math.random() - 0.5) * 0.4, size: 4 + Math.random() * 8, color: Math.random() < 0.45 ? CUT : COLORS[pick(colors)][0], life: 90 + Math.random() * 60 });
    }
    this.shouts.push({ x: x + (Math.random() - 0.5) * 60, y: Math.min(y - 70, ARENA.ground - 330), text: pick(!hit ? PARRIED : hard ? HARD : SOFT), age: 0, tilt: (Math.random() - 0.5) * 0.4, color: hit ? '#b8503f' : '#4f7696', size: hard ? 62 : hit ? 44 : 30 });
    if (!hit) return;
    const c = this.stains.getContext('2d')!, color = COLORS[pick(colors)][0];
    const points: number[] = [];
    for (let i = 0; i < 9; i++) points.push(x + (Math.random() - 0.5) * 34, y + (Math.random() - 0.5) * 26);
    sketchLine(c, points, { color, alpha: 0.16, width: 2.5, passes: 1 });
  }

  tick() {
    this.shake *= 0.86;
    for (const s of this.scraps) {
      s.life--;
      s.vy += 0.22;
      s.vx *= 0.96;
      s.vy *= 0.95;
      // Le papier plane plus qu'il ne tombe.
      s.x += s.vx + Math.sin(s.life * 0.13) * 0.9;
      s.y = Math.min(ARENA.ground + 6, s.y + s.vy);
      s.turn += s.y < ARENA.ground ? s.spin : 0;
    }
    this.scraps = this.scraps.filter((s) => s.life > 0);
    for (const s of this.shouts) s.age++;
    this.shouts = this.shouts.filter((s) => s.age < 48);
  }

  drawStains(c: CanvasRenderingContext2D) {
    c.drawImage(this.stains, 0, 0, ARENA.width, ARENA.height);
  }

  draw(c: CanvasRenderingContext2D) {
    for (const s of this.scraps) {
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.turn);
      c.scale(1, Math.cos(s.turn * 2) * 0.6 + 0.4);
      c.globalAlpha = Math.min(1, s.life / 25);
      c.fillStyle = s.color;
      c.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.8);
      c.restore();
    }
    for (const s of this.shouts) {
      const grow = Math.min(1, s.age / 5), fade = Math.min(1, (48 - s.age) / 12);
      c.save();
      c.globalAlpha = fade;
      c.translate(s.x, s.y - s.age * 0.5);
      c.rotate(s.tilt);
      c.scale(0.4 + grow * 0.6, 0.4 + grow * 0.6);
      lettering(c, s.text, 0, 0, s.size, s.color);
      c.restore();
    }
    c.globalAlpha = 1;
  }
}

/** Des lettres au feutre, cernées de papier. */
export function lettering(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = INK, align: CanvasTextAlign = 'center') {
  c.font = `${size}px "Caveat Brush"`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = CUT;
  c.lineWidth = size * 0.22;
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}

