# PODFINDER — deployment notes

This matches the workflow you sketched:

```
Excel/Image upload → PODFINDER frontend (Vercel) → Node.js API (Vercel)
→ Free OCR API (OCR.Space) → parse text → match against POD Master
(auto-fix spelling) → editable review table → save Today's Vacancy
→ candidate search / dashboard
```

## What changed from before

Previously, the vacancy-image reader called `api.anthropic.com` **directly
from the browser**. That only works inside Claude.ai's own Artifact
sandbox — once deployed standalone on Vercel there's no key/auth for that
call, so it silently failed and fell back to a plain in-browser OCR engine
(Tesseract.js), which is what caused numbers like `3.5` to be misread as
`35` (it drops faint decimal points).

Now the image goes to **your own `/api/ocr` serverless function**, which
calls **OCR.Space** with its table-optimized engine (`OCREngine=2`,
`isTable=true`, `scale=true`) — this reads decimals far more reliably.
Tesseract.js is kept only as a last-resort, fully-offline fallback if the
API call itself can't be reached (e.g. no internet to Vercel).

On top of that, extracted rows are now automatically checked against your
POD Master list and auto-corrected (e.g. `"Khegher"` → `"Kharghar"`), and
the review table highlights:
- 🟡 **amber** — a number ≥ 20, which is almost always a missing decimal
  point (e.g. `35` really meant `3.5`)
- 🟦 **teal** — a location name that was auto-corrected, so you can
  double-check it matched the right POD

Everything is still shown in the same editable table before saving —
nothing is written to "Today's Vacancy" until you click Save.

## One-time setup

1. **Get a free OCR.Space key** (skip this and it'll still work using the
   shared demo key, but that's rate-limited and not reliable for daily
   use): https://ocr.space/ocrapi — sign up, copy your key.
2. **Deploy this folder to Vercel** (drag-and-drop the folder into
   vercel.com/new, or `vercel deploy` from the CLI).
3. In the Vercel project → **Settings → Environment Variables**, add:
   - `OCR_SPACE_API_KEY` = *(the key from step 1)*
4. Redeploy so the environment variable takes effect.

## File structure

```
index.html      → the app itself (must be named index.html at the root)
api/ocr.js       → Node.js serverless function that calls OCR.Space
package.json     → tells Vercel this is a Node project
vercel.json      → pins memory/timeout for the OCR function
```

No database, no build step — Excel upload, POD Master, and Today's
Vacancy are still stored in the browser's `localStorage`, same as before.
