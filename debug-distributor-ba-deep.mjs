import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor');

async function checkPerm(page, label) {
  await page.waitForTimeout(500);
  for (let i = 0; i < 5; i++) {
    const t = page.locator('[role="menuitem"]').first();
    if (await t.isVisible().catch(() => false)) break;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(200);
    await page.locator('#dalActionPopOver').click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
  }
  const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  console.log(`  ${label}: ${JSON.stringify(items)}`);
  return items;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  // own row -> Partner List -> first partner -> Client List -> first client -> BA List
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).first().click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(600);
  console.log('Partner rows:', await page.locator('.tab-content-active tbody tr').count());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  console.log('Breadcrumb at Partner Details:', (await page.locator('#breadCrumb').innerText()).replace(/\n+/g,' > ').slice(-150));

  const clientTab = page.locator('#breadCrumb').getByText('Client List', { exact: true }).first();
  console.log('Client List tab present:', await clientTab.count());
  await clientTab.click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(600);
  console.log('Client rows:', await page.locator('.tab-content-active tbody tr').count());
  await checkPerm(page, 'Partner > Client List (top)');

  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  console.log('Breadcrumb at Client Details:', (await page.locator('#breadCrumb').innerText()).replace(/\n+/g,' > ').slice(-150));

  const baTab = page.locator('#breadCrumb').getByText('BA List', { exact: true }).first();
  console.log('BA List tab present:', await baTab.count());
  if (await baTab.count()) {
    await baTab.click({ force: true, timeout: 8000 });
    await page.waitForTimeout(1800);
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(600);
    console.log('BA rows:', await page.locator('.tab-content-active tbody tr').count());
    await checkPerm(page, 'Client > BA List');
  }

  await browser.close();
})();
