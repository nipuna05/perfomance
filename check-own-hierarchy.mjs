import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));

async function checkRole(browser, roleName) {
  const user = creds.users.find(u => u.role === roleName);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  console.log(`\n=== ${roleName} (${user.username}) ===`);
  try {
    await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
    await page.locator('input[type="password"]').fill(user.password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
    await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(800);
    const gridId = await page.locator("input[id$='-search']").first().getAttribute('id');
    const rowCount = await page.locator('.tab-content-active tbody tr').count();
    console.log('Landing grid:', gridId, '| rows:', rowCount);
    if (rowCount === 0) { console.log('No rows -> cannot drill further'); return; }

    await page.locator('.tab-content-active tbody tr').first().click();
    await page.waitForTimeout(1800);
    const bc = await page.locator('#breadCrumb').innerText().catch(() => '');
    const tabs = [...new Set((await page.locator('#breadCrumb').locator('span,div').allTextContents().catch(()=>[])))].filter(t => t.length < 30);
    console.log('Tabs available after drilling into own row:', JSON.stringify(tabs));

    for (const nextTab of ['Distributor List', 'Partner List', 'Client List', 'User List', 'BA List']) {
      const tabLoc = page.locator('#breadCrumb').getByText(nextTab, { exact: true }).last();
      if (await tabLoc.count()) {
        await tabLoc.click({ force: true });
        await page.waitForTimeout(1500);
        await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 8000 }).catch(()=>{});
        const rc = await page.locator('.tab-content-active tbody tr').count().catch(()=>0);
        console.log(`  -> ${nextTab}: ${rc} row(s)`);
        if (nextTab === 'User List' || nextTab === 'BA List') continue;
        if (rc === 0) break;
        await page.locator('.tab-content-active tbody tr').first().click();
        await page.waitForTimeout(1500);
      }
    }
  } catch (e) {
    console.log('ERROR:', e.message);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const role of ['Admin', 'Distributor', 'Partner', 'Client']) {
    await checkRole(browser, role);
  }
  await browser.close();
})();
