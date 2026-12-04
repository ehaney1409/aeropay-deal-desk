# Deal Desk app: what it should look like and do

The reference build is in `app/`. It is self-contained and runs as static files:
`cd app && python3 -m http.server 8000`, then open http://localhost:8000/index.html.
Without the claude.ai platform it runs on the bundled seed policy (`app/policy.md`). The agent, proposals and sign-in need the server described in HANDOFF-REPLIT.md.
**Match this look and behavior. Do not redesign it.**

## Design
- **Type:** Space Grotesk (headings, big figures) and Inter (body).
- **Colors:** a signal-green band (#00a862) with white text across the top. White page below; dark mode is #07130d.
- **Status colors:**
  - Approve: green on mist
  - Escalate: amber
  - Revise: orange
  - Decline: red
  - Triggers: red chips
- **Header band:** title, live policy version chip, then four KPI tiles:
  - portfolio contribution and margin
  - number auto-approved
  - escalate / revise / decline counts
  - live policy version and commit
- **Tabs:** sit at the bottom of the band. The active tab merges into the page.
- **Mobile:** every view works at 390px wide. Tables scroll sideways and the KPIs become 2×2.

## Views (screenshots in `docs/screenshots/`)

### Requests: `requests.png`
One row per pricing request:
- ID, client and segment, risk
- fees/mo, contribution/mo
- a margin bar (green / amber / red), with a tick mark at the policy's margin floor
- trigger chips
- disposition pill
- approval route chips

Clicking a row opens its deep dive. The page title states the policy version the rows were evaluated under.

### Deal deep dive: `deal.png`
- **Left: editable terms.** TPV, txns, rate, fixed fee, minimum, partner share, return rate, launch month, risk tier.
  - Editing a term recalculates everything live and marks the field amber.
  - A verdict box shows disposition, margin, route, triggers, and the fee uplift in bps needed to clear the margin floor.
  - When terms differ from the submitted version, it states that a new version voids prior approvals and re-routes. This is workflow event E-02.
- **Left, below: counteroffer inputs.** A blank field means "keep the current term".
- **Right: four scenario tiles.** Proposed, Downside (−50% volume, launch +2 months, return rate +50%), Counteroffer, Counter + downside. Each shows year-one contribution, margin, active months, months where the minimum binds, and delta vs proposed.
- **Right: year-one contribution line chart.** One line per scenario, months M1–M12.
- **Right: margin heatmap.** Variable rate × fixed fee. The current terms' cell is outlined.

### Policy file: `policy.png`
- A status strip: live version, source repo + short commit, last synced.
- The policy markdown rendered below, with raw HTML escaped and only https links allowed.
- A link to the file on GitHub.

### Policy agent: `agent.png`
- **Left: change request.**
  - A plain-English text box with preset suggestions.
  - "Draft and test the change": Claude drafts YAML, runs `replay_policy` against the 12 deals, and returns title, summary, rationale, risks and YAML.
  - "Edit YAML by hand" opens the same draft panel.
- **Draft panel:** a before/after table of deals whose disposition or route changes, an editable YAML box, and three buttons: Re-run replay, Preview across the app, Submit for approval.
  - Preview shows an amber "previewing, not live" bar across every tab.
- **Right: proposal queue.**
  - Each card: title, status badge, version from → to, how it was drafted (agent with N tests, or manual), who proposed it and when, impact lines, risks.
  - Approve / Reject with an optional note, plus Preview.
  - After a decision: who decided, when, and the note.
- **Statuses:** pending → approved → pr_open → committed. Also rejected, conflict and reverted.

## The story the app must tell
1. Pricing policy is a versioned file in GitHub, not formulas buried in a spreadsheet.
2. Every number on screen says which policy version and commit produced it.
3. An AI agent drafts policy changes and tests them against past deals before a human sees them.
4. A named human approves, and a PR merge makes it live. Every step is recorded, and any version can be reverted.
5. The engine's numbers reconcile exactly to the Excel model. For P-01, year-one contribution is $496.7k proposed and $520.4k with the counteroffer.
