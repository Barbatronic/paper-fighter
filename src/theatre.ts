import { sound } from './audio';
import { clock } from './clock';
import type { Desk } from './drawing/desk';
import type { SheetKind, Stroke } from './drawing/ink';
import { Body, bodyOf } from './fight/figure';
import { FightEvent, World, newWorld } from './fight/world';
import { forget } from './input';
import type { Audience, Banner, Round } from './match';
import { FightView, Score } from './render/fight-view';

const $ = (id: string) => document.getElementById(id)!;

/** L'écran de ce navigateur : le combat, la feuille et les grandes annonces. */
export class Theatre implements Audience {
  /** Les joueurs assis devant cet écran. */
  mine: number[] = [0];
  names: [string, string] = ['Toi', 'Ton ami'];
  bodies: [Body, Body] | null = null;
  world: World | null = null;
  private score: Score | null = null;
  private fading = 0;

  constructor(readonly view: FightView, private desk: Desk) {
    clock.beats.add(() => view.effects.tick());
    clock.frames.add((seconds) => {
      if (this.world && this.bodies) view.draw(this.world, this.bodies, seconds, this.score);
      desk.paint(seconds);
    });
  }

  /** Un combat sans score, derrière le menu. */
  backdrop(bodies: [Body, Body]) {
    this.score = null;
    this.bodies = bodies;
    this.world = newWorld(bodies);
    this.view.reset(true);
    this.hush();
    document.body.classList.remove('fighting');
  }

  drawing(who: number, kind: SheetKind, seconds: number) {
    this.hush();
    if (!this.mine.includes(who)) this.desk.watch({ kind, seconds, title: `${this.names[who]} ${kind === 'weapon' ? 'dessine une arme' : 'bricole une petite arme'}…` });
  }

  trait(who: number, count: number, stroke: Stroke | null) {
    if (!this.mine.includes(who)) this.desk.trait(count, stroke);
  }

  round({ number, wins, kits }: Round) {
    this.desk.abandon();
    this.bodies = [bodyOf(kits[0]), bodyOf(kits[1])];
    this.world = newWorld(this.bodies, wins);
    this.score = { names: this.names, wins: [...wins] };
    this.view.reset(number === 1);
    document.body.classList.add('fighting');
  }

  state(world: World, events: FightEvent[]) {
    this.world = world;
    for (const event of events) {
      this.view.event(event, this.bodies!);
      if (event.kind === 'hit') sound.hit(event.damage);
      else if (event.kind === 'swing') sound.swing(event.weight);
      else sound[event.kind]();
    }
  }

  say(banner: Banner) {
    if (banner.kind === 'ready') return this.shout(`Manche ${banner.round}`, 'À vos crayons…');
    if (banner.kind === 'go') {
      forget();
      sound.go();
      return this.shout('Bagarre !', '', 0.9);
    }
    const won = this.mine.length === 1 ? banner.winner === this.mine[0] : null, name = this.names[banner.winner];
    if (banner.kind === 'end') {
      const head = banner.ko ? 'Tout chiffonné !' : 'Le crayon est usé !';
      return this.shout(head, won === null ? `${name} gagne la manche.` : won ? 'Manche gagnée.' : `${name} gagne la manche.`);
    }
    document.body.classList.remove('fighting');
    this.shout(won === null ? `${name} gagne !` : won ? 'Tu as gagné !' : 'Tu as perdu.', won === false ? 'Ton dessin finira quand même sur le frigo.' : 'Ce dessin mérite sa place sur le frigo.');
  }

  shout(head: string, more = '', seconds = 0) {
    clearTimeout(this.fading);
    const banner = $('banner');
    $('banner-head').textContent = head;
    $('banner-more').textContent = more;
    banner.hidden = false;
    // Relance l'animation d'entrée.
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';
    if (seconds) this.fading = window.setTimeout(() => this.hush(), seconds * 1000);
  }

  hush() {
    clearTimeout(this.fading);
    $('banner').hidden = true;
  }
}
