// test/page/layout/preview-watch.test.js — the Watchface tab's watch (page/layout/preview-watch.js): every
// view of the cycle drawn on its screen's grid, its bands on the seats the watch gives them
// (view-cycle.js stackSeats), in the theme's colours, with the status bars' slots and the
// graph previews in their bands.
const test = require('node:test');
const assert = require('node:assert/strict');

// The engine's registries first (the icons the status rows draw), as the page loads them.
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
const eng = require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const WL = require('../../../src/pkjs/page/layout/watch-layout.js');
const plat = require('../../../src/pkjs/config-ui/lib/platform.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const pw = require('../../../src/pkjs/page/layout/preview-watch.js');
const dateFormat = require('../../../src/pkjs/calendar/domain/date-format.js');
const onbuild = require('../../../src/pkjs/page/settings/onbuild.js');

/**
 * Settings as a fresh install holds them, with overrides.
 * @param {Object} [over] Stored values over the hydrated defaults.
 * @returns {Object} S.
 */
function settings(over) {
  return Object.assign(eng.hydrate(schema, {}), over || {});
}

/**
 * The view cycle a state resolves to, and the platform's env.
 * @param {Object} S Settings.
 * @param {string} platform Platform name.
 * @returns {{views: !Array, env: !Object}}
 */
function cycle(S, platform) {
  const env = plat.computeEnv({ platform: platform });
  return { views: VC.resolveViewCycle(S, env), env: env };
}

/**
 * Each view's spoken description, as the block labels it.
 * @param {string} html The block.
 * @returns {string[]}
 */
function labels(html) {
  return (html.match(/class="wpv-v[^"]*"[^>]*aria-label="[^"]*"/g) || []).map((m) => /aria-label="([^"]*)"/.exec(m)[1]);
}

test('every preset\'s views sit where the watch places them, the filling graph running to the screen\'s foot', () => {
  // page/layout/watch-layout.js stackLayout is the watch's placement: scripts/check-fit-lockstep.js holds it
  // to layout.c for every shape, data state and Position.
  ['basalt', 'emery'].forEach((platform) => {
    const f = platform === 'emery' ? 1 : 0, sc = pw.SCREEN[f];
    ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((preset) => {
      const c = cycle(settings({ layoutPreset: preset, radarMode: 'graph', healthMode: 'all' }), platform);
      c.views.forEach((spec, i) => {
        if (!spec) { return; }
        const lay = pw.layoutView(spec, f), at = preset + ' ' + platform + ' view ' + i;
        const placed = WL.stackLayout(spec, f, pw.clockInk(null, f, false));
        assert.equal(lay.strip, spec.stripOff ? 0 : [17, 21][f], at + ': the top bar');
        assert.deepEqual(lay.bands.map((b) => b.band), placed.bands.map((b) => b.band), at + ': the bands, in order');
        lay.bands.forEach((b, j) => {
          const fills = j === lay.bands.length - 1 && b.band === placed.fill;
          assert.equal(b.y, placed.bands[j].y, at + ': band ' + b.band + ' where the watch puts it');
          assert.equal(b.y + b.h, fills ? sc.h : placed.bands[j].y + placed.bands[j].h,
            at + ': band ' + b.band + (fills ? ' fills to the foot' : ' as tall as the watch\'s'));
        });
      });
    });
  });
});

test('the Dense screen: the bar above the clock as far under the calendar as the clock is under it', () => {
  // The rows the watch inks (status_metrics.h's Gothic model, the clock's ink from clock_ink.c):
  // the calendar's last digit row, each bar's cap, the clock's digits. On emery the emulator
  // shows them evenly spaced; the page used to seat the bar 3 rows up on the calendar.
  const S = settings({ layoutPreset: 'custom', viewCount: '1', viewTop0: 'cal', viewTopSize0: '2',
    viewUpper0: 'radar', viewLower0: 'weather', viewBody0: 'forecast', viewBodySize0: 'fill', viewOrder0: 'TACB',
    viewAlign0: 'clock', radarMode: 'graph' });
  [['emery', 1, 24, 18, [8, 8, 8]], ['basalt', 0, 18, 14, [5, 6, 6]]].forEach((p) => {
    const env = plat.computeEnv({ platform: p[0] }), f = p[1], large = p[2], ch = p[3];
    const spec = VC.resolveViewCycle(S, env)[0], ink = pw.clockInk(S, f, false);
    const at = {};
    pw.layoutView(spec, f, ink).bands.forEach((b) => { at[b.band] = b; });
    assert.deepEqual(Object.keys(at), ['T', 'A', 'C', 'B', 'G'], p[0] + ': calendar, bar, clock, bar, graph');
    const cell = at.T.y + at.T.h / 2;   // the calendar's second row
    const calInk = (f ? cell + Math.trunc((at.T.h / 2 - large) / 2) - 5 : cell - 5) + large - 1;
    const capTop = (b) => b.y + WL.statusSeatY(b.h, ch) + ch - (Math.trunc(ch / 2) + 2);
    const capBottom = (b) => capTop(b) + Math.trunc(ch / 2) + 1;
    const clockTop = at.C.y + Math.trunc(at.C.h / 2) + ink.centreOff - Math.trunc(ink.inkH / 2);
    assert.deepEqual([capTop(at.A) - calInk - 1, clockTop - capBottom(at.A) - 1, capTop(at.B) - (clockTop + ink.inkH)],
      p[4], p[0] + ': blank rows calendar | bar | clock | bar');
  });
});

test('each screen is named and spoken band by band, and a tap opens its editor', () => {
  const S = settings({ layoutPreset: 'compactCal', radarMode: 'graph', healthMode: 'all' });
  const env = plat.computeEnv({ platform: 'basalt' });
  const html = pw.watchPreview(S, env, {});
  assert.deepEqual(labels(html), [
    'Edit Default: Watch bar, Calendar (2 rows), Clock, Forecast bar, Forecast',
    'Edit Flick 1: Watch bar, Clock, Health bar, Health graph',
    'Edit Flick 2: Watch bar, Clock, Radar bar, Radar'
  ]);
  // Each is a button that opens its screen's editor (screens-page.js openScreen).
  assert.deepEqual((html.match(/<button type="button" class="wpv-v wpv-btn" data-action="openScreen" data-action-arg="\d"/g)
    || []).map((b) => b.slice(-2, -1)), ['0', '1', '2']);
  assert.match(html, /<\/div><span class="wpv-tap">Tap a screen to edit it\.<\/span>$/, 'and the pin says so');
  assert.deepEqual(labels(pw.watchPreview(settings({ layoutPreset: 'fullCal', radarMode: 'off', healthMode: 'off' }), env, {})),
    ['Edit Default: Watch bar, Calendar (3 rows), Clock, Forecast bar, Forecast'], 'one view, one screen');
  assert.match(html, /^<div class="wpv n3" role="group" aria-label="Your watch">/);
  // aplite has no screen editor: its one screen is a picture.
  const aplite = plat.computeEnv({ platform: 'aplite' });
  const one = pw.watchPreview(settings({ layoutPreset: 'fullCal', radarMode: 'off', healthMode: 'off' }), aplite, {});
  assert.equal(one.indexOf('data-action="openScreen"'), -1);
  assert.equal(one.indexOf('wpv-tap'), -1);
  assert.match(one, /class="wpv-v" role="img" aria-label="Default: /);
});

test('each view is a card of its own, the screen edge to edge on its own background, pinned bare', () => {
  const env = plat.computeEnv({ platform: 'basalt' });
  const cards = (S) => pw.watchPreview(S, env, {}).match(/<div class="wpv-card" style="background:([^"]*)"><svg class="wpv-scr"/g) || [];
  const dark = cards(settings({ layoutPreset: 'compactCal', radarMode: 'graph', healthMode: 'all' }));
  assert.equal(dark.length, 3, 'three cards');
  dark.forEach((c) => assert.match(c, /background:#000000/, 'a dark watch: black cards'));
  cards(settings({ layoutPreset: 'compactCal', theme: 'light' })).forEach((c) => assert.match(c, /background:#FFFFFF/));
  const watchface = schema.tabs.find((t) => t.id === 'watchface');
  assert.equal(watchface.pinBare, true, 'the tab pins the block without a card of its own');
  const body = eng.renderBody(schema, 'watchface', { S: settings(), ENV: env, USERDATA: {}, collapsed: {},
    evalCtx: Object.assign({}, settings(), { env: env }), schema: schema, moreOpen: {} });
  assert.match(body, /<div class="pin-blk bare"><div class="wpv /);
});

/**
 * One rule's declarations, by its selector as written (comments dropped; a rule nested in an
 * @media block is not read).
 * @param {string} css A stylesheet.
 * @param {string} selector The rule's selector.
 * @returns {string} Its declarations, '' when the sheet has no such rule.
 */
function ruleOf(css, selector) {
  const rule = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((r) => r.split('{'))
    .find((r) => r.length === 2 && r[0].trim() === selector);
  return rule ? rule[1] : '';
}

/**
 * The padding a rule sets at the top, from padding-top or the padding shorthand.
 * @param {string} decls A rule's declarations.
 * @returns {number} In px; 0 when it sets none.
 */
function paddingTop(decls) {
  let top = 0;
  decls.split(';').forEach((d) => {
    const m = /^\s*(padding|padding-top)\s*:\s*(\S+)/.exec(d);
    if (m) { top = parseFloat(m[2]) || 0; }
  });
  return top;
}

/**
 * How far above a card the rings its rules draw reach: each unblurred outer box-shadow's
 * spread, less its downward offset.
 * @param {string} css A stylesheet.
 * @param {string} cls The card's class selector, e.g. '.wpv-card'.
 * @returns {number} In px; 0 when no rule draws one.
 */
function ringReach(css, cls) {
  let reach = 0;
  css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((r) => r.split('{'))
    .filter((r) => r.length === 2 && r[0].indexOf(cls) !== -1)
    .forEach((r) => {
      const m = /box-shadow\s*:\s*([^;]*)/.exec(r[1]);
      if (!m) { return; }
      m[1].split(/,(?![^(]*\))/).forEach((shadow) => {
        if (/\binset\b/.test(shadow)) { return; }
        const len = shadow.trim().split(/\s+/).filter((t) => /^-?[\d.]+(px)?$/.test(t)).map(parseFloat);
        if ((len[2] || 0) === 0) { reach = Math.max(reach, (len[3] || 0) - (len[1] || 0)); }
      });
    });
  return reach;
}

test('the pinned screens keep room above them for the ring round each card', () => {
  // A card's edge is a ring of box-shadow outside it, and the pin sits at the top of the page's
  // scroll box, which clips all above it: on Black (black page, black screen) the ring is the
  // card's only edge, and its top was cut. The room is the pin's, the bare block's and the row's.
  const fs = require('node:fs');
  const path = require('node:path');
  const shell = fs.readFileSync(path.join(__dirname, '../../../src/pkjs/config-ui/lib/shell.html'), 'utf8');
  const ring = ringReach(pw.CSS, '.wpv-card');
  assert.equal(ring, 2, 'a 1 px ring, 2 px when focused');
  assert.ok(ruleOf(shell, '.pin'), 'the shell pins the block');
  const room = paddingTop(ruleOf(shell, '.pin')) + paddingTop(ruleOf(shell, '.pin-blk.bare'))
    + paddingTop(ruleOf(pw.CSS, '.wpv'));
  assert.ok(room >= ring, room + ' px above the cards for a ' + ring + ' px ring');
});

test('the hint under the watch: a tap on a screen edits it, and a swipe changes the preset while one does', (t) => {
  // The owner, 13 Dec: "extend the info tip below the preview where it says to press a screen to
  // edit: Or swipe to change the preset." The presets' switcher answers whether a swipe goes
  // anywhere (when-resolver presetSwipes: saved-presets-page.js swipes).
  const swipes = (fn) => global.PConf.whenResolvers.register('presetSwipes', fn);
  t.after(() => swipes(undefined));
  const emery = plat.computeEnv({ platform: 'emery' });
  const apliteEnv = plat.computeEnv({ platform: 'aplite' });
  const three = settings({ layoutPreset: 'custom', viewCount: '3' });
  const aplite = Object.assign({}, three);
  onbuild.onHeal(aplite, apliteEnv);
  const hint = (S, env) => {
    const html = pw.watchPreview(S, env, {});
    assert.ok((html.match(/class="wpv-tap"/g) || []).length <= 1, 'one hint at most');
    const m = /<\/div><span class="wpv-tap">([^<]*)<\/span>$/.exec(html);
    return m ? m[1] : null;
  };
  const asked = [];
  swipes((S, env) => { asked.push([S.viewCount, env.platform]); return true; });
  assert.equal(hint(three, emery), 'Tap a screen to edit it, or swipe to change the preset.');
  assert.equal(hint(aplite, apliteEnv), 'Swipe to change the preset.', 'aplite: no screen to tap');
  assert.deepEqual(asked, [['3', 'emery'], [aplite.viewCount, 'aplite']], 'asked for the settings now, on every watch');
  swipes(() => false);
  assert.equal(hint(three, emery), 'Tap a screen to edit it.', 'no swipe goes anywhere');
  assert.equal(hint(aplite, apliteEnv), null, 'aplite: nothing to say');
  swipes(undefined);
  assert.equal(hint(three, emery), 'Tap a screen to edit it.', 'nothing asks: the presets\' page not loaded');
});

test('aplite draws a single Default view; emery its own 200×228 screen', () => {
  const S = settings({ layoutPreset: 'compactDense', radarMode: 'graph', healthMode: 'all' });
  // The page's load normalises what aplite cannot draw, as it does before any block renders.
  const apliteEnv = plat.computeEnv({ platform: 'aplite' });
  const onAplite = Object.assign({}, S);
  onbuild.onHeal(onAplite, apliteEnv);
  const aplite = pw.watchPreview(onAplite, apliteEnv, {});
  assert.equal(labels(aplite).length, 1);
  assert.match(labels(aplite)[0], /^Default: /);
  assert.match(aplite, /viewBox="-9 -9 162 186"/);
  assert.match(pw.watchPreview(S, plat.computeEnv({ platform: 'emery' }), {}), /viewBox="-12 -12 224 252"/);
});

test('the calendar: its week as Start week on says, today in its cell, Auto taking the weekday\'s colour', () => {
  const env = plat.computeEnv({ platform: 'basalt' });
  const c = cycle(settings({ layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off' }), 'basalt');
  const friday = new Date(2026, 10, 6), sunday = new Date(2026, 10, 8);
  // The strip's left slot emptied (its air quality is a number too): the first numbers drawn are
  // the calendar's.
  const draw = (over, now) => pw.screenSvg(c.views[0], 0,
    settings(Object.assign({ layoutPreset: 'compactCal', statusTopLeft: 'empty' }, over)), env, {}, 0, now).svg;
  // Today's cell: the watch's fill_rect with corner radius 1 (calendar_layer.c), its date on it.
  const todayCell = (svg) => /<rect x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" rx="1" fill="([^"]*)"><\/rect><text[^>]*fill="([^"]*)"[^>]*>(\d+)</.exec(svg);
  // A Monday start puts Friday the 6th fifth in its row; a Sunday start sixth.
  const firstRow = (svg) => (svg.match(/>(\d+)<\/text>/g) || []).slice(0, 7).map((t) => t.replace(/\D/g, ''));
  assert.deepEqual(firstRow(draw({ weekStartDay: 'mon' }, friday)), ['2', '3', '4', '5', '6', '7', '8']);
  assert.deepEqual(firstRow(draw({ weekStartDay: 'sun' }, friday)), ['1', '2', '3', '4', '5', '6', '7']);
  let cell = todayCell(draw({ colorToday: '#000000' }, friday));
  assert.deepEqual([cell[1], cell[2], cell[3]], ['#FFFFFF', '#000000', '6'], 'Auto on a weekday: the ink, the date legible over it');
  // A picture of the screen shows each colour as the display does (preview-svg.js displayColors):
  // #FF0055 as #E25874, #00AAFF as #4CB4DB; black and white as they are.
  cell = todayCell(draw({ colorToday: '#000000', colorSunday: '#FF0055' }, sunday));
  assert.equal(cell[1], '#E25874', 'Auto on a Sunday: the Sunday colour');
  cell = todayCell(draw({ colorToday: '#00AAFF' }, friday));
  assert.equal(cell[1], '#4CB4DB', 'a picked colour');
  const bw = pw.screenSvg(c.views[0], 0, settings({ layoutPreset: 'compactCal', colorToday: '#00AAFF', colorSunday: '#FF0055' }),
    plat.computeEnv({ platform: 'diorite' }), {}, 0, sunday).svg;
  assert.equal(todayCell(bw)[1], '#FFFFFF', 'a black-and-white watch draws today in its ink');
  assert.doesNotMatch(bw, /#FF0055|#E25874/, 'and no weekday colours');
});

test('the clock: the samples\' 15:00 in the time colour and the picked face\'s weight', () => {
  const env = plat.computeEnv({ platform: 'basalt' });
  const c = cycle(settings({ layoutPreset: 'noCal', radarMode: 'off', healthMode: 'off' }), 'basalt');
  const svg = (over) => pw.screenSvg(c.views[0], 0, settings(Object.assign({ layoutPreset: 'noCal' }, over)), env, {}, 0, new Date()).svg;
  // Roboto and Bitham: the watch's glyph images, tinted (test/page/layout/clock-glyphs-page.test.js has the
  // seating) in the colour as the screen shows it: #FFAA00 as #F1AA86 (displayColors).
  const tint = (over) => (/<feFlood flood-color="([^"]*)">/.exec(svg(over)) || [])[1];
  assert.equal(tint({ colorTime: '#FFFFFF', timeFont: 'roboto' }), '#FFFFFF');
  assert.equal(tint({ colorTime: '#FFAA00', timeFont: 'bitham' }), '#F1AA86');
  assert.equal((svg({ timeFont: 'bitham' }).match(/<image /g) || []).length, 5);
  // LECO: the watch's system font, tinted the same way.
  assert.equal(tint({ colorTime: '#FFAA00', timeFont: 'leco' }), '#F1AA86');
  assert.equal((svg({ timeFont: 'leco' }).match(/<image /g) || []).length, 5);
  assert.equal(svg({ timeFont: 'leco' }).indexOf('>15:00</text>'), -1, 'no stand-in text');
});

test('a light theme draws black on white, the status rows print the Status bars tab\'s slots', () => {
  const env = plat.computeEnv({ platform: 'basalt' });
  const S = settings({ layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off', theme: 'light',
    statusForecastLeft: 'city', statusForecastMid: 'empty', statusForecastRight: 'empty', statusBoldAll: false });
  const html = pw.watchPreview(S, env, {});
  assert.match(html, /<rect x="-9" y="-9" width="162" height="186" fill="#FFFFFF"><\/rect>/);
  // In the watch's Gothic 18, regular as status_row.c row_font draws a slot under no threshold
  // with Bold values off, and bold with it on.
  assert.match(html, /fill="#000000" font-family="WatchGothic18[^"]*" font-weight="400">Berlin<\/text>/, 'the city in the left slot');
  assert.match(pw.watchPreview(Object.assign({}, S, { statusBoldAll: true }), env, {}),
    /fill="#000000" font-family="WatchGothic18[^"]*" font-weight="700">Berlin<\/text>/, 'bold, black too');
});

// The owner's, 2026-11-14: a side slot's weather condition shows its whole name beside an empty
// or a short middle, and gives way to the middle's text (status_row_layout.h
// status_row_swap_short_forms). In regular weight, Bold values off (bold measures wider and swaps
// sooner: watch-bar-geometry.test.js).
test('a side slot\'s weather condition: the whole name beside an empty middle, the short form beside a long one', () => {
  const draw = (platform, mid) => pw.watchPreview(settings({ layoutPreset: 'compactCal', radarMode: 'off',
    healthMode: 'off', statusForecastLeft: 'condition', statusForecastMid: mid, statusForecastRight: 'empty',
    citySlotIcon: true, statusBoldAll: false }),
  plat.computeEnv({ platform: platform }), {});
  const shows = (html, text) => html.indexOf('>' + text + '</text>') !== -1;
  ['basalt', 'emery'].forEach((platform) => {
    assert.ok(shows(draw(platform, 'empty'), 'Partly cloudy'), platform + ': the whole name beside an empty middle');
    assert.ok(!shows(draw(platform, 'empty'), 'P.cldy'), platform);
    assert.ok(shows(draw(platform, 'temp'), 'Partly cloudy'), platform + ': and beside a short one');
  });
  // Beside the city's name the 144 px watches have no room for both: the condition gives way,
  // the city stays whole. The Pebble Time 2 holds both.
  const basalt = draw('basalt', 'city');
  assert.ok(shows(basalt, 'P.cldy') && shows(basalt, 'Berlin') && !shows(basalt, 'Partly cloudy'), 'basalt: P.cldy and Berlin');
  const emery = draw('emery', 'city');
  assert.ok(shows(emery, 'Partly cloudy') && shows(emery, 'Berlin'), 'emery: both whole');
});

// The Status bars tab's bar pictures print the text the watch shows: the short form where
// the watch's row swaps it in, not the whole name cut short by the page. In regular weight.
test('the Status bars tab\'s bar pictures print the short form where the watch does', () => {
  const sbp = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const S = settings({ layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off',
    statusForecastLeft: 'condition', statusForecastMid: 'city', statusForecastRight: 'empty', citySlotIcon: true,
    statusBoldAll: false });
  const pictures = (platform) => {
    const env = plat.computeEnv({ platform: platform });
    return [sbp.barPicture(S, env, 'forecast', { big: true }), sbp.statusBarsPreview(S, env)];
  };
  pictures('basalt').forEach((html) => {
    assert.ok(html.indexOf('P.cldy') !== -1 && html.indexOf('Berlin') !== -1, 'basalt: P.cldy and Berlin');
    assert.equal(html.indexOf('Partly cloudy'), -1, 'basalt: not the whole name');
  });
  pictures('emery').forEach((html) => {
    assert.ok(html.indexOf('Partly cloudy') !== -1 && html.indexOf('Berlin') !== -1, 'emery: both whole');
  });
});

// The date's short form, the shorter format its format falls back to (date_format.h): beside the
// Icon + text battery's "80%|5d" the default Watch bar of the 144 px watches leaves the date 31
// px, too few for any month's "Jul 2026" (46 px) to "May 2026" (56), so the watch draws the month
// alone, and so do the Status bars tab's pictures. The Pebble Time 2's wider bar keeps the whole
// date (72 px for its 56 to 66). In regular weight.
test('the Status bars tab\'s bar pictures print the date\'s short form where the watch does', () => {
  const sbp = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const S = settings({ layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off', statusTopLeft: 'aqi',
    statusTopMid: 'date', statusTopRight: 'battery', batterySlotLook: 'both', batterySlotDisplay: 'both',
    dateSlotMonthFormat: 'auto', statusBoldAll: false });
  const now = new Date();
  const date = dateFormat.formatMonthYear(now, 'auto'), month = dateFormat.formatMonthYearShort(now, 'auto');
  const pictures = (platform) => {
    const env = plat.computeEnv({ platform: platform });
    return [sbp.barPicture(S, env, 'top', { big: true }), sbp.statusBarsPreview(S, env)];
  };
  pictures('basalt').forEach((html) => {
    assert.ok(html.indexOf('>80%|5d</span>') !== -1, 'basalt: the pair');
    assert.ok(html.indexOf('>' + month + '</span>') !== -1, 'basalt: the month alone');
    assert.equal(html.indexOf(date), -1, 'basalt: not the whole date');
  });
  pictures('emery').forEach((html) => {
    assert.ok(html.indexOf('>' + date + '</span>') !== -1, 'emery: the whole date');
  });
});

test('a graph\'s pattern and clip ids carry its band\'s suffix, so two graphs never share one', () => {
  const env = plat.computeEnv({ platform: 'basalt' });
  const html = pw.watchPreview(settings({ layoutPreset: 'compactCal', radarMode: 'graph', healthMode: 'all',
    dayNightShading: true }), env, {});
  const ids = (html.match(/ id="[^"]*"/g) || []).map((m) => m.slice(5, -1));
  assert.ok(ids.length > 0, 'the graphs define patterns');
  ids.forEach((id) => assert.match(id, /-w\d+$/, id + ' carries a band suffix'));
  assert.equal(new Set(ids).size, ids.length, 'no id twice');
  (html.match(/url\(#[^)]*\)/g) || []).forEach((u) => assert.ok(ids.indexOf(u.slice(5, -1)) !== -1, u + ' points at a defined id'));
});

/**
 * The tab body the engine renders for the Watchface tab.
 * @param {Object} S Settings.
 * @param {!Object} env Platform env.
 * @returns {string} HTML.
 */
function watchfaceBody(S, env) {
  onbuild.onHeal(S, env);
  return eng.renderBody(schema, 'watchface', { S: S, ENV: env, USERDATA: {}, collapsed: {},
    evalCtx: Object.assign({}, S, { env: env }) });
}

// The Layout card's preset row is a list of names (the owner, 2026-11-06): the pinned watch at
// the top of the tab already draws the views the picked preset gives. Only aplite has the card
// now; every other watch edits its screens.
test('only aplite has a Layout card: its three calendars by name, with no pictures', () => {
  [['basalt', 0], ['emery', 0], ['diorite', 0], ['aplite', 3]].forEach((p) => {
    const env = plat.computeEnv({ platform: p[0] });
    const html = watchfaceBody(settings({ layoutPreset: 'fullCal', radarMode: 'graph', healthMode: 'all' }), env);
    const opts = html.match(/data-k="layoutPreset" data-v="[^"]*"/g) || [];
    assert.equal(opts.length, p[1], p[0] + ': one option per offered preset');
    assert.ok(!/class="pic( on)?" role="radio" aria-checked="(true|false)" data-k="layoutPreset"/.test(html),
      p[0] + ': no picture cards for the presets');
    assert.ok(/class="pic( on)?" role="radio" aria-checked="(true|false)" data-k="timeFont"/.test(html),
      p[0] + ': the Clock font row keeps its pictures');
  });
  assert.equal(global.PConf.pictureResolvers.get('layoutPresetPicture'), undefined, 'no preset picture resolver');
});

test('the calendar marks the holidays the phone holds for the picked country, in the holiday colour', () => {
  const env = plat.computeEnv({ platform: 'basalt' });
  const now = new Date(2026, 10, 6);   // a Friday
  const holidays = { country: 'DE', years: { 2026: [['11-03', null], ['11-11', ['DE-BY']]] } };
  const cal = (over, ud) => {
    const S = settings(Object.assign({ layoutPreset: 'fullCal', radarMode: 'off', healthMode: 'off',
      holidayCountry: 'DE', holidayRegion: 'all', weekStartDay: 'mon', colorUSFederal: '#0055FF' }, over));
    return pw.screenSvg(VC.resolveViewCycle(S, env)[0], 0, S, env, ud === undefined ? { holidays: holidays } : ud, 0, now).svg;
  };
  const day = (svg, n) => (new RegExp('fill="([^"]*)" font-family="[^"]*" font-weight="(\\d+)">' + n + '</text>').exec(svg) || []).slice(1);
  // #0055FF as the screen shows it (displayColors).
  assert.deepEqual(day(cal({}), 3), ['#007DCE', '700'], 'a nationwide holiday: its colour, bold');
  assert.deepEqual(day(cal({}), 11), ['#FFFFFF', '400'], 'a regional one is not the whole country\'s');
  assert.deepEqual(day(cal({ holidayRegion: 'DE-BY' }), 11), ['#007DCE', '700'], 'but is its region\'s');
  assert.deepEqual(day(cal({ holidayCountry: 'AT' }), 3), ['#FFFFFF', '400'], 'another country: nothing held');
  assert.deepEqual(day(cal({ holidaysEnabled: false }), 3), ['#FFFFFF', '400'], 'Holiday highlight off');
  assert.deepEqual(day(cal({}, {}), 3), ['#FFFFFF', '400'], 'nothing cached');
  assert.deepEqual(day(cal({ theme: 'bw' }), 3), ['#FFFFFF', '700'], 'a B/W theme: the ink, still bold');
});

test('each screen sits in a margin of its own ground, so a card\'s round corners clip nothing on it', () => {
  // The owner, 2026-11-06: the corners cut the top bar's edge slots (W45, 19:14). The ground
  // runs on round the screen, about 6 % of its width, and the card is that colour throughout.
  [['basalt', 144, 168, 9], ['emery', 200, 228, 12]].forEach((p) => {
    const env = plat.computeEnv({ platform: p[0] });
    const S = settings({ layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off', theme: 'light' });
    const svg = pw.screenSvg(VC.resolveViewCycle(S, env)[0], 0, S, env, {}, p[0] === 'emery' ? 1 : 0, new Date()).svg;
    const m = p[3], vb = [-m, -m, p[1] + 2 * m, p[2] + 2 * m].join(' ');
    assert.ok(svg.indexOf('<svg class="wpv-scr" viewBox="' + vb + '"') === 0, p[0] + ': ' + svg.slice(0, 70));
    assert.ok(svg.indexOf('<rect x="' + (-m) + '" y="' + (-m) + '" width="' + (p[1] + 2 * m) + '" height="'
      + (p[2] + 2 * m) + '" fill="#FFFFFF"></rect>') > 0, p[0] + ': the ground fills the margin');
    assert.ok(m / p[1] >= 0.06, p[0] + ': a card 90 px wide keeps over 5 px of it, past a 12 px corner\'s reach');
  });
  const html = pw.watchPreview(settings({ theme: 'light' }), plat.computeEnv({ platform: 'basalt' }), {});
  assert.match(html, /<div class="wpv-card" style="background:#FFFFFF">/, 'the card is the screen\'s white');
});

// The status icons in the pictures are the watch's own drawings (status-pixels.generated.js), at
// the box the bar's icon height paints, placed as the watch places them: the box's middle row on
// the text's cap centre (status_icon_size.h status_icon_top_y), the Pebble Classic's masks a row
// lower (status_row_aplite.c). The seat is drawn into the box, so moving it in the icon creator
// moves the picture.
test('a status slot\'s icon is the family\'s drawing for the bar\'s box, a bit mask on the Classic', () => {
  const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
  const uv = PixelIcon.pixels.icons.UV;
  assert.equal(pw._drawingAt('UV', 12, 'basalt'), uv['basalt-13'], 'an even height paints a row more');
  assert.equal(pw._drawingAt('UV', 11, 'basalt'), uv['basalt-13'], 'an odd one two more');
  assert.equal(pw._drawingAt('UV', 10, 'basalt'), uv['basalt-11']);
  assert.equal(pw._drawingAt('UV', 14, 'emery'), uv['emery-15']);
  assert.equal(pw._drawingAt('UV', 20, 'emery'), uv['emery-17'], 'the tallest box below, past the last');
  assert.equal(pw._drawingAt('UV', 12, 'aplite'), uv.A, 'the Classic draws its mask at every height');
  assert.equal(pw._drawingAt(null, 12, 'basalt'), null);
});

test('a drawing sits as the watch seats it: its box\'s middle row on the cap centre', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const C = (f) => fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'c', 'layers', f), 'utf8');
  // The rules the picture follows, as the watch has them: a drawing is laid out a row short of its box.
  assert.match(C('status_icon_size.h'), /status_icon_painted_rows\(int h\) \{ return \(h & 1\) \? h \+ 2 : h \+ 1; \}/);
  assert.match(C('status_icon_size.h'), /status_icon_top_y\(int cap_cy, int bounds_h\) \{ return cap_cy - bounds_h \/ 2; \}/);
  assert.match(C('status_row_aplite.c'), /int y0 = cy - m->n \/ 2 \+ 1;/);
  const top = (svg) => Number(/translate\(\S+ (-?\d+)\)/.exec(svg)[1]);
  const box = (n) => ({ w: 1, rows: Array(n).fill(1) });
  assert.equal(top(pw._drawingOnRow(box(13), 0, 20, '#fff', false)), 20 - 6, '13 rows: row 6 on the cap centre');
  assert.equal(top(pw._drawingOnRow(box(11), 0, 20, '#fff', false)), 20 - 5);
  assert.equal(top(pw._drawingOnRow(box(9), 0, 20, '#fff', true)), 20 + 1 - 4, 'a mask of 9 rows');
  assert.ok(pw._drawingOnRow({ w: 2, rows: [0, 3, 0] }, 5, 20, '#fff', false).indexOf('d="M0 1h2v1h-2z"') !== -1,
    'the blank rows that seat it stay blank');
});

test('the pictures draw a slot\'s drawing, its seat with it, and set the text off by its width', () => {
  const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
  const S = settings({ layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off',
    statusForecastLeft: 'uv', statusForecastMid: 'empty', statusForecastRight: 'empty' });
  const drawn = (platform) => {
    const html = pw.watchPreview(S, plat.computeEnv({ platform: platform }), {});
    return (html.match(/<path transform="translate\(\S+ \S+\)" fill="[^"]*" d="[^"]*"/g) || []);
  };
  const uv = PixelIcon.pixels.icons.UV;
  const fam = { basalt: ['basalt-11', 'basalt-13'], diorite: ['basalt-11', 'basalt-13'],
    emery: ['emery-13', 'emery-15', 'emery-17'], aplite: ['A'] };
  Object.keys(fam).forEach((platform) => {
    const ds = fam[platform].map((size) => 'd="' + PixelIcon.path(uv[size]) + '"');
    assert.ok(drawn(platform).some((p) => ds.some((d) => p.endsWith(d))), platform + ': one of its family\'s UV drawings');
  });
  // Drawings of the family's boxes in its place: a seat a pixel higher keeps the box where it is
  // and lights its ink a row up inside it; a wider drawing sets the text off by its width.
  const orig = { 'basalt-11': uv['basalt-11'], 'basalt-13': uv['basalt-13'] };
  const seated = (w, seat) => Object.keys(orig).forEach((size) => {
    const n = orig[size].rows.length, rows = Array(n).fill(0);
    rows[(n - 1) / 2 - seat] = (1 << w) - 1;
    uv[size] = { w: w, rows: rows };
  });
  const placed = (w, seat) => {
    seated(w, seat);
    const html = pw.watchPreview(S, plat.computeEnv({ platform: 'basalt' }), {});
    const d = 'd="M0 ' + ((uv['basalt-13'].rows.length - 1) / 2 - seat) + 'h' + w + 'v1h-' + w + 'z"';
    const d11 = 'd="M0 ' + ((uv['basalt-11'].rows.length - 1) / 2 - seat) + 'h' + w + 'v1h-' + w + 'z"';
    const m = new RegExp('translate\\((\\S+) (\\S+)\\)" fill="[^"]*" (' + d + '|' + d11 + ')'
      + ' shape-rendering="crispEdges"></path><text x="(\\d+)"').exec(html);
    assert.ok(m, 'w ' + w + ', seat ' + seat + ': the drawing, then its text');
    return { x: Number(m[1]), y: Number(m[2]), d: m[3], textX: Number(m[4]) };
  };
  try {
    const centred = placed(5, 0), up = placed(5, 1), wide = placed(9, 0);
    assert.equal(up.y, centred.y, 'the box stays put');
    assert.notEqual(up.d, centred.d, 'its ink a row up');
    assert.equal(centred.textX, centred.x + 5 + 3, 'the text after the drawing\'s width and the gap');
    assert.equal(wide.textX - centred.textX, 4, 'four columns wider, the text four further');
  } finally {
    Object.assign(uv, orig);
  }
});

// ── Daily summary (Pebble Time 2, docs/adr/0015) ────────────────────────────────────────────
// Its rules are daily-summary-look.js (held to daily_summary.h by scripts/check-daily-summary-lockstep.js);
// here, that the pictures place and draw it where the watch does.
const DSL = require('../../../src/pkjs/layout/domain/daily-summary-look.js');
const NOW = new Date(2026, 11, 7, 15, 0);

/**
 * One custom screen with Daily summary at a place, on a Pebble Time 2: the clock, the Forecast bar
 * and the forecast graph, Daily summary with the given count of them above it.
 * @param {string} place Its viewDaily0: '0' first, '1' under the clock, '2' right over the graph,
 *     '3' right under it.
 * @param {Object} [over] More settings.
 * @returns {{S: Object, env: Object, spec: Object}}
 */
function dailyScreen(place, over) {
  const S = settings(Object.assign({ layoutPreset: 'custom', viewCount: '1', viewTop0: 'none', viewBody0: 'forecast',
    viewUpper0: 'weather', viewLower0: 'off', viewDaily0: place }, over || {}));
  const c = cycle(S, 'emery');
  return { S: S, env: c.env, spec: c.views[0] };
}

/**
 * The rects of a markup that are 1 px wide: Daily summary's lines between the days.
 * @param {string} svg Markup.
 * @returns {Array<{x: number, y: number, h: number}>}
 */
function dayLines(svg) {
  return (svg.match(/<rect x="\d+" y="\d+" width="1" height="\d+"/g) || []).map((r) => {
    const n = r.match(/\d+/g).map(Number);
    return { x: n[0], y: n[1], h: n[3] };
  });
}

const CX = { fg: '#FFFFFF', color: true, light: false, dayLine: '#555555' };

test('Daily summary first: its look from its screen, each day of the sample with its icon, named first', () => {
  const s = dailyScreen('0');
  assert.equal(VC.dailyPlace(s.spec), 1, 'no band above it');
  const dp = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW);
  assert.equal(dp.join, DSL.JOIN.NONE);
  // Bold values on (a new install's): the icon beside each high over its low.
  assert.equal(dp.look & DSL.LOOK.SET, 5 | DSL.LOOK.ICONS | DSL.LOOK.STACKED);
  assert.equal(dp.graphDays, 0, 'standing alone');
  assert.deepEqual(dp.shown.map((d) => d.t.wd), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 'from today');
  assert.ok(dp.shown.every((d) => d.big && d.small && d.smallest && d.w.icon === d.big.w && d.w.iconSmall === d.small.w
    && d.w.iconSmallest === d.smallest.w), 'the watch\'s drawings at 17, 15 and 13 px');
  // Standing alone, its lines 1 px in from its top and bottom, 40 px apart (W / 5 from the left),
  // and one icon a day.
  const band = pw.dailyBand(dp, { x: 0, y: 30, w: 200, h: 55 }, CX);
  assert.deepEqual(dayLines(band), [40, 80, 120, 160].map((x) => ({ x: x, y: 31, h: 53 })));
  assert.equal((band.match(/shape-rendering="crispEdges"/g) || []).length, 5);
  assert.match(pw.screenSvg(s.spec, 0, s.S, s.env, {}, 1, NOW, 't').label, /^Watch bar, Daily summary, Clock, /);
  // 3 days and Weather icons off: its screen's days and icons.
  const off = dailyScreen('0', { viewDailyDays0: '3', viewDailyIcons0: false });
  const dpOff = pw.dailyOf(off.spec, off.S, off.env, off.S, NOW);
  assert.equal(dpOff.look & DSL.LOOK.SET, 3);
  const bandOff = pw.dailyBand(dpOff, { x: 0, y: 30, w: 200, h: 35 }, CX);
  assert.equal((bandOff.match(/shape-rendering="crispEdges"/g) || []).length, 0);
  assert.equal(dayLines(bandOff).length, 2);
  // The first builds' Weather icons, one for every screen, still reads while the screen has none.
  const old = dailyScreen('0', { viewDailyDays0: '3', dailySummaryIcons: false });
  assert.equal(pw.dailyOf(old.spec, old.S, old.env, old.S, NOW).look & DSL.LOOK.SET, 3);
  // Weekdays off: none drawn.
  const noWd = dailyScreen('0', { viewDailyWeekdays0: false });
  assert.equal(pw.dailyOf(noWd.spec, noWd.S, noWd.env, noWd.S, NOW).look & DSL.LOOK.SET,
    5 | DSL.LOOK.ICONS | DSL.LOOK.NO_WD | DSL.LOOK.STACKED);
});

test('Daily summary\'s numbers: bold with its screen\'s Bold values, at 5 days and at 3, the band\'s gap either side of the \'|\'', () => {
  const bold = (over) => {
    const s = dailyScreen('0', over);
    return pw.dailyOf(s.spec, s.S, s.env, s.S, NOW);
  };
  const G = (g) => g << DSL.GAP_SHIFT, ICONS = DSL.LOOK.ICONS;
  // The sample's one-digit days would fit beside the '|' bold too, yet bold with the icons takes the
  // icon beside each high over its low, every day as tall (the owner, 12 Dec: "lock stack on with
  // bold at 5 days too"); the fitted look keeps no Bold.
  const dp5 = bold({ viewDailyBold0: true });
  assert.equal(dp5.bold, true);
  assert.equal(dp5.look, 5 | ICONS | DSL.LOOK.STACKED | DSL.LOOK.BESIDE | G(2),
    '2 px between each icon, 18 px at the most, and its number, 16 px at the most');
  // Without the icons, the bold high|low on one line, 2 px either side of the '|'.
  const bare5 = bold({ viewDailyBold0: true, viewDailyIcons0: false });
  assert.equal(bare5.bold, true);
  assert.equal(bare5.look, 5 | G(2));
  assert.equal(bold({ statusBoldAll: true }).bold, true, 'the Bold values switch where the screen has none');
  assert.equal(bold({ statusBoldAll: true, viewDailyBold0: false }).bold, false, 'the screen\'s own wins');
  // Regular: the switch off and no Bold values of the screen's own.
  const REGULAR = { statusBoldAll: false };
  assert.equal(bold(REGULAR).bold, false);
  assert.equal(bold(REGULAR).look, 5 | ICONS | G(2), 'regular as bold');
  const dp3 = bold({ viewDailyBold0: true, viewDailyDays0: '3' });
  assert.equal(dp3.bold, true);
  assert.equal(dp3.look, 3 | ICONS | DSL.LOOK.STACKED, 'the weekday over the icon beside its high over its low, every day');
  assert.equal(bold(Object.assign({ viewDailyDays0: '3' }, REGULAR)).look, 3 | ICONS | G(2),
    'regular: the weekday over the icon and the high|low');
  // °F: a bold pair of two digits (44 px) doesn't fit beside the '|' in a 40 px column: each icon
  // beside its high over its low in its 17 px drawing, 1 px between them (the sample's partly cloudy
  // day 18 + 1 + 20 = 39 of 39). Regular, 45|37 fills the column: no gap.
  const f5 = bold({ viewDailyBold0: true, temperatureUnits: 'f' });
  assert.equal(f5.look, 5 | ICONS | DSL.LOOK.STACKED | DSL.LOOK.BESIDE | G(1));
  assert.deepEqual(f5.shown.map((d) => DSL.x(d.w, f5.look, 0, 40).iconPx), [17, 17, 17, 17, 17]);
  assert.equal(bold(Object.assign({ temperatureUnits: 'f' }, REGULAR)).look, 5 | ICONS);
  // Drawn: in Gothic 24 Bold, each '|' 2 px after its high and 2 px before its low.
  const band = pw.dailyBand(bare5, { x: 0, y: 30, w: 200, h: 35 }, CX);
  assert.ok(/font-weight="bold"/.test(band) || /font-weight="700"/.test(band), 'bold');
  const texts = (band.match(/<text x="\d+"[^>]*>[^<]*<\/text>/g) || []).map((t) => ({
    x: Number(/x="(\d+)"/.exec(t)[1]), s: />([^<]*)</.exec(t)[1] }));
  const d0 = bare5.shown[0], at = (str, from) => texts.filter((t) => t.s === str && t.x >= from && t.x < from + 40)[0];
  const hi = at(d0.t.hi, 0), bar = at('|', 0), lo = at(d0.t.lo, 0);
  assert.equal(bar.x - (hi.x + d0.w.hi), 2, 'the gap after the high');
  assert.equal(lo.x - (bar.x + d0.w.bar), 2, 'the gap before the low');
});

test('Daily summary at 5 days bold: the icon beside its high over its low, the two centred in the column, a day\'s icon a box smaller where it must', (t) => {
  const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
  const FS = require('../../../src/pkjs/page/forecast-graphs/forecast-sample.js');
  // The sample's °F days, the second one sunny at -10 over -12: beside 26 px of bold digits the sun
  // fits in its 13 px drawing alone (13 + 26 = 39 of 39, at 15 px 41).
  const days = FS.days;
  t.mock.method(FS, 'days', function (n, units, now) {
    const out = days.call(FS, n, units, now);
    out.daily = out.daily.map((d, i) => (i === 1 ? { weekday: d.weekday, cond: 0, high: -10, low: -12 } : d));
    return out;
  });
  const s = dailyScreen('0', { viewDailyBold0: true, temperatureUnits: 'f' });
  const dp = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW);
  const tall5 = 5 | DSL.LOOK.ICONS | DSL.LOOK.STACKED | DSL.LOOK.BESIDE;
  assert.equal(dp.look & ~DSL.LOOK.GAP, tall5);
  assert.equal(DSL.height(dp.look), 52);
  const band = pw.dailyBand(dp, { x: 0, y: 30, w: 200, h: 52 }, CX);
  // The cold day's 13 px drawing, at its place and centred on the look's 17 px icon row.
  const cold = dp.shown[1], xc = DSL.x(cold.w, dp.look, 40, 40), rc = DSL.rows(dp.look);
  assert.equal(xc.iconPx, 13);
  assert.ok(band.indexOf('translate(' + xc.icon + ' ' + (30 + rc.icon + Math.trunc((17 - cold.smallest.rows.length) / 2))
    + ')" fill="#FFFFFF" d="' + PixelIcon.path(cold.smallest) + '"') !== -1, 'the 13 px drawing in the 17 px row');
  const rows = DSL.rows(dp.look), x = DSL.x(dp.shown[0].w, dp.look, 0, 40);
  // The high on the weekday's next row, the low under it; the icon to their left.
  const textAt = (str, xx) => new RegExp('<text x="' + xx + '" y="(\\d+)"[^>]*>' + str + '</text>').exec(band);
  const hi = textAt(dp.shown[0].t.hi, x.hi), lo = textAt(dp.shown[0].t.lo, x.lo);
  assert.ok(hi && lo, 'the high and the low where the rule puts them');
  assert.equal(Number(lo[1]) - Number(hi[1]), rows.lo - rows.hi, 'the low a line under the high');
  assert.ok(x.icon + dp.shown[0].w.icon <= x.hi, 'the icon left of the numbers');
  assert.match(band, new RegExp('translate\\(' + x.icon + ' '), 'the icon at its place');
});

/**
 * The texts a band's markup draws, each with its left.
 * @param {string} svg Markup.
 * @returns {Array<{x: number, s: string}>}
 */
function bandTexts(svg) {
  return (svg.match(/<text x="-?\d+"[^>]*>[^<]*<\/text>/g) || []).map((t) => ({
    x: Number(/x="(-?\d+)"/.exec(t)[1]), s: />([^<]*)</.exec(t)[1] }));
}

test('Daily summary with Stack high and low: each day\'s high over its low beside its icon, at 5 days as at 3, Bold values '
  + 'on or off, where the watch draws them', () => {
  const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
  const ICONS = DSL.LOOK.ICONS, STACKED = DSL.LOOK.STACKED;
  const of = (over) => {
    const s = dailyScreen('0', over);
    return pw.dailyOf(s.spec, s.S, s.env, s.S, NOW);
  };
  assert.equal(of({ statusBoldAll: false }).look & STACKED, 0, 'off: the high|low on one line');
  // 5 days: the weekday, under it the icon beside the high over the low, no '|': 52 px, in Gothic
  // 24 (regular: the screen's Bold values off), where Bold values draws them (the owner, 19 Dec: with
  // Bold values off the icon went over the high).
  const dp = of({ viewDailyStack0: true, statusBoldAll: false });
  assert.equal(dp.look & ~DSL.LOOK.GAP, 5 | ICONS | STACKED | DSL.LOOK.BESIDE, 'every day stacked beside its icon');
  assert.equal(DSL.lookH(dp.look), 52);
  assert.equal(dp.bold, false);
  const band = pw.dailyBand(dp, { x: 0, y: 30, w: 200, h: 55 }, CX);
  assert.equal(bandTexts(band).filter((t) => t.s === '|').length, 0, 'no \'|\'');
  const rows = DSL.rows(dp.look);
  assert.deepEqual(rows, { wd: 2, icon: 26, hi: 19, lo: 36 });
  const yOf = (str, xx) => {
    const m = new RegExp('<text x="' + xx + '" y="(\\d+)"[^>]*>' + str + '</text>').exec(band);
    return m ? Number(m[1]) : null;
  };
  dp.shown.forEach((d, col) => {
    const x = DSL.x(d.w, dp.look, col * 40, 40);
    const wd = yOf(d.t.wd, x.wd), hi = yOf(d.t.hi, x.hi), lo = yOf(d.t.lo, x.lo);
    assert.ok(wd !== null && hi !== null && lo !== null, 'day ' + col + ': its weekday, high and low where the rule puts them');
    assert.equal(hi - wd, rows.hi - rows.wd, 'day ' + col + ': the high under the weekday');
    assert.equal(lo - hi, rows.lo - rows.hi, 'day ' + col + ': the low a line under the high');
    assert.equal(x.iconPx, 17, 'day ' + col + ': the look\'s 17 px icon');
    assert.ok(band.indexOf('translate(' + x.icon + ' ' + (30 + rows.icon + Math.trunc((17 - d.big.rows.length) / 2))
      + ')" fill="#FFFFFF" d="' + PixelIcon.path(d.big) + '"') !== -1, 'day ' + col + ': its icon beside its numbers');
    assert.ok(x.icon + x.iconPx < x.hi, 'day ' + col + ': the icon left of its numbers');
  });
  // Bold values with the icons: Stack high and low has no say, the icon beside each high over its
  // low (the owner, 12 Dec), in Gothic 24 Bold; without the icons the same rows, bold.
  const bold = of({ viewDailyStack0: true, viewDailyBold0: true });
  assert.equal(bold.look & ~DSL.LOOK.GAP, dp.look & ~DSL.LOOK.GAP, 'the same look, Bold values on or off (its gap by '
    + 'the bold digits\' widths)');
  assert.equal(bold.bold, true);
  const boldBare = of({ viewDailyStack0: true, viewDailyBold0: true, viewDailyIcons0: false });
  assert.equal(boldBare.look, 5 | STACKED);
  const boldBand = pw.dailyBand(boldBare, { x: 0, y: 30, w: 200, h: 52 }, CX);
  assert.ok(/font-weight="bold"/.test(boldBand) || /font-weight="700"/.test(boldBand), 'bold');
  // Weekdays off: 35 px. 3 days: the icon beside its high over its low, 52 px; without the
  // icons, the weekday over the high over the low.
  const REG = { viewDailyStack0: true, statusBoldAll: false };
  assert.equal(DSL.lookH(of(Object.assign({ viewDailyWeekdays0: false }, REG)).look), 35);
  const three = of(Object.assign({ viewDailyDays0: '3' }, REG));
  assert.equal(three.look, 3 | ICONS | STACKED);
  assert.equal(DSL.height(three.look), 52);
  const x3 = DSL.x(three.shown[0].w, three.look, 0, 66);
  assert.ok(x3.icon + three.shown[0].w.icon < x3.hi, 'the icon left of its numbers');
  assert.equal(of(Object.assign({ viewDailyIcons0: false }, REG)).look, 5 | STACKED);
});

test('Daily summary\'s high over its low by their digits, a minus hanging to their left, where the watch draws them (the owner, 11 Dec)', (t) => {
  const FS = require('../../../src/pkjs/page/forecast-graphs/forecast-sample.js');
  const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
  const ICONS = DSL.LOOK.ICONS, STACKED = DSL.LOOK.STACKED;
  // The page's own °C sample at 3 days bold, each icon beside its high over its low: 2 over -3,
  // 6 over -1 and 6 over 1, each digit straight under the other, a minus 6 px to the left of its
  // digits (before: each number centred whole, the 2 and the 6 3 px left of the 3 and the 1).
  const s3 = dailyScreen('0', { viewDailyBold0: true, viewDailyDays0: '3' });
  const dp3 = pw.dailyOf(s3.spec, s3.S, s3.env, s3.S, NOW);
  assert.equal(dp3.look, 3 | ICONS | STACKED);
  assert.deepEqual(dp3.shown.map((d) => [d.t.hi, d.t.lo, d.w.hiMinus, d.w.loMinus]),
    [['2', '-3', 0, 6], ['6', '-1', 0, 6], ['6', '1', 0, 0]], 'the minus measured apart');
  const texts3 = bandTexts(pw.dailyBand(dp3, { x: 0, y: 30, w: 200, h: 52 }, CX)), cw3 = DSL.colW(3, 200, 0);
  dp3.shown.forEach((d, col) => {
    const inCol = (str) => texts3.filter((x) => x.s === str && x.x >= col * cw3 && x.x < (col + 1) * cw3)[0];
    const hi = inCol(d.t.hi), lo = inCol(d.t.lo);
    assert.equal(lo.x + d.w.loMinus, hi.x + d.w.hiMinus, d.t.hi + ' over ' + d.t.lo + ': the digits one over the other');
  });
  // The owner's 5 days bold °C (test/c/daily_summary_test.c test_digits): beside 12 over -1, whose 1
  // stands where a 1 stands under 12, the sun keeps its 17 px drawing (17 + 1 + 21 = 39 of 39; 19 px
  // wide, until 23 Dec, it stepped to 15); 9 over -1 and 3 over -2 straight.
  const days = FS.days;
  t.mock.method(FS, 'days', function (n, units, now) {
    const out = days.call(FS, n, units, now);
    out.daily = [[0, 12, -1], [4, 9, -1], [2, 11, 4], [9, 3, -2], [8, 7, 2]].map((d, i) => ({
      weekday: out.daily[i].weekday, cond: d[0], high: d[1], low: d[2] }));
    return out;
  });
  const s5 = dailyScreen('0', { viewDailyBold0: true });
  const dp5 = pw.dailyOf(s5.spec, s5.S, s5.env, s5.S, NOW);
  assert.equal(dp5.look, 5 | ICONS | STACKED | DSL.LOOK.BESIDE | (1 << DSL.GAP_SHIFT), 'the icon 1 px from its numbers');
  const band = pw.dailyBand(dp5, { x: 0, y: 30, w: 200, h: 52 }, CX), texts = bandTexts(band);
  const at = (str, col) => texts.filter((x) => x.s === str && x.x >= col * 40 && x.x < (col + 1) * 40)[0].x;
  assert.deepEqual([at('12', 0), at('-1', 0)], [20, 19], '12 over -1: the 1 from 25, 5 px into the 12');
  assert.deepEqual([at('9', 1), at('-1', 1)], [68, 62]);
  assert.deepEqual([at('11', 2), at('4', 2)], [100, 105], 'no minus: the 4 under the 11\'s last digit');
  assert.deepEqual([at('3', 3), at('-2', 3)], [147, 141]);
  assert.ok(band.indexOf('translate(1 ') !== -1 && band.indexOf('d="' + PixelIcon.path(dp5.shown[0].big) + '"') !== -1,
    'the sun\'s 17 px drawing at 1');
});

test('Daily summary right over or under a days graph of its days shares its columns, its lines joined into the graph\'s', () => {
  const s = dailyScreen('2', { forecastHours: '120' });
  const dp = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW);
  assert.deepEqual([dp.join, dp.graphDays], [DSL.JOIN.OVER, 5]);
  const cw = DSL.colW(5, 200, 5);
  const band = pw.dailyBand(dp, { x: 0, y: 100, w: 200, h: 55 }, CX);
  assert.deepEqual(dayLines(band), [1, 2, 3, 4].map((c) => ({ x: c * cw, y: 100, h: 55 })), 'the band\'s whole height');
  assert.match(pw.screenSvg(s.spec, 0, s.S, s.env, {}, 1, NOW, 't').label, /Forecast bar, Daily summary, Forecast$/);
  // Right over it, with its weekdays, the graph drops its own and keeps its ticks.
  assert.doesNotMatch(pw.screenSvg(s.spec, 0, s.S, s.env, {}, 1, NOW, 't').svg, /class="days-labels"/);
  // Under a 3-day graph, 3 days with their weekdays: the graph drops its own too, so the weekdays
  // never show twice; the band's lines from the graph's edge through the 4 px between.
  const u = dailyScreen('3', { forecastHours: '72', viewDailyDays0: '3' });
  const dpU = pw.dailyOf(u.spec, u.S, u.env, u.S, NOW);
  assert.deepEqual([dpU.join, dpU.look & DSL.LOOK.NO_WD], [DSL.JOIN.UNDER, 0]);
  assert.deepEqual(dayLines(pw.dailyBand(dpU, { x: 0, y: 150, w: 200, h: 25 }, CX)).map((l) => [l.y, l.h]), [[150, 25], [150, 25]]);
  const svgU = pw.screenSvg(u.spec, 0, u.S, u.env, {}, 1, NOW, 't');
  assert.match(svgU.label, /Forecast, Daily summary$/);
  assert.doesNotMatch(svgU.svg, /class="days-labels"/, 'the graph\'s ticks alone');
  // Weekdays off: none in the band, and none in the graph either (the owner, 11 Dec): its ticks alone.
  const uOff = dailyScreen('3', { forecastHours: '72', viewDailyDays0: '3', viewDailyWeekdays0: false });
  const dpOff = pw.dailyOf(uOff.spec, uOff.S, uOff.env, uOff.S, NOW);
  assert.deepEqual([dpOff.look & DSL.LOOK.NO_WD, dpOff.ticks], [DSL.LOOK.NO_WD, true]);
  assert.doesNotMatch(pw.screenSvg(uOff.spec, 0, uOff.S, uOff.env, {}, 1, NOW, 't').svg, /class="days-labels"/);
  // Beside another day count both keep their weekdays.
  const other = dailyScreen('3', { forecastHours: '72' });
  assert.equal(pw.dailyOf(other.spec, other.S, other.env, other.S, NOW).look & DSL.LOOK.NO_WD, 0);
  assert.match(pw.screenSvg(other.spec, 0, other.S, other.env, {}, 1, NOW, 't').svg, /class="days-labels"/);
  // Between the clock and the Forecast bar it stands alone, in its own columns.
  const alone = dailyScreen('1', { forecastHours: '120' });
  const dpA = pw.dailyOf(alone.spec, alone.S, alone.env, alone.S, NOW);
  assert.deepEqual([dpA.join, dpA.graphDays], [DSL.JOIN.NONE, 0]);
  assert.match(pw.screenSvg(alone.spec, 0, alone.S, alone.env, {}, 1, NOW, 't').label, /Clock, Daily summary, Forecast bar/);
});

test('Daily summary with its Weekdays off over or under a days graph of its days: the graph shows its ticks alone; where the fit drops the band\'s weekdays, the graph keeps its own', (t) => {
  const FS = require('../../../src/pkjs/page/forecast-graphs/forecast-sample.js');
  const labels = (s) => /class="days-labels"/.test(pw.screenSvg(s.spec, 0, s.S, s.env, {}, 1, NOW, 't').svg);
  // The owner, 11 Dec: "When weekdays are disabled and it's sitting above/below the graph, then the
  // weekdays of the graph should not be shown". 5 days right over a 5-day graph, and right under it.
  [['2', DSL.JOIN.OVER], ['3', DSL.JOIN.UNDER]].forEach(([place, join]) => {
    const off = dailyScreen(place, { forecastHours: '120', viewDailyWeekdays0: false });
    const dp = pw.dailyOf(off.spec, off.S, off.env, off.S, NOW);
    assert.deepEqual([dp.join, dp.graphDays, dp.look & DSL.LOOK.NO_WD, dp.ticks], [join, 5, DSL.LOOK.NO_WD, true]);
    assert.equal(labels(off), false, 'place ' + place + ': no weekdays anywhere');
    assert.equal(labels(dailyScreen(place, { forecastHours: '120' })), false, 'with them on: the band\'s alone');
  });
  // Beside a graph of other days, or standing alone, the graph names its own days.
  assert.equal(labels(dailyScreen('2', { forecastHours: '72', viewDailyWeekdays0: false })), true, 'a 3-day graph');
  assert.equal(labels(dailyScreen('1', { forecastHours: '120', viewDailyWeekdays0: false })), true, 'standing alone');
  // The screen's Weekdays on: 5 days bold in °F with a cloudy 104 (test/c/daily_summary_test.c
  // test_join) leave out the band's icons and keep its weekdays (the owner, 12 Dec: the icons go
  // before the weekdays), so the graph shows its ticks alone. With Weather icons off the band has no
  // room for its weekdays over each high over its low: the same days fit only with each high over
  // its low in the weekdays' row, the fit's own drop, and the graph keeps its weekdays, so the days
  // stay named. Daily summary's days from the sample's own, with these numbers.
  const days = FS.days;
  t.mock.method(FS, 'days', function (n, units, now) {
    const out = days.call(FS, n, units, now);
    out.daily = [[0, 45, 37], [9, 43, 30], [2, 41, 33], [3, 44, 36], [4, 104, 81]].map((d, i) => ({
      weekday: out.daily[i].weekday, cond: d[0], high: d[1], low: d[2] }));
    return out;
  });
  const bare = dailyScreen('2', { forecastHours: '120', viewDailyBold0: true });
  const dpBare = pw.dailyOf(bare.spec, bare.S, bare.env, bare.S, NOW);
  assert.deepEqual([dpBare.look, dpBare.ticks], [5 | DSL.LOOK.STACKED, true], 'the icons go, the weekdays stay');
  assert.equal(labels(bare), false, 'the band\'s weekdays name the days');
  const drop = dailyScreen('2', { forecastHours: '120', viewDailyBold0: true, viewDailyIcons0: false });
  const dpDrop = pw.dailyOf(drop.spec, drop.S, drop.env, drop.S, NOW);
  assert.equal(dpDrop.look, 5 | DSL.LOOK.NO_WD | DSL.LOOK.STACKED, 'the band\'s weekdays dropped');
  assert.equal(dpDrop.ticks, false);
  assert.equal(labels(drop), true, 'the graph\'s weekdays name the days');
  // The same days with the screen's Weekdays off: none anywhere.
  const dropOff = dailyScreen('2', { forecastHours: '120', viewDailyBold0: true, viewDailyWeekdays0: false });
  const dpDropOff = pw.dailyOf(dropOff.spec, dropOff.S, dropOff.env, dropOff.S, NOW);
  assert.deepEqual([dpDropOff.look, dpDropOff.ticks], [5 | DSL.LOOK.NO_WD | DSL.LOOK.STACKED, true]);
  assert.equal(labels(dropOff), false);
});

test('Daily summary draws the days the watch last took (userData.dailySummary), so it fits the look the watch fits: '
  + 'the owner\'s 5 days bold over a 5-day graph with a cloudy 104 leave out their icons, which the sample\'s keep', () => {
  const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
  const COND_SUN = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js').ICONS.COND_SUN;
  const labels = (s, ud) => /class="days-labels"/.test(pw.screenSvg(s.spec, 0, s.S, s.env, ud, 1, NOW, 't').svg);
  const today = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()).getTime() / 1000;
  const sent = (start, celsius, days) => ({ dailySummary: { start: start, celsius: celsius,
    days: days.map((d) => ({ cond: d[0], high: d[1], low: d[2] })) } });
  // The owner's screen: 5 days right over a 5-day graph, with Bold values, Weather icons, Stack high
  // and low and Weekdays on, in °F.
  const s = dailyScreen('2', { forecastHours: '120', temperatureUnits: 'f', viewDailyBold0: true,
    viewDailyStack0: true });
  const STACKED = 5 | DSL.LOOK.ICONS | DSL.LOOK.STACKED;
  // The sample's days fit with their weekdays, each high over its low beside its icon; the graph
  // keeps its ticks.
  const dpSample = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW, {});
  assert.deepEqual([dpSample.look & DSL.LOOK.SET, dpSample.ticks], [STACKED, true]);
  assert.equal(labels(s, {}), false);
  // A cloudy day's two-digit pair fits beside the narrower cloud (19 + 20 px of a 39 px column, since
  // 12 Dec): the owner's cloudy week keeps its icons, as the sample's days do.
  const week = sent(today, false, [[4, 43, 30], [2, 45, 33], [8, 41, 35], [4, 39, 28], [0, 44, 31]]);
  const dpWeek = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW, week);
  assert.deepEqual([dpWeek.look & DSL.LOOK.SET, dpWeek.ticks], [STACKED, true]);
  // The watch's days: a cloudy 104 over 81 doesn't fit beside its icon even at 13 px (16 + 30 px of
  // a 39 px column), so the watch leaves out the band's icons and keeps its weekdays (the owner, 12
  // Dec), each high over its low under its weekday; the graph shows its ticks alone.
  const owner = sent(today, false, [[4, 104, 81], [2, 45, 33], [8, 41, 35], [4, 39, 28], [0, 44, 31]]);
  const dp = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW, owner);
  assert.deepEqual(dp.shown.map((d) => [d.t.wd, d.t.hi, d.t.lo]), [['Mon', '104', '81'], ['Tue', '45', '33'],
    ['Wed', '41', '35'], ['Thu', '39', '28'], ['Fri', '44', '31']], 'from today, as the watch took them');
  assert.equal(dp.shown[0].big.w, PixelIcon.forBox(PixelIcon.keyOfIcon(COND_SUN + 4), 'emery', DSL.ICON_PX).w,
    'each day measured with its own icon');
  assert.deepEqual([dp.look & DSL.LOOK.SET, dp.ticks], [5 | DSL.LOOK.STACKED, true]);
  assert.equal(labels(s, owner), false, 'the band\'s weekdays name the days');
  // In °C on the page the phone's °F days are drawn as it bakes them, the same days.
  const c = dailyScreen('2', { forecastHours: '120', temperatureUnits: 'c', viewDailyBold0: true });
  assert.deepEqual(pw.dailyOf(c.spec, c.S, c.env, c.S, NOW, owner).shown.map((d) => d.t.hi + '|' + d.t.lo),
    ['40|27', '7|1', '5|2', '4|-2', '7|-1']);
  assert.deepEqual(pw.dailyOf(s.spec, s.S, s.env, s.S, NOW, sent(today, true, [[4, 40, 27], [2, 7, 1], [8, 5, 2],
    [4, 4, -2], [0, 7, -1]])).shown.map((d) => d.t.hi + '|' + d.t.lo), ['104|81', '45|34', '41|36', '39|28', '45|30']);
  // Days gone by drop out: from yesterday, a 3-day screen draws today's three.
  const yesterday = sent(today - 86400, false, [[3, 50, 40], [4, 43, 30], [2, 45, 33], [8, 41, 35], [4, 39, 28]]);
  const s3 = dailyScreen('1', { temperatureUnits: 'f', viewDailyDays0: '3' });
  assert.deepEqual(pw.dailyOf(s3.spec, s3.S, s3.env, s3.S, NOW, yesterday).shown.map((d) => d.t.wd + ' ' + d.t.hi),
    ['Mon 43', 'Tue 45', 'Wed 41']);
  // Where they don't fill the screen's columns the sample's stand in: 4 left for 5 days, none sent.
  const sampleDays = (ud) => pw.dailyOf(s.spec, s.S, s.env, s.S, NOW, ud).shown.map((d) => d.t.hi + '|' + d.t.lo);
  assert.deepEqual(sampleDays(yesterday), sampleDays({}));
  assert.deepEqual(sampleDays({ dailySummary: null }), sampleDays({}));
  assert.notDeepEqual(sampleDays(owner), sampleDays({}));
});

test('Daily summary\'s low and its \'|\': light grey on the dark theme, black on the light one (the owner, 11 Dec), the ink on black and white; the weekday and the high in the ink, the day lines as they were', () => {
  // Regular, so each day draws its '|' (bold with the icons stacks them).
  const s = dailyScreen('0', { statusBoldAll: false });
  const dp = pw.dailyOf(s.spec, s.S, s.env, s.S, NOW);
  const box = { x: 0, y: 30, w: 200, h: 55 };
  const cw = DSL.colW(5, 200, 0);
  /**
   * The fill of each day's weekday, high, '|' and low, as the band draws them in a draw context.
   * @param {Object} cx
   * @returns {Array<string[]>}
   */
  const fills = (cx) => {
    const band = pw.dailyBand(dp, box, cx);
    const fill = (str, x) => {
      const m = new RegExp('<text x="' + x + '" y="\\d+" font-size="\\d+" fill="(#[0-9A-F]{6})"[^>]*>'
        + str.replace(/[|]/g, '\\|') + '</text>').exec(band);
      return m ? m[1] : null;
    };
    return dp.shown.map((d, col) => {
      const x = DSL.x(d.w, dp.look, col * cw, cw);
      return [fill(d.t.wd, x.wd), fill(d.t.hi, x.hi), fill('|', x.bar), fill(d.t.lo, x.lo)];
    });
  };
  const days = (fg, low) => dp.shown.map(() => [fg, fg, low, low]);
  assert.deepEqual(fills({ fg: '#FFFFFF', color: true, light: false, dayLine: '#555555' }), days('#FFFFFF', '#AAAAAA'),
    'dark: light grey');
  assert.deepEqual(fills({ fg: '#000000', color: true, light: true, dayLine: '#555555' }), days('#000000', '#000000'),
    'light: black, where it was dark grey');
  assert.deepEqual(fills({ fg: '#FFFFFF', color: false, light: false, dayLine: '#555555' }), days('#FFFFFF', '#FFFFFF'),
    'black and white: the ink');
  assert.deepEqual(fills({ fg: '#000000', color: false, light: true, dayLine: '#555555' }), days('#000000', '#000000'),
    'black and white, light: the ink');
  // The lines between the days keep theirs: the graph style's midnight line in colour, a grey on
  // black and white (DarkGray on its light theme).
  const lineFills = (cx) => (pw.dailyBand(dp, box, cx).match(/width="1" height="\d+" fill="(#[0-9A-F]{6})"/g) || [])
    .map((r) => r.slice(-8, -1));
  assert.deepEqual(lineFills({ fg: '#000000', color: true, light: true, dayLine: '#123456' }), ['#123456', '#123456', '#123456', '#123456']);
  assert.deepEqual(lineFills({ fg: '#000000', color: false, light: true, dayLine: '#123456' }), ['#555555', '#555555', '#555555', '#555555']);
  // On the page's picture of the screen, by the screen's theme, in the colours the watch's screen
  // shows (preview-svg.js displayColors: its light grey shows as #ABABAB, its black as black).
  const svgLib = require('../../../src/pkjs/page/settings/preview-svg.js');
  const bars = (over) => {
    const sc = dailyScreen('0', Object.assign({ statusBoldAll: false }, over));
    return (pw.screenSvg(sc.spec, 0, sc.S, sc.env, {}, 1, NOW, 't').svg.match(/fill="(#[0-9A-F]{6})"[^>]*>\|<\/text>/g) || [])
      .map((m) => m.slice(6, 13));
  };
  assert.deepEqual(bars({ theme: 'light' }), ['#000000', '#000000', '#000000', '#000000', '#000000']);
  const grey = svgLib.displayColors('#AAAAAA');
  assert.equal(grey, '#ABABAB');
  assert.deepEqual(bars({ theme: 'dark' }), [grey, grey, grey, grey, grey]);
});

test('Daily summary draws on the Pebble Time 2 alone', () => {
  const S = settings({ layoutPreset: 'custom', viewCount: '1', viewTop0: 'none', viewBody0: 'forecast', viewDaily0: '0' });
  const c = cycle(S, 'basalt');
  assert.ok(!c.views[0].daily, 'no place off emery');
  assert.doesNotMatch(pw.screenSvg(c.views[0], 0, S, c.env, {}, 0, NOW, 't').label, /Daily summary/);
});
