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
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=468`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  const search = page.locator(".tab-content-active input[id$='-search']").first();
  await search.fill('distributor.user10');
  await page.waitForTimeout(1200);
  const rows = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
  console.log('Rows matching "distributor.user10":', JSON.stringify(rows));

  await search.fill('perftest');
  await page.waitForTimeout(1200);
  const rows2 = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
  console.log('Rows matching "perftest":', JSON.stringify(rows2));

  await search.fill('');
  await page.waitForTimeout(800);
  const allRows = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
  console.log('All current BA List rows:', JSON.stringify(allRows));

  await browser.close();
})();
