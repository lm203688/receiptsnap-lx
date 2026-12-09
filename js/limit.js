/* ReceiptSnap free-tier AI extraction limit (soft, local).
   The counter is local-only and can be reset by clearing site storage, so the store
   description uses a soft "up to ~20" wording. Manual entry is never limited. */
(function () {
  'use strict';
  const PREFIX = 'receiptsnap_ai_';
  const MAX_FREE = 20;

  function monthKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function getUsage() {
    try { return parseInt(window.localStorage.getItem(PREFIX + monthKey()) || '0', 10) || 0; }
    catch (e) { return 0; }
  }

  function remaining() {
    return Math.max(0, MAX_FREE - getUsage());
  }

  function canExtract() {
    return remaining() > 0;
  }

  function recordUsage() {
    try { window.localStorage.setItem(PREFIX + monthKey(), String(getUsage() + 1)); } catch (e) {}
  }

  function reset() {
    try { window.localStorage.removeItem(PREFIX + monthKey()); } catch (e) {}
  }

  window.RSlimit = { MAX_FREE, getUsage, remaining, canExtract, recordUsage, reset, monthKey };
})();
