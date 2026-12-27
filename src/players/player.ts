import type { Tools } from '../drawing/chooser';
import type { Drawing, SheetKind } from '../drawing/ink';
import type { Body, ToolKind } from '../fight/tools';
import type { World } from '../fight/world';

/** Quelqu'un qui dessine et qui se bat : au clavier, à distance, ou un robot. Pour en ajouter un, il suffit de ces trois gestes. */
export interface Player {
  draw(kind: SheetKind, seconds: number): Promise<Drawing>;
  /** Reprendre son arme ou son sort, quand les deux sont dessinés. */
  choose(tools: Tools): Promise<ToolKind>;
  /** Ses commandes pour ce battement. */
  keys(world: World, me: number, bodies: [Body, Body]): number;
}
