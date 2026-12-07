# Sprout Social Deal Desk — Subscription Demo Policy

This is an illustrative subscription-approval policy, not Sprout Social's internal policy.

## Pricing and calculation assumptions

Public reference: https://sproutsocial.com/pricing/ (checked December 7, 2026).
Published per-seat, per-month prices with annual commitment: Essentials $79, Standard $199, Professional $299, Advanced $399. Enterprise pricing is custom and must be entered explicitly. Custom add-on amounts, implementation fees, monthly-billing quotes, discount limits, and reviewer responsibilities below are demo assumptions.

Recurring list value = seats × monthly-equivalent seat price + recurring add-ons.
Discount applies to the recurring bundle, not the one-time implementation fee.
MRR = recurring list value minus recurring discount. ARR = MRR × 12 (annualized run rate, not a commitment).
Total contract value = MRR × committed months + implementation fee.
First-year contracted value includes only committed months up to 12 plus implementation.
First invoice = one month or up to twelve committed months, according to billing cadence, plus the one-time implementation fee. Annual contracts longer than 12 months are billed annually; the final invoice covers only remaining months.
Partner payout is calculated on net recurring revenue. No hosting costs, gross margin, or profitability are invented.
All amounts are USD, before tax. A quote is illustrative, not a contract or an actual Sprout offer.

## Approval and release controls

Deal Desk approves automatically only if no manual trigger fires. Revenue reviews commercial discount exceptions; Finance reviews discount, billing and commitment exceptions; Partnerships reviews partner arrangements; Risk & Compliance reviews nonstandard legal or extended-credit terms.

A rejection returns the request, cancels pending asks, and blocks customer quote release. Material edits create a new version and invalidate approvals. Only the current approved locked version can generate a customer PDF.

```yaml policy
model: subscription
version: "1.0.1"
approver_order: [Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance]
dispositions:
  revise_above_discount_pct: 35
  decline_above_discount_pct: 50
  restructure_approvers: [Revenue, Finance]
triggers:
  - {id: revenue_discount, label: "Discount above 10%: Revenue reviews commercial rationale", field: discount_pct, op: ">", value: 10, approvers: [Revenue]}
  - {id: finance_discount, label: "Discount above 20%: Finance reviews recurring revenue concession", field: discount_pct, op: ">", value: 20, approvers: [Finance]}
  - {id: short_term, label: "Commitment below 12 months: Finance review", field: term_months, op: "<", value: 12, approvers: [Finance]}
  - {id: monthly_billing, label: "Monthly billing: Finance reviews cash collection terms", field: billing_frequency, op: "==", value: monthly, approvers: [Finance]}
  - {id: extended_payment, label: "Payment terms beyond Net 30: Finance review", field: payment_terms_days, op: ">", value: 30, approvers: [Finance]}
  - {id: credit_review, label: "Payment terms beyond Net 60: Risk & Compliance review", field: payment_terms_days, op: ">", value: 60, approvers: [Risk & Compliance]}
  - {id: nonstandard_terms, label: "Nonstandard contract terms: Risk & Compliance review", field: nonstandard_terms, op: "==", value: true, approvers: [Risk & Compliance]}
  - {id: partner_terms, label: "Partner commission: Partnerships reviews agreement", field: partner_share_pct, op: ">", value: 0, approvers: [Partnerships]}
  - {id: enterprise, label: "Enterprise custom pricing: Revenue and Finance review", field: plan, op: "==", value: Enterprise, approvers: [Revenue, Finance]}
  - {id: custom_price, label: "Custom seat rate differs from published annual reference", field: custom_price, op: "==", value: true, approvers: [Revenue, Finance]}
  - {id: custom_add_on, label: "Custom-priced add-on: Finance validates the demo amount", field: has_custom_add_on, op: "==", value: true, approvers: [Finance]}
  - {id: large_arr, label: "ARR above $250k: Finance sign-off", field: arr, op: ">", value: 250000, approvers: [Finance]}
```

## Known gaps

Real discount authority, legal sign-off, approval expiry, cost assumptions, proration, taxes, renewals and actual enterprise rate cards require business-owner approval. This demo does not implement billing, collections or tax calculation.

## 5. Changelog

| Version | Date | Change | Proposed by | Approved by | Impact on regression set |
|---|---|---|---|---|---|
| 1.0.0 | 2026-12-07 | Initial subscription demo policy | Demo foundation | Not company policy | Synthetic subscription replay only |
| 1.0.1 | 2026-12-07 | Finance sign-off for deals above $250k ARR | Erichaney17 | Erichaney17 |  |
