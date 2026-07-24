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
  const apiCalls = [];
  page.on('response', (r) => { if (r.url().includes('/api/')) apiCalls.push(`${r.status()} ${r.request().method()} ${r.url()}`); });

  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1000);
  await page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1000);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1000);
  await page.locator('#breadCrumb').getByText('Partner List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1000);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1000);
  await page.locator('#breadCrumb').getByText('Client List', { exact: true }).last().click({ force: true });
  await page.waitForTimeout(1000);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1200);

  // Now at Client Details level, click BA List tab
  const baTab = page.locator('#breadCrumb').getByText('BA List', { exact: true }).last();
  console.log('BA List tab count:', await baTab.count());
  await baTab.click({ force: true });
  await page.waitForTimeout(1200);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => console.log('no search input on BA List'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-list.png'), fullPage: true });

  const allIds = await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(el => el.id).filter(Boolean));
  console.log('IDs on BA List (grid-related):', JSON.stringify(allIds.filter(id => /grid|search|filter|sort|btn|dal|BA|page-size/i.test(id))));

  const rowCountText = await page.locator('body').innerText().then(t => {
    const m = t.match(/(\d+) of (\d+)/);
    return m ? m[0] : null;
  }).catch(() => null);
  console.log('BA List row count:', rowCountText);

  const popoverTrigger = page.locator('#dalActionPopOver');
  if (await popoverTrigger.count()) {
    await popoverTrigger.click({ force: true });
    await page.waitForTimeout(400);
    const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
    console.log('BA List action popover items:', JSON.stringify(items));

    if (items.some(i => /add/i.test(i))) {
      await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(__dirname, 'shots', 'ba-add-form.png'), fullPage: true });
      const inputs = await page.locator('.tab-content-active input, [role="dialog"] input').all();
      console.log(`Found ${inputs.length} input(s) in BA Add form`);
      for (const inp of inputs) {
        const id = await inp.getAttribute('id').catch(() => null);
        const placeholder = await inp.getAttribute('placeholder').catch(() => null);
        const disabled = await inp.getAttribute('disabled').catch(() => null);
        const type = await inp.getAttribute('type').catch(() => null);
        console.log(JSON.stringify({ id, placeholder, disabled, type }));
      }
      const selects = await page.locator('.tab-content-active select, [role="dialog"] select').all();
      console.log(`Found ${selects.length} select(s) in BA Add form`);
      for (const sel of selects) {
        const id = await sel.getAttribute('id').catch(() => null);
        console.log('select id:', id);
      }
    }
  } else {
    console.log('No dalActionPopOver on BA List page');
  }

  console.log('Recent API calls:', JSON.stringify(apiCalls.slice(-15), null, 2));

  await browser.close();
})();
