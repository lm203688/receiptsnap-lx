/* ReceiptSnap main app. Phase 1: manual ledger, summaries, export. All user-visible text is English. */
(function () {
  'use strict';

  const CATEGORIES = ['Food', 'Travel', 'Software', 'Office', 'Utilities', 'Entertainment', 'Medical', 'Education', 'Transportation', 'Other'];

  // Phase 2 abstraction point: all reads/writes go through this service.
  const receiptService = {
    list: () => window.RSdb.getAll(),
    add: (rec) => window.RSdb.add(rec),
    update: (id, changes) => window.RSdb.update(id, changes),
    remove: (id) => window.RSdb.remove(id)
  };

  const state = {
    receipts: [],
    editingId: null,
    period: 'week'
  };

  const $ = (id) => document.getElementById(id);

  function money(cents) {
    return '$' + ((cents || 0) / 100).toFixed(2);
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function populateCategories() {
    const sel = $('field-category');
    sel.innerHTML = '';
    for (const c of CATEGORIES) {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      sel.appendChild(opt);
    }
    sel.value = 'Food';
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + name));
    document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  }

  // ---------- Ledger ----------
  function sortReceipts(list) {
    return list.slice().sort((a, b) => (a.dateISO < b.dateISO ? 1 : a.dateISO > b.dateISO ? -1 : (b.id || 0) - (a.id || 0)));
  }

  function renderLedger() {
    const list = sortReceipts(state.receipts);
    const wrap = $('ledger-list');
    $('ledger-count').textContent = list.length === 1 ? '1 receipt' : list.length + ' receipts';
    if (list.length === 0) {
      wrap.innerHTML = '<div class="empty">No receipts yet. Add your first receipt to start the ledger.</div>';
      return;
    }
    const rows = list.map((r) => {
      const safe = String(r.merchant || 'Unknown').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const note = String(r.note || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      return '<tr>' +
        '<td class="date">' + (r.dateISO || '') + '</td>' +
        '<td class="merchant">' + safe + '</td>' +
        '<td><span class="badge">' + (r.category || 'Other') + '</span></td>' +
        '<td class="amount">' + money(r.amountCents) + '</td>' +
        '<td class="note">' + note + '</td>' +
        '<td class="actions">' +
        '<button class="link" data-act="edit" data-id="' + r.id + '">Edit</button> ' +
        '<button class="link danger" data-act="del" data-id="' + r.id + '">Delete</button>' +
        '</td></tr>';
    }).join('');
    wrap.innerHTML = rows;
  }

  // ---------- Add / edit form ----------
  function resetForm() {
    state.editingId = null;
    $('field-merchant').value = '';
    $('field-date').value = todayISO();
    $('field-amount').value = '';
    $('field-note').value = '';
    populateCategories();
    $('form-title').textContent = 'Add receipt';
    $('cancel-edit').classList.add('hidden');
    $('form-error').classList.add('hidden');
  }

  function onFormSubmit(e) {
    e.preventDefault();
    const merchant = $('field-merchant').value.trim();
    const dateISO = $('field-date').value;
    const amountRaw = $('field-amount').value.trim();
    const category = $('field-category').value;
    const note = $('field-note').value.trim();
    const errEl = $('form-error');
    errEl.classList.add('hidden');

    const amount = parseFloat(String(amountRaw).replace(/,/g, '.'));
    if (!merchant) { errEl.textContent = 'Merchant is required.'; errEl.classList.remove('hidden'); return; }
    if (!dateISO) { errEl.textContent = 'Date is required.'; errEl.classList.remove('hidden'); return; }
    if (!isFinite(amount) || amount <= 0) { errEl.textContent = 'Amount must be a positive number.'; errEl.classList.remove('hidden'); return; }

    const amountCents = Math.round(amount * 100);
    const now = Date.now();
    if (state.editingId) {
      receiptService.update(state.editingId, { merchant, dateISO, amountCents, category, note, updatedAt: now })
        .then(reload).catch(() => showError('Could not save the change.'));
    } else {
      receiptService.add({ merchant, dateISO, amountCents, currency: 'USD', category, note, thumbDataUrl: null, source: 'manual', createdAt: now, updatedAt: now })
        .then(reload).catch(() => showError('Could not add the receipt.'));
    }
  }

  function onEdit(id) {
    const rec = state.receipts.find((r) => r.id === id);
    if (!rec) return;
    state.editingId = id;
    $('field-merchant').value = rec.merchant || '';
    $('field-date').value = rec.dateISO || todayISO();
    $('field-amount').value = ((rec.amountCents || 0) / 100).toFixed(2);
    $('field-note').value = rec.note || '';
    populateCategories();
    $('field-category').value = CATEGORIES.includes(rec.category) ? rec.category : 'Other';
    $('form-title').textContent = 'Edit receipt #' + id;
    $('cancel-edit').classList.remove('hidden');
    $('form-error').classList.add('hidden');
    switchTab('add');
  }

  function onDelete(id) {
    const rec = state.receipts.find((r) => r.id === id);
    if (!rec) return;
    if (!confirm('Delete this receipt from your ledger? This cannot be undone.')) return;
    receiptService.remove(id).then(reload).catch(() => showError('Could not delete the receipt.'));
  }

  // ---------- Summary ----------
  function renderSummary() {
    const now = new Date();
    let range = null;
    let label = '';
    if (state.period === 'week') {
      const s = window.RSsummary.startOfWeek(now);
      const e = new Date(s.getTime() + 7 * 86400000);
      range = { s, e };
      label = 'This week';
    } else if (state.period === 'month') {
      const s = window.RSsummary.startOfMonth(now);
      const e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
      range = { s, e };
      label = 'This month';
    } else {
      range = null;
      label = 'All time';
    }
    const filtered = range ? window.RSsummary.inRange(state.receipts, range.s, range.e) : state.receipts;
    const agg = window.RSsummary.aggregate(filtered);

    $('summary-total').textContent = money(agg.totalCents);
    $('summary-count').textContent = agg.count + ' receipt' + (agg.count === 1 ? '' : 's');
    $('summary-label').textContent = label;

    const catRows = agg.byCategory.map((x) =>
      '<tr><td>' + x.key + '</td><td>' + x.count + '</td><td class="amount">' + money(x.totalCents) + '</td></tr>').join('');
    const merRows = agg.byMerchant.map((x) =>
      '<tr><td>' + x.key + '</td><td>' + x.count + '</td><td class="amount">' + money(x.totalCents) + '</td></tr>').join('');

    $('summary-category-body').innerHTML = catRows || '<tr><td colspan="3" class="muted">No receipts in this period.</td></tr>';
    $('summary-merchant-body').innerHTML = merRows || '<tr><td colspan="3" class="muted">No receipts in this period.</td></tr>';

    document.querySelectorAll('#summary-period button').forEach((b) => b.classList.toggle('active', b.dataset.period === state.period));
  }

  // ---------- Export ----------
  function exportCSV() {
    if (state.receipts.length === 0) { alert('No receipts to export.'); return; }
    const name = 'receiptsnap-' + todayISO() + '.csv';
    window.RSexport.download(name, 'text/csv;charset=utf-8', '\ufeff' + window.RSexport.toCSV(state.receipts));
    $('export-note').textContent = 'Exported ' + state.receipts.length + ' receipt(s) to ' + name + '.';
  }

  function exportJSON() {
    if (state.receipts.length === 0) { alert('No receipts to export.'); return; }
    const name = 'receiptsnap-' + todayISO() + '.json';
    window.RSexport.download(name, 'application/json', window.RSexport.toJSON(state.receipts));
    $('export-note').textContent = 'Exported ' + state.receipts.length + ' receipt(s) to ' + name + '.';
  }

  const AI_KEY_SESSION = 'receiptsnap_ai_key';

  function populateProviderSelect() {
    const sel = $('ai-provider');
    sel.innerHTML = '';
    for (const [id, p] of Object.entries(window.RSextract.PROVIDERS)) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = p.supported ? p.label : p.label + ' (not supported in browser)';
      opt.disabled = !p.supported;
      sel.appendChild(opt);
    }
    sel.value = 'gemini';
  }

  function loadKey() {
    try { $('ai-key').value = sessionStorage.getItem(AI_KEY_SESSION) || ''; } catch (e) {}
  }

  function saveKey(key) {
    try { sessionStorage.setItem(AI_KEY_SESSION, key); } catch (e) {}
  }

  async function onScan() {
    const status = $('scan-status');
    const file = $('scan-file').files[0];
    if (!file) { status.textContent = 'Choose an image first.'; return; }
    if (!window.RSlicense.isPro() && !window.RSlimit.canExtract()) {
      status.textContent = 'AI extraction limit reached for this month — manual entry is always free.';
      return;
    }
    const provider = $('ai-provider').value;
    const key = (sessionStorage.getItem(AI_KEY_SESSION) || '').trim();
    const mock = $('ai-mock').checked;
    if (!mock && !key) { status.textContent = 'No API key. Add your key in AI settings (or enable mock mode).'; return; }
    status.textContent = 'Extracting... this may take a few seconds.';
    $('scan-btn').disabled = true;
    const res = await window.RSextract.extractReceiptFromImage(file, { provider, apiKey: key, mock });
    $('scan-btn').disabled = false;
    if (!res.ok) { status.textContent = res.error; return; }
    const d = res.data;
    state.editingId = null;
    $('field-merchant').value = d.merchant || '';
    $('field-date').value = d.dateISO || todayISO();
    $('field-amount').value = d.amountCents == null ? '' : (d.amountCents / 100).toFixed(2);
    $('field-note').value = d.note || '';
    populateCategories();
    $('field-category').value = CATEGORIES.includes(d.category) ? d.category : 'Other';
    $('form-title').textContent = 'Add receipt (AI extraction — review before saving)';
    $('cancel-edit').classList.add('hidden');
    $('form-error').classList.add('hidden');
    status.textContent = 'Filled from AI. Review the fields, then save.';
    if (!mock) window.RSlimit.recordUsage();
    switchTab('add');
  }

  async function onTestConnection() {
    const provider = $('ai-provider').value;
    const key = $('ai-key').value.trim();
    $('ai-status').textContent = 'Testing connection...';
    const r = await window.RSextract.testConnection(provider, key);
    $('ai-status').textContent = r.message;
    if (r.ok) saveKey(key);
  }

  function onForgetKey() {
    try { sessionStorage.removeItem(AI_KEY_SESSION); } catch (e) {}
    $('ai-key').value = '';
    $('ai-status').textContent = 'Key forgotten. It is no longer stored for this session.';
  }

  async function onVerifyLicense() {
    const statusEl = $('rs-status');
    const key = $('rs-key').value;
    statusEl.textContent = 'Verifying…';
    const r = await window.RSlicense.verifyLicense(key);
    statusEl.textContent = r.valid ? 'Pro is active. Unlimited AI is unlocked.' : (r.error || 'Invalid license key.');
  }

  function showError(msg) {
    const errEl = $('form-error');
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }

  function reload() {
    return receiptService.list().then((list) => {
      state.receipts = list;
      renderLedger();
      renderSummary();
      resetForm();
    });
  }

  function init() {
    populateCategories();
    populateProviderSelect();
    loadKey();
    $('field-date').value = todayISO();

    $('add-form').addEventListener('submit', onFormSubmit);
    $('cancel-edit').addEventListener('click', resetForm);
    $('scan-btn').addEventListener('click', () => $('scan-file').click());
    $('scan-file').addEventListener('change', onScan);
    $('ai-test').addEventListener('click', onTestConnection);
    $('ai-forget').addEventListener('click', onForgetKey);
    $('ai-upgrade').addEventListener('click', () => window.RSlicense.openCheckout());
    $('rs-verify').addEventListener('click', onVerifyLicense);
    $('ledger-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.act === 'edit') onEdit(id);
      else if (btn.dataset.act === 'del') onDelete(id);
    });
    document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    document.querySelectorAll('#summary-period button').forEach((b) => b.addEventListener('click', () => { state.period = b.dataset.period; renderSummary(); }));
    $('export-csv').addEventListener('click', exportCSV);
    $('export-json').addEventListener('click', exportJSON);

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
    }

    reload();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
