# Hand-off: connecting the Replit Deal Desk to Slack

Goal: every new pricing request is triaged into Slack automatically, whether it comes from the web app or from `/dealdesk` in Slack.
Escalations go to the right owner channel, decisions happen with buttons, and the app stays the system of record.

The module is written and tested: `slack/bolt-app.js` (Bolt for JS, Socket Mode), `slack/blocks.js` (messages
built from `engine/engine.js`) and `slack/manifest.yml`. Socket Mode needs no public URL, so it runs from Replit as-is.
**Deploy on a Reserved VM (always on), not Autoscale.** Socket Mode holds a live connection.

## One-time Slack setup (Eric, about 10 minutes, needs permission to install apps in the workspace)
1. api.slack.com/apps → **Create New App → From a manifest** → pick the workspace → paste `slack/manifest.yml` → Create.
2. **Basic Information → App-Level Tokens → Generate**, scope `connections:write`. Copy the `xapp-…` token.
3. **Install to Workspace**. Copy the Bot User OAuth Token (`xoxb-…`) from OAuth & Permissions.
4. Copy the **Signing Secret** from Basic Information.
5. Create the channels `#deal-desk`, `#dd-revenue`, `#dd-finance`, `#dd-partnerships` and `#dd-risk`. Private channels need `/invite @Deal Desk`.
6. Replit → Secrets: `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`, `SLACK_SIGNING_SECRET`.
   Optional: `SLACK_CHANNELS` (JSON role → channel name or ID, to use different channels) and
   `SLACK_ROLE_MEMBERS` (JSON role → [Slack user IDs]). Without it, anyone can approve; demo mode is fine tonight.

## What Replit Agent builds
- `npm install` (adds `@slack/bolt`). In the Express server:
  ```js
  const { createDealDeskSlack } = require('./slack/bolt-app');
  const slack = createDealDeskSlack({
    getPolicy: () => loadLivePolicy(),          // same policy object /api/policy uses
    store: pgSlackStore,                          // nextId(), save(req), get(id), backed by Postgres
    onChange: req => upsertRequestFromSlack(req), // keep the app's Requests tab in sync
  });
  ```
- Add a `requests` table: id, source (web or slack), deal (jsonb), result (jsonb), approvals (jsonb), status, slack (jsonb: channel, ts, asks), history (jsonb), submitted_by, created_at.
  `pgSlackStore` reads and writes it.
- `POST /api/requests` (new: create a pricing request from the web app) → validate (same fields as the modal) → save →
  `await slack.ingest(deal, { submittedBy: user.name })`. Web and Slack requests then triage the same way.
- The Requests tab lists live requests from the table next to the 12 regression deals, with source, status and approvals.
- Keep `engine/`, `policy/`, `data/` and `tests/` unchanged. `npm run check` must still pass.

## What happens in Slack
- **New request:** a root card in `#deal-desk` shows disposition, fees, contribution, margin, triggers and who it's waiting on.
  - Approve within policy: posted as locked, with no asks.
  - Otherwise: one ask per approver in the thread, mirrored to that owner's channel with a link back, and Approve / Reject buttons.
  - Revise or Decline: also posts guidance with the fee uplift needed.
- **Approve:** the ask is replaced with "Finance approved by @user". When the last approval lands: "Terms locked under policy vX".
- **Reject:** the round ends, other pending asks are cancelled, and the quote stays blocked.
- **Missing or invalid field in the modal:** an inline error on that field. Nothing is calculated (E-01).
- **Wrong person clicks Approve** (with `SLACK_ROLE_MEMBERS` set): a private "Only Finance approvers can decide this step" message.

## Acceptance checks
1. In Slack, `/dealdesk` → submit P-01's terms (12,000,000 / 160,000 / 1 / 0.20 / 2500 / 0 / 1.6 / launch 2 / Medium).
   A card appears in #deal-desk: Escalate, 44.2% margin, waiting on @dd-finance. The ask appears in #dd-finance.
2. Click Approve in #dd-finance. The thread shows the approval, then "Terms locked". The app shows the request as approved.
3. Submit P-04's terms. It posts as Approve within policy and locked, with no asks.
4. Submit P-03's terms. Four asks are sent. Reject as Risk: the other three are cancelled and the status is "returned".
5. Leave transactions blank in the modal. An inline error appears and nothing posts.
6. Create a request in the web app. The same card and asks appear in Slack.

## Quotes: auto-generate on approval (`quotes/quote-pdf.js`)
- `generateQuote({ request, policy, commitSha, includeInternal })` returns a PDF Buffer. It **refuses** unless
  `request.status === 'approved'` and `request.locked_version === request.deal.version`: only locked, current terms are quoted.
- When a request becomes approved (auto-approve in `triage`, or the last approval in `decide`), set `locked_version = deal.version`,
  generate the customer quote, and store it with the request. Serve it at `GET /api/requests/:id/quote.pdf`, and add `?internal=1`
  for the Deal Desk record page, which is restricted to signed-in Deal Desk users.
- In Slack, after "Terms locked", upload the customer PDF to the request thread (`files.uploadV2`; add the `files:write` scope to the
  manifest and reinstall), and post the quote number and terms hash.
- Any later edit to the terms bumps `deal.version`. The old quote no longer matches, so generation refuses until the new version is approved.
- Every page carries the case-study sample notice. Keep it: this template runs on fictional data and is not an Aeropay offer.
- Samples: `npm run quotes:samples` writes `quotes/samples/*.pdf` (P-01 counteroffer, P-04, P-11).
