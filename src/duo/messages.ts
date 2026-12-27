import type { Tools } from '../drawing/chooser';
import { Drawing, SheetKind, readDrawing } from '../drawing/ink';
import type { Kit, ToolKind } from '../fight/tools';
import type { FightEvent, World } from '../fight/world';
import type { Banner, Round } from '../match';

/** À augmenter dès qu'un message change de forme : deux versions différentes ne se comprennent pas. */
export const PROTOCOL = 3;

export type FromHost =
  | { kind: 'accueil'; protocol: number }
  | { kind: 'complet' }
  /** À toi de dessiner. */
  | { kind: 'dessine'; sheet: SheetKind; seconds: number }
  /** À toi de reprendre l'un de tes dessins. */
  | { kind: 'choisis'; tools: Tools }
  | { kind: 'manche'; round: Round }
  /** `ack` : le dernier battement de tes commandes déjà joué. */
  | { kind: 'etat'; world: World; events: FightEvent[]; ack: number; live: boolean }
  | { kind: 'annonce'; banner: Banner };

export type FromGuest =
  | { kind: 'bonjour'; protocol: number }
  | { kind: 'touches'; seq: number; keys: number }
  | { kind: 'dessin'; drawing: Drawing }
  | { kind: 'choix'; tool: ToolKind };

/** Un message vient d'un autre ordinateur : on n'y prend que ce qu'on attend. */
export const readKeys = (raw: unknown) => (typeof raw === 'number' ? raw & 127 : 0);
export const readKind = (raw: unknown): ToolKind => (raw === 'spell' ? 'spell' : 'weapon');
export const readTools = (raw: Tools): Tools => ({ weapon: readDrawing(raw.weapon), spell: readDrawing(raw.spell) });
export function readRound(raw: Round): Round {
  const kit = (k: Kit): Kit => ({ fighter: readDrawing(k.fighter), tool: k.tool && { kind: readKind(k.tool.kind), drawing: readDrawing(k.tool.drawing) } });
  return { number: Number(raw.number), wins: [Number(raw.wins[0]), Number(raw.wins[1])], kits: [kit(raw.kits[0]), kit(raw.kits[1])] };
}
