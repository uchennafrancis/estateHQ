import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export type Demo = 'Manager' | 'Officer' | 'Owner' | 'Tenant';

export async function enterAs(page: Page, role: Demo): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: role, exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

/** The session cookie is shared with the page; the header is the API's CSRF check. */
export async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api${path}`, { headers: { 'X-EHQ-Client': 'web' } });
  expect(response.ok()).toBe(true);
  return (await response.json()) as T;
}

export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const report = violations.map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
  expect(report).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
