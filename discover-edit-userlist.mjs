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
  await page.locator('#breadCrumb').getByText('User List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(800);

  const rows = await page.locator('.tab-content-active tbody tr').count();
  console.log('User List rows:', rows);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1500);
  const bc = await page.locator('#breadCrumb').innerText().catch(() => '');
  console.log('Breadcrumb after clicking existing user row:', bc.replace(/\n+/g,' > ').slice(-200));
  const inputs = await page.locator(".tab-content-active input").all();
  for (const inp of inputs) {
    const id = await inp.getAttribute('id').catch(()=>null);
    const disabled = await inp.getAttribute('disabled').catch(()=>null);
    const value = await inp.inputValue().catch(()=>null);
    console.log(JSON.stringify({id, disabled, value}));
  }

  await browser.close();
})();
