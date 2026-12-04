#!/usr/bin/env node
/* Policy CI check.
 * 1. Parses policy/deal-desk-policy.md and validates the ```yaml policy block.
 * 2. Replays the 12 regression deals and compares against tests/expected-dispositions.json.
 * 3. With --base <file>, prints a before/after impact table against an older policy file (used on pull requests).
 * Fails on schema errors, or on disposition drift unless the policy version was bumped. */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const E = require('../engine/engine.js');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const loadPolicy = md => yaml.load(E.extractPolicyYaml(md));

const policy = loadPolicy(read('policy/deal-desk-policy.md'));
const errs = E.validatePolicy(policy);
if (errs.length) { console.error('Policy schema errors:\n - ' + errs.join('\n - ')); process.exit(1); }

const deals = yaml.load(read('data/pricing-requests.yaml')).requests;
const results = deals.map(d => E.evaluate(d, policy));
const pct = x => (x * 100).toFixed(1) + '%';
const usd = x => (x < 0 ? '-$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US');

console.log(`Policy v${policy.version}: ${deals.length} regression deals`);
console.log('| ID | Client | Fees/mo | Contribution | CM | Disposition | Approvers |');
console.log('|---|---|---:|---:|---:|---|---|');
results.forEach(r => console.log(`| ${r.id} | ${r.deal.client} | ${usd(r.merchant_fees)} | ${usd(r.contribution)} | ${pct(r.contribution_margin)} | ${r.disposition} | ${r.approvers.join(', ')} |`));

const baseIdx = process.argv.indexOf('--base');
if (baseIdx > 0) {
  const base = loadPolicy(fs.readFileSync(process.argv[baseIdx + 1], 'utf8'));
  const changes = E.impact(deals, base, policy).filter(x => x.changed);
  console.log(`\nImpact vs base v${base.version}: ${changes.length} deal(s) change`);
  changes.forEach(c => console.log(`- ${c.id} ${c.client}: ${c.before.disposition} → ${c.after.disposition}; route ${c.before.approvers.join(', ')} → ${c.after.approvers.join(', ')}`));
}

const expPath = path.join(root, 'tests/expected-dispositions.json');
if (process.argv.includes('--update-snapshot')) {
  fs.writeFileSync(expPath, JSON.stringify({ policy_version: policy.version, results: results.map(r => ({ id: r.id, disposition: r.disposition, approvers: r.approvers, contribution: Math.round(r.contribution * 100) / 100 })) }, null, 2) + '\n');
  console.log('\nSnapshot updated.');
  process.exit(0);
}
const expected = JSON.parse(fs.readFileSync(expPath, 'utf8'));
const drift = results.filter(r => {
  const e = expected.results.find(x => x.id === r.id);
  return !e || e.disposition !== r.disposition || e.approvers.join('|') !== r.approvers.join('|') || Math.abs(e.contribution - r.contribution) > 0.01;
});
if (drift.length && expected.policy_version === policy.version) {
  console.error(`\n${drift.length} deal(s) drifted from the snapshot without a version bump: ${drift.map(d => d.id).join(', ')}`);
  process.exit(1);
}
console.log(drift.length ? `\n${drift.length} deal(s) differ from snapshot v${expected.policy_version}; version bumped to v${policy.version}. Run with --update-snapshot after approval.` : '\nRegression set matches snapshot.');
