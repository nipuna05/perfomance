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

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
  await page.waitForTimeout(1000);
  const nameInput = page.locator("input[placeholder$='UserAccount'], input[placeholder='BA UserAccount']").first();
  await nameInput.waitFor({ state: 'visible', timeout: 10000 });
  await nameInput.fill(`qa.perftest.${Date.now()}@example-test.com`);
  await page.waitForTimeout(500);

  console.log('dalActionPopOver count:', await page.locator('#dalActionPopOver').count());
  const box = await page.locator('#dalActionPopOver').boundingBox().catch(() => null);
  console.log('dalActionPopOver boundingBox:', JSON.stringify(box));

  // Try a normal (non-force) click with proper mouse move
  await page.locator('#dalActionPopOver').hover();
  await page.waitForTimeout(200);
  await page.mouse.click(box.x + box.width/2, box.y + box.height/2);
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-actions-mouseclick.png'), fullPage: true });

  // dump full DOM text of any newly-appeared floating panel/portal elements
  const portalTexts = await page.evaluate(() => {
    const results = [];
    document.querySelectorAll('body > div').forEach(div => {
      const text = div.innerText?.trim();
      if (text && text.length < 200) results.push(text);
    });
    return results;
  });
  console.log('Body-level portal div texts:', JSON.stringify(portalTexts));

  const anyMenuLike = await page.locator('[class*="menu"], [class*="popover"], [class*="dropdown"]').allTextContents().catch(() => []);
  console.log('Menu-like class texts:', JSON.stringify(anyMenuLike.filter(t => t.trim().length > 0 && t.length < 100)));

  await browser.close();
})();
