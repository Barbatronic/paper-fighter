import type { Drawing, Stroke } from './ink';

/** Petits dessins tout faits : pour le robot, et pour qui rend une feuille blanche. */
const [GREY, RED, OCHRE, GREEN, BLUE, VIOLET, PINK] = [0, 1, 2, 3, 4, 5, 6];
const wob = (n: number) => n + (Math.random() - 0.5) * 6;
const line = (color: number, width: number, ...points: number[]): Stroke => ({ color, width, points: points.map(wob) });
const oval = (color: number, width: number, x: number, y: number, rx: number, ry = rx): Stroke => {
  const points: number[] = [];
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI * 2 - 1.2;
    points.push(wob(x + Math.cos(a) * rx), wob(y + Math.sin(a) * ry));
  }
  return { color, width, points };
};
const dot = (x: number, y: number, width = 14): Stroke => ({ color: GREY, width, points: [x, y, x + 2, y + 3] });
const scribble = (color: number, x: number, y: number, w: number, h: number): Stroke => {
  const points: number[] = [], n = Math.ceil(h / 13);
  for (let i = 0; i <= n; i++) points.push(wob(i % 2 ? x + w : x), y + (h * i) / n);
  return { color, width: 14, points };
};
const limbs = (color: number, width = 6): Drawing => [
  line(color, width, 285, 280, 205, 340, 150, 420), line(color, width, 315, 280, 395, 340, 450, 420),
  line(color, width, 290, 425, 265, 535, 250, 648, 225, 650), line(color, width, 310, 425, 335, 535, 350, 648, 378, 650),
];

export const stickman = (): Drawing => [
  ...limbs(GREY), line(GREY, 6, 300, 235, 302, 330, 300, 425), oval(GREY, 6, 300, 155, 74),
  dot(280, 145), dot(326, 145), line(GREY, 6, 278, 188, 300, 182, 325, 190),
];
const ghost = (): Drawing => [
  ...limbs(BLUE), oval(BLUE, 6, 300, 265, 95, 175), scribble(BLUE, 235, 330, 125, 80),
  dot(278, 175), dot(330, 175), oval(GREY, 6, 304, 225, 14, 20), line(BLUE, 6, 268, 190, 264, 215),
];
const king = (): Drawing => [
  ...limbs(GREY, 14), line(RED, 6, 300, 240, 225, 430, 378, 432, 304, 240), scribble(RED, 262, 330, 80, 90), oval(GREY, 6, 300, 165, 68),
  line(OCHRE, 14, 238, 118, 232, 62, 268, 96, 300, 50, 332, 96, 368, 62, 362, 118, 240, 118),
  dot(278, 158), dot(326, 158), line(GREY, 6, 272, 194, 302, 206, 330, 192),
];
const cat = (): Drawing => [
  ...limbs(OCHRE, 14), oval(OCHRE, 6, 300, 340, 62, 100), scribble(OCHRE, 262, 300, 78, 90),
  line(GREY, 6, 232, 190, 222, 82, 272, 112, 330, 112, 380, 82, 368, 190, 330, 232, 268, 232, 232, 188),
  dot(272, 160), dot(328, 160), line(PINK, 14, 298, 188, 304, 190), line(GREY, 6, 190, 180, 250, 190), line(GREY, 6, 350, 190, 412, 180),
];

const sword = (): Drawing => [
  line(GREY, 6, 284, 520, 282, 180, 300, 120, 320, 180, 316, 520, 284, 520), line(OCHRE, 14, 235, 522, 365, 520), line(RED, 14, 300, 530, 300, 612),
];
const fish = (): Drawing => [
  oval(BLUE, 6, 300, 300, 62, 170), scribble(BLUE, 268, 260, 66, 130), dot(320, 190), line(GREY, 6, 282, 160, 300, 170, 320, 160),
  line(BLUE, 14, 300, 470, 240, 590, 300, 560, 362, 592, 300, 470),
];
const brush = (): Drawing => [
  line(PINK, 14, 300, 610, 296, 380, 300, 150), line(GREY, 6, 306, 150, 372, 150), line(GREY, 6, 306, 172, 376, 174),
  line(GREY, 6, 306, 196, 372, 196), line(GREY, 6, 306, 220, 374, 222), line(GREY, 6, 306, 246, 370, 246),
];
const bread = (): Drawing => [
  oval(OCHRE, 14, 300, 350, 44, 250), scribble(OCHRE, 276, 200, 50, 320), line(GREY, 6, 272, 240, 326, 214), line(GREY, 6, 270, 330, 328, 304), line(GREY, 6, 270, 420, 328, 396),
];
const flower = (): Drawing => [
  line(GREEN, 14, 300, 605, 306, 420, 300, 250), oval(VIOLET, 6, 300, 130, 40), oval(VIOLET, 6, 240, 190, 38), oval(VIOLET, 6, 360, 190, 38), oval(VIOLET, 6, 300, 245, 36), oval(OCHRE, 14, 300, 188, 22),
];


const star = (): Drawing => [
  line(OCHRE, 14, 300, 190, 338, 300, 455, 304, 362, 374, 395, 488, 300, 420, 205, 488, 238, 374, 145, 304, 262, 300, 300, 190),
  dot(280, 340), dot(320, 340), line(GREY, 6, 282, 372, 300, 382, 318, 372),
];
const fireball = (): Drawing => [oval(RED, 14, 330, 350, 95), scribble(OCHRE, 285, 300, 90, 100), line(RED, 14, 245, 300, 150, 270, 215, 335, 110, 350, 215, 372, 150, 430, 250, 405)];
const bee = (): Drawing => [
  oval(OCHRE, 14, 300, 360, 105, 68), line(GREY, 14, 270, 298, 262, 420), line(GREY, 14, 318, 296, 314, 424), oval(BLUE, 6, 275, 250, 36, 52), oval(BLUE, 6, 335, 250, 36, 52), dot(370, 345), line(GREY, 14, 195, 360, 160, 362),
];
const sadHeart = (): Drawing => [line(PINK, 14, 300, 470, 190, 350, 200, 260, 262, 245, 300, 300, 338, 245, 400, 260, 410, 350, 300, 470), scribble(PINK, 250, 310, 100, 80), dot(270, 320), dot(330, 320)];

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
export const anyFighter = () => pick([ghost, king, cat])();
export const anyWeapon = () => pick([sword, fish, brush, bread, flower])();
export const anySpell = () => pick([star, fireball, bee, sadHeart])();
