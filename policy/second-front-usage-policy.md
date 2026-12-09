# Second Front Deal Desk — Usage-Based Demo Policy

This is an illustrative workflow for a portfolio demo. It is not Second Front's actual pricing, cloud rate card, approval policy, or security determination.

## Public product context

Second Front describes 2F Game Warden as an accredited DevSecOps platform for software accreditation, deployment, and operations; the broader suite also includes 2F Workshop and 2F Frontier. Its public materials discuss government cloud hosting, deployment, monitoring, and ongoing cloud-software management. Sources: [Game Warden](https://www.secondfront.com/products/game-warden/), [Products](https://www.secondfront.com/products/), [Government Cloud Hosting](https://www.secondfront.com/solutions/government-cloud-hosting/), checked December 2026.

The public pages reviewed do not publish a rate card. Resource prices, provider costs, platform fees, commitments, discounts, and approval limits in this demo are synthetic. Cloud provider costs and usage estimates are entered as planning assumptions and must be reconciled to an approved rate card before a real quote.

## Usage estimate and quote logic

Monthly provider-cost estimate = vCPU-hours × cost/vCPU-hour + memory GB-hours × cost/GB-hour + storage GB-months × cost/GB-month + network egress GB × cost/GB.
Customer cloud-resource list charge = estimated provider cost × (1 + usage markup).
Net usage charge = max(monthly usage commitment, list charge × (1 − usage discount)).
Projected monthly bill = platform fee + net usage charge.
Monthly contribution estimate = projected monthly bill − estimated provider cost − entered monthly operations cost.
Projected contract value = projected monthly bill × term + one-time setup.
Minimum committed contract value = (platform fee + usage commitment) × term + setup.

Usage forecasts are not fixed recurring revenue. The customer quote separates the estimated monthly bill from the usage floor and the minimum commitment value. No bill is issued and no cloud provider is contacted.

## Illustrative approvals

Revenue reviews usage discounts above 10%; Finance reviews discounts above 20%, low modeled markup or margin, short terms, extended payment terms, and low commitments. Risk & Compliance reviews IL6+ and nonstandard security/service terms. Partnerships reviews partner share. Custom rate cards route to Revenue and Finance.

Discounts above 35% or modeled margin below 15% return for revision; discounts above 50% or modeled margin below 0% decline as proposed. These are invented demo guardrails, not Second Front policy. A rejection cancels pending asks and blocks quote release. Material changes create a new version and invalidate approvals.

## Changelog

| Version | Date | Change | Proposed by | Approved by | Impact on regression set |
|---|---|---|---|---|---|
| 1.0.0 | 2026-12-09 | Initial usage-based cloud estimate and approval rules | Demo foundation | Not company policy | Synthetic usage scenarios only |
| 1.0.1 | 2026-12-09 | Add Finance review for usage discounts above 10% | Erichaney17 | Erichaney17 | USAGE-B: Escalate → Escalate; route Revenue → Revenue, Finance |

```yaml policy
model: usage
version: "1.0.1"
approver_order: [Deal Desk, Revenue, Finance, Partnerships, Risk & Compliance]
dispositions:
  revise_above_discount_pct: 35
  decline_above_discount_pct: 50
  revise_below_margin_pct: 15
  decline_below_margin_pct: 0
  restructure_approvers: [Revenue, Finance]
triggers:
  - {id: usage_discount_revenue, label: "Usage discount above 10%: Revenue and Finance review", field: discount_pct, op: ">", value: 10, approvers: [Revenue, Finance]}
  - {id: usage_discount_finance, label: "Usage discount above 20%: Finance review", field: discount_pct, op: ">", value: 20, approvers: [Finance]}
  - {id: low_markup, label: "Cloud markup below 30%: Finance validates recovery", field: markup_pct, op: "<", value: 30, approvers: [Finance]}
  - {id: thin_margin, label: "Modeled margin below 35%: Finance review", field: margin_pct, op: "<", value: 35, approvers: [Finance]}
  - {id: below_minimum, label: "Usage commitment below $5,000/month: Finance review", field: minimum_monthly_commitment, op: "<", value: 5000, approvers: [Finance]}
  - {id: short_commitment, label: "Commitment below 12 months: Finance review", field: term_months, op: "<", value: 12, approvers: [Finance]}
  - {id: extended_terms, label: "Payment terms beyond Net 30: Finance review", field: payment_terms_days, op: ">", value: 30, approvers: [Finance]}
  - {id: classified_il6, label: "IL6+ deployment: Risk & Compliance review", field: security_level, op: "==", value: "IL6+", approvers: [Risk & Compliance]}
  - {id: nonstandard_contract, label: "Nonstandard security or service terms: Risk review", field: nonstandard_terms, op: "==", value: true, approvers: [Risk & Compliance]}
  - {id: custom_rate_card, label: "Custom cloud rates: Revenue and Finance review", field: custom_rate_card, op: "==", value: true, approvers: [Revenue, Finance]}
  - {id: partner_arrangement, label: "Partner share: Partnerships review", field: partner_share_pct, op: ">", value: 0, approvers: [Partnerships]}
```
