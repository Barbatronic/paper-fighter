/** Le métronome : 60 battements par seconde quel que soit l'écran, et une image à chaque rafraîchissement. */
const BEAT = 1000 / 60;
export const clock = {
  beats: new Set<() => void>(),
  frames: new Set<(seconds: number) => void>(),
  start() {
    let last = performance.now(), owed = 0;
    const turn = (now: number) => {
      requestAnimationFrame(turn);
      owed = Math.min(owed + now - last, BEAT * 8);
      last = now;
      for (; owed >= BEAT; owed -= BEAT) for (const beat of [...this.beats]) beat();
      for (const frame of [...this.frames]) frame(now / 1000);
    };
    requestAnimationFrame(turn);
  },
};
export const wait = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));
