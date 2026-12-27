import { sound } from '../audio';
import { JOINTS } from '../fight/skeleton';
import { verdict, weightOf } from '../fight/tools';
import { boilFrame, drawInk, ring, sketchLine } from '../render/pencil';
import { ruled } from '../render/page';
import { RULES } from '../rules';
import { COLORS, Drawing, GRIP, SHEETS, SheetKind, Stroke, WIDTHS, inkOf, inkPerPixel } from './ink';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export interface Page { kind: SheetKind; title: string; seconds: number }

/** La feuille où l'on dessine, avec sa trousse. */
export class Desk {
  private root = $('desk');
  private canvas = $<HTMLCanvasElement>('sheet');
  private c = this.canvas.getContext('2d')!;
  private under = document.createElement('canvas');
  private strokes: Drawing = [];
  private live: Stroke | null = null;
  private color = 0;
  private width: number = WIDTHS[0][0];
  private page: Page | null = null;
  private ends = 0;
  private finish: (() => void) | null = null;
  private lastTick = 0;
  /** Deux joueurs sur le même clavier dessinent chacun leur tour. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    COLORS.forEach(([hex, name], i) => this.tool('colors', name, () => (this.color = i)).style.setProperty('--tint', hex));
    WIDTHS.forEach(([w, name]) => this.sample(this.tool('widths', name, () => (this.width = w)), w, name));
    for (const id of ['colors', 'widths']) ($(id).firstElementChild as HTMLElement).click();
    $('undo').onclick = () => this.strokes.pop();
    $('wipe').onclick = () => void (this.strokes = []);
    $('done').onclick = () => this.finish?.();
    addEventListener('keydown', (e) => {
      if (this.page && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.strokes.pop();
      }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.page || this.live || this.left <= 0) return;
      this.canvas.setPointerCapture(e.pointerId);
      this.live = { color: this.color, width: this.width, points: this.spot(e) };
      sound.scratch();
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.live || !this.canvas.hasPointerCapture(e.pointerId)) return;
      // Plus de crayon : le trait s'arrête là.
      if (this.left <= 0) return this.lift();
      const moves = e.getCoalescedEvents?.() ?? [];
      for (const move of moves.length ? moves : [e]) {
        const { points } = this.live, [x, y] = this.spot(move);
        if (Math.hypot(x - points[points.length - 2], y - points[points.length - 1]) < 5) continue;
        points.push(x, y);
        // Un geste très rapide ne donne pas plus de crayon : le bout qui dépasse est coupé.
        if (this.left < 0) {
          const n = points.length, long = Math.hypot(x - points[n - 4], y - points[n - 3]);
          const keep = Math.max(0, 1 + this.left / inkPerPixel(this.live.width) / long);
          points.splice(n - 2, 2, points[n - 4] + (x - points[n - 4]) * keep, points[n - 3] + (y - points[n - 3]) * keep);
          return this.lift();
        }
        if (points.length % 12 === 0) sound.scratch();
      }
    });
    for (const end of ['pointerup', 'pointercancel']) this.canvas.addEventListener(end, () => this.lift());
  }

  /** Donne la feuille au joueur. Se termine à « Fini ! » ou au bout du temps. */
  draw(page: Page): Promise<Drawing> {
    const turn = this.queue.then(() => new Promise<Drawing>((resolve) => {
      this.show(page);
      this.finish = () => {
        this.lift();
        const drawing = this.strokes;
        this.close();
        resolve(drawing);
      };
    }));
    this.queue = turn;
    return turn;
  }

  private close() {
    this.root.hidden = true;
    this.page = this.finish = this.live = null;
  }

  /** Range tout : les feuilles en cours sont jetées. */
  abandon() {
    this.close();
    this.queue = Promise.resolve();
  }

  /** À chaque image. */
  paint(seconds: number) {
    const { page, c, canvas } = this;
    if (!page) return;
    const now = performance.now(), left = Math.max(0, Math.ceil((this.ends - now) / 1000));
    $('desk-time').textContent = String(left);
    $('desk-time').classList.toggle('soon', left <= 10);
    if (left <= 10 && left !== this.lastTick) sound.tick();
    this.lastTick = left;
    const all = this.live ? [...this.strokes, this.live] : this.strokes, most = RULES.ink[page.kind];
    $('ink').style.width = `${100 * Math.max(0, 1 - inkOf(all) / most)}%`;
    if (page.kind !== 'fighter') {
      const weight = weightOf(all);
      $('weight').style.left = `${weight * 100}%`;
      $('verdict').textContent = all.length ? verdict(page.kind, weight) : 'Dessine, tu verras';
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.under, 0, 0);
    const k = canvas.width / SHEETS[page.kind].width;
    c.setTransform(k, 0, 0, k, 0, 0);
    drawInk(c, all, { frame: boilFrame(seconds), shake: 0.7 });
    if (left === 0) this.finish?.();
  }

  private get left() {
    return this.page ? RULES.ink[this.page.kind] - inkOf(this.live ? [...this.strokes, this.live] : this.strokes) : 0;
  }

  private show(page: Page) {
    this.page = page;
    this.strokes = [];
    this.live = null;
    this.ends = performance.now() + page.seconds * 1000;
    this.root.hidden = false;
    this.root.dataset.kind = page.kind;
    $('desk-title').textContent = page.title;
    $('strong').textContent = page.kind === 'weapon' ? 'Forte\nmais lente' : 'Fort\nmais lent';
    this.model(page.kind);
  }

  private lift() {
    if (!this.live) return;
    const stroke = { ...this.live, points: this.live.points.map(Math.round) };
    this.live = null;
    this.strokes.push(stroke);
  }

  private spot(e: PointerEvent): number[] {
    const box = this.canvas.getBoundingClientRect(), { width, height } = SHEETS[this.page!.kind];
    const at = (v: number, most: number) => Math.max(0, Math.min(most, v));
    return [at(((e.clientX - box.left) / box.width) * width, width), at(((e.clientY - box.top) / box.height) * height, height)];
  }

  private tool(group: string, name: string, choose: () => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = name;
    button.setAttribute('aria-label', name);
    button.onclick = () => {
      choose();
      for (const other of $(group).children) other.setAttribute('aria-pressed', String(other === button));
    };
    $(group).append(button);
    return button;
  }

  /** Chaque outil montre son propre trait. */
  private sample(button: HTMLElement, width: number, name: string) {
    const canvas = document.createElement('canvas'), label = document.createElement('span');
    canvas.width = 120;
    canvas.height = 76;
    drawInk(canvas.getContext('2d')!, [{ color: 0, width: width * 1.3, points: [26, 50, 44, 28, 62, 48, 80, 26, 96, 44] }]);
    label.textContent = name;
    button.append(canvas, label);
  }

  /** Le modèle en pointillé, à suivre ou pas. */
  private model(kind: SheetKind) {
    const { width, height } = SHEETS[kind], k = 2;
    for (const canvas of [this.canvas, this.under]) {
      canvas.width = width * k;
      canvas.height = height * k;
    }
    const c = this.under.getContext('2d')!;
    c.setTransform(k, 0, 0, k, 0, 0);
    ruled(c, width, height, 60);
    c.setLineDash([3, 11]);
    const soft = { color: '#4f7696', alpha: 0.75, width: 3, passes: 1, shake: 1 }, J = JOINTS;
    c.fillStyle = 'rgba(79,118,150,.8)';
    c.font = '24px "Patrick Hand"';
    c.textAlign = 'center';
    if (kind === 'fighter') {
      sketchLine(c, ring(300, 155, 78), soft);
      sketchLine(c, ring(300, 335, 55, 98), soft);
      for (const s of ['B', 'F'] as const) {
        sketchLine(c, [...J[`shoulder${s}`], ...J[`elbow${s}`], ...J[`hand${s}`]], soft);
        sketchLine(c, [...J[`hip${s}`], ...J[`knee${s}`], ...J[`foot${s}`]], soft);
        sketchLine(c, ring(J[`hand${s}`][0], J[`hand${s}`][1], 17), soft);
      }
      c.fillText('il regarde par là', 490, 60);
      c.setLineDash([]);
      sketchLine(c, [440, 80, 540, 80, 524, 70, 540, 80, 524, 91], { ...soft, passes: 2 });
      c.fillText('l’arme ira ici', 500, 470);
    } else if (kind === 'weapon') {
      sketchLine(c, [GRIP.x, GRIP.y - 40, GRIP.x, 60], soft);
      sketchLine(c, ring(GRIP.x, GRIP.y, 30), soft);
      c.fillText('la main tient ici', GRIP.x + 125, GRIP.y + 8);
      c.fillText('ça tape par là', GRIP.x + 100, 60);
    } else {
      sketchLine(c, ring(300, 350, 170), soft);
      c.fillText('ça s’envole par là', 490, 90);
      c.setLineDash([]);
      sketchLine(c, [440, 110, 540, 110, 524, 100, 540, 110, 524, 121], { ...soft, passes: 2 });
      c.fillText('étoile, abeille, tartine… tout peut être un sort', 300, 640);
    }
    c.setLineDash([]);
  }
}
