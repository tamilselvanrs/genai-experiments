/**
 * Google Apps Script Web App for logging NFC events into a Google Sheet.
 *
 * Security:
 * - Requires a shared secret on every POST.
 * - Supports idempotency via eventId + PropertiesService.
 *
 * Deploy:
 * - Deploy as Web App: Execute as Me, Access: Anyone.
 */

const SHEET_NAME = "Sheet1"; // <-- Change if needed
const SHARED_SECRET = "REPLACE_WITH_LONG_RANDOM_SECRET"; // <-- Replace before deploying

// Idempotency memory
const EVENT_ID_PREFIX = "seen_event_";
const EVENT_TTL_HOURS = 72; // Keep 3 days of ids

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ ok: true, message: "webapp alive", now: new Date().toISOString() });
}

function doPost(e) {
  const started = Date.now();
  try {
    const body = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const payload = JSON.parse(body);

    // 1) Auth
    if (!payload || payload.secret !== SHARED_SECRET) {
      return json_({ ok: false, error: "unauthorized" });
    }

    // 2) Required fields
    const tagText = String(payload.tagText || "");
    if (!tagText) return json_({ ok: false, error: "missing_tagText" });

    const eventId = payload.eventId ? String(payload.eventId) : "";

    // 3) Idempotency (optional but recommended)
    if (eventId) {
      const props = PropertiesService.getScriptProperties();
      const key = EVENT_ID_PREFIX + eventId;

      const existing = props.getProperty(key);
      if (existing) {
        return json_({ ok: true, deduped: true, eventId });
      }

      props.setProperty(key, String(Date.now()));
      cleanupOldEventIds_(props);
    }

    // 4) Prepare row
    const serverTime = new Date();
    const deviceLabel = String(payload.deviceLabel || "");
    const clientTime = String(payload.clientTime || "");
    const userAgent = String(payload.userAgent || "");
    const ip = String(payload.ip || "");
    const rawJson = JSON.stringify(payload.raw || payload);

    // server_time | event_id | tag_text | device_label | client_time | user_agent | ip | raw_json
    const row = [
      serverTime,
      eventId,
      tagText,
      deviceLabel,
      clientTime,
      userAgent,
      ip,
      rawJson,
    ];

    // 5) Faster write than appendRow in many cases
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) return json_({ ok: false, error: `sheet_not_found:${SHEET_NAME}` });

    const nextRow = sheet.getLastRow() + 1;
    sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);

    const ms = Date.now() - started;
    return json_({ ok: true, eventId: eventId || null, wroteRow: nextRow, ms });

  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function cleanupOldEventIds_(props) {
  // Run cleanup ~5% of the time to keep the hot path fast
  if (Math.random() > 0.05) return;

  const all = props.getProperties();
  const cutoff = Date.now() - EVENT_TTL_HOURS * 60 * 60 * 1000;

  const toDelete = [];
  for (const k in all) {
    if (!k.startsWith(EVENT_ID_PREFIX)) continue;
    const ts = Number(all[k]);
    if (!Number.isFinite(ts) || ts < cutoff) toDelete.push(k);
  }

  if (toDelete.length) props.deleteProperties(toDelete);
}
