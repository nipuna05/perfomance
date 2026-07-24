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
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'distributor2-home.png'), fullPage: true });
  const bodyText = await page.locator('body').innerText().catch(() => '');
  console.log('Body text:', bodyText.slice(0, 1000));

  const allIds = await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(el => el.id).filter(Boolean));
  console.log('All IDs:', JSON.stringify(allIds.slice(0, 60)));

  // check header BA/distribution selector
  const distBtn = page.locator('#header-action-Distribution');
  console.log('Distribution header button count:', await distBtn.count());
  if (await distBtn.count()) {
    await distBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(__dirname, 'shots', 'distributor2-distribution-menu.png'), fullPage: true });
    const menuText = await page.locator('body').innerText().catch(() => '');
    console.log('After clicking Distribution button, body snippet:', menuText.slice(0, 800));
  }

  await browser.close();
})();
