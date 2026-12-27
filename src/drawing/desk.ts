import { sound } from '../audio';
import { JOINTS } from '../fight/skeleton';
import { weightOf } from '../fight/figure';
import { boilFrame, drawInk, ring, sketchLine } from '../render/pencil';
import { ruled } from '../render/page';
import { RULES } from '../rules';
import { COLORS, Drawing, GRIP, SHEETS, SheetKind, Stroke, WIDTHS, inkOf } from './ink';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export interface Page { kind: SheetKind; title: string; seconds: number }
/** `count` : combien de traits restent sur la feuille ; `stroke` : le nouveau, s'il y en a un. */
export type OnTrait = (count: number, stroke: Stroke | null) => void;

/** La feuille où l'on dessine, avec sa trousse. Sert aussi à regarder l'autre dessiner. */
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
  private mine = false;
  private ends = 0;
  private finish: (() => void) | null = null;
  private onTrait: OnTrait = () => {};
  private lastTick = 0;
  /** La feuille de l'autre : on la regarde dès qu'on a rendu la sienne. */
  private other: { page: Page; strokes: Drawing; ends: number } | null = null;
  /** Deux joueurs sur le même clavier dessinent chacun leur tour. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    COLORS.forEach(([hex, name], i) => this.tool('colors', name, () => (this.color = i)).style.setProperty('--tint', hex));
    WIDTHS.forEach(([w, name]) => this.tool('widths', name, () => (this.width = w)).style.setProperty('--thick', `${4 + w * 0.6}px`));
    for (const id of ['colors', 'widths']) ($(id).firstElementChild as HTMLElement).click();
    $('undo').onclick = () => this.undo();
    $('wipe').onclick = () => {
      this.strokes = [];
      this.onTrait(0, null);
    };
    $('done').onclick = () => this.finish?.();
    addEventListener('keydown', (e) => {
      if (this.mine && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.undo();
      }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.mine || this.live || this.left <= 0) return;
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
          const keep = Math.max(0, 1 + this.left / (0.7 + this.live.width / 20) / long);
          points.splice(n - 2, 2, points[n - 4] + (x - points[n - 4]) * keep, points[n - 3] + (y - points[n - 3]) * keep);
          return this.lift();
        }
        if (points.length % 12 === 0) sound.scratch();
      }
    });
    for (const end of ['pointerup', 'pointercancel']) this.canvas.addEventListener(end, () => this.lift());
  }

  /** Donne la feuille au joueur. Se termine à « Fini ! » ou au bout du temps. */
  draw(page: Page, onTrait: OnTrait = () => {}): Promise<Drawing> {
    const turn = this.queue.then(() => new Promise<Drawing>((resolve) => {
      this.show(page, true);
      this.onTrait = onTrait;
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

  /** L'autre dessine : on regarde par-dessus son épaule. */
  watch(page: Page) {
    this.other = { page, strokes: [], ends: performance.now() + page.seconds * 1000 };
    if (!this.mine) this.peek();
  }

  trait(count: number, stroke: Stroke | null) {
    const strokes = this.other?.strokes;
    if (!strokes) return;
    strokes.length = Math.min(count, strokes.length);
    if (stroke) strokes.push(stroke);
    if (!this.mine) sound.scratch();
  }

  private peek() {
    if (!this.other) return;
    const { page, strokes, ends } = this.other;
    this.show(page, false);
    this.strokes = strokes;
    this.ends = ends;
  }

  private close() {
    this.root.hidden = true;
    this.page = this.finish = this.live = null;
    this.mine = false;
    this.onTrait = () => {};
    this.peek();
  }

  /** Range tout : les feuilles en cours sont jetées. */
  abandon() {
    this.other = null;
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
    $('weight').style.left = `${weightOf(all) * 100}%`;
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

  private show(page: Page, mine: boolean) {
    this.page = page;
    this.mine = mine;
    this.strokes = [];
    this.live = null;
    this.ends = performance.now() + page.seconds * 1000;
    this.root.hidden = false;
    this.root.classList.toggle('watching', !mine);
    this.root.dataset.kind = page.kind;
    $('desk-title').textContent = page.title;
    this.model(page.kind);
  }

  private lift() {
    if (!this.live) return;
    const stroke = { ...this.live, points: this.live.points.map(Math.round) };
    this.live = null;
    this.strokes.push(stroke);
    this.onTrait(this.strokes.length - 1, stroke);
  }

  private undo() {
    this.strokes.pop();
    this.onTrait(this.strokes.length, null);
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
    } else {
      sketchLine(c, [GRIP.x, GRIP.y - 40, GRIP.x, 60], soft);
      sketchLine(c, ring(GRIP.x, GRIP.y, 30), soft);
      c.fillText('la main tient ici', GRIP.x + 125, GRIP.y + 8);
      c.fillText('ça tape par là', GRIP.x + 100, 60);
    }
    c.setLineDash([]);
  }
}
