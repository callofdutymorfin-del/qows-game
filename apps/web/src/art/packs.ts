import { z } from 'zod';
import { strFromU8, unzipSync } from 'fflate';
import { ChassisId, MapId, WeaponId, families } from '@qows/contracts';

const coord = z.int().min(0).max(8192),
  dimension = coord.positive();
const sheet = z
  .string()
  .max(180)
  .regex(/^(?:[\w-]+\/)*[\w.-]+\.(?:png|webp)$/i);
const base = { sheet, x: coord, y: coord };
const pivot = { pivotX: coord, pivotY: coord };
const rect = z.strictObject({ ...base, w: dimension, h: dimension });
const sprite = rect.extend(pivot).refine((s) => s.pivotX < s.w && s.pivotY < s.h);
const strip = z.strictObject({
  ...base,
  ...pivot,
  frameW: dimension,
  frameH: dimension,
  frames: z.int().min(1).max(64),
  fps: z.number().positive().max(120),
});
const stripBounds = (s: z.infer<typeof strip>) =>
  s.pivotX < s.frameW && s.pivotY < s.frameH && s.x + s.frames * s.frameW <= 8192;
const chassis = z.strictObject({
  hull: sprite.optional(),
  tracks: strip
    .extend({ frames: z.literal(4), fps: z.literal(12) })
    .refine(stripBounds)
    .optional(),
  barrel: rect
    .extend({ ...pivot, muzzlePx: dimension })
    .refine((s) => s.pivotY < s.h && s.muzzlePx > s.pivotX && s.muzzlePx <= s.w)
    .optional(),
});
export const packId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export const manifest = z.strictObject({
  schemaVersion: z.literal(1),
  packId,
  name: z.string().trim().min(1).max(80),
  author: z.string().trim().min(1).max(80),
  scale: z.number().positive().max(4).default(0.219),
  chassis: z.partialRecord(ChassisId, chassis).optional(),
  projectiles: z
    .partialRecord(z.union([WeaponId, z.enum(Object.keys(families))]), sprite)
    .optional(),
  explosions: strip.refine(stripBounds).optional(),
  terrainTexture: rect.optional(),
  skyBackdrop: z.partialRecord(MapId, rect).optional(),
});
export type Manifest = z.infer<typeof manifest>;
export type Sprite = z.infer<typeof sprite>;
export type Rect = z.infer<typeof rect>;
export type Strip = z.infer<typeof strip>;
export type PackFiles = { manifest: Manifest; files: Record<string, Blob> };
export function frame(s: Strip, index: number): Sprite {
  return { ...s, x: s.x + (index % s.frames) * s.frameW, w: s.frameW, h: s.frameH };
}
const maxBytes = 32 * 1024 * 1024;
function checkSize(n: number) {
  if (n > maxBytes) throw new Error('size');
}
function sheetNames(m: Manifest) {
  const names = new Set<string>();
  JSON.stringify(m, (key, value) => {
    if (key === 'sheet') names.add(value);
    return value;
  });
  return names;
}
export async function localPack(input: File[]): Promise<PackFiles> {
  checkSize(input.reduce((sum, f) => sum + f.size, 0));
  const entries = new Map<string, Blob>();
  if (input.length === 1 && /\.zip$/i.test(input[0]!.name)) {
    let total = 0;
    const files = unzipSync(new Uint8Array(await input[0]!.arrayBuffer()), {
      filter(file) {
        if (!/^(?:[\w-]+\/)*(?:manifest\.json|[\w.-]+\.(png|webp))$/i.test(file.name)) return false;
        total += file.originalSize;
        checkSize(total);
        return true;
      },
    });
    for (const [name, bytes] of Object.entries(files))
      entries.set(name, new Blob([new Uint8Array(bytes)]));
  } else for (const file of input) entries.set(file.name, file);
  const manifests = [...entries.keys()].filter((k) => /(^|\/)manifest\.json$/.test(k));
  if (manifests.length !== 1) throw new Error('manifest');
  const key = manifests[0]!,
    root = key.slice(0, -'manifest.json'.length);
  const blob = entries.get(key)!;
  if (blob.size > 256 * 1024) throw new Error('manifest');
  const m = manifest.parse(JSON.parse(strFromU8(new Uint8Array(await blob.arrayBuffer()))));
  const files: Record<string, Blob> = {};
  for (const name of sheetNames(m)) {
    const image = entries.get(root + name) ?? entries.get(name.split('/').at(-1)!);
    if (image) files[name] = image;
  }
  return { manifest: m, files };
}
export async function staticPack(id: string): Promise<PackFiles> {
  const base = '/assets/packs/' + packId.parse(id) + '/';
  const response = await fetch(base + 'manifest.json', { mode: 'same-origin' });
  if (!response.ok) throw new Error('manifest');
  const m = manifest.parse(await response.json());
  if (m.packId !== id) throw new Error('id');
  const files: Record<string, Blob> = {};
  let size = 0;
  for (const name of sheetNames(m)) {
    try {
      const res = await fetch(base + name, { mode: 'same-origin' });
      if (!res.ok) continue;
      const blob = await res.blob();
      size += blob.size;
      checkSize(size);
      files[name] = blob;
    } catch {
      /* A broken image only disables its own slots. */
    }
  }
  return { manifest: m, files };
}
export class SpritePackRegistry {
  constructor(
    readonly pack?: Manifest,
    private readonly images = new Map<string, ImageBitmap>(),
  ) {}
  static async open(source?: PackFiles) {
    if (!source) return new SpritePackRegistry();
    const m = manifest.parse(source.manifest);
    const images = new Map<string, ImageBitmap>();
    let pixels = 0;
    for (const name of sheetNames(m)) {
      const blob = source.files[name];
      if (!blob) continue;
      try {
        const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
        const mark = String.fromCharCode(...header);
        if (
          !mark.startsWith('\x89PNG\r\n\x1a\n') &&
          !(mark.startsWith('RIFF') && mark.endsWith('WEBP'))
        )
          continue;
        const image = await createImageBitmap(blob);
        pixels += image.width * image.height;
        if (pixels > 24e6 || image.width > 8192 || image.height > 8192) image.close();
        else images.set(name, image);
      } catch {
        /* Unreadable sheets use the built-in renderer. */
      }
    }
    return new SpritePackRegistry(m, images);
  }
  close() {
    this.images.forEach((i) => i.close());
    this.images.clear();
  }
  image(slot?: Rect) {
    if (!slot) return;
    const img = this.images.get(slot.sheet);
    if (img && slot.x + slot.w <= img.width && slot.y + slot.h <= img.height) return img;
    return undefined;
  }
  paint(ctx: CanvasRenderingContext2D, s?: Sprite, scale = this.pack?.scale ?? 0.219) {
    const img = this.image(s);
    if (!img || !s) return false;
    ctx.drawImage(
      img,
      s.x,
      s.y,
      s.w,
      s.h,
      -s.pivotX * scale,
      -s.pivotY * scale,
      s.w * scale,
      s.h * scale,
    );
    return true;
  }
}
