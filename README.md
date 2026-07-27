# Field Invoice 📷

**Bill wedding clients from the field — in 28 seconds, not 3.2 days.**

Built in 90 minutes at a Cursor hackathon (June 25, 2026). The problem: wedding photographers close bookings mid-shoot over WhatsApp ("Yes! Let's do the Gold package, £2400 total, happy to pay the deposit today") — then the actual invoice doesn't go out for days because they're on their feet at a wedding, not at a desk.

Field Invoice turns that WhatsApp message into a sent invoice + payment link + watermarked client gallery before the ceremony's over.

![Dashboard](docs/screenshots/dashboard.png)

## How it works

| Flow | What happens |
|------|---------------|
| **Pick a package** | `/new.html` — tap Bronze → Platinum, deposit auto-calculates, live preview of the exact message the client will receive |
| **Or just talk to it** | `/agent.html` — type or speak "Invoice Sarah & James, Gold package, deposit" and the AI agent parses it, creates the invoice, and drafts the message |
| **Send in one tap** | WhatsApp / SMS deep link pre-filled with the invoice + payment link + gallery link |
| **Client sees a locked gallery** | Watermarked preview unlocks in full once they pay |
| **Track it all** | Dashboard shows collected / outstanding / sent, with confetti on "Mark paid" |

<table>
<tr>
<td><img src="docs/screenshots/new-invoice.png" alt="New invoice flow" width="100%"></td>
<td><img src="docs/screenshots/ai-agent.png" alt="AI invoice agent" width="100%"></td>
<td><img src="docs/screenshots/client-gallery.png" alt="Watermarked client gallery" width="100%"></td>
</tr>
<tr>
<td align="center"><em>Package picker + live preview</em></td>
<td align="center"><em>AI agent — type or speak</em></td>
<td align="center"><em>Watermarked client gallery</em></td>
</tr>
</table>

## Tech stack

- **Backend:** Node.js + Express, JSON-file persistence (no DB needed for the demo)
- **Frontend:** Hand-written HTML/CSS/JS, no framework — installable PWA
- **AI parsing:** OpenAI (`gpt-4o-mini`) extracts client/date/package/amount from free text, with a local regex fallback when no API key is set
- **Delivery:** WhatsApp (`wa.me`) and SMS deep links — no SMS gateway needed
- **Payments:** Simulated Stripe payment links (swap for the real Stripe API in v2)
- **Photos:** Placeholder gallery images, watermark overlay is pure CSS

Built with the assistance of Cursor, my own knowledge, and one contributor from the Hackathon. 

## Run it locally

```bash
git clone <this-repo>
cd field-invoice
npm install && npm run seed && npm start
# http://localhost:3000
```

| Page | URL |
|------|-----|
| Dashboard | `/` |
| New invoice | `/new.html` |
| AI agent | `/agent.html` |
| Client gallery | `/gallery.html?id=<invoice_id>` |
| Pitch deck | `/pitch.html` |

## Booking line format (for the iPhone Shortcut / paste flow)

```
Sarah & James | 14 Sep 2026 | Gold | 2400 | deposit 600
```

Pipe-separated: **client | wedding date | package | total | deposit amount**

### iPhone Shortcut — "New Invoice"

1. **Get Clipboard** (photographer copies booking line from Notes or types it)
2. **Get Contents of URL** → POST `https://YOUR-NGROK/api/ingest/booking`
   - Header: `Authorization: Bearer demo-secret`
   - Body: `{ "text": "[Clipboard]", "source": "shortcut" }`
3. **Show Notification** → "Invoice ready — open dashboard"
4. Add to **Home Screen**

## API

- `POST /api/invoices` — create from mobile form (JSON body)
- `POST /api/ingest/booking` — create from Shortcut text line
- `POST /api/agent/invoice` — create from free-text/voice via AI agent
- `GET /api/invoices` — list all
- `GET /api/gallery/:id` — client-facing gallery data (locked/unlocked)
- `PATCH /api/invoices/:id` — `{ "status": "sent" | "paid" }`

## v2 ideas (out of scope for the hackathon)

- Real Stripe API integration
- Auto-parse full WhatsApp chat exports
- Balance invoice auto-scheduled before the wedding date
- Real photo uploads + real watermarking pipeline

---

*Built by [Saison Thiruvananthaselvan](https://github.com/sthiruvancodes-oss) at the Cursor x U of T hackathon, June 25, 2026.*
