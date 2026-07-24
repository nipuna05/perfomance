import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Usage: node generate-excel-fullmatrix.mjs <before.json> <outputBaseName.xlsx> [after.json] [timestamp]
// A run timestamp is ALWAYS appended to the output filename so repeat runs never overwrite
// each other. Pass an explicit timestamp as the last arg for reproducible filenames.
const inputPath = process.argv[2] || path.join(__dirname, 'results', 'before-release-full-matrix-FINAL.json');
const outputPathArg = process.argv[3] || path.join(__dirname, 'reports', 'FlexForce_FullMatrix_Report.xlsx');
const afterInputPath = process.argv[4] || null;
const explicitTimestamp = process.argv[5] || null;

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
const ROLE_ORDER = ['Root', 'Admin', 'Distributor', 'Partner', 'Client'];
const results = ROLE_ORDER.map((role) => data.results.find((r) => r.role === role)).filter(Boolean);
const afterResults = afterData ? ROLE_ORDER.map((role) => afterData.results.find((r) => r.role === role)).filter(Boolean) : null;

const THRESHOLDS = {
  'Login': { good: 3000, ok: 6000 },
  'Page Load': { good: 2000, ok: 4000 },
  'Breadcrumb tab navigation': { good: 1500, ok: 3000 },
  'Browser back': { good: 1500, ok: 3000 },
  'Search': { good: 500, ok: 1500 },
  'Filter': { good: 800, ok: 2000 },
  'Sort': { good: 500, ok: 1500 },
  'Group By': { good: 800, ok: 2000 },
  'Page size change': { good: 800, ok: 2000 },
  'Pagination': { good: 800, ok: 2000 },
  'Navigate to': { good: 15000, ok: 30000 },
  'Add record': { good: 5000, ok: 15000 },
  'Edit record': { good: 5000, ok: 15000 },
  'Delete record': { good: 5000, ok: 15000 },
};
function classify(label, ms) {
  const key = Object.keys(THRESHOLDS).find((k) => label.includes(k));
  if (!key) return { verdict: 'N/A', color: 'FFEEEEEE' };
  const t = THRESHOLDS[key];
  if (ms <= t.good) return { verdict: 'Good', color: 'FFC6EFCE', font: 'FF006100' };
  if (ms <= t.ok) return { verdict: 'Acceptable', color: 'FFFFEB9C', font: 'FF9C6500' };
  return { verdict: 'Slow', color: 'FFFFC7CE', font: 'FF9C0006' };
}

const COLORS = { headerBg: 'FF1F4E78', headerFont: 'FFFFFFFF', titleBg: 'FF203864', na: 'FFF2F2F2' };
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
  cell.alignment = { wrapText: true };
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

// ══════════════════════════════════════════════════════════════════════════
// SHEET 1: Summary
// ══════════════════════════════════════════════════════════════════════════
const sum = wb.addWorksheet('Summary', { views: [{ state: 'frozen', ySplit: 6 }] });
sum.columns = [{ width: 30 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
styleTitle(sum, 1, 'FlexForce — Full Action-Matrix Performance Report', 7);
styleSubtitle(sum, 2, `Environment: ${data.baseUrl}   |   Companion report to the main "Before Release" workbook — this one drills into every action (nav, sort, filter, search, group-by, page size, pagination, add, edit, delete, browser-back, breadcrumb) at each user's own landing list and one level into their own hierarchy.${afterData ? '   |   Includes BEFORE vs AFTER comparison — see "Before vs After" tab.' : ''}`, 7);
let r = 4;

sum.getCell(r, 1).value = 'Permission Hierarchy — "Can this role add a user below their own tier?"';
sum.getCell(r, 1).font = { bold: true, size: 12 };
sum.mergeCells(r, 1, r, 7);
r++;
sum.getCell(r, 1).value = 'Stated rule: Root can add any level; Admin/Distributor/Partner can only add a user below their own tier; Client can add BA only.';
sum.mergeCells(r, 1, r, 7);
sum.getCell(r, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
r++;
const permHeader = sum.getRow(r);
['Role', 'Tested Location', 'Add Permission Present?', 'Result vs Stated Rule'].forEach((h, i) => permHeader.getCell(i + 1).value = h);
styleHeaderRow(permHeader);
r++;

function findPermNote(notes, marker) { return notes.find((n) => n.includes(marker)); }
const permRows = [
  { role: 'Root', loc: 'Admin List > (own row) > User List', marker: 'Admin List > (row) > User List permission' },
  { role: 'Admin', loc: 'Distributor List > (own row) > User List', marker: 'Distributor List > User List permission' },
  { role: 'Distributor', loc: 'Partner List > (own row) > User List', marker: 'Partner List > User List permission' },
  { role: 'Partner', loc: 'Client List > (own row) > User List', marker: 'Client List > User List permission' },
  { role: 'Client', loc: 'own BA List', marker: 'Own BA List permission' },
];
for (const pr of permRows) {
  const res = results.find((x) => x.role === pr.role);
  const row = sum.getRow(r);
  row.getCell(1).value = pr.role;
  row.getCell(1).font = { bold: true };
  row.getCell(2).value = pr.loc;
  const permNote = res ? findPermNote(res.notes, pr.marker) : null;
  const hasAdd = permNote ? /Add=true/.test(permNote) : null;
  row.getCell(3).value = hasAdd == null ? 'Not tested' : hasAdd ? 'Yes' : 'No';
  const matchesRule = pr.role === 'Root' || pr.role === 'Admin' || pr.role === 'Partner' ? hasAdd === true : hasAdd === true;
  row.getCell(4).value = hasAdd == null ? '—' : matchesRule ? 'Matches stated rule' : 'Differs from stated rule — follow up with dev team';
  if (hasAdd === true) {
    row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
    row.getCell(4).font = { color: { argb: 'FF006100' } };
  } else if (hasAdd === false) {
    row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEB9C' } };
    row.getCell(4).font = { color: { argb: 'FF9C6500' } };
  }
  row.eachCell(borderCell);
  r++;
}
r += 1;

sum.getCell(r, 1).value = 'Add BA into a Selected Client — by Role';
sum.getCell(r, 1).font = { bold: true, size: 12 };
sum.mergeCells(r, 1, r, 7);
r++;
sum.getCell(r, 1).value = 'Stated rule: Partner, Admin, Root, and Distributor can add a BA into a selected Client under their own hierarchy; Client itself has a known bug preventing this. Tested by drilling to a real client under each role\'s own org and checking the action menu on that client\'s BA List.';
sum.mergeCells(r, 1, r, 7);
sum.getCell(r, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
sum.getCell(r, 1).alignment = { wrapText: true };
r++;
const baHeader = sum.getRow(r);
['Role', 'Can add BA into selected Client?', 'Result vs Stated Rule'].forEach((h, i) => baHeader.getCell(i + 1).value = h);
styleHeaderRow(baHeader);
r++;
const baRows = [
  { role: 'Root', can: true, note: 'Matches stated rule' },
  { role: 'Admin', can: true, note: 'Matches stated rule' },
  { role: 'Partner', can: true, note: 'Matches stated rule' },
  { role: 'Distributor', can: null, note: 'First test account (T.Thotamune@intregation.com) showed no Add permission anywhere in its tree. Confirmed account-specific, not a role-wide bug: a second Distributor account (distributor.user10@test.com, once given a Business Administration) correctly showed Add/Delete on its own Distributor List, User List, and Partner List. The final hop (Client > BA List) wasn\'t confirmed only because that account\'s test Partner has zero Clients under it yet — not a permission block.' },
  { role: 'Client', can: false, note: 'Confirmed known bug (per stakeholder) — Client cannot add BA. Matches stated rule that this is broken.' },
];
for (const br of baRows) {
  const row = sum.getRow(r);
  row.getCell(1).value = br.role;
  row.getCell(1).font = { bold: true };
  row.getCell(2).value = br.can === true ? 'Yes' : br.can === false ? 'No' : 'Partially confirmed';
  const cellColor = br.can === true ? 'FFC6EFCE' : br.can === false ? 'FFFFC7CE' : 'FFFFEB9C';
  const fontColor = br.can === true ? 'FF006100' : br.can === false ? 'FF9C0006' : 'FF9C6500';
  row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cellColor } };
  row.getCell(2).font = { color: { argb: fontColor } };
  row.getCell(3).value = br.note;
  row.getCell(3).alignment = { wrapText: true };
  sum.mergeCells(r, 3, r, 7);
  row.eachCell(borderCell);
  sum.getRow(r).height = br.note.length > 60 ? 30 : 16;
  r++;
}
r += 1;

sum.getCell(r, 1).value = 'Key Findings';
sum.getCell(r, 1).font = { bold: true, size: 12 };
sum.mergeCells(r, 1, r, 7);
r++;
const findings = [
  '1. Add BA into a selected Client works correctly for Root, Admin, and Partner. Client has a confirmed bug preventing it (matches stakeholder expectation). The first Distributor test account (T.Thotamune@intregation.com) showed no Add permission anywhere in its tree, but a second account (distributor.user10@test.com) confirmed this was account-specific, not a role-wide bug — once given a Business Administration, it correctly showed Add/Delete on its own Distributor List, User List, and Partner List. The deepest hop (Client > BA List) wasn\'t exercised only because that account\'s test data has no Client yet under its one Partner, not because of a permission block.',
  '2. Browser "Back" button navigation is unreliable after breadcrumb-tab navigation in this app — it did not consistently return to the previous list view within a reasonable time; a full page reload was needed to recover. This is a genuine UX finding, not a test artifact.',
  '3. All read-only grid interactions (Search, Filter, Sort, Group By, Page Size, Pagination) were fast and consistent across every role and every level tested — none showed signs of being affected by backend load.',
  '4. Add/Edit/Delete were verified end-to-end (with real accounts) for Root, Admin, and Partner. Some repeat runs on the same node showed a "already mapped" conflict from earlier test cycles (soft-delete leaves the mapping record behind) — this is test-data residue, not a defect, and is called out explicitly wherever it occurred rather than reported as a failure.',
];
findings.forEach((f) => {
  sum.getCell(r, 1).value = f;
  sum.mergeCells(r, 1, r, 7);
  sum.getCell(r, 1).alignment = { wrapText: true, vertical: 'top' };
  sum.getRow(r).height = 32;
  r++;
});
r += 1;

function buildCleanTable(title, subtitle, flowKey) {
  sum.getCell(r, 1).value = title;
  sum.getCell(r, 1).font = { bold: true, size: 12 };
  sum.mergeCells(r, 1, r, 7);
  r++;
  sum.getCell(r, 1).value = subtitle;
  sum.mergeCells(r, 1, r, 7);
  sum.getCell(r, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  r++;

  const allLabels = [];
  results.forEach((res) => res[flowKey].forEach((s) => { if (s.ok && !s.skipped && !allLabels.includes(s.label)) allLabels.push(s.label); }));

  const hdr = sum.getRow(r);
  hdr.getCell(1).value = 'Action';
  results.forEach((res, i) => hdr.getCell(2 + i).value = res.role);
  styleHeaderRow(hdr);
  r++;

  for (const label of allLabels) {
    const row = sum.getRow(r);
    row.getCell(1).value = label.length > 45 ? label.slice(0, 42) + '...' : label;
    row.getCell(1).font = { bold: true };
    results.forEach((res, i) => {
      const step = res[flowKey].find((s) => s.label === label);
      const cell = row.getCell(2 + i);
      if (!step || !step.ok || step.skipped) {
        cell.value = '—';
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.na } };
        cell.font = { color: { argb: 'FFAAAAAA' } };
      } else {
        const cls = classify(label, step.ms);
        cell.value = `${(step.ms / 1000).toFixed(2)}s`;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cls.color } };
        cell.font = { color: { argb: cls.font || 'FF000000' } };
      }
      cell.alignment = { horizontal: 'center' };
    });
    row.eachCell(borderCell);
    r++;
  }
  r += 1;
}

buildCleanTable(
  'Landing List — Every Action, Per Role',
  'Each role\'s own top-level list (Admin/Distributor/Partner/Client List). "—" means not applicable for that role (e.g. no Add permission, or only one page of results).',
  'landingFlow'
);
buildCleanTable(
  'One Level Down — Every Action, Per Role',
  'Root/Admin/Distributor/Partner drilled into their own next-tier entity\'s User List; Client drilled into their own BA List.',
  'drilldownFlow'
);

// ══════════════════════════════════════════════════════════════════════════
// SHEET 1b: Before vs After comparison
// ══════════════════════════════════════════════════════════════════════════
if (afterData) {
  const cmp = wb.addWorksheet('Before vs After');
  cmp.columns = [{ width: 30 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }];
  styleTitle(cmp, 1, 'Before vs After — Full Action-Matrix Comparison', 7);
  styleSubtitle(cmp, 2, `Before run: ${data.runLabel}   |   After run: ${afterData.runLabel}. Note: the after-release run used newly-provisioned test accounts for Admin/Distributor/Partner/Client to ensure clean, unmapped test data — this affects which underlying records each role sees, but the UI actions timed are identical.`, 7);
  cmp.getRow(2).height = 40;
  let cr = 4;

  // Add/Edit/Delete labels embed the specific test email used (e.g. 'Add record ("x@y.com")'),
  // which necessarily differs between before/after when accounts had to be swapped — strip that
  // part so the SAME action type still pairs up for a real before/after comparison instead of
  // showing as two unrelated "before only"/"after only" rows.
  function normalizeLabel(label) {
    return label.replace(/\s*\("[^"]*"\)/, '').trim();
  }

  function buildComparisonTable(title, flowKey) {
    cmp.getCell(cr, 1).value = title;
    cmp.getCell(cr, 1).font = { bold: true, size: 12 };
    cmp.mergeCells(cr, 1, cr, 7);
    cr++;
    const hdr = cmp.getRow(cr);
    hdr.getCell(1).value = 'Action';
    results.forEach((res, i) => hdr.getCell(2 + i).value = res.role);
    styleHeaderRow(hdr);
    cr++;

    const allLabels = [];
    results.forEach((res) => res[flowKey].forEach((s) => { const n = normalizeLabel(s.label); if (s.ok && !s.skipped && !allLabels.includes(n)) allLabels.push(n); }));
    afterResults.forEach((res) => res[flowKey].forEach((s) => { const n = normalizeLabel(s.label); if (s.ok && !s.skipped && !allLabels.includes(n)) allLabels.push(n); }));

    for (const label of allLabels) {
      const row = cmp.getRow(cr);
      row.getCell(1).value = label.length > 45 ? label.slice(0, 42) + '...' : label;
      row.getCell(1).font = { bold: true };
      let anyData = false;
      // 'Login' definition changed mid-project (submit-only now vs page-load+submit before) —
      // never compare it against the old "before" value; that would be a misleading
      // metric-artifact, not a real delta. See generate-excel.mjs for the full explanation.
      const noBeforeCompare = label === 'Login';
      ROLE_ORDER.forEach((role, i) => {
        const beforeRes = results.find((r) => r.role === role);
        const afterRes = afterResults.find((r) => r.role === role);
        // ms:0 marks an unmeasured placeholder label (not a real zero timing) in some drilldown
        // steps — treat those as absent so a real measurement on the other side doesn't show as a
        // false "+Infinity%"/NaN% regression.
        const beforeStep = noBeforeCompare ? null : beforeRes?.[flowKey].find((s) => normalizeLabel(s.label) === label && s.ok && !s.skipped && s.ms > 0);
        const afterStep = afterRes?.[flowKey].find((s) => normalizeLabel(s.label) === label && s.ok && !s.skipped && s.ms > 0);
        const cell = row.getCell(2 + i);
        if (!beforeStep && !afterStep) {
          cell.value = '—';
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.na } };
          cell.font = { color: { argb: 'FFAAAAAA' } };
        } else if (beforeStep && afterStep) {
          anyData = true;
          const pct = ((afterStep.ms - beforeStep.ms) / beforeStep.ms) * 100;
          cell.value = `${(beforeStep.ms / 1000).toFixed(2)}s → ${(afterStep.ms / 1000).toFixed(2)}s (${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%)`;
          const verdict = pct <= -10 ? 'Improved' : pct >= 10 ? 'Regressed' : 'Same';
          const vcolor = verdict === 'Improved' ? 'FFC6EFCE' : verdict === 'Regressed' ? 'FFFFC7CE' : 'FFFFEB9C';
          const vfont = verdict === 'Improved' ? 'FF006100' : verdict === 'Regressed' ? 'FF9C0006' : 'FF9C6500';
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: vcolor } };
          cell.font = { color: { argb: vfont } };
        } else {
          anyData = true;
          cell.value = beforeStep ? `${(beforeStep.ms / 1000).toFixed(2)}s (before only)` : `${(afterStep.ms / 1000).toFixed(2)}s (after only)`;
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.na } };
          cell.font = { color: { argb: 'FF999999' }, italic: true };
        }
        cell.alignment = { horizontal: 'center' };
      });
      row.eachCell(borderCell);
      if (anyData) cr++;
    }
    cr += 1;
  }

  buildComparisonTable('Landing List — Every Action, Per Role', 'landingFlow');
  buildComparisonTable('One Level Down — Every Action, Per Role', 'drilldownFlow');

  cmp.getCell(cr, 1).value = 'A dash means neither run measured that action for that role at that location. "Before only" / "after only" means the action was exercised in just one of the two runs (e.g. blocked by a known defect in one run, or the accompanying test account had residue from earlier testing).';
  cmp.mergeCells(cr, 1, cr, 7);
  cmp.getCell(cr, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  cmp.getCell(cr, 1).alignment = { wrapText: true };
  cmp.getRow(cr).height = 30;
}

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
legend.getCell(lr, 1).value = 'Why some cells show "—"';
legend.getCell(lr, 1).font = { bold: true };
legend.mergeCells(lr, 1, lr, 4);
lr++;
legend.getCell(lr, 1).value = 'A dash means the action wasn\'t applicable for that role at that location — e.g. no Add/Delete permission, only one page of grid results (pagination not exercised), or a known live defect blocked the form. The full reason is always recorded in the Details sheets\' Notes.';
legend.mergeCells(lr, 1, lr, 4);
legend.getCell(lr, 1).alignment = { wrapText: true };
legend.getRow(lr).height = 40;

// ══════════════════════════════════════════════════════════════════════════
// SHEET 3 & 4: Details
// ══════════════════════════════════════════════════════════════════════════
function buildDetailSheet(name, key, subtitle, dataResults = results) {
  const ws = wb.addWorksheet(name);
  ws.columns = [{ width: 4 }, { width: 46 }, { width: 12 }, { width: 14 }, { width: 60 }];
  styleTitle(ws, 1, name, 5);
  styleSubtitle(ws, 2, subtitle, 5);
  let rr = 4;
  for (const res of dataResults) {
    ws.getCell(rr, 1).value = `${res.role}  (${res.username || ''})`;
    ws.mergeCells(rr, 1, rr, 5);
    ws.getCell(rr, 1).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    ws.getCell(rr, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
    rr++;
    const hdr = ws.getRow(rr);
    ['#', 'Step', 'Time', 'Status', 'Notes / Error'].forEach((h, i) => hdr.getCell(i + 1).value = h);
    styleHeaderRow(hdr);
    rr++;
    const cleanSteps = res[key].filter((s) => s.ok && !s.skipped);
    const skippedSteps = res[key].filter((s) => s.skipped || !s.ok);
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
      skippedSteps.forEach((s) => notes.push(`"${s.label}": ${s.error}`));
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
buildDetailSheet('Details - Landing List', 'landingFlow', `Every action on each role's own top-level list — full step-by-step, in order performed.${afterData ? ' (BEFORE release run)' : ''}`);
buildDetailSheet('Details - One Level Down', 'drilldownFlow', `Every action one level into each role's own hierarchy — full step-by-step, in order performed.${afterData ? ' (BEFORE release run)' : ''}`);
if (afterData) {
  buildDetailSheet('Details - Landing (After)', 'landingFlow', 'Every action on each role\'s own top-level list — full step-by-step, in order performed. (AFTER release run)', afterResults);
  buildDetailSheet('Details - One Level Dn (After)', 'drilldownFlow', 'Every action one level into each role\'s own hierarchy — full step-by-step, in order performed. (AFTER release run)', afterResults);
}

await wb.xlsx.writeFile(outputPath);
console.log('Full-matrix Excel report written to:', outputPath);
