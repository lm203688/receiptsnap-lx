/* ReceiptSnap summary aggregations. Pure functions, no storage access. */
(function () {
  'use strict';

  function startOfWeek(d) {
    const x = new Date(d);
    const day = (x.getDay() + 6) % 7; // Monday = 0
    x.setDate(x.getDate() - day);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function startOfMonth(d) {
    const x = new Date(d);
    x.setDate(1);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function nextDay(x) {
    const y = new Date(x);
    y.setDate(y.getDate() + 1);
    return y;
  }

  function inRange(receipts, start, end) {
    const s = start.getTime();
    const e = end.getTime();
    return receipts.filter((r) => {
      const t = new Date(r.dateISO).getTime();
      return t >= s && t < e;
    });
  }

  function toSorted(list) {
    return list.sort((a, b) => b.totalCents - a.totalCents);
  }

  function aggregate(receipts) {
    const byCategory = {};
    const byMerchant = {};
    let totalCents = 0;
    for (const r of receipts) {
      const cents = r.amountCents || 0;
      totalCents += cents;
      const cat = r.category || 'Other';
      byCategory[cat] = byCategory[cat] || { key: cat, count: 0, totalCents: 0 };
      byCategory[cat].count += 1;
      byCategory[cat].totalCents += cents;
      const mer = r.merchant || 'Unknown';
      byMerchant[mer] = byMerchant[mer] || { key: mer, count: 0, totalCents: 0 };
      byMerchant[mer].count += 1;
      byMerchant[mer].totalCents += cents;
    }
    return {
      totalCents,
      count: receipts.length,
      byCategory: toSorted(Object.values(byCategory)),
      byMerchant: toSorted(Object.values(byMerchant))
    };
  }

  window.RSsummary = { startOfWeek, startOfMonth, nextDay, inRange, aggregate };
})();
