import '@fontsource/caveat-brush/400.css';
import '@fontsource/patrick-hand/400.css';
import './style.css';
import { listenForGesture, toggleSound } from './audio';
import { clock } from './clock';
import { anyFighter, anyWeapon } from './drawing/doodles';
import { Desk } from './drawing/desk';
import { Guest } from './duo/guest';
import type { Wire } from './duo/link';
import type { FromGuest, FromHost } from './duo/messages';
import { Remote } from './duo/remote';
import { bodyOf } from './fight/figure';
import { step } from './fight/world';
import { listen } from './input';
import { Match } from './match';
import { Menu } from './menu';
import { Bot } from './players/bot';
import { Human } from './players/human';
import { FightView } from './render/fight-view';
import { Theatre } from './theatre';

const $ = (id: string) => document.getElementById(id)!;

/** Assemble les pièces, et rien d'autre : qui joue contre qui. */
await Promise.all(['"Caveat Brush"', '"Patrick Hand"'].map((f) => document.fonts.load(`20px ${f}`)));
const desk = new Desk(), theatre = new Theatre(new FightView($('stage') as HTMLCanvasElement), desk);
/** Ce qu'il faut ranger en quittant la partie en cours. */
let leave = () => {};

const again = () => new Promise<boolean>((resolve) => {
  $('again').hidden = false;
  const choose = (keep: boolean) => () => {
    $('again').hidden = true;
    theatre.hush();
    resolve(keep);
  };
  $('rematch').onclick = choose(true);
  $('redraw').onclick = choose(false);
});

function start(stop: () => void, mine: number[], names: [string, string]) {
  backstage(false);
  theatre.mine = mine;
  theatre.names = names;
  $('quit').hidden = false;
  leave = stop;
}

function home(words = '') {
  leave();
  leave = () => {};
  menu.closeDoor();
  desk.abandon();
  $('quit').hidden = $('again').hidden = true;
  backstage(true);
  menu.open(words);
}

const menu = new Menu({
  alone() {
    const match = new Match([new Human(desk, 'alone'), new Bot()], [theatre], again);
    start(() => match.stop(), [0], ['Toi', 'Gribouille']);
    void match.run();
  },
  together() {
    const names: [string, string] = ['Joueur 1', 'Joueur 2'];
    const match = new Match([new Human(desk, 'first', names[0]), new Human(desk, 'second', names[1])], [theatre], again);
    start(() => match.stop(), [0, 1], names);
    void match.run();
  },
  host(wire: Wire) {
    const friend = new Remote(wire), me = new Human(desk, 'alone'), draw = me.draw.bind(me);
    // Fini avant l'ami ? On le dit.
    me.draw = async (kind, seconds, onTrait) => {
      const drawing = await draw(kind, seconds, onTrait);
      if (kind === 'fighter') theatre.shout('Chut…', 'Ton ami dessine encore.');
      return drawing;
    };
    const match = new Match([me, friend], [theatre, friend], again);
    wire.onMessage = (message) => friend.receive(message as FromGuest);
    wire.onClose = () => home('Ton ami est parti.');
    start(() => {
      match.stop();
      wire.onClose = () => {};
      wire.close();
    }, [0], ['Toi', 'Ton ami']);
    void match.run();
  },
  guest(wire: Wire) {
    start(() => {
      guest.stop();
      wire.onClose = () => {};
      wire.close();
    }, [1], ['Ton ami', 'Toi']);
    const guest = new Guest(wire, theatre, desk);
    wire.onMessage = (message) => guest.receive(message as FromHost);
    wire.onClose = () => home('Ton ami est parti.');
  },
});

/** Derrière le menu, deux dessins se chamaillent sans fin. */
const extras = [new Bot(0.3), new Bot(0.3)] as const;
const brawl = () => {
  const { world, bodies } = theatre;
  if (!world || !bodies) return;
  const events = step(world, [extras[0].keys(world, 0, bodies), extras[1].keys(world, 1, bodies)], bodies);
  for (const event of events) theatre.view.event(event, bodies);
  for (const f of world.f) if (!world.over) f.hp = Math.max(f.hp, 60);
};
function backstage(on: boolean) {
  clock.beats.delete(brawl);
  if (!on) return;
  const extra = () => bodyOf({ fighter: anyFighter(), weapons: [anyWeapon()] });
  theatre.backdrop([extra(), extra()]);
  clock.beats.add(brawl);
}

listen($('pad'));
listenForGesture();
$('quit').onclick = () => home();
// Espace fait sauter, pas rappuyer sur le dernier bouton cliqué.
document.addEventListener('click', (e) => (e.target as Element).closest<HTMLElement>('nav button')?.blur());
$('sound').onclick = () => ($('sound').textContent = toggleSound() ? 'Son : oui' : 'Son : non');
$('version').textContent = `proto ${__VERSION__}`;
backstage(true);
clock.start();
