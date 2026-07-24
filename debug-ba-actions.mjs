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
  await page.waitForTimeout(800);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Client List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('BA List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(800);

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);
  const nameInput = page.locator("input[placeholder$='UserAccount'], input[placeholder='BA UserAccount']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  await nameInput.fill(`qa.perftest.${Date.now()}@example-test.com`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-add-form-filled-full.png'), fullPage: true });

  console.log('--- Elements right after filling, BEFORE reopening popover ---');
  const allButtons1 = await page.locator('button').allTextContents().catch(() => []);
  console.log('Buttons:', JSON.stringify(allButtons1));
  const menuItems1 = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  console.log('Menu items (if any already open):', JSON.stringify(menuItems1));

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-add-form-popover-open.png'), fullPage: true });
  const menuItems2 = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  console.log('Menu items after clicking dalActionPopOver:', JSON.stringify(menuItems2));

  await browser.close();
})();
