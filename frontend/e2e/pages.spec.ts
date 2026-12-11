import { expect, test } from '@playwright/test';
import { enterAs, expectAccessible, expectNoSidewaysScroll, type Demo } from './helpers';

const WIDTHS = [320, 768, 1024, 1440];
const SHOTS = process.env.SHOTS;

const PAGES: Record<Demo, string[]> = {
  Manager: ['/', '/properties', '/leases', '/billing', '/alerts', '/photos', '/inbox', '/people', '/settings'],
  Officer: ['/', '/properties', '/settings'],
  Owner: ['/', '/properties', '/leases', '/billing', '/photos', '/inbox'],
  Tenant: ['/', '/leases', '/billing', '/alerts', '/photos', '/inbox', '/settings']
};

for (const role of Object.keys(PAGES) as Demo[]) {
  test(`${role} pages load cleanly, fit every width and pass axe`, async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    await enterAs(page, role);
    problems.length = 0; // The signed-out /auth/me check logs an expected 401.

    for (const path of PAGES[role]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page.getByText('Loading', { exact: true })).toHaveCount(0);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoSidewaysScroll(page);
        if (SHOTS) {
          const name = `${role}-${path.slice(1) || 'home'}-${width}`.toLowerCase();
          await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
        }
      }
      await expectAccessible(page);
    }
    expect(problems).toEqual([]);
  });
}

test('the landing page fits every width and passes axe on each tab', async ({ page }) => {
  await page.goto('/');
  for (const tab of ['Sign in', 'Create account']) {
    await page.getByRole('button', { name: tab }).first().click();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoSidewaysScroll(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/landing-${tab.replace(' ', '')}-${width}.png`, fullPage: true });
    }
    await expectAccessible(page);
  }
});
