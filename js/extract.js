/* ReceiptSnap BYOK vision extraction (Phase 2).
   Provider support is gated by browser CORS. Spike result (2026-12-09):
   - Gemini: browser CORS supported (documented; Google AI Studio calls it from the browser).
     Could not be machine-verified here due to local egress, so real-key end-to-end is a
     user-side verification gate.
   - OpenAI: api.openai.com does not send Access-Control-Allow-Origin (documented) -> not
     browser-viable, excluded from v1. No proxy is used (proxy would make us a data relay).
   - Anthropic: preflight CORS blocked from a browser origin (verified, no ACAO header) ->
     excluded from v1.
   Mock mode drives the prefill flow offline with a deterministic fixture. */
(function () {
  'use strict';

  const CATEGORIES = ['Food', 'Travel', 'Software', 'Office', 'Utilities', 'Entertainment', 'Medical', 'Education', 'Transportation', 'Other'];

  // Provider support matrix (v1). openai / anthropic are disabled for browser CORS reasons.
  const PROVIDERS = {
    gemini: { label: 'Gemini', supported: true, reason: '' },
    openai: { label: 'OpenAI', supported: false, reason: 'OpenAI is not supported in the browser (no CORS). ReceiptSnap does not proxy — a proxy would turn us into a data relay.' },
    anthropic: { label: 'Anthropic', supported: false, reason: 'Anthropic is not supported in the browser (CORS blocked). ReceiptSnap does not proxy — a proxy would turn us into a data relay.' }
  };

  const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

  const PROMPT =
    'You are a receipt data extractor. Analyze the receipt image and respond with JSON only. ' +
    'Use this exact shape: {"merchant": string|null, "date": "YYYY-MM-DD"|null, "amount": number|null (2 decimals), ' +
    '"currency": string (ISO 4217, default "USD"), "category": string|null (one of ' + CATEGORIES.join(', ') + '), "note": string|null}. ' +
    'If a field is unreadable or absent, use null. Do not invent values. Return JSON only.';

  // Deterministic mock matching design_g1_receiptsnap.md Appendix B.
  const MOCK = {
    merchant: 'Starbucks',
    date: '2026-12-01',
    amount: 4.75,
    currency: 'USD',
    category: 'Food',
    note: null
  };

  function imageToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const s = String(reader.result || '');
        const m = s.match(/^data:([^;]+);base64,(.*)$/s);
        if (!m) { reject(new Error('Could not read image file.')); return; }
        resolve({ mimeType: m[1], data: m[2] });
      };
      reader.onerror = () => reject(reader.error || new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });
  }

  function stripJson(text) {
    const m = String(text || '').match(/\{[\s\S]*\}/);
    return m ? m[0] : '';
  }

  // Schema validation: returns { valid, errors, data }. Amount must be a finite 2-decimal number.
  function validateExtraction(obj, categories) {
    const cats = categories || CATEGORIES;
    const errors = [];
    const data = {
      merchant: obj && typeof obj.merchant === 'string' ? obj.merchant : (obj && obj.merchant == null ? null : (obj && typeof obj.merchant === 'string' ? obj.merchant : null)),
      date: obj && typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date) ? obj.date : null,
      amount: obj && typeof obj.amount === 'number' && isFinite(obj.amount) ? obj.amount : null,
      currency: obj && typeof obj.currency === 'string' ? obj.currency : 'USD',
      category: obj && typeof obj.category === 'string' && cats.includes(obj.category) ? obj.category : null,
      note: obj && typeof obj.note === 'string' ? obj.note : (obj && obj.note == null ? '' : String((obj && obj.note) || ''))
    };
    if (obj && obj.merchant == null) errors.push('merchant');
    if (obj && obj.date == null) errors.push('date');
    if (data.amount === null || !(Math.abs(Math.round(data.amount * 100) - data.amount * 100) < 1e-9)) errors.push('amount');
    if (!cats.includes(data.category)) errors.push('category');
    return { valid: errors.length === 0, errors, data };
  }

  async function geminiExtract(apiKey, file) {
    const img = await imageToBase64(file);
    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { text: PROMPT },
            { inline_data: { mimeType: img.mimeType, data: img.data } }
          ]
        }],
        generationConfig: { temperature: 0 }
      })
    });
    if (!res.ok) {
      let msg = 'Request failed (HTTP ' + res.status + ').';
      try { const b = await res.json(); msg = (b && b.error && b.error.message) || msg; } catch (e) {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    const body = await res.json();
    const text = (body && body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts || [])
      .map((p) => p.text || '').join('');
    const json = stripJson(text);
    if (!json) throw new Error('Provider returned no parsable JSON.');
    return JSON.parse(json);
  }

  // Main entry. Returns { ok, data?, error? }.
  async function extractReceiptFromImage(file, opts) {
    opts = opts || {};
    if (opts.mock) {
      return { ok: true, data: normalize(MOCK) };
    }
    const provider = opts.provider || 'gemini';
    if (!PROVIDERS[provider] || !PROVIDERS[provider].supported) {
      return { ok: false, error: PROVIDERS[provider] ? PROVIDERS[provider].reason : 'Unsupported provider.' };
    }
    if (!opts.apiKey) return { ok: false, error: 'No API key. Add your key in AI settings.' };
    try {
      const raw = provider === 'gemini' ? await geminiExtract(opts.apiKey, file) : null;
      const v = validateExtraction(raw);
      if (!v.valid) {
        return { ok: false, error: 'Extraction did not return valid fields (missing: ' + v.errors.join(', ') + '). Check image quality and try again.' };
      }
      return { ok: true, data: normalize(v.data) };
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'Extraction failed. Check image quality and try again.' };
    }
  }

  function normalize(raw) {
    return {
      merchant: raw.merchant || '',
      dateISO: raw.date || '',
      amountCents: raw.amount == null ? null : Math.round(raw.amount * 100),
      currency: raw.currency || 'USD',
      category: raw.category || '',
      note: raw.note || '',
      source: 'ai'
    };
  }

  // Test connection with a minimal request (negligible cost). Returns { ok, message }.
  async function testConnection(provider, apiKey) {
    if (provider !== 'gemini') return { ok: false, message: 'Not supported in the browser.' };
    if (!apiKey) return { ok: false, message: 'Enter an API key first.' };
    try {
      const res = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'ping' }] }], generationConfig: { maxOutputTokens: 1 } })
      });
      if (res.ok) return { ok: true, message: 'Connected — key is valid.' };
      let msg = 'Key rejected (HTTP ' + res.status + ').';
      try { const b = await res.json(); msg = (b && b.error && b.error.message) || msg; } catch (e) {}
      return { ok: false, message: msg };
    } catch (e) {
      return { ok: false, message: 'Network error — check your connection.' };
    }
  }

  window.RSextract = { PROVIDERS, MOCK, validateExtraction, extractReceiptFromImage, testConnection, CATEGORIES };
})();
