#!/usr/bin/env node
// Lockstep between the watch's status row layout, the short forms the slots brought swapped
// in, and the settings page's copy. Reads the lines test/c/row_swap_dump.c prints (three
// slots' measures laid out in a row width by src/c/appendix/status_row_layout.c
// status_row_swap_short_forms) and checks src/pkjs/page/layout/preview-watch.js swapShortForms
// swaps the same slots and places every slot where the watch does. The dump built as emery has
// the rule also gives each slot the steps it tries before its short form (Today's high and
// low's), and the step each slot took, which the page must take too; and it starts with the
// slots its sweep stands for, settled as the watch settles them (status_text_marks.h
// status_slot_swap_form): the short form each brings and its own bit, which
// src/pkjs/page/status-bars/preview-status-bars.js swapForm must settle the same way. Run by
// scripts/test-c.sh; a disagreement fails it, so the Status bars tab's pictures never show a
// short form where the watch draws the whole name, or a slot where the watch doesn't.
'use strict';
const fs = require('fs');
const pw = require('../src/pkjs/page/layout/preview-watch.js');
const psb = require('../src/pkjs/page/status-bars/preview-status-bars.js');

const MIN_LINES = 150000;   // a truncated or empty dump must not pass
const MIN_FORMS = 12;       // nor emery's without its slots

/**
 * One dump line checked against the page's copy.
 * @param {string} line "<content_w> <slot> <slot> <slot> <swapped> <place> <place> <place>",
 *     a slot "<icon_w>,<text_w>,<suffix_w>,<alt_w>,<own>"; or, from emery's dump,
 *     "<content_w> <slot> <slot> <slot> <swapped> <took> <place> <place> <place>", a slot
 *     "<icon_w>,<text_w>,<suffix_w>,<alt_w>,<own>,<step_w>,<step_w>" and <took> the step each
 *     slot took, "<took>,<took>,<took>"; or a slot as the watch settles it,
 *     "form <kind> <text> <brought> <alt> <own>", each text in hex ("-" for none).
 * @returns {?string} What the page gives instead, or null when it agrees.
 */
function check(line) {
  const f = line.trim().split(' ');
  if (f[0] === 'form') {
    const text = (hex) => (hex === '-' ? '' : Buffer.from(hex, 'hex').toString('utf8'));
    const got = psb.swapForm(Number(f[1]), text(f[2]), text(f[3]));
    const have = (got.alt ? Buffer.from(got.alt, 'utf8').toString('hex') : '-') + ' ' + (got.own ? 1 : 0);
    return have === f.slice(4).join(' ') ? null : have;
  }
  const steps = f.length === 9;
  const m = f.slice(1, 4).map((s) => {
    if (s === '-') return null;
    const [iw, tw, sw, aw, own, ...rest] = s.split(',').map(Number);
    return steps ? { iw, tw, sw, aw, own: own === 1, steps: rest } : { iw, tw, sw, aw, own: own === 1 };
  });
  const got = pw.swapShortForms(Number(f[0]), m);
  const have = [String(got.swapped)].concat(steps ? [got.took.join(',')] : [])
    .concat(got.placed.map((p) => (p ? p.x + ',' + p.tw : '-'))).join(' ');
  return have === f.slice(4).join(' ') ? null : have;
}

function main() {
  const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
  if (lines.length < MIN_LINES) {
    console.error('row swap lockstep: ' + lines.length + ' lines, expected at least ' + MIN_LINES);
    process.exit(1);
  }
  const forms = lines.filter((line) => line.indexOf('form ') === 0).length;
  if (lines[lines.length - 1].trim().split(' ').length === 9 && forms < MIN_FORMS) {
    console.error('row swap lockstep: ' + forms + ' slots settled, expected at least ' + MIN_FORMS);
    process.exit(1);
  }
  const bad = [];
  lines.forEach((line) => {
    const have = check(line);
    if (have !== null) bad.push(line + '\n    page: ' + have);
  });
  if (bad.length) {
    console.error('The settings page lays out ' + bad.length + ' status rows unlike the watch:\n  ' + bad.slice(0, 10).join('\n  '));
    process.exit(1);
  }
  console.log('row swap lockstep: the page lays out ' + (lines.length - forms) + ' rows as the watch does'
    + (forms ? ', and settles ' + forms + ' slots\' short forms as it does' : ''));
}

if (require.main === module) main();
module.exports = { check };
