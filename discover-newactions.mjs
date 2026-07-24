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

  // Group by select
  const groupBySelect = page.locator(".tab-content-active [id$='-select-group-by']").first();
  console.log('Group-by select count:', await groupBySelect.count());
  const groupOptions = await groupBySelect.locator('option').allTextContents().catch(() => []);
  console.log('Group-by options:', JSON.stringify(groupOptions));

  // Pagination — with 119 rows there should be multiple pages at default page size
  const nextBtn = page.locator(".tab-content-active [id$='-btn-nav-next']").first();
  console.log('Next-page button count:', await nextBtn.count());
  const pageInput = page.locator(".tab-content-active [id$='-input-goto-page']").first();
  console.log('Goto-page input count:', await pageInput.count());

  // Edit — click a row, see what appears
  await page.locator('.tab-content-active tbody tr').first().click();
  await page.waitForTimeout(1500);
  const bc = await page.locator('#breadCrumb').innerText().catch(() => '');
  console.log('Breadcrumb after row click (edit context):', bc.replace(/\n+/g,' > ').slice(-200));
  const editableInputs = await page.locator(".tab-content-active input:not([disabled])").count();
  console.log('Editable (non-disabled) inputs on Details tab:', editableInputs);

  await browser.close();
})();
