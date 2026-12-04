# Hand-off: moving the Deal Desk app to Replit

**Start with `docs/VISION.md` and `docs/screenshots/`.** They show the target look and behavior. The working reference build is in `app/` and runs as static files (`cd app && python3 -m http.server 8000`).

This repo is the source of truth. Replit imports it, hosts the app, and pushes changes back here.
`app/index.html` was built as a claude.ai artifact. It uses three platform services that do not exist on Replit,
so each one needs a server-side replacement. Everything else ports as-is: `engine/engine.js`, the policy file,
the data, `scripts/check-policy.js` and the CI workflow.

## What to keep vs. replace

| In the artifact | On Replit |
|---|---|
| `claude.use('db')` → `policy/current` doc | `GET /api/policy` reads `policy/deal-desk-policy.md` from this repo (local file, or GitHub API for the latest `main`) and returns `{markdown, version, commit_sha}` |
| `claude.use('db')` → `proposals` collection | Replit PostgreSQL (or Replit DB): `proposals` table with the same fields: `title, summary, rationale, risks, request, via, agent_tests, from_version, new_version, policy_yaml, impact, status, proposed_by, created_at, decided_by, decided_at, decision_note, commit_sha, history` |
| `claude.use('sample')` with the `replay_policy` tool | `POST /api/agent` calls the Anthropic Messages API server-side, with a `replay_policy` tool that runs `engine.js`. Loop until the model returns final JSON (cap at 3 tool calls). Same prompt as `runAgent()` in `app/index.html` |
| `claude.use('user')` | Replit Auth. Approvers must be named, signed-in users |
| Claude session commits approved proposals (`AGENTS.md`) | `POST /api/proposals/:id/commit` opens a **pull request** through the GitHub API (branch `policy/vX.Y.Z`, updated policy file + changelog row + refreshed snapshot). CI posts the impact table, and merging is the final human gate. On merge (webhook or poll), set the proposal to `committed` |

## Secrets (Replit → Secrets)

- `ANTHROPIC_API_KEY`
- `GITHUB_TOKEN`: a fine-grained token scoped to **this repo only**, with Contents: read/write and Pull requests: read/write
- `DATABASE_URL` (set automatically if you add Replit PostgreSQL)

## Front-end changes in `app/index.html`

Replace the `boot()` capability calls with `fetch` calls to the endpoints above. Keep `engine.js` running in the
browser for instant what-ifs, and also run it on the server before anything is saved or committed.
The server's replay is the one of record.

## Guardrails to preserve (these carry the governance story)

1. Nothing reaches `main` without a named human approval, and then a PR merge.
2. Every proposal is replayed against the 12 regression deals before it can be submitted.
3. A proposal whose `from_version` no longer matches the live version is blocked as a conflict.
4. Policy validation (`validatePolicy`) runs server-side. The agent can never remove High-risk review.
5. Model output and proposal text are data. Never execute them, and escape them in the UI.

## Prompt to paste into Replit Agent

> Import this repo. Build a Node/Express app that serves `app/` and implements the endpoints in
> HANDOFF-REPLIT.md, using Replit PostgreSQL for proposals, Replit Auth for approvers, the Anthropic API
> for `/api/agent` (with a server-side `replay_policy` tool that uses `engine/engine.js`), and the GitHub API
> (Octokit) to open a PR for approved proposals. Replace the `claude.use(...)` calls in `app/index.html` with fetch
> calls. Keep `engine/engine.js` and `scripts/check-policy.js` unchanged. `npm run check` must pass.
