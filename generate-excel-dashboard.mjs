import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Excel companion to the HTML performance dashboard — same data (results/dashboard-data.json,
// produced by build-dashboard-data.mjs), same per-page/per-role before-vs-after breakdown, one
// sheet per page. Run build-dashboard-data.mjs first if the underlying measurements changed.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const inputPath = process.argv[2] || path.join(__dirname, 'results', 'dashboard-data.json');
const outputPathArg = process.argv[3] || path.join(__dirname, 'reports', 'FlexForce_Performance_Dashboard.xlsx');
const explicitTimestamp = process.argv[4] || null;

function withTimestamp(filePath, ts) {
  const stamp = ts || new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '').replace('T', '_');
  const ext = path.extname(filePath);
  const base = filePath.slice(0, -ext.length);
  return `${base}_${stamp}${ext}`;
}
const outputPath = withTimestamp(outputPathArg, explicitTimestamp);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });

const pages = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));

const COLORS = {
  headerBg: 'FF1F4E78', headerFont: 'FFFFFFFF', titleBg: 'FF203864',
  good: 'FFC6EFCE', goodFont: 'FF006100',
  serious: 'FFFFC7CE', seriousFont: 'FF9C0006',
  flat: 'FFFFFFFF', flatFont: 'FF52514E',
  onesided: 'FFF2F2F2', onesidedFont: 'FF898781',
  empty: 'FFFAFAFA',
};

function styleTitle(ws, rowNum, text, span) {
  ws.mergeCells(rowNum, 1, rowNum, span);
  const cell = ws.getCell(rowNum, 1);
  cell.value = text;
  cell.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.titleBg } };
  cell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(rowNum).height = 26;
}
function styleSubtitle(ws, rowNum, text, span) {
  ws.mergeCells(rowNum, 1, rowNum, span);
  const cell = ws.getCell(rowNum, 1);
  cell.value = text;
  cell.font = { italic: true, size: 10, color: { argb: 'FF666666' } };
  cell.alignment = { wrapText: true };
}
function styleHeaderRow(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.headerFont } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  });
  row.height = 28;
}
function borderCell(cell) {
  cell.border = { top: { style: 'thin', color: { argb: 'FFD0D0D0' } }, bottom: { style: 'thin', color: { argb: 'FFD0D0D0' } }, left: { style: 'thin', color: { argb: 'FFD0D0D0' } }, right: { style: 'thin', color: { argb: 'FFD0D0D0' } } };
}

function fmtCell(cell) {
  if (!cell || (cell.before == null && cell.after == null)) return { value: '—', bg: COLORS.empty, font: 'FFCCCCCC' };
  if (cell.before != null && cell.after != null) {
    const sign = cell.pct >= 0 ? '+' : '';
    const text = `${cell.before.toFixed(2)}s → ${cell.after.toFixed(2)}s (${sign}${cell.pct.toFixed(0)}%)`;
    if (cell.verdict === 'good') return { value: text, bg: COLORS.good, font: COLORS.goodFont };
    if (cell.verdict === 'serious') return { value: text, bg: COLORS.serious, font: COLORS.seriousFont };
    return { value: text, bg: COLORS.flat, font: COLORS.flatFont };
  }
  if (cell.before != null) return { value: `${cell.before.toFixed(2)}s (before only)`, bg: COLORS.onesided, font: COLORS.onesidedFont, italic: true };
  return { value: `${cell.after.toFixed(2)}s (after only)`, bg: COLORS.onesided, font: COLORS.onesidedFont, italic: true };
}

const wb = new ExcelJS.Workbook();
wb.creator = 'FlexForce Performance Testing';

// ── Cover / summary sheet ────────────────────────────────────────────────────
const cover = wb.addWorksheet('Summary');
cover.columns = [{ width: 46 }, { width: 60 }];
styleTitle(cover, 1, 'FlexForce — Performance Trend (Full Detail)', 2);
styleSubtitle(cover, 2, 'Before-release baseline (14 Jul) vs. current measurement (16 Jul, after a further release), run in the same time-of-day window (1:35pm–4:46pm) on both dates to control for server-load variation. Every page and every action, per role — see one sheet per module below.', 2);
let cr = 4;
cover.getCell(cr, 1).value = 'Headline result';
cover.getCell(cr, 1).font = { bold: true, size: 12 };
cr++;
cover.getCell(cr, 1).value = 'Login: 1.49s average (Root, Admin, Distributor, Partner, Client: 1.47s-1.52s)';
cover.getCell(cr, 2).value = 'Fast & stable (new metric, no prior baseline)';
cover.getCell(cr, 2).font = { bold: true, color: { argb: COLORS.goodFont } };
cr += 2;
cover.getCell(cr, 1).value = 'Sheets in this workbook';
cover.getCell(cr, 1).font = { bold: true, size: 12 };
cr++;
pages.forEach((p) => {
  cover.getCell(cr, 1).value = p.title;
  cover.getCell(cr, 2).value = p.subtitle;
  cover.getCell(cr, 2).font = { color: { argb: 'FF666666' }, italic: true };
  cr++;
});
cr += 1;
cover.getCell(cr, 1).value = 'Methodology & caveats';
cover.getCell(cr, 1).font = { bold: true, size: 12 };
cr++;
const notes = [
  'A further release shipped between the last check (15 Jul) and this one. The 15 Jul time-matched run (Page Load -24.8%, no other significant change) is now superseded - see the Run History section of the HTML dashboard. This workbook compares the current state directly against the original 14 Jul baseline.',
  '"Login" methodology was corrected this round: it previously combined the sign-in page\'s own load time with the actual login action, which inflated it and made it look regressed/unstable across runs. Splitting them out shows the real login action is fast and highly consistent (~1.5s, matching manual stopwatch testing) - the earlier "regression" was a measurement artifact. Sign-in page load (~3.5s) is now tracked separately with no prior baseline yet.',
  'Filter regressed a modest +15% on average; Page Load, Search, Sort, Page Size, and Breadcrumb Navigation are all within normal variance (no significant change).',
  'Time-matched: both runs captured in the same afternoon window (1:35pm-4:46pm) to control for server-load-by-time-of-day - an earlier same-day attempt at a different time showed no measurable change anywhere, which is why this matters.',
  'Known pre-existing defect: "Add New Record" on each role\'s own top-level list still 404s on a backend lookup (lic-type), unchanged across every round so far.',
  'Delete is a soft delete on every User List (confirmed via network trace); BA List Delete is a genuine hard delete.',
  '"(before only)" / "(after only)" means that action was only exercised in one of the two runs. A dash means neither run measured it for that role.',
];
notes.forEach((n) => {
  cover.mergeCells(cr, 1, cr, 2);
  cover.getCell(cr, 1).value = `• ${n}`;
  cover.getCell(cr, 1).alignment = { wrapText: true };
  cover.getCell(cr, 1).font = { size: 10, color: { argb: 'FF666666' } };
  cover.getRow(cr).height = 30;
  cr++;
});

// ── One sheet per page ───────────────────────────────────────────────────────
pages.forEach((page) => {
  const safe = page.title.replace(/[*?:\\/[\]]/g, '-');
  const name = safe.length > 31 ? safe.slice(0, 31) : safe;
  const ws = wb.addWorksheet(name);
  const roles = page.roles || ['Root', 'Admin', 'Distributor', 'Partner', 'Client'];
  ws.columns = [{ width: 34 }, ...roles.map(() => ({ width: 26 }))];
  styleTitle(ws, 1, page.title, roles.length + 1);
  styleSubtitle(ws, 2, page.subtitle, roles.length + 1);
  let r = 4;
  const hdr = ws.getRow(r);
  hdr.getCell(1).value = 'Action';
  roles.forEach((role, i) => hdr.getCell(2 + i).value = role);
  styleHeaderRow(hdr);
  r++;
  page.rows.forEach((row) => {
    const wsRow = ws.getRow(r);
    wsRow.getCell(1).value = row.action;
    wsRow.getCell(1).font = { bold: true };
    roles.forEach((role, i) => {
      const f = fmtCell(row.cells[role]);
      const cell = wsRow.getCell(2 + i);
      cell.value = f.value;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f.bg } };
      cell.font = { color: { argb: f.font }, italic: !!f.italic };
      cell.alignment = { horizontal: 'center' };
    });
    wsRow.eachCell(borderCell);
    r++;
  });
});

await wb.xlsx.writeFile(outputPath);
console.log('Dashboard Excel written to:', outputPath);
