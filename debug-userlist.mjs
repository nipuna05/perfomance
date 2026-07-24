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
  page.on('response', async (r) => {
    if ((r.url().includes('/api/') && r.request().method() !== 'GET')) {
      const body = await r.text().catch(() => '(unreadable)');
      console.log('>>>', r.status(), r.request().method(), r.url(), '\n    body:', body.slice(0, 300));
    }
  });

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

  // Now at Admin Details level - click User List tab
  const userListTab = page.locator('#breadCrumb').getByText('User List', { exact: true }).last();
  console.log('User List tab count:', await userListTab.count());
  await userListTab.click({ force: true });
  await page.waitForTimeout(1800);
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => console.log('no search on User List'));
  await page.waitForTimeout(800);

  const allIds = await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(el => el.id).filter(Boolean));
  console.log('IDs on User List:', JSON.stringify(allIds.filter(id => /grid|search|dal/i.test(id))));

  const rows = await page.locator('.tab-content-active tbody tr').allTextContents().catch(() => []);
  console.log('User List rows:', JSON.stringify(rows));

  await page.locator('#dalActionPopOver').click({ force: true });
  await page.waitForTimeout(500);
  const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  console.log('User List action popover items:', JSON.stringify(items));

  if (items.some(i => /add/i.test(i))) {
    await page.getByRole('menuitem', { name: 'Add' }).click({ force: true });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(__dirname, 'shots', 'userlist-add-form.png'), fullPage: true });
    const inputs = await page.locator('.tab-content-active input, [role="dialog"] input').all();
    console.log(`Found ${inputs.length} input(s) in User Add form`);
    for (const inp of inputs) {
      const id = await inp.getAttribute('id').catch(() => null);
      const placeholder = await inp.getAttribute('placeholder').catch(() => null);
      const disabled = await inp.getAttribute('disabled').catch(() => null);
      console.log(JSON.stringify({ id, placeholder, disabled }));
    }
  }

  await browser.close();
})();
