/* ReceiptSnap Pro license flow (client side) — shared snapmark-license Worker /verify.
   Zero credentials; the Worker PLAN_SNAP_LIFETIME_PRICE env and the Paddle priceId are set by the user. */
(function () {
  'use strict';
  const VERIFY_ENDPOINT = 'https://snapmark-license.463102527.workers.dev/verify';
  const BUYOUT_LINK = 'https://snapmark-t3-checkout.pages.dev/?priceId=pri_01m9h8n90v0e3wt6msywmws64f';
  const KEY = 'receiptsnap_pro_key';
  window.RSlicense = {
    isPro: function () { try { return Boolean(localStorage.getItem(KEY)); } catch (e) { return false; } },
    setPro: function (k) { try { localStorage.setItem(KEY, String(k || '').trim()); } catch (e) {} },
    verifyLicense: async function (key) {
      const license = String(key || '').trim();
      if (!license) return { valid: false, error: 'Enter a license key.' };
      try {
        const res = await fetch(VERIFY_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ license })
        });
        const data = await res.json();
        if (data.valid) { window.RSlicense.setPro(license); return { valid: true, plan: data.plan, billing: data.billing }; }
        return { valid: false, error: data.error || 'Invalid or expired license.' };
      } catch (e) {
        return { valid: false, error: 'Could not reach the license service: ' + (e.message || e) };
      }
    },
    openCheckout: function () { window.open(BUYOUT_LINK, '_blank', 'noopener'); }
  };
})();
