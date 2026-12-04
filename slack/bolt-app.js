/* Deal Desk Slack app (Bolt for JavaScript). Drop-in for the Replit server.
 *
 *   const { createDealDeskSlack } = require('./slack/bolt-app');
 *   const slack = createDealDeskSlack({ getPolicy, store });   // starts Socket Mode
 *   // When the web app creates a request, triage it into Slack too:
 *   await slack.ingest(request, { submittedBy: 'web:eric' });
 *
 * Secrets: SLACK_BOT_TOKEN (xoxb-), SLACK_APP_TOKEN (xapp-, connections:write), SLACK_SIGNING_SECRET.
 * Optional: SLACK_CHANNELS (JSON role → channel id or name), SLACK_ROLE_MEMBERS (JSON role → [Slack user ids]).
 * Without SLACK_ROLE_MEMBERS anyone may click Approve (demo mode); every click is still recorded by user id. */
'use strict';
const E = require('../engine/engine.js');
const B = require('./blocks.js');

const DEFAULT_CHANNELS = { 'Deal Desk': 'deal-desk', Revenue: 'dd-revenue', Finance: 'dd-finance', Partnerships: 'dd-partnerships', 'Risk & Compliance': 'dd-risk' };
const REQUIRED = ['steady_tpv', 'steady_txns', 'variable_rate', 'fixed_fee', 'monthly_minimum', 'partner_share', 'return_rate', 'launch_month'];
const PCT_FIELDS = ['variable_rate', 'partner_share', 'return_rate']; // entered as %, stored as decimals

/** In-memory store for a demo. The Replit app should pass its Postgres-backed store with the same methods. */
function memoryStore() {
  const m = new Map(); let n = 100;
  return {
    async nextId() { return 'R-' + (++n); },
    async save(req) { m.set(req.id, JSON.parse(JSON.stringify(req))); return req; },
    async get(id) { const r = m.get(id); return r ? JSON.parse(JSON.stringify(r)) : null; },
  };
}

/** Pure: modal values → deal object + field errors (E-01 handled inline, before any math). */
function parseSubmission(values) {
  const v = id => values[id] && values[id][id];
  const errors = {}, deal = {};
  for (const k of REQUIRED) {
    const raw = v(k) && v(k).value;
    const num = raw === undefined || raw === null || raw === '' ? NaN : Number(raw);
    if (!isFinite(num) || num < 0) { errors[k] = 'Required, and must be a number of 0 or more.'; continue; }
    deal[k] = PCT_FIELDS.includes(k) ? num / 100 : num;
  }
  if (deal.launch_month !== undefined && !(Number.isInteger(deal.launch_month) && deal.launch_month >= 1 && deal.launch_month <= 12)) errors.launch_month = 'Whole month from 1 to 12.';
  if (deal.steady_txns === 0) errors.steady_txns = 'Must be more than 0.';
  const tier = v('risk_tier') && v('risk_tier').selected_option;
  if (!tier) errors.risk_tier = 'Pick a risk tier.'; else deal.risk_tier = tier.value;
  const dealSel = v('deal') && (v('deal').selected_option || v('deal').value);
  deal.client = dealSel ? (dealSel.text ? dealSel.text.text : String(dealSel)) : 'Unnamed deal';
  deal.hubspot_deal_id = dealSel && dealSel.value ? dealSel.value : null;
  deal.notes = (v('notes') && v('notes').value) || '';
  deal.segment = deal.segment || 'Not set'; deal.version = 1;
  return { deal, errors };
}

function channelMap() {
  try { return Object.assign({}, DEFAULT_CHANNELS, JSON.parse(process.env.SLACK_CHANNELS || '{}')); } catch (e) { return DEFAULT_CHANNELS; }
}
function roleMembers() {
  try { return JSON.parse(process.env.SLACK_ROLE_MEMBERS || 'null'); } catch (e) { return null; }
}
const mayApprove = (role, userId) => { const m = roleMembers(); return !m || (m[role] || []).includes(userId); };

/** Post a request into Slack: root card in #deal-desk, then one ask per approver in its channel and the thread. */
async function triage(client, req, policy) {
  const ch = channelMap();
  const r = E.evaluate(req.deal, policy);
  const card = B.requestCard(r, policy, { version: req.deal.version });
  const root = await client.chat.postMessage({ channel: ch['Deal Desk'], text: card.text, blocks: card.blocks });
  req.slack = { channel: root.channel, ts: root.ts, asks: {} };
  req.result = { disposition: r.disposition, approvers: r.approvers, contribution_margin: r.contribution_margin, policy_version: policy.version };
  req.approvals = {};
  if (r.disposition.startsWith('Approve')) { req.status = 'approved'; return req; }
  req.status = 'in_approval';
  for (const role of r.approvers.filter(a => a !== 'Deal Desk')) {
    const ask = B.approverAsk(r, role, policy);
    ask.blocks.forEach(b => b.type === 'actions' && b.elements.forEach(el => { el.value = `${req.id}|${role}`; }));
    req.approvals[role] = 'pending';
    const inThread = await client.chat.postMessage({ channel: root.channel, thread_ts: root.ts, text: ask.text, blocks: ask.blocks });
    req.slack.asks[role] = { channel: inThread.channel, ts: inThread.ts };
    if (ch[role] && ch[role] !== ch['Deal Desk']) {
      const link = await client.chat.getPermalink({ channel: root.channel, message_ts: root.ts }).catch(() => null);
      await client.chat.postMessage({ channel: ch[role], text: ask.text, blocks: ask.blocks.concat(link && link.permalink ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: `<${link.permalink}|Open the ${req.id} thread>` }] }] : []) });
    }
  }
  if (r.disposition === 'Revise terms' || r.disposition === 'Decline as proposed') {
    const g = B.sellerGuidance(r);
    await client.chat.postMessage({ channel: root.channel, thread_ts: root.ts, text: g.text, blocks: g.blocks });
  }
  return req;
}

/** Record a decision; any reject ends the round, the last approval locks the terms. */
async function decide(client, store, id, role, decision, userId) {
  const req = await store.get(id);
  if (!req) return { error: 'Unknown request ' + id };
  if (req.status !== 'in_approval') return { error: `${id} is ${req.status}; nothing to decide.` };
  if (req.approvals[role] !== 'pending') return { error: `${role} already ${req.approvals[role]} on ${id}.` };
  if (!mayApprove(role, userId)) return { error: `Only ${role} approvers can decide this step.` };
  req.approvals[role] = decision; req.history = (req.history || []).concat([{ at: new Date().toISOString(), by: userId, role, decision }]);
  const t = { channel: req.slack.channel, thread_ts: req.slack.ts };
  const a = req.slack.asks[role];
  await client.chat.update({ channel: a.channel, ts: a.ts, text: `${role} ${decision}`, blocks: [{ type: 'section', text: { type: 'mrkdwn', text: `${decision === 'approved' ? ':white_check_mark:' : ':x:'} *${role} ${decision}* by <@${userId}>` } }] });
  if (decision === 'rejected') {
    req.status = 'returned';
    Object.keys(req.approvals).forEach(k => { if (req.approvals[k] === 'pending') req.approvals[k] = 'cancelled'; });
    await client.chat.postMessage(Object.assign({ text: `:x: ${role} rejected. ${id} goes back to the seller; pending approvals are cancelled and the quote stays blocked.` }, t));
  } else if (Object.values(req.approvals).every(s => s === 'approved')) {
    req.status = 'approved';
    await client.chat.postMessage(Object.assign({ text: `:lock: All approvals in. ${id} terms are locked under policy v${req.result.policy_version}; the quote is unlocked.` }, t));
  }
  await store.save(req);
  return { req };
}

function createDealDeskSlack({ getPolicy, store = memoryStore(), onChange = async () => {} }) {
  const { App } = require('@slack/bolt');
  const app = new App({ token: process.env.SLACK_BOT_TOKEN, appToken: process.env.SLACK_APP_TOKEN, signingSecret: process.env.SLACK_SIGNING_SECRET, socketMode: true });

  app.command('/dealdesk', async ({ ack, body, client }) => {
    await ack();
    await client.views.open({ trigger_id: body.trigger_id, view: B.intakeModal() });
  });

  // HubSpot deal search for the modal. Replace with a HubSpot API lookup; until then, typed text is used as the deal name.
  app.options('deal', async ({ ack, options }) => {
    const q = (options.value || '').trim();
    await ack({ options: q ? [{ text: { type: 'plain_text', text: q.slice(0, 75) }, value: 'manual:' + q.slice(0, 60) }] : [] });
  });

  app.view('pricing_request', async ({ ack, body, view, client }) => {
    const { deal, errors } = parseSubmission(view.state.values);
    if (Object.keys(errors).length) return ack({ response_action: 'errors', errors });
    await ack();
    const policy = await getPolicy();
    const req = { id: await store.nextId(), deal: Object.assign(deal, { sales_owner: `<@${body.user.id}>` }), submitted_by: body.user.id, created_at: new Date().toISOString(), source: 'slack' };
    req.deal.id = req.id;
    await triage(client, req, policy); await store.save(req); await onChange(req);
  });

  app.action(/^(approve|reject)$/, async ({ ack, action, body, client, respond }) => {
    await ack();
    const [id, role] = String(action.value).split('|');
    const res = await decide(client, store, id, role, action.action_id === 'approve' ? 'approved' : 'rejected', body.user.id);
    if (res.error) await respond({ response_type: 'ephemeral', replace_original: false, text: res.error });
    else await onChange(res.req);
  });

  app.action(/^(open_request|propose_counter|withdraw|ask|resubmit|send_counter)$/, async ({ ack, respond, action }) => {
    await ack();
    await respond({ response_type: 'ephemeral', replace_original: false, text: `Opening ${String(action.value).split('|')[0]} in the Deal Desk app is the next build step.` });
  });

  const started = app.start().then(() => console.log('Deal Desk Slack app connected (Socket Mode)'));
  return {
    app, started, store,
    /** Call this from the web app whenever a request is created, so web and Slack requests triage the same way. */
    async ingest(request, meta = {}) {
      const policy = await getPolicy();
      const req = { id: request.id || await store.nextId(), deal: Object.assign({ version: 1 }, request), submitted_by: meta.submittedBy || 'web', created_at: new Date().toISOString(), source: 'web' };
      req.deal.id = req.id;
      await triage(app.client, req, policy); await store.save(req); await onChange(req);
      return req;
    },
  };
}

module.exports = { createDealDeskSlack, triage, decide, parseSubmission, memoryStore };
