import { familyOf } from '@qows/content';
import { families, type ChassisId, type MapId, type WeaponId } from '@qows/contracts';
import { barrel, hull, recoilOffset, trackFrame, tracks } from './chassis.js';
import { box, glow, gradient, oval, path, surface, type C } from './draw.js';
import { landscape, terrain } from './landscape.js';
import { frame, SpritePackRegistry } from './packs.js';

export interface TankStyle {
  id: ChassisId;
  direction: number;
  angle: number;
  slope: number;
  travelMs: number;
  shotMs: number;
}
export interface VisualAssetProvider {
  sky(c: C, id: MapId, offset: number): void;
  soil(c: C, id: MapId, H: readonly number[], contrast: boolean): void;
  tank(c: C, style: TankStyle): void;
  projectile(c: C, id: WeaponId): void;
  explosion(c: C, t: number, economy: boolean): void;
  flash(c: C, t: number): void;
  dust(c: C, t: number): void;
  marker(c: C, active: boolean, color: string): void;
  field(c: C, radius: number, remaining: number): void;
  seam(c: C, exposure: number): void;
}
const shells = {
  impact: 'M-6 -3H2L7 0L2 3H-6Z',
  salvos: 'M-7 -4L7 0L-7 4L-4 0Z',
  ricochets: 'M-6 0L-3 -5H3L6 0L3 5H-3Z',
  excavation: 'M-6 -4L8 0L-6 4Z',
  apex: 'M-7 0L0 -5L7 0L0 5Z',
  field: 'M0 -6L2 -2L6 0L2 2L0 6L-2 2L-6 0L-2 -2Z',
  earthworks: 'M-6 -4H1L6 -1V1L1 4H-6L-4 0Z',
  utility: 'M-6 -2H-2V-5H2V-2H6V2H2V5H-2V2H-6Z',
};
const paints = [
  '#ffbf57',
  '#70defc',
  '#a0f4be',
  '#ff8a64',
  '#dfafff',
  '#7ecaff',
  '#e9bb86',
  '#fe8bcc',
];

export class CanvasAssets implements VisualAssetProvider {
  private background: { id: MapId; draw: ReturnType<typeof landscape> } | undefined;
  private ground:
    { id: MapId; H: readonly number[]; contrast: boolean; canvas: HTMLCanvasElement } | undefined;
  constructor(readonly registry = new SpritePackRegistry()) {}
  sky(c: C, id: MapId, offset: number) {
    if (this.background?.id !== id) this.background = { id, draw: landscape(id, this.registry) };
    this.background.draw(c, offset);
  }
  soil(c: C, id: MapId, H: readonly number[], contrast: boolean) {
    if (this.ground?.H !== H || this.ground.id !== id || this.ground.contrast !== contrast) {
      const layer = surface(1200, 600, 2);
      terrain(layer, H, id, this.registry, contrast);
      this.ground = { id, H, contrast, canvas: layer.canvas };
    }
    c.drawImage(this.ground.canvas, 0, 0, 1200, 600);
  }
  tank(c: C, { id, direction, angle, slope, travelMs, shotMs }: TankStyle) {
    const parts = this.registry.pack?.chassis?.[id];
    const i = trackFrame(travelMs);
    c.save();
    c.rotate((slope * Math.PI) / 180);
    c.scale(direction, 1);
    c.lineJoin = 'round';
    if (!parts?.tracks || !this.registry.paint(c, frame(parts.tracks, i))) tracks(c, id, i);
    if (!this.registry.paint(c, parts?.hull)) hull(c, id);
    c.restore();
    c.save();
    c.scale(direction, 1);
    c.rotate((-angle * Math.PI) / 180);
    c.translate(-recoilOffset(shotMs), 0);
    const b = parts?.barrel;
    if (!b || !this.registry.paint(c, b, 32 / (b.muzzlePx - b.pivotX))) barrel(c, id);
    c.restore();
  }
  projectile(c: C, id: WeaponId) {
    const family = familyOf(id);
    const slots = this.registry.pack?.projectiles;
    if (this.registry.paint(c, slots?.[id]) || this.registry.paint(c, slots?.[family])) return;
    const index = families[family].findIndex((x) => x === id);
    const tint = paints[Object.keys(shells).indexOf(family)]!;
    c.save();
    c.lineJoin = 'round';
    c.scale(1 + index * 0.055, 1);
    path(c, shells[family], gradient(c, -4, 4, '#fff', tint, '#844955'), '#081322', 1.2);
    for (let j = 0; j <= index; j++) box(c, -5 + j * 1.35, -1.7, 0.76, 3.4, 0.15, '#2b2a46');
    if (family === 'excavation') path(c, 'M-2 -2L0 2M1 -2L3 1', null, '#733930');
    oval(c, 2, 0, 1.3, 1.3, '#fff');
    c.restore();
  }
  explosion(c: C, t: number, economy: boolean) {
    const strip = this.registry.pack?.explosions;
    if (
      strip &&
      this.registry.paint(
        c,
        frame(strip, Math.min(strip.frames - 1, Math.floor(t * 0.42 * strip.fps))),
      )
    )
      return;
    c.save();
    c.globalAlpha = 1 - t;
    glow(c, 0, 0, 98, '#ff9944ca');
    c.lineWidth = 3 * (1 - t);
    c.strokeStyle = '#ffdc8d';
    c.beginPath();
    c.arc(0, 0, 5 + Math.sqrt(t) * 58, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < (economy ? 8 : 20); i++) {
      const a = i * 2.4,
        r = Math.sqrt(t) * (38 + ((i * 7) % 60));
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r + 55 * t * t;
      oval(c, x, y, 2 + (i % 3), 2 + (i % 3), i % 2 ? '#ffcd6a' : '#d67748');
      if (i % 3 === 0) oval(c, x * 0.42, y * 0.38 - 23 * t, 18, 14, '#ffc1776a');
    }
    oval(c, 0, 0, 30 * (1 - t), 28 * (1 - t), '#fff9c7');
    c.restore();
  }
  flash(c: C, t: number) {
    c.save();
    c.globalAlpha = 1 - t;
    glow(c, 0, 0, 40, '#ff923fda');
    path(c, 'M0 -3L10 -10L8 -4L26 0L8 4L11 9L0 3Z', '#ffde75');
    oval(c, 5, 0, 9, 3, '#fffde4');
    c.restore();
  }
  dust(c: C, t: number) {
    c.save();
    c.globalAlpha = 0.6 * (1 - t);
    for (let j = 0; j < 2; j++)
      oval(c, -t * 16 - j * 7, -t * (7 + j * 10), 3 + t * 6, 2 + t * 4, '#d7e2db');
    c.restore();
  }
  marker(c: C, active: boolean, color: string) {
    if (active) path(c, 'M-9 -9H9L0 1Z', color, '#12203a', 1.7);
    else path(c, 'M-5 0L0 -5L5 0L0 5Z', color, '#12203a', 1.5);
  }
  field(c: C, radius: number, remaining: number) {
    c.save();
    c.setLineDash([6, 4]);
    c.strokeStyle = '#b598ff';
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#efe1ff';
    c.fillText(String(remaining), 0, -radius - 5);
    c.restore();
  }
  seam(c: C, exposure: number) {
    if (exposure > 0) glow(c, 0, 0, 26 * exposure, '#81ffffdd');
    path(c, 'M-6 -2L-1 0L5 -3', null, '#cefffb', 2);
  }
}
