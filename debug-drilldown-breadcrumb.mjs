import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const LM_URL = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;

const ROLES_TO_CHECK = ['Distributor', 'Partner', 'Client'];

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const roleName of ROLES_TO_CHECK) {
    const user = creds.users.find((u) => u.role === roleName);
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    console.log(`\n===== ${roleName} (${user.username}) =====`);
    try {
      await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
      await page.locator('input[type="password"]').fill(user.password);
      await page.getByRole('button', { name: 'Sign In' }).click();
      await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
      await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
      await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForTimeout(1000);

      const rowCount = await page.locator('.tab-content-active tbody tr').count();
      console.log('Row count on landing list:', rowCount);
      const firstRowText = await page.locator('.tab-content-active tbody tr').first().textContent().catch(() => '(none)');
      console.log('First row text:', firstRowText);

      await page.locator('.tab-content-active tbody tr').first().click();
      await page.waitForTimeout(3000);

      const crumbTexts = await page.locator('#breadCrumb').allTextContents().catch(() => ['(breadcrumb not found)']);
      console.log('Breadcrumb full text:', JSON.stringify(crumbTexts));

      const crumbItems = await page.locator('#breadCrumb *').allTextContents().catch(() => []);
      console.log('Breadcrumb item texts:', JSON.stringify(crumbItems.filter(Boolean)));
    } catch (e) {
      console.log('ERROR:', e.message);
    } finally {
      await context.close();
    }
  }
  await browser.close();
})();
