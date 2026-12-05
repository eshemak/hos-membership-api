/**
 * POST /api/paypal-ipn – PayPal Instant Payment Notification handler
 */
const { Resend } = require("resend");
const https = require("https");
const querystring = require("querystring");

const SECRETARY = process.env.MEMBERSHIP_SECRETARY || "moira.tarrant@outlook.com";
const FROM = process.env.FROM_EMAIL || "onboarding@resend.dev";
const PAYPAL_HOST =
  process.env.PAYPAL_MODE === "sandbox" ? "ipnpb.sandbox.paypal.com" : "ipnpb.paypal.com";

function readRawBody(req) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    req.on("data", function (c) { chunks.push(c); });
    req.on("end", function () { resolve(Buffer.concat(chunks).toString("utf8")); });
    req.on("error", reject);
  });
}

function verifyWithPayPal(rawBody) {
  return new Promise(function (resolve, reject) {
    const body = "cmd=_notify-validate&" + rawBody;
    const req = https.request(
      {
        hostname: PAYPAL_HOST,
        path: "/cgi-bin/webscr",
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(body),
          "User-Agent": "HOS-Membership-IPN/1.0"
        }
      },
      function (res) {
        let data = "";
        res.on("data", function (c) { data += c; });
        res.on("end", function () { resolve(data.trim()); });
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method not allowed");
  let rawBody;
  try {
    if (req.body && typeof req.body === "object" && Object.keys(req.body).length) {
      rawBody = querystring.stringify(req.body);
    } else {
      rawBody = await readRawBody(req);
    }
  } catch (err) {
    console.error("IPN body read error:", err);
    return res.status(400).send("Bad request");
  }
  let verification;
  try {
    verification = await verifyWithPayPal(rawBody);
  } catch (err) {
    console.error("IPN verify error:", err);
    return res.status(500).send("Verification failed");
  }
  if (verification !== "VERIFIED") {
    console.warn("IPN not verified:", verification);
    return res.status(200).send("OK");
  }
  const params = querystring.parse(rawBody);
  if (params.payment_status !== "Completed") {
    return res.status(200).send("OK");
  }
  if (!process.env.RESEND_API_KEY) {
    console.error("RESEND_API_KEY missing");
    return res.status(200).send("OK");
  }
  const text = [
    "HOS PayPal payment received (IPN verified)",
    "==========================================",
    "",
    "Payment status: " + params.payment_status,
    "Amount: " + params.mc_gross + " " + params.mc_currency,
    "Transaction ID: " + params.txn_id,
    "Payer email: " + params.payer_email,
    "Item / option: " + (params.item_name || params.option_selection1 || ""),
    "Custom field: " + (params.custom || "—"),
    "",
    "Received at: " + new Date().toISOString()
  ].join("\n");
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: FROM,
      to: [SECRETARY],
      subject: "HOS PayPal payment received – " + (params.item_name || params.txn_id),
      text: text
    });
  } catch (err) {
    console.error("IPN email error:", err);
  }
  return res.status(200).send("OK");
};
