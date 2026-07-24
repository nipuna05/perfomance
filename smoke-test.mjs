import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const user = creds.users[0]; // Root

const shotDir = path.join(__dirname, 'shots');
fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  console.log('--- Navigating to sign-in ---');
  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.screenshot({ path: path.join(shotDir, '01-signin.png') });

  console.log('--- Filling login form ---');
  await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();

  const loggedIn = await page.locator('#header-action-user > div > div > svg')
    .waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  console.log('Logged in (profile icon visible):', loggedIn);
  console.log('URL after login:', page.url());
  await page.screenshot({ path: path.join(shotDir, '02-after-login.png') });

  // Try to find and open License Management in the side menu
  console.log('--- Looking for side menu items ---');
  await page.waitForTimeout(1500);
  const menuTexts = await page.locator('[id*="mms-vertical-menu"]').allTextContents().catch(() => []);
  console.log('Menu item texts found:', JSON.stringify(menuTexts.slice(0, 40)));

  const apiCalls = [];
  page.on('response', (r) => {
    if (r.url().includes('/api/')) apiCalls.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });

  const lmUrl = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;
  console.log('--- Trying direct navigation to License_Management route ---');
  const t0 = Date.now();
  await page.goto(lmUrl, { waitUntil: 'domcontentloaded' });
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => console.log('search input did not appear within 20s'));
  console.log('Direct nav elapsed ms (until search visible or timeout):', Date.now() - t0);
  console.log('URL:', page.url());
  await page.screenshot({ path: path.join(shotDir, '03-license-mgmt.png') });
  console.log('API calls seen:', JSON.stringify(apiCalls, null, 2));

  const breadcrumbExists = await page.locator('#breadCrumb').count();
  console.log('#breadCrumb count:', breadcrumbExists);
  if (breadcrumbExists) {
    const bcText = await page.locator('#breadCrumb').innerText().catch(() => '(err)');
    console.log('Breadcrumb text:', bcText.slice(0, 500));
  }

  const searchInputs = await page.locator("input[id$='-search']").count();
  console.log('Search input count:', searchInputs);
  const filterBtn = await page.locator('#pg-btn-filter').count();
  console.log('#pg-btn-filter count:', filterBtn);
  const sortBtn = await page.locator('#pg-btn-sort').count();
  console.log('#pg-btn-sort count:', sortBtn);
  const columnHeaders = await page.locator('.column-header:not(.fixed)').count();
  console.log('.column-header count:', columnHeaders);
  const actionPopover = await page.locator('#dalActionPopOver').count();
  console.log('#dalActionPopOver count:', actionPopover);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  console.log('Body text length:', bodyText.length, 'snippet:', bodyText.slice(0, 300).replace(/\n+/g, ' | '));

  // Deep DOM inspection: all element ids on page, and breadcrumb tab labels
  const allIds = await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map(el => el.id).filter(Boolean));
  console.log('All element IDs on page (first 80):', JSON.stringify(allIds.slice(0, 80)));

  const tabBarTexts = await page.locator('#breadCrumb').locator('div').allTextContents().catch(() => []);
  console.log('Breadcrumb div texts (first 30):', JSON.stringify([...new Set(tabBarTexts)].slice(0, 30)));

  // Try clicking Filter by text
  const filterByText = page.locator('button, div[role="button"]').filter({ hasText: /^Filter$/ }).first();
  const filterByTextCount = await filterByText.count();
  console.log('Filter-by-text element count:', filterByTextCount);

  // Try other tabs: Distributor List / Partner List / Client List / License List
  for (const tabName of ['User List', 'Distributor List', 'Partner List', 'Client List', 'License List']) {
    const tab = page.locator('#breadCrumb').getByText(tabName, { exact: true }).last();
    const exists = await tab.count();
    console.log(`Tab "${tabName}" exists:`, exists);
  }

  await context.storageState({ path: path.join(shotDir, 'root-storage-state.json') });
  await browser.close();
  console.log('--- DONE ---');
})().catch((e) => {
  console.error('SMOKE TEST FAILED:', e);
  process.exit(1);
});
