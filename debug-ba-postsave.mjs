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
  page.on('response', (r) => { if (r.url().includes('/api/') && r.request().method() !== 'GET') console.log(r.status(), r.request().method(), r.url()); });
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=468`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);
  const nameInput = page.locator("input[placeholder$='UserAccount'], input[placeholder='BA UserAccount']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  const uniqueEmail = `perftest.ba.${Date.now()}@test.com`;
  await nameInput.fill(uniqueEmail);
  await page.waitForTimeout(500);

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: 'Save' }).click({ force: true });
  console.log('--- Save clicked, waiting and observing ---');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-postsave-1.png'), fullPage: true });
  const bc1 = await page.locator('#breadCrumb').innerText().catch(() => '(err)');
  console.log('Breadcrumb right after save:', bc1.replace(/\n+/g, ' > ').slice(0, 400));
  const bodyText1 = await page.locator('body').innerText().catch(() => '');
  console.log('Body snippet after save:', bodyText1.slice(0, 500));

  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-postsave-2.png'), fullPage: true });
  console.log('URL now:', page.url());

  await browser.close();
})();
