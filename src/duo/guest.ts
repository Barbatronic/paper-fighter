import { clock } from '../clock';
import type { Desk } from '../drawing/desk';
import { World, step } from '../fight/world';
import { Human } from '../players/human';
import type { Theatre } from '../theatre';
import type { Wire } from './link';
import { FromGuest, FromHost, readCount, readRound, readStroke } from './messages';

/**
 * Chez l'invité. L'hôte arbitre ; ici, on joue tout de suite ses propres commandes sans attendre
 * sa réponse, puis on recale le combat à chaque état reçu.
 */
export class Guest {
  private me: Human;
  private seq = 0;
  /** Commandes envoyées, pas encore jouées par l'hôte. */
  private pending: { seq: number; keys: number }[] = [];
  private live = false;

  constructor(private wire: Wire, private theatre: Theatre, private desk: Desk) {
    this.me = new Human(desk, 'alone');
    clock.beats.add(this.beat);
  }

  stop() {
    clock.beats.delete(this.beat);
  }

  receive(message: FromHost) {
    const { theatre, desk } = this;
    if (message.kind === 'dessine') {
      theatre.hush();
      void this.me.draw(message.sheet, message.seconds, (count, stroke) => this.send({ kind: 'trait', count, stroke })).then((drawing) => {
        this.send({ kind: 'dessin', drawing });
        if (message.sheet === 'fighter') theatre.shout('Chut…', 'Ton ami dessine encore.');
      });
    } else if (message.kind === 'regarde') theatre.drawing(0, message.sheet, message.seconds);
    else if (message.kind === 'trait') desk.trait(readCount(message.count), readStroke(message.stroke));
    else if (message.kind === 'manche') {
      this.live = false;
      this.pending = [];
      // Le temps est écoulé et l'hôte n'attend plus : la feuille en retard est retirée.
      desk.abandon();
      theatre.round(readRound(message.round));
    } else if (message.kind === 'annonce') theatre.say(message.banner);
    else if (message.kind === 'etat' && theatre.bodies) {
      this.live = message.live;
      this.pending = this.pending.filter((p) => p.seq > message.ack);
      const world: World = message.world;
      theatre.state(world, message.events);
      if (this.live) for (const { keys } of this.pending) step(world, [world.f[0].keys, keys], theatre.bodies);
    }
  }

  private beat = () => {
    const { world, bodies } = this.theatre, keys = this.me.keys();
    if (!world || !bodies) return;
    if (!this.live) return void world.tick++;
    this.seq++;
    this.send({ kind: 'touches', seq: this.seq, keys });
    this.pending.push({ seq: this.seq, keys });
    if (this.pending.length > 40) this.pending.shift();
    // Les coups portés ici ne sont que supposés : seuls ceux de l'hôte font du bruit.
    step(world, [world.f[0].keys, keys], bodies);
  };

  private send(message: FromGuest) {
    this.wire.send(message);
  }
}
