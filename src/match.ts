import { clock, wait } from './clock';
import { anySpell, anyWeapon } from './drawing/doodles';
import { Drawing, inkOf } from './drawing/ink';
import { fitFighter } from './fight/figure';
import { Body, Kit, ToolKind, bodyOf } from './fight/tools';
import { FightEvent, World, newWorld, step, winnerOf } from './fight/world';
import type { Tools } from './drawing/chooser';
import type { Player } from './players/player';
import { RULES } from './rules';

/** Ce qu'on a en main pendant une manche. */
export type Theme = 'bare' | ToolKind | 'choice';
export type Banner =
  | { kind: 'ready'; round: number; theme: Theme }
  | { kind: 'go' }
  | { kind: 'end'; winner: number; ko: boolean }
  | { kind: 'final'; winner: number };
export interface Round { number: number; wins: [number, number]; kits: [Kit, Kit] }

/** Quelqu'un qui regarde la partie : l'écran d'ici, ou celui de l'ami. */
export interface Audience {
  round(round: Round): void;
  state(world: World, events: FightEvent[], live: boolean): void;
  say(banner: Banner): void;
}

/** L'arbitre : il enchaîne dessins, manches et victoires. Il tourne chez celui qui invite. */
export class Match {
  private fighters!: [Drawing, Drawing];
  /** Les armes et les sorts dessinés pendant cette partie. */
  private drawn: [Partial<Tools>, Partial<Tools>] = [{}, {}];
  private kits!: [Kit, Kit];
  private bodies!: [Body, Body];
  private world!: World;
  private live = false;
  private over: (() => void) | null = null;
  private after = 0;
  private stopped = false;

  /** `again` : à la fin, garder les combattants (`true`) ou en dessiner d'autres. */
  constructor(private players: [Player, Player], private audiences: Audience[], private again: () => Promise<boolean>) {}

  async run() {
    for (let keep = false; !this.stopped; keep = await this.again()) {
      if (!keep) this.fighters = await this.portraits();
      this.drawn = [{}, {}];
      const wins: [number, number] = [0, 0];
      for (let number = 1; !this.stopped; number++) {
        const theme: Theme = RULES.program[number - 1] ?? 'choice';
        await this.equip(theme);
        const winner: 0 | 1 = await this.round(number, theme, wins);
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

  /** Chacun dessine en secret : la surprise est pour le début du combat. */
  private async portraits(): Promise<[Drawing, Drawing]> {
    const [a, b] = await Promise.all(this.players.map((p) => p.draw('fighter', RULES.fighterSeconds)));
    return [fitFighter(a), fitFighter(b)];
  }

  /** Les deux joueurs reçoivent toujours la même chose, qu'ils aient gagné ou perdu. */
  private async equip(theme: Theme) {
    const tools = await Promise.all(this.players.map(async (player, i): Promise<Kit['tool']> => {
      const drawn = this.drawn[i];
      if (theme === 'bare') return null;
      if (theme === 'choice') {
        const kind = await player.choose(drawn as Tools);
        return { kind, drawing: drawn[kind]! };
      }
      const drawing = await player.draw(theme, RULES.weaponSeconds);
      // Une feuille blanche ? On lui prête quelque chose.
      drawn[theme] = inkOf(drawing) > 60 ? drawing : theme === 'weapon' ? anyWeapon() : anySpell();
      return { kind: theme, drawing: drawn[theme] };
    }));
    this.kits = [{ fighter: this.fighters[0], tool: tools[0] }, { fighter: this.fighters[1], tool: tools[1] }];
  }

  private async round(number: number, theme: Theme, wins: [number, number]): Promise<0 | 1> {
    if (this.stopped) return 0;
    this.bodies = [bodyOf(this.kits[0]), bodyOf(this.kits[1])];
    this.world = newWorld();
    this.live = false;
    this.tell((a) => a.round({ number, wins, kits: this.kits }));
    clock.beats.add(this.beat);
    this.tell((a) => a.say({ kind: 'ready', round: number, theme }));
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
