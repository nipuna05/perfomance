import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.join(__dirname, 'results');
const load = (f) => JSON.parse(fs.readFileSync(path.join(resultsDir, f), 'utf-8'));

const ROLE_ORDER = ['Root', 'Admin', 'Distributor', 'Partner', 'Client'];

function pct(before, after) {
  if (before == null || after == null || before === 0) return null;
  return ((after - before) / before) * 100;
}
function verdictOf(p) {
  if (p == null) return null;
  if (p <= -10) return 'good';
  if (p >= 10) return 'serious';
  return 'flat';
}

// ── Page 1: License Management main flow (measure.mjs) ──────────────────────
function buildMainFlow() {
  const before = load('before-release-FINAL.json');
  const after = load('after-release-FINAL.json');
  const actions = [
    // 'Login' definition changed mid-project: it used to time sign-in-page-load + submit
    // combined; now it's submit-only (click Sign In -> home loaded), matching manual testing.
    // The old "before" value measured something different, so it's deliberately NOT used here
    // (noBeforeCompare) - showing a delta against it would be a misleading metric-artifact, not
    // a real improvement. 'Sign-in Page Load' is the new, separately-tracked companion metric.
    { key: 'Login', match: (s) => s.label === 'Login', noBeforeCompare: true },
    { key: 'Sign-in Page Load', match: (s) => s.label === 'Page Load - Sign In page', noBeforeCompare: true },
    { key: 'Page Load', match: (s) => s.label === 'Page Load - License Management' },
    { key: 'Breadcrumb Nav', match: (s) => s.label.startsWith('Breadcrumb tab navigation') },
    { key: 'Search', match: (s) => s.label.startsWith('Search') },
    { key: 'Filter', match: (s) => s.label.startsWith('Filter') },
    { key: 'Sort', match: (s) => s.label.startsWith('Sort') },
    { key: 'Page Size', match: (s) => s.label.startsWith('Page size') },
  ];
  const rows = actions.map((a) => {
    const cells = {};
    for (const role of ROLE_ORDER) {
      const b = before.results.find((r) => r.role === role)?.flow.find((s) => a.match(s) && s.ok);
      const af = after.results.find((r) => r.role === role)?.flow.find((s) => a.match(s) && s.ok);
      const bMs = a.noBeforeCompare ? null : (b ? b.ms / 1000 : null);
      const aMs = af ? af.ms / 1000 : null;
      const p = pct(bMs, aMs);
      cells[role] = { before: bMs, after: aMs, pct: p, verdict: verdictOf(p) };
    }
    return { action: a.key, cells };
  });
  return { title: 'License Management — main flow', subtitle: 'Login through core grid actions, every role.', rows };
}

// ── Page 2: BA List (measure-ba.mjs) ─────────────────────────────────────────
function buildBaList() {
  const before = load('before-release-ba-FINAL.json');
  const after = load('after-release-ba-FINAL.json');
  const roles = ['Root', 'Distributor'];
  const actions = [
    { key: 'Navigate to BA List', match: (s) => s.label.startsWith('Navigate to BA List') },
    { key: 'Search', match: (s) => s.label.startsWith('Search') },
    { key: 'Filter', match: (s) => s.label.startsWith('Filter') },
    { key: 'Sort', match: (s) => s.label.startsWith('Sort') },
    { key: 'Page Size', match: (s) => s.label.startsWith('Page size') },
  ];
  const rows = actions.map((a) => {
    const cells = {};
    for (const role of roles) {
      const b = before.results.find((r) => r.role === role)?.flow.find((s) => a.match(s) && s.ok);
      const af = after.results.find((r) => r.role === role)?.flow.find((s) => a.match(s) && s.ok);
      const bMs = b ? b.ms / 1000 : null;
      const aMs = af ? af.ms / 1000 : null;
      const p = pct(bMs, aMs);
      cells[role] = { before: bMs, after: aMs, pct: p, verdict: verdictOf(p) };
    }
    return { action: a.key, cells };
  });
  return { title: 'BA List module', subtitle: 'Root (full access) and Distributor (view-only) — read actions.', roles, rows };
}

// ── Page 3: User List Add/Delete by hierarchy level (measure-userlist-ba.mjs) ─
function buildUserListBa() {
  const before = load('before-release-userlist-ba-FINAL.json');
  const after = load('after-release-userlist-ba-FINAL.json');
  const levels = ['Admin', 'Distributor', 'Partner', 'Client', 'BA'];
  const actions = [
    { key: 'Navigate', match: (s) => s.label.startsWith('Navigate') },
    { key: 'Search', match: (s) => s.label.startsWith('Search') },
    { key: 'Filter', match: (s) => s.label.startsWith('Filter') },
    { key: 'Sort', match: (s) => s.label.startsWith('Sort') },
    { key: 'Page Size', match: (s) => s.label.startsWith('Page size') },
    { key: 'Add', match: (s) => s.label.startsWith('Add') },
    { key: 'Delete', match: (s) => s.label.startsWith('Delete') },
  ];
  const rows = actions.map((a) => {
    const cells = {};
    for (const level of levels) {
      const b = before.results.find((r) => r.level === level)?.flow.find((s) => a.match(s) && s.ok);
      const af = after.results.find((r) => r.level === level)?.flow.find((s) => a.match(s) && s.ok);
      const bMs = b ? b.ms / 1000 : null;
      const aMs = af ? af.ms / 1000 : null;
      const p = pct(bMs, aMs);
      cells[level] = { before: bMs, after: aMs, pct: p, verdict: verdictOf(p) };
    }
    return { action: a.key, cells };
  });
  return { title: 'Add / Delete — by hierarchy level', subtitle: 'Real accounts, every level from Admin down to BA.', roles: levels, rows };
}

// ── Page 4 & 5: Full action matrix (measure-full-matrix.mjs) ────────────────
function normalizeLabel(label) {
  return label.replace(/\s*\("[^"]*"\)/, '').trim();
}
function buildFullMatrix(flowKey, title, subtitle) {
  const before = load('before-release-full-matrix-FINAL.json');
  const after = load('after-release-full-matrix-FINAL.json');
  const labels = [];
  before.results.forEach((r) => r[flowKey].forEach((s) => { const n = normalizeLabel(s.label); if (s.ok && !s.skipped && !labels.includes(n)) labels.push(n); }));
  after.results.forEach((r) => r[flowKey].forEach((s) => { const n = normalizeLabel(s.label); if (s.ok && !s.skipped && !labels.includes(n)) labels.push(n); }));

  // 'Login' definition changed mid-project (see buildMainFlow) - never compare its "before"
  // value here either, same reasoning: it would be a misleading metric-artifact, not a real delta.
  const rows = labels.map((label) => {
    const noBeforeCompare = label === 'Login';
    const cells = {};
    let anyData = false;
    for (const role of ROLE_ORDER) {
      const b = before.results.find((r) => r.role === role)?.[flowKey].find((s) => normalizeLabel(s.label) === label && s.ok && !s.skipped && s.ms > 0);
      const af = after.results.find((r) => r.role === role)?.[flowKey].find((s) => normalizeLabel(s.label) === label && s.ok && !s.skipped && s.ms > 0);
      const bMs = noBeforeCompare ? null : (b ? b.ms / 1000 : null);
      const aMs = af ? af.ms / 1000 : null;
      if (bMs != null || aMs != null) anyData = true;
      const p = pct(bMs, aMs);
      cells[role] = { before: bMs, after: aMs, pct: p, verdict: verdictOf(p) };
    }
    return { action: label, cells, anyData };
  }).filter((r) => r.anyData);

  return { title, subtitle, rows };
}

const pages = [
  buildMainFlow(),
  buildBaList(),
  buildUserListBa(),
  buildFullMatrix('landingFlow', 'Full action matrix — landing list', 'Every role\'s own top-level list: nav, sort, filter, search, group-by, page size, pagination.'),
  buildFullMatrix('drilldownFlow', 'Full action matrix — one level down', 'Drilled one hierarchy level into each role\'s own sub-list; Client into its own BA List.'),
];

fs.writeFileSync(path.join(resultsDir, 'dashboard-data.json'), JSON.stringify(pages, null, 2));
console.log('Written to results/dashboard-data.json');
pages.forEach((p) => console.log('-', p.title, '|', p.rows.length, 'actions', '|', (p.roles || ROLE_ORDER).join(', ')));
