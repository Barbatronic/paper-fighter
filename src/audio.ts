/** Tous les sons sont fabriqués ici : papier, crayon, et une boîte à musique un peu triste. */
let context: AudioContext | null = null, master: GainNode, hiss: AudioBuffer, muted = false;

function wake() {
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(context.destination);
    hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    music();
  }
  if (context.state === 'suspended') void context.resume();
}
/** Un navigateur ne laisse jouer du son qu'après un premier geste. */
export const listenForGesture = () => {
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
};
export function toggleSound() {
  muted = !muted;
  if (context) master.gain.value = muted ? 0 : 0.8;
  return !muted;
}

function rustle(volume: number, from: number, to: number, long: number, sharp = 1) {
  if (!context) return;
  const t = context.currentTime, source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  source.buffer = hiss;
  filter.type = 'bandpass';
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + long);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + long);
  source.connect(filter).connect(gain).connect(master);
  source.start(t, Math.random() * 0.5, long);
}
function note(frequency: number, volume: number, long: number, at = 0, type: OscillatorType = 'sine', slide = 1) {
  if (!context) return;
  const t = context.currentTime + at, tone = context.createOscillator(), gain = context.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(frequency, t);
  tone.frequency.exponentialRampToValueAtTime(frequency * slide, t + long);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
  tone.connect(gain).connect(master);
  tone.start(t);
  tone.stop(t + long);
}

export const sound = {
  scratch: () => rustle(0.05, 2600 + Math.random() * 1500, 2000, 0.07, 2),
  swing: (weight: number) => rustle(0.2, 1900 - weight * 1100, 380, 0.18 + weight * 0.12),
  hit: (damage: number) => {
    rustle(0.7, 2400, 260, 0.16 + damage * 0.008, 0.6);
    note(190 - damage * 4, 0.5, 0.18, 0, 'triangle', 0.4);
  },
  guard: () => rustle(0.35, 900, 700, 0.07, 3),
  jump: () => note(260, 0.09, 0.14, 0, 'triangle', 1.7),
  land: () => rustle(0.16, 420, 200, 0.09),
  cast: () => [660, 880, 1175].forEach((f, i) => note(f, 0.08, 0.35, i * 0.045, 'sine', 1.25)),
  return: () => [1175, 1568].forEach((f, i) => note(f, 0.12, 0.25, i * 0.05, 'triangle')),
  ready: () => {
    rustle(0.12, 2600, 3400, 0.1, 2);
    note(988, 0.06, 0.25);
  },
  ko: () => [440, 392, 330, 247].forEach((f, i) => note(f, 0.2, 0.7, i * 0.17, 'triangle', 0.98)),
  tick: () => note(1200, 0.06, 0.05),
  go: () => [523, 659, 784].forEach((f, i) => note(f, 0.13, 0.4, i * 0.07)),
};

/** Une ritournelle en la mineur, qui hésite et ne se répète jamais tout à fait. */
function music() {
  const chords = [[220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [196, 246.9, 293.7, 392], [164.8, 196, 246.9, 329.6]];
  let beat = 0;
  setInterval(() => {
    if (document.hidden) return;
    const chord = chords[Math.floor(beat / 6) % 4];
    if (beat % 6 === 0) note(chord[0] / 2, 0.06, 2.4);
    if (Math.random() < 0.72) {
      const f = chord[[0, 2, 3, 1, 3, 2][beat % 6]] * 2, late = Math.random() * 0.04;
      note(f, 0.045, 1.5, late);
      note(f * 3, 0.008, 0.4, late);
    }
    if (beat % 12 === 9 && Math.random() < 0.5) note(chord[1] * 4, 0.022, 1.8);
    beat++;
  }, 390);
}
