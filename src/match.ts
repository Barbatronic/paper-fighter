import { clock, wait } from './clock';
import { anyStub, anyWeapon } from './drawing/doodles';
import { Drawing, SheetKind, Stroke, inkOf } from './drawing/ink';
import { Body, Kit, bodyOf, fitFighter } from './fight/figure';
import { FightEvent, World, newWorld, step, winnerOf } from './fight/world';
import type { Player } from './players/player';
import { RULES } from './rules';

export type Banner =
  | { kind: 'ready'; round: number }
  | { kind: 'go' }
  | { kind: 'end'; winner: number; ko: boolean }
  | { kind: 'final'; winner: number };
export interface Round { number: number; wins: [number, number]; kits: [Kit, Kit] }

/** Quelqu'un qui regarde la partie : l'écran d'ici, ou celui de l'ami. */
export interface Audience {
  /** `who` commence à dessiner une arme. */
  drawing(who: number, kind: SheetKind, seconds: number): void;
  /** Un trait de `who` : combien restent sur sa feuille, et le nouveau s'il y en a un. */
  trait(who: number, count: number, stroke: Stroke | null): void;
  round(round: Round): void;
  state(world: World, events: FightEvent[], live: boolean): void;
  say(banner: Banner): void;
}

/** L'arbitre : il enchaîne dessins, manches et victoires. Il tourne chez celui qui invite. */
export class Match {
  private kits!: [Kit, Kit];
  private bodies!: [Body, Body];
  private world!: World;
  private live = false;
  private over: (() => void) | null = null;
  private after = 0;
  private stubs = [0, 0];
  private stopped = false;

  /** `again` : à la fin, garder les combattants (`true`) ou en dessiner d'autres. */
  constructor(private players: [Player, Player], private audiences: Audience[], private again: () => Promise<boolean>) {}

  async run() {
    for (let keep = false; !this.stopped; keep = await this.again()) {
      this.kits = keep ? [{ ...this.kits[0], weapons: [] }, { ...this.kits[1], weapons: [] }] : await this.fighters();
      const wins: [number, number] = [0, 0];
      this.stubs = [0, 0];
      for (let number = 1; !this.stopped; number++) {
        const winner: 0 | 1 = await this.round(number, wins);
        if (this.stopped) return;
        wins[winner]++;
        this.tell((a) => a.say({ kind: 'end', winner, ko: this.world.f[winner ? 0 : 1].hp === 0 }));
        await wait(2.6);
        clock.beats.delete(this.beat);
        if (this.stopped) return;
        if (wins[winner] >= RULES.winsNeeded) {
          this.tell((a) => a.round({ number, wins, kits: this.kits }));
          this.tell((a) => a.say({ kind: 'final', winner }));
          break;
        }
        await this.arm(winner);
      }
    }
  }

  stop() {
    this.stopped = true;
    clock.beats.delete(this.beat);
  }

  private tell(what: (a: Audience) => void) {
    if (!this.stopped) this.audiences.forEach(what);
  }

  private async fighters(): Promise<[Kit, Kit]> {
    // Chacun dessine en secret : la surprise est pour le début du combat.
    const drawings = await Promise.all(this.players.map((p) => p.draw('fighter', RULES.fighterSeconds, () => {})));
    const kit = (d: Drawing): Kit => ({ fighter: fitFighter(d), weapons: [] });
    return [kit(drawings[0]), kit(drawings[1])];
  }

  /** Le gagnant dessine une vraie arme. Pendant ce temps, le perdant s'en bricole une petite. */
  private async arm(winner: 0 | 1) {
    const sheets = [winner, winner ? 0 : 1].map((who) => ({ who, kind: (who === winner ? 'weapon' : 'stub') as SheetKind }));
    for (const { who, kind } of sheets) this.tell((a) => a.drawing(who, kind, RULES.weaponSeconds));
    await Promise.all(sheets.map(async ({ who, kind }) => {
      const drawing = await this.players[who].draw(kind, RULES.weaponSeconds, (count, stroke) => this.tell((a) => a.trait(who, count, stroke)));
      // Une feuille blanche ? On lui prête quelque chose.
      const own = inkOf(drawing) > 60, { weapons } = this.kits[who];
      if (kind === 'weapon') weapons.push(own ? drawing : anyWeapon());
      // On commence la manche avec la dernière arme de la liste : les petites restent derrière les vraies.
      else weapons.splice(this.stubs[who]++, 0, own ? drawing : anyStub());
    }));
  }

  private async round(number: number, wins: [number, number]): Promise<0 | 1> {
    if (this.stopped) return 0;
    this.bodies = [bodyOf(this.kits[0]), bodyOf(this.kits[1])];
    this.world = newWorld(this.bodies, wins);
    this.live = false;
    this.tell((a) => a.round({ number, wins, kits: this.kits }));
    clock.beats.add(this.beat);
    this.tell((a) => a.say({ kind: 'ready', round: number }));
    await wait(1.9);
    this.tell((a) => a.say({ kind: 'go' }));
    this.live = true;
    this.after = 0;
    await new Promise<void>((resolve) => (this.over = resolve));
    return winnerOf(this.world) === 1 ? 1 : 0;
  }

  private beat = () => {
    const { world, bodies, players } = this;
    // Les commandes sont lues même avant « Bagarre ! », pour ne pas s'accumuler.
    const keys = players.map((p, i) => p.keys(world, i, bodies)) as [number, number];
    let events: FightEvent[] = [];
    if (this.live) events = step(world, keys, bodies);
    else world.tick++;
    this.tell((a) => a.state(world, events, this.live && !world.over));
    if (world.over && this.after++ === 45) this.over?.();
  };
}
