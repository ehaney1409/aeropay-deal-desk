#!/usr/bin/env node
/* Builds sample quotes for approved requests under the live policy:
 * P-01 with the Deal Desk counteroffer, P-04 and P-11 (approved within policy). Writes quotes/samples/*.pdf. */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { execSync } = require('child_process');
const E = require('../engine/engine.js');
const { generateQuote } = require('../quotes/quote-pdf.js');

const root = path.join(__dirname, '..');
const policy = yaml.load(E.extractPolicyYaml(fs.readFileSync(path.join(root, 'policy/deal-desk-policy.md'), 'utf8')));
const deals = yaml.load(fs.readFileSync(path.join(root, 'data/pricing-requests.yaml'), 'utf8')).requests;
let sha = ''; try { sha = execSync('git rev-parse HEAD', { cwd: root }).toString().trim(); } catch (e) {}
const out = path.join(root, 'quotes/samples'); fs.mkdirSync(out, { recursive: true });
const issuedAt = new Date('2026-12-04T15:00:00Z');

const cases = [
  { id: 'P-01', counter: true, approvals: [{ role: 'Deal Desk (auto)', by: 'Counter within policy', at: '2026-12-04 09:40 ET' }] },
  { id: 'P-04', approvals: [{ role: 'Deal Desk (auto)', by: 'Within policy', at: '2026-12-04 09:12 ET' }] },
  { id: 'P-11', approvals: [{ role: 'Deal Desk (auto)', by: 'Within policy', at: '2026-12-04 09:15 ET' }] },
];
(async () => {
  for (const c of cases) {
    const base = deals.find(d => d.id === c.id);
    const deal = c.counter ? Object.assign(E.withCounter(base, base.counteroffer), { version: 2 }) : Object.assign({}, base);
    const r = E.evaluate(deal, policy);
    if (!r.disposition.startsWith('Approve')) { console.log(`${c.id}: ${r.disposition} under v${policy.version}, skipped (needs human approvals first)`); continue; }
    const request = { id: c.id, status: 'approved', locked_version: deal.version, deal, approvals: c.approvals };
    for (const internal of [false, true]) {
      const pdf = await generateQuote({ request, policy, commitSha: sha, issuedAt, includeInternal: internal });
      const f = path.join(out, `${c.id}${c.counter ? '-counteroffer' : ''}${internal ? '-with-internal-record' : ''}.pdf`);
      fs.writeFileSync(f, pdf); console.log('wrote', path.relative(root, f), (pdf.length / 1024).toFixed(0) + ' KB');
    }
  }
  // The guardrail: an escalated, unapproved request cannot be quoted.
  try { await generateQuote({ request: { id: 'P-02', status: 'in_approval', locked_version: null, deal: deals[1] }, policy }); }
  catch (e) { console.log('refused as expected:', e.message); }
})();
