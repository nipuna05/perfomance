import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));

(async () => {
  const browser = await chromium.launch({ headless: true });

  for (const user of creds.users) {
    console.log(`\n=========== ${user.role} ===========`);
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    try {
      await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
      await page.locator('input[type="password"]').fill(user.password);
      await page.getByRole('button', { name: 'Sign In' }).click();
      await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });

      await page.goto(`${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`, { waitUntil: 'domcontentloaded' });
      await page.locator("[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(800);

      const popoverTrigger = page.locator('#dalActionPopOver');
      const triggerCount = await popoverTrigger.count();
      console.log('dalActionPopOver present:', triggerCount);
      if (triggerCount) {
        await popoverTrigger.click().catch((e) => console.log('click err', e.message));
        await page.waitForTimeout(500);
        const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
        console.log('Popover menu items (no row selected):', JSON.stringify(items));
        // close popover
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(300);

        // select first row checkbox then check popover items again
        const firstCheckbox = page.locator('.tab-content-active tbody tr input[type="checkbox"]').first();
        if (await firstCheckbox.count()) {
          await firstCheckbox.check().catch(() => {});
          await page.waitForTimeout(400);
          await popoverTrigger.click().catch(() => {});
          await page.waitForTimeout(500);
          const items2 = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
          console.log('Popover menu items (1 row selected):', JSON.stringify(items2));
          await page.keyboard.press('Escape').catch(() => {});
          await firstCheckbox.uncheck().catch(() => {});
        }
      }
    } catch (e) {
      console.log('ERROR:', e.message);
    } finally {
      await context.close();
    }
  }
  await browser.close();
})();
