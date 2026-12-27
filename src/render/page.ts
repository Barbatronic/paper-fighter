import { ARENA } from '../rules';
import { INK, PAPER, hatch, ring, sketchLine } from './pencil';

/** Les lignes d'un cahier d'écolier français : grands carreaux et marge rouge. */
export function ruled(c: CanvasRenderingContext2D, w: number, h: number, margin: number, cell = 64) {
  c.fillStyle = PAPER;
  c.fillRect(0, 0, w, h);
  c.lineWidth = 1;
  for (let y = cell * 0.6, i = 0; y < h; y += cell / 4, i++) {
    c.strokeStyle = i % 4 ? 'rgba(120,150,185,.17)' : 'rgba(110,95,160,.34)';
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  c.strokeStyle = 'rgba(110,95,160,.2)';
  for (let x = margin % cell; x < w; x += cell) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  c.strokeStyle = 'rgba(200,80,80,.5)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(margin, 0);
  c.lineTo(margin, h);
  c.stroke();
}

/** Le décor : un après-midi d'automne au crayon, peint une seule fois. */
export function paintPage(scale: number): HTMLCanvasElement {
  const { width: w, height: h, ground } = ARENA, canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  ruled(c, w, h, 66);

  // Un soleil fatigué.
  c.globalAlpha = 0.4;
  c.fillStyle = '#e9b85c';
  c.beginPath();
  c.arc(1040, 196, 50, 0, 7);
  c.fill();
  sketchLine(c, ring(1040, 196, 52), { color: '#c08a35', alpha: 0.7 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    sketchLine(c, [1040 + Math.cos(a) * 66, 196 + Math.sin(a) * 66, 1040 + Math.cos(a) * (i % 2 ? 84 : 96), 196 + Math.sin(a) * (i % 2 ? 84 : 96)], { color: '#c08a35', alpha: 0.55 });
  }
  for (const x of [1022, 1058]) sketchLine(c, ring(x, 190, 8, 5, 0.2, Math.PI - 0.2), { alpha: 0.6 });
  sketchLine(c, ring(1040, 222, 11, 6, Math.PI + 0.3, Math.PI * 2 - 0.3), { alpha: 0.6 });
  sketchLine(c, [1064, 204, 1067, 216, 1062, 219, 1064, 204], { color: '#4f7696', alpha: 0.7 });

  for (const [x, y, s] of [[300, 210, 1], [720, 165, 0.8]]) {
    const puff = [...ring(x - 50 * s, y, 32 * s, 26 * s, Math.PI * 0.5, Math.PI * 1.45), ...ring(x, y - 20 * s, 42 * s, 34 * s, Math.PI * 1.1, Math.PI * 1.9), ...ring(x + 52 * s, y, 34 * s, 26 * s, -Math.PI * 0.45, Math.PI * 0.5), x - 50 * s, y + 26 * s];
    sketchLine(c, puff, { color: '#6b7a88', alpha: 0.5, fill: '#f7f2e6' });
    hatch(c, x - 60 * s, y + 6 * s, 100 * s, 15 * s, { color: '#6b7a88', alpha: 0.25 });
  }

  // Les collines, une petite maison, et un arbre qui a perdu ses feuilles.
  const hill = (x: number, r: number, top: number, color: string) => {
    sketchLine(c, ring(x, ground, r, top, Math.PI, Math.PI * 2), { color, alpha: 0.45, fill: PAPER });
    for (let i = 0; i < r * 1.7; i += 16) {
      const dx = i - r * 0.85, y = ground - Math.sqrt(1 - (dx / r) ** 2) * top;
      sketchLine(c, [x + dx + 6, y + 8, x + dx - 6, y + 34 + (i % 48) * 0.4], { color, alpha: 0.22, passes: 1 });
    }
  };
  hill(330, 330, 120, '#7a8f6a');
  hill(900, 400, 155, '#6d8a55');
  sketchLine(c, [866, 446, 866, 392, 934, 392, 934, 446], { alpha: 0.6, fill: '#fbf5e6' });
  sketchLine(c, [856, 394, 900, 350, 944, 394, 856, 394], { color: '#a4503f', alpha: 0.7, fill: '#ecc9b4' });
  sketchLine(c, [892, 446, 892, 418, 908, 418, 908, 446], { alpha: 0.6 });
  sketchLine(c, [917, 372, 917, 346, 926, 346, 926, 380], { alpha: 0.6 });
  sketchLine(c, [922, 340, 930, 326, 920, 314, 932, 298], { color: '#6b7a88', alpha: 0.35 });
  const branch = (x: number, y: number, a: number, long: number, thick: number) => {
    const ex = x + Math.cos(a) * long, ey = y + Math.sin(a) * long;
    sketchLine(c, [x, y, ex, ey], { color: '#6a5a4a', width: thick, alpha: 0.6 });
    if (long < 20) return;
    branch(ex, ey, a - 0.42, long * 0.72, thick * 0.65);
    branch(ex, ey, a + 0.5, long * 0.64, thick * 0.65);
  };
  branch(196, ground, -1.5, 84, 9);
  for (const [x, y] of [[178, 418], [246, 446], [226, 402]]) sketchLine(c, ring(x, y, 6, 4), { color: '#b8503f', alpha: 0.7 });

  // Le sol : la règle a un peu glissé.
  c.fillStyle = PAPER;
  c.globalAlpha = 0.75;
  c.fillRect(0, ground + 2, w, h);
  c.globalAlpha = 1;
  sketchLine(c, [0, ground + 2, w, ground], { width: 4, alpha: 0.85, shake: 2 });
  sketchLine(c, [30, ground + 9, w - 60, ground + 6], { width: 1.5, alpha: 0.4 });
  hatch(c, 0, ground + 10, w, 24, { gap: 21, alpha: 0.28 });
  for (let x = 40; x < w; x += 97) for (const d of [-7, 0, 8]) sketchLine(c, [x + d * 0.4, ground, x + d, ground - 14 + Math.abs(d)], { color: '#6d8a55', alpha: 0.6, passes: 1 });

  // Les trous du classeur.
  for (const y of [120, 360, 600]) {
    c.fillStyle = '#57504a';
    c.beginPath();
    c.arc(30, y, 11, 0, 7);
    c.fill();
    sketchLine(c, ring(31, y + 1, 12), { color: INK, alpha: 0.3 });
  }
  return canvas;
}
