import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Root');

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

  // replicate: breadcrumb x2, search, filter, sort, pagesize
  await page.locator('#breadCrumb').getByText('Dashboard1.2', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(600);
  await page.locator('#breadCrumb').getByText('License Management', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(600);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });

  const search = page.locator(".tab-content-active input[id$='-search']").first();
  await search.fill('a'); await page.waitForTimeout(400); await search.fill(''); await page.waitForTimeout(300);

  const filterBtn = page.locator(".tab-content-active [id$='-btn-filter']").first();
  await filterBtn.click({ force: true }); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  const headers = page.locator('.tab-content-active .column-header:not(.fixed)');
  await headers.first().click(); await page.waitForTimeout(300);
  await headers.first().click(); await page.waitForTimeout(300);

  const sel = page.locator(".tab-content-active [id$='-select-page-size']").first();
  await sel.selectOption('25'); await page.waitForTimeout(400);

  await page.screenshot({ path: path.join(__dirname, 'shots', 'debug-before-add-click.png'), fullPage: true });

  const popoverBtn = page.locator('#dalActionPopOver');
  console.log('popover btn count:', await popoverBtn.count());
  console.log('popover btn visible:', await popoverBtn.isVisible().catch(() => 'ERR'));
  const box = await popoverBtn.boundingBox().catch(() => null);
  console.log('popover btn boundingBox:', JSON.stringify(box));

  await popoverBtn.click({ force: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'debug-after-popover-click.png'), fullPage: true });
  const menuItems = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  console.log('menu items after click:', JSON.stringify(menuItems));

  const allButtonsNearby = await page.locator('button, [role="button"]').allTextContents().catch(() => []);
  console.log('All buttons on page (first 30):', JSON.stringify(allButtonsNearby.slice(0,30)));

  await browser.close();
})();
