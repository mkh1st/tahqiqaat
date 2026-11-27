## ledger.json Schema (single source of truth)

```json
{
  "project": "Research Hub",
  "stack": "Next.js 14, Laravel 12, MySQL, Tailwind",
  "current_phase": 3,
  "current_task": {
    "title": "Stripe webhook",
    "details": "Wire POST /webhooks/stripe to handle checkout.session.completed",
    "next_action": "Validate signature against STRIPE_WEBHOOK_SECRET in middleware",
    "files": ["app/api/webhooks/stripe/route.ts", "lib/stripe.ts"],
    "notes": [
      "Found existing webhook stub in route.ts but signature check missing",
      "Side-fix: bumped @types/stripe to 14.x"
    ]
  },
  "todo": [
    {
      "phase": 1,
      "title": "Login",
      "details": "Email + password auth with NextAuth",
      "done": true
    },
    {
      "phase": 2,
      "title": "Dashboard",
      "details": "Authenticated /dashboard route with user info card",
      "done": true
    },
    {
      "phase": 3,
      "title": "Stripe webhook",
      "details": "Handle checkout.session.completed → upgrade user plan",
      "done": false,
      "next": true
    },
    {
      "phase": 4,
      "title": "Invoice PDF",
      "details": "Generate downloadable PDF receipt after successful payment",
      "done": false
    }
  ],
  "last_saved": "2026-07-01T10:34:00Z",
  "last_full_progress_save": "2026-06-30T18:20:00Z"
}
```

### Rules

- `done` is **strictly boolean** (true | false). For partial work, write
  what's left in `current_task.next_action` and add a note to
  `current_task.notes`.
- Exactly ONE item should have `next: true` at any time — the next task to
  work on.
- `current_phase` = the phase number of the `next: true` item.
- `current_task` mirrors the `next: true` todo item with expanded detail.
- Don't reorder, rename, or delete existing todo items unless the user asks.
  Append new items at the end.
