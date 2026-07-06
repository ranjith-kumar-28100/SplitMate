# 💸 SplitMate

A Splitwise-style expense splitter for friends, with **WhatsApp** notifications and
invitations. Log what was spent, attach the receipt, pick who splits it, and everyone
gets a WhatsApp message with their share. Friends settle up by attaching a payment
screenshot or a UPI reference, and everyone can see who owes whom.

- **Frontend:** React + TypeScript (Vite)
- **Backend:** FastAPI (Python), SQLAlchemy, SQLite
- **WhatsApp:** pluggable — works out of the box with zero setup via `wa.me`
  click-to-chat links, or send real messages server-side through Twilio.

---

## Features

- **Add expenses** with amount, payer, notes, and an uploaded invoice/receipt.
- **Flexible splitting** — equal split among selected people, or custom amounts.
- **WhatsApp share notifications** — each participant gets a message with their exact
  share and the payer's UPI id.
- **Invite friends over WhatsApp** — send an invite link; when they tap *Accept*,
  they're added to the group automatically and appear in the member list.
- **Settle up** — a person records their payment with a **UPI reference** or a
  **screenshot**; the payer confirms receipt to mark it settled.
- **Balances dashboard** — how much you've paid, how much you owe, how much you're
  owed, and a per-person breakdown of who owes whom.

---

## Prerequisites

- **Python 3.11+** with [`uv`](https://docs.astral.sh/uv/) installed.
- **Node.js 18+** (Node 20/22 recommended) with npm.

## Quick start

Open two terminals.

### 1. Backend (FastAPI + uv)

```bash
cd backend
cp .env.example .env        # optional; defaults work out of the box
uv sync                     # create the venv and install dependencies
uv run uvicorn app.main:app --reload --port 8000
```

The API is now at `http://localhost:8000` (interactive docs at
`http://localhost:8000/docs`).

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` and `/uploads`
to the backend automatically.

---

## How WhatsApp works

SplitMate supports two providers, selected by `WHATSAPP_PROVIDER` in `backend/.env`:

### `link` (default — no account, works instantly)

The backend never sends messages itself. Instead it builds
`https://wa.me/<number>?text=...` links, and the app opens WhatsApp (Web or the
desktop/phone app) with the message pre-filled so **you** press send. This is perfect
for a small group of friends and requires zero configuration.

- Inviting someone opens WhatsApp with the invite link ready to send.
- Notifying participants opens a WhatsApp chat per person with their share message.

### `twilio` (fully automated, server-side)

Set these in `backend/.env` to have the server send messages directly:

```env
WHATSAPP_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxx
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
```

With Twilio, invites and share notifications are delivered automatically (no manual
send step). For local testing you can use the Twilio WhatsApp Sandbox.

> **Invite acceptance & auto-join:** the invite link points at
> `GET /api/invitations/accept?token=...`, which shows a small "Join the group"
> landing page. The GET is intentionally **non-mutating** — chat apps (WhatsApp,
> etc.) fetch links server-side to render previews, and we must not let that
> auto-accept the invite. Tapping **Join** issues `POST /api/invitations/accept`,
> which creates the member and redirects back to the app, where they show up in the
> member list (the UI also auto-refreshes every 15s). For friends to accept from
> their own phones, the backend must be reachable at a public URL — set
> `PUBLIC_BASE_URL` and `FRONTEND_BASE_URL` accordingly (e.g. via a tunnel like
> ngrok/Cloudflare Tunnel, or a deployed host).
>
> Invite numbers must include the country code (e.g. `+91 98765 43210`); the API
> rejects numbers it can't turn into a valid international WhatsApp number.

---

## Project structure

```
website/
├── backend/                 # FastAPI app (managed with uv)
│   ├── app/
│   │   ├── main.py          # app wiring, CORS, static /uploads
│   │   ├── config.py        # settings (.env)
│   │   ├── database.py      # SQLAlchemy engine/session
│   │   ├── models.py        # User, Expense, ExpenseShare, Payment, Invitation
│   │   ├── schemas.py       # Pydantic request/response models
│   │   ├── serializers.py   # ORM -> schema helpers (with file URLs)
│   │   ├── uploads.py       # file upload validation/storage
│   │   ├── whatsapp.py      # link / Twilio providers
│   │   └── routers/         # users, expenses, payments, invitations, balances, messages
│   ├── uploads/             # stored invoices & payment proofs
│   └── pyproject.toml
└── frontend/                # React + Vite + TS
    └── src/
        ├── App.tsx
        ├── api.ts           # typed API client
        ├── helpers.ts
        └── components/      # Dashboard, ExpensesView, AddExpenseModal, PaymentModal, MembersView
```

## API overview

| Method | Path | Purpose |
| --- | --- | --- |
| `GET/POST` | `/api/users` | List / add members |
| `GET/POST` | `/api/expenses` | List / create expenses (with shares) |
| `POST` | `/api/expenses/{id}/invoice` | Upload an invoice/receipt |
| `POST` | `/api/payments` | Record a payment (UPI ref) for a share |
| `POST` | `/api/payments/{id}/proof` | Attach a payment screenshot |
| `POST` | `/api/payments/{id}/confirm` | Payer confirms → share settled |
| `GET/POST` | `/api/invitations` | List / send WhatsApp invites |
| `GET` | `/api/invitations/accept?token=` | Invite landing page (non-mutating) |
| `POST` | `/api/invitations/accept?token=` | Confirm invite → auto-join & redirect |
| `GET` | `/api/balances[/{user_id}]` | Balance summary & breakdown |
| `POST` | `/api/messages/notify-expense/{id}` | Notify all participants of their shares |

## Notes & assumptions

- **No authentication** — this is designed for a trusted circle of friends. A
  "Viewing as" selector in the header switches whose perspective the dashboard shows.
  Add auth before exposing it publicly.
- Money is handled as rounded 2-decimal floats; fine for splitting bills, but use a
  decimal/integer-cents type if you need strict accounting guarantees.
- SQLite is used for zero-config local use; point `DATABASE_URL` at Postgres for
  production.
