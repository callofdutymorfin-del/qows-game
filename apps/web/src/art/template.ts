import { strToU8, zipSync } from 'fflate';
import { barrel, hull, tracks } from './chassis.js';
import { box, path, surface, type C } from './draw.js';
import { manifest } from './packs.js';

async function png(c: C) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    c.canvas.toBlob((b) => (b ? resolve(b) : reject())),
  );
  return new Uint8Array(await blob.arrayBuffer());
}
function cross(c: C, x: number, y: number, color: string) {
  path(c, `M0 ${y}H${c.canvas.width} M${x} 0V${c.canvas.height}`, null, color, 1);
  c.beginPath();
  c.arc(x, y, 6, 0, Math.PI * 2);
  c.stroke();
}

export async function downloadTemplate() {
  const h = surface(256, 160),
    b = surface(192, 64),
    t = surface(1024, 160);
  for (const ctx of [h, b, t]) ctx.save();
  h.translate(137, 66);
  h.scale(1 / 0.219, 1 / 0.219);
  hull(h, 'kavir');
  b.translate(32, 32);
  b.scale(1 / 0.219, 1 / 0.219);
  barrel(b, 'kavir');
  for (let i = 0; i < 4; i++) {
    t.save();
    t.translate(i * 256 + 137, 66);
    t.scale(1 / 0.219, 1 / 0.219);
    tracks(t, 'kavir', i);
    t.restore();
  }
  for (const ctx of [h, b, t]) ctx.restore();
  const example = manifest.parse({
    schemaVersion: 1,
    packId: 'example',
    name: 'QOWS · Kavir',
    author: 'QOWS',
    chassis: {
      kavir: {
        hull: { sheet: 'hull.png', x: 0, y: 0, w: 256, h: 160, pivotX: 137, pivotY: 66 },
        tracks: {
          sheet: 'tracks.png',
          x: 0,
          y: 0,
          frameW: 256,
          frameH: 160,
          frames: 4,
          fps: 12,
          pivotX: 137,
          pivotY: 66,
        },
        barrel: {
          sheet: 'barrel.png',
          x: 0,
          y: 0,
          w: 192,
          h: 64,
          pivotX: 32,
          pivotY: 32,
          muzzlePx: 178,
        },
      },
    },
  });
  const files = {
    'manifest.json': strToU8(JSON.stringify(example, null, 2)),
    'hull.png': await png(h),
    'barrel.png': await png(b),
    'tracks.png': await png(t),
  };
  for (const c of [h, b]) {
    c.globalCompositeOperation = 'destination-over';
    box(c, 0, 0, c.canvas.width, c.canvas.height, 0, '#1c2a42');
    c.globalCompositeOperation = 'source-over';
  }
  cross(h, 137, 66, '#57ffde');
  cross(b, 32, 32, '#57ffde');
  cross(b, 178, 32, '#ff6174');
  const zip = zipSync({
    ...files,
    'guide-hull.png': await png(h),
    'guide-barrel.png': await png(b),
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }));
  a.download = 'qows-sprite-template.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
