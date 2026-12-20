import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { configuration } from '@qows/server';

const password = '  Long pAss 16!  ';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
function email() {
  return randomUUID() + '@example.test';
}

async function start(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await button(page, 'English').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
}
async function credentials(page: Page, address: string, secret = password) {
  await field(page, 'Email').fill(address);
  await field(page, 'Password').fill(secret);
}
async function register(page: Page, address: string, name: string, trusted = false) {
  await button(page, 'Create account').click();
  await field(page, 'Display name').fill(name);
  await credentials(page, address);
  await field(page, 'Confirm password').fill(password);
  if (trusted) await field(page, 'Trust this device').check();
  await button(page, 'Continue').click();
}
async function link(address: string, type: 'VERIFY_EMAIL' | 'PASSWORD_RESET') {
  const { client } = configuration('test', process.env);
  const endpoint = client.emulator + '/emulator/v1/projects/' + client.projectId + '/oobCodes';
  let path = '';
  await expect
    .poll(async () => {
      const result = await (await fetch(endpoint)).json();
      const item = result.oobCodes.find(
        (entry: { email: string; requestType: string }) =>
          entry.email === address && entry.requestType === type,
      );
      if (!item) return false;
      const url = new URL(item.oobLink);
      path = (type === 'VERIFY_EMAIL' ? '/verify' : '/reset') + url.search;
      return true;
    })
    .toBe(true);
  return path;
}
test.describe('@accounts', () => {
  test.beforeEach(async () => {
    configuration('test', process.env);
  });
  test('sign-up, restricted online access, email action and retained private invitation', async ({
    page,
  }) => {
    const address = email();
    await start(page, '/room/moon?code=AB12CD');
    await register(page, address, 'شاهین');
    await expect(page.getByText('Check your inbox for the verification link.')).toBeVisible({
      timeout: 15000,
    });
    await button(page, 'Check verification').click();
    await expect(page.getByText(/Email not yet verified/)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Verify email' })).toBeVisible();
    await page.goto(await link(address, 'VERIFY_EMAIL'));
    await expect(page).toHaveURL('/room/moon?code=AB12CD');
    await expect(page.getByText(/No seat has been taken/)).toBeVisible();
    await page.goto('/home');
    await expect(page.getByRole('heading', { name: 'شاهین' })).toBeVisible();
    await expect(button(page, 'Quick Duel')).toBeEnabled();
    await page.goto('/settings');
    await expect(page.getByText('Email verified')).toBeVisible();
  });
});

test.describe('@accounts isolation', () => {
  test.beforeEach(async () => {
    configuration('test', process.env);
  });
  for (const trusted of [false, true])
    test('reload and new tab persistence, trusted = ' + trusted, async ({ page, context }) => {
      await start(page);
      await register(page, email(), 'Pilot', trusted);
      await expect(page.getByText('Check your inbox for the verification link.')).toBeVisible({
        timeout: 15000,
      });
      await page.goto('/home');
      await expect(page.getByRole('heading', { name: 'Pilot' })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Pilot' })).toBeVisible();
      const other = await context.newPage();
      await other.goto('/');
      await expect(
        other.getByRole('heading', { name: trusted ? 'Pilot' : 'Sign in' }),
      ).toBeVisible();
      await page.goto('/settings');
      await button(page, 'Sign out').click();
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
      if (trusted) await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            [...Object.keys(sessionStorage), ...Object.keys(localStorage)].filter(
              (k) => k.includes('authUser') || k.startsWith('qows:bootstrap:'),
            ).length,
        ),
      ).toBe(0);
    });

  test('generic recovery, delay across reload, changed password and spent or expired link', async ({
    page,
    browser,
  }) => {
    const address = email();
    await start(page);
    await register(page, address, 'Recover');
    await expect(page.getByText('Check your inbox for the verification link.')).toBeVisible();
    await page.goto('/settings');
    await button(page, 'Sign out').click();
    await button(page, 'Forgot password?').click();
    const stranger = await browser.newPage();
    await start(stranger, '/reset');
    for (const p of [page, stranger]) {
      await field(p, 'Email').fill(p === page ? address : email());
      await button(p, 'Send reset link').click();
      await expect(
        p.getByText('If the address has an account, a reset link will arrive by email.'),
      ).toBeVisible();
      await expect(p.getByRole('button', { name: /Resend in (60|59) seconds/ })).toBeDisabled();
      await p.reload();
      await expect(p.getByRole('button', { name: /Resend in/ })).toBeDisabled();
    }
    await stranger.close();
    const reset = await link(address, 'PASSWORD_RESET');
    await page.goto(reset);
    await expect(field(page, 'New password')).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
    await field(page, 'New password').fill(password + 'new');
    await field(page, 'Confirm password').fill(password);
    await button(page, 'Change password').click();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
    await field(page, 'Confirm password').fill(password + 'new');
    await button(page, 'Change password').click();
    await expect(page.getByText(/Password changed/)).toBeVisible();
    for (const url of [reset, '/reset?mode=resetPassword&oobCode=expired']) {
      await page.goto(url);
      await expect(page.getByText(/expired or was already used/)).toBeVisible();
      await expect(field(page, 'Email')).toBeVisible();
    }
    await button(page, 'Sign in').click();
    await credentials(page, address, password + 'new');
    await button(page, 'Continue').click();
    await expect(page.getByRole('heading', { name: 'Recover' })).toBeVisible();
  });

  test('two contexts, distinct preferences, a delayed update and a different returning player', async ({
    page,
    browser,
  }) => {
    const other = await browser.newPage();
    await start(page);
    await start(other);
    const alpha = email(),
      bravo = email();
    await register(page, alpha, 'Alpha');
    await register(other, bravo, 'Bravo');
    for (const p of [page, other]) {
      await expect(p.getByText('Check your inbox for the verification link.')).toBeVisible();
      await p.goto('/settings');
    }
    await page.getByRole('combobox', { name: 'Next chassis' }).selectOption('shab');
    await page.getByRole('checkbox', { name: 'Mute' }).check();
    await button(page, 'Save profile').click();
    await expect(page.getByText('Profile saved')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Next chassis' })).toHaveValue('shab');
    await expect(page.getByRole('checkbox', { name: 'Mute' })).toBeChecked();
    await expect(field(other, 'Display name')).toHaveValue('Bravo');
    await expect(other.getByRole('checkbox', { name: 'Mute' })).not.toBeChecked();
    let release!: () => void;
    const slow = new Promise<void>((resolve) => {
      release = resolve;
    });
    let received!: () => void;
    const held = new Promise<void>((resolve) => {
      received = resolve;
    });
    await page.route('**/api/me', async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue();
      const response = await route.fetch();
      received();
      await slow;
      await route.fulfill({ response }).catch(() => {});
    });
    await field(page, 'Display name').fill('Alpha Changed');
    await button(page, 'Save profile').click();
    await held;
    await button(page, 'Sign out').click();
    await credentials(page, bravo);
    await button(page, 'Continue').click();
    await expect(page.getByRole('heading', { name: 'Verify email' })).toBeVisible();
    await button(page, 'Settings').click();
    await expect(field(page, 'Display name')).toHaveValue('Bravo');
    release();
    await expect(page.getByRole('combobox', { name: 'Next chassis' })).toHaveValue('kavir');
    await expect(page.getByRole('checkbox', { name: 'Mute' })).not.toBeChecked();
    await expect(page.getByText(alpha)).toHaveCount(0);
    await button(page, 'Home').click();
    await expect(page.getByRole('heading', { name: 'Bravo' })).toBeVisible();
    await other.close();
  });
});

test.describe('@accounts recovery', () => {
  test.beforeEach(async () => {
    configuration('test', process.env);
  });
  test('unconfigured service offers Retry and playable practice without a login flash', async ({
    page,
  }) => {
    await page.route('**/api/account-config', (route) =>
      route.fulfill({ status: 503, json: { error: 'unconfigured' } }),
    );
    await start(page);
    await expect(button(page, 'Retry')).toBeVisible();
    await expect(field(page, 'Password')).toHaveCount(0);
    await page.locator('main').getByRole('button', { name: 'Practice', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Accounts are not configured.' }),
    ).toBeVisible();
    await expect(button(page, 'Fire')).toBeEnabled();
    await page.unroute('**/api/account-config');
    await page.goto('/');
    await expect(field(page, 'Password')).toBeVisible();
  });
  test('registration survives lost bootstrap acknowledgement and no stale session after two 401s', async ({
    page,
  }) => {
    await start(page, '/join/A1B2C3');
    await page.route(
      '**/api/me/bootstrap',
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
    await register(page, email(), 'Phoenix');
    await expect(button(page, 'Retry')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Check your inbox for the verification link.')).toBeVisible();
    expect(
      await page.evaluate(() =>
        Object.keys(sessionStorage).filter((k) => k.startsWith('qows:bootstrap:')),
      ),
    ).toEqual([]);
    let attempts = 0;
    await page.route('**/api/me', async (route) => {
      attempts++;
      await route.fulfill({ status: 401, json: { error: 'unauthenticated' } });
    });
    await page.reload();
    await expect(page.getByText(/Your session ended/)).toBeVisible();
    expect(attempts).toBe(2);
    expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/join/A1B2C3');
  });
  test('discloses a volatile login when device storage is blocked', async ({ page }) => {
    await page.addInitScript(() => {
      for (const key of ['localStorage', 'sessionStorage'])
        Object.defineProperty(window, key, {
          get() {
            throw new Error('blocked');
          },
        });
    });
    await start(page);
    await register(page, email(), 'Temporary', true);
    await expect(page.getByText(/This sign-in ends when you reload/)).toBeVisible();
    await expect(button(page, 'Check verification')).toBeVisible();
    await page.reload();
    await expect(field(page, 'Password')).toBeVisible();
  });
  test('account deletion asks for confirmation and reauthentication, then clears the profile', async ({
    page,
  }) => {
    const address = email();
    await start(page);
    await register(page, address, 'Retiring');
    await expect(page.getByText('Check your inbox for the verification link.')).toBeVisible();
    await button(page, 'Settings').click();
    await button(page, 'Delete account').click();
    await field(page, 'Password').fill('wrong password');
    await field(page, 'I understand and want to delete my account').check();
    await button(page, 'Delete account').click();
    await expect(page.getByText(/Check your email and password/)).toBeVisible();
    await field(page, 'Password').fill(password);
    await button(page, 'Delete account').click();
    await expect(page.getByText('Account deleted.')).toBeVisible();
    await credentials(page, address);
    await button(page, 'Continue').click();
    await expect(page.getByText(/Check your email and password/)).toBeVisible();
  });
});

test('@accounts mobile forms fit both locales and reject mismatched passwords', async ({
  page,
}) => {
  configuration('test', process.env);
  await page.setViewportSize({ width: 320, height: 620 });
  await page.goto('/auth?returnTo=https%3A%2F%2Fexample.test');
  await button(page, 'ساخت حساب').click();
  for (const language of ['fa', 'en']) {
    if (language === 'en') await button(page, 'English').click();
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
  await field(page, 'Display name').fill('Shab');
  await credentials(page, email());
  await field(page, 'Confirm password').fill('different');
  await button(page, 'Continue').click();
  await expect(page.getByText('Passwords do not match.')).toBeVisible();
  await field(page, 'Confirm password').fill(password);
  await button(page, 'Continue').click();
  await expect(page).toHaveURL('/verify');
});
