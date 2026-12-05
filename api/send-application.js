/**
 * POST /api/send-application
 * Receives membership application JSON and emails Membership Secretary via Resend.
 */
const { Resend } = require("resend");

const SECRETARY = process.env.MEMBERSHIP_SECRETARY || "moira.tarrant@outlook.com";
const FROM = process.env.FROM_EMAIL || "onboarding@resend.dev";
const ALLOWED = (process.env.ALLOWED_ORIGINS ||
  "https://eshemak.github.io,http://localhost:3000,http://127.0.0.1:5500")
  .split(",").map((s) => s.trim());

function cors(res, origin) {
  const allow = !origin || ALLOWED.some((o) => origin.startsWith(o)) || ALLOWED.includes("*");
  res.setHeader("Access-Control-Allow-Origin", allow ? origin || "*" : ALLOWED[0]);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function formatGBP(n) {
  if (typeof n !== "number") return String(n || "—");
  return "£" + n.toFixed(2);
}

function buildEmailText(data) {
  const share = Array.isArray(data.share) ? data.share.join(", ") : data.share || "None";
  const paid = data.paymentConfirmed
    ? "YES – returned from PayPal with paid=1"
    : data.paypalPaid
    ? "Indicated by applicant"
    : "No";
  return [
    "HOS MEMBERSHIP APPLICATION (submitted via website + Vercel)",
    "===========================================================",
    "",
    "Name: " + (data.fullName || "—"),
    "Partner (Family only): " + (data.partnerName || "—"),
    "",
    "Postal address:",
    data.address || "—",
    "Postcode: " + (data.postcode || "—"),
    "Country: " + (data.country || "—"),
    "",
    "Email: " + (data.email || "—"),
    "Telephone: " + (data.telephone || "—"),
    "Mobile: " + (data.mobile || "—"),
    "",
    "Membership type: " + (data.membershipType || "—"),
    "Region: " + (data.region || "—"),
    "Joining period preference: " + (data.yearChoice || "—"),
    "Selected rate / PayPal option: " + (data.selectedPayPalOption || "—"),
    "Amount due on enrolment: " + formatGBP(data.totalDue),
    "",
    "Payment method: " + (data.paymentMethod || "—"),
    "PayPal payment confirmed: " + paid,
    "",
    "Willing to share with other members: " + share,
    "",
    "Interests: " + (data.interests || "None specified"),
    "Where heard about HOS: " + (data.heardAbout || "—"),
    "",
    "Additional notes:",
    data.notes || "—",
    "",
    "-------------------------------------------------------",
    "Please process this application and confirm membership.",
    data.paymentConfirmed
      ? "Applicant returned from PayPal. Please verify the payment in the HOS PayPal account."
      : "If payment was made by PayPal, it should appear in the HOS PayPal account.",
    "",
    "Submitted at: " + new Date().toISOString()
  ].join("\n");
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || req.headers.referer || "";
  cors(res, origin);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.RESEND_API_KEY) {
    return res.status(500).json({ error: "Server misconfigured: RESEND_API_KEY is missing" });
  }
  let data = req.body;
  if (typeof data === "string") {
    try { data = JSON.parse(data); } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }
  if (!data || !data.fullName || !data.email) {
    return res.status(400).json({ error: "Missing required fields (fullName, email)" });
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const subject =
    "HOS Membership Application – " +
    data.fullName +
    (data.paymentConfirmed ? " (PayPal paid)" : "");
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: [SECRETARY],
      reply_to: data.email,
      subject,
      text: buildEmailText(data)
    });
    if (result.error) {
      console.error("Resend error:", result.error);
      return res.status(502).json({ error: "Failed to send email", detail: result.error });
    }
    return res.status(200).json({ ok: true, id: result.data && result.data.id });
  } catch (err) {
    console.error("send-application error:", err);
    return res.status(500).json({ error: "Internal error sending email" });
  }
};
