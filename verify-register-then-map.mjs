import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const adminUser = creds.users.find(u => u.role === 'Admin');
const testEmail = `automationregisterverify${Date.now()}@test.com`;
const testPassword = 'Automation@Test123';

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
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });

  console.log('--- Step 1: register brand-new account:', testEmail, '---');
  const regResult = await page.evaluate(async ({ email, password }) => {
    const res = await fetch('https://hrm2-apidemo2-it.h2software.nl/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return { status: res.status, text: await res.text().catch(() => '') };
  }, { email: testEmail, password: testPassword });
  console.log('Register result:', regResult.status, regResult.text);
  if (regResult.status !== 200) {
    console.log('Registration failed, aborting.');
    await browser.close();
    process.exit(1);
  }

  console.log('\n--- Step 2: log in as admin, map the new account into canonical Admin User List ---');
  page.on('response', async (r) => {
    if (r.url().includes('/api/license-mgt/user') && r.request().method() === 'POST') {
      const b = await r.text().catch(() => '(unreadable)');
      console.log('<<< MAP RESULT', r.status(), b.slice(0, 300));
    }
  });

  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(adminUser.username);
  await page.locator('input[type="password"]').fill(adminUser.password);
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

  console.log('\n--- Step 3: cleanup - delete the mapping (safe: this exact email is never reused) ---');
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1800);
  await page.locator('#breadCrumb').getByText('User List', { exact: true }).first().click({ force: true });
  await page.waitForTimeout(1800);
  const search = page.locator(".tab-content-active input[id$='-search']").first();
  await search.waitFor({ state: 'visible', timeout: 10000 });
  await search.fill(testEmail);
  await page.waitForTimeout(900);
  const row = page.locator('.tab-content-active tbody tr').filter({ hasText: testEmail }).first();
  await row.waitFor({ state: 'visible', timeout: 8000 });
  await row.locator("input[type='checkbox']").first().check();
  await page.waitForTimeout(400);
  await openPop(page, 'Delete');
  await page.getByRole('menuitem', { name: 'Delete' }).click({ force: true });
  await page.waitForTimeout(900);
  const dialog = page.locator('[role="dialog"], [role="alertdialog"]').first();
  if (await dialog.isVisible({ timeout: 3000 }).catch(() => false)) {
    await dialog.locator('button.bg-red-600, button:has-text("Delete"), button:has-text("Confirm"), button:has-text("Yes")').first().click({ timeout: 5000 });
  }
  await page.waitForTimeout(2000);

  await browser.close();
})();
