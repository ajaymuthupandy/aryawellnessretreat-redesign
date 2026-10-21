// Vercel serverless function: receives the Contact and Careers forms and
// emails them through Resend (https://resend.com).
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   RESEND_API_KEY  required; without it the function answers 503 and the
//                   page falls back to opening the visitor's email app
//   CONTACT_FROM    sender, from a domain verified in Resend,
//                   e.g. "Arya Website <website@aryawellnessretreat.com>"
//
// Recipients are fixed here, never taken from the request.
const RECIPIENTS = {
  contact: { to: "info@aryawellnessretreat.com", subject: "Website enquiry" },
  careers: { to: "careers@aryawellnessretreat.com", subject: "Job application" },
};
const MAX_FIELDS = 20;
const MAX_LABEL = 80;
const MAX_VALUE = 5000;

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method-not-allowed" });
  }
  if (!process.env.RESEND_API_KEY || !process.env.CONTACT_FROM) {
    return res.status(503).json({ error: "not-configured" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "bad-json" }); }
  }
  const target = RECIPIENTS[body && body.form];
  if (!target || !Array.isArray(body.fields)) return res.status(400).json({ error: "bad-request" });

  // Spam trap: real visitors never fill the hidden "website" field
  if (body.website) return res.status(200).json({ ok: true });

  const fields = body.fields.slice(0, MAX_FIELDS)
    .filter((f) => f && typeof f.value === "string" && f.value.trim())
    .map((f) => ({
      name: String(f.name || "").slice(0, 40),
      label: String(f.label || f.name || "").slice(0, MAX_LABEL),
      value: f.value.trim().slice(0, MAX_VALUE),
    }));
  const email = (fields.find((f) => f.name === "email") || {}).value || "";
  const name = ((fields.find((f) => f.name === "name") || {}).value || "").replace(/[\r\n]+/g, " ").slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || fields.length < 2) {
    return res.status(422).json({ error: "invalid-fields" });
  }

  const text = fields.map((f) => `${f.label}: ${f.value}`).join("\n\n");
  const html = fields.map((f) =>
    `<p><strong>${escapeHtml(f.label)}</strong><br>${escapeHtml(f.value).replace(/\n/g, "<br>")}</p>`).join("");

  const send = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM,
      to: [target.to],
      reply_to: email,
      subject: name ? `${target.subject} — ${name}` : target.subject,
      text,
      html,
    }),
  }).catch(() => null);

  if (!send || !send.ok) return res.status(502).json({ error: "send-failed" });
  return res.status(200).json({ ok: true });
};
