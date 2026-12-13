import { expect, test, type Page } from '@playwright/test';
import type { Page as ResultPage, Portfolio, Receipt } from '../src/api/types';
import { enterAs, expectAccessible, expectNoSidewaysScroll, getJson } from './helpers';

/** Unique per run, so journeys can be repeated without resetting the database. */
const stamp = Date.now().toString().slice(-5);
const TENANT = `Ada Test ${stamp}`;
const UNIT = `Unit T-${stamp}`;
const BUILDING = `Test Court ${stamp}`;
// The smallest valid images are enough to prove the upload path end to end.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const dialog = (page: Page) => page.getByRole('dialog');
const unitNamed = async (page: Page, name: string) =>
  (await getJson<Portfolio>(page, '/properties')).properties.flatMap((item) => item.units).find((unit) => unit.unit_number === name);

async function signInWith(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
}

test.describe.configure({ mode: 'serial' });

test('a manager adds a building, lets it, takes payment, voids it, and the tenant sees it all', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await enterAs(page, 'Manager');

  // Add a building with a sublet unit and a brand new 100-year owner.
  await page.getByRole('button', { name: 'Add property' }).click();
  await page.getByLabel('Building code').fill(`EHQ-${stamp}`);
  await page.getByLabel('Building name').fill(BUILDING);
  await page.getByLabel('Address').fill('1 Test Close, Ikeja');
  await page.getByLabel('Caretaker').fill('Test Caretaker');
  await page.getByLabel('Unit number').fill(UNIT);
  await page.getByLabel('How is it held?').selectOption({ label: '100-year owner, to be sublet' });
  await page.getByLabel('100-year lease started').fill('2020-01-01');
  await page.getByLabel("Owner's full name").fill(`Olu Owner ${stamp}`);
  await page.getByLabel('Email').fill(`owner${stamp}@example.com`);
  await page.getByRole('button', { name: 'Add unit', exact: true }).last().click();
  await expect(dialog(page).getByText('#', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  // Let it. The 100-year owner must survive.
  await page.goto(`/properties?q=${encodeURIComponent(UNIT)}`);
  await page.getByRole('button', { name: `Register lease on ${UNIT}` }).click();
  await expect(dialog(page).getByText('stays on record as the 100-year owner')).toBeVisible();
  await page.getByLabel("Tenant's full name").fill(TENANT);
  await page.getByLabel('Email').fill(`tenant${stamp}@example.com`);
  await page.getByLabel('Rent for the whole term ($)').fill('2400');
  await page.getByLabel('Deposit held ($)').fill('200');
  await dialog(page).getByRole('button', { name: 'Register lease' }).click();
  const link = (await dialog(page).locator('code').textContent()) ?? '';
  expect(link).toContain('/set-password#');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(`Owner: Olu Owner ${stamp}`)).toBeVisible();
  await expect(page.getByText(`Active sublet: ${TENANT}`)).toBeVisible();

  // Take a part payment and check it reached PostgreSQL.
  await page.getByRole('button', { name: `Log payment for ${UNIT}` }).click();
  await page.getByLabel('Amount received ($)').fill('1000.50');
  await page.getByRole('button', { name: 'Record payment and issue receipt' }).click();
  await expect(page.getByRole('heading', { name: 'Payment recorded' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/^EHQ-\d{4}-\d{4,}\.pdf$/);
  await page.getByRole('button', { name: 'Done' }).click();
  expect((await unitNamed(page, UNIT))?.active_lease?.rent_balance).toBe(1399.5);

  // The tenant follows their link, chooses a password, and sees only their own home.
  const tenantPage = await (await browser.newContext()).newPage();
  await tenantPage.goto(link);
  await tenantPage.getByLabel('New password').fill('a-long-test-password');
  await tenantPage.getByLabel('Repeat it').fill('a-long-test-password');
  await tenantPage.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(tenantPage.getByRole('heading', { name: `Welcome, ${TENANT}` })).toBeVisible();
  await expect(tenantPage.getByText('$1,399.50')).toBeVisible();
  expect((await getJson<Portfolio>(tenantPage, '/properties')).kpis.total_units).toBe(1);

  // Void it. The balance returns and the receipt stays on record.
  const [receipt] = (await getJson<ResultPage<Receipt>>(page, '/billing/receipts?limit=1')).items;
  await page.goto('/billing');
  await page.getByRole('button', { name: `Void receipt ${receipt?.receipt_no}` }).click();
  await page.getByLabel('Reason').fill('Transfer was reversed');
  await dialog(page).getByRole('button', { name: 'Void receipt' }).click();
  await expect(page.getByText('Reason: Transfer was reversed').first()).toBeVisible();
  expect((await unitNamed(page, UNIT))?.active_lease?.rent_balance).toBe(2400);
  await tenantPage.reload();
  await expect(tenantPage.getByText('Voided')).toBeVisible();

  // End the lease: the owner stays on record and the unit becomes vacant.
  await page.goto(`/leases?q=${encodeURIComponent(UNIT)}`);
  await page.getByRole('button', { name: `End lease for ${TENANT}` }).click();
  const writeOff = page.getByLabel(/^Write off/);
  if (await writeOff.isVisible()) await writeOff.check();
  await page.getByRole('button', { name: 'End this lease' }).click();
  await expect(page.getByText(`Lease on ${UNIT} ended`)).toBeVisible();
  const unit = await unitNamed(page, UNIT);
  expect(unit?.occupancy_status).toBe('Vacant');
  expect(unit?.owner?.full_name).toBe(`Olu Owner ${stamp}`);

  // The former tenant still owes rent. It can be collected, and they are told the truth.
  await tenantPage.goto('/');
  await expect(tenantPage.getByText('Your lease has ended')).toBeVisible();
  await page.goto('/billing');
  await page.getByRole('button', { name: `Log payment from ${TENANT}` }).click();
  await page.getByRole('button', { name: 'Record payment and issue receipt' }).click();
  await expect(page.getByRole('heading', { name: 'Payment recorded' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: `Log payment from ${TENANT}` })).toHaveCount(0);

  await page.goto('/settings');
  await expect(page.getByText(`Ended the lease on ${UNIT}`)).toBeVisible();
});

test('a manager fixes a spreadsheet and imports it', async ({ page }) => {
  const code = `EHQ-${Number(stamp) === 99_999 ? '10000' : String(Number(stamp) + 1).padStart(5, '0')}`;
  const headings = 'building_code,building_name,state,address,caretaker,unit_number,unit_type,tenure,owner_name,owner_email,owner_lease_start';
  const building = `${code},Import Court ${stamp},Enugu,"2 Test Close, Enugu",Test Caretaker`;
  const owner = `Ify Import ${stamp},ify${stamp}@example.com`;
  const file = (date: string) => ({
    name: 'units.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      `${headings}\n${building},Unit I-1,2 Bedroom,Company rental,,,\n${code},,,,,Unit I-2,3 Bedroom,Owner sublet,${owner},${date}`
    )
  });
  const buildings = async () => (await getJson<Portfolio>(page, '/properties')).properties;

  await enterAs(page, 'Manager');
  await page.goto('/properties');
  const before = (await buildings()).length;
  await page.getByRole('button', { name: 'Import units' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download the template' }).click();
  expect((await download).suggestedFilename()).toBe('unit-import-template.csv');

  await page.getByLabel('CSV file').setInputFiles(file('3/4/2018'));
  await expect(dialog(page).getByText('Row 3')).toBeVisible();
  await expectAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/import-problems.png` });

  await page.getByLabel('CSV file').setInputFiles(file('2018-04-03'));
  await expect(page.getByRole('button', { name: 'Import 2 units' })).toBeVisible();
  await expectAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/import-ready.png` });
  await page.setViewportSize({ width: 320, height: 700 });
  await expectNoSidewaysScroll(page);
  expect(await dialog(page).evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/import-320.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  expect((await buildings()).length).toBe(before);

  await page.getByRole('button', { name: 'Import 2 units' }).click();
  await expect(page.getByRole('heading', { name: 'Units imported' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expectAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/import-done.png` });
  await page.getByRole('button', { name: 'Done' }).click();
  const added = (await buildings()).find((item) => item.code === code);
  expect(added?.units.map((unit) => unit.owner?.full_name ?? null)).toEqual([null, `Ify Import ${stamp}`]);
});

test('a tenant uploads a condition photo and messages the office', async ({ page }) => {
  await enterAs(page, 'Tenant');
  await page.goto('/photos');
  const upload = page.getByLabel(/^Add .*photo of/).first();
  await upload.setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(page.getByText(/photo saved$/)).toBeVisible();
  const photo = page.locator('main img').first();
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

  await page.goto('/inbox');
  await page.getByLabel('Write a message').fill(`Photo uploaded ${stamp}`);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('log').getByText(`Photo uploaded ${stamp}`)).toBeVisible();
  await expect(page.getByLabel('Write a message')).toHaveValue('');
});

test('a new officer cannot sign in until a manager approves them', async ({ page, browser }) => {
  const email = `officer${stamp}@example.com`;
  await page.goto('/');
  await page.getByRole('button', { name: 'Create account' }).first().click();
  await page.getByText('Tenancy officer', { exact: true }).click();
  await page.getByLabel('Full name').fill(`Otis Officer ${stamp}`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-long-test-password');
  await page.locator('form').getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('a Property Manager has to approve yours first')).toBeVisible();

  await page.goto('/');
  await signInWith(page, email, 'a-long-test-password');
  await expect(page.getByRole('alert')).toContainText('waiting for a Property Manager');

  const manager = await (await browser.newContext()).newPage();
  await enterAs(manager, 'Manager');
  await manager.goto('/people');
  await manager.getByRole('button', { name: `Approve Otis Officer ${stamp}` }).click();
  const link = (await dialog(manager).locator('code').textContent()) ?? '';

  // The password typed at sign-up is discarded: only the mailbox owner can finish.
  await signInWith(page, email, 'a-long-test-password');
  await expect(page.getByRole('alert')).toContainText('incorrect');
  await page.goto(link);
  await page.getByLabel('New password').fill('another-long-password');
  await page.getByLabel('Repeat it').fill('another-long-password');
  await page.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(page.getByRole('heading', { name: 'My buildings' })).toBeVisible();
});

test('modals work from the keyboard and signing out ends the session', async ({ page }) => {
  await enterAs(page, 'Officer');
  await expect(page.getByRole('button', { name: 'Add property' })).toHaveCount(0);
  const trigger = page.getByRole('button', { name: 'Register lease' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
});

test('settings save the phone and email choices, and the change is audited', async ({ page }) => {
  await enterAs(page, 'Manager');
  await page.goto('/settings');
  const phone = page.getByLabel('Phone');
  const alerts = page.getByLabel('Email me lease, arrears and photo alerts');
  const before = { phone: await phone.inputValue(), alerts: await alerts.isChecked() };

  await phone.fill(`+234 800 ${stamp}`);
  await alerts.setChecked(!before.alerts);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Your details are saved')).toBeVisible();

  await page.reload();
  await expect(phone).toHaveValue(`+234 800 ${stamp}`);
  await expect(alerts).toBeChecked({ checked: !before.alerts });
  await expect(page.getByText('Updated their preferences').first()).toBeVisible();

  // Put the demo account back as it was.
  await phone.fill(before.phone);
  await alerts.setChecked(before.alerts);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Your details are saved')).toBeVisible();
});
