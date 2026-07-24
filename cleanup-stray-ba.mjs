import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const rootUser = creds.users.find(u => u.role === 'Root');

async function openPop(page, name) {
  for (let i=0;i<6;i++) {
    const t = name ? page.getByRole('menuitem', {name}) : page.locator('[role="menuitem"]').first();
    if (await t.isVisible().catch(()=>false)) return;
    await page.keyboard.press('Escape').catch(()=>{});
    await page.waitForTimeout(250);
    await page.locator('#dalActionPopOver').click({force:true});
    await page.waitForTimeout(600);
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(rootUser.username);
  await page.locator('input[type="password"]').fill(rootUser.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).first().click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).first().click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  await page.locator('#breadCrumb').getByText('Client List', { exact: true }).first().click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(2200);
  await page.locator('#breadCrumb').getByText('BA List', { exact: true }).first().click({ force: true, timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(600);

  const search = page.locator(".tab-content-active input[id$='-search']").first();
  await search.fill('distributor.user10@test.com');
  await page.waitForTimeout(900);
  const row = page.locator('.tab-content-active tbody tr').filter({ hasText: 'distributor.user10@test.com' }).first();
  const exists = await row.count();
  console.log('Stray BA row found:', exists);
  if (exists) {
    const checkbox = row.locator("input[type='checkbox']").first();
    await checkbox.check();
    await page.waitForTimeout(400);
    await openPop(page, 'Delete');
    await page.getByRole('menuitem', {name:'Delete'}).click({force:true});
    await page.waitForTimeout(900);
    const dialog = page.locator('[role="dialog"], [role="alertdialog"]').first();
    if (await dialog.isVisible({timeout:3000}).catch(()=>false)) {
      await dialog.locator('button.bg-red-600, button:has-text("Delete"), button:has-text("Confirm"), button:has-text("Yes")').first().click({timeout:5000});
    }
    await page.waitForTimeout(1500);
    console.log('Deleted stray BA record.');
  }
  await browser.close();
})();
