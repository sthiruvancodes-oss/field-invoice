const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const {
  parseBooking,
  makeReference,
  makePaymentUrl,
  makeClientMessage,
} = require("../lib/parser");

const FIXTURES = [
  "Sarah & James | 14 Sep 2026 | Gold | 2400 | deposit 600",
  "Emma & Tom | 22/08/2026 | Silver | 1800 | deposit 450",
  "Priya & Alex | 05 Oct 2026 | Full Day | 3200 | deposit 800",
];

function seedDemo() {
  return FIXTURES.map((text, i) => {
    const id = crypto.randomUUID();
    const parsed = parseBooking(text);
    const inv = {
      id,
      raw_text: text,
      ...parsed,
      reference: makeReference(id),
      payment_url: makePaymentUrl(id, parsed.amount, parsed.currency),
      source: "demo",
      status: i === 0 ? "draft" : i === 1 ? "sent" : "paid",
      created_at: new Date(Date.now() - i * 3600000).toISOString(),
    };
    inv.client_message = makeClientMessage(inv);
    return inv;
  });
}

function writeSeedFile() {
  const invoices = seedDemo();
  const out = path.join(__dirname, "../data/invoices.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(invoices, null, 2));
  console.log("Seeded", invoices.length, "client invoices →", out);
}

if (require.main === module) {
  writeSeedFile();
}

module.exports = { seedDemo, writeSeedFile };
