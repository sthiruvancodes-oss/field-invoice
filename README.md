# Field Invoice — bill wedding clients from the field

Matt agrees a booking on WhatsApp mid-shoot. He pastes one line → invoice + payment link → sends to client via SMS/WhatsApp.

## Start

```bash
cd ~/Projects/field-invoice
npm install && npm run seed && npm start
# http://localhost:3000
# Mobile form → http://localhost:3000/new.html   ← USE THIS FOR DEMO
# ngrok http 3000   ← for iPhone Shortcuts
```

## Booking line format (paste after WhatsApp chat)

```
Sarah & James | 14 Sep 2026 | Gold | 2400 | deposit 600
```

Pipe-separated: **client | wedding date | package | total | deposit amount**

## iPhone Shortcut — "New Invoice"

1. **Get Clipboard** (Matt copies booking line from Notes or types it)
2. **Get Contents of URL** → POST `https://YOUR-NGROK/api/ingest/booking`
   - Header: `Authorization: Bearer demo-secret`
   - Body: `{ "text": "[Clipboard]", "source": "shortcut" }`
3. **Show Notification** → "Invoice ready — open dashboard"
4. Add to **Home Screen**

## Demo flow (60 sec) — use the mobile form

1. Open **/new.html** on iPhone (add to Home Screen for PWA feel)
2. Pre-filled: Sarah & James, Gold package, £600 deposit
3. Tap **Create invoice** → **Send WhatsApp**
4. Show dashboard with invoice marked sent

Backup: iPhone Shortcut still works via `/api/ingest/booking`.

## API

- `POST /api/invoices` — create from mobile form (JSON body)
- `POST /api/ingest/booking` — create from Shortcut text line
- `GET /api/invoices` — list all
- `PATCH /api/invoices/:id` — `{ "status": "sent" | "paid" }`

## 90 min / team of 5

| Role | Job |
|------|-----|
| Backend | server + payment link generation |
| Parser | tune booking line format |
| Frontend | dashboard + Send SMS/WhatsApp buttons |
| Mobile | iPhone Shortcut + ngrok |
| Demo | pitch: "days late → sent between ceremonies" |

## v2 (skip for hackathon)

- Real Stripe API
- Auto-parse WhatsApp export
- Balance invoice auto-scheduled before wedding
