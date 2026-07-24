import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Admin');
const testEmail = 'distributor.manager@test.com';

async function openPop(page, name) {
  for (let i = 0; i < 6; i++) {
    const t = page.getByRole('menuitem', { name });
    if (await t.isVisible().catch(() => false)) return;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
    await page.locator('#dalActionPopOver').click({ force: true });
    await page.waitForTimeout(600);
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  // Intercept the REAL Add request in-flight and inject isDeleted:false,
  // preserving all real auth headers the app's own client attaches.
  await page.route('**/api/license-mgt/user', async (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const body = req.postDataJSON();
    body.isDeleted = false;
    console.log('>>> INJECTED REQUEST BODY:', JSON.stringify(body));
    await route.continue({ postData: JSON.stringify(body) });
  });
  page.on('response', async (r) => {
    if (r.url().includes('/api/license-mgt/user') && r.request().method() === 'POST') {
      const b = await r.text().catch(() => '(unreadable)');
      console.log('<<< RES', r.status(), b.slice(0, 400));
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
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(800);

  console.log(`--- Re-adding ${testEmail} with isDeleted:false injected into the real request ---`);
  await openPop(page, 'Add');
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);
  const nameInput = page.locator("input[placeholder$='User Name']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  await nameInput.fill(testEmail);
  await page.waitForTimeout(500);
  await openPop(page, 'Save');
  await page.getByRole('menuitem', { name: 'Save' }).click({ force: true });
  await page.waitForTimeout(2000);

  await browser.close();
})();
