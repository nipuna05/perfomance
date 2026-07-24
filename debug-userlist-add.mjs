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

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-add-before-save.png'), fullPage: true });

  const nameInput = page.locator("input[placeholder$='User Name']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  await nameInput.fill('service@hrmforce.com');
  await page.waitForTimeout(500);

  console.log('Breadcrumb before save:', (await page.locator('#breadCrumb').innerText().catch(() => '')).replace(/\n+/g,' > ').slice(0,300));

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  const menuItems = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  console.log('Menu items after fill + reopen popover:', JSON.stringify(menuItems));
  await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-add-popover-open.png'), fullPage: true });

  if (menuItems.some(i => /save/i.test(i))) {
    await page.getByRole('menuitem', { name: 'Save' }).click({ force: true });
    await page.waitForTimeout(1500);
    console.log('Breadcrumb after save:', (await page.locator('#breadCrumb').innerText().catch(() => '')).replace(/\n+/g,' > ').slice(0,300));
    await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-after-save.png'), fullPage: true });

    const userListTab = page.locator('#breadCrumb').getByText('User List', { exact: true }).last();
    if (await userListTab.isVisible({timeout:5000}).catch(()=>false)) {
      await userListTab.click({ force: true });
      await page.waitForTimeout(1200);
    }
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>console.log('grid not ready after save'));
    const search = page.locator(".tab-content-active input[id$='-search']").first();
    await search.fill('service@hrmforce.com');
    await page.waitForTimeout(1000);
    const rows = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
    console.log('Rows matching service@hrmforce.com:', JSON.stringify(rows));
  } else {
    console.log('No Save menu item found');
  }

  await browser.close();
})();
