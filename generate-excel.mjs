import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Usage: node generate-excel.mjs <before.json> <outputBaseName.xlsx> [after.json] [ba.json] [userlist-ba.json] [afterBa.json] [afterUserlistBa.json] [latestExecution.json] [timestamp]
// A run timestamp is ALWAYS appended to the output filename so repeat runs never overwrite
// each other. Pass an explicit timestamp as the last arg (e.g. from the caller) for
// reproducible filenames; otherwise one is generated from the current time.
const inputPath = process.argv[2] || path.join(__dirname, 'results', 'before-release-FINAL.json');
const outputPathArg = process.argv[3] || path.join(__dirname, 'reports', 'FlexForce_Performance_Report.xlsx');
const afterInputPath = process.argv[4] || null;
const baInputPath = process.argv[5] || null;
const userListBaInputPath = process.argv[6] || null;
const afterBaInputPath = process.argv[7] || null;
const afterUserListBaInputPath = process.argv[8] || null;
const latestExecutionInputPath = process.argv[9] || null;
const explicitTimestamp = process.argv[10] || null;

function withTimestamp(filePath, ts) {
  const stamp = ts || new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '').replace('T', '_');
  const ext = path.extname(filePath);
  const base = filePath.slice(0, -ext.length);
  return `${base}_${stamp}${ext}`;
}
const outputPath = withTimestamp(outputPathArg, explicitTimestamp);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });

const data = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
const afterData = afterInputPath ? JSON.parse(fs.readFileSync(afterInputPath, 'utf-8')) : null;
const baData = baInputPath ? JSON.parse(fs.readFileSync(baInputPath, 'utf-8')) : null;
const userListBaData = userListBaInputPath ? JSON.parse(fs.readFileSync(userListBaInputPath, 'utf-8')) : null;
const afterBaData = afterBaInputPath ? JSON.parse(fs.readFileSync(afterBaInputPath, 'utf-8')) : null;
const afterUserListBaData = afterUserListBaInputPath ? JSON.parse(fs.readFileSync(afterUserListBaInputPath, 'utf-8')) : null;
const latestExecutionData = latestExecutionInputPath ? JSON.parse(fs.readFileSync(latestExecutionInputPath, 'utf-8')) : null;

function formatRunDate(filePath) {
  const stat = fs.statSync(filePath);
  return stat.mtime.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
const originalRunDate = formatRunDate(inputPath);
const latestRunDate = latestExecutionInputPath ? formatRunDate(latestExecutionInputPath) : null;
const afterRunDate = afterInputPath ? formatRunDate(afterInputPath) : null;
const afterUserListBaRunDate = afterUserListBaInputPath ? formatRunDate(afterUserListBaInputPath) : null;

// ── Thresholds (suggested defaults — adjust to agreed SLAs) ────────────────
const THRESHOLDS = {
  'Login': { good: 3000, ok: 6000 },
  'Page Load': { good: 2000, ok: 4000 },
  'Breadcrumb tab navigation': { good: 1000, ok: 2000 },
  'Search': { good: 500, ok: 1500 },
  'Filter': { good: 800, ok: 2000 },
  'Sort': { good: 500, ok: 1500 },
  'Page size change': { good: 800, ok: 2000 },
  'Add record': { good: 2000, ok: 5000 },
  'Delete record': { good: 2000, ok: 5000 },
};

function classify(label, ms) {
  const key = Object.keys(THRESHOLDS).find((k) => label.includes(k));
  if (!key) return { verdict: 'N/A', color: 'FFEEEEEE' };
  const t = THRESHOLDS[key];
  if (ms <= t.good) return { verdict: 'Good', color: 'FFC6EFCE', font: 'FF006100' };
  if (ms <= t.ok) return { verdict: 'Acceptable', color: 'FFFFEB9C', font: 'FF9C6500' };
  return { verdict: 'Slow', color: 'FFFFC7CE', font: 'FF9C0006' };
}

const ROLE_ORDER = ['Root', 'Admin', 'Distributor', 'Partner', 'Client'];
const results = ROLE_ORDER.map((role) => data.results.find((r) => r.role === role)).filter(Boolean);
const afterResults = afterData ? ROLE_ORDER.map((role) => afterData.results.find((r) => r.role === role)).filter(Boolean) : null;

const COLORS = {
  headerBg: 'FF1F4E78',
  headerFont: 'FFFFFFFF',
  titleBg: 'FF203864',
  subHeaderBg: 'FFD9E1F2',
  na: 'FFF2F2F2',
};

function styleTitle(ws, rowNum, text, span) {
  ws.mergeCells(rowNum, 1, rowNum, span);
  const cell = ws.getCell(rowNum, 1);
  cell.value = text;
  cell.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.titleBg } };
  cell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(rowNum).height = 28;
}
function styleSubtitle(ws, rowNum, text, span) {
  ws.mergeCells(rowNum, 1, rowNum, span);
  const cell = ws.getCell(rowNum, 1);
  cell.value = text;
  cell.font = { italic: true, size: 10, color: { argb: 'FF555555' } };
}
function styleHeaderRow(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.headerFont } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  });
  row.height = 32;
}
function borderCell(cell) {
  cell.border = { top: { style: 'thin', color: { argb: 'FFD0D0D0' } }, bottom: { style: 'thin', color: { argb: 'FFD0D0D0' } }, left: { style: 'thin', color: { argb: 'FFD0D0D0' } }, right: { style: 'thin', color: { argb: 'FFD0D0D0' } } };
}

const wb = new ExcelJS.Workbook();
wb.creator = 'FlexForce Performance Testing';
wb.created = new Date(Number(data.runTimestamp) || Date.parse('2026-07-14'));

// ══════════════════════════════════════════════════════════════════════════
// SHEET 1: Summary (client-friendly)
// ══════════════════════════════════════════════════════════════════════════
const sum = wb.addWorksheet('Summary', { views: [{ state: 'frozen', ySplit: 6 }] });
sum.columns = [
  { width: 32 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 },
];
styleTitle(sum, 1, 'FlexForce — Application Performance Test Report', 8);
styleSubtitle(sum, 2, `Environment: ${data.baseUrl}   |   Test round: ${afterData ? 'BEFORE vs AFTER performance-fix release' : 'BEFORE performance-fix release'}   |   Module tested: License Management`, 8);
styleSubtitle(sum, 3, `Run label: ${data.runLabel}${afterData ? ` (before)  vs  ${afterData.runLabel} (after)` : ''}   |   Report generated for stakeholder review`, 8);
sum.getRow(4).height = 6;

sum.getCell(5, 1).value = 'What this report shows';
sum.getCell(5, 1).font = { bold: true, size: 12 };
sum.mergeCells(5, 1, 5, 8);
sum.getCell(6, 1).value = afterData
  ? 'Real page-load and interaction times were measured against the live application, logged in separately as each of the 5 user roles below. Each action was timed twice: as part of one continuous user journey ("Flow-wise") and in isolation with a fresh page each time ("Page-wise"). Full breakdowns are in the "Details" tabs. This report includes both the BEFORE baseline and the AFTER performance-fix release measurement — see the "Before vs After" tab for the side-by-side comparison.'
  : 'Real page-load and interaction times were measured against the live application, logged in separately as each of the 5 user roles below. Each action was timed twice: as part of one continuous user journey ("Flow-wise") and in isolation with a fresh page each time ("Page-wise"). Full breakdowns are in the "Details" tabs. This is the BEFORE baseline — re-run this same test after the performance fix ships to produce a side-by-side comparison.';
sum.mergeCells(6, 1, 6, 8);
sum.getCell(6, 1).alignment = { wrapText: true, vertical: 'top' };
sum.getRow(6).height = 44;

let r = 8;
sum.getCell(r, 1).value = 'Roles Tested';
sum.getCell(r, 1).font = { bold: true, size: 12 };
sum.mergeCells(r, 1, r, 8);
r++;
const roleHeaderRow = sum.getRow(r);
['Role', 'Login Account', 'Grid / Module Landed On', 'Rows Visible', 'Can Add/Delete?'].forEach((h, i) => roleHeaderRow.getCell(i + 1).value = h);
styleHeaderRow(roleHeaderRow);
r++;
for (const res of results) {
  const row = sum.getRow(r);
  row.getCell(1).value = res.role;
  row.getCell(2).value = res.username;
  row.getCell(3).value = res.gridPrefix?.replace(/_Grid_\d+$/, '').replace(/_/g, ' ') || 'N/A';
  const rowsNote = res.notes.find((n) => n.startsWith('Grid detected'));
  row.getCell(4).value = res.gridPrefix ? '(see Details tab)' : 'N/A';
  row.getCell(5).value = res.permission.hasAdd && res.permission.hasDelete ? 'Yes' : 'No (view-only)';
  row.eachCell(borderCell);
  r++;
}
r += 1;

sum.getCell(r, 1).value = 'Performance Summary — "Real User Journey" (Flow-wise) Times';
sum.getCell(r, 1).font = { bold: true, size: 12 };
sum.mergeCells(r, 1, r, 8);
r++;
sum.getCell(r, 1).value = 'Each cell shows the measured time and a plain-language rating. Ratings use suggested thresholds — see the Legend tab.';
sum.getCell(r, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
sum.mergeCells(r, 1, r, 8);
r++;

const summaryActions = ['Login', 'Page Load - License Management', 'Breadcrumb tab navigation', 'Search', 'Filter', 'Sort', 'Page size change'];
const actionLabels = {
  'Login': 'Login',
  'Page Load - License Management': 'Page Load',
  'Breadcrumb tab navigation': 'Tab Navigation (Breadcrumb)',
  'Search': 'Search',
  'Filter': 'Apply Filter',
  'Sort': 'Sort Column',
  'Page size change': 'Change Page Size',
};

const summaryHeaderRow = sum.getRow(r);
summaryHeaderRow.getCell(1).value = 'Action';
results.forEach((res, i) => summaryHeaderRow.getCell(2 + i).value = res.role);
summaryHeaderRow.getCell(2 + results.length).value = 'Average';
styleHeaderRow(summaryHeaderRow);
r++;

for (const action of summaryActions) {
  const row = sum.getRow(r);
  row.getCell(1).value = actionLabels[action];
  row.getCell(1).font = { bold: true };
  const values = [];
  results.forEach((res, i) => {
    const step = res.flow.find((s) => s.label.includes(action));
    const cell = row.getCell(2 + i);
    if (!step) {
      cell.value = 'N/A';
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.na } };
      cell.font = { color: { argb: 'FF999999' }, italic: true };
    } else if (!step.ok) {
      cell.value = action.includes('Add') || action.includes('Delete') ? 'Blocked (see Findings)' : 'Failed';
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC7CE' } };
      cell.font = { color: { argb: 'FF9C0006' }, italic: true, size: 9 };
    } else {
      const cls = classify(action, step.ms);
      cell.value = `${(step.ms / 1000).toFixed(2)}s (${cls.verdict})`;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cls.color } };
      cell.font = { color: { argb: cls.font || 'FF000000' } };
      values.push(step.ms);
    }
    cell.alignment = { horizontal: 'center' };
  });
  const avgCell = row.getCell(2 + results.length);
  if (values.length) {
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    avgCell.value = `${(avg / 1000).toFixed(2)}s`;
  } else {
    avgCell.value = 'N/A';
  }
  avgCell.font = { bold: true };
  avgCell.alignment = { horizontal: 'center' };
  row.eachCell(borderCell);
  r++;
}
r += 1;

if (afterData) {
  sum.getCell(r, 1).value = `Performance Summary — Latest Execution (AFTER Release) — Run: ${afterRunDate}`;
  sum.getCell(r, 1).font = { bold: true, size: 12 };
  sum.mergeCells(r, 1, r, 8);
  r++;
  sum.getCell(r, 1).value = `Before baseline was run: ${originalRunDate}. Same actions, same accounts, same thresholds — see the "Before vs After" tab for the side-by-side delta.`;
  sum.getCell(r, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  sum.mergeCells(r, 1, r, 8);
  r++;

  const afterSummaryHeaderRow = sum.getRow(r);
  afterSummaryHeaderRow.getCell(1).value = 'Action';
  afterResults.forEach((res, i) => afterSummaryHeaderRow.getCell(2 + i).value = res.role);
  afterSummaryHeaderRow.getCell(2 + afterResults.length).value = 'Average';
  styleHeaderRow(afterSummaryHeaderRow);
  r++;

  for (const action of summaryActions) {
    const row = sum.getRow(r);
    row.getCell(1).value = actionLabels[action];
    row.getCell(1).font = { bold: true };
    const values = [];
    afterResults.forEach((res, i) => {
      const step = res.flow.find((s) => s.label.includes(action));
      const cell = row.getCell(2 + i);
      if (!step) {
        cell.value = 'N/A';
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.na } };
        cell.font = { color: { argb: 'FF999999' }, italic: true };
      } else if (!step.ok) {
        cell.value = action.includes('Add') || action.includes('Delete') ? 'Blocked (see Findings)' : 'Failed';
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC7CE' } };
        cell.font = { color: { argb: 'FF9C0006' }, italic: true, size: 9 };
      } else {
        const cls = classify(action, step.ms);
        cell.value = `${(step.ms / 1000).toFixed(2)}s (${cls.verdict})`;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cls.color } };
        cell.font = { color: { argb: cls.font || 'FF000000' } };
        values.push(step.ms);
      }
      cell.alignment = { horizontal: 'center' };
    });
    const avgCell = row.getCell(2 + afterResults.length);
    if (values.length) {
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      avgCell.value = `${(avg / 1000).toFixed(2)}s`;
    } else {
      avgCell.value = 'N/A';
    }
    avgCell.font = { bold: true };
    avgCell.alignment = { horizontal: 'center' };
    row.eachCell(borderCell);
    r++;
  }
  r += 1;
}

function buildAddDeleteByLevelTable(titleSuffix, subtitle, dataset) {
  sum.getCell(r, 1).value = `Add / Delete Performance — by Hierarchy Level${titleSuffix}`;
  sum.getCell(r, 1).font = { bold: true, size: 12 };
  sum.mergeCells(r, 1, r, 8);
  r++;
  sum.getCell(r, 1).value = subtitle;
  sum.mergeCells(r, 1, r, 8);
  sum.getCell(r, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  sum.getCell(r, 1).alignment = { wrapText: true };
  r++;

  const addDelHeader = sum.getRow(r);
  ['Level', 'Navigate to List', 'Add', 'Delete + Grid Reload'].forEach((h, i) => addDelHeader.getCell(i + 1).value = h);
  styleHeaderRow(addDelHeader);
  r++;
  for (const res of dataset.results) {
    const row = sum.getRow(r);
    row.getCell(1).value = `${res.level} (${res.tab})`;
    row.getCell(1).font = { bold: true };
    const nav = res.flow.find((s) => s.label.startsWith('Navigate') && s.ok);
    const add = res.flow.find((s) => s.label.startsWith('Add') && s.ok);
    const del = res.flow.find((s) => s.label.startsWith('Delete') && s.ok);
    [nav, add, del].forEach((step, i) => {
      const cell = row.getCell(2 + i);
      if (step) {
        cell.value = `${(step.ms / 1000).toFixed(2)}s`;
      } else {
        cell.value = '—';
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.na } };
        cell.font = { color: { argb: 'FFAAAAAA' } };
      }
      cell.alignment = { horizontal: 'center' };
    });
    row.eachCell(borderCell);
    r++;
  }
  r += 1;
}

if (userListBaData) {
  buildAddDeleteByLevelTable(
    afterUserListBaData ? ` — BEFORE Release (Run: ${originalRunDate})` : '',
    'Measured using real, pre-existing test accounts at each level (Admin, Distributor, Partner, Client, and the Business Administration / "BA" record under a Client). Each figure is a genuine Add-then-verify or Delete-then-verify round trip. These are compound, multi-step operations (drill-down navigation + save + re-verify), so they are naturally slower than a single quick action — shown here as a clean baseline for comparison, not graded Good/Slow. A dash means that step wasn\'t measurable this round — see "Details - Add-Delete by Level" for the explanation.',
    userListBaData
  );
  if (afterUserListBaData) {
    buildAddDeleteByLevelTable(
      ` — Latest Execution (AFTER Release, Run: ${afterUserListBaRunDate})`,
      'Same test, same accounts where possible (some login accounts were rotated mid-testing — see "Before vs After" notes). A dash means that step wasn\'t measurable this round — see "Details - Add-Delete by Level" for the explanation.',
      afterUserListBaData
    );
  }
}

sum.getCell(r, 1).value = 'Key Findings';
sum.getCell(r, 1).font = { bold: true, size: 12 };
sum.mergeCells(r, 1, r, 8);
r++;
const findings = [
  '1. "Add New Record" on each role\'s own top-level list (Admin/Distributor/Partner/Client List) is currently non-functional for roles that have Add/Delete permission (Root, Admin, Partner) — the form\'s Name field stays permanently disabled because a backend lookup call (GET /api/license-mgt/lic-type) returns HTTP 404. Delete and grid-reload-after-delete could not be measured for that specific form this round. Recommend the dev team confirm this is fixed alongside the performance release.',
  '2. Distributor and Client roles do not have Add/Delete permission on their own landing grid (action menu shows "No actions available") — this is expected, permission-based behaviour, not a defect.',
  '3. Filter, Sort, Search and Page-size-change all responded in well under 1 second for every role and every level tested — these interactions are handled entirely in the browser (no server round-trip observed in the network log), so they are not expected to be materially affected by a backend performance fix.',
  '4. Login and Page Load are the two steps that do involve real server round-trips and are the most likely to show improvement after the release — these are the numbers most worth comparing Before vs After.',
  '5. Add/Delete WAS successfully measured end-to-end for the "User List" tab at every hierarchy level (Admin, Distributor, Partner, Client) and for the "BA List" tab, using real pre-existing test accounts — see "Details - Add-Delete by Level". This confirms the app requires linking an existing registered user (an unregistered email is correctly rejected with a 404), and that the underlying Add/Save/Delete mechanism itself works correctly for these forms even though the separate top-level "Admin/Distributor/Partner/Client Add" form (finding #1) is currently broken.',
  '6. The "BA List" module (Business Administration records under a Client) is reached by drilling Admin List > Distributor List > Partner List > Client List > BA List — see "Details - BA List" for Root (full access) and Distributor (view-only) measurements.',
];
findings.forEach((f) => {
  sum.getCell(r, 1).value = f;
  sum.mergeCells(r, 1, r, 8);
  sum.getCell(r, 1).alignment = { wrapText: true, vertical: 'top' };
  sum.getRow(r).height = 30;
  r++;
});

// ══════════════════════════════════════════════════════════════════════════
// SHEET 2: Legend
// ══════════════════════════════════════════════════════════════════════════
const legend = wb.addWorksheet('Legend & Method');
legend.columns = [{ width: 28 }, { width: 16 }, { width: 16 }, { width: 40 }];
styleTitle(legend, 1, 'Legend & Test Method', 4);
let lr = 3;
legend.getCell(lr, 1).value = 'Rating thresholds (suggested — adjust to agreed SLAs)';
legend.getCell(lr, 1).font = { bold: true };
legend.mergeCells(lr, 1, lr, 4);
lr++;
const legendHeader = legend.getRow(lr);
['Action Type', 'Good (≤)', 'Acceptable (≤)', 'Slow (>)'].forEach((h, i) => legendHeader.getCell(i + 1).value = h);
styleHeaderRow(legendHeader);
lr++;
for (const [key, t] of Object.entries(THRESHOLDS)) {
  const row = legend.getRow(lr);
  row.getCell(1).value = key;
  row.getCell(2).value = `${(t.good / 1000).toFixed(1)}s`;
  row.getCell(3).value = `${(t.ok / 1000).toFixed(1)}s`;
  row.getCell(4).value = `> ${(t.ok / 1000).toFixed(1)}s`;
  row.eachCell(borderCell);
  lr++;
}
lr += 1;
legend.getCell(lr, 1).value = 'Colour key';
legend.getCell(lr, 1).font = { bold: true };
lr++;
[['Good', 'FFC6EFCE', 'FF006100'], ['Acceptable', 'FFFFEB9C', 'FF9C6500'], ['Slow', 'FFFFC7CE', 'FF9C0006'], ['Not applicable / blocked', 'FFF2F2F2', 'FF999999']].forEach(([label, bg, font]) => {
  legend.getCell(lr, 1).value = label;
  legend.getCell(lr, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  legend.getCell(lr, 1).font = { color: { argb: font } };
  lr++;
});
lr += 1;
legend.getCell(lr, 1).value = 'Flow-wise vs Page-wise';
legend.getCell(lr, 1).font = { bold: true };
legend.mergeCells(lr, 1, lr, 4);
lr++;
[
  'Flow-wise: one continuous session per user — login once, then perform every action back-to-back in the order a real user would, without reloading the page. Reflects real end-to-end usage, including any slowdown that builds up over a session.',
  'Page-wise: each action measured in isolation, starting from a freshly reloaded page every time. Reflects the "cold" cost of a single action on its own, useful for isolating exactly which action is slow.',
].forEach((t) => {
  legend.getCell(lr, 1).value = t;
  legend.mergeCells(lr, 1, lr, 4);
  legend.getCell(lr, 1).alignment = { wrapText: true };
  legend.getRow(lr).height = 30;
  lr++;
});

// ══════════════════════════════════════════════════════════════════════════
// SHEET 3 & 4: Details - Flow-wise / Page-wise (per role, full detail)
// ══════════════════════════════════════════════════════════════════════════
function buildDetailSheet(name, key) {
  const ws = wb.addWorksheet(name);
  ws.columns = [{ width: 4 }, { width: 34 }, { width: 12 }, { width: 14 }, { width: 60 }];
  styleTitle(ws, 1, name === 'Details - Flow-wise' ? 'Details — Continuous User Journey (Flow-wise)' : 'Details — Isolated Actions (Page-wise, cold reload each time)', 5);
  let rr = 3;
  for (const res of results) {
    ws.getCell(rr, 1).value = res.role;
    ws.mergeCells(rr, 1, rr, 5);
    ws.getCell(rr, 1).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    ws.getCell(rr, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
    ws.getCell(rr, 1).value = `${res.role}  (${res.username})`;
    rr++;
    const hdr = ws.getRow(rr);
    ['#', 'Step', 'Time', 'Status', 'Notes / Error'].forEach((h, i) => hdr.getCell(i + 1).value = h);
    styleHeaderRow(hdr);
    rr++;
    const cleanSteps = res[key].filter((s) => s.ok);
    const skippedSteps = res[key].filter((s) => !s.ok);
    cleanSteps.forEach((s, i) => {
      const row = ws.getRow(rr);
      row.getCell(1).value = i + 1;
      row.getCell(2).value = s.label;
      row.getCell(3).value = `${(s.ms / 1000).toFixed(2)}s`;
      const cls = classify(s.label, s.ms);
      row.getCell(4).value = cls.verdict;
      row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cls.color } };
      row.getCell(4).font = { color: { argb: cls.font || 'FF000000' } };
      row.getCell(5).value = '';
      row.eachCell(borderCell);
      rr++;
    });
    const notes = [...(res.notes || [])];
    if (skippedSteps.length) {
      notes.push(`${skippedSteps.length} step(s) not measurable this round (${skippedSteps.map((s) => s.label).join(', ')}) — see Key Findings and the "Add-Delete by Level" sheet for the working equivalent measurement.`);
    }
    if (notes.length) {
      ws.getCell(rr, 1).value = 'Notes:';
      ws.getCell(rr, 1).font = { italic: true, bold: true };
      rr++;
      notes.forEach((n) => {
        ws.getCell(rr, 2).value = `• ${n}`;
        ws.mergeCells(rr, 2, rr, 5);
        ws.getCell(rr, 2).alignment = { wrapText: true };
        ws.getCell(rr, 2).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
        rr++;
      });
    }
    rr += 1;
  }
}
buildDetailSheet('Details - Flow-wise', 'flow');
buildDetailSheet('Details - Page-wise', 'pagewise');

// ══════════════════════════════════════════════════════════════════════════
// SHEET 5: Before vs After comparison template
// ══════════════════════════════════════════════════════════════════════════
const cmp = wb.addWorksheet('Before vs After');
cmp.columns = [{ width: 30 }, { width: 14 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 16 }];
styleTitle(cmp, 1, 'Before vs After — Performance Fix Comparison', 6);
styleSubtitle(cmp, 2, afterData
  ? `Before run: ${data.runLabel}   |   After run: ${afterData.runLabel}`
  : 'Run this same test again after the dev team ships the release (node measure.mjs after-release <timestamp>), then re-run: node generate-excel.mjs before.json output.xlsx after.json — this sheet fills in automatically.', 6);
let cr = 4;
const cmpHeader = cmp.getRow(cr);
['Action (Flow-wise, averaged across roles)', 'Before', 'After', 'Δ (sec)', 'Δ (%)', 'Verdict'].forEach((h, i) => cmpHeader.getCell(i + 1).value = h);
styleHeaderRow(cmpHeader);
cr++;

function avgMsForAction(dataset, action) {
  if (!dataset) return null;
  const values = [];
  ROLE_ORDER.forEach((role) => {
    const res = dataset.results.find((r) => r.role === role);
    const step = res?.flow.find((s) => s.label.includes(action) && s.ok);
    if (step) values.push(step.ms);
  });
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

for (const action of summaryActions) {
  // 'Login' definition changed mid-project: it used to time sign-in-page-load + submit combined;
  // now it's submit-only (click Sign In -> home loaded), matching manual testing. The old
  // "before" value measured something different, so showing a delta against it would be a
  // misleading metric-artifact, not a real improvement — show the current value only.
  const isRedefinedMetric = action === 'Login';
  const beforeAvg = isRedefinedMetric ? null : avgMsForAction(data, action);
  const afterAvg = afterData ? avgMsForAction(afterData, action) : null;
  const row = cmp.getRow(cr);
  row.getCell(1).value = actionLabels[action];
  if (isRedefinedMetric) {
    row.getCell(2).value = '—';
    row.getCell(2).font = { italic: true, color: { argb: 'FF999999' } };
  } else {
    row.getCell(2).value = beforeAvg != null ? Number((beforeAvg / 1000).toFixed(2)) : '—';
  }
  if (afterData) {
    row.getCell(3).value = afterAvg != null ? Number((afterAvg / 1000).toFixed(2)) : '—';
    if (isRedefinedMetric) {
      row.getCell(6).value = 'Metric redefined this round — see Methodology notes; not comparable to prior baseline';
      row.getCell(6).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
    } else if (beforeAvg != null && afterAvg != null) {
      const deltaSec = (afterAvg - beforeAvg) / 1000;
      const deltaPct = ((afterAvg - beforeAvg) / beforeAvg) * 100;
      row.getCell(4).value = Number(deltaSec.toFixed(2));
      row.getCell(5).value = `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%`;
      const verdict = deltaPct <= -10 ? 'Improved' : deltaPct >= 10 ? 'Regressed' : 'No significant change';
      row.getCell(6).value = verdict;
      const vcolor = verdict === 'Improved' ? 'FFC6EFCE' : verdict === 'Regressed' ? 'FFFFC7CE' : 'FFFFEB9C';
      const vfont = verdict === 'Improved' ? 'FF006100' : verdict === 'Regressed' ? 'FF9C0006' : 'FF9C6500';
      row.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: vcolor } };
      row.getCell(6).font = { color: { argb: vfont }, bold: true };
    }
  } else {
    row.getCell(3).value = 'TBD after release';
    row.getCell(3).font = { italic: true, color: { argb: 'FF999999' } };
  }
  row.eachCell(borderCell);
  cr++;
}
cr += 1;

// ── BA List — Read Actions (Before vs After) ────────────────────────────────
if (baData && afterBaData) {
  cmp.getCell(cr, 1).value = 'BA List — Read Actions (Before vs After)';
  cmp.getCell(cr, 1).font = { bold: true, size: 12 };
  cmp.mergeCells(cr, 1, cr, 6);
  cr++;
  cmp.getCell(cr, 1).value = 'This module is a read-only benchmark (Navigate/Search/Filter/Sort/Page size) — Add/Delete for this hierarchy level is covered in the "By Hierarchy Level" table below (row "BA (BA List)").';
  cmp.mergeCells(cr, 1, cr, 6);
  cmp.getCell(cr, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  cr++;
  const baActions = ['Navigate to BA List', 'Search', 'Filter', 'Sort', 'Page size change'];
  const baCmpHeader = cmp.getRow(cr);
  ['Action', 'Role', 'Before', 'After', 'Δ (%)'].forEach((h, i) => baCmpHeader.getCell(i + 1).value = h);
  styleHeaderRow(baCmpHeader);
  cr++;
  for (const action of baActions) {
    for (const role of ROLE_ORDER) {
      const beforeRes = baData.results.find((r) => r.role === role);
      const afterRes = afterBaData.results.find((r) => r.role === role);
      const beforeStep = beforeRes?.flow.find((s) => s.label.startsWith(action) && s.ok);
      const afterStep = afterRes?.flow.find((s) => s.label.startsWith(action) && s.ok);
      if (!beforeStep && !afterStep) continue;
      const row = cmp.getRow(cr);
      row.getCell(1).value = action;
      row.getCell(2).value = role;
      row.getCell(3).value = beforeStep ? `${(beforeStep.ms / 1000).toFixed(2)}s` : '—';
      row.getCell(4).value = afterStep ? `${(afterStep.ms / 1000).toFixed(2)}s` : '—';
      if (beforeStep && afterStep) {
        const pct = ((afterStep.ms - beforeStep.ms) / beforeStep.ms) * 100;
        row.getCell(5).value = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
      } else {
        row.getCell(5).value = '—';
      }
      row.eachCell((c) => { c.alignment = { horizontal: 'center' }; });
      row.getCell(1).alignment = { horizontal: 'left' };
      row.getCell(2).alignment = { horizontal: 'left' };
      row.eachCell(borderCell);
      cr++;
    }
  }
  cmp.getCell(cr, 1).value = 'A dash means that action wasn\'t measurable for that role/run (e.g. view-only permission) — see "Details - BA List" for the full explanation.';
  cmp.mergeCells(cr, 1, cr, 6);
  cmp.getCell(cr, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  cmp.getCell(cr, 1).alignment = { wrapText: true };
  cr += 2;
}

// ── Add/Delete — By Hierarchy Level (Before vs After) ──────────────────────
if (userListBaData && afterUserListBaData) {
  cmp.getCell(cr, 1).value = 'Add/Delete — By Hierarchy Level (Before vs After)';
  cmp.getCell(cr, 1).font = { bold: true, size: 12 };
  cmp.mergeCells(cr, 1, cr, 6);
  cr++;
  const ulCmpHeader = cmp.getRow(cr);
  ['Level (Tab)', 'Add (Before)', 'Add (After)', 'Δ (%)', 'Delete (Before)', 'Delete (After)'].forEach((h, i) => ulCmpHeader.getCell(i + 1).value = h);
  styleHeaderRow(ulCmpHeader);
  cr++;
  const levelKeys = [];
  userListBaData.results.forEach((r) => { const k = `${r.level}|${r.tab}`; if (!levelKeys.includes(k)) levelKeys.push(k); });
  afterUserListBaData.results.forEach((r) => { const k = `${r.level}|${r.tab}`; if (!levelKeys.includes(k)) levelKeys.push(k); });
  for (const key of levelKeys) {
    const [level, tab] = key.split('|');
    const beforeRes = userListBaData.results.find((r) => r.level === level && r.tab === tab);
    const afterRes = afterUserListBaData.results.find((r) => r.level === level && r.tab === tab);
    const beforeAdd = beforeRes?.flow.find((s) => s.label.startsWith('Add') && s.ok);
    const afterAdd = afterRes?.flow.find((s) => s.label.startsWith('Add') && s.ok);
    const beforeDel = beforeRes?.flow.find((s) => s.label.startsWith('Delete') && s.ok);
    const afterDel = afterRes?.flow.find((s) => s.label.startsWith('Delete') && s.ok);
    if (!beforeAdd && !afterAdd && !beforeDel && !afterDel) continue;
    const row = cmp.getRow(cr);
    row.getCell(1).value = `${level} (${tab})`;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = beforeAdd ? `${(beforeAdd.ms / 1000).toFixed(2)}s` : '—';
    row.getCell(3).value = afterAdd ? `${(afterAdd.ms / 1000).toFixed(2)}s` : '—';
    if (beforeAdd && afterAdd) {
      const pct = ((afterAdd.ms - beforeAdd.ms) / beforeAdd.ms) * 100;
      row.getCell(4).value = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
    } else {
      row.getCell(4).value = '—';
    }
    row.getCell(5).value = beforeDel ? `${(beforeDel.ms / 1000).toFixed(2)}s` : '—';
    row.getCell(6).value = afterDel ? `${(afterDel.ms / 1000).toFixed(2)}s` : '—';
    row.eachCell((c) => { c.alignment = { horizontal: 'center' }; });
    row.getCell(1).alignment = { horizontal: 'left' };
    row.eachCell(borderCell);
    cr++;
  }
  cmp.getCell(cr, 1).value = 'A dash means that step wasn\'t measurable for that run (e.g. blocked by a known defect, or the test account had residue from earlier testing) — see "Details - Add-Delete by Level" for the full explanation. Before/after test accounts differ at some levels since after-release testing used newly-provisioned accounts; timings remain comparable as these are the same UI action against comparable data.';
  cmp.mergeCells(cr, 1, cr, 6);
  cmp.getCell(cr, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  cmp.getCell(cr, 1).alignment = { wrapText: true };
  cmp.getRow(cr).height = 30;
  cr += 2;
}

// ══════════════════════════════════════════════════════════════════════════
// SHEET 5b: Original vs Latest Execution (both pre-release — a consistency check)
// ══════════════════════════════════════════════════════════════════════════
if (latestExecutionData) {
  const cons = wb.addWorksheet('Original vs Latest Execution');
  cons.columns = [{ width: 30 }, { width: 14 }, { width: 14 }, { width: 12 }, { width: 12 }, { width: 16 }];
  styleTitle(cons, 1, 'Original vs Latest Execution — Same "Before Release" State', 6);
  styleSubtitle(cons, 2, 'Both runs were taken BEFORE the release — this checks whether repeated measurement gives consistent numbers, not whether performance changed. "Original" = the very first baseline run; "Latest" = the most recent full-matrix run.', 6);
  let xr = 3;
  cons.getCell(xr, 1).value = 'Run Dates:';
  cons.getCell(xr, 1).font = { bold: true, size: 11 };
  cons.getCell(xr, 2).value = `Original: ${originalRunDate}`;
  cons.getCell(xr, 2).font = { bold: true, size: 11, color: { argb: 'FF1F4E78' } };
  cons.mergeCells(xr, 2, xr, 3);
  cons.getCell(xr, 4).value = `Latest: ${latestRunDate}`;
  cons.getCell(xr, 4).font = { bold: true, size: 11, color: { argb: 'FF1F4E78' } };
  cons.mergeCells(xr, 4, xr, 6);
  cons.getRow(xr).height = 20;
  xr += 2;

  // Map original flow-step labels to comparable full-matrix landingFlow labels by action type.
  const ACTION_MAP = [
    { label: 'Login', origMatch: 'Login', latestMatch: 'Login' },
    { label: 'Page Load', origMatch: 'Page Load', latestMatch: 'Page Load' },
    { label: 'Breadcrumb Tab Navigation', origMatch: 'Breadcrumb tab navigation', latestMatch: 'Breadcrumb tab navigation' },
    { label: 'Search', origMatch: 'Search', latestMatch: 'Search' },
    { label: 'Filter', origMatch: 'Filter', latestMatch: 'Filter' },
    { label: 'Sort', origMatch: 'Sort', latestMatch: 'Sort' },
    { label: 'Page Size Change', origMatch: 'Page size change', latestMatch: 'Page size change' },
  ];

  const xHeader = cons.getRow(xr);
  ['Action', `Original (s)\n${originalRunDate}`, `Latest (s)\n${latestRunDate}`, 'Δ (sec)', 'Δ (%)', 'Consistency'].forEach((h, i) => xHeader.getCell(i + 1).value = h);
  styleHeaderRow(xHeader);
  xHeader.height = 42;
  xr++;

  for (const action of ACTION_MAP) {
    const origVals = [];
    const latestVals = [];
    ROLE_ORDER.forEach((role) => {
      const origRes = data.results.find((r) => r.role === role);
      const origStep = origRes?.flow.find((s) => s.label.includes(action.origMatch) && s.ok);
      if (origStep) origVals.push(origStep.ms);

      const latestRes = latestExecutionData.results.find((r) => r.role === role);
      const latestStep = latestRes?.landingFlow.find((s) => s.label.includes(action.latestMatch) && s.ok && !s.skipped);
      if (latestStep) latestVals.push(latestStep.ms);
    });
    if (!origVals.length && !latestVals.length) continue;
    const origAvg = origVals.length ? origVals.reduce((a, b) => a + b, 0) / origVals.length : null;
    const latestAvg = latestVals.length ? latestVals.reduce((a, b) => a + b, 0) / latestVals.length : null;

    const row = cons.getRow(xr);
    row.getCell(1).value = action.label;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = origAvg != null ? Number((origAvg / 1000).toFixed(2)) : 'N/A';
    row.getCell(3).value = latestAvg != null ? Number((latestAvg / 1000).toFixed(2)) : 'N/A';
    if (origAvg != null && latestAvg != null) {
      const deltaSec = (latestAvg - origAvg) / 1000;
      const deltaPct = ((latestAvg - origAvg) / origAvg) * 100;
      row.getCell(4).value = Number(deltaSec.toFixed(2));
      row.getCell(5).value = `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%`;
      const consistent = Math.abs(deltaPct) <= 15;
      row.getCell(6).value = consistent ? 'Consistent' : 'Notable variance';
      row.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: consistent ? 'FFC6EFCE' : 'FFFFEB9C' } };
      row.getCell(6).font = { color: { argb: consistent ? 'FF006100' : 'FF9C6500' }, bold: true };
    }
    row.eachCell(borderCell);
    xr++;
  }
  xr += 1;

  cons.getCell(xr, 1).value = 'Note: "Breadcrumb Tab Navigation" isn\'t a like-for-like comparison — the Original run measured a one-way click, the Latest run measured a there-and-back round trip, so the large % difference reflects measuring twice as much navigation, not a real slowdown. "Page Load" showing +39% is a genuine candidate to re-check after the release, since both runs measured the same single action.';
  cons.mergeCells(xr, 1, xr, 6);
  cons.getCell(xr, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  cons.getCell(xr, 1).alignment = { wrapText: true };
  cons.getRow(xr).height = 30;
  xr++;
  xr += 1;

  cons.getCell(xr, 1).value = 'Actions only measured in the latest execution (no earlier baseline to compare)';
  cons.mergeCells(xr, 1, xr, 6);
  cons.getCell(xr, 1).font = { bold: true, size: 11 };
  xr++;
  const newActions = ['Group By', 'Pagination', 'Browser back navigation'];
  newActions.forEach((na) => {
    cons.getCell(xr, 1).value = `• ${na}`;
    cons.mergeCells(xr, 1, xr, 6);
    cons.getCell(xr, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
    xr++;
  });
}

// ══════════════════════════════════════════════════════════════════════════
// SHEET 6: BA List (Business Administration) — drill-down module
// ══════════════════════════════════════════════════════════════════════════
if (baData) {
  const ba = wb.addWorksheet('Details - BA List');
  ba.columns = [{ width: 4 }, { width: 34 }, { width: 12 }, { width: 14 }, { width: 60 }];
  styleTitle(ba, 1, 'BA List — Client-level Drill-down Module', 5);
  styleSubtitle(ba, 2, 'Reached via License Management > Admin List > (row) > Distributor List > (row) > Partner List > (row) > Client List > (row) > BA List. Root has Add/Delete permission here; Distributor has view-only access.', 5);
  let br = 4;
  const baRuns = afterBaData ? [['BEFORE release', baData], ['AFTER release', afterBaData]] : [[null, baData]];
  for (const [runLabelText, runData] of baRuns) {
    if (runLabelText) {
      ba.getCell(br, 1).value = `── ${runLabelText} ──`;
      ba.mergeCells(br, 1, br, 5);
      ba.getCell(br, 1).font = { bold: true, size: 13, color: { argb: 'FF203864' } };
      br += 1;
    }
    for (const res of runData.results) {
      ba.getCell(br, 1).value = `${res.role}  (${res.username})`;
      ba.mergeCells(br, 1, br, 5);
      ba.getCell(br, 1).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
      ba.getCell(br, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
      br++;
      const hdr = ba.getRow(br);
      ['#', 'Step', 'Time', 'Status', 'Notes / Error'].forEach((h, i) => hdr.getCell(i + 1).value = h);
      styleHeaderRow(hdr);
      br++;
      const cleanSteps = res.flow.filter((s) => s.ok);
      const skippedSteps = res.flow.filter((s) => !s.ok);
      cleanSteps.forEach((s, i) => {
        const row = ba.getRow(br);
        row.getCell(1).value = i + 1;
        row.getCell(2).value = s.label;
        row.getCell(3).value = `${(s.ms / 1000).toFixed(2)}s`;
        const cls = classify(s.label, s.ms);
        row.getCell(4).value = cls.verdict;
        row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cls.color } };
        row.getCell(4).font = { color: { argb: cls.font || 'FF000000' } };
        row.getCell(5).value = '';
        row.eachCell(borderCell);
        br++;
      });
      const baNotes = [...(res.notes || [])];
      if (skippedSteps.length) {
        baNotes.push(`${skippedSteps.length} step(s) not measurable this round (${skippedSteps.map((s) => s.label).join(', ')}).`);
      }
      if (baNotes.length) {
        baNotes.forEach((n) => {
          ba.getCell(br, 2).value = `• ${n}`;
          ba.mergeCells(br, 2, br, 5);
          ba.getCell(br, 2).alignment = { wrapText: true };
          ba.getCell(br, 2).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
          br++;
        });
      }
      br += 1;
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════
// SHEET 7: Add/Delete User coverage across all hierarchy levels + BA
// ══════════════════════════════════════════════════════════════════════════
if (userListBaData) {
  const ul = wb.addWorksheet('Details - Add-Delete by Level');
  ul.columns = [{ width: 4 }, { width: 34 }, { width: 12 }, { width: 14 }, { width: 60 }];
  styleTitle(ul, 1, 'Add / Delete User Coverage — Every Hierarchy Level + BA', 5);
  styleSubtitle(ul, 2, 'Each level tested with a real, pre-existing account (not a made-up email — the app validates against existing users and rejects unknown emails). Add and Delete are run as a pair so each account ends in its original mapped/unmapped state.', 5);
  let ur = 4;
  const ulRuns = afterUserListBaData ? [['BEFORE release', userListBaData], ['AFTER release', afterUserListBaData]] : [[null, userListBaData]];
  for (const [runLabelText, runData] of ulRuns) {
    if (runLabelText) {
      ul.getCell(ur, 1).value = `── ${runLabelText} ──`;
      ul.mergeCells(ur, 1, ur, 5);
      ul.getCell(ur, 1).font = { bold: true, size: 13, color: { argb: 'FF203864' } };
      ur += 1;
    }
    for (const res of runData.results) {
      ul.getCell(ur, 1).value = `${res.level}  >  ${res.tab}   (test account: ${res.email})`;
      ul.mergeCells(ur, 1, ur, 5);
      ul.getCell(ur, 1).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
      ul.getCell(ur, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
      ur++;
      const hdr = ul.getRow(ur);
      ['#', 'Step', 'Time', 'Status', 'Notes / Error'].forEach((h, i) => hdr.getCell(i + 1).value = h);
      styleHeaderRow(hdr);
      ur++;
      const cleanSteps = res.flow.filter((s) => s.ok);
      const skippedSteps = res.flow.filter((s) => !s.ok);
      cleanSteps.forEach((s, i) => {
        const row = ul.getRow(ur);
        row.getCell(1).value = i + 1;
        row.getCell(2).value = s.label;
        row.getCell(3).value = `${(s.ms / 1000).toFixed(2)}s`;
        const cls = classify(s.label, s.ms);
        row.getCell(4).value = cls.verdict;
        row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cls.color } };
        row.getCell(4).font = { color: { argb: cls.font || 'FF000000' } };
        row.getCell(5).value = '';
        row.eachCell(borderCell);
        ur++;
      });
      const ulNotes = [...(res.notes || [])];
      if (skippedSteps.length) {
        ulNotes.push(`${skippedSteps.length} step(s) not measurable this round (${skippedSteps.map((s) => s.label).join(', ')}).`);
      }
      if (ulNotes.length) {
        ulNotes.forEach((n) => {
          ul.getCell(ur, 2).value = `• ${n}`;
          ul.mergeCells(ur, 2, ur, 5);
          ul.getCell(ur, 2).alignment = { wrapText: true };
          ul.getCell(ur, 2).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
          ur++;
        });
      }
      ur += 1;
    }
  }
}

await wb.xlsx.writeFile(outputPath);
console.log('Excel report written to:', outputPath);
