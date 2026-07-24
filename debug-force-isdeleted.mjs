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

  // Intercept the users/grid query and force isDeleted: true instead of false
  await page.route('**/api/license-mgt/users/grid', async (route) => {
    const req = route.request();
    const postData = req.postDataJSON();
    if (postData && typeof postData.isDeleted !== 'undefined') {
      postData.isDeleted = true;
      console.log('>>> FORCED REQUEST BODY:', JSON.stringify(postData));
      await route.continue({ postData: JSON.stringify(postData) });
    } else {
      await route.continue();
    }
  });
  page.on('response', async (r) => {
    if (r.url().includes('/api/license-mgt/users/grid')) {
      const body = await r.text().catch(() => '(unreadable)');
      console.log('<<< RESPONSE:', body.slice(0, 1500));
    }
  });

  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('User List', { exact: true }).first().click({ force: true });
  await page.waitForTimeout(2000);

  console.log('Rows visible in UI (with isDeleted forced true on the request):', await page.locator('.tab-content-active tbody tr').allTextContents());

  await browser.close();
})();
