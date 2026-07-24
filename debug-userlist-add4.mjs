import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Root');

async function openActionPopover(page, expectedItemName) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const target = expectedItemName ? page.getByRole('menuitem', { name: expectedItemName }) : page.locator('[role="menuitem"]').first();
    if (await target.isVisible().catch(() => false)) return true;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
    await page.locator('#dalActionPopOver').click({ timeout: 5000, force: true });
    await page.waitForTimeout(600);
  }
  return false;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.on('response', async (r) => {
    if (r.url().includes('/api/') && ['POST','PUT','PATCH'].includes(r.request().method())) {
      const body = await r.text().catch(() => '(unreadable)');
      console.log('>>>', r.status(), r.request().method(), r.url(), '\n    body:', body.slice(0, 400));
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
  await page.locator('#breadCrumb').getByText('User List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(800);

  await openActionPopover(page, 'Add');
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);

  const nameInput = page.locator("input[placeholder$='User Name']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  const testEmail = `service.${Date.now()}@hrmforce.com`;
  await nameInput.fill(testEmail);
  await page.waitForTimeout(500);

  await openActionPopover(page, 'Save');
  await page.getByRole('menuitem', { name: 'Save' }).click({ force: true });
  console.log('--- clicked Save, watching for 4s ---');
  await page.waitForTimeout(4000);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  console.log('Full body text after save:', bodyText.slice(0, 1200));
  await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-add-final-state.png'), fullPage: true });

  await browser.close();
})();
