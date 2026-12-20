import { slopeDeg } from '@qows/content';
import { type Fire, type MatchState } from '@qows/contracts';
import { activeSeat, center, clamp, guideDots, type Blast, type Point } from '@qows/sim';
import type { Playback, Preferences } from '../practice/session.js';
import type { VisualAssetProvider } from './assets.js';
import { glow, gradient, oval, path, type C } from './draw.js';

const surfaces = new WeakMap<Playback, number[][]>();
function surfaceAt(play: Playback, count: number) {
  if (count === 0) return play.before.H;
  const blasts = play.volley!.blasts;
  if (count === blasts.length) return play.after.H;
  let frames = surfaces.get(play);
  if (!frames) {
    frames = [play.before.H];
    surfaces.set(play, frames);
  }
  while (frames.length <= count) {
    const H = frames.at(-1)!.slice();
    for (const edit of blasts[frames.length - 1]!.edits)
      H.splice(edit.x, edit.after.length, ...edit.after);
    frames.push(H);
  }
  return frames[count]!;
}

function flight(c: C, art: VisualAssetProvider, play: Playback, tick: number) {
  const volley = play.volley!;
  for (const p of volley.paths) {
    const local = tick - p.firstTick;
    if (local < 0 || local >= p.samples.length) continue;
    const i = Math.floor(local),
      pt = p.samples[i]!,
      prev = p.samples[i - 1] ?? p.origin;
    c.save();
    if (pt.y < 8) {
      c.translate(pt.x, 85);
      art.marker(c, true, '#ffca64');
    } else {
      c.lineCap = 'round';
      for (let j = Math.max(0, i - 24); j <= i; j++) {
        const a = p.samples[j - 1] ?? p.origin,
          b = p.samples[j]!;
        c.globalAlpha = (1 - (i - j) / 25) * 0.85;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.lineWidth = 2;
        c.strokeStyle = '#ffde8a';
        c.stroke();
      }
      c.globalAlpha = 1;
      c.translate(pt.x, pt.y);
      c.rotate(Math.atan2(pt.y - prev.y, pt.x - prev.x));
      glow(c, 0, 0, 19, '#ffde84d4');
      art.projectile(c, volley.weaponId);
    }
    c.restore();
  }
}
function hitFeedback(
  c: C,
  blast: Blast,
  age: number,
  art: VisualAssetProvider,
  settings: Preferences,
  small: boolean,
) {
  c.save();
  c.translate(blast.x, blast.y);
  art.explosion(c, age / 420, settings.economy || small);
  c.scale(small ? 1.8 : 1, small ? 1.8 : 1);
  c.font = 'bold 17px sans-serif';
  c.lineWidth = 4;
  c.textAlign = 'center';
  c.globalAlpha = Math.min(1, (420 - age) / 125);
  const digits = new Intl.NumberFormat(
    settings.locale === 'fa' && settings.numerals === 'auto' ? 'fa' : 'en',
  );
  for (const [index, hit] of blast.hits.entries()) {
    const x = index * 66,
      y = -40 - age * 0.055;
    if (hit.armorLoss) {
      c.save();
      c.translate(x - 16, y - 8);
      path(c, 'M-7 -6L0 -9L7 -6V1Q6 6 0 10Q-6 6 -7 1Z', '#8df5ff', '#0c2442', 2);
      c.restore();
      c.strokeStyle = '#0c2442';
      c.fillStyle = '#8df5ff';
      c.strokeText('−' + digits.format(hit.armorLoss), x + 11, y);
      c.fillText('−' + digits.format(hit.armorLoss), x + 11, y);
    }
    if (hit.hpLoss) {
      c.strokeStyle = '#330f25';
      c.fillStyle = '#ff9473';
      c.strokeText('−' + digits.format(hit.hpLoss), x, y - 24);
      c.fillText('−' + digits.format(hit.hpLoss), x, y - 24);
    }
  }
  c.restore();
}
export interface Scene {
  match: MatchState;
  aim: Fire;
  play: Playback | null;
  art: VisualAssetProvider;
  settings: Preferences;
  ready: boolean;
}
export function drawScene(c: C, scene: Scene, now: number, small: boolean) {
  const { play, art, settings } = scene;
  const s = play?.before ?? scene.match;
  const actor = activeSeat(s);
  const elapsed = play ? now - play.start : 0;
  const shotMs = play ? elapsed - play.moveMs : -1;
  const volley = play?.volley;
  const flightMs = play ? play.duration - play.moveMs - 420 : 0;
  const tick = volley ? (shotMs * (volley.lastTickIndex + 1)) / flightMs : -1;
  const blasts = volley?.blasts.filter((b) => b.tickIndex <= tick) ?? [];
  const age = (b: Blast) => shotMs - (b.tickIndex * flightMs) / ((volley?.lastTickIndex ?? 0) + 1);
  const H = play ? surfaceAt(play, blasts.length) : s.H;
  const aim = play?.shot ?? scene.aim;
  const pivot = center(s.H, s.tanks[actor]!);
  art.sky(
    c,
    s.mapId,
    settings.reduced ? 0 : clamp((pivot.x - (actor ? 1030 : 170)) * 0.05, -16, 16),
  );
  art.soil(c, s.mapId, H, settings.contrast);
  for (const tank of s.tanks) {
    if (!tank.hp) continue;
    const active = tank.seat === actor;
    const moved = active && play?.moveMs;
    const destination = moved ? (volley ? play.launch : play.after).tanks[actor]!.x : tank.x;
    const move = moved ? clamp(elapsed / play.moveMs, 0, 1) : 1;
    const x = tank.x + (destination - tank.x) * move,
      column = Math.round(x);
    let y = H[column]! - 17;
    if (play)
      blasts.forEach((blast, i) => {
        const delta = surfaceAt(play, i + 1)[column]! - surfaceAt(play, i)[column]!;
        y -= delta * (1 - clamp(age(blast) / 180, 0, 1));
      });
    const showAim = active && (scene.ready || volley || moved);
    const direction = showAim ? aim.direction : tank.seat === 0 ? 1 : -1;
    const angle = showAim ? aim.angle : 20;
    const team = tank.seat === 0 ? '#77ead6' : '#ff826d';
    c.save();
    c.translate(x, y);
    oval(c, 0, 17, 28, 3, '#050b18aa');
    c.save();
    c.shadowColor = team;
    c.shadowBlur = 3;
    art.tank(c, {
      id: tank.chassis,
      direction,
      angle,
      slope: slopeDeg(H, column),
      travelMs: moved && move < 1 ? play.start + elapsed : 0,
      shotMs: active && volley ? shotMs : -1,
    });
    c.restore();
    if (moved && move < 1) {
      c.save();
      c.scale(Math.sign(destination - tank.x), 1);
      c.translate(-22, 16);
      art.dust(c, move);
      c.restore();
    }
    if (active && volley && shotMs >= 0 && shotMs < 145) {
      c.save();
      c.scale(direction, 1);
      c.rotate((-angle * Math.PI) / 180);
      c.translate(32, 0);
      art.flash(c, shotMs / 145);
      c.restore();
    }
    if (!play && !s.result) {
      c.translate(0, -29);
      if (small) c.scale(1.45, 1.45);
      art.marker(c, active, active ? '#ffca64' : team);
    }
    c.restore();
  }
  if (!play && scene.ready && !s.result) {
    const dots = guideDots(s, aim);
    for (const [i, dot] of dots.entries()) {
      const r = (small ? 5 : 3.5) - i * 0.34;
      glow(c, dot.x, dot.y, r * 3.4, '#ffc25288');
      oval(c, dot.x, dot.y, r + 1.1, r + 1.1, '#443634');
      oval(c, dot.x, dot.y, r, r, '#ffd477');
    }
  }
  if (play && volley) {
    flight(c, art, play, tick);
    for (const b of blasts) if (age(b) < 420) hitFeedback(c, b, age(b), art, settings, small);
  }
  c.fillStyle = gradient(c, 0, 105, '#040c19ad', '#06132a00');
  c.fillRect(0, 0, 1200, 106);
}

export function preview(
  c: C,
  art: VisualAssetProvider,
  id: MatchState['tanks'][number]['chassis'],
  at: Point,
  scale: number,
  ms: number,
) {
  c.save();
  c.translate(at.x, at.y);
  c.scale(scale, scale);
  art.tank(c, {
    id,
    direction: 1,
    angle: 16 + Math.sin(ms / 800) * 8,
    slope: 0,
    travelMs: ms,
    shotMs: ms ? ms % 3000 : -1,
  });
  c.restore();
}
