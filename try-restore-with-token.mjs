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

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });

  const token = await page.evaluate(() => {
    const admin = JSON.parse(localStorage.getItem('admin'));
    const auth = JSON.parse(admin.auth);
    return auth.session.token;
  });
  console.log('Got token, length:', token.length);

  async function tryReq(label, method, url, body) {
    const result = await page.evaluate(async ({ method, url, body, token }) => {
      try {
        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: body ? JSON.stringify(body) : undefined,
        });
        const text = await res.text().catch(() => '(unreadable)');
        return { status: res.status, text };
      } catch (e) {
        return { status: 'ERR', text: String(e) };
      }
    }, { method, url, body, token });
    console.log(`\n--- ${label} ---`);
    console.log(`${method} ${url}`, body ? JSON.stringify(body) : '');
    console.log(`-> ${result.status}: ${result.text.slice(0, 300)}`);
  }

  const base = 'https://hrm2-apidemo2-it.h2software.nl/api/license-mgt';
  await tryReq('PUT users/{userId} isDeleted:false (with real token)', 'PUT', `${base}/${licId}/users/${userId}`, { isDeleted: false });
  await tryReq('PATCH users/{userId} isDeleted:false (with real token)', 'PATCH', `${base}/${licId}/users/${userId}`, { isDeleted: false });
  await tryReq('POST /user isDeleted:false injected (with real token, sanity re-check)', 'POST', `${base}/user`, { licId, licType: 13, userAccount: testEmail, isDeleted: false });
  await tryReq('PUT /user/{userId} restore-shaped (with real token)', 'PUT', `${base}/user/${userId}`, { isDeleted: false, licId, userAccount: testEmail });

  await browser.close();
})();
