/* ReceiptSnap export helpers: accountant-friendly CSV and JSON. */
(function () {
  'use strict';

  const CSV_HEADER = 'date,merchant,category,amount,currency,note,source';

  function csvField(v) {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(receipts) {
    const rows = [CSV_HEADER];
    for (const r of receipts) {
      const amount = ((r.amountCents || 0) / 100).toFixed(2);
      rows.push([
        csvField(r.dateISO || ''),
        csvField(r.merchant || ''),
        csvField(r.category || ''),
        csvField(amount),
        csvField(r.currency || 'USD'),
        csvField(r.note || ''),
        csvField(r.source || 'manual')
      ].join(','));
    }
    return rows.join('\r\n');
  }

  function toJSON(receipts) {
    return JSON.stringify(receipts, null, 2);
  }

  function download(filename, mime, content) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.RSexport = { toCSV, toJSON, download, CSV_HEADER };
})();
