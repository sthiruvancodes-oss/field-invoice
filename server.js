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
const { getPackages, getPackageById } = require("./lib/packages");
const { parseAgentMessage, agentReply } = require("./lib/agent");
const { getPreviewImages, galleryPath, galleryUrl } = require("./lib/gallery");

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

function baseUrlFrom(req) {
  try {
    return `${req.protocol}://${req.get("host")}`;
  } catch {
    return "";
  }
}

function createInvoice(fields, source = "form", baseUrl = "") {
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
  invoice.preview_images = getPreviewImages(id, fields.client_name);
  invoice.gallery_url = galleryUrl(id, baseUrl);
  invoice.client_message = makeClientMessage(invoice);
  return invoice;
}

function buildInvoice(text, source = "shortcut", baseUrl = "") {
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
    source,
    baseUrl
  );
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/packages", (_req, res) => {
  res.json(getPackages());
});

app.get("/api/packages/:id", (req, res) => {
  const pkg = getPackageById(req.params.id);
  if (!pkg) return res.status(404).json({ error: "package not found" });
  res.json(pkg);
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

app.post("/api/demo/reset", (req, res) => {
  const { seedDemo } = require("./scripts/seed-lib");
  const invoices = seedDemo(baseUrlFrom(req));
  writeInvoices(invoices);
  res.json({ ok: true, count: invoices.length });
});

app.get("/api/invoices/:id", (req, res) => {
  const invoice = readInvoices().find((i) => i.id === req.params.id);
  if (!invoice) return res.status(404).json({ error: "not found" });
  res.json(invoice);
});

app.post("/api/invoices", (req, res) => {
  const {
    client_name,
    wedding_date,
    package: pkg,
    package_id,
    total,
    amount,
    invoice_type,
    currency,
  } = req.body || {};

  const preset = package_id ? getPackageById(package_id) : null;
  const resolvedTotal = total ?? preset?.price;
  const resolvedPackage = pkg || preset?.name;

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
        package: resolvedPackage,
        total: resolvedTotal,
        amount,
        invoice_type,
        currency: currency || preset?.currency || "GBP",
        raw_text: `${client_name} | ${wedding_date || ""} | ${resolvedPackage || ""} | ${resolvedTotal || amount} | ${invoice_type} ${amount}`,
      },
      "form",
      baseUrlFrom(req)
    )
  );

  res.status(201).json(invoice);
});

function ingestBooking(req, res) {
  const { text, source = "shortcut" } = req.body || {};
  if (!text?.trim()) {
    return res.status(400).json({ error: "text required" });
  }

  res.status(201).json(saveInvoice(buildInvoice(text, source, baseUrlFrom(req))));
}

app.post("/api/ingest/booking", auth, ingestBooking);
app.post("/api/ingest/text", auth, ingestBooking);

app.post("/api/agent/invoice", async (req, res) => {
  const { message, auto_create = true } = req.body || {};
  if (!message?.trim()) {
    return res.status(400).json({ error: "message required" });
  }

  try {
    const parsed = await parseAgentMessage(message);
    let invoice = null;

    if (auto_create && parsed.client_name && parsed.amount) {
      invoice = saveInvoice(
        createInvoice(
          {
            raw_text: message.trim(),
            client_name: parsed.client_name,
            wedding_date: parsed.wedding_date,
            package: parsed.package,
            total: parsed.total,
            amount: parsed.amount,
            currency: parsed.currency || "GBP",
            invoice_type: parsed.invoice_type || "deposit",
          },
          "agent",
          baseUrlFrom(req)
        )
      );
    }

    res.json({
      parsed,
      invoice,
      reply: agentReply(parsed, invoice),
      engine: parsed.engine,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "agent failed" });
  }
});

app.get("/api/gallery/:id", (req, res) => {
  const invoice = readInvoices().find((i) => i.id === req.params.id);
  if (!invoice) return res.status(404).json({ error: "not found" });

  const { isUnlocked } = require("./lib/gallery");
  const unlocked = isUnlocked(invoice.status);

  res.json({
    client_name: invoice.client_name,
    wedding_date: invoice.wedding_date,
    package: invoice.package,
    reference: invoice.reference,
    amount: invoice.amount,
    currency: invoice.currency,
    status: invoice.status,
    unlocked,
    payment_url: invoice.payment_url,
    images: invoice.preview_images || getPreviewImages(invoice.id, invoice.client_name),
  });
});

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

function tryListen(port) {
  const server = app.listen(port, () => {
    console.log(`Field Invoice running → http://localhost:${port}`);
    console.log(`New invoice form → http://localhost:${port}/new.html`);
    console.log(`AI agent → http://localhost:${port}/agent.html`);
    console.log(`Pitch deck → http://localhost:${port}/pitch.html`);
    console.log(`Secret for Shortcuts: ${SECRET}`);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE" && port < 3010) {
      console.warn(`Port ${port} is in use — trying ${port + 1}...`);
      tryListen(port + 1);
    } else {
      console.error("Failed to start server:", err.message);
      process.exit(1);
    }
  });
}

tryListen(Number(PORT));
