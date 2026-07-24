import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor2');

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
  console.log('Rows:', await page.locator('.tab-content-active tbody tr').count());
  await checkPerm(page, 'Distributor List (top)');

  const rowCount = await page.locator('.tab-content-active tbody tr').count();
  if (rowCount === 0) { console.log('No own row to drill into.'); await browser.close(); return; }

  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(3000);
  console.log('=== Distributor Details (own row) ===');
  console.log('Breadcrumb:', (await page.locator('#breadCrumb').innerText()).replace(/\n+/g,' > ').slice(-200));
  await checkPerm(page, 'Distributor Details');

  const userListTab = page.locator('#breadCrumb').getByText('User List', { exact: true }).first();
  if (await userListTab.count()) {
    await userListTab.click({ force: true, timeout: 8000 });
    await page.waitForTimeout(2500);
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
    console.log('=== Own User List ===');
    await checkPerm(page, 'User List');
  }

  const partnerTab = page.locator('#breadCrumb').getByText('Partner List', { exact: true }).first();
  console.log('Partner List tab present:', await partnerTab.count());
  if (await partnerTab.count()) {
    await partnerTab.click({ force: true, timeout: 8000 });
    await page.waitForTimeout(2500);
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
    console.log('=== Own Partner List ===');
    const pRows = await page.locator('.tab-content-active tbody tr').count();
    console.log('Partner rows:', pRows);
    await checkPerm(page, 'Partner List (top)');

    if (pRows > 0) {
      await page.locator('.tab-content-active tbody tr').first().click();
      await page.waitForTimeout(3000);
      console.log('  === Partner Details (own first partner) ===');
      const bcText = await page.locator('#breadCrumb').innerText();
      console.log('  Breadcrumb:', bcText.replace(/\n+/g, ' > ').slice(-200));
      await checkPerm(page, 'Partner Details');

      const clientTab = page.locator('#breadCrumb').getByText('Client List', { exact: true }).first();
      if (await clientTab.count()) {
        await clientTab.click({ force: true, timeout: 8000 });
        await page.waitForTimeout(2500);
        await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
        const cRows = await page.locator('.tab-content-active tbody tr').count();
        console.log('  === Partner > Client List ===  rows:', cRows);
        await checkPerm(page, 'Partner > Client List');

        if (cRows > 0) {
          await page.locator('.tab-content-active tbody tr').first().click();
          await page.waitForTimeout(3000);
          const baTab = page.locator('#breadCrumb').getByText('BA List', { exact: true }).first();
          if (await baTab.count()) {
            await baTab.click({ force: true, timeout: 8000 });
            await page.waitForTimeout(2500);
            await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
            console.log('    === Client > BA List ===  rows:', await page.locator('.tab-content-active tbody tr').count());
            await checkPerm(page, 'Client > BA List');
          }
        }
      }
    }
  }

  await browser.close();
})();
