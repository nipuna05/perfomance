import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const adminUser = creds.users.find(u => u.role === 'Admin');
const testEmail = `automation register test ${Date.now()}@test.com`.replace(/\s+/g, '');
const testPassword = 'Automation@Test123';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  // Log in first so we're on the app's origin (needed for CORS if this is a
  // same-origin XHR-based API, and to get a valid Bearer token in case the
  // register endpoint still requires an authenticated admin caller).
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(adminUser.username);
  await page.locator('input[type="password"]').fill(adminUser.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });

  const token = await page.evaluate(() => {
    const admin = JSON.parse(localStorage.getItem('admin'));
    const auth = JSON.parse(admin.auth);
    return auth.session.token;
  });

  console.log('Registering:', testEmail);

  async function tryRegister(label, url, headers) {
    const result = await page.evaluate(async ({ url, headers, email, password }) => {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ email, password }),
        });
        const text = await res.text().catch(() => '(unreadable)');
        return { status: res.status, text };
      } catch (e) {
        return { status: 'ERR', text: String(e) };
      }
    }, { url, headers, email: testEmail, password: testPassword });
    console.log(`\n--- ${label} ---`);
    console.log(`POST ${url}`);
    console.log(`-> ${result.status}: ${result.text.slice(0, 500)}`);
    return result;
  }

  await tryRegister(
    'apidemo host, no auth header',
    'https://hrm2-apidemo2-it.h2software.nl/api/auth/register',
    {},
  );
  await tryRegister(
    'apidemo host, with admin Bearer token',
    'https://hrm2-apidemo2-it.h2software.nl/api/auth/register',
    { Authorization: `Bearer ${token}` },
  );

  await browser.close();
})();
