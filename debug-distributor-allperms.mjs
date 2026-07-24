import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor');

async function checkPerm(page, label) {
  await page.waitForTimeout(500);
  for (let i = 0; i < 5; i++) {
    const t = page.locator('[role="menuitem"]').first();
    if (await t.isVisible().catch(() => false)) break;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(200);
    await page.locator('#dalActionPopOver').click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
  }
  const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  console.log(`  ${label}: ${JSON.stringify(items)}`);
  return items;
}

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

  console.log('=== Own landing: Distributor List ===');
  await checkPerm(page, 'Distributor List (top)');

  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  console.log('=== Distributor Details (own row) ===');
  await checkPerm(page, 'Distributor Details');

  for (const tabName of ['User List', 'Partner List', 'License List']) {
    const tab = page.locator('#breadCrumb').getByText(tabName, { exact: true }).first();
    if (await tab.count()) {
      await tab.click({ force: true, timeout: 8000 });
      await page.waitForTimeout(1800);
      await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
      console.log(`=== Own ${tabName} ===`);
      await checkPerm(page, tabName);

      if (tabName === 'Partner List') {
        const rowCount = await page.locator('.tab-content-active tbody tr').count().catch(() => 0);
        console.log(`  (${rowCount} partner rows)`);
        if (rowCount > 0) {
          await page.locator('.tab-content-active tbody tr').first().click();
          await page.waitForTimeout(2200);
          console.log('  === Partner Details (own first partner) ===');
          await checkPerm(page, 'Partner Details');
          for (const subTab of ['User List', 'Client List', 'License List']) {
            const st = page.locator('#breadCrumb').getByText(subTab, { exact: true }).first();
            if (await st.count()) {
              await st.click({ force: true, timeout: 8000 });
              await page.waitForTimeout(1800);
              await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
              console.log(`  === Partner > ${subTab} ===`);
              await checkPerm(page, subTab);
            }
          }
        }
        // navigate back up to distributor-level Partner List for next iteration
        await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
        await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
        await page.waitForTimeout(800);
        await page.locator('.tab-content-active tbody tr').first().click();
        await page.waitForTimeout(2200);
      }
    } else {
      console.log(`=== ${tabName}: not present ===`);
    }
  }

  await browser.close();
})();
