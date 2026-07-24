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

  // Grab bearer/cookie context by making an in-page fetch instead of UI nav (fast, read-only)
  const result = await page.evaluate(async () => {
    const res = await fetch('https://hrm2-apidemo2-it.h2software.nl/api/license-mgt/users/grid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ isDeleted: null, GridRequest: { page: 1, pageSize: 50, sortDir: 'asc' }, licId: 104, licType: 13 }),
    });
    const text = await res.text();
    return { status: res.status, text };
  });
  console.log('isDeleted:null ->', result.status, result.text.slice(0, 3000));

  const result2 = await page.evaluate(async () => {
    const res = await fetch('https://hrm2-apidemo2-it.h2software.nl/api/license-mgt/users/grid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ isDeleted: true, GridRequest: { page: 1, pageSize: 50, sortDir: 'asc' }, licId: 104, licType: 13 }),
    });
    const text = await res.text();
    return { status: res.status, text };
  });
  console.log('isDeleted:true ->', result2.status, result2.text.slice(0, 3000));

  await browser.close();
})();
