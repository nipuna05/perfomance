import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Root');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.on('response', async (r) => {
    if (r.url().includes('businessAdministration') && r.request().method() !== 'GET') {
      const body = await r.text().catch(() => '(unreadable)');
      console.log('>>>', r.status(), r.request().method(), r.url(), '\n    body:', body.slice(0, 400));
    }
  });

  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });

  // Full click-through drill-down (fresh, reliable scoping)
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('Client List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('BA List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(800);

  const rowsBefore = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
  console.log('BA List rows BEFORE add (fresh click-through):', JSON.stringify(rowsBefore));

  // Attempt Add with a clean, clearly-generic test email (not tied to any real role account)
  const testEmail = `qa.perftest.${Date.now()}@example-test.com`;
  console.log('Attempting Add BA with test email:', testEmail);

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);
  const nameInput = page.locator("input[placeholder$='UserAccount'], input[placeholder='BA UserAccount']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  await nameInput.fill(testEmail);
  await page.waitForTimeout(500);

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  const saveItem = page.getByRole('menuitem', { name: 'Save' });
  if (await saveItem.isVisible({ timeout: 3000 }).catch(() => false)) {
    await saveItem.click({ force: true });
  } else {
    console.log('Save menuitem not visible after reopening popover');
  }
  await page.waitForTimeout(2500);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  console.log('Body text after save attempt:', bodyText.slice(0, 600));
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-clean-test-result.png'), fullPage: true });

  await browser.close();
})();
