/* Aeropay Deal Desk engine. Pure functions, no dependencies.
 * Runs in the browser (window.DealDeskEngine) and in Node (require).
 * Input: a policy object (parsed from the ```yaml policy block) and deal objects. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DealDeskEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const POLICY_RE = /```yaml policy\s*\n([\s\S]*?)```/;

  function extractPolicyYaml(md) {
    const m = POLICY_RE.exec(md || '');
    if (!m) throw new Error('No ```yaml policy block found in policy markdown');
    return m[1];
  }

  function replacePolicyYaml(md, yamlText) {
    if (!POLICY_RE.test(md)) throw new Error('No ```yaml policy block found in policy markdown');
    return md.replace(POLICY_RE, '```yaml policy\n' + yamlText.replace(/\s+$/, '') + '\n```');
  }

  const FIELDS = ['variable_rate', 'fixed_fee', 'monthly_minimum', 'partner_share', 'risk_tier', 'return_rate',
    'launch_month', 'steady_tpv', 'steady_txns', 'avg_ticket', 'merchant_fees', 'contribution',
    'contribution_margin', 'effective_rate', 'segment'];
  const OPS = ['<', '<=', '>', '>=', '==', '!='];

  function validatePolicy(p) {
    const errs = [];
    const need = (cond, msg) => { if (!cond) errs.push(msg); };
    need(p && typeof p === 'object', 'policy must be an object');
    if (errs.length) return errs;
    need(typeof p.version === 'string' && /^\d+\.\d+\.\d+$/.test(p.version), 'version must be semver text, e.g. "1.1.0"');
    const c = p.costs || {};
    ['variable_processing', 'fixed_processing', 'return_handling_per_item'].forEach(k => need(typeof c[k] === 'number' && c[k] >= 0, `costs.${k} must be a number >= 0`));
    const l = p.expected_loss_by_risk || {};
    ['Low', 'Medium', 'High'].forEach(k => need(typeof l[k] === 'number' && l[k] >= 0 && l[k] < 1, `expected_loss_by_risk.${k} must be a rate between 0 and 1`));
    need(Array.isArray(p.ramp) && p.ramp.length > 0, 'ramp must be a non-empty list');
    (p.ramp || []).forEach((r, i) => need(r.from <= r.to && r.factor >= 0 && r.factor <= 1.5, `ramp[${i}] invalid`));
    need(Array.isArray(p.triggers), 'triggers must be a list');
    const ids = new Set();
    (p.triggers || []).forEach((t, i) => {
      need(t.id && !ids.has(t.id), `triggers[${i}] needs a unique id`); ids.add(t.id);
      need(FIELDS.includes(t.field), `trigger ${t.id}: unsupported field "${t.field}"`);
      need(OPS.includes(t.op), `trigger ${t.id}: unsupported op "${t.op}"`);
      need(Array.isArray(t.approvers) && t.approvers.length > 0, `trigger ${t.id}: approvers must be a non-empty list`);
      (t.unless || []).forEach((u, j) => {
        need(FIELDS.includes(u.field), `trigger ${t.id} unless[${j}]: unsupported field "${u.field}"`);
        need(OPS.includes(u.op), `trigger ${t.id} unless[${j}]: unsupported op "${u.op}"`);
      });
    });
    const d = p.dispositions || {};
    need(typeof d.decline_below_cm === 'number', 'dispositions.decline_below_cm must be a number');
    need(typeof d.revise_below_cm === 'number', 'dispositions.revise_below_cm must be a number');
    need(d.revise_below_cm >= d.decline_below_cm, 'revise_below_cm must be >= decline_below_cm');
    need(Array.isArray(p.approver_order), 'approver_order must be a list');
    return errs;
  }

  function lossRate(policy, tier) {
    const r = policy.expected_loss_by_risk[tier];
    if (typeof r !== 'number') throw new Error('Unknown risk tier ' + tier);
    return r;
  }

  /** Steady-state (full ramp) monthly economics. */
  function steadyState(deal, policy) {
    const c = policy.costs;
    const tpv = deal.steady_tpv, tx = deal.steady_txns;
    const calc = tpv * deal.variable_rate + tx * deal.fixed_fee;
    const fees = Math.max(calc, deal.monthly_minimum);
    const processing = tpv * c.variable_processing + tx * c.fixed_processing;
    const returns = tx * deal.return_rate;
    const return_handling = returns * c.return_handling_per_item;
    const expected_loss = tpv * lossRate(policy, deal.risk_tier);
    const partner_payout = fees * deal.partner_share;
    const contribution = fees - processing - return_handling - expected_loss - partner_payout;
    return {
      calculated_fees: calc, merchant_fees: fees, minimum_binds: deal.monthly_minimum > calc,
      processing, returns, return_handling, expected_loss, partner_payout, contribution,
      contribution_margin: fees ? contribution / fees : 0,
      effective_rate: tpv ? fees / tpv : 0,
      avg_ticket: tx ? tpv / tx : 0,
    };
  }

  function cmp(a, op, b) {
    switch (op) {
      case '<': return a < b; case '<=': return a <= b; case '>': return a > b;
      case '>=': return a >= b; case '==': return a == b; case '!=': return a != b;
    }
    return false;
  }

  /** Evaluate one deal under a policy: economics, triggers, disposition, route. */
  function evaluate(deal, policy) {
    const ss = steadyState(deal, policy);
    const facts = Object.assign({}, deal, ss);
    const fired = [];
    for (const t of policy.triggers) {
      if (!cmp(facts[t.field], t.op, t.value)) continue;
      if (t.unless && t.unless.length && t.unless.every(u => cmp(facts[u.field], u.op, u.value))) continue;
      fired.push(t);
    }
    const d = policy.dispositions;
    let disposition;
    if (ss.contribution_margin < d.decline_below_cm) disposition = 'Decline as proposed';
    else if (ss.contribution_margin < d.revise_below_cm) disposition = 'Revise terms';
    else if (fired.length) disposition = 'Escalate';
    else disposition = 'Approve - within policy';

    let approvers;
    if (disposition === 'Approve - within policy') approvers = [(d.auto_approver || 'Deal Desk') + ' (auto)'];
    else {
      const set = new Set(['Deal Desk']);
      fired.forEach(t => t.approvers.forEach(a => set.add(a)));
      if (disposition !== 'Escalate') (d.restructure_approvers || []).forEach(a => set.add(a));
      const order = policy.approver_order || [];
      approvers = [...set].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
    }
    // fee uplift needed to reach the margin floor trigger (if one exists)
    const floor = (policy.triggers.find(t => t.field === 'contribution_margin' && (t.op === '<' || t.op === '<=')) || {}).value;
    let uplift_bps = null;
    if (typeof floor === 'number') {
      const denom = 1 - deal.partner_share - floor;
      const varCost = ss.processing + ss.return_handling + ss.expected_loss;
      uplift_bps = denom > 0 ? Math.max(0, (varCost / denom - ss.merchant_fees) / deal.steady_tpv * 10000) : null;
    }
    return { id: deal.id, deal, ...ss, triggers: fired.map(t => ({ id: t.id, label: t.label, field: t.field, op: t.op, value: t.value, actual: facts[t.field] })), disposition, approvers, uplift_bps };
  }

  function rampFactor(policy, activeMonth) {
    if (activeMonth < 1) return 0;
    const r = policy.ramp.find(x => activeMonth >= x.from && activeMonth <= x.to);
    return r ? r.factor : policy.ramp[policy.ramp.length - 1].factor;
  }

  /** Twelve calendar months of year-one economics. */
  function yearOne(deal, policy, months) {
    months = months || (policy.baseline && policy.baseline.term_months) || 12;
    const c = policy.costs, lr = lossRate(policy, deal.risk_tier);
    const rows = [];
    for (let m = 1; m <= months; m++) {
      const active = m >= deal.launch_month ? m - deal.launch_month + 1 : 0;
      const f = rampFactor(policy, active);
      const tpv = deal.steady_tpv * f, tx = deal.steady_txns * f;
      const calc = tpv * deal.variable_rate + tx * deal.fixed_fee;
      const fees = active ? Math.max(calc, deal.monthly_minimum) : 0;
      const processing = tpv * c.variable_processing + tx * c.fixed_processing;
      const returns = tx * deal.return_rate;
      const return_handling = returns * c.return_handling_per_item;
      const expected_loss = tpv * lr;
      const partner_payout = fees * deal.partner_share;
      rows.push({ month: m, active, ramp: f, tpv, txns: tx, calculated_fees: calc, merchant_fees: fees,
        minimum_binds: active > 0 && deal.monthly_minimum > calc, processing, returns, return_handling,
        expected_loss, partner_payout, contribution: fees - processing - return_handling - expected_loss - partner_payout });
    }
    const sum = k => rows.reduce((s, r) => s + (typeof r[k] === 'boolean' ? (r[k] ? 1 : 0) : r[k]), 0);
    const total = { active_months: rows.filter(r => r.active).length, tpv: sum('tpv'), txns: sum('txns'),
      merchant_fees: sum('merchant_fees'), processing: sum('processing'), returns: sum('returns'),
      return_handling: sum('return_handling'), expected_loss: sum('expected_loss'), partner_payout: sum('partner_payout'),
      contribution: sum('contribution'), minimum_months: sum('minimum_binds') };
    total.contribution_margin = total.merchant_fees ? total.contribution / total.merchant_fees : 0;
    return { rows, total };
  }

  function downside(deal, policy) {
    const s = (policy.scenarios && policy.scenarios.downside) || { volume_cut: 0.5, launch_delay_months: 2, return_rate_uplift: 0.5 };
    return Object.assign({}, deal, {
      steady_tpv: deal.steady_tpv * (1 - s.volume_cut),
      steady_txns: deal.steady_txns * (1 - s.volume_cut),
      launch_month: deal.launch_month + s.launch_delay_months,
      return_rate: deal.return_rate * (1 + s.return_rate_uplift),
    });
  }

  function withCounter(deal, counter) {
    const out = Object.assign({}, deal);
    Object.keys(counter || {}).forEach(k => { if (k !== 'rationale' && typeof counter[k] === 'number') out[k] = counter[k]; });
    return out;
  }

  /** Before/after replay of a deal set under two policies. */
  function impact(deals, oldPolicy, newPolicy) {
    return deals.map(d => {
      const a = evaluate(d, oldPolicy), b = evaluate(d, newPolicy);
      return { id: d.id, client: d.client, before: a, after: b,
        changed: a.disposition !== b.disposition || a.approvers.join('|') !== b.approvers.join('|') || Math.abs(a.contribution - b.contribution) > 0.005 };
    });
  }

  return { extractPolicyYaml, replacePolicyYaml, validatePolicy, steadyState, evaluate, yearOne, downside, withCounter, impact, rampFactor, FIELDS, OPS };
});
