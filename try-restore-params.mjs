import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Admin');
const licId = 104;
const userId = 113; // distributor.manager@test.com, soft-deleted
const testEmail = 'distributor.manager@test.com';

async function login(page) {
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
}

async function tryReq(page, label, method, url, body) {
  const result = await page.evaluate(async ({ method, url, body }) => {
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text().catch(() => '(unreadable)');
      return { status: res.status, text };
    } catch (e) {
      return { status: 'ERR', text: String(e) };
    }
  }, { method, url, body });
  console.log(`\n--- ${label} ---`);
  console.log(`${method} ${url}`);
  if (body) console.log('body:', JSON.stringify(body));
  console.log(`-> ${result.status}: ${result.text.slice(0, 300)}`);
  return result;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await login(page);
  // Navigate once into the app so any needed auth/session context is fully established
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });

  const base = 'https://hrm2-apidemo2-it.h2software.nl/api/license-mgt';

  // 1. PUT to the same URL shape as DELETE, with isDeleted:false
  await tryReq(page, 'PUT users/{userId} with isDeleted:false', 'PUT', `${base}/${licId}/users/${userId}`, { isDeleted: false });

  // 2. PATCH same shape
  await tryReq(page, 'PATCH users/{userId} with isDeleted:false', 'PATCH', `${base}/${licId}/users/${userId}`, { isDeleted: false });

  // 3. POST to /user (the Add endpoint) with isDeleted:false injected
  await tryReq(page, 'POST /user with isDeleted:false injected', 'POST', `${base}/user`, { licId, licType: 13, userAccount: testEmail, isDeleted: false });

  // 4. POST to /user with a "restore" flag
  await tryReq(page, 'POST /user with restore:true injected', 'POST', `${base}/user`, { licId, licType: 13, userAccount: testEmail, restore: true });

  // 5. PUT to /user/{userId} (different verb+path guess)
  await tryReq(page, 'PUT /user/{userId} with isDeleted:false', 'PUT', `${base}/user/${userId}`, { isDeleted: false, licId, userAccount: testEmail });

  await browser.close();
})();
