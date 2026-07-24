import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor');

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
  console.log('Landing grid ids:', JSON.stringify((await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(e=>e.id))).filter(i=>/Grid_1-search/.test(i))));

  const firstRow = page.locator('.tab-content-active tbody tr').first();
  const rowCount = await page.locator('.tab-content-active tbody tr').count();
  console.log('Distributor List row count:', rowCount);
  if (rowCount === 0) { console.log('No rows to click into'); await browser.close(); return; }
  await firstRow.click();
  await page.waitForTimeout(1800);
  let bc = await page.locator('#breadCrumb').innerText().catch(() => '(err)');
  console.log('After clicking own distributor row, breadcrumb:', bc.replace(/\n+/g,' > ').slice(0,300));
  console.log('URL:', page.url());

  const partnerTab = page.locator('#breadCrumb').getByText('Partner List', { exact: true }).last();
  console.log('Partner List tab present:', await partnerTab.count());
  if (await partnerTab.count()) {
    await partnerTab.click({ force: true });
    await page.waitForTimeout(1800);
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
    const pRowCount = await page.locator('.tab-content-active tbody tr').count();
    console.log('Partner List row count:', pRowCount);
    if (pRowCount > 0) {
      await page.locator('.tab-content-active tbody tr').first().click();
      await page.waitForTimeout(1800);
      bc = await page.locator('#breadCrumb').innerText().catch(() => '(err)');
      console.log('After partner row click, breadcrumb:', bc.replace(/\n+/g,' > ').slice(0,300));
      const clientTab = page.locator('#breadCrumb').getByText('Client List', { exact: true }).last();
      console.log('Client List tab present:', await clientTab.count());
      if (await clientTab.count()) {
        await clientTab.click({ force: true });
        await page.waitForTimeout(1800);
        await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
        const cRowCount = await page.locator('.tab-content-active tbody tr').count();
        console.log('Client List row count:', cRowCount);
        if (cRowCount > 0) {
          await page.locator('.tab-content-active tbody tr').first().click();
          await page.waitForTimeout(1800);
          bc = await page.locator('#breadCrumb').innerText().catch(() => '(err)');
          console.log('After client row click, breadcrumb:', bc.replace(/\n+/g,' > ').slice(0,300));
          const baTab = page.locator('#breadCrumb').getByText('BA List', { exact: true }).last();
          console.log('BA List tab present:', await baTab.count());
          if (await baTab.count()) {
            await baTab.click({ force: true });
            await page.waitForTimeout(1800);
            await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(()=>{});
            console.log('URL at BA List (distributor):', page.url());
            const popover = page.locator('#dalActionPopOver');
            if (await popover.count()) {
              await popover.click({ force: true });
              await page.waitForTimeout(400);
              const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
              console.log('BA List action popover items (as Distributor):', JSON.stringify(items));
            }
          }
        }
      }
    }
  }

  await browser.close();
})();
