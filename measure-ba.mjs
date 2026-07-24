import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const RUN_LABEL = process.argv[2] || 'before-release-ba';
const RUN_TS = process.argv[3] || String(Date.parse('2026-07-14T00:00:00Z'));

const resultsDir = path.join(__dirname, 'results');
fs.mkdirSync(resultsDir, { recursive: true });

const LM_URL = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;
// Stable direct-jump URL to the (Admin[0] -> Distributor[0] -> Partner[0] -> Client[0]) BA List,
// discovered live: dtsId=468 resolves straight to BA List with no extra clicks needed.
const BA_LIST_DIRECT_URL = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=468`;
// Add-target is the single dedicated "assign-only" account — never a login-capable account
// (Distributor2's own login was used here previously; this app's "Add" appears to re-parent
// the added account, so a login account must never be reused as an Add-target. See project notes.)
const BA_NEW_USER_EMAIL = 'assignperform@gmail.com';

function now() { return process.hrtime.bigint(); }
function msSince(start) { return Number(now() - start) / 1e6; }

async function step(label, fn) {
  const start = now();
  let ok = true, error = null;
  try { await fn(); } catch (e) { ok = false; error = e.message?.slice(0, 300) || String(e); }
  return { label, ms: Math.round(msSince(start)), ok, error };
}

async function waitGridReady(page, timeout = 20000) {
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout });
  await page.waitForTimeout(800); // let row data finish rendering before interacting
}
function activeSearchInput(page) { return page.locator(".tab-content-active input[id$='-search']").first(); }
function activeFilterBtn(page) { return page.locator(".tab-content-active [id$='-btn-filter']").first(); }
function activeColumnHeaders(page) { return page.locator('.tab-content-active .column-header:not(.fixed)'); }
function activePageSizeSelect(page) { return page.locator(".tab-content-active [id$='-select-page-size']").first(); }

// Split: sign-in page load vs "Login" itself (click Sign In -> home loaded) — see measure.mjs.
async function pageLoadSignIn(page) {
  return step('Page Load - Sign In page', async () => {
    await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('textbox', { name: 'User Name' }).waitFor({ state: 'visible' });
  });
}
async function login(page, user) {
  return step('Login', async () => {
    await page.getByRole('textbox', { name: 'User Name' }).fill(user.username);
    await page.locator('input[type="password"]').fill(user.password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.locator('#header-action-user > div > div > svg').waitFor({ state: 'visible', timeout: 20000 });
  });
}

// Tabs to click through after the initial landing-grid row click, per role — each role
// already lands on its own tier's top list, so the remaining hops only cover levels BELOW it.
const DRILL_TABS_BY_ROLE = {
  Root: ['Distributor List', 'Partner List', 'Client List', 'BA List'],
  Admin: ['Distributor List', 'Partner List', 'Client List', 'BA List'],
  Distributor: ['Partner List', 'Client List', 'BA List'],
  Partner: ['Client List', 'BA List'],
  Client: ['BA List'],
};

async function drillDownToBaList(page, roleName) {
  const tabs = DRILL_TABS_BY_ROLE[roleName] || DRILL_TABS_BY_ROLE.Root;
  return step('Navigate to BA List (drill-down to a selected client under this role\'s own org)', async () => {
    await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    await page.locator('.tab-content-active tbody tr').first().click();
    await page.waitForTimeout(1800);
    for (const tabLabel of tabs) {
      await page.locator('#breadCrumb').getByText(tabLabel, { exact: true }).first().click({ force: true });
      await page.waitForTimeout(1800);
      await waitGridReady(page, 10000);
      if (tabLabel !== 'BA List') {
        await page.locator('.tab-content-active tbody tr').first().click();
        await page.waitForTimeout(1800);
      }
    }
  });
}

async function coldLoadBaListDirect(page) {
  return step('Page Load - BA List (direct URL, cold)', async () => {
    await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
  });
}

async function doSearch(page, term) {
  return step(`Search ("${term}")`, async () => {
    await activeSearchInput(page).fill(term);
    await page.waitForTimeout(400);
  });
}
async function clearSearch(page) { await activeSearchInput(page).fill(''); await page.waitForTimeout(300); }

async function doFilter(page, value) {
  return step(`Filter (value="${value}")`, async () => {
    await activeFilterBtn(page).click({ timeout: 5000, force: true });
    await page.waitForTimeout(300);
    const addFilterBtn = page.locator("[id$='-btn-add-filter'], button:has-text('Add filter'), button:has-text('+ Add')").first();
    if (await addFilterBtn.count()) { await addFilterBtn.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(200); }
    const valueInput = page.locator(".space-y-2 input[type='text'], [role='dialog'] input[type='text']").first();
    if (await valueInput.count()) await valueInput.fill(value).catch(() => {});
    const applyBtn = page.locator("button:has-text('Apply')").first();
    if (await applyBtn.count()) await applyBtn.click().catch(() => {});
    await page.waitForTimeout(400);
  });
}
async function clearFilter(page) {
  const clearSelectionBtn = page.locator("button:has-text('Clear Selection')").first();
  if (await clearSelectionBtn.count().catch(() => 0)) { await clearSelectionBtn.click({ force: true }).catch(() => {}); await page.waitForTimeout(300); }
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  const filterBtn = activeFilterBtn(page);
  if (await filterBtn.count().catch(() => 0)) {
    await filterBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
    const clearAllBtn = page.locator("button:has-text('Clear all'), button:has-text('Clear All')").first();
    if (await clearAllBtn.count().catch(() => 0)) { await clearAllBtn.click({ force: true }).catch(() => {}); await page.waitForTimeout(300); }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  }
}

async function doSort(page) {
  return step('Sort (click column header)', async () => {
    await activeColumnHeaders(page).first().click({ timeout: 5000 });
    await page.waitForTimeout(300);
  });
}
async function doPageSizeChange(page, value) {
  return step(`Page size change (${value} / page)`, async () => {
    await activePageSizeSelect(page).selectOption(value, { timeout: 5000 });
    await page.waitForTimeout(400);
  });
}

async function openActionPopover(page, expectedItemName) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const target = expectedItemName ? page.getByRole('menuitem', { name: expectedItemName }) : page.locator('[role="menuitem"]').first();
    const menuVisible = await target.isVisible().catch(() => false);
    if (menuVisible) return;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(200);
    await page.locator('#dalActionPopOver').click({ timeout: 5000, force: true });
    await page.waitForTimeout(500);
  }
}
async function checkAddDeletePermission(page) {
  await openActionPopover(page);
  const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(200);
  return { hasAdd: items.some((t) => /add/i.test(t)), hasDelete: items.some((t) => /delete/i.test(t)), items };
}

async function addBaRecord(page, emailValue) {
  const result = await step(`Add BA record (user account: "${emailValue}")`, async () => {
    await openActionPopover(page, 'Add');
    await page.getByRole('menuitem', { name: 'Add' }).click({ timeout: 5000, force: true });
    await page.waitForTimeout(800);
    const nameInput = page.locator("input[placeholder$='UserAccount'], input[placeholder='BA UserAccount']").first();
    await nameInput.waitFor({ state: 'visible', timeout: 10000 });
    let stillDisabled = true;
    for (let i = 0; i < 6 && stillDisabled; i++) {
      stillDisabled = await nameInput.isDisabled().catch(() => true);
      if (stillDisabled) await page.waitForTimeout(300);
    }
    if (stillDisabled) throw new Error('BLOCKED: BA Add form UserAccount field stayed disabled.');
    await nameInput.fill(emailValue, { timeout: 10000 });
    await openActionPopover(page, 'Save');
    await page.getByRole('menuitem', { name: 'Save' }).click({ timeout: 8000, force: true });
    await page.waitForTimeout(1200);
    const baTab = page.locator('#breadCrumb').getByText('BA List', { exact: true }).first();
    if (await baTab.isVisible({ timeout: 8000 }).catch(() => false)) {
      await baTab.click({ force: true });
      await page.waitForTimeout(800);
    }
    await waitGridReady(page, 15000);
    const search = activeSearchInput(page);
    await search.fill(emailValue);
    await page.waitForTimeout(1000);
    const row = page.locator('.tab-content-active tbody tr').filter({ hasText: emailValue }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    await search.fill('');
    await page.waitForTimeout(300);
  });
  return { ...result, emailValue };
}

async function deleteBaRecord(page, emailValue) {
  return step(`Delete BA record ("${emailValue}") + grid reload`, async () => {
    const search = activeSearchInput(page);
    await search.fill(emailValue);
    await page.waitForTimeout(800);
    const row = page.locator('.tab-content-active tbody tr').filter({ hasText: emailValue }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    const checkbox = row.locator("input[type='checkbox']").first();
    await checkbox.check({ timeout: 5000 });
    await page.waitForTimeout(400);
    await openActionPopover(page, 'Delete');
    await page.getByRole('menuitem', { name: 'Delete' }).click({ timeout: 5000, force: true });
    await page.waitForTimeout(800);
    const dialog = page.locator('[role="dialog"], [role="alertdialog"]').first();
    if (await dialog.isVisible({ timeout: 3000 }).catch(() => false)) {
      const confirmBtn = dialog.locator('button.bg-red-600, button:has-text("Delete"), button:has-text("Confirm"), button:has-text("Yes")').first();
      await confirmBtn.click({ timeout: 5000 });
    }
    await page.waitForTimeout(1000);
    await row.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    await search.fill('');
    await waitGridReady(page, 15000);
    await page.waitForTimeout(300);
  });
}

async function measureRole(browser, roleName, { includeAddDelete }) {
  console.log(`\n########## BA List measurement: ${roleName} ##########`);
  const user = creds.users.find((u) => u.role === roleName);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const flow = [];
  const pagewise = [];
  const notes = [];
  let permission = { hasAdd: false, hasDelete: false, items: [] };

  try {
    flow.push(await pageLoadSignIn(page));
    flow.push(await login(page, user));
    flow.push(await drillDownToBaList(page, roleName));

    permission = await checkAddDeletePermission(page).catch(() => permission);
    notes.push(`BA List permissions: Add=${permission.hasAdd}, Delete=${permission.hasDelete}, items=${JSON.stringify(permission.items)}`);

    flow.push(await doSearch(page, 'a'));
    await clearSearch(page);

    flow.push(await doFilter(page, 'a'));
    await clearFilter(page);
    if (await activeColumnHeaders(page).count().catch(() => 0) === 0) {
      notes.push('Grid empty after clearing filter — forcing reload before continuing.');
      await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' });
      await waitGridReady(page, 15000).catch(() => {});
    }

    flow.push(await doSort(page));
    flow.push(await doPageSizeChange(page, '25'));

    if (includeAddDelete && permission.hasAdd && permission.hasDelete) {
      await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' });
      await waitGridReady(page, 15000).catch(() => {});
      const added = await addBaRecord(page, BA_NEW_USER_EMAIL);
      flow.push(added);
      if (added.ok) {
        flow.push(await deleteBaRecord(page, added.emailValue));
      } else {
        notes.push('Add BA failed — skipped delete/grid-reload measurement.');
      }
    } else if (includeAddDelete) {
      notes.push('Role has no Add/Delete permission on BA List — Add/Delete/grid-reload NOT measured (by design).');
    } else {
      notes.push('Add/Delete not attempted for this role (read-only coverage only).');
    }

    // Page-wise: cold reload via direct BA List URL before each isolated action
    pagewise.push(await coldLoadBaListDirect(page));

    await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' }); await waitGridReady(page, 15000);
    pagewise.push(await doSearch(page, 'a')); await clearSearch(page);

    await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' }); await waitGridReady(page, 15000);
    pagewise.push(await doFilter(page, 'a')); await clearFilter(page);

    await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' }); await waitGridReady(page, 15000);
    pagewise.push(await doSort(page));

    await page.goto(BA_LIST_DIRECT_URL, { waitUntil: 'domcontentloaded' }); await waitGridReady(page, 15000);
    pagewise.push(await doPageSizeChange(page, '25'));

  } catch (e) {
    notes.push(`Fatal error during measurement: ${e.message}`);
    console.log('FATAL for', roleName, e.message);
  } finally {
    await context.close();
  }

  return { role: roleName, username: user.username, module: 'BA List', permission, flow, pagewise, notes };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  const roleFilter = process.env.ROLE_FILTER ? process.env.ROLE_FILTER.split(',') : ['Root', 'Distributor'];
  if (roleFilter.includes('Root')) results.push(await measureRole(browser, 'Root', { includeAddDelete: true }));
  if (roleFilter.includes('Distributor')) results.push(await measureRole(browser, 'Distributor', { includeAddDelete: false }));
  await browser.close();

  results.forEach((r) => console.log(JSON.stringify(r, null, 2)));

  const output = { runLabel: RUN_LABEL, runTimestamp: RUN_TS, baseUrl: creds.baseUrl, module: 'BA List', results };
  const outPath = path.join(resultsDir, `${RUN_LABEL}-${RUN_TS}.json`);
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`\n\nSaved BA results to ${outPath}`);
})();
