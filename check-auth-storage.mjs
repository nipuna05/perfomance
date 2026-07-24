import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Admin');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });

  const storage = await page.evaluate(() => ({
    localStorage: { ...localStorage },
    sessionStorageKeys: Object.keys(sessionStorage),
  }));
  console.log('localStorage keys:', Object.keys(storage.localStorage));
  for (const [k, v] of Object.entries(storage.localStorage)) {
    console.log(`  ${k}: ${String(v).slice(0, 150)}`);
  }
  console.log('sessionStorage keys:', storage.sessionStorageKeys);

  const cookies = await context.cookies();
  console.log('cookies:', cookies.map(c => c.name));

  await browser.close();
})();
