/* Deal Desk quote PDF. Builds a customer quote from terms that Deal Desk has approved and locked.
 *
 *   const { generateQuote } = require('./quotes/quote-pdf');
 *   const pdf = await generateQuote({ request, policy, commitSha });   // Buffer
 *
 * request: { id, status: 'approved', locked_version, deal: {…terms, version}, approvals: [{role, by, at}], submitted_by }
 * Refuses unless the request is approved and its locked version is the current one: only locked terms can be quoted.
 * Every page carries a sample notice: this is a case-study template on fictional data, not an Aeropay offer. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const SVGtoPDF = require('svg-to-pdfkit');
const E = require('../engine/engine.js');

const C = { ink: '#202A35', ink2: '#313A52', muted: '#687782', line: '#D4DADE', paper: '#F6F6F1', aqua: '#64DFEB', aquaDk: '#2D6368', aquaLt: '#C4F2F6' };
const SAMPLE_NOTICE = 'Illustrative sample from the fictional Deal Desk case study. Not an offer from Aeropay and not for use with real customers.';
const WORDMARK = path.join(__dirname, '..', 'docs', 'brand', 'aeropay-wordmark.svg');

const usd = (x, d = 0) => (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x, d = 2) => (x * 100).toFixed(d) + '%';
const day = d => d.toISOString().slice(0, 10);
const longDate = d => d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Hash of the locked commercial terms, printed on the quote so any later edit is detectable. */
function termsHash(deal) {
  const keys = ['id', 'version', 'client', 'variable_rate', 'fixed_fee', 'monthly_minimum', 'partner_share', 'steady_tpv', 'steady_txns', 'launch_month', 'risk_tier'];
  return crypto.createHash('sha256').update(JSON.stringify(keys.map(k => deal[k]))).digest('hex').slice(0, 16);
}

function assertQuotable(request) {
  if (!request || !request.deal) throw new Error('No request to quote.');
  if (request.status !== 'approved') throw new Error(`${request.id} is ${request.status || 'not approved'}: only approved, locked terms can be quoted.`);
  if (request.locked_version !== request.deal.version) throw new Error(`${request.id} terms changed after approval (locked v${request.locked_version}, current v${request.deal.version}): re-approve before quoting.`);
}

function generateQuote({ request, policy, commitSha = '', issuedAt = new Date(), validDays = 30, includeInternal = false }) {
  assertQuotable(request);
  const d = request.deal;
  const r = E.evaluate(d, policy);
  const y1 = E.yearOne(d, policy);
  const quoteNo = `Q-${d.id}-v${d.version}-${day(issuedAt).replace(/-/g, '')}`;
  const validUntil = new Date(issuedAt.getTime() + validDays * 864e5);
  const hash = termsHash(d);

  const doc = new PDFDocument({ size: 'LETTER', margins: { top: 54, bottom: 72, left: 54, right: 54 }, info: { Title: `Pricing quote ${quoteNo} (sample)`, Author: 'Deal Desk (case study)', Subject: SAMPLE_NOTICE } });
  const chunks = []; doc.on('data', c => chunks.push(c));
  const W = doc.page.width, L = 54, R = W - 54, CW = R - L;

  const footer = () => {
    const y = doc.page.height - 50, keep = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // footer sits in the bottom margin; stop pdfkit from paging
    doc.moveTo(L, y - 8).lineTo(R, y - 8).lineWidth(0.5).strokeColor(C.line).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(C.muted).text(SAMPLE_NOTICE, L, y, { width: CW - 130 });
    doc.text(`${quoteNo} · terms ${hash}`, R - 120, y, { width: 120, align: 'right' });
    doc.page.margins.bottom = keep;
  };
  const band = () => {
    doc.rect(0, 0, W, 6).fill(C.aqua);
    if (fs.existsSync(WORDMARK)) SVGtoPDF(doc, fs.readFileSync(WORDMARK, 'utf8'), L, 30, { width: 110, height: 22, preserveAspectRatio: 'xMinYMid meet' });
    else doc.font('Helvetica-Bold').fontSize(16).fillColor(C.ink).text('Aeropay', L, 32);
  };
  const label = (t, x, y, w) => doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(t.toUpperCase(), x, y, { width: w, characterSpacing: 0.4 });
  const value = (t, x, y, w, size = 11, bold = false) => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(C.ink).text(t, x, y, { width: w });
  const h2 = (t, y) => { doc.font('Helvetica-Bold').fontSize(12).fillColor(C.ink).text(t, L, y); return y + 20; };
  function table(y, cols, rows, opts = {}) {
    const widths = cols.map(c => c.w * CW);
    doc.rect(L, y, CW, 22).fill(C.paper);
    let x = L; cols.forEach((c, i) => { doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.muted).text(c.h, x + 8, y + 7, { width: widths[i] - 16, align: c.align || 'left' }); x += widths[i]; });
    y += 22;
    rows.forEach((row, ri) => {
      x = L; const h = opts.rowH || 24;
      row.forEach((cell, i) => { doc.font(opts.boldLast && ri === rows.length - 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(C.ink).text(String(cell), x + 8, y + 7, { width: widths[i] - 16, align: cols[i].align || 'left' }); x += widths[i]; });
      y += h; doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor(C.line).stroke();
    });
    return y;
  }

  // ---------------- Page 1: customer quote ----------------
  band();
  doc.font('Helvetica').fontSize(9).fillColor(C.muted).text('PRICING QUOTE · SAMPLE', R - 200, 34, { width: 200, align: 'right' });
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.aquaDk).text(quoteNo, R - 200, 47, { width: 200, align: 'right' });

  doc.font('Helvetica').fontSize(22).fillColor(C.ink).text(`Pay by bank pricing for ${d.client}`, L, 86, { width: CW });
  let y = doc.y + 14;
  const meta = [['Prepared for', d.client], ['Issued', longDate(issuedAt)], ['Valid until', longDate(validUntil)], ['Prepared by', String(d.sales_owner || request.submitted_by || 'Aeropay sales')]];
  meta.forEach((m, i) => { const x = L + i * (CW / 4); label(m[0], x, y, CW / 4 - 10); value(m[1], x, y + 12, CW / 4 - 10, 10.5); });
  y += 44;

  y = h2('Pricing', y);
  const termsRows = [
    ['Variable rate', 'Per pay-by-bank transaction, on transaction value', pct(d.variable_rate)],
    ['Per-transaction fee', 'Per pay-by-bank transaction', usd(d.fixed_fee, 2)],
    ['Monthly minimum', 'Billed if monthly fees fall below it, from launch', usd(d.monthly_minimum)],
    ['Term', 'From the launch month', `${(policy.baseline && policy.baseline.term_months) || 12} months`],
  ];
  y = table(y, [{ h: 'Item', w: 0.26 }, { h: 'How it applies', w: 0.52 }, { h: 'Price', w: 0.22, align: 'right' }], termsRows);
  y += 22;

  y = h2('What this costs at your projected volume', y);
  doc.rect(L, y, CW, 74).fill(C.aquaLt);
  const kp = [['Monthly payment volume', usd(d.steady_tpv)], ['Transactions per month', d.steady_txns.toLocaleString('en-US')], ['Estimated monthly fees', usd(r.merchant_fees)], ['Effective rate', pct(r.effective_rate)]];
  kp.forEach((k, i) => { const x = L + 12 + i * ((CW - 24) / 4); label(k[0], x, y + 12, (CW - 24) / 4 - 8); value(k[1], x, y + 42, (CW - 24) / 4 - 8, 14, true); });
  y += 86;
  doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text(`Projected volumes as submitted. Estimates assume them once fully ramped, an average payment of ${usd(r.avg_ticket, 2)} and launch in month ${d.launch_month}. Actual fees follow actual volume, subject to the monthly minimum.`, L, y, { width: CW });
  y = doc.y + 16;

  y = h2('First-year estimate', y);
  const q = [0, 1, 2, 3].map(i => y1.rows.slice(i * 3, i * 3 + 3));
  const qRows = q.map((rows, i) => [`Quarter ${i + 1}`, usd(rows.reduce((s, x) => s + x.tpv, 0)), Math.round(rows.reduce((s, x) => s + x.txns, 0)).toLocaleString('en-US'), usd(rows.reduce((s, x) => s + x.merchant_fees, 0))]);
  qRows.push(['Year one', usd(y1.total.tpv), Math.round(y1.total.txns).toLocaleString('en-US'), usd(y1.total.merchant_fees)]);
  y = table(y, [{ h: 'Period', w: 0.25 }, { h: 'Payment volume', w: 0.27, align: 'right' }, { h: 'Transactions', w: 0.22, align: 'right' }, { h: 'Estimated fees', w: 0.26, align: 'right' }], qRows, { boldLast: true, rowH: 22 });
  doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text('Volume ramps 35%, 60%, 85% and 100% of the projection by quarter after launch, per the standard onboarding plan.', L, y + 6, { width: CW });
  footer();

  // ---------------- Page 2: terms and acceptance ----------------
  doc.addPage(); band();
  y = 86;
  y = h2('Terms of this quote', y);
  const terms = [
    'Pricing applies to pay-by-bank transactions processed under this quote, at the rates in the Pricing table.',
    'If fees for a calendar month after launch fall below the monthly minimum, the difference is billed for that month.',
    'Prices assume the projected volumes, average payment size and risk profile on page 1. A material change may require repricing.',
    `This quote is valid until ${longDate(validUntil)} and is subject to the standard merchant agreement and completion of underwriting.`,
  ];
  terms.forEach((t, i) => { doc.font('Helvetica').fontSize(10).fillColor(C.ink).text(`${i + 1}.  ${t}`, L, y, { width: CW }); y = doc.y + 8; });
  doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(C.muted).text('Placeholder terms for the case study. Legal supplies the final language before any customer use.', L, y + 2, { width: CW });
  y = doc.y + 30;

  y = h2('Acceptance', y);
  doc.font('Helvetica').fontSize(10).fillColor(C.ink).text(`Signing below accepts the pricing in quote ${quoteNo}.`, L, y, { width: CW });
  y = doc.y + 34;
  const sig = (x, w, who) => {
    [['Signature', 0], ['Name', 44], ['Title', 88], ['Date', 132]].forEach(([t, dy]) => { doc.moveTo(x, y + dy).lineTo(x + w, y + dy).lineWidth(0.7).strokeColor(C.ink).stroke(); label(t, x, y + dy + 4, w); });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text(who, x, y - 22, { width: w });
  };
  sig(L, CW / 2 - 20, d.client); sig(L + CW / 2 + 20, CW / 2 - 20, 'Aeropay');
  y += 190;
  doc.rect(L, y, CW, 58).fill(C.paper);
  label('Quote reference', L + 12, y + 10, CW - 24);
  doc.font('Helvetica').fontSize(9).fillColor(C.ink).text(`${quoteNo} · request ${d.id} v${d.version} · terms ${hash} · pricing policy v${policy.version}${commitSha ? ' (' + commitSha.slice(0, 7) + ')' : ''}`, L + 12, y + 24, { width: CW - 24 });
  doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text('Generated automatically when Deal Desk locked these terms. Any change to the terms creates a new version and voids this quote.', L + 12, y + 38, { width: CW - 24 });
  footer();

  // ---------------- Optional page 3: internal Deal Desk record (never sent to the customer) ----------------
  if (includeInternal) {
    doc.addPage(); band();
    doc.rect(L, 70, CW, 22).fill('#F8E1DE');
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#A8322B').text('INTERNAL: DEAL DESK RECORD. DO NOT SEND TO THE CUSTOMER.', L + 10, 77, { width: CW - 20 });
    y = h2('Approval record', 108);
    const rec = [['Disposition', r.disposition], ['Contribution margin (steady state)', pct(r.contribution_margin, 1)], ['Contribution per month', usd(r.contribution)], ['Year-one contribution', usd(y1.total.contribution)],
      ['Triggers', r.triggers.map(t => t.label).join('; ') || 'None'], ['Policy', `v${policy.version}${commitSha ? ' · commit ' + commitSha.slice(0, 7) : ''}`]];
    y = table(y, [{ h: 'Field', w: 0.36 }, { h: 'Value', w: 0.64 }], rec);
    y += 20; y = h2('Approvals', y);
    const ap = (request.approvals || []).map(a => [a.role, a.by, a.at]);
    table(y, [{ h: 'Role', w: 0.3 }, { h: 'Approved by', w: 0.35 }, { h: 'When', w: 0.35 }], ap.length ? ap : [['Deal Desk (auto)', 'Within policy', request.approved_at || '']]);
    footer();
  }

  doc.end();
  return new Promise(res => doc.on('end', () => res(Buffer.concat(chunks))));
}

module.exports = { generateQuote, assertQuotable, termsHash, SAMPLE_NOTICE };
