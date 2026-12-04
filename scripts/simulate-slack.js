#!/usr/bin/env node
/* Simulates the Slack messages the Deal Desk would post for all 12 requests and the
 * five workflow events, under the current policy. Writes Block Kit JSON (paste any
 * message into Slack's Block Kit Builder) and a readable HTML preview. */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const E = require('../engine/engine.js');
const S = require('../slack/blocks.js');

const root = path.join(__dirname, '..');
const policy = yaml.load(E.extractPolicyYaml(fs.readFileSync(path.join(root, 'policy/deal-desk-policy.md'), 'utf8')));
const deals = yaml.load(fs.readFileSync(path.join(root, 'data/pricing-requests.yaml'), 'utf8')).requests;
const out = path.join(root, 'slack/simulation');
fs.mkdirSync(out, { recursive: true });

const requests = S.simulate(deals, policy);
const events = S.workflowEvents(deals, policy);
const modal = S.intakeModal();
fs.writeFileSync(path.join(out, 'requests.json'), JSON.stringify(requests, null, 2));
fs.writeFileSync(path.join(out, 'workflow-events.json'), JSON.stringify(events, null, 2));
fs.writeFileSync(path.join(out, 'intake-modal.json'), JSON.stringify(modal, null, 2));

// ---------- HTML preview ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EMOJI = { white_check_mark: '✅', large_yellow_circle: '🟡', large_purple_circle: '🟣', red_circle: '🔴', hourglass_flowing_sand: '⏳', lock: '🔒', warning: '⚠️', arrows_counterclockwise: '🔄', no_entry: '⛔', no_entry_sign: '🚫', hourglass: '⌛', rotating_light: '🚨', handshake: '🤝', bulb: '💡', x: '❌' };
const mrkdwn = t => esc(t)
  .replace(/:([a-z_]+):/g, (m, k) => EMOJI[k] || m)
  .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<b>$2</b>')
  .replace(/(^|[\s(])~([^~\n]+)~/g, '$1<s>$2</s>')
  .replace(/(@[a-z-]+)/g, '<span class="mention">$1</span>')
  .replace(/\n/g, '<br>');
function block(b) {
  switch (b.type) {
    case 'header': return `<div class="hdr">${esc(b.text.text)}</div>`;
    case 'section': return b.fields ? `<div class="fields">${b.fields.map(f => `<div>${mrkdwn(f.text)}</div>`).join('')}</div>` : `<div class="sec">${mrkdwn(b.text.text)}</div>`;
    case 'context': return `<div class="ctx">${b.elements.map(e => mrkdwn(e.text)).join(' ')}</div>`;
    case 'actions': return `<div class="acts">${b.elements.map(e => `<span class="b ${e.style || ''}">${esc(e.text.text)}</span>`).join('')}</div>`;
    case 'input': return `<div class="inp"><label>${esc(b.label.text)}${b.optional ? ' <i>(optional)</i>' : ''}</label><div class="box">${esc(b.hint ? b.hint.text : '')}</div></div>`;
    default: return '';
  }
}
const msg = m => `<div class="msg"><div class="meta"><span class="ch">${esc(m.channel)}</span>${m.thread_of ? ' <span class="th">in thread</span>' : ''}</div><div class="bot">Deal Desk <span>APP</span></div>${m.blocks.map(block).join('')}</div>`;
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Deal Desk Slack simulation</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#FCFCF9,#14191F);--ink:light-dark(#202A35,#E8ECEF);--mute:light-dark(#687782,#9AA6B0);--line:light-dark(#D4DADE,#2C3540);--card:light-dark(#FFFFFF,#1B222A);--aqua:#64DFEB;--aquadk:light-dark(#2D6368,#64DFEB)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 Inter,system-ui,sans-serif}
header{padding:28px max(4vw,16px) 8px;max-width:1240px;margin:0 auto}h1{font-size:30px;margin:0 0 6px;font-weight:600}h2{font-size:21px;margin:28px 0 10px}
.sub{color:var(--mute);max-width:760px}main{max-width:1240px;margin:0 auto;padding:0 max(4vw,16px) 60px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr));gap:14px;align-items:start}
.group{border:1px solid var(--line);border-radius:14px;padding:14px;background:light-dark(#F6F6F1,#11161B)}
.group>h3{margin:0 0 10px;font-size:16px}
.msg{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin-bottom:10px}
.meta{font-size:12px;color:var(--mute);margin-bottom:4px}.ch{font-weight:600}.th{border:1px solid var(--line);border-radius:4px;padding:0 5px}
.bot{font-weight:700;margin-bottom:4px}.bot span{font-size:10px;font-weight:600;background:var(--line);border-radius:3px;padding:1px 4px;color:var(--mute)}
.hdr{font-weight:700;font-size:16px;margin:2px 0 4px}.sec{margin:4px 0}.ctx{font-size:12px;color:var(--mute);margin:6px 0}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin:6px 0}.mention{color:var(--aquadk);background:light-dark(#C4F2F6,#1E3B3F);border-radius:3px;padding:0 2px}
.acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.b{border:1px solid var(--line);border-radius:6px;padding:3px 10px;font-size:13px;font-weight:600}
.b.primary{background:#2D6368;border-color:#2D6368;color:#fff}.b.danger{color:#C0392B;border-color:#C0392B}
.inp label{display:block;font-weight:600;font-size:13px;margin-top:8px}.inp .box{border:1px solid var(--line);border-radius:6px;min-height:30px;padding:4px 8px;color:var(--mute);font-size:13px}
nav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}nav a{color:var(--aquadk);font-weight:600}
</style></head><body><header><h1>Deal Desk in Slack: simulated messages</h1>
<p class="sub">Generated from policy v${esc(policy.version)} by <code>scripts/simulate-slack.js</code>. Every number comes from the same engine as the app and the Excel model. One thread per request in #deal-desk; asks go to each owner’s channel with Approve and Reject buttons. Mock-up, not a live integration.</p>
<nav><a href="#intake">Intake</a><a href="#requests">12 requests</a><a href="#events">Workflow events</a></nav></header><main>
<h2 id="intake">1. Intake: /dealdesk opens this form</h2><div class="grid"><div class="group"><h3>Pricing request modal</h3><div class="msg">${modal.blocks.map(block).join('')}<div class="acts"><span class="b primary">Price it</span><span class="b">Cancel</span></div></div></div></div>
<h2 id="requests">2. What each request posts today</h2><div class="grid">${requests.map(r => `<div class="group"><h3>${esc(r.id)} ${esc(r.client)}: ${esc(r.disposition)} · ${r.messages.length} message${r.messages.length > 1 ? 's' : ''}</h3>${r.messages.map(msg).join('')}</div>`).join('')}</div>
<h2 id="events">3. Workflow events from the case</h2><div class="grid">${events.map(e => `<div class="group"><h3>${esc(e.event)} · ${esc(e.title)}</h3>${e.messages.map(msg).join('')}</div>`).join('')}</div>
</main></body></html>`;
fs.writeFileSync(path.join(out, 'preview.html'), html);
const count = requests.reduce((s, r) => s + r.messages.length, 0) + events.reduce((s, e) => s + e.messages.length, 0);
console.log(`Policy v${policy.version}: ${count} messages (${requests.length} requests, ${events.length} events) → slack/simulation/`);
