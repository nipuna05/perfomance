import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor2');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const apiCalls = [];
  page.on('response', (r) => { if (r.url().includes('/api/')) apiCalls.push(`${r.status()} ${r.request().method()} ${r.url()}`); });

  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1500);

  await page.locator('#header-action-Distribution').click({ force: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'selectba-dropdown.png'), fullPage: true });

  const selectBaBtn = page.locator('text="Select BA"').first();
  console.log('Select BA element count:', await selectBaBtn.count());
  await selectBaBtn.click({ force: true }).catch((e) => console.log('click err', e.message));
  await page.waitForTimeout(1500);
  console.log('URL after Select BA click:', page.url());
  await page.screenshot({ path: path.join(__dirname, 'shots', 'selectba-page.png'), fullPage: true });

  const bodyText = await page.locator('body').innerText().catch(() => '');
  console.log('Body text after Select BA:', bodyText.slice(0, 1500));

  const allIds = await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(el => el.id).filter(Boolean));
  console.log('IDs on Select BA page:', JSON.stringify(allIds.slice(0, 80)));

  console.log('API calls:', JSON.stringify(apiCalls, null, 2));

  await browser.close();
})();
