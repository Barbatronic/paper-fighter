import type { OnTrait } from '../drawing/desk';
import type { Drawing, SheetKind } from '../drawing/ink';
import type { Body } from '../fight/figure';
import type { World } from '../fight/world';

/** Quelqu'un qui dessine et qui se bat : au clavier, à distance, ou un robot. Pour en ajouter un, il suffit de ces deux gestes. */
export interface Player {
  draw(kind: SheetKind, seconds: number, onTrait: OnTrait): Promise<Drawing>;
  /** Ses commandes pour ce battement. */
  keys(world: World, me: number, bodies: [Body, Body]): number;
}
