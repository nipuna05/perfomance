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
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).first().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  console.log('Distributor rows:', await page.locator('.tab-content-active tbody tr').count());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).first().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  console.log('Partner rows:', await page.locator('.tab-content-active tbody tr').count());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Client List', { exact: true }).first().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  console.log('Client rows:', await page.locator('.tab-content-active tbody tr').count());
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  const baTab = page.locator('#breadCrumb').getByText('BA List', { exact: true }).first();
  console.log('BA List tab count:', await baTab.count());
  await baTab.click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  const searchVisible = await page.locator("input[id$='-search']").first().isVisible({timeout: 10000}).catch(()=>false);
  console.log('Search visible at BA List:', searchVisible);
  if (!searchVisible) {
    console.log('Body text:', (await page.locator('body').innerText().catch(()=>'')).slice(0, 500));
  } else {
    console.log('BA rows:', await page.locator('.tab-content-active tbody tr').count());
  }
  await browser.close();
})();
