import { drawInk } from '../render/pencil';
import { ruled } from '../render/page';
import { RULES } from '../rules';
import { ToolKind, verdict, weightOf } from '../fight/tools';
import type { Drawing } from './ink';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export type Tools = Record<ToolKind, Drawing>;

/** Quand on a déjà tout dessiné : reprendre son arme, ou son sort. */
export class Chooser {
  private queue: Promise<unknown> = Promise.resolve();
  private timer = 0;

  choose(title: string, tools: Tools): Promise<ToolKind> {
    const turn = this.queue.then(() => new Promise<ToolKind>((resolve) => {
      const buttons = [...$('chooser').querySelectorAll<HTMLElement>('[data-pick]')];
      const pick = (kind: ToolKind) => {
        this.close();
        resolve(kind);
      };
      for (const button of buttons) {
        const kind = button.dataset.pick as ToolKind, canvas = button.querySelector('canvas')!, c = canvas.getContext('2d')!;
        c.setTransform(0.5, 0, 0, 0.5, 0, 0);
        ruled(c, 600, 700, 60);
        drawInk(c, tools[kind]);
        button.querySelector('small')!.textContent = verdict(kind, weightOf(tools[kind])).replace(/^\S+ /, '');
        button.onclick = () => pick(kind);
      }
      $('chooser-title').textContent = title;
      $('chooser').hidden = false;
      let left: number = RULES.chooseSeconds;
      const tick = () => {
        $('chooser-time').textContent = String(left);
        // Trop tard : le hasard choisit.
        if (left-- <= 0) pick(Math.random() < 0.5 ? 'weapon' : 'spell');
      };
      this.timer = window.setInterval(tick, 1000);
      tick();
    }));
    this.queue = turn;
    return turn;
  }

  abandon() {
    this.close();
    this.queue = Promise.resolve();
  }

  private close() {
    clearInterval(this.timer);
    $('chooser').hidden = true;
  }
}
