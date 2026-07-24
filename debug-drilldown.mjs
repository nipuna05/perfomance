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

  // Click first row in Admin List
  const firstRow = page.locator('.tab-content-active tbody tr').first();
  await firstRow.click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'drill-1-admin-details.png'), fullPage: true });
  let bc = await page.locator('#breadCrumb').innerText().catch(() => '');
  console.log('--- After clicking Admin row ---');
  console.log('Breadcrumb:', bc.replace(/\n+/g, ' > '));

  // find tabs available now
  let tabTexts = await page.locator('#breadCrumb').locator('span, div').allTextContents().catch(() => []);
  console.log('Tab-ish texts (unique, short):', JSON.stringify([...new Set(tabTexts)].filter(t => t.length < 40)));

  // Try clicking "Distributor List" tab if present
  const distTab = page.locator('#breadCrumb').getByText('Distributor List', { exact: true }).last();
  if (await distTab.count()) {
    await distTab.click({ force: true });
    await page.waitForTimeout(1000);
    await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    console.log('--- Clicked Distributor List tab ---');
    const distRow = page.locator('.tab-content-active tbody tr').first();
    if (await distRow.count()) {
      await distRow.click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(__dirname, 'shots', 'drill-2-distributor-details.png'), fullPage: true });
      bc = await page.locator('#breadCrumb').innerText().catch(() => '');
      console.log('Breadcrumb after distributor row click:', bc.replace(/\n+/g, ' > '));
      tabTexts = await page.locator('#breadCrumb').locator('span, div').allTextContents().catch(() => []);
      console.log('Tab-ish texts:', JSON.stringify([...new Set(tabTexts)].filter(t => t.length < 40)));

      const partnerTab = page.locator('#breadCrumb').getByText('Partner List', { exact: true }).last();
      if (await partnerTab.count()) {
        await partnerTab.click({ force: true });
        await page.waitForTimeout(1000);
        await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        const partnerRow = page.locator('.tab-content-active tbody tr').first();
        if (await partnerRow.count()) {
          await partnerRow.click();
          await page.waitForTimeout(1200);
          await page.screenshot({ path: path.join(__dirname, 'shots', 'drill-3-partner-details.png'), fullPage: true });
          bc = await page.locator('#breadCrumb').innerText().catch(() => '');
          console.log('Breadcrumb after partner row click:', bc.replace(/\n+/g, ' > '));
          tabTexts = await page.locator('#breadCrumb').locator('span, div').allTextContents().catch(() => []);
          console.log('Tab-ish texts:', JSON.stringify([...new Set(tabTexts)].filter(t => t.length < 40)));

          const clientTab = page.locator('#breadCrumb').getByText('Client List', { exact: true }).last();
          if (await clientTab.count()) {
            await clientTab.click({ force: true });
            await page.waitForTimeout(1000);
            await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
            const clientRow = page.locator('.tab-content-active tbody tr').first();
            if (await clientRow.count()) {
              await clientRow.click();
              await page.waitForTimeout(1200);
              await page.screenshot({ path: path.join(__dirname, 'shots', 'drill-4-client-details.png'), fullPage: true });
              bc = await page.locator('#breadCrumb').innerText().catch(() => '');
              console.log('Breadcrumb after CLIENT row click:', bc.replace(/\n+/g, ' > '));
              tabTexts = await page.locator('#breadCrumb').locator('span, div').allTextContents().catch(() => []);
              console.log('Tab-ish texts (client details level):', JSON.stringify([...new Set(tabTexts)].filter(t => t.length < 60)));
              const bodyText = await page.locator('body').innerText().catch(() => '');
              console.log('Body text snippet at client details:', bodyText.slice(0, 600));
            } else {
              console.log('No client rows found to click');
            }
          } else {
            console.log('No Client List tab found');
          }
        }
      }
    }
  }

  await browser.close();
})();
