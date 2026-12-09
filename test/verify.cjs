/* ReceiptSnap Phase 1 self-check (Node). Covers syntax, JSON, CJK scan, compliance
   forbidden words, CSV/JSON export logic, summary aggregation, extract mock shape.
   CRUD + IndexedDB persistence are covered by the browser functional test. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, label) {
  if (cond) { pass++; console.log('  OK  ' + label); }
  else { fail++; console.log('  FAIL ' + label); }
}

// --- 1. Syntax check every .js (classic IIFE => new Function throws on syntax error) ---
const jsFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.js')) jsFiles.push(p);
  }
})(ROOT);
let syntaxOk = true;
for (const f of jsFiles) {
  try { new Function(fs.readFileSync(f, 'utf8')); } catch (e) { syntaxOk = false; console.log('  SYNTAX FAIL ' + f + ': ' + e.message); }
}
ok(syntaxOk, 'node --check equivalent: all ' + jsFiles.length + ' .js files parse');

// --- 2. manifest JSON valid + required fields ---
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
ok(manifest.display === 'standalone', 'manifest display=standalone');
ok(manifest.categories && manifest.categories.includes('productivity') && manifest.categories.includes('utilities'), 'manifest categories includes productivity,utilities');
ok(manifest.icons && manifest.icons.length >= 3, 'manifest has >=3 icons');
ok(manifest.icons.some((i) => i.sizes === '512x512'), 'manifest has 512 icon');

// --- 3. CJK scan over all text files (user-visible requirement: 0) ---
const textExts = new Set(['.js', '.html', '.css', '.json', '.webmanifest', '.md']);
const allText = [];
(function walk2(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk2(p);
    else if (textExts.has(path.extname(e.name))) allText.push(p);
  }
})(ROOT);
let cjk = 0;
for (const f of allText) {
  const t = fs.readFileSync(f, 'utf8');
  const m = t.match(/[\u4e00-\u9fff]/g);
  if (m) { cjk += m.length; console.log('  CJK in ' + f + ': ' + m.length); }
}
ok(cjk === 0, 'CJK scan: 0 hits across ' + allText.length + ' text files');

// --- 4. Compliance forbidden words absent ---
const BANNED = ['tax deduction', 'tax savings', 'file your taxes', 'accounting-grade',
  'deduction finder', 'deductible', 'photos never leave your device',
  'automated tax filing', 'tax compliance', 'tax deductible'];
let bannedHits = [];
for (const f of allText) {
  const t = fs.readFileSync(f, 'utf8').toLowerCase();
  for (const w of BANNED) { if (t.includes(w.toLowerCase())) bannedHits.push(f + ' -> ' + w); }
}
ok(bannedHits.length === 0, 'compliance forbidden words: 0 hits' + (bannedHits.length ? ' (' + bannedHits.join('; ') + ')' : ''));

// --- 5. Export logic (CSV/JSON) ---
globalThis.window = globalThis;
require(path.join(ROOT, 'js', 'export.js'));
const RSexport = globalThis.window.RSexport;
const sample = [
  { id: 1, merchant: 'Starbucks', dateISO: '2026-12-01', amountCents: 475, currency: 'USD', category: 'Food', note: null, source: 'manual' },
  { id: 2, merchant: 'Store, Inc.', dateISO: '2026-12-02', amountCents: 1250, currency: 'USD', category: 'Office', note: 'note, with comma', source: 'manual' }
];
const csv = RSexport.toCSV(sample);
ok(csv.split('\r\n')[0] === 'date,merchant,category,amount,currency,note,source', 'CSV header exact');
ok(csv.includes('2026-12-01,Starbucks,Food,4.75,USD,,manual'), 'CSV row: amount 2dp, no currency symbol, empty note');
ok(csv.includes('"Store, Inc.",Office,12.50,USD,"note, with comma",manual'), 'CSV escapes comma and quotes');
ok(!/[$]/.test(csv.split('\r\n')[1]), 'CSV amount has no currency symbol');
const j = JSON.parse(RSexport.toJSON(sample));
ok(Array.isArray(j) && j.length === 2 && j[0].merchant === 'Starbucks', 'JSON export round-trips');

// --- 6. Summary aggregation ---
require(path.join(ROOT, 'js', 'summary.js'));
const RSsummary = globalThis.window.RSsummary;
const agg = RSsummary.aggregate(sample);
ok(agg.totalCents === 1725, 'summary total = 1725 cents');
ok(agg.count === 2, 'summary count = 2');
ok(agg.byCategory.length === 2, 'summary groups by category');
ok(agg.byCategory[0].key === 'Office', 'summary sorts category by total desc');

// --- 7. Extract: provider matrix, schema validation, mock path ---
require(path.join(ROOT, 'js', 'extract.js'));
const RSextract = globalThis.window.RSextract;
ok(RSextract.PROVIDERS.gemini && RSextract.PROVIDERS.gemini.supported === true, 'provider matrix: gemini supported');
ok(RSextract.PROVIDERS.openai && RSextract.PROVIDERS.openai.supported === false, 'provider matrix: openai excluded (no browser CORS)');
ok(RSextract.PROVIDERS.anthropic && RSextract.PROVIDERS.anthropic.supported === false, 'provider matrix: anthropic excluded (CORS blocked)');
const good = RSextract.validateExtraction({ merchant: 'Cafe', date: '2026-12-01', amount: 4.75, currency: 'USD', category: 'Food', note: null });
ok(good.valid === true, 'validateExtraction accepts a valid record');
const bad = RSextract.validateExtraction({ merchant: null, date: '12/01/2026', amount: 4.756, category: 'Tax Deductible' });
ok(bad.valid === false && bad.errors.length >= 1, 'validateExtraction rejects bad date / non-2dp amount / bad category');
ok(RSextract.extractReceiptFromImage instanceof Function, 'extractReceiptFromImage is a function');
(async () => {
  const m = await RSextract.extractReceiptFromImage({}, { mock: true });
  ok(m.ok === true && m.data.source === 'ai' && m.data.amountCents === 475, 'mock extraction returns normalized data (amountCents 475, source ai)');
  const nok = await RSextract.extractReceiptFromImage({}, { provider: 'openai', mock: false, apiKey: 'x' });
  ok(nok.ok === false && /not supported/i.test(nok.error), 'unsupported provider is refused without proxy');

  // --- 8. Free-tier limit (soft, local) ---
  globalThis.localStorage = { _m: {}, getItem(k) { return this._m[k] == null ? null : this._m[k]; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
  require(path.join(ROOT, 'js', 'limit.js'));
  const RSlimit = globalThis.window.RSlimit;
  ok(RSlimit.MAX_FREE === 20, 'limit MAX_FREE = 20');
  RSlimit.reset();
  ok(RSlimit.remaining() === 20 && RSlimit.canExtract() === true, 'limit: fresh month allows extraction');
  for (let i = 0; i < 20; i++) RSlimit.recordUsage();
  ok(RSlimit.remaining() === 0 && RSlimit.canExtract() === false, 'limit: after 20 extractions, blocked');
  ok(RSlimit.getUsage() === 20, 'limit: usage count = 20');

  // --- 9. Icon files exist ---
  for (const s of ['44x44', '192x192', '512x512']) {
    const size = s.split('x')[0];
    ok(fs.existsSync(path.join(ROOT, 'icons', 'icon-' + size + '.png')), 'icon-' + size + '.png exists');
  }

  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail === 0 ? 0 : 1);
})();
