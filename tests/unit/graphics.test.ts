import { describe, expect, it, vi } from 'vitest';
import { manifest, frame, localPack, SpritePackRegistry } from '../../apps/web/src/art/packs.js';
import { recoilOffset, trackFrame } from '../../apps/web/src/art/chassis.js';
import { zipSync, strToU8 } from 'fflate';

const base = { schemaVersion: 1, packId: 'ice', name: 'Ice', author: 'Example' };
const hull = { sheet: 'chassis.png', x: 0, y: 0, w: 256, h: 160, pivotX: 137, pivotY: 66 };
const tracks = {
  sheet: 'tracks.webp',
  x: 0,
  y: 0,
  frameW: 256,
  frameH: 160,
  frames: 4,
  fps: 12,
  pivotX: 137,
  pivotY: 66,
};
const barrel = {
  sheet: 'barrel.png',
  x: 0,
  y: 0,
  w: 192,
  h: 64,
  pivotX: 32,
  pivotY: 32,
  muzzlePx: 178,
};
describe('graphics pack schema 1', () => {
  it('permits partial packs and every override group', () => {
    const parsed = manifest.parse({
      ...base,
      chassis: { kavir: { hull, tracks, barrel } },
      projectiles: { core: hull, apex: hull },
      explosions: { ...tracks, frames: 8, fps: 24 },
      skyBackdrop: { kiln: { x: 0, y: 0, w: 1200, h: 600, sheet: 'sky.png' } },
      terrainTexture: { x: 2, y: 4, w: 64, h: 64, sheet: 'tiles/one.webp' },
    });
    expect(parsed.scale).toBe(0.219);
    expect(frame(tracks, 3)).toMatchObject({
      x: 768,
      y: 0,
      w: 256,
      h: 160,
      pivotX: 137,
      pivotY: 66,
    });
    expect(manifest.parse(base).chassis).toBeUndefined();
  });
  it.each([
    { schemaVersion: 2 },
    { packId: '../escape' },
    { scale: 0 },
    { speed: 20 },
    { chassis: { nonexistent: { hull } } },
    { chassis: { kavir: { hull: { ...hull, w: 0 } } } },
    { chassis: { kavir: { hull: { ...hull, pivotY: 160 } } } },
    { chassis: { tir: { barrel: { ...barrel, muzzlePx: 20 } } } },
    { chassis: { tir: { tracks: { ...tracks, fps: 60 } } } },
    { chassis: { tir: { tracks: { ...tracks, frames: 3 } } } },
    { projectiles: { missing: hull } },
    { projectiles: { core: { ...hull, sheet: 'https://example.com/image.png' } } },
    { projectiles: { core: { ...hull, sheet: '../evil.png' } } },
    { projectiles: { impact: { ...hull, sheet: 'wrong.svg' } } },
  ])('rejects invalid overrides %j', (delta) =>
    expect(manifest.safeParse({ ...base, ...delta }).success).toBe(false),
  );
  it('falls back per slot for missing, corrupt and out-of-bounds images', async () => {
    const p = manifest.parse({ ...base, chassis: { kavir: { hull, barrel } } });
    const invalid = await SpritePackRegistry.open({
      manifest: p,
      files: { 'chassis.png': new Blob(['not a PNG']) },
    });
    expect(invalid.image(hull)).toBeUndefined();
    const registry = new SpritePackRegistry(
      p,
      new Map([['chassis.png', { width: 256, height: 160 } as ImageBitmap]]),
    );
    const ctx = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    expect(registry.paint(ctx, hull)).toBe(true);
    expect(registry.paint(ctx, barrel)).toBe(false);
    expect(registry.paint(ctx, { ...hull, x: 10 })).toBe(false);
    expect(registry.paint(ctx, undefined)).toBe(false);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
  });
  it('imports a single nested manifest with exactly its referenced sheets', async () => {
    const zip = zipSync({
      'pack/manifest.json': strToU8(JSON.stringify({ ...base, chassis: { dezh: { hull } } })),
      'pack/chassis.png': strToU8('example'),
      'pack/extra.png': strToU8('ignored'),
    });
    const pack = await localPack([new File([new Uint8Array(zip)], 'pack.zip')]);
    expect(Object.keys(pack.files)).toEqual(['chassis.png']);
    expect(pack.manifest.packId).toBe('ice');
    await expect(localPack([])).rejects.toThrow();
  });
  it('animates four track frames at 12 fps and recoil at 24 fps', () => {
    expect([0, 84, 167, 251, 334].map(trackFrame)).toEqual([0, 1, 2, 3, 0]);
    expect([-1, 0, 42, 84, 126, 180].map(recoilOffset)).toEqual([0, 0, 2, 1, 0, 0]);
  });
});
