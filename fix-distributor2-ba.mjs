import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const rootUser = creds.users.find(u => u.role === 'Root');
const targetEmail = 'distributor.user10@test.com';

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
  page.on('response', async (r) => {
    if (r.url().includes('businessAdministration') && ['POST','PUT'].includes(r.request().method())) {
      const body = await r.text().catch(() => '(unreadable)');
      console.log('>>>', r.status(), r.request().method(), r.url(), '\n    body:', body.slice(0, 400));
    }
  });
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(rootUser.username);
  await page.locator('input[type="password"]').fill(rootUser.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  // drill: own row -> Distributor List -> row -> Partner List -> row -> Client List -> row -> BA List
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

  console.log('At BA List, rows:', await page.locator('.tab-content-active tbody tr').count());

  await openPop(page, 'Add');
  await page.getByRole('menuitem', {name:'Add'}).click({force:true});
  await page.waitForTimeout(1000);
  const nameInput = page.locator("input[placeholder$='UserAccount']").first();
  await nameInput.waitFor({state:'visible', timeout: 10000});
  let stillDisabled = true;
  for (let i=0;i<6 && stillDisabled;i++) { stillDisabled = await nameInput.isDisabled().catch(()=>true); if (stillDisabled) await page.waitForTimeout(300); }
  console.log('Name input disabled:', stillDisabled);
  await nameInput.fill(targetEmail);
  await page.waitForTimeout(500);
  await openPop(page, 'Save');
  await page.getByRole('menuitem', {name:'Save'}).click({force:true});
  console.log('--- Save clicked ---');
  await page.waitForTimeout(3000);

  await browser.close();
})();
