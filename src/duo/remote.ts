import type { OnTrait } from '../drawing/desk';
import { Drawing, SheetKind, Stroke, readDrawing } from '../drawing/ink';
import type { FightEvent, World } from '../fight/world';
import type { Audience, Banner, Round } from '../match';
import type { Player } from '../players/player';
import type { Wire } from './link';
import { FromGuest, FromHost, readCount, readKeys, readStroke } from './messages';

/** Secondes laissées au dessin pour traverser le réseau après la fin du temps. */
const GRACE = 8;
/** Au-delà, les commandes en retard sont oubliées plutôt que rejouées trop tard. */
const MOST_WAITING = 5;

/** Chez l'hôte : l'ami, vu à la fois comme un joueur et comme un spectateur. */
export class Remote implements Player, Audience {
  private waiting: { seq: number; keys: number }[] = [];
  private last = { seq: 0, keys: 0 };
  private events: FightEvent[] = [];
  private onTrait: OnTrait = () => {};
  private onDrawing: (drawing: Drawing) => void = () => {};

  constructor(private wire: Wire) {}

  receive(message: FromGuest) {
    if (message.kind === 'touches') {
      this.waiting.push({ seq: Number(message.seq) || 0, keys: readKeys(message.keys) });
      if (this.waiting.length > MOST_WAITING) this.waiting.shift();
    } else if (message.kind === 'trait') this.onTrait(readCount(message.count), readStroke(message.stroke));
    else if (message.kind === 'dessin') this.onDrawing(readDrawing(message.drawing));
  }

  draw(sheet: SheetKind, seconds: number, onTrait: OnTrait) {
    this.send({ kind: 'dessine', sheet, seconds });
    this.onTrait = onTrait;
    return new Promise<Drawing>((resolve) => {
      const late = setTimeout(() => resolve([]), (seconds + GRACE) * 1000);
      this.onDrawing = (drawing) => {
        clearTimeout(late);
        this.onTrait = this.onDrawing = () => {};
        resolve(drawing);
      };
    });
  }

  keys() {
    this.last = this.waiting.shift() ?? this.last;
    return this.last.keys;
  }

  drawing(who: number, sheet: SheetKind, seconds: number) {
    if (who === 0) this.send({ kind: 'regarde', sheet, seconds });
  }
  trait(who: number, count: number, stroke: Stroke | null) {
    if (who === 0) this.send({ kind: 'trait', count, stroke });
  }
  round(round: Round) {
    this.waiting = [];
    this.events = [];
    this.send({ kind: 'manche', round });
  }
  state(world: World, events: FightEvent[], live: boolean) {
    this.events.push(...events);
    if (world.tick % 2) return;
    this.send({ kind: 'etat', world, events: this.events, ack: this.last.seq, live });
    this.events = [];
  }
  say(banner: Banner) {
    this.send({ kind: 'annonce', banner });
  }

  private send(message: FromHost) {
    this.wire.send(message);
  }
}
