import { test, expect, type Page } from '@playwright/test';
import { createReferenceDuel, reduceTurn } from '@qows/sim';
import type { Practice } from '../../apps/web/src/practice/session.js';

async function snapshot(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Practice>((resolve, reject) => {
        const db = indexedDB.open('qows-local');
        db.onerror = () => reject(db.error);
        db.onsuccess = () => {
          const read = db.result.transaction('practice').objectStore('practice').get('current');
          read.onsuccess = () => {
            resolve(read.result);
            db.result.close();
          };
        };
      }),
  );
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function open(page: Page) {
  await page.goto('/practice');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await button(page, 'English').click();
  await expect(button(page, 'Fire')).toBeEnabled();
}
async function hotSeat(page: Page) {
  await button(page, 'New practice').click();
  await button(page, 'Hot-seat').click();
  await button(page, 'Start practice').click();
  await expect.poll(async () => (await snapshot(page)).opponent).toBe('local');
}

test('Chapter 7 through the UI, identical settled turns across a reload', async ({ page }) => {
  await open(page);
  const reference = { ...createReferenceDuel(), matchId: 'practice' };
  const first = reduceTurn(reference, 0, {
    type: 'fire',
    direction: 1,
    angle: 39,
    power: 82,
    weaponId: 'core',
  }).state;
  const final = reduceTurn(first, 1, {
    type: 'fire',
    direction: -1,
    angle: 39,
    power: 79,
    weaponId: 'core',
  }).state;
  async function duel(reload: boolean) {
    await hotSeat(page);
    await expect(page.getByRole('slider', { name: 'Elevation' })).toHaveValue('39');
    await expect(page.getByRole('slider', { name: 'Power' })).toHaveValue('82');
    await button(page, 'Fire').click();
    await expect(button(page, 'Ready')).toBeVisible({ timeout: 8000 });
    const mid = await snapshot(page);
    expect(mid.last[0]).toMatchObject({ tick: 124, x: 1015, y: 353, hp: 6, armor: 26 });
    expect(mid.match).toEqual(first);
    if (reload) await page.reload();
    await button(page, 'Ready').click();
    await expect(page.getByRole('slider', { name: 'Power' })).toHaveValue('79');
    await button(page, 'Fire').click();
    await expect(button(page, 'Ready')).toBeVisible({ timeout: 8000 });
    await button(page, 'Ready').click();
    await expect(page.getByText('Round 2')).toBeVisible();
    const after = await snapshot(page);
    expect(after.last[1]).toMatchObject({ tick: 118, x: 184, y: 355, hp: 18, armor: 14 });
    expect(after.match).toEqual(final);
    return after.match;
  }
  const a = await duel(false);
  expect(await duel(true)).toEqual(a);
});

test('one worker reply after in-flight reload and two competing tabs', async ({
  page,
  context,
}) => {
  await open(page);
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect.poll(async () => (await snapshot(page)).pending).toBe('practice/1/1');
  await page.reload();
  const other = await context.newPage();
  await other.goto('/practice');
  await expect.poll(async () => (await snapshot(page)).match.revision, { timeout: 10000 }).toBe(2);
  await expect(button(page, 'Fire')).toBeEnabled({ timeout: 8000 });
  await expect(button(other, 'Fire')).toBeEnabled({ timeout: 8000 });
  const after = await snapshot(page);
  expect(after.match.wind).toBe(-14);
  expect(after.match.tanks[1]!.hp).toBe(132);
  expect(after.pending).toBeNull();
  expect(after.last[1]).toBeTruthy();
  await page.reload();
  await expect(page.getByText('Round 2')).toBeVisible();
  expect((await snapshot(page)).match).toEqual(after.match);
});

test('drag aims only, arrow keys and F, W restores focus, pass and movement persist', async ({
  page,
}) => {
  await open(page);
  await hotSeat(page);
  const area = (await page.locator('.battle').boundingBox())!;
  const at = (x: number, y: number) =>
    [area.x + (x * area.width) / 1200, area.y + (y * area.height) / 600] as const;
  await page.mouse.move(...at(300, 130));
  await page.mouse.down();
  await page.mouse.move(...at(340, 178));
  await page.mouse.up();
  const angle = page.getByRole('slider', { name: 'Elevation' }),
    power = page.getByRole('slider', { name: 'Power' });
  await expect(angle).toHaveValue('45');
  await expect(power).toHaveValue('71');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('f');
  await expect(angle).toHaveValue('46');
  await expect(power).toHaveValue('72');
  await expect.poll(async () => (await snapshot(page)).aims[0].direction).toBe(-1);
  await power.focus();
  await page.keyboard.press('w');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(power).toBeFocused();
  await expect(angle).toHaveValue('46');
  expect((await snapshot(page)).match.revision).toBe(0);
  await page.keyboard.press('a');
  await expect.poll(async () => (await snapshot(page)).match.tanks[0]!.x).toBe(160);
  await page.reload();
  await expect(power).toHaveValue('72');
  await button(page, 'Arsenal').click();
  await page.getByRole('button', { name: /Trident/ }).click();
  await button(page, 'Fire').click();
  await expect.poll(async () => (await snapshot(page)).match.tanks[0]!.ammo.trio).toBe(2);
  await page.reload();
  await button(page, 'Ready').click();
  await button(page, 'Controls').click();
  await button(page, 'Pass turn').click();
  await button(page, 'Ready').click();
  await expect(page.getByText('Round 2')).toBeVisible();
  expect((await snapshot(page)).match.tanks[0]!.ammo.trio).toBe(2);
});

for (const [width, height] of [
  [320, 620],
  [390, 844],
  [844, 390],
  [1360, 815],
] as const) {
  test(`responsive field in both locales at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/practice');
    for (const lang of ['fa', 'en']) {
      if (lang === 'en') await button(page, 'English').click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('.battle')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const report = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.battle')!;
        const b = canvas.getBoundingClientRect();
        const controls = [...document.querySelectorAll('.console button,.console input')].map(
          (el) => el.getBoundingClientRect(),
        );
        return {
          extra: document.documentElement.scrollWidth - innerWidth,
          ratio: b.width / b.height,
          dpr: canvas.width / b.width,
          bottom: Math.max(...controls.map((el) => el.bottom)),
          clipped: controls.some(
            (r) => r.left < 0 || r.right > innerWidth || r.width < 43.9 || r.height < 43.9,
          ),
        };
      });
      expect(report.extra).toBe(0);
      expect(report.ratio).toBeCloseTo(2, 2);
      expect(report.dpr).toBeLessThan(2.01);
      expect(report.bottom).toBeLessThanOrEqual(height);
      expect(report.clipped).toBe(false);
    }
    const range = page.getByRole('slider', { name: 'Power' });
    await range.click({ position: { x: 24, y: 22 } });
    await expect(range).not.toHaveValue('82');
    const power = await range.inputValue();
    await page.setViewportSize({ width: height, height: width });
    await expect(range).toHaveValue(power);
    await button(page, 'Settings').click();
    await page.getByRole('checkbox', { name: 'Reduced motion' }).check();
    await page.getByRole('checkbox', { name: 'Mute' }).check();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Mute' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Reduced motion' })).toBeChecked();
  });
}

test('touch cancellation restores the draft without firing', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  await open(page);
  const box = (await page.locator('.battle').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + 140, y: box.y + 55 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  expect((await snapshot(page)).aims[0].power).toBe(82);
  expect((await snapshot(page)).match.revision).toBe(0);
  await page.close();
});
test('blocked storage discloses a temporary playable session', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('blocked');
      },
    }),
  );
  await open(page);
  await expect(page.getByRole('alert')).toContainText('temporary');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('slider', { name: 'Elevation' })).toHaveValue('40');
});
