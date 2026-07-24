import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));

(async () => {
  const browser = await chromium.launch({ headless: true });

  for (const user of creds.users) {
    console.log(`\n=========== ${user.role} (${user.username}) ===========`);
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    try {
      await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
      await page.locator('input[type="password"]').fill(user.password);
      await page.getByRole('button', { name: 'Sign In' }).click();
      const loggedIn = await page.locator('#header-action-user > div > div > svg')
        .waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
      console.log('Login success:', loggedIn, '| URL:', page.url());
      if (!loggedIn) {
        const errText = await page.locator('body').innerText().catch(() => '');
        console.log('Possible error text snippet:', errText.slice(0, 300));
        continue;
      }
      await page.waitForTimeout(1500);

      // Top-level menu items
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

      // Try License Management specifically
      const lmUrl = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;
      await page.goto(lmUrl, { waitUntil: 'domcontentloaded' });
      await page.locator("[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(500);
      const gridSearchId = await page.locator("[id$='-search']").first().getAttribute('id').catch(() => null);
      const rowCountText = await page.locator('body').innerText().then(t => {
        const m = t.match(/(\d+) of (\d+)/);
        return m ? m[0] : null;
      }).catch(() => null);
      console.log('License_Management reachable, grid search id:', gridSearchId, '| row count indicator:', rowCountText);

      // Any access-denied indication?
      const bodySnippet = await page.locator('body').innerText().then(t => t.slice(0, 200)).catch(() => '');
      console.log('Body snippet:', bodySnippet.replace(/\n+/g, ' | '));

    } catch (e) {
      console.log('ERROR for', user.role, ':', e.message);
    } finally {
      await context.close();
    }
  }

  await browser.close();
})();
