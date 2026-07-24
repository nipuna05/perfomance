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
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  console.log('URL at Admin Details:', page.url());
  await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  console.log('URL at Distributor List:', page.url());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  console.log('URL at Distributor Details:', page.url());
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  console.log('URL at Partner List:', page.url());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  console.log('URL at Partner Details:', page.url());
  await page.locator('#breadCrumb').getByText('Client List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  console.log('URL at Client List:', page.url());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  console.log('URL at Client Details:', page.url());
  await page.locator('#breadCrumb').getByText('BA List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  console.log('URL at BA List:', page.url());

  // Try to reload directly at this URL to see if it jumps straight there
  const baUrl = page.url();
  await page.goto(baUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const searchVisible = await page.locator("input[id$='-search']").first().isVisible().catch(() => false);
  console.log('Direct reload of BA URL -> search visible immediately:', searchVisible);
  const bc = await page.locator('#breadCrumb').innerText().catch(() => '');
  console.log('Breadcrumb after direct reload:', bc.replace(/\n+/g, ' > ').slice(0, 300));

  await browser.close();
})();
