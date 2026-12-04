# Aeropay Deal Desk Policy

> **Source of truth for enterprise pricing approvals.** The `policy` YAML block below is parsed by the
> Deal Desk engine (`engine/engine.js`). Changes are proposed by people or by the Deal Desk agent and replayed
> against the regression deal set (`data/pricing-requests.yaml`). They merge only after a named human approves.
> Fictional case for assessment only. All numbers come from the synthetic dataset or are labeled candidate proposals.

## 1. How a request is decided

1. **Validate.** Required fields are present, and the request version is newer than any approved version.
2. **Calculate steady-state economics** at full ramp:
   - Merchant fees = max(TPV × variable rate + transactions × fixed fee, monthly minimum)
   - Processing cost = TPV × variable processing cost + transactions × fixed processing cost
   - Return handling = transactions × projected ACH return rate × cost per return
   - Expected net loss = TPV × risk-tier loss rate. This is separate from returns, so returned principal is not counted as lost a second time.
   - Partner payout = merchant fees (after the minimum floor) × partner share
   - Contribution = fees − processing − return handling − expected loss − partner payout. Contribution margin (CM) = contribution ÷ fees.
3. **Evaluate triggers.** Each trigger that fires adds its approvers to the route.
4. **Choose the disposition** in this order:
   | If | Disposition |
   |---|---|
   | CM < `decline_below_cm` | Decline as proposed. The seller must resubmit restructured terms. |
   | CM < `revise_below_cm` | Revise terms. Deal Desk returns a counteroffer. |
   | Any trigger fired | Escalate to the routed approvers. |
   | Nothing fired | Approve within policy. Deal Desk approves automatically. |
5. **Decision rules.** Any reject returns the request to the seller; approvals do not net out against a rejection. CRO + CFO resolve deadlocks.
6. **Change control.** Any change to approved terms creates a new version. That version voids prior approvals and is re-routed. Only the owners of changed triggers need to sign again.

## 2. Why each owner

- **Revenue** owns price concessions: rate, fixed fee and minimum.
- **Finance** owns the margin guardrail and reviews partner economics.
- **Partnerships** owns channel terms.
- **Risk & Compliance** owns High-risk merchants and elevated ACH returns. These are never auto-approved.

## 3. Machine-readable policy

```yaml policy
version: "1.2.3"
effective: 2026-12-04
owner: Revenue Operations (Deal Desk)
baseline:            # dataset: Economics & Policy §01 (reference only)
  variable_rate: 0.0125
  fixed_fee: 0.25
  monthly_minimum: 2500
  term_months: 12
costs:               # dataset: Economics & Policy §02, §05
  variable_processing: 0.003
  fixed_processing: 0.07
  return_handling_per_item: 3.00
expected_loss_by_risk:
  Low: 0.001
  Medium: 0.0025
  High: 0.0045
ramp:                # dataset: Monthly Ramp (share of steady TPV and txns by active month)
  - {from: 1, to: 3, factor: 0.35}
  - {from: 4, to: 6, factor: 0.60}
  - {from: 7, to: 9, factor: 0.85}
  - {from: 10, to: 12, factor: 1.00}
approver_order: [Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance, CRO, CFO]
triggers:            # thresholds from dataset §03; approver mapping is a candidate proposal
  - {id: rate_floor, label: Variable rate below floor, field: variable_rate, op: "<", value: 0.01, approvers: [Revenue]}
  - {id: fixed_fee_floor, label: Fixed fee below floor, field: fixed_fee, op: "<", value: 0.20, approvers: [Revenue]}
  - {id: minimum_floor, label: Monthly minimum below standard, field: monthly_minimum, op: "<", value: 2500, approvers: [Revenue]}
  - {id: partner_cap, label: Partner share above cap, field: partner_share, op: ">", value: 0.15, approvers: [Partnerships, Finance]}
  - {id: high_risk, label: High risk tier, field: risk_tier, op: "==", value: High, approvers: [Risk & Compliance]}
  - {id: return_rate, label: Projected ACH return rate above threshold, field: return_rate, op: ">", value: 0.025, approvers: [Risk & Compliance]}
  - {id: margin_floor, label: Contribution margin below threshold, field: contribution_margin, op: "<", value: 0.45, approvers: [Finance]}
  - {id: large_tpv, label: Steady TPV above $15M, field: steady_tpv, op: ">", value: 15000000, approvers: [CRO, CFO]}
dispositions:        # candidate proposal; not stated in dataset policy
  decline_below_cm: 0.0
  revise_below_cm: 0.30
  restructure_approvers: [Revenue, Finance]
  auto_approver: Deal Desk
scenarios:
  downside: {volume_cut: 0.5, launch_delay_months: 2, return_rate_uplift: 0.5}
```

Supported trigger fields: `variable_rate`, `fixed_fee`, `monthly_minimum`, `partner_share`, `risk_tier`,
`return_rate`, `launch_month`, `steady_tpv`, `steady_txns`, `avg_ticket`, `merchant_fees`, `contribution`,
`contribution_margin`, `effective_rate`, `segment`. Operators: `<` `<=` `>` `>=` `==` `!=`.
A trigger may carry `unless: [{field, op, value}, ...]`. The trigger then does not fire when all of the `unless` conditions hold.

## 4. Known gaps (named, not invented)

- No discount-depth authority matrix. A 0.95% rate and a 0.72% rate route to the same approver.
- No deal-size threshold for executive review. P-11 ($22M TPV/mo) is approved automatically.
- The return-rate threshold has a single tier. No reserve or collateral mechanism exists for High-risk merchants.
- No cap on partner share and no clawback. This matters for E-05, where share moves from 20% to 25%.
- The request schema has no term, volume tiers, escalators, payouts/data pricing or approval expiry.

## 5. Changelog

| Version | Date | Change | Proposed by | Approved by | Impact on regression set |
|---|---|---|---|---|---|
| 1.0.0 | 2026-12-03 | Initial policy from the synthetic dataset, plus candidate routing and floors | Eric (RevOps) | Eric (RevOps) | Baseline: 4 approve, 4 escalate, 2 revise, 2 decline |
| 1.1.0 | 2026-12-04 | Add CRO/CFO sign-off for deals above $15M steady monthly TPV | Erichaney17 | Erichaney17 | P-05: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Risk & Compliance → Deal Desk, Revenue, Finance, Risk & Compliance, CRO, CFO; P-10: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance → Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance, CRO, CFO; P-11: Approve - within policy → Escalate; route Deal Desk (auto) → Deal Desk, CRO, CFO |
| 1.2.0 | 2026-12-04 | Remove CRO/CFO sign-off for deals above $15M steady monthly TPV | Erichaney17 | Erichaney17 | P-05: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Risk & Compliance, CRO, CFO → Deal Desk, Revenue, Finance, Risk & Compliance; P-10: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance, CRO, CFO → Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance; P-11: Escalate → Approve - within policy; route Deal Desk, CRO, CFO → Deal Desk (auto) |
| 1.2.1 | 2026-12-04 | Require CRO and CFO sign-off for deals above $15M steady monthly TPV | Erichaney17 | Erichaney17 | P-05: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Risk & Compliance → Deal Desk, Revenue, Finance, Risk & Compliance, CRO, CFO; P-10: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance → Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance, CRO, CFO; P-11: Approve - within policy → Escalate; route Deal Desk (auto) → Deal Desk, CRO, CFO |
| 1.2.2 | 2026-12-04 | Remove $15M steady-TPV CRO/CFO sign-off trigger | Erichaney17 | Erichaney17 | P-05: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Risk & Compliance, CRO, CFO → Deal Desk, Revenue, Finance, Risk & Compliance; P-10: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance, CRO, CFO → Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance; P-11: Escalate → Approve - within policy; route Deal Desk, CRO, CFO → Deal Desk (auto) |
| 1.2.3 | 2026-12-04 | Add $15M steady-TPV CRO/CFO sign-off trigger | Erichaney17 | Erichaney17 | P-05: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Risk & Compliance → Deal Desk, Revenue, Finance, Risk & Compliance, CRO, CFO; P-10: Decline as proposed → Decline as proposed; route Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance → Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance, CRO, CFO; P-11: Approve - within policy → Escalate; route Deal Desk (auto) → Deal Desk, CRO, CFO |
