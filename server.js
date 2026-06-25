const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  parseBooking,
  makeReference,
  makePaymentUrl,
  makeClientMessage,
} = require("./lib/parser");

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.INGEST_SECRET || "demo-secret";
const DATA_FILE = path.join(__dirname, "data", "invoices.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function readInvoices() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeInvoices(list) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2));
}

function auth(req, res, next) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (token !== SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

function saveInvoice(invoice) {
  const list = readInvoices();
  list.push(invoice);
  writeInvoices(list);
  return invoice;
}

function createInvoice(fields, source = "form") {
  const id = crypto.randomUUID();
  const currency = fields.currency || "GBP";
  const amount = Number(fields.amount);
  const total = fields.total != null ? Number(fields.total) : amount;

  const invoice = {
    id,
    raw_text: fields.raw_text || "",
    client_name: fields.client_name?.trim(),
    wedding_date: fields.wedding_date || null,
    package: fields.package || null,
    total,
    amount,
    currency,
    invoice_type: fields.invoice_type || "deposit",
    confidence: 1,
    reference: makeReference(id),
    payment_url: makePaymentUrl(id, amount, currency),
    source,
    status: "draft",
    created_at: new Date().toISOString(),
  };
  invoice.client_message = makeClientMessage(invoice);
  return invoice;
}

function buildInvoice(text, source = "shortcut") {
  const parsed = parseBooking(text);
  return createInvoice(
    {
      raw_text: text.trim(),
      client_name: parsed.client_name,
      wedding_date: parsed.wedding_date,
      package: parsed.package,
      total: parsed.total,
      amount: parsed.amount,
      currency: parsed.currency,
      invoice_type: parsed.invoice_type,
    },
    source
  );
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/invoices", (_req, res) => {
  res.json(readInvoices().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
});

app.get("/api/stats", (_req, res) => {
  const invoices = readInvoices();
  const paid = invoices.filter((i) => i.status === "paid");
  const pending = invoices.filter((i) => i.status !== "paid");
  const collected = paid.reduce((s, i) => s + (i.amount || 0), 0);
  const outstanding = pending.reduce((s, i) => s + (i.amount || 0), 0);
  const sent = invoices.filter((i) => i.status === "sent" || i.status === "paid").length;

  res.json({
    total_invoices: invoices.length,
    collected,
    outstanding,
    sent,
    avg_delay_before: "3.2 days",
    avg_delay_now: "28 sec",
    currency: invoices[0]?.currency || "GBP",
  });
});

app.post("/api/demo/reset", (_req, res) => {
  const { seedDemo } = require("./scripts/seed-lib");
  const invoices = seedDemo();
  writeInvoices(invoices);
  res.json({ ok: true, count: invoices.length });
});

app.get("/api/invoices/:id", (req, res) => {
  const invoice = readInvoices().find((i) => i.id === req.params.id);
  if (!invoice) return res.status(404).json({ error: "not found" });
  res.json(invoice);
});

app.post("/api/invoices", (req, res) => {
  const { client_name, wedding_date, package: pkg, total, amount, invoice_type, currency } =
    req.body || {};

  if (!client_name?.trim()) {
    return res.status(400).json({ error: "client_name required" });
  }
  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ error: "valid amount required" });
  }

  const invoice = saveInvoice(
    createInvoice(
      {
        client_name,
        wedding_date,
        package: pkg,
        total,
        amount,
        invoice_type,
        currency,
        raw_text: `${client_name} | ${wedding_date || ""} | ${pkg || ""} | ${total || amount} | ${invoice_type} ${amount}`,
      },
      "form"
    )
  );

  res.status(201).json(invoice);
});

function ingestBooking(req, res) {
  const { text, source = "shortcut" } = req.body || {};
  if (!text?.trim()) {
    return res.status(400).json({ error: "text required" });
  }

  res.status(201).json(saveInvoice(buildInvoice(text, source)));
}

app.post("/api/ingest/booking", auth, ingestBooking);
app.post("/api/ingest/text", auth, ingestBooking);

app.patch("/api/invoices/:id", (req, res) => {
  const { status } = req.body || {};
  if (!["draft", "sent", "paid"].includes(status)) {
    return res.status(400).json({ error: "invalid status" });
  }

  const list = readInvoices();
  const idx = list.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "not found" });

  list[idx].status = status;
  list[idx].updated_at = new Date().toISOString();
  writeInvoices(list);
  res.json(list[idx]);
});

app.listen(PORT, () => {
  console.log(`Field Invoice running → http://localhost:${PORT}`);
  console.log(`New invoice form → http://localhost:${PORT}/new.html`);
  console.log(`Secret for Shortcuts: ${SECRET}`);
});
