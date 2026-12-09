# ReceiptSnap — Local Receipt Ledger

A local-first receipt ledger for freelancers and small businesses. Manually track receipts
(merchant, date, amount, category, note), review weekly and monthly summaries, and export
CSV or JSON for your accountant. Optional AI photo extraction with your own API key pre-fills
the fields (Google Gemini in v1).

**Phase 1:** manual ledger. **Phase 2:** optional AI extraction with your own key (BYOK).
No accounts, no backend in either phase.

## AI extraction (Phase 2, BYOK)

- Provider: **Google Gemini** (v1). OpenAI and Anthropic are excluded: OpenAI does not support
  direct browser calls (no CORS), and Anthropic blocks browser CORS (verified). ReceiptSnap
  does not proxy — a proxy would turn us into a data relay.
- Your API key is stored only in `sessionStorage` (cleared when you close the tab) and is
  never sent to our servers. Use **Forget key** to clear it.
- The current image is sent from your browser directly to Gemini; we are not in the middle
  and never store it. The rest of the ledger never leaves your device.
- Free tier: up to ~20 AI extractions per month (soft, local counter). Manual entry is
  always free and unlimited.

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
js/extract.js         BYOK vision extraction (Gemini v1) + schema validation + provider support matrix
js/limit.js           free-tier AI extraction counter (soft, local)
js/app.js             UI wiring + receiptService abstraction
test/verify.cjs       Node self-check (syntax, JSON, CJK scan, compliance words, export/summary/extract/limit)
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
CSV/JSON export logic, summary aggregation, extraction schema validation and the free-tier
limit. CRUD + IndexedDB persistence + the AI prefill flow are verified in the browser.

## Data & privacy

- **No servers, no accounts, no telemetry.** Your ledger stays on your device — we never see
  your receipt data.
- **AI extraction (optional, BYOK):** only the current image is sent from your browser to the
  provider you configure (Gemini in v1), using your own key. We are not in the middle, we do
  not store it, and we cannot access it.
- Receipts are stored in IndexedDB. Use the Export tab to back up as CSV or JSON.
- **Not tax advice.** ReceiptSnap is a receipt organization and bookkeeping tool, not a tax,
  accounting or financial advisory service.

## License

MIT.
