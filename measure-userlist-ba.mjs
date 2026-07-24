import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));
const RUN_LABEL = process.argv[2] || 'before-release-userlist-ba';
const RUN_TS = process.argv[3] || String(Date.parse('2026-07-14T00:00:00Z'));

const resultsDir = path.join(__dirname, 'results');
fs.mkdirSync(resultsDir, { recursive: true });
const LM_URL = `${creds.baseUrl}/License_Management?mmsId=180&dtsId=452`;

// Add-target is a SINGLE dedicated "assign-only" account, never a role's own login account.
// (Root cause of the hierarchy-placement bug: this app's "Add User" appears to re-parent the
// added account to that node rather than just creating an independent mapping — using a login
// account as an Add-target at another level silently moved it there. Never repeat that mistake:
// ASSIGN_EMAIL must never equal any of the login usernames in .credentials.local.json.)
const ASSIGN_EMAIL = 'assignperform@gmail.com';
const TARGETS = [
  { level: 'Admin', depth: 1, tab: 'User List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'User Name' },
  { level: 'Distributor', depth: 2, tab: 'User List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'User Name' },
  { level: 'Partner', depth: 3, tab: 'User List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'User Name' },
  { level: 'Client', depth: 4, tab: 'User List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'User Name' },
  { level: 'BA', depth: 4, tab: 'BA List', email: ASSIGN_EMAIL, namePlaceholderSuffix: 'UserAccount' },
];

function now() { return process.hrtime.bigint(); }
function msSince(start) { return Number(now() - start) / 1e6; }
async function step(label, fn) {
  const start = now();
  let ok = true, error = null, extra = null;
  try { extra = await fn(); } catch (e) { ok = false; error = e.message?.slice(0, 300) || String(e); }
  return { label, ms: Math.round(msSince(start)), ok, error, extra };
}

async function waitGridReady(page, timeout = 20000) {
  await page.locator("input[id$='-search']").first().waitFor({ state: 'visible', timeout });
  await page.waitForTimeout(800);
}
function activeSearchInput(page) { return page.locator(".tab-content-active input[id$='-search']").first(); }
function activeFilterBtn(page) { return page.locator(".tab-content-active [id$='-btn-filter']").first(); }
function activeColumnHeaders(page) { return page.locator('.tab-content-active .column-header:not(.fixed)'); }
function activePageSizeSelect(page) { return page.locator(".tab-content-active [id$='-select-page-size']").first(); }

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

const TAB_AT_DEPTH = ['Distributor List', 'Partner List', 'Client List'];

async function drillToLevelAndTab(target, page) {
  return step(`Navigate to ${target.level} > ${target.tab}`, async () => {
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

async function doSearch(page, term) {
  return step(`Search ("${term}")`, async () => { await activeSearchInput(page).fill(term); await page.waitForTimeout(400); });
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
}
async function doSort(page) {
  return step('Sort (click column header)', async () => { await activeColumnHeaders(page).first().click({ timeout: 5000 }); await page.waitForTimeout(300); });
}
async function doPageSizeChange(page, value) {
  return step(`Page size change (${value} / page)`, async () => { await activePageSizeSelect(page).selectOption(value, { timeout: 5000 }); await page.waitForTimeout(400); });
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
      const e = new Error('ALREADY_MAPPED');
      e.alreadyMapped = true;
      throw e;
    }
    // Post-save navigation back to the list is unreliable via stale breadcrumb refs —
    // do a full fresh reload + re-drill instead of clicking the tab in place.
    await drillToLevelAndTab(target, page);
    const found = await rowExists(page, target.email);
    if (!found) throw new Error(`Record not found in grid after Save (server responded ${saveStatus}: ${saveBody.slice(0, 150)}).`);
  });
  page.off('response', listener);
  return { ...result, saveStatus, alreadyMapped: saveStatus === 409 };
}

// Verifies whether Delete is a hard delete (re-Add of the same email succeeds) or a soft
// delete (re-Add is rejected with "already mapped" even though the UI shows it gone).
async function verifyDeleteBehavior(page, target) {
  return step(`Verify delete behavior — re-Add same email ("${target.email}")`, async () => {
    const reAdded = await addRecord(page, target);
    if (reAdded.alreadyMapped) {
      return { hardDelete: false, detail: 'Re-Add rejected with "already mapped" — Delete is a SOFT delete; the mapping row still exists server-side even though the UI grid hides it.' };
    }
    if (reAdded.ok) {
      // Clean up: delete it again so the account ends in the same unmapped state as before this check.
      await deleteRecord(page, target);
      return { hardDelete: true, detail: 'Re-Add succeeded cleanly — Delete is a genuine HARD delete.' };
    }
    return { hardDelete: null, detail: `Inconclusive: re-Add failed for a different reason (${reAdded.error || 'unknown'}).` };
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
    // Same stale-reference issue as Save — re-verify via a fresh reload + re-drill.
    await drillToLevelAndTab(target, page);
    const stillThere = await rowExists(page, target.email);
    if (stillThere) throw new Error('Record still present in grid after Delete confirm.');
  });
}

async function measureTarget(browser, rootUser, target) {
  console.log(`\n########## ${target.level} > ${target.tab}  (email: ${target.email}) ##########`);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const flow = [];
  const notes = [];

  try {
    flow.push(await pageLoadSignIn(page));
    flow.push(await login(page, rootUser));
    flow.push(await drillToLevelAndTab(target, page));

    flow.push(await doSearch(page, 'a')); await clearSearch(page);
    flow.push(await doFilter(page, 'a')); await clearFilter(page);
    if (await activeColumnHeaders(page).count().catch(() => 0) === 0) {
      await page.goto(LM_URL, { waitUntil: 'domcontentloaded' });
      await waitGridReady(page, 15000);
      flow.push(await drillToLevelAndTab(target, page));
    }
    flow.push(await doSort(page));
    flow.push(await doPageSizeChange(page, '25'));

    const existsAlready = await rowExists(page, target.email);
    notes.push(`Record already present before test: ${existsAlready}`);

    if (existsAlready) {
      flow.push(await deleteRecord(page, target));
      flow.push(await addRecord(page, target));
      notes.push('Ran Delete-then-Add (record pre-existed) so the account ends mapped, same as before the test.');
    } else {
      const added = await addRecord(page, target);
      flow.push(added);
      if (added.ok) {
        flow.push(await deleteRecord(page, target));
        notes.push('Ran Add-then-Delete (record was absent) so the account ends unmapped, same as before the test.');

        const verify = await verifyDeleteBehavior(page, target);
        flow.push(verify);
        if (verify.extra) notes.push(`Delete behavior: ${verify.extra.detail}`);
      }
    }
  } catch (e) {
    notes.push(`Fatal error: ${e.message}`);
    console.log('FATAL for', target.level, target.tab, e.message);
  } finally {
    await context.close();
  }

  return { level: target.level, tab: target.tab, email: target.email, flow, notes };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const rootUser = creds.users.find((u) => u.role === 'Root');
  const levelFilter = process.env.LEVEL_FILTER ? process.env.LEVEL_FILTER.split(',') : null;
  const targets = levelFilter ? TARGETS.filter((t) => levelFilter.includes(t.level)) : TARGETS;

  const results = [];
  for (const target of targets) {
    results.push(await measureTarget(browser, rootUser, target));
  }
  await browser.close();

  results.forEach((r) => console.log(JSON.stringify(r, null, 2)));

  const output = { runLabel: RUN_LABEL, runTimestamp: RUN_TS, baseUrl: creds.baseUrl, results };
  const outPath = path.join(resultsDir, `${RUN_LABEL}-${RUN_TS}.json`);
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`\n\nSaved to ${outPath}`);
})();
