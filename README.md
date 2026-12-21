# NEXUS AI — Autonomous Website Backend Agent

Natural-language backend management with a safety-first workflow:
**UNDERSTAND → PLAN → PERMISSION CHECK → EXECUTE → VERIFY → AUDIT LOG → REPORT.**
Destructive/sensitive actions (delete, refund, cancel) never execute without human approval.

**Live (Phase 1):** https://siddhesh3586.github.io/nexus-ai/

## What works right now (Phase 1, in-browser)
- Agent chat with English/Hinglish command parser + visible execution plan
- Real operations on a clearly-labelled **demo database** (localStorage): add/update/delete
  products (duplicate + missing-field checks), orders + status changes, payments,
  revenue/analytics, database health, security/integrity scan, customers
- **Approval Center**: delete/refund/cancel queue for Approve/Reject; verified after execution
- **Audit log** for every action; dashboard stats/alerts/tables update live from state
- **API health**: real browser fetch pings to live sites with response time
  (opaque/no-cors — reachability + timing; status codes come from the Phase 2 worker)

Try: `add product Wireless Mouse price 799 stock 25` · `order 1002 ko shipped karo` ·
`failed payments` · `revenue report` · `security scan` · `delete product Laptop Stand` · `help`

## Phase 2 backend (in this repo, needs your accounts)
- `worker.js` — Cloudflare Worker: LLM tool-calling agent API (`/agent/command`),
  approval queue (`/approvals`, `/approvals/decide`), Razorpay webhook HMAC verification
  (`/webhooks/razorpay`), `/health`. Clear `not_configured` responses until secrets are set.
- `schema.sql` — Supabase PostgreSQL: products, orders, order_items, payments, customers,
  agent_tasks, approvals, audit_logs, health_checks; RLS enabled (public read: products only).

### Env vars (Worker secrets only — never frontend/repo)
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LLM_API_KEY`, `LLM_MODEL` (optional),
`RAZORPAY_WEBHOOK_SECRET`, `ADMIN_TOKEN`
```bash
wrangler secret put SUPABASE_SERVICE_ROLE_KEY   # etc.
wrangler deploy worker.js
```

## Security rules enforced
No secrets in frontend · service-role key server-side only · RLS never bypassed ·
least privilege · validation + duplicate checks · audit log on every mutation ·
approval before destructive ops · no arbitrary SQL/shell from user input ·
never report success without verification.

## Roadmap
Phase 3: Supabase Auth + RBAC admin login, scheduled monitoring (cron health checks,
failed-payment alerts), backups before destructive changes, automated tests, production deploy.

Built by [Siddhesh Mahadik](https://siddhesh3586.github.io/).
