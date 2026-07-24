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

  const nameInput = page.locator("input[placeholder$='User Name']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  const testEmail = `service.${Date.now()}@hrmforce.com`;
  await nameInput.fill(testEmail);
  await page.waitForTimeout(500);

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  await page.getByRole('menuitem', { name: 'Save' }).click({ force: true });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-after-save2.png'), fullPage: true });
  console.log('Breadcrumb after save (2.5s wait):', (await page.locator('#breadCrumb').innerText().catch(() => '')).replace(/\n+/g,' > ').slice(0,400));

  const allBcTexts = await page.locator('#breadCrumb').locator('span, div').allTextContents().catch(() => []);
  const uniqueTexts = [...new Set(allBcTexts)].filter(t => t.length < 30);
  console.log('Unique short breadcrumb texts:', JSON.stringify(uniqueTexts));

  const userListTab = page.locator('#breadCrumb').getByText('User List', { exact: true }).last();
  console.log('User List tab count now:', await userListTab.count());
  await userListTab.click({ force: true, timeout: 5000 }).catch(e => console.log('click err:', e.message));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-after-tabclick.png'), fullPage: true });
  const searchVisible = await page.locator("input[id$='-search']").first().isVisible({timeout: 8000}).catch(()=>false);
  console.log('Search visible after tab click:', searchVisible);
  if (searchVisible) {
    const search = page.locator(".tab-content-active input[id$='-search']").first();
    await search.fill(testEmail);
    await page.waitForTimeout(1000);
    const rows = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
    console.log('Rows matching new email:', JSON.stringify(rows));
  }

  await browser.close();
})();
