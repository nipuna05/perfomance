import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users.find(u => u.role === 'Distributor2');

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
  const loggedIn = await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  console.log('Login success:', loggedIn, '| URL:', page.url());
  if (!loggedIn) {
    console.log('Body:', (await page.locator('body').innerText().catch(() => '')).slice(0, 400));
    await browser.close();
    return;
  }
  await page.waitForTimeout(1500);

  const menuEls = await page.locator('[id*="mms-vertical-menu-"]').all();
  const menuInfo = [];
  for (const el of menuEls) {
    const id = await el.getAttribute('id').catch(() => null);
    if (id && /mms-vertical-menu-\d+_/.test(id)) {
      const text = await el.innerText().catch(() => '');
      menuInfo.push({ id, text: text.split('\n')[0] });
    }
  }
  console.log('Menu items:', JSON.stringify(menuInfo));

  // Look specifically for Business Administration entry
  const baMenu = menuInfo.find(m => /business admin/i.test(m.text));
  console.log('BA menu match:', JSON.stringify(baMenu));

  if (baMenu) {
    const mmsIdMatch = baMenu.id.match(/mms-vertical-menu-(\d+)_/);
    const mmsId = mmsIdMatch ? mmsIdMatch[1] : null;
    console.log('Clicking BA menu, mmsId=', mmsId);
    await page.locator(`#${baMenu.id}`).click({ force: true });
    await page.waitForTimeout(1500);
    console.log('URL after BA click:', page.url());
    await page.locator("[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => console.log('no search input appeared'));
    await page.waitForTimeout(800);

    const allIds = await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(el => el.id).filter(Boolean));
    console.log('Element IDs on BA page (relevant):', JSON.stringify(allIds.filter(id => /grid|search|filter|sort|btn|breadCrumb|dal|BA|Business/i.test(id))));

    const bcText = await page.locator('#breadCrumb').innerText().catch(() => '(none)');
    console.log('Breadcrumb text:', bcText.slice(0, 300));

    const popoverTrigger = page.locator('#dalActionPopOver');
    if (await popoverTrigger.count()) {
      await popoverTrigger.click({ force: true });
      await page.waitForTimeout(400);
      const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
      console.log('Action popover items:', JSON.stringify(items));
      await page.keyboard.press('Escape').catch(() => {});
    }

    const rowCountText = await page.locator('body').innerText().then(t => {
      const m = t.match(/(\d+) of (\d+)/);
      return m ? m[0] : null;
    }).catch(() => null);
    console.log('Row count indicator:', rowCountText);
  }

  console.log('\nAPI calls (last 20):', JSON.stringify(apiCalls.slice(-20), null, 2));

  await browser.close();
})();
