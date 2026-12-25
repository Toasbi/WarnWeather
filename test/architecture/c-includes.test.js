// The watchface's layering (docs/adr/0005-architecture-rules.md, section 4), checked over its
// #include graph: windows -> layers -> appendix and services, never upward; no include cycles;
// HealthService only in services/health.c; the persist API only in appendix/persist_store.{c,h};
// layers marked through appendix/paint.{c,h}, and framed in the render of a view; minute ticks
// only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { codeOf, withoutComments, relPath, listFiles, cyclesOf } = require('./source-tree.js');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'src', 'c');

// Higher includes lower. watchface.c is the app's entry point.
const RANK = { 'watchface.c': 4, windows: 3, layers: 2, appendix: 1, services: 1 };

// Upward includes the code has today. A fixed one is removed here; adding one is a decision
// for review, since the list is meant to shrink.
const UPWARD_ALLOWED = [
  'appendix/app_message.c -> layers/calendar_layer.h',
  'appendix/app_message.c -> layers/forecast_layer.h',
  'appendix/app_message.c -> layers/loading_layer.h',
  'appendix/app_message.c -> layers/rain_radar_layer.h',
  'appendix/app_message.c -> layers/status_bar.h',
  'appendix/app_message.c -> layers/top_status_layer.h',
  'appendix/app_message.c -> windows/main_window.h',
];

/**
 * The quoted includes of one file, resolved to paths relative to src/c: against the file's
 * own folder first, then against src/ (the `"c/layers/…"` form). System headers and
 * build-generated ones, which are not under src/c, are left out.
 * @param {string} rel
 * @returns {string[]}
 */
function includesOf(rel) {
  const text = withoutComments(path.join(SRC, rel));
  const out = [];
  const re = /^\s*#\s*include\s+"([^"]+)"/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    const found = [path.resolve(path.dirname(path.join(SRC, rel)), m[1]), path.resolve(SRC, '..', m[1])]
      .find((p) => fs.existsSync(p) && !path.relative(SRC, p).startsWith('..'));
    if (found) { out.push(relPath(SRC, found)); }
  }
  return out;
}

/**
 * A file's rank: its top folder's, or its own name's at the root.
 * @param {string} rel
 * @returns {number|undefined}
 */
function rankOf(rel) {
  return RANK[rel.split('/')[0]];
}

/**
 * The source with comments and string literals blanked, so a mention in prose is not a call.
 * @param {string} rel
 * @returns {string}
 */
function code(rel) {
  return codeOf(path.join(SRC, rel));
}

const FILES = listFiles(SRC, { name: /\.[ch]$/ });
const GRAPH = new Map(FILES.map((f) => [f, includesOf(f)]));

test('every file under src/c sits in a ranked folder', () => {
  FILES.forEach((f) => {
    if (f === 'hidden_visibility.h') { return; }   // force-included by wscript into every file
    assert.notEqual(rankOf(f), undefined, `${f}: not in windows/, layers/, appendix/ or services/`);
  });
});

test('no file includes one from a higher layer, except the listed ones', () => {
  const upward = [];
  GRAPH.forEach((targets, f) => {
    targets.forEach((t) => {
      if (rankOf(t) > rankOf(f)) { upward.push(`${f} -> ${t}`); }
    });
  });
  assert.deepEqual(upward.sort(), UPWARD_ALLOWED,
    'an upward include appeared, or a listed one is fixed (then remove it from UPWARD_ALLOWED)');
});

test('the include graph has no cycles', () => {
  assert.deepEqual(cyclesOf(GRAPH), []);
});

test('HealthService is called from services/health.c only', () => {
  const callers = FILES.filter((f) => /\bhealth_service_\w+\s*\(/.test(code(f)));
  assert.deepEqual(callers, ['services/health.c']);
});

// persist_store.c keeps a RAM copy of the store (every watch but aplite) that only its own
// writes keep exact: a read or a write anywhere else would go around it. Its header forwards
// each call to the SDK on aplite.
test('the persist API is called from appendix/persist_store.{c,h} only', () => {
  const sdk = /\bpersist_(exists|get_size|read_\w+|write_\w+|delete)\s*\(/;
  const callers = FILES.filter((f) => sdk.test(code(f)));
  assert.deepEqual(callers, ['appendix/persist_store.c', 'appendix/persist_store.h']);
});

// The SDK's mark draws every layer; appendix/paint.c draws the parts that changed (docs/adr/0020).
// The aplite twins mark as the SDK does.
test('a layer is marked in appendix/paint.{c,h} only, the aplite twins apart', () => {
  const callers = FILES.filter((f) => /\blayer_mark_dirty\s*\(/.test(code(f)) && !f.endsWith('_aplite.c'));
  assert.deepEqual(callers, ['appendix/paint.c', 'appendix/paint.h']);
});

// A part that moves, comes or goes leaves its old place to the others, so the whole window has to
// draw: the render of a view (windows/main_window.c render_active_view) does, and each of these
// belongs to it, or to a layer's creation. No host test compiles main_window.c, so its half is read here.
test('layers are framed, shown and hidden in the render of a view only', () => {
  const callers = FILES.filter((f) => /\blayer_set_(frame|bounds|hidden)\s*\(/.test(code(f)));
  assert.deepEqual(callers, [
    'appendix/paint.c', 'appendix/paint.h',   // paint_show
    'layers/daily_summary_layer.c',           // daily_summary_layer_place
    'layers/forecast_layer.c',                // forecast_layer_set_frame
    'layers/rain_radar_layer.c',              // created hidden
    'layers/status_bar.c',                    // status_bar_apply_view
    'windows/main_window.c',                  // place_view, for render_active_view
  ]);
  const window = code('windows/main_window.c');
  const start = window.indexOf('static bool place_view(void) {');
  const end = window.indexOf('\n}\n', start);
  assert.ok(start >= 0 && end > start, 'place_view is where the bands are placed');
  assert.match(window.slice(start, end), /^static bool place_view\(void\) \{\s*paint_all\(\);/,
    'the whole window draws once the bands moved');
  assert.doesNotMatch(window.slice(0, start) + window.slice(end), /\blayer_set_(frame|bounds|hidden)\s*\(/,
    'nothing outside place_view frames, shows or hides a band');
});

// What a part reads off the clock as it draws (a days graph's past steps, a band bar's date) moves with
// the hour or the day, and nothing marks the part for it.
test('the whole window draws on a new hour and a new day', () => {
  const window = code('windows/main_window.c');
  const start = window.indexOf('static void minute_handler(struct tm *tick_time, TimeUnits units_changed) {');
  assert.ok(start >= 0, 'minute_handler is where the clock ticks');
  assert.match(window.slice(start, window.indexOf('\n}\n', start)),
    /if \(units_changed & \(HOUR_UNIT \| DAY_UNIT\)\) \{ paint_all\(\); \}/);
});

test('the watchface ticks by the minute (and the day), never by the second', () => {
  FILES.forEach((f) => {
    assert.ok(!/\bSECOND_UNIT\b/.test(code(f)), `${f} subscribes to SECOND_UNIT`);
  });
});
