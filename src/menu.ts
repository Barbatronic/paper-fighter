import { Door, Wire, friendUrl, isCode, knock, newCode, openDoor, readCode, spell } from './duo/link';
import { FromGuest, FromHost, PROTOCOL } from './duo/messages';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const OLD = "Vos deux jeux n'ont pas la même version : rechargez la page chacun de votre côté.";

export interface Choices {
  alone(): void;
  together(): void;
  host(wire: Wire): void;
  guest(wire: Wire): void;
}

/** La couverture du cahier : choisir comment jouer, donner son code ou entrer celui d'un ami. */
export class Menu {
  private door: Door | null = null;
  private code = '';
  private busy = false;

  constructor(private choices: Choices) {
    $('play-alone').onclick = () => this.leave(() => choices.alone());
    $('play-together').onclick = () => this.leave(() => choices.together());
    $('invite').onclick = () => void this.invite();
    $('copy').onclick = () => void this.copy();
    $<HTMLFormElement>('join').onsubmit = (e) => {
      e.preventDefault();
      void this.join($<HTMLInputElement>('code').value);
    };
    const invited = new URLSearchParams(location.search).get('ami');
    if (isCode(invited)) {
      $<HTMLInputElement>('code').value = spell(invited);
      this.say('Un ami t’attend : appuie sur « Rejoindre ».');
    }
  }

  open(words = '') {
    $('menu').hidden = false;
    $('mine').hidden = true;
    $('invite').hidden = false;
    this.say(words);
  }

  private say(words: string) {
    $('menu-text').textContent = words;
  }

  private leave(then: () => void) {
    $('menu').hidden = true;
    this.door?.close();
    this.door = null;
    then();
  }

  private async invite() {
    if (this.busy) return;
    this.busy = true;
    $('invite').hidden = true;
    this.say('Un instant…');
    this.code = newCode();
    let taken = false;
    try {
      this.door = await openDoor(this.code, (wire) => {
        const send = (message: FromHost) => wire.send(message);
        if (taken) return send({ kind: 'complet' });
        wire.onMessage = (raw) => {
          const message = raw as FromGuest;
          if (message?.kind !== 'bonjour' || taken) return;
          send({ kind: 'accueil', protocol: PROTOCOL });
          if (message.protocol !== PROTOCOL) return this.say(OLD);
          taken = true;
          $('menu').hidden = true;
          this.choices.host(wire);
        };
      });
      $('my-code').textContent = spell(this.code);
      $('mine').hidden = false;
      this.say('Donne ce code à ton ami, et garde cette page ouverte.');
    } catch {
      $('invite').hidden = false;
      this.say("Impossible d'avoir un code pour l'instant. Vérifie ta connexion et réessaie.");
    }
    this.busy = false;
  }

  /** Ferme la porte quand la partie avec l'ami est finie. */
  closeDoor() {
    this.door?.close();
    this.door = null;
  }

  private async copy() {
    try {
      await navigator.clipboard.writeText(friendUrl(this.code));
      $('copy').textContent = 'Lien copié';
      setTimeout(() => ($('copy').textContent = 'Copier le lien'), 2000);
    } catch {
      this.say('Copie refusée par le navigateur : dicte le code.');
    }
  }

  private async join(typed: string) {
    const code = readCode(typed);
    if (!isCode(code)) return this.say('Un code a six lettres ou chiffres, comme K7M 2QX.');
    if (this.door && code === this.code) return this.say("C'est ton propre code : donne-le à ton ami.");
    if (this.busy) return;
    this.busy = true;
    this.say('On cherche ton ami…');
    try {
      const wire = await knock(code);
      wire.onClose = () => this.say('Ton ami a raccroché. Réessaie.');
      wire.onMessage = (raw) => {
        const message = raw as FromHost;
        if (message?.kind === 'complet') this.say('Ton ami joue déjà avec quelqu’un.');
        else if (message?.kind === 'accueil') {
          if (message.protocol === PROTOCOL) return this.leave(() => this.choices.guest(wire));
          this.say(OLD);
        } else return;
        wire.onClose = () => {};
        wire.close();
      };
      wire.send({ kind: 'bonjour', protocol: PROTOCOL } satisfies FromGuest);
    } catch {
      this.say('Personne à ce code. Vérifie-le, et que la page de ton ami est bien ouverte.');
    }
    this.busy = false;
  }
}
