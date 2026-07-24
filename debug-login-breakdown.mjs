import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const roleName = process.argv[2] || 'Root';
const user = creds.users.find((u) => u.role === roleName);

function now() { return process.hrtime.bigint(); }
function ms(start) { return Math.round(Number(now() - start) / 1e6); }

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  page.on('response', (r) => {
    if (r.url().includes('/auth') || r.url().includes('/sign-in') || r.url().includes('/login') || r.url().includes('/token')) {
      console.log('  [response]', r.status(), r.request().method(), r.url());
    }
  });

  const tAll = now();
  let t = now();
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  console.log('1. Navigate to /sign-in (domcontentloaded):', ms(t), 'ms');

  t = now();
  await page.getByRole('textbox', { name: 'User Name' }).waitFor({ state: 'visible' });
  console.log('2. Sign-in form actually visible/interactive:', ms(t), 'ms');

  const tSubmit = now();
  t = now();
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  console.log('3. Fill username + password:', ms(t), 'ms');

  t = now();
  await page.getByRole('button', { name: 'Sign In' }).click();
  console.log('4. Click Sign In (call returns):', ms(t), 'ms');

  t = now();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  console.log('5. Wait for post-login header icon:', ms(t), 'ms');

  console.log('--- TOTAL (matches our "Login" step measurement):', ms(tAll), 'ms ---');
  console.log('--- "Login submit" only (steps 3+4+5, closer to manual stopwatch timing):', ms(tSubmit), 'ms ---');
  await browser.close();
})();
