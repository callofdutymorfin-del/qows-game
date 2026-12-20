import { content } from '@qows/content';
import type { MapId } from '@qows/contracts';
import { glow, gradient, oval, path, randomSource, surface, type C } from './draw.js';
import type { SpritePackRegistry } from './packs.js';

function night(c: C, id: MapId) {
  const palette = content.maps[id].colors;
  const random = randomSource(9303);
  c.fillStyle = gradient(c, 0, 350, palette.skyTop, palette.skyMiddle, palette.horizon);
  c.fillRect(0, 0, 1200, 600);
  glow(c, 730, 298, 310, '#b7b2ff48');
  // Fine translucent ribbons under a sparse star field.
  for (let band = 0; band < 3; band++) {
    c.save();
    c.globalCompositeOperation = 'screen';
    for (let x = 0; x < 1200; x += 2) {
      const y = 178 + Math.sin(x * 0.006 + band * 0.38) * 40 + Math.cos(x * 0.011) * 13 - band * 21;
      const h = 65 + Math.sin(x * 0.016) * 28 + random() * 34;
      c.globalAlpha = (0.07 + Math.sin(x * 0.013) * 0.035 + random() * 0.02) * (1 - band * 0.19);
      const color = band === 2 ? '#8597ff' : palette.contour;
      c.fillStyle = gradient(c, y - h, y + 30, color + '00', color + '65', color, color + '00');
      c.fillRect(x, y - h, 2, h + 30);
    }
    c.restore();
  }
  for (let i = 0; i < 196; i++) {
    const x = random() * 1200,
      y = random() * 255,
      r = 0.35 + random() ** 3 * 1.25;
    c.globalAlpha = 0.25 + random() * 0.65;
    oval(c, x, y, r, r, '#ecfbff');
    if (i % 14 === 0) {
      glow(c, x, y, 10, '#9af2ff50');
      path(c, `M${x - 4} ${y}l3.3 -.6l.7 -5l.7 5l3.3 .6l-3.3 .6l-.7 5l-.7 -5Z`, '#e5ffff');
    }
  }
  c.globalAlpha = 1;
  const mx = 880,
    my = 148;
  glow(c, mx, my, 126, palette.moon + '43');
  glow(c, mx, my, 65, palette.moon + '44');
  oval(c, mx, my, 32, 32, gradient(c, my - 32, my + 32, '#fffef2', palette.moon, '#ffd9b1'));
  c.save();
  c.beginPath();
  c.arc(mx, my, 32, 0, Math.PI * 2);
  c.clip();
  for (let i = 0; i < 23; i++) {
    const x = mx + (random() - 0.5) * 67,
      y = my + (random() - 0.5) * 65;
    const r = random() * 7 + 1;
    oval(c, x, y, r, r * 0.79, '#c79d831c');
    oval(c, x + 1, y + 1, r * 0.7, r * 0.55, '#eed0a735');
  }
  c.restore();
  for (const [x, y, w] of [
    [803, 164, 92],
    [905, 176, 154],
    [202, 221, 210],
    [441, 181, 64],
    [672, 234, 264],
    [1020, 212, 90],
  ] as const) {
    path(
      c,
      `M${x - w * 0.5} ${y}l${w * 0.22} -2q${w * 0.15} -9 ${w * 0.33} -3l${w * 0.45} 4Z`,
      '#e6edfe33',
    );
    oval(c, x - w * 0.1, y + 6, w * 0.34, 0.9, '#e6edfe48');
  }
}

// Break each major peak into smaller facets with a shared jagged outline.
function peaks(c: C, points: number[][], color: string, lit: string, shade: string, seed: number) {
  const rand = randomSource(seed);
  for (let i = 1; i < points.length - 1; i += 2) {
    const [left, base] = points[i - 1]! as [number, number];
    const [x, y] = points[i]! as [number, number];
    const [right, foot] = points[i + 1]! as [number, number];
    function edge(x0: number, y0: number, x1: number, y1: number) {
      let d = '';
      for (let n = 1; n < 22; n++) {
        const t = n / 22;
        d += `L${x0 + (x1 - x0) * t} ${y0 + (y1 - y0) * t + (rand() - 0.5) * 13}`;
      }
      return d + `L${x1} ${y1}`;
    }
    const ridge =
      `M${left} ${base}` + edge(left, base, x, y) + edge(x, y, right, foot) + `V600H${left}Z`;
    path(c, ridge, color);
    c.save();
    c.clip(new Path2D(ridge));
    const w = (right - left) * 0.29,
      h = (base + foot) * 0.5 - y;
    const side = x > 880 ? -1 : 1;
    c.translate(x, y);
    c.scale(side, 1);
    path(c, `M0 -15L${-w} -30V${h * 1.4}L-12 ${h * 0.44}L-28 ${h * 0.52}L-6 18Z`, shade);
    path(
      c,
      `M-8 -8L${w} 0V${h}L${w * 0.45} ${h * 0.49}L${w * 0.44} ${h * 0.65}L9 19L22 45L5 22L2 15L-15 30Z`,
      lit,
    );
    path(c, `M0 0L13 14L3 10L0 19L-4 12L-17 19Z`, '#d7efff48');
    for (let j = 0; j < 13; j++) {
      const u = (rand() - 0.5) * w * 2,
        v = rand() * h;
      path(c, `M${u} ${v}l${u * 0.35} ${10 + rand() * 22}l${-u * 0.3} -18Z`, '#adceff15');
    }
    c.restore();
  }
}
function forest(c: C, id: MapId) {
  const random = randomSource(152),
    palette = content.maps[id].colors;
  for (let layer = 0; layer < 2; layer++) {
    const green = layer ? palette.nearRidge : palette.farRidge;
    for (let x = -30; x < 1240; x += 3 + layer * 2) {
      const y =
        310 +
        Math.sin((x + 120) * 0.012) * 31 +
        Math.sin(x * 0.031) * 8 +
        layer * 43 -
        Math.abs(600 - x) * 0.046;
      const h = (8 + random() ** 2 * 40) * (1 + layer * 0.52);
      c.fillStyle = green;
      c.fillRect(x, y, 6, 320);
      c.save();
      c.translate(x, y);
      c.scale(h / 36, h / 36);
      path(
        c,
        'M0 -36L-4 -24L-2 -25L-6 -17L-3 -18L-8 -9L-4 -10L-10 2L0 4L10 2L4 -11L8 -10L3 -19L6 -18L2 -26L4 -25Z',
        green,
      );
      c.restore();
    }
  }
}

export function landscape(id: MapId, registry: SpritePackRegistry) {
  const sky = surface(1200, 600, 2),
    peaksLayer = surface(1240, 600, 2),
    woods = surface(1240, 600, 2);
  const p = content.maps[id].colors;
  const slot = registry.pack?.skyBackdrop?.[id],
    img = registry.image(slot);
  if (slot && img) sky.drawImage(img, slot.x, slot.y, slot.w, slot.h, 0, 0, 1200, 600);
  else {
    night(sky, id);
    peaks(
      peaksLayer,
      [
        [-5, 285],
        [75, 186],
        [204, 284],
        [286, 212],
        [373, 279],
        [496, 177],
        [617, 267],
        [680, 220],
        [784, 282],
        [996, 202],
        [1090, 250],
        [1196, 161],
        [1260, 262],
      ],
      p.farRidge,
      p.horizon + 'ae',
      '#101a4c33',
      192,
    );
    peaksLayer.fillStyle = gradient(peaksLayer, 212, 362, p.horizon + '00', p.horizon + '90');
    peaksLayer.fillRect(0, 200, 1240, 380);
    peaks(
      peaksLayer,
      [
        [-5, 320],
        [135, 245],
        [234, 321],
        [365, 249],
        [474, 330],
        [571, 253],
        [693, 312],
        [757, 265],
        [808, 288],
        [859, 242],
        [961, 304],
        [1091, 187],
        [1256, 308],
      ],
      p.farRidge,
      '#9abbef40',
      '#1121495e',
      841,
    );
    forest(woods, id);
    woods.save();
    woods.globalCompositeOperation = 'source-atop';
    woods.fillStyle = gradient(woods, 235, 388, p.horizon + '16', p.horizon + '00', '#0a1c4185');
    woods.fillRect(0, 0, 1240, 600);
    woods.restore();
  }
  return (c: C, offset: number) => {
    c.drawImage(sky.canvas, 0, 0, 1200, 600);
    c.drawImage(peaksLayer.canvas, -20 + offset * 0.32, 0, 1240, 600);
    c.drawImage(woods.canvas, -20 + offset, 0, 1240, 600);
  };
}

export function terrain(
  c: C,
  H: readonly number[],
  map: MapId,
  registry: SpritePackRegistry,
  contrast: boolean,
) {
  const p = content.maps[map].colors;
  const shape = new Path2D();
  shape.moveTo(0, H[0]!);
  H.forEach((v, x) => shape.lineTo(x, v));
  const soil = new Path2D(shape);
  soil.lineTo(1200, 600);
  soil.lineTo(0, 600);
  soil.closePath();
  c.save();
  c.clip(soil);
  c.fillStyle = gradient(c, 300, 600, p.ground, '#0b172b', '#071021');
  c.fillRect(0, 0, 1200, 600);
  const tile = registry.pack?.terrainTexture,
    img = registry.image(tile);
  if (tile && img) {
    const piece = surface(tile.w, tile.h);
    piece.drawImage(img, tile.x, tile.y, tile.w, tile.h, 0, 0, tile.w, tile.h);
    c.fillStyle = c.createPattern(piece.canvas, 'repeat')!;
    c.fillRect(0, 0, 1200, 600);
  } else {
    const rand = randomSource(712);
    for (let i = 1; i <= 7; i++) {
      c.beginPath();
      c.moveTo(0, 100);
      for (let x = 0; x <= 1200; x += 5) {
        c.lineTo(
          x,
          H[x]! +
            i * i * 4 +
            Math.sin(x * 0.019 + i) * i * 3 +
            Math.sin(x * 0.047) * i +
            rand() * i,
        );
      }
      c.lineTo(1200, 50);
      c.closePath();
      c.fillStyle = i === 1 ? p.contour + '4f' : i === 2 ? p.contour + '1d' : p.contour + '06';
      c.fill();
      c.strokeStyle = p.contour + '10';
      c.lineWidth = 1;
      c.stroke();
    }
    for (let i = 0; i < 2100; i++) {
      const x = Math.floor(rand() * 1200),
        d = rand() ** 2 * 220,
        y = H[x]! + d,
        r = rand() ** 4 * 5 + 0.6;
      c.globalAlpha = (1 - d / 240) * (0.24 + rand() * 0.45);
      path(
        c,
        `M${x} ${y}l${r} ${-r * 0.55}l${r * 0.9} ${r * 0.95}l${-r * 1.15} ${0.7 * r}Z`,
        i % 5 === 0 ? p.contour + '7a' : '#081428',
      );
    }
  }
  c.restore();
  c.save();
  c.strokeStyle = contrast ? 'white' : p.contour;
  c.shadowColor = p.contour;
  c.shadowBlur = 10;
  c.lineWidth = contrast ? 3 : 2;
  c.stroke(shape);
  c.restore();
}
