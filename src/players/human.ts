import type { Chooser, Tools } from '../drawing/chooser';
import type { Desk } from '../drawing/desk';
import type { SheetKind } from '../drawing/ink';
import { Scheme, read } from '../input';
import type { Player } from './player';

const TITLES: Record<SheetKind, string> = { fighter: 'dessine ton combattant', weapon: 'dessine ton arme', spell: 'dessine ton sort' };

/** Un joueur devant cet écran. */
export class Human implements Player {
  constructor(private desk: Desk, private chooser: Chooser, private scheme: Scheme, private name = '') {}

  draw(kind: SheetKind, seconds: number) {
    const who = this.name && `${this.name} : `;
    return this.desk.draw({ kind, seconds, title: who + TITLES[kind] });
  }

  choose(tools: Tools) {
    return this.chooser.choose(`${this.name && `${this.name} : `}ton arme ou ton sort ?`, tools);
  }

  keys() {
    return read(this.scheme);
  }
}
