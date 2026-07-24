import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2500);

  const matches = page.locator('#breadCrumb').getByText('Partner List', { exact: true });
  const count = await matches.count();
  console.log('Match count for "Partner List":', count);
  for (let i = 0; i < count; i++) {
    const el = matches.nth(i);
    const visible = await el.isVisible().catch(() => 'ERR');
    const box = await el.boundingBox().catch(() => null);
    console.log(`  [${i}] visible=${visible} box=${JSON.stringify(box)}`);
  }

  // try clicking .first() instead
  await matches.first().click({ force: true, timeout: 5000 }).then(() => console.log('first() click OK')).catch(e => console.log('first() click FAILED:', e.message));
  await page.waitForTimeout(1500);
  const gridVisible = await page.locator("input[id$='-search']").first().isVisible({timeout: 5000}).catch(()=>false);
  console.log('Grid visible after first() click:', gridVisible);

  await browser.close();
})();
