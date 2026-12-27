import type { Tools } from '../drawing/chooser';
import { Drawing, SheetKind, readDrawing } from '../drawing/ink';
import type { ToolKind } from '../fight/tools';
import type { FightEvent, World } from '../fight/world';
import type { Audience, Banner, Round } from '../match';
import type { Player } from '../players/player';
import { RULES } from '../rules';
import type { Wire } from './link';
import { FromGuest, FromHost, readKeys, readKind } from './messages';

/** Secondes laissées au dessin pour traverser le réseau après la fin du temps. */
const GRACE = 8;
/** Au-delà, les commandes en retard sont oubliées plutôt que rejouées trop tard. */
const MOST_WAITING = 5;

/** Chez l'hôte : l'ami, vu à la fois comme un joueur et comme un spectateur. */
export class Remote implements Player, Audience {
  private waiting: { seq: number; keys: number }[] = [];
  private last = { seq: 0, keys: 0 };
  private events: FightEvent[] = [];
  private onDrawing: (drawing: Drawing) => void = () => {};
  private onChoice: (tool: ToolKind) => void = () => {};

  constructor(private wire: Wire) {}

  receive(message: FromGuest) {
    if (message.kind === 'touches') {
      this.waiting.push({ seq: Number(message.seq) || 0, keys: readKeys(message.keys) });
      if (this.waiting.length > MOST_WAITING) this.waiting.shift();
    } else if (message.kind === 'dessin') this.onDrawing(readDrawing(message.drawing));
    else if (message.kind === 'choix') this.onChoice(readKind(message.tool));
  }

  draw(sheet: SheetKind, seconds: number) {
    this.send({ kind: 'dessine', sheet, seconds });
    return this.answer<Drawing>(seconds, [], (listen) => (this.onDrawing = listen));
  }

  choose(tools: Tools) {
    this.send({ kind: 'choisis', tools });
    return this.answer<ToolKind>(RULES.chooseSeconds, 'weapon', (listen) => (this.onChoice = listen));
  }

  /** Attend la réponse de l'ami, mais pas éternellement. */
  private answer<T>(seconds: number, otherwise: T, hear: (listen: (value: T) => void) => void) {
    return new Promise<T>((resolve) => {
      const late = setTimeout(() => done(otherwise), (seconds + GRACE) * 1000);
      const done = (value: T) => {
        clearTimeout(late);
        hear(() => {});
        resolve(value);
      };
      hear(done);
    });
  }

  keys() {
    this.last = this.waiting.shift() ?? this.last;
    return this.last.keys;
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
