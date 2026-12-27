import { KEY } from './fight/world';

/** Les touches sont repérées par leur place : ZQSD sur un clavier français, WASD ailleurs. */
const MOUSE = { KeyA: KEY.left, KeyD: KEY.right, KeyW: KEY.jump, Space: KEY.jump, KeyS: KEY.guard, Mouse0: KEY.quick, Mouse2: KEY.guard, KeyE: KEY.heavy, Mouse1: KEY.heavy, KeyQ: KEY.swap, Wheel: KEY.swap };
/** À deux sur un clavier, la souris reste de côté. */
const LEFT_HAND = { Space: KEY.jump,  KeyA: KEY.left, KeyD: KEY.right, KeyW: KEY.jump, KeyS: KEY.guard, KeyF: KEY.quick, KeyG: KEY.heavy, KeyH: KEY.swap };
const RIGHT_HAND = { ArrowLeft: KEY.left, ArrowRight: KEY.right, ArrowUp: KEY.jump, ArrowDown: KEY.guard, KeyK: KEY.quick, KeyL: KEY.heavy, Semicolon: KEY.swap };
const SCHEMES: Record<'alone' | 'first' | 'second', Record<string, number>> = {
  first: LEFT_HAND,
  second: RIGHT_HAND,
  alone: MOUSE,
};
export type Scheme = keyof typeof SCHEMES;
const USED = new Set(Object.values(SCHEMES).flatMap(Object.keys));
const PAD: Record<number, number> = { 0: KEY.jump, 2: KEY.quick, 3: KEY.heavy, 1: KEY.heavy, 4: KEY.swap, 5: KEY.guard, 7: KEY.guard, 12: KEY.jump, 13: KEY.guard, 14: KEY.left, 15: KEY.right };

const down = new Set<string>(), tapped = new Set<string>();
let touch = 0, touchTapped = 0;

export function listen(buttons: HTMLElement) {
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || !USED.has(e.code) || e.ctrlKey || e.metaKey) return;
    if (!(e.target instanceof HTMLButtonElement)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    tapped.add(e.code);
  });
  // La souris ne tape que pendant un combat, et jamais à travers un bouton.
  const fighting = (e: Event) => document.body.classList.contains('fighting') && !(e.target as Element).closest?.('button');
  addEventListener('mousedown', (e) => {
    if (!fighting(e)) return;
    e.preventDefault();
    down.add(`Mouse${e.button}`);
    tapped.add(`Mouse${e.button}`);
  });
  addEventListener('mouseup', (e) => down.delete(`Mouse${e.button}`));
  addEventListener('contextmenu', (e) => fighting(e) && e.preventDefault());
  let turned = 0;
  addEventListener('wheel', (e) => {
    // Un cran de molette ou un glissement de pavé tactile : une seule arme à la fois.
    if (fighting(e) && e.timeStamp - turned > 250) tapped.add('Wheel');
    turned = e.timeStamp;
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => {
    down.clear();
    touch = 0;
  });
  for (const button of buttons.querySelectorAll<HTMLElement>('[data-key]')) {
    const bit = KEY[button.dataset.key as keyof typeof KEY];
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      touch |= bit;
      touchTapped |= bit;
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(end, () => (touch &= ~bit));
  }
}

function pad(index: number) {
  const p = navigator.getGamepads?.()[index];
  if (!p) return 0;
  let keys = (p.axes[0] < -0.4 ? KEY.left : 0) | (p.axes[0] > 0.4 ? KEY.right : 0);
  for (const [i, bit] of Object.entries(PAD)) if (p.buttons[Number(i)]?.pressed) keys |= bit;
  return keys;
}

/** Les commandes à cet instant. Un appui très bref compte quand même. */
export function read(scheme: Scheme): number {
  let keys = scheme === 'second' ? pad(1) : pad(0);
  for (const [code, bit] of Object.entries(SCHEMES[scheme])) if (tapped.delete(code) || down.has(code)) keys |= bit;
  if (scheme === 'alone') {
    keys |= touch | touchTapped;
    touchTapped = 0;
  }
  return keys;
}
/** Oublie ce qui a été pressé hors du combat. */
export const forget = () => {
  tapped.clear();
  touchTapped = 0;
};
