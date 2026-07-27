const { getPackages, getPackageById } = require("./packages");
const { parseBooking } = require("./parser");

const DATE =
  /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})/i;

// Command words, package terms and filler that should never be treated as a name.
const NAME_STOP = new Set([
  "create", "make", "new", "invoice", "bill", "send", "charge", "draft",
  "for", "fo", "to", "the", "a", "an", "please", "thanks", "ok", "okay",
  "client", "couple", "customer", "them", "their", "her", "his",
  "deposit", "balance", "full", "payment", "pay", "paid", "total", "amount",
  "wedding", "shoot", "booking", "booked", "book", "package", "packages",
  "gold", "silver", "bronze", "platinum", "half", "day", "of", "with", "on",
  "and", "&",
]);

const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;

function titleCase(name) {
  return name.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

function isNameWord(word) {
  if (!word) return false;
  const low = word.toLowerCase();
  if (NAME_STOP.has(low)) return false;
  if (MONTH.test(word)) return false;
  if (/\d/.test(word)) return false;
  return /^[A-Za-z][A-Za-z'’.\-]*$/.test(word);
}

function matchPackage(text, packages) {
  const lower = text.toLowerCase();
  return (
    packages.find((p) => lower.includes(p.name.toLowerCase())) ||
    packages.find((p) => lower.includes(p.id.replace("-", " ")))
  );
}

function detectInvoiceType(text) {
  const lower = text.toLowerCase();
  if (/\b(balance|remaining|final)\b/.test(lower)) return "balance";
  if (/\b(full|total payment|pay in full)\b/.test(lower)) return "full";
  return "deposit";
}

function extractClientName(text) {
  // Structured "Name | date | ..." input — trust the first field if it's short.
  if (text.includes("|")) {
    const first = text.split("|")[0].trim();
    if (first && first.split(/\s+/).length <= 4) return titleCase(first);
  }

  // 1) Couple: "A & B" / "A and B" where both sides are real names.
  const couple = text.match(
    /\b([A-Za-z][A-Za-z'’.\-]+)\s*(?:&|\band\b)\s*([A-Za-z][A-Za-z'’.\-]+)\b/i
  );
  if (couple && isNameWord(couple[1]) && isNameWord(couple[2])) {
    return `${titleCase(couple[1])} & ${titleCase(couple[2])}`;
  }

  // 2) Single name: first contiguous run of name-like words, skipping
  //    command words, dates, packages and amounts.
  const tokens = text.split(/[\s,;|]+/).filter(Boolean);
  const run = [];
  for (const raw of tokens) {
    const tok = raw.replace(/[^A-Za-z'’.\-]/g, "");
    if (isNameWord(tok)) {
      run.push(titleCase(tok));
      if (run.length === 2) break;
    } else if (run.length) {
      break;
    }
  }
  if (run.length) return run.join(" ");

  return null;
}

function parseLocally(message, packages) {
  const text = message.trim();
  const pkg = matchPackage(text, packages);
  const invoice_type = detectInvoiceType(text);
  const client_name = extractClientName(text);
  const dateMatch = text.match(DATE);
  const structured = parseBooking(text);

  const wedding_date = dateMatch ? dateMatch[1] : structured.wedding_date;
  const total = pkg?.price ?? structured.total;
  let amount = structured.amount;

  if (pkg) {
    const dep = Math.round(pkg.price * pkg.deposit_pct);
    amount =
      invoice_type === "deposit" ? dep : invoice_type === "balance" ? pkg.price - dep : pkg.price;
  }

  const fields = {
    client_name,
    wedding_date,
    package_id: pkg?.id ?? null,
    package: pkg?.name ?? structured.package,
    total,
    amount,
    currency: "GBP",
    invoice_type,
  };

  let confidence = 0.2;
  if (fields.client_name && fields.client_name !== "Client") confidence += 0.3;
  if (fields.wedding_date) confidence += 0.2;
  if (fields.package_id || fields.package) confidence += 0.2;
  if (fields.amount) confidence += 0.2;

  return {
    ...fields,
    confidence: Math.min(1, confidence),
    engine: "local",
  };
}

async function parseWithOpenAI(message, packages) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;

  const pkgList = packages.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    deposit: p.deposit,
  }));

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You extract wedding photography invoice details from a busy photographer's message.
Available packages: ${JSON.stringify(pkgList)}
Return JSON only: {"client_name":"","wedding_date":"","package_id":"","invoice_type":"deposit|balance|full","notes":""}
Use package_id from the list. Default invoice_type to deposit unless balance/full is mentioned.`,
        },
        { role: "user", content: message },
      ],
    }),
  });

  if (!res.ok) return null;

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) return null;

  const parsed = JSON.parse(raw);
  const pkg = getPackageById(parsed.package_id);
  const invoice_type = parsed.invoice_type || "deposit";
  let amount = pkg?.price;

  if (pkg) {
    amount =
      invoice_type === "deposit"
        ? pkg.deposit
        : invoice_type === "balance"
          ? pkg.balance
          : pkg.price;
  }

  return {
    client_name: parsed.client_name,
    wedding_date: parsed.wedding_date,
    package_id: parsed.package_id,
    package: pkg?.name,
    total: pkg?.price,
    amount,
    currency: "GBP",
    invoice_type,
    confidence: 0.95,
    engine: "openai",
    agent_notes: parsed.notes || "",
  };
}

async function parseAgentMessage(message) {
  const packages = getPackages();
  const ai = await parseWithOpenAI(message, packages);
  if (ai?.client_name && ai?.amount) return ai;
  return parseLocally(message, packages);
}

function agentReply(parsed, created) {
  const sym = "£";
  if (!parsed.client_name || !parsed.amount) {
    return "I couldn't pull enough from that — try: \"Invoice Sarah & James, Gold package, 14 Sep 2026, deposit\"";
  }

  const base =
    `Got it — ${parsed.client_name}, ${parsed.package || "custom"} package` +
    (parsed.wedding_date ? ` on ${parsed.wedding_date}` : "") +
    `, ${parsed.invoice_type} ${sym}${parsed.amount}.`;

  if (created) {
    return `${base} Invoice ${created.reference} created. Preview gallery link included for the client (watermarked until paid).`;
  }

  return `${base} Ready to create when you confirm.`;
}

module.exports = { parseAgentMessage, agentReply, parseLocally };
