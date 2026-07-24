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
  page.on('response', (r) => { if (r.url().includes('/api/')) console.log(r.status(), r.request().method(), r.url()); });
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);

  await page.locator('#dalActionPopOver').click();
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: 'Add' }).click();
  console.log('--- Add clicked, polling disabled state ---');
  const nameInput = page.locator("input[placeholder$='Name']").first();
  for (let i = 0; i < 30; i++) {
    const disabled = await nameInput.isDisabled().catch(() => 'ERR');
    console.log(`t+${i*500}ms disabled=`, disabled);
    if (disabled === false) break;
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: path.join(__dirname, 'shots', 'debug-add-final.png'), fullPage: true });
  await browser.close();
})();
