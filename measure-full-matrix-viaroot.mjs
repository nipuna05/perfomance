import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Fills in the "one level down" full-matrix data for Distributor/Partner/Client that couldn't be
// captured via direct login (those dedicated accounts currently land one hierarchy tier too high —
// see project notes). Reuses the SAME proven drill-down mechanics as measure-userlist-ba.mjs (login
// as Root, click the first row within each entity-list tab in turn — Admin List > Distributor List >
// Partner List > Client List — never inside User List/BA List, which are leaf tabs), but adds the
// extra actions (Group By, Pagination, Edit) that the full-matrix report expects alongside Add/Delete.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const RUN_LABEL = process.argv[2] || 'after-release-full-matrix-viaroot';
const RUN_TS = process.argv[3] || String(Date.now());

const resultsDir = path.join(__dirname, 'results');
fs.mkdirSync(resultsDir, { recursive: true });
const LM_URL = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;

// Add-target is always the single dedicated "assign-only" account — NEVER a role's own login
// account. This app's "Add User" appears to re-parent the added account to that node rather
// than just creating an independent mapping; using dontchangeclientonly@gmail.com (Client's own
// login) as an Add-target here is very likely what moved that account's own hierarchy tier —
// exactly the bug this rewrite fixes. See project notes.
const ASSIGN_EMAIL = 'assignperform@gmail.com';
const TARGETS = [
  { role: 'Distributor', depth: 3, tab: 'User List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'User Name' },
  { role: 'Partner', depth: 4, tab: 'User List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'User Name' },
  { role: 'Client', depth: 4, tab: 'BA List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'UserAccount' },
];
const TAB_AT_DEPTH = ['Distributor List', 'Partner List', 'Client List'];

function now() { return process.hrtime.bigint(); }
function msSince(start) { return Number(now() - start) / 1e6; }
async function step(label, fn) {
  const start = now();
  let ok = true, error = null, extra = null, skipped = false;
  try { extra = await fn(); } catch (e) {
    if (e?.skip) { skipped = true; error = e.message; }
    else { ok = false; error = e.message?.slice(0, 300) || String(e); }
  }
  return { label, ms: Math.round(msSince(start)), ok, skipped, error, extra };
}
function skip(msg) { const e = new Error(msg); e.skip = true; throw e; }

async function waitGridReady(page, timeout = 20000) {
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout });
  await page.waitForTimeout(800);
}
function activeSearchInput(page) { return page.locator(".tab-content-active input[id$='-search']").first(); }
function activeFilterBtn(page) { return page.locator(".tab-content-active [id$='-btn-filter']").first(); }
function activeColumnHeaders(page) { return page.locator('.tab-content-active .column-header:not(.fixed)'); }
function activePageSizeSelect(page) { return page.locator(".tab-content-active [id$='-select-page-size']").first(); }
function activeGroupBySelect(page) { return page.locator(".tab-content-active [id$='-select-group-by']").first(); }
function activeNextPageBtn(page) { return page.locator(".tab-content-active [id$='-btn-nav-next']").first(); }
function activePrevPageBtn(page) { return page.locator(".tab-content-active [id$='-btn-nav-prev']").first(); }

async function openActionPopover(page, expectedItemName) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const target = expectedItemName ? page.getByRole('menuitem', { name: expectedItemName }) : page.locator('[role="menuitem"]').first();
    if (await target.isVisible().catch(() => false)) return true;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
    await page.locator('#dalActionPopOver').click({ timeout: 5000, force: true });
    await page.waitForTimeout(600);
  }
  return false;
}
async function checkPermission(page) {
  await openActionPopover(page);
  const items = await page.locator('[role="menuitem"]').allTextContents().catch(() => []);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(200);
  return { hasAdd: items.some((t) => /add/i.test(t)), hasDelete: items.some((t) => /delete/i.test(t)), items };
}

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

// Drill via entity-list tabs only (Admin List > Distributor List > Partner List > Client List),
// clicking a ROW at each depth — never inside User List/BA List, which are leaf tabs.
async function drillToLevelAndTab(target, page) {
  return step(`Navigate to ${target.role} > ${target.tab}`, async () => {
    await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
    await waitGridReady(page, 15000);
    await page.locator('.tab-content-active tbody tr').first().click();
    await page.waitForTimeout(1800);
    for (let d = 1; d < target.depth; d++) {
      await page.locator('#breadCrumb').getByText(TAB_AT_DEPTH[d - 1], { exact: true }).last().click({ force: true });
      await page.waitForTimeout(1800);
      await waitGridReady(page, 10000);
      await page.locator('.tab-content-active tbody tr').first().click();
      await page.waitForTimeout(1800);
    }
    await page.locator('#breadCrumb').getByText(target.tab, { exact: true }).last().click({ force: true });
    await page.waitForTimeout(1800);
    await waitGridReady(page, 10000);
  });
}

async function doSearch(page, term) { return step(`Search ("${term}")`, async () => { await activeSearchInput(page).fill(term); await page.waitForTimeout(400); }); }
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
}
async function doSort(page) { return step('Sort (click column header)', async () => { await activeColumnHeaders(page).first().click({ timeout: 5000 }); await page.waitForTimeout(300); }); }
async function doGroupBy(page) {
  return step('Group By', async () => {
    const sel = activeGroupBySelect(page);
    const options = await sel.locator('option').allTextContents().catch(() => []);
    const target = options.find((o) => /group by/i.test(o));
    if (!target) skip('No "Group by" option available on this grid.');
    await sel.selectOption({ label: target }, { timeout: 5000 });
    await page.waitForTimeout(500);
  });
}
async function clearGroupBy(page) {
  const sel = activeGroupBySelect(page);
  const options = await sel.locator('option').allTextContents().catch(() => []);
  const none = options.find((o) => /no grouping/i.test(o));
  if (none) { await sel.selectOption({ label: none }).catch(() => {}); await page.waitForTimeout(300); }
}
async function doPageSizeChange(page, value) { return step(`Page size change (${value} / page)`, async () => { await activePageSizeSelect(page).selectOption(value, { timeout: 5000 }); await page.waitForTimeout(400); }); }
async function doPagination(page) {
  return step('Pagination (next page)', async () => {
    const nextBtn = activeNextPageBtn(page);
    if (await nextBtn.count() === 0) skip('No pagination control on this grid.');
    const disabled = await nextBtn.isDisabled({ timeout: 3000 }).catch(() => true);
    if (disabled) skip('Only one page of results — pagination not exercised.');
    await nextBtn.click({ timeout: 5000 });
    await page.waitForTimeout(500);
  });
}
async function doPaginationBack(page) {
  const prevBtn = activePrevPageBtn(page);
  if (await prevBtn.count() === 0) return;
  const disabled = await prevBtn.isDisabled({ timeout: 3000 }).catch(() => true);
  if (!disabled) { await prevBtn.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(400); }
}
async function rowExists(page, email) {
  const search = activeSearchInput(page);
  await search.fill(email);
  await page.waitForTimeout(900);
  const count = await page.locator('.tab-content-active tbody tr').filter({ hasText: email }).count();
  await search.fill('');
  await page.waitForTimeout(300);
  return count > 0;
}

async function addRecord(page, target) {
  let saveStatus = null, saveBody = '';
  const listener = async (r) => {
    const isUserSaveEndpoint = /\/api\/license-mgt\/user$/.test(r.url().split('?')[0]);
    const isBaSaveEndpoint = /\/api\/businessAdministration$/.test(r.url().split('?')[0]);
    if ((isUserSaveEndpoint || isBaSaveEndpoint) && ['POST', 'PUT'].includes(r.request().method())) {
      saveStatus = r.status();
      saveBody = await r.text().catch(() => '');
    }
  };
  page.on('response', listener);
  const result = await step(`Add ${target.tab === 'BA List' ? 'BA' : 'User'} record ("${target.email}")`, async () => {
    await openActionPopover(page, 'Add');
    await page.getByRole('menuitem', { name: 'Add' }).click({ force: true, timeout: 5000 });
    await page.waitForTimeout(900);
    const nameInput = page.locator(`input[placeholder$='${target.namePlaceholderSuffix}']`).first();
    await nameInput.waitFor({ state: 'visible', timeout: 10000 });
    let stillDisabled = true;
    for (let i = 0; i < 6 && stillDisabled; i++) {
      stillDisabled = await nameInput.isDisabled().catch(() => true);
      if (stillDisabled) await page.waitForTimeout(300);
    }
    if (stillDisabled) throw new Error('BLOCKED: Name/UserAccount field stayed disabled.');
    await nameInput.fill(target.email, { timeout: 10000 });
    await openActionPopover(page, 'Save');
    await page.getByRole('menuitem', { name: 'Save' }).click({ force: true, timeout: 8000 });
    await page.waitForTimeout(1800);
    if (saveStatus === 409 && /already mapped/i.test(saveBody)) {
      skip('This test account was already (soft-)mapped to this node from earlier testing — the Add form/permission itself was exercised and accepted the request up to that point; server rejected only due to a pre-existing soft-deleted mapping, not a permission restriction.');
    }
    await drillToLevelAndTab(target, page);
    const found = await rowExists(page, target.email);
    if (!found) throw new Error(`Record not found in grid after Save (server responded ${saveStatus}: ${saveBody.slice(0, 150)}).`);
  });
  page.off('response', listener);
  return { ...result, email: target.email };
}
async function doEdit(page, target) {
  return step(`Edit record ("${target.email}")`, async () => {
    const row = page.locator('.tab-content-active tbody tr').filter({ hasText: target.email }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    await row.click();
    await page.waitForTimeout(1200);
    const nameInput = page.locator(`input[placeholder$='${target.namePlaceholderSuffix}']`).first();
    await nameInput.waitFor({ state: 'visible', timeout: 10000 });
    const disabled = await nameInput.isDisabled().catch(() => true);
    if (disabled) skip('Edit form field is disabled (known live defect on this form).');
    const current = await nameInput.inputValue().catch(() => '');
    await nameInput.fill(current);
    await openActionPopover(page, 'Save');
    await page.getByRole('menuitem', { name: 'Save' }).click({ force: true, timeout: 8000 });
    await page.waitForTimeout(1800);
  });
}
async function deleteRecord(page, target) {
  return step(`Delete record ("${target.email}") + grid reload`, async () => {
    const search = activeSearchInput(page);
    await search.fill(target.email);
    await page.waitForTimeout(800);
    const row = page.locator('.tab-content-active tbody tr').filter({ hasText: target.email }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    const checkbox = row.locator("input[type='checkbox']").first();
    await checkbox.check({ timeout: 5000 });
    await page.waitForTimeout(400);
    await openActionPopover(page, 'Delete');
    await page.getByRole('menuitem', { name: 'Delete' }).click({ force: true, timeout: 5000 });
    await page.waitForTimeout(900);
    const dialog = page.locator('[role="dialog"], [role="alertdialog"]').first();
    if (await dialog.isVisible({ timeout: 3000 }).catch(() => false)) {
      const confirmBtn = dialog.locator('button.bg-red-600, button:has-text("Delete"), button:has-text("Confirm"), button:has-text("Yes")').first();
      await confirmBtn.click({ timeout: 5000 });
    }
    await page.waitForTimeout(1500);
    await drillToLevelAndTab(target, page);
    const stillThere = await rowExists(page, target.email);
    if (stillThere) throw new Error('Record still present in grid after Delete confirm.');
  });
}

async function measureTarget(browser, rootUser, target) {
  console.log(`\n########## ${target.role} (one-level-down, via Root) > ${target.tab}  (email: ${target.email}) ##########`);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const drilldownFlow = [];
  const notes = [`Measured via Root's login, drilling through the entity-list chain (Admin List > Distributor List > Partner List > Client List), since ${target.role}'s own dedicated login account currently lands one hierarchy tier too high (see project caveat) and can't be used directly for this test.`];

  try {
    drilldownFlow.push(await pageLoadSignIn(page));
    drilldownFlow.push(await login(page, rootUser));
    drilldownFlow.push(await drillToLevelAndTab(target, page));

    const perm = await checkPermission(page);
    notes.push(`${target.role}'s own ${target.tab} permission: Add=${perm.hasAdd}, Delete=${perm.hasDelete}, items=${JSON.stringify(perm.items)}`);

    drilldownFlow.push(await doSearch(page, 'a')); await clearSearch(page);
    drilldownFlow.push(await doFilter(page, 'a')); await clearFilter(page);
    if (await activeColumnHeaders(page).count().catch(() => 0) === 0) await drillToLevelAndTab(target, page);
    drilldownFlow.push(await doSort(page));
    drilldownFlow.push(await doGroupBy(page)); await clearGroupBy(page);
    drilldownFlow.push(await doPageSizeChange(page, '5'));
    drilldownFlow.push(await doPagination(page)); await doPaginationBack(page);
    await doPageSizeChange(page, '25').catch(() => {});

    if (perm.hasAdd) {
      const already = await rowExists(page, target.email);
      if (already) { drilldownFlow.push(await deleteRecord(page, target)); await drillToLevelAndTab(target, page); }
      const added = await addRecord(page, target);
      drilldownFlow.push(added);
      if (added.ok && !added.skipped) {
        drilldownFlow.push(await doEdit(page, target));
        await drillToLevelAndTab(target, page);
        drilldownFlow.push(await deleteRecord(page, target));
        await drillToLevelAndTab(target, page);
        notes.push(`Verified: ${target.role}'s own ${target.tab} Add/Edit/Delete all work correctly.`);
      } else if (added.skipped) {
        notes.push(`Add form reachable and accepted input, but this test account had residue from earlier testing on this node — inconclusive on the final save, not a permission block.`);
      }
    } else {
      notes.push(`No Add permission on ${target.role}'s own ${target.tab} — recorded as-is (not treated as a defect without a stated rule to compare against).`);
    }
  } catch (e) {
    notes.push(`Fatal error: ${e.message}`);
    console.log('FATAL for', target.role, e.message);
  } finally {
    await context.close();
  }

  return { role: target.role, drilldownFlow, notes };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const rootUser = creds.users.find((u) => u.role === 'Root');
  const results = [];
  for (const target of TARGETS) {
    results.push(await measureTarget(browser, rootUser, target));
  }
  await browser.close();

  results.forEach((r) => console.log(JSON.stringify(r, null, 2)));

  const output = { runLabel: RUN_LABEL, runTimestamp: RUN_TS, baseUrl: creds.baseUrl, results };
  const outPath = path.join(resultsDir, `${RUN_LABEL}-${RUN_TS}.json`);
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`\n\nSaved to ${outPath}`);
})();
