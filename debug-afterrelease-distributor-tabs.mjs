import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor');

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
  console.log('Landing grid rows:', await page.locator('.tab-content-active tbody tr').count());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2500);
  const bc = await page.locator('#breadCrumb').innerText().catch(() => '');
  console.log('Full breadcrumb tail:', bc.replace(/\n+/g, ' > ').slice(-300));
  const distTabCount = await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).count();
  console.log('"Distributor List" text count in breadcrumb:', distTabCount);
  const partnerTabCount = await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).count();
  console.log('"Partner List" text count in breadcrumb:', partnerTabCount);
  await browser.close();
})();
