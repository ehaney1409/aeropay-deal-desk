/* Deal Desk Slack messages as Block Kit JSON, generated from engine results.
 * Every message is built from the policy engine, so Slack always shows the same
 * numbers, triggers and route as the app and the Excel model. */
'use strict';
const E = require('../engine/engine.js');

// Role → Slack user group handle. Replace with real IDs (<!subteam^S0123>) at install.
const GROUPS = {
  'Deal Desk': '@deal-desk', Revenue: '@dd-revenue', Finance: '@dd-finance',
  Partnerships: '@dd-partnerships', 'Risk & Compliance': '@dd-risk',
};
const usd = x => (x < 0 ? '-$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US');
const usdk = x => (x < 0 ? '-$' : '$') + (Math.abs(x) / 1000).toFixed(1) + 'k';
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const ICON = { 'Approve - within policy': ':white_check_mark:', Escalate: ':large_yellow_circle:', 'Revise terms': ':large_purple_circle:', 'Decline as proposed': ':red_circle:' };
const btn = (text, action_id, value, style) => Object.assign({ type: 'button', text: { type: 'plain_text', text }, action_id, value }, style ? { style } : {});
const md = text => ({ type: 'section', text: { type: 'mrkdwn', text } });
const ctx = text => ({ type: 'context', elements: [{ type: 'mrkdwn', text }] });

function econFields(r) {
  return { type: 'section', fields: [
    { type: 'mrkdwn', text: `*Fees / month*\n${usd(r.merchant_fees)}` },
    { type: 'mrkdwn', text: `*Contribution / month*\n${usd(r.contribution)}` },
    { type: 'mrkdwn', text: `*Margin*\n${pct(r.contribution_margin)}` },
    { type: 'mrkdwn', text: `*Terms*\n${pct(r.deal.variable_rate, 2)} + $${r.deal.fixed_fee.toFixed(2)} · min ${usd(r.deal.monthly_minimum)}` },
  ] };
}
const triggerText = r => r.triggers.length
  ? r.triggers.map(t => `• ${t.label}`).join('\n')
  : '• None. Within policy.';

/** Root message in #deal-desk: one thread per request version. */
function requestCard(r, policy, opts = {}) {
  const d = r.deal, v = opts.version || d.version || 1;
  const pending = r.disposition.startsWith('Approve') ? [] : r.approvers.filter(a => a !== 'Deal Desk');
  return { channel: '#deal-desk', text: `${d.id} ${d.client}: ${r.disposition}`, blocks: [
    { type: 'header', text: { type: 'plain_text', text: `${d.id} · ${d.client} · v${v}` } },
    md(`${ICON[r.disposition]} *${r.disposition}*  ·  ${d.segment} · ${d.risk_tier} risk · seller ${d.sales_owner}`),
    econFields(r),
    md(`*Why*\n${triggerText(r)}`),
    pending.length
      ? md(`*Waiting on*\n${pending.map(a => `:hourglass_flowing_sand: ${GROUPS[a] || a}`).join('   ')}`)
      : md(':lock: *Terms locked.* Quote unlocked in HubSpot.'),
    { type: 'actions', elements: [btn('Open in Deal Desk', 'open_request', d.id), btn('Propose counter', 'propose_counter', d.id), btn('Withdraw', 'withdraw', d.id)] },
    ctx(`Policy v${policy.version} · steady state at full ramp · year-one and scenarios in the app`),
  ] };
}

/** Ask sent to one approver group, in the thread and mirrored to the group's channel. */
function approverAsk(r, role, policy) {
  const d = r.deal, mine = r.triggers.filter(t => {
    const pt = policy.triggers.find(x => x.id === t.id); return pt && pt.approvers.includes(role);
  });
  const restructure = !r.disposition.startsWith('Escalate') && (policy.dispositions.restructure_approvers || []).includes(role);
  const why = mine.map(t => `• ${t.label}: ${fmtActual(t)}`).concat(restructure ? [`• ${r.disposition}: agree the counter before it goes back to the seller`] : []);
  const sla = { Revenue: '1 business day', Finance: '1 business day', Partnerships: '2 business days', 'Risk & Compliance': '2 business days' }[role] || '1 business day';
  return { channel: channelFor(role), thread_of: `${d.id} root`, text: `${GROUPS[role]} decision needed on ${d.id}`, blocks: [
    md(`${GROUPS[role]} *decision needed on ${d.id} ${d.client}* (SLA ${sla})\n${why.join('\n')}`),
    r.uplift_bps > 0 ? ctx(`To clear the margin floor, fees need +${r.uplift_bps.toFixed(1)} bps of TPV (about ${usd(r.uplift_bps / 10000 * d.steady_tpv)}/month).`) : ctx(`Margin ${pct(r.contribution_margin)}; contribution ${usdk(r.contribution)}/month.`),
    { type: 'actions', elements: [btn('Approve', 'approve', `${d.id}|${role}`, 'primary'), btn('Reject', 'reject', `${d.id}|${role}`, 'danger'), btn('Ask a question', 'ask', `${d.id}|${role}`), btn('Propose counter', 'propose_counter', d.id)] },
  ] };
}
const channelFor = role => ({ Revenue: '#dd-revenue', Finance: '#dd-finance', Partnerships: '#dd-partnerships', 'Risk & Compliance': '#dd-risk' }[role] || '#deal-desk');
function fmtActual(t) {
  const v = t.actual;
  if (['variable_rate', 'partner_share', 'return_rate', 'contribution_margin'].includes(t.field)) return `${pct(v, t.field === 'variable_rate' || t.field === 'return_rate' ? 2 : 1)} vs ${t.op} ${pct(t.value, t.field === 'variable_rate' || t.field === 'return_rate' ? 2 : 1)}`;
  if (t.field === 'fixed_fee') return `$${v.toFixed(2)} vs ${t.op} $${t.value.toFixed(2)}`;
  if (typeof v === 'number') return `${usd(v)} vs ${t.op} ${usd(t.value)}`;
  return String(v);
}

/** Thread update after a decision. */
function decisionReply(r, role, decision, who, note) {
  const ok = decision === 'approved';
  return { channel: '#deal-desk', thread_of: `${r.deal.id} root`, text: `${role} ${decision} ${r.deal.id}`, blocks: [
    md(`${ok ? ':white_check_mark:' : ':x:'} *${role} ${decision}* by ${who}${note ? `: “${note}”` : ''}`),
    ok ? ctx('Card updated. Terms lock when the last approver signs.') : ctx('Any reject returns the request to the seller. Pending approvals are cancelled and the quote stays blocked.'),
  ] };
}

/** Seller-facing note for Revise / Decline, with what would make it workable. */
function sellerGuidance(r, counter) {
  const d = r.deal;
  const lines = [`*${d.id} ${d.client}: ${r.disposition}.* Margin ${pct(r.contribution_margin)} (floor 45%).`];
  if (r.uplift_bps != null && r.uplift_bps > 0) lines.push(`Fees need about +${r.uplift_bps.toFixed(0)} bps of TPV to clear the floor at these volumes.`);
  if (counter) lines.push(`Deal Desk counter on file: ${counter}`);
  return { channel: 'DM: ' + d.sales_owner, text: `${d.id} needs new terms`, blocks: [md(lines.join('\n')),
    { type: 'actions', elements: [btn('Resubmit with new terms', 'resubmit', d.id, 'primary'), btn('Ask Deal Desk', 'ask', d.id)] }] };
}

/** Intake modal opened by /dealdesk or a HubSpot deal shortcut. */
function intakeModal() {
  const num = (id, label, hint) => ({ type: 'input', block_id: id, label: { type: 'plain_text', text: label }, hint: hint ? { type: 'plain_text', text: hint } : undefined,
    element: { type: 'number_input', is_decimal_allowed: true, action_id: id } });
  return { type: 'modal', callback_id: 'pricing_request', title: { type: 'plain_text', text: 'Pricing request' },
    submit: { type: 'plain_text', text: 'Price it' }, close: { type: 'plain_text', text: 'Cancel' }, blocks: [
      { type: 'input', block_id: 'deal', label: { type: 'plain_text', text: 'HubSpot deal' }, element: { type: 'external_select', action_id: 'deal', min_query_length: 2 } },
      num('steady_tpv', 'Steady TPV ($ / month)'), num('steady_txns', 'Steady transactions / month'),
      num('variable_rate', 'Variable rate (%)', 'Standard 1.25%'), num('fixed_fee', 'Fixed fee ($ / txn)', 'Standard $0.25'),
      num('monthly_minimum', 'Monthly minimum ($)', 'Standard $2,500'), num('partner_share', 'Partner share (%)', '0 if direct'),
      num('return_rate', 'Projected ACH return rate (%)'), num('launch_month', 'Launch month (1–12)'),
      { type: 'input', block_id: 'risk_tier', label: { type: 'plain_text', text: 'Risk tier' }, element: { type: 'static_select', action_id: 'risk_tier',
        options: ['Low', 'Medium', 'High'].map(t => ({ text: { type: 'plain_text', text: t }, value: t })) } },
      { type: 'input', block_id: 'notes', optional: true, label: { type: 'plain_text', text: 'Context for approvers' }, element: { type: 'plain_text_input', action_id: 'notes', multiline: true } },
    ] };
}

/** The five workflow events from the case dataset. */
function workflowEvents(deals, policy) {
  const find = id => deals.find(d => d.id === id);
  const p05 = find('P-05'), p05v2 = Object.assign({}, p05, { variable_rate: 0.0065 });
  const a = E.evaluate(p05, policy), b = E.evaluate(p05v2, policy);
  const p06 = find('P-06'), p06v2 = Object.assign({}, p06, { partner_share: 0.25 });
  const c = E.evaluate(p06, policy), e = E.evaluate(p06v2, policy);
  return [
    { event: 'E-01', title: 'Missing required field at submission (P-02)', messages: [
      { channel: 'Modal (inline error)', text: 'Validation blocks submit', blocks: [md(':warning: *Steady transactions / month is required.* Nothing is calculated or routed until it is filled in. The modal stays open with the seller’s other entries kept.')] },
      { channel: '#deal-desk', text: 'Resubmission via API missing field', blocks: [md(`:warning: *P-02 Copper Market v2 can’t be priced yet.* Projected transactions per month is missing. Nothing was calculated or routed. ${find('P-02').sales_owner}, add it and resubmit.`),
        { type: 'actions', elements: [btn('Fix request', 'resubmit', 'P-02', 'primary')] }, ctx('Logged: validation failure, timestamp, requested correction.')] },
    ] },
    { event: 'E-02', title: 'Terms changed after approval (P-05)', messages: [
      { channel: '#deal-desk', thread_of: 'P-05 root', text: 'P-05 v2', blocks: [
        md(`:arrows_counterclockwise: *P-05 Atlas Trading is now v2:* rate 0.72% → 0.65%, requested by ${p05.sales_owner}.\n:no_entry: Prior approvals voided. Quote release blocked.`),
        md(`Margin ${pct(a.contribution_margin)} → *${pct(b.contribution_margin)}*. Contribution ${usdk(a.contribution)} → *${usdk(b.contribution)}* a month. *${b.disposition}.*`),
        md(`Re-routed to ${b.approvers.filter(x => x !== 'Deal Desk').map(x => GROUPS[x]).join(' ')}`),
        ctx('Kept: v1 and v2 terms, the diff, the requester, the new calculation, the voided approvals.')] },
    ] },
    { event: 'E-03', title: 'Risk rejects while Revenue is pending (P-03)', messages: [
      decisionReply(E.evaluate(find('P-03'), policy), 'Risk & Compliance', 'rejected', '@risk-reviewer', '4.8% projected returns on a High-risk lender without a reserve'),
      { channel: '#dd-revenue', text: 'Ask cancelled', blocks: [md(':no_entry_sign: ~Decision needed on P-03 Harbor Lending~ *Cancelled:* Risk & Compliance rejected. Nothing for Revenue to do unless the seller resubmits.')] },
    ] },
    { event: 'E-04', title: 'Zapier times out updating HubSpot (P-11)', messages: [
      { channel: '#deal-desk', thread_of: 'P-11 root', text: 'Sync retrying', blocks: [md(':hourglass: *HubSpot stage update timed out* (run zap-4417). Retrying 3 times with backoff. Same idempotency key (P-11 v1 approved), so no duplicate updates. The seller sees “Approved, syncing to HubSpot.”')] },
      { channel: '#deal-desk-ops', text: 'Sync failed', blocks: [md(':rotating_light: *P-11 sync failed after 3 retries.* Jira OPS ticket opened and Deal Desk paged. The contract stays blocked until HubSpot matches the approved record. Nightly reconciliation re-checks.'), ctx('Kept: job ID, error detail, retry log, reconciliation result.')] },
    ] },
    { event: 'E-05', title: 'Partner share revised during negotiation (P-06)', messages: [
      { channel: '#deal-desk', thread_of: 'P-06 root', text: 'P-06 v2', blocks: [
        md(`:handshake: *Partnerships proposes P-06 Juniper Platform v2:* partner share 20% → 25%.`),
        md(`Margin ${pct(c.contribution_margin)} → *${pct(e.contribution_margin)}*. Partner payout ${usdk(c.partner_payout)} → ${usdk(e.partner_payout)} a month. Still *${e.disposition}*.`),
        md(`Needs ${e.approvers.filter(x => x !== 'Deal Desk').map(x => GROUPS[x]).join(' ')} to agree before anything goes back to the partner.`),
        ctx('Kept: revised economics, approval owners, partner-share history (20% → 25%).')] },
    ] },
  ];
}

/** Every message the 12 requests would produce today. */
function simulate(deals, policy) {
  return deals.map(d => {
    const r = E.evaluate(d, policy);
    const msgs = [requestCard(r, policy)];
    if (!r.disposition.startsWith('Approve')) r.approvers.filter(a => a !== 'Deal Desk').forEach(role => msgs.push(approverAsk(r, role, policy)));
    if (r.disposition === 'Revise terms' || r.disposition === 'Decline as proposed') msgs.push(sellerGuidance(r, d.counteroffer && d.counteroffer.rationale));
    if (d.id === 'P-01' && d.counteroffer) {
      const cr = E.evaluate(E.withCounter(d, d.counteroffer), policy);
      msgs.push({ channel: '#deal-desk', thread_of: 'P-01 root', text: 'Counter scored', blocks: [md(`:bulb: *Deal Desk counter for P-01:* 1.00% + $0.22, $40,000 minimum. Margin ${pct(r.contribution_margin)} → *${pct(cr.contribution_margin)}*: ${cr.disposition}. If Northstar accepts, no Finance sign-off is needed.`),
        { type: 'actions', elements: [btn('Send counter to seller', 'send_counter', 'P-01', 'primary'), btn('Edit counter', 'propose_counter', 'P-01')] }] });
    }
    return { id: d.id, client: d.client, disposition: r.disposition, messages: msgs };
  });
}

module.exports = { requestCard, approverAsk, decisionReply, sellerGuidance, intakeModal, workflowEvents, simulate, GROUPS };
