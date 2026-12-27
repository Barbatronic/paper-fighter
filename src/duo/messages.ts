import { Drawing, SheetKind, Stroke, readDrawing } from '../drawing/ink';
import type { FightEvent, World } from '../fight/world';
import type { Banner, Round } from '../match';

/** À augmenter dès qu'un message change de forme : deux versions différentes ne se comprennent pas. */
export const PROTOCOL = 2;

export type FromHost =
  | { kind: 'accueil'; protocol: number }
  | { kind: 'complet' }
  /** À toi de dessiner. */
  | { kind: 'dessine'; sheet: SheetKind; seconds: number }
  /** L'hôte dessine, tu regardes. */
  | { kind: 'regarde'; sheet: SheetKind; seconds: number }
  | { kind: 'trait'; count: number; stroke: Stroke | null }
  | { kind: 'manche'; round: Round }
  /** `ack` : le dernier battement de tes commandes déjà joué. */
  | { kind: 'etat'; world: World; events: FightEvent[]; ack: number; live: boolean }
  | { kind: 'annonce'; banner: Banner };

export type FromGuest =
  | { kind: 'bonjour'; protocol: number }
  | { kind: 'touches'; seq: number; keys: number }
  | { kind: 'trait'; count: number; stroke: Stroke | null }
  | { kind: 'dessin'; drawing: Drawing };

/** Un message vient d'un autre ordinateur : on n'y prend que ce qu'on attend. */
export const readKeys = (raw: unknown) => (typeof raw === 'number' ? raw & 127 : 0);
export const readStroke = (raw: unknown): Stroke | null => readDrawing([raw])[0] ?? null;
export const readCount = (raw: unknown) => (typeof raw === 'number' ? Math.max(0, Math.min(5000, Math.floor(raw))) : 0);
export function readRound(raw: Round): Round {
  const kit = (k: Round['kits'][0]) => ({ fighter: readDrawing(k.fighter), weapons: k.weapons.slice(0, 20).map(readDrawing) });
  return { number: Number(raw.number), wins: [Number(raw.wins[0]), Number(raw.wins[1])], kits: [kit(raw.kits[0]), kit(raw.kits[1])] };
}
