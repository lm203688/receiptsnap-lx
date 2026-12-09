# ReceiptSnap — Local Receipt Ledger

A local-first receipt ledger for freelancers and small businesses. Manually track receipts
(merchant, date, amount, category, note), review weekly and monthly summaries, and export
CSV or JSON for your accountant. All data stays on your device.

**This is Phase 1 (manual ledger).** Phase 2 adds optional AI photo extraction with your own
API key (see `js/extract.js` — the injection point). No AI, no accounts, no backend in Phase 1.

## Stack

- Native HTML/CSS/JS single-page PWA (no framework, no build step)
- IndexedDB storage (`js/db.js`), pure local
- Offline service worker (`sw.js`)

## Structure

```
index.html          single-page UI (Ledger / Add / Summary / Export / About)
manifest.webmanifest  PWA manifest (standalone, productivity+utilities)
sw.js                 offline-first shell cache
css/styles.css        styling
js/db.js              IndexedDB layer (receiptsnap v1, store receipts, indexes date/category/amountCents)
js/summary.js         weekly / monthly / all-time aggregation (pure)
js/export.js          accountant-friendly CSV (date,merchant,category,amount,currency,note,source) + JSON
js/extract.js         Phase 2 hook: BYOK vision extraction (mock fixture only in Phase 1, not wired to UI)
js/app.js             UI wiring + receiptService abstraction
test/verify.cjs       Node self-check (syntax, JSON, CJK scan, compliance words, export/summary/mock)
icons/                icon-44 / icon-192 / icon-512 PNG
```

## Run locally

Serve the folder over HTTP (e.g. `npx serve .`) and open `index.html`. IndexedDB and the
service worker require an HTTP(S) origin; opening via `file://` works for the UI but the
manifest/service-worker are skipped (expected on a static file origin).

## Self-check

```
node test/verify.cjs
```

Covers JS syntax, manifest fields, CJK scan (0 expected), compliance forbidden words,
CSV/JSON export logic, summary aggregation and the Phase 2 mock shape. CRUD + IndexedDB
persistence are verified in the browser.

## Data & privacy

- All data stays on your device. No servers, no accounts, no telemetry.
- Receipts are stored in IndexedDB. Use the Export tab to back up as CSV or JSON.
- **Not tax advice.** ReceiptSnap is a receipt organization and bookkeeping tool, not a tax,
  accounting or financial advisory service.

## License

MIT.
