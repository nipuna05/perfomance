import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const targetRole = process.argv[2] || 'Root';
const user = creds.users.find(u => u.role === targetRole);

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
  await page.locator("[id$='-search']").first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  await page.locator('#dalActionPopOver').click();
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: 'Add' }).click();
  await page.waitForTimeout(1000);

  const inputs = await page.locator('.tab-content-active input, [role="dialog"] input').all();
  console.log(`Found ${inputs.length} input(s) in Add form`);
  for (const inp of inputs) {
    const id = await inp.getAttribute('id').catch(() => null);
    const name = await inp.getAttribute('name').catch(() => null);
    const placeholder = await inp.getAttribute('placeholder').catch(() => null);
    const readonly = await inp.getAttribute('readonly').catch(() => null);
    const required = await inp.getAttribute('required').catch(() => null);
    console.log(JSON.stringify({ id, name, placeholder, readonly, required }));
  }
  await page.screenshot({ path: path.join(__dirname, 'shots', `add-form-${targetRole}.png`), fullPage: true });

  // try Cancel to not leave form open
  const cancelBtn = page.locator('button:has-text("Cancel")').first();
  if (await cancelBtn.count()) await cancelBtn.click().catch(() => {});

  await browser.close();
})();
