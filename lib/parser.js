// Parse a quick booking line Matt types after a WhatsApp chat on shoot:
// "Sarah & James | 14 Sep 2026 | Gold | 2400 | deposit 600"
// "Sarah James, 14/09/2026, Gold package, £2400, deposit £600"

const DATE =
  /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})/i;
const AMOUNTS = /(?:£|\$|€)?\s*([\d,]+(?:\.\d{2})?)/gi;
const DEPOSIT = /deposit\s*(?:£|\$|€)?\s*([\d,]+(?:\.\d{2})?)/i;
const PACKAGE = /\b(Gold|Silver|Bronze|Platinum|Full Day|Half Day)\b/i;

function parseMoney(raw) {
  return parseFloat(raw.replace(/,/g, ""));
}

function parseClientName(text) {
  if (text.includes("|")) return text.split("|")[0].trim();
  const beforeDate = text.split(DATE)[0];
  if (beforeDate) {
    return beforeDate.replace(/^NEW[:\s]*/i, "").replace(/[,;]$/, "").trim();
  }
  return "Client";
}

function parseBooking(text) {
  const trimmed = (text || "").trim();
  const dateMatch = trimmed.match(DATE);
  const packageMatch = trimmed.match(PACKAGE);
  const depositMatch = trimmed.match(DEPOSIT);

  const amounts = [];
  let m;
  while ((m = AMOUNTS.exec(trimmed)) !== null) {
    amounts.push(parseMoney(m[1]));
  }

  const total = amounts.length ? Math.max(...amounts) : null;
  const invoiceAmount = depositMatch ? parseMoney(depositMatch[1]) : total;
  const invoiceType = depositMatch ? "deposit" : "full";

  const currency = trimmed.includes("$") ? "USD" : trimmed.includes("€") ? "EUR" : "GBP";

  const fields = {
    client_name: parseClientName(trimmed),
    wedding_date: dateMatch ? dateMatch[1] : null,
    package: packageMatch ? packageMatch[1] : null,
    total,
    amount: invoiceAmount,
    currency,
    invoice_type: invoiceType,
  };

  let confidence = 0;
  if (fields.client_name && fields.client_name !== "Client") confidence += 0.25;
  if (fields.wedding_date) confidence += 0.25;
  if (fields.amount) confidence += 0.35;
  if (fields.package) confidence += 0.15;

  return { ...fields, confidence: Math.min(1, confidence) };
}

function makeReference(id) {
  return `INV-${id.slice(0, 6).toUpperCase()}`;
}

const PACKAGE_PRESETS = {
  Gold: 2400,
  Silver: 1800,
  Bronze: 1200,
  "Full Day": 3200,
  "Half Day": 1500,
};

function makePaymentUrl(id, amount, currency) {
  const sym = currency === "USD" ? "usd" : currency === "EUR" ? "eur" : "gbp";
  return `https://pay.stripe.com/demo/${id}?amount=${amount}&currency=${sym}`;
}

function makeClientMessage(invoice) {
  const sym = invoice.currency === "USD" ? "$" : invoice.currency === "EUR" ? "€" : "£";
  const label = invoice.invoice_type === "deposit" ? "deposit" : invoice.invoice_type === "balance" ? "balance" : "invoice";
  const gallery = invoice.gallery_url ? ` Preview your photos (watermarked): ${invoice.gallery_url}` : "";
  return (
    `Hi ${invoice.client_name}! Thanks for booking your wedding photography` +
    (invoice.wedding_date ? ` on ${invoice.wedding_date}` : "") +
    `. Here's your ${label} for ${sym}${invoice.amount}: ${invoice.payment_url}.${gallery} Pay to unlock full gallery — Matt`
  );
}

module.exports = {
  parseBooking,
  makeReference,
  makePaymentUrl,
  makeClientMessage,
  PACKAGE_PRESETS,
};
