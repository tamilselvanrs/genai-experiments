/**
 * Vercel Serverless Function: /api/nfc-log
 *
 * Receives JSON from the NFC web page and forwards it to Google Apps Script Web App.
 *
 * Required env:
 * - GS_WEBAPP_URL
 * - GS_SHARED_SECRET
 *
 * Optional env:
 * - NFC_ALLOWED_SLUG
 * - DEVICE_LABEL
 */

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "method_not_allowed" });
    return;
  }

  const GS_WEBAPP_URL = process.env.GS_WEBAPP_URL;
  const GS_SHARED_SECRET = process.env.GS_SHARED_SECRET;
  const NFC_ALLOWED_SLUG = process.env.NFC_ALLOWED_SLUG;

  if (!GS_WEBAPP_URL || !GS_SHARED_SECRET) {
    res.status(500).json({ ok: false, error: "server_not_configured" });
    return;
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const {
      tagText,
      deviceLabel,
      clientTime,
      userAgent,
      pageSlug,
      eventId
    } = body;

    // Optional lightweight gate (not a secret, just reduces random access)
    if (NFC_ALLOWED_SLUG && pageSlug !== NFC_ALLOWED_SLUG) {
      res.status(403).json({ ok: false, error: "forbidden" });
      return;
    }

    const ip =
      (req.headers["x-forwarded-for"] && String(req.headers["x-forwarded-for"]).split(",")[0].trim()) ||
      req.socket?.remoteAddress ||
      "";

    const payload = {
      secret: GS_SHARED_SECRET,
      tagText: String(tagText || ""),
      deviceLabel: String(deviceLabel || process.env.DEVICE_LABEL || ""),
      clientTime: String(clientTime || ""),
      userAgent: String(userAgent || req.headers["user-agent"] || ""),
      pageSlug: pageSlug ?? null,
      eventId: eventId ? String(eventId) : "",
      ip,
      raw: body
    };

    const upstream = await fetch(GS_WEBAPP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });

    const text = await upstream.text();
    let data = {};
    try { data = JSON.parse(text); } catch { data = { raw: text }; }

    if (!upstream.ok || !data.ok) {
      res.status(502).json({
        ok: false,
        error: data.error || "upstream_error",
        upstreamStatus: upstream.status
      });
      return;
    }

    res.status(200).json({
      ok: true,
      serverTime: new Date().toISOString(),
      upstream: data
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}
