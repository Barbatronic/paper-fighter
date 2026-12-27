import type { Desk, OnTrait } from '../drawing/desk';
import type { SheetKind } from '../drawing/ink';
import { Scheme, read } from '../input';
import type { Player } from './player';

/** Un joueur devant cet écran. */
export class Human implements Player {
  constructor(private desk: Desk, private scheme: Scheme, private name = '') {}

  draw(kind: SheetKind, seconds: number, onTrait: OnTrait) {
    const who = this.name && `${this.name} : `;
    return this.desk.draw({ kind, seconds, title: who + (kind === 'fighter' ? 'dessine ton combattant' : 'dessine ta nouvelle arme') }, onTrait);
  }

  keys() {
    return read(this.scheme);
  }
}
