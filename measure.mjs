import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const RUN_LABEL = process.argv[2] || 'before-release';
const RUN_TS = process.argv[3] || String(new Date('2026-07-14T00:00:00Z').getTime());

const resultsDir = path.join(__dirname, 'results');
fs.mkdirSync(resultsDir, { recursive: true });

const LM_URL = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;

function now() {
  return process.hrtime.bigint();
}
function msSince(start) {
  return Number(now() - start) / 1e6;
}

async function step(label, fn) {
  const start = now();
  let ok = true, error = null, extra = null;
  try {
    extra = await fn();
  } catch (e) {
    ok = false;
    error = e.message?.slice(0, 300) || String(e);
  }
  const ms = msSince(start);
  return { label, ms: Math.round(ms), ok, error, extra };
}

async function waitGridReady(page, timeout = 20000) {
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout });
}

// Split into two steps: the sign-in page's own load (navigate + form becomes usable) is a
// separate concern from "Login" itself, which — per the user's own definition and manual
// stopwatch testing — means click Sign In -> home page finished loading. Reporting these
// combined (as a single "Login" step) previously inflated "Login" by ~3.5s of unrelated
// page-load/asset time and made it look regressed when the actual login submit was fine.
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

async function pageLoadLicenseManagement(page) {
  return step('Page Load - License Management', async () => {
    await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
    await waitGridReady(page);
  });
}

function activeSearchInput(page) {
  return page.locator(".tab-content-active input[id$='-search']").first();
}
function activeFilterBtn(page) {
  return page.locator(".tab-content-active [id$='-btn-filter']").first();
}
function activeSortBtn(page) {
  return page.locator(".tab-content-active [id$='-btn-sort']").first();
}
function activeColumnHeaders(page) {
  return page.locator('.tab-content-active .column-header:not(.fixed)');
}
function activePageSizeSelect(page) {
  return page.locator(".tab-content-active [id$='-select-page-size']").first();
}
function activeGridPrefix(page) {
  return activeSearchInput(page).getAttribute('id').then((id) => id?.replace(/-search$/, '') || null);
}

async function doSearch(page, term) {
  return step(`Search ("${term}")`, async () => {
    const input = activeSearchInput(page);
    await input.fill(term);
    await page.waitForTimeout(400); // debounce settle
  });
}
async function clearSearch(page) {
  await activeSearchInput(page).fill('');
  await page.waitForTimeout(300);
}

async function doFilter(page, value) {
  return step(`Filter (value="${value}")`, async () => {
    const filterBtn = activeFilterBtn(page);
    await filterBtn.click({ timeout: 5000, force: true });
    await page.waitForTimeout(300);
    const addFilterBtn = page.locator("[id$='-btn-add-filter'], button:has-text('Add filter'), button:has-text('+ Add')").first();
    if (await addFilterBtn.count()) {
      await addFilterBtn.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(200);
    }
    const valueInput = page.locator(".space-y-2 input[type='text'], [role='dialog'] input[type='text']").first();
    if (await valueInput.count()) {
      await valueInput.fill(value).catch(() => {});
    }
    const applyBtn = page.locator("button:has-text('Apply')").first();
    if (await applyBtn.count()) {
      await applyBtn.click().catch(() => {});
    }
    await page.waitForTimeout(400);
  });
}
async function clearFilter(page) {
  // Must fully clear the applied filter (not just close the panel) — the grid disables
  // row actions like Add while a filter is active.
  const clearSelectionBtn = page.locator("button:has-text('Clear Selection')").first();
  if (await clearSelectionBtn.count().catch(() => 0)) {
    await clearSelectionBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  // Verify: re-open filter panel briefly and confirm no active filter chip remains
  const filterBtn = activeFilterBtn(page);
  if (await filterBtn.count().catch(() => 0)) {
    await filterBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
    const clearAllBtn = page.locator("button:has-text('Clear all'), button:has-text('Clear All')").first();
    if (await clearAllBtn.count().catch(() => 0)) {
      await clearAllBtn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(300);
    }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  }
}

async function doSort(page) {
  return step('Sort (click column header)', async () => {
    const headers = activeColumnHeaders(page);
    const first = headers.first();
    await first.click({ timeout: 5000 });
    await page.waitForTimeout(300);
  });
}
async function undoSort(page) {
  const headers = activeColumnHeaders(page);
  await headers.first().click().catch(() => {});
  await page.waitForTimeout(300);
}

async function doPageSizeChange(page, value) {
  return step(`Page size change (${value} / page)`, async () => {
    const sel = activePageSizeSelect(page);
    await sel.selectOption(value, { timeout: 5000 });
    await page.waitForTimeout(400);
  });
}

async function breadcrumbNav(page, label) {
  return step(`Breadcrumb tab navigation -> ${label}`, async () => {
    const tab = page.locator('#breadCrumb').getByText(label, { exact: true }).last();
    await tab.click({ timeout: 5000, force: true });
    await page.waitForTimeout(600);
    await page.waitForLoadState('domcontentloaded').catch(() => {});
  });
}

async function openActionPopover(page) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const menuVisible = await page.locator('[role="menuitem"]').first().isVisible().catch(() => false);
    if (menuVisible) return;
    await page.locator('#dalActionPopOver').click({ timeout: 5000, force: true });
    await page.waitForTimeout(400);
  }
}

async function checkAddDeletePermission(page) {
  await openActionPopover(page);
  const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(200);
  return {
    hasAdd: items.some((t) => /add/i.test(t)),
    hasDelete: items.some((t) => /delete/i.test(t)),
    items,
  };
}

async function addRecord(page, namePrefix) {
  const name = `${namePrefix}_${Date.now()}`;
  const result = await step(`Add record ("${name}")`, async () => {
    await openActionPopover(page);
    await page.getByRole('menuitem', { name: 'Add' }).click({ timeout: 5000, force: true });
    await page.waitForTimeout(800);
    const nameInput = page.locator("input[placeholder$='Name']").first();
    await nameInput.waitFor({ state: 'visible', timeout: 10000 });
    // Known live defect: the Add form's lookup call (lic-type?startedDtsId=<subDtsId>) 404s,
    // which leaves the Name field permanently disabled. Fail fast instead of waiting it out.
    let stillDisabled = true;
    for (let i = 0; i < 6 && stillDisabled; i++) {
      stillDisabled = await nameInput.isDisabled().catch(() => true);
      if (stillDisabled) await page.waitForTimeout(300);
    }
    if (stillDisabled) {
      throw new Error('BLOCKED: Add form Name field stayed disabled (known live defect — backend 404 on /api/license-mgt/lic-type lookup for this Add form). Add/Delete/grid-reload-after-delete not measurable until this is fixed.');
    }
    await nameInput.fill(name, { timeout: 10000 });
    const saveBtn = page.locator("button:has-text('Save')").first();
    await saveBtn.click({ timeout: 5000 });
    await page.waitForTimeout(1200);
    // Return to list & verify
    await waitGridReady(page, 15000).catch(() => {});
    const search = activeSearchInput(page);
    await search.fill(name);
    await page.waitForTimeout(1000);
    const row = page.locator('.tab-content-active tbody tr').filter({ hasText: name }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    await search.fill('');
    await page.waitForTimeout(300);
  });
  return { ...result, name };
}

async function deleteRecord(page, name) {
  return step(`Delete record ("${name}") + grid reload`, async () => {
    const search = activeSearchInput(page);
    await search.fill(name);
    await page.waitForTimeout(800);
    const row = page.locator('.tab-content-active tbody tr').filter({ hasText: name }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    const checkbox = row.locator("input[type='checkbox']").first();
    await checkbox.check({ timeout: 5000 });
    await page.waitForTimeout(400);
    await openActionPopover(page);
    await page.getByRole('menuitem', { name: 'Delete' }).click({ timeout: 5000, force: true });
    await page.waitForTimeout(800);
    const dialog = page.locator('[role="dialog"], [role="alertdialog"]').first();
    if (await dialog.isVisible({ timeout: 3000 }).catch(() => false)) {
      const confirmBtn = dialog.locator('button.bg-red-600, button:has-text("Delete"), button:has-text("Confirm"), button:has-text("Yes")').first();
      await confirmBtn.click({ timeout: 5000 });
    }
    await page.waitForTimeout(1000);
    await row.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    // grid reload: clear search, force fresh render of the full grid
    await search.fill('');
    await waitGridReady(page, 15000);
    await page.waitForTimeout(300);
  });
}

async function measureUser(browser, user) {
  console.log(`\n########## ${user.role} (${user.username}) ##########`);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const flow = [];
  const pagewise = [];
  const notes = [];
  let gridPrefix = null;
  let permission = { hasAdd: false, hasDelete: false, items: [] };

  try {
    // ===================== FLOW-WISE (one continuous journey) =====================
    flow.push(await pageLoadSignIn(page));
    flow.push(await login(page, user));
    flow.push(await pageLoadLicenseManagement(page));
    gridPrefix = await activeGridPrefix(page).catch(() => null);
    notes.push(`Grid detected: ${gridPrefix}`);

    permission = await checkAddDeletePermission(page).catch(() => permission);
    notes.push(`Permissions on landing grid: Add=${permission.hasAdd}, Delete=${permission.hasDelete}, items=${JSON.stringify(permission.items)}`);

    flow.push(await breadcrumbNav(page, 'Dashboard1.2'));
    flow.push(await breadcrumbNav(page, 'License Management'));
    await waitGridReady(page, 15000).catch(() => {});

    flow.push(await doSearch(page, 'a'));
    await clearSearch(page);

    flow.push(await doFilter(page, 'a'));
    await clearFilter(page);
    if (await activeColumnHeaders(page).count().catch(() => 0) === 0) {
      notes.push('Grid showed 0 rows/columns after clearing filter — forcing a fresh reload to restore state before continuing.');
      await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
      await waitGridReady(page, 15000).catch(() => {});
    }

    flow.push(await doSort(page));
    await undoSort(page);

    flow.push(await doPageSizeChange(page, '25'));

    if (permission.hasAdd && permission.hasDelete) {
      // Start Add/Delete from a clean grid state (no filter/search residue).
      await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
      await waitGridReady(page, 15000).catch(() => {});
      const added = await addRecord(page, `PerfTest_${user.role}`);
      flow.push(added);
      if (added.ok) {
        flow.push(await deleteRecord(page, added.name));
      } else {
        notes.push('Add failed — skipped delete/grid-reload measurement for this role.');
      }
    } else {
      notes.push('Role has no Add/Delete permission on this grid — grid-reload-after-delete NOT measured (by design, not an error).');
    }

    // ===================== PAGE-WISE (isolated, cold reload before each) =====================
    pagewise.push(await pageLoadLicenseManagement(page)); // cold page load #1

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    pagewise.push(await doSearch(page, 'a'));
    await clearSearch(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    pagewise.push(await doFilter(page, 'a'));
    await clearFilter(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    pagewise.push(await doSort(page));

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    pagewise.push(await doPageSizeChange(page, '25'));

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    pagewise.push(await breadcrumbNav(page, 'Dashboard1.2'));

  } catch (e) {
    notes.push(`Fatal error during measurement: ${e.message}`);
    console.log('FATAL for', user.role, e.message);
  } finally {
    await context.close();
  }

  return { role: user.role, username: user.username, gridPrefix, permission, flow, pagewise, notes };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const roleFilter = process.env.ROLE_FILTER ? process.env.ROLE_FILTER.split(',') : null;
  const usersToRun = roleFilter ? creds.users.filter(u => roleFilter.includes(u.role)) : creds.users;
  const results = [];
  for (const user of usersToRun) {
    const r = await measureUser(browser, user);
    results.push(r);
    console.log(JSON.stringify(r, null, 2));
  }
  await browser.close();

  const output = {
    runLabel: RUN_LABEL,
    runTimestamp: RUN_TS,
    baseUrl: creds.baseUrl,
    results,
  };
  const outPath = path.join(resultsDir, `${RUN_LABEL}-${RUN_TS}.json`);
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`\n\nSaved results to ${outPath}`);
})();
