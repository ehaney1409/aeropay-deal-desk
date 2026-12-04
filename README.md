# Aeropay Deal Desk — policy as code

Fictional case for the Aeropay Director of Revenue Operations assessment. All clients and numbers are synthetic.

Enterprise pricing approvals run on one versioned file: **`policy/deal-desk-policy.md`**. The prose explains the rules. The fenced `yaml policy` block inside it is what the engine executes.

```
policy/deal-desk-policy.md        rules, rationale, the machine-readable policy block, changelog
data/pricing-requests.yaml        the 12 requests: the regression set every policy change is replayed against
engine/engine.js                  economics, triggers, disposition, routing, year-one ramp, scenarios (browser + Node)
scripts/check-policy.js           validates the policy and replays the deals; --base prints a before/after impact table
tests/expected-dispositions.json  snapshot of approved outcomes for the current policy version
.github/workflows/policy-check.yml  on every PR, posts the impact of the change as a PR comment
```

## Change loop

1. **Propose.** A person or the Deal Desk agent drafts a policy change in plain English. The agent turns it into a YAML change and bumps the version.
2. **Replay.** The engine re-runs all 12 deals under the old and new policy and shows which dispositions, routes and contribution figures move.
3. **Approve.** A named human approves or rejects the proposal in the Deal Desk app. Nothing reaches `main` without approval.
4. **Commit.** The agent commits the new policy, writes a changelog line (who proposed it, who approved it, the impact) and refreshes the snapshot. CI posts the impact table.
5. **Sync.** The app picks up the new version. Every evaluation records the policy version and commit it ran under.

## Run locally

```bash
npm install
npm run check                                    # validate the policy and replay the regression set
node scripts/check-policy.js --base old.md       # impact compared with an older policy file
npm run snapshot                                 # refresh the snapshot after an approved change
```

## Conventions (from the case dataset)

- **Merchant fees:** the greater of (TPV × rate + transactions × fixed fee) or the monthly minimum.
- **Returns vs. losses:** return handling is transactions × return rate × $3. Expected net loss is a separate cost, calculated as risk-tier rate × TPV. Returned principal is never charged as a second loss.
- **Year one:** each month's volume follows the ramp from the launch month. The minimum applies in full in every active month, with no ramp discount.

AI disclosure: the engine, policy structure and app were built with Claude (Anthropic) assistance. The engine's outputs were reconciled to an independently built Excel model, and they match on all 12 deals and on every deep-dive scenario.
