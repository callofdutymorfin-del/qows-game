import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { createReferenceDuel, reduceTurn } from '@qows/sim';
import type { Practice } from '../../apps/web/src/practice/session.js';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function open(page: Page) {
  await page.goto('/settings');
  await button(page, 'English').click();
  await expect(page.getByText('Graphics Pack', { exact: true })).toBeVisible();
}
async function match(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Practice['match']>((resolve) => {
        const request = indexedDB.open('qows-local');
        request.onsuccess = () => {
          const read = request.result
            .transaction('practice')
            .objectStore('practice')
            .get('current');
          read.onsuccess = () => {
            resolve(read.result.match);
            request.result.close();
          };
        };
      }),
  );
}

test('download real PNG guides, import template ZIP, preview each chassis and reset', async ({
  page,
}) => {
  await open(page);
  const download = page.waitForEvent('download');
  await button(page, 'Download Sprite Sheet Template').click();
  const artifact = await download;
  const zip = await readFile(await artifact.path());
  const entries = unzipSync(zip);
  expect(JSON.parse(strFromU8(entries['manifest.json']!))).toMatchObject({
    schemaVersion: 1,
    scale: 0.219,
    packId: 'example',
  });
  for (const [name, w, h] of [
    ['guide-hull', 256, 160],
    ['guide-barrel', 192, 64],
    ['tracks', 1024, 160],
  ] as const) {
    const png = Buffer.from(entries[name + '.png']!);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([w, h]);
  }
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'template.zip', mimeType: 'application/zip', buffer: zip });
  await expect(page.getByText('QOWS · Kavir', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('QOWS · Kavir', { exact: true })).toBeVisible();
  await button(page, 'Preview in Hangar').click();
  await expect(page.locator('.lineup button')).toHaveCount(8);
  for (const id of ['Badpa', 'Dezh', 'Sahar', 'Rakhsh', 'Kand', 'Shab', 'Tir', 'Kavir']) {
    await button(page, id).click();
    await expect(page.locator('.display canvas')).toHaveAttribute('aria-label', id);
  }
  await button(page, 'Preview shells and landscapes').click();
  const weapons = page.getByRole('combobox', { name: 'Shell' });
  await expect(weapons.locator('option')).toHaveCount(48);
  await weapons.selectOption('relay');
  await page.getByRole('combobox', { name: 'Map' }).selectOption('orbit');
  await expect(page.getByLabel('Preview shells and landscapes')).toBeVisible();
  expect((await match(page)).revision).toBe(0);
  await button(page, 'Settings').click();
  await button(page, 'Reset to Default Graphics').click();
  await expect(page.getByText('Default vector art', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Default vector art', { exact: true })).toBeVisible();
});

const example = {
  schemaVersion: 1,
  packId: 'pink',
  name: 'Pink hull',
  author: 'Local',
  chassis: {
    kavir: {
      hull: { sheet: 'pink.png', x: 0, y: 0, w: 256, h: 160, pivotX: 137, pivotY: 66 },
      barrel: {
        sheet: 'missing.webp',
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
};

async function pink(page: Page) {
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(0, 0, 256, 160);
    return c.toDataURL();
  });
  return Buffer.from(data.split(',')[1]!, 'base64');
}

async function verifyPreview(page: Page) {
  const colors = await page.locator('.display canvas').evaluate((el) => {
    const ctx = (el as HTMLCanvasElement).getContext('2d')!;
    const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
    let magenta = 0,
      yellow = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 255 && pixels[i + 1] === 0 && pixels[i + 2] === 255) magenta++;
      if (pixels[i] === 255 && pixels[i + 1] === 175 && pixels[i + 2] === 57) yellow++;
    }
    return { magenta, yellow };
  });
  expect(colors.magenta).toBeGreaterThan(50000);
  expect(colors.yellow).toBeGreaterThan(40);
}
test('file import overrides only hull, missing barrel falls back, identical physics and hitbox', async ({
  page,
}) => {
  await open(page);
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles([
    {
      name: 'manifest.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(example)),
    },
    { name: 'pink.png', mimeType: 'image/png', buffer: await pink(page) },
  ]);
  await expect(page.getByText('Pink hull', { exact: true })).toBeVisible();
  await upload.setInputFiles({
    name: 'manifest.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(page.getByText(/Could not read/)).toBeVisible();
  await button(page, 'Preview in Hangar').click();
  await verifyPreview(page);
  await button(page, 'Back to practice').click();
  const reference = { ...createReferenceDuel(), matchId: 'practice' };
  expect(await match(page)).toEqual(reference);
  await button(page, 'Fire').click();
  await expect.poll(async () => (await match(page)).revision).toBe(1);
  expect(await match(page)).toEqual(
    reduceTurn(reference, 0, { type: 'fire', angle: 39, power: 82, direction: 1, weaponId: 'core' })
      .state,
  );
});

test('same-origin static pack survives a reload with its missing slot', async ({ page }) => {
  await open(page);
  const image = await pink(page);
  await page.route('**/assets/packs/pink/*', async (route) => {
    if (route.request().url().endsWith('manifest.json')) return route.fulfill({ json: example });
    if (route.request().url().endsWith('pink.png'))
      return route.fulfill({ body: image, contentType: 'image/png' });
    return route.fulfill({ status: 404 });
  });
  await page.getByPlaceholder('Pack ID').fill('pink');
  await button(page, 'Load static pack').click();
  await expect(page.getByText('Pink hull', { exact: true })).toBeVisible();
  await page.goto('/hangar');
  await expect(page.getByText('Pink hull', { exact: true })).toBeVisible();
  await verifyPreview(page);
});
