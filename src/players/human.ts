import type { Desk, OnTrait } from '../drawing/desk';
import type { SheetKind } from '../drawing/ink';
import { Scheme, read } from '../input';
import type { Player } from './player';

const TITLES: Record<SheetKind, string> = { fighter: 'dessine ton combattant', weapon: 'dessine ta nouvelle arme', stub: 'vite, une petite arme avec ce bout de crayon' };

/** Un joueur devant cet écran. */
export class Human implements Player {
  constructor(private desk: Desk, private scheme: Scheme, private name = '') {}

  draw(kind: SheetKind, seconds: number, onTrait: OnTrait) {
    const who = this.name && `${this.name} : `;
    return this.desk.draw({ kind, seconds, title: who + TITLES[kind] }, onTrait);
  }

  keys() {
    return read(this.scheme);
  }
}
