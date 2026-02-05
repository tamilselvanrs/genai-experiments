# Nanny NFC Log (Human-in-the-loop attendance MVP)

A tiny, privacy-conscious attendance logger for household help using **Web NFC** on Android + a lightweight serverless API + Google Sheets.

**Design intent:** explicit presence + deliberate action. No background tracking. No biometrics.

## How it works

1. An **NFC tag** is programmed with an **NDEF Text** record like `HOME_ENTRY_TAG_01`.
2. An Android phone opens a web page and taps **Add an Entry**.
3. The phone is brought near the NFC tag. The page reads the NDEF text using **Web NFC**.
4. The page POSTs the event to a **Vercel Serverless Function** (`/api/nfc-log`).
5. The function forwards the request to a **Google Apps Script Web App** which appends the row to a **Google Sheet**.

## Repo layout

```
.
├── apps-script/
│   └── Code.gs              # Google Apps Script Web App (copy/paste)
├── src/pages/nfc/
│   └── index.astro          # NFC scanning page (one-shot scan)
├── api/
│   └── nfc-log.js           # Vercel Serverless Function (Node)
├── vercel.json              # Optional: region pinning for Functions
├── .env.example             # Environment variables template
└── README.md
```

> Note: This repo is intentionally minimal and is meant as a showcase/MVP reference.
> You can either drop these files into an existing Astro project or use them as a starter.

## Requirements

- **Android phone** with NFC enabled
- **Chrome on Android** (Web NFC support is Chrome/Chromium-based; iOS Safari does not support Web NFC)
- **NFC tag** that supports NDEF (NTAG213/215/216 are typical)
- A Google Sheet
- Google Apps Script deployed as a Web App
- Vercel project (or any Node serverless host)

## Security model (simple but deliberate)

- **Apps Script endpoint** is protected by a shared secret (`GS_SHARED_SECRET`).
- Optional: the Vercel API can enforce a lightweight **page slug gate** (`NFC_ALLOWED_SLUG`) to reduce random access.
- The NFC tag text is **not a secret**. Treat it as an identifier.
- Do not log or expose secrets in client-side code.

## Environment variables (Vercel)

Copy `.env.example` to `.env` locally for development and set these in Vercel for deployment.

- `GS_WEBAPP_URL` – Your Apps Script Web App URL (ends with `/exec`)
- `GS_SHARED_SECRET` – Shared secret expected by Apps Script
- `NFC_ALLOWED_SLUG` – (Optional) slug gate value, e.g. `363103f13bee36`
- `DEVICE_LABEL` – (Optional) label like `Home-OnePlus7`

## Setup steps

### 1) Create Google Sheet

Create a sheet tab (default name `Sheet1`) with headers:

| server_time | event_id | tag_text | device_label | client_time | user_agent | ip | raw_json |
|---|---|---|---|---|---|---|---|

You can rename the tab, but then update `SHEET_NAME` in Apps Script.

### 2) Deploy the Apps Script Web App

1. Open the sheet → **Extensions → Apps Script**
2. Paste `apps-script/Code.gs` content into the script editor
3. Update:
   - `SHEET_NAME`
   - `SHARED_SECRET`
4. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Copy the deployment URL ending in `/exec` and set it as `GS_WEBAPP_URL` in Vercel.

### 3) Add the Vercel Function

- If you already have an Astro project:
  - Put `api/nfc-log.js` under your project’s API routes depending on your adapter/runtime.
  - For Vercel, the simplest is to place it under `/api/nfc-log` in a supported structure (see notes below).

- If you use Astro on Vercel:
  - Use the Vercel adapter.
  - Keep the NFC page as a normal Astro page.
  - Add the serverless function under `api/nfc-log.js` (Vercel Functions) or `src/pages/api/nfc-log.js` depending on your project structure.
  - Update the fetch path in the page if needed.

> There are multiple valid layouts depending on your Astro adapter.
> This repo shows the *logic files*; you may need to place them in the right folder for your chosen Astro/Vercel setup.

### 4) Program the NFC tag

Use a common NFC writer app (e.g., “NFC Tools”) to write an **NDEF Text** record:

- `HOME_ENTRY_TAG_01`

### 5) Use it

On the Android phone:
- Open the `/nfc` page
- Tap **Add an Entry**
- Bring the phone near the NFC tag
- You should see a success message and a new row in Google Sheets

## Troubleshooting

- **Web NFC not supported**
  - Use Chrome on Android, ensure NFC is enabled, keep screen unlocked.
- **403 from `/api/nfc-log`**
  - If slug gating is enabled, ensure `PAGE_SLUG` on the page matches `NFC_ALLOWED_SLUG`.
- **Slow logging (3–8 seconds)**
  - Apps Script cold starts are common. Consider keeping it warm with a time-based trigger.
  - Improve perceived latency by showing “Captured, syncing…” immediately.
- **Duplicate rows**
  - Enable `eventId` on the client and idempotency on Apps Script (already supported here).

## License

MIT (see `LICENSE`).
