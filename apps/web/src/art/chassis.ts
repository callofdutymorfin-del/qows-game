import { content } from '@qows/content';
import type { ChassisId } from '@qows/contracts';
import { box, gradient, oval, path, type C } from './draw.js';

const ink = '#081323',
  steel = '#415573',
  shine = '#ebfaff';
export const trackFrame = (ms: number) => Math.floor((ms * 12) / 1000) % 4;
export const recoilOffset = (ms: number) => [0, 2, 1, 0][Math.floor((ms * 24) / 1000)] ?? 0;

export function tracks(c: C, id: ChassisId, frame: number) {
  const span = id === 'badpa' ? 13 : id === 'dezh' ? 20 : 17;
  const wheels = id === 'badpa' ? 2 : id === 'dezh' ? 6 : id === 'tir' ? 5 : 4;
  const r = id === 'badpa' ? 5 : id === 'dezh' ? 3.65 : 4;
  if (id === 'dezh') box(c, -26, 4, 52, 10, 5, '#102339');
  box(c, -span - 6, 5, span * 2 + 12, 12, 6, ink);
  const belt = new Path2D();
  belt.roundRect(-span - 5.3, 5.7, span * 2 + 10.6, 10.6, 5.3);
  c.save();
  c.lineWidth = 1.5;
  c.strokeStyle = '#5e7184';
  c.setLineDash([2.6, 1.4]);
  c.lineDashOffset = -frame;
  c.stroke(belt);
  c.restore();
  for (let i = 0; i < wheels; i++) {
    const x = -span + (i * (2 * span)) / (wheels - 1);
    c.save();
    c.translate(x, 11);
    c.rotate((frame * Math.PI) / 8);
    oval(c, 0, 0, r, r, steel);
    oval(c, 0, 0, r - 0.85, r - 0.85, '#1c2b42');
    for (let j = 0; j < 4; j++) {
      c.rotate(Math.PI / 2);
      box(c, -0.45, 1.1, 0.9, r - 1.6, 0.25, '#647892');
    }
    oval(c, 0, 0, 1.45, 1.45, content.chassis[id].tint);
    oval(c, 0, 0, 0.7, 0.7, ink);
    c.restore();
  }
}

// All shapes are authored about the common physical turret pivot at (0,0).
export function hull(c: C, id: ChassisId) {
  const tint = content.chassis[id].tint;
  const paint = gradient(c, -10, 8, '#fff5cd', tint, tint, '#303449');
  const panel = (d: string) => path(c, d, paint, ink, 1.2);
  const line = (d: string, col = ink, w = 1) => path(c, d, null, col, w);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (id === 'badpa') {
    panel('M-16 7L-29 -9L-17 -5L-9 4Z');
    line('M-25 -5L-17 -1', shine);
  } else {
    const ax = id === 'tir' ? -15 : -19;
    line(`M${ax} 2l-3 -14`, ink, 1.2);
    oval(c, ax - 3, -12, 1, 1, '#ffb745');
  }
  panel(
    id === 'dezh'
      ? 'M-26 8V1L-19 -3H17L26 1V8Z'
      : id === 'badpa'
        ? 'M-19 7L-16 0L12 -1L22 5L16 8Z'
        : 'M-24 6L-19 0H14L24 4L20 8H-20Z',
  );
  line('M-18 1H12L18 3', '#ffffff99', 1.25);
  path(c, 'M-19 4H-7L-4 7H-17Z', ink);
  for (let i = 0; i < 3; i++) line(`M${-17 + i * 3} 4.7l1 1.4`, steel, 0.85);
  for (const x of [3, 8, 13]) oval(c, x, 5.4, 0.84, 0.84, ink);
  box(c, 17, 4, 3, 1.8, 0.4, '#fffbe8');
  box(c, -20, 4, 2.1, 1.6, 0.2, '#ff573f');
  switch (id) {
    case 'kavir':
      box(c, -9, -11, 11, 4, 1.1, ink);
      box(c, -8, -10.7, 9, 1, 0.5, tint);
      panel('M-13 1Q-13 -8 -4 -9Q6 -10 10 -2L10 1Z');
      line('M-11 -3Q-9 -7 -4 -7', shine);
      box(c, -7, -5, 6, 3, 1.3, ink);
      box(c, -6, -4.6, 3, 1.1, 0.4, '#87f7fe');
      break;
    case 'badpa':
      panel('M-12 0L-7 -7L2 -9L9 0Z');
      path(c, 'M-8 -3L-5 -6L1 -7L-1 -3Z', ink);
      break;
    case 'dezh':
      box(c, -10, -14, 12, 6, 1.5, ink);
      box(c, -9, -13, 10, 2, 1, tint);
      panel('M-16 0V-8L-12 -11H7L12 -7V1Z');
      path(c, 'M-15 -7H-8L-5 -1H-15Z', '#712d39');
      box(c, -5, -8, 8, 3, 0.6, ink);
      box(c, -4, -7.4, 6, 1, 0.4, '#ffdbc4');
      for (let i = 0; i < 5; i++) box(c, -23 + i * 8.6, 3, 7.6, 5, 1, ink + '94');
      break;
    case 'sahar':
      panel('M-16 1Q-17 -12 -6 -12Q6 -12 9 1Z');
      path(c, 'M-10 -2Q-13 -7 -5 -9Q-3 -3 -10 -2', '#155849');
      line('M-11 -1L-7 -6', shine, 0.85);
      break;
    case 'rakhsh':
      panel('M-16 0L-5 -10H12L7 1Z');
      path(c, 'M-11 -2L-5 -8H0L-5 -2Z', ink);
      line('M-4 -1L1 -8', shine);
      break;
    case 'kand':
      panel('M-13 1V-7L-7 -12H2L8 1Z');
      box(c, -9, -8, 6, 5, 0.5, ink);
      line('M14 6L25 10', ink, 3);
      panel('M21 -2L26 -4L24 7L28 14L21 12L19 6Z');
      line('M24 -1L22 7L25 12', shine);
      break;
    case 'shab':
      panel('M-16 1Q-15 -7 -4 -7Q7 -7 10 1Z');
      line('M-14 -1V-14', ink, 2);
      for (let i = 0; i < 3; i++) line(`M-17 ${-7 - i * 2.7}h6`, tint, 1.7);
      oval(c, -14, -15, 1.6, 1.6, '#ffeaff');
      line('M-10 -3H-4', ink, 2);
      break;
    case 'tir':
      panel('M-10 1L-8 -6H4L11 0Z');
      box(c, -4, -11, 2, 5, 0.3, ink);
      box(c, -10, -12, 16, 5, 1, ink);
      box(c, -8, -11, 12, 2, 0.5, tint);
      box(c, 3, -12, 3, 5, 1, shine);
      break;
  }
}
export function barrel(c: C, id: ChassisId) {
  const tint = content.chassis[id].tint;
  const r = id === 'tir' ? 1.5 : id === 'dezh' ? 3 : 2.2;
  box(c, -2, -r - 1, 33, 2 * r + 2, 1.3, ink);
  box(c, 0, -r, 30, 2 * r, 0.8, gradient(c, -r, r, '#e1f3fc', '#617b95', '#2c405b'));
  box(c, 2, -r - 1, 10, 2 * r + 2, 1, tint);
  box(c, 10, -r - 1, 2, 2 * r + 2, 0.25, ink);
  if (id === 'rakhsh') {
    for (const y of [-3, 1]) box(c, 23, y, 9, 2, 0.6, tint);
  } else {
    box(c, 25, -r - 1.4, 7, 2 * r + 2.8, 0.7, ink);
    box(c, 26, -r - 0.6, 4, 2 * r + 1, 0.3, tint);
    box(c, 26, -r - 0.6, 4, 0.9, 0.3, '#ffffffaa');
  }
  oval(c, 0, 0, 4.6, 4.6, ink);
  oval(c, 0, 0, 3.3, 3.3, tint);
  oval(c, 0, 0, 1.75, 1.75, steel);
}
