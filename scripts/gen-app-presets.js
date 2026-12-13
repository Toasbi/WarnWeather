// scripts/gen-app-presets.js — makes the app's presets for each watch (CONTEXT.md, App's presets):
// src/pkjs/settings/domain/app-presets.generated.js, which Discover presets shows after the owner's
// marked first and before the owner's others (settings/domain/app-presets.js forWatch). Run it by
// hand after a change to the cards, the owner's Keep it simple or a setting's default:
// test/settings/domain/app-presets-generated.test.js fails while the module is stale.
//
// Each preset is what the settings page itself saves (the owner, 13 Dec: "Most users are not heavy
// users and it's better if I cam give the a good preset"): the real page, built from source and
// booted in Node on a new install's settings for the watch (test/helpers/page-harness.js), with
// the owner's Keep it simple applied from Discover presets (its colors, status bars and graphs, as
// far as the watch has them: saved-presets-look.js applyPlan), the Default's Change layout picked
// to a card of Add a screen, each flick screen added from its card, and then New preset, whose
// preset the module holds as its Copy gives it (saved-presets.js toText).
//
// WHICH PRESETS. A watch with screens (screens-page.js hasScreens: every one but aplite, whose
// Watchface tab keeps a plain Layout choice and gets none) gets a Default of each forecast length
// its cards offer (DEFAULTS: 24 hours, 3 days, 5 days, each on the compact calendar), and where
// that is 24 hours alone, the Default without its calendar too, each with each set of flick
// screens its cards offer (FLICKS: none, Health, Rain radar, both), in that order. A card is
// offered as Add a screen offers it (screen-presets.js cards: its kind's needs, against the watch's
// env). A watch the page doesn't know ('', as the phone names one whose platform it can't tell)
// gets the presets made on such a page: the page reads it as capable, as everywhere. Then come the
// elegant ones (ELEGANT: the owner, 13 Dec: "Also add a few presets that are more elegant.. The
// other clock font, and no bold values"): a few of those above, each with the Clock font Bitham and
// Bold values off, set on the page after the look as a user sets them, where the watch has the
// preset each is made from.
//
// Usage: node scripts/gen-app-presets.js          writes the module
//        node scripts/gen-app-presets.js --list   prints each watch's presets and their screens
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const presets = require(path.join(ROOT, 'src/pkjs/settings/domain/saved-presets.js'));
const appPresets = require(path.join(ROOT, 'src/pkjs/settings/domain/app-presets.js'));
const migrations = require(path.join(ROOT, 'src/pkjs/settings/domain/migrations/saved-presets.js'));
const platformLib = require(path.join(ROOT, 'src/pkjs/config-ui/lib/platform.js'));
const { PRESETS_KEY } = require(path.join(ROOT, 'src/pkjs/settings/domain/private-settings.js'));
const { bootGeneratedPage } = require(path.join(ROOT, 'test/helpers/page-harness.js'));

const OUT = path.join(ROOT, 'src/pkjs/settings/domain/app-presets.generated.js');
const PACKAGE = require(path.join(ROOT, 'package.template.json'));
// The watches the app builds for, then '' for one the page doesn't know.
const WATCHES = PACKAGE.pebble.targetPlatforms.concat(['']);
// The look every preset takes: the owner's (app-presets.js ENTRIES).
const LOOK = 'keep-it-simple';
// What the phone adds to the watch's env (index.js offerEnv): a Pebble app that reads plugins, a
// phone that tells its charge, and a release build, which every preset names.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'release' };
// The release the app's presets are new in, the version a preset made now names at least: no
// preset migration runs over them (settings/domain/migrations/saved-presets.js), since the page
// that made them holds the look as the app does now. A newer entry there names its own release.
const FIRST_RELEASE = '3.7.0';
// The Defaults, in the order Discover presets shows them: each an Add a screen card (a kind of
// screen-presets.js KINDS on a calendar's rows), each forecast length's on the compact calendar,
// and 24 hours without the calendar, made (`alone`) only where the watch has no other length. A
// preset's id is its Default's, then its flick screens' (an id starts with a letter:
// saved-presets.js cleanPreset), its name theirs too.
const DEFAULTS = [
  { id: 'hours-24', name: '24 hours', kind: 'forecast', cal: '2' },
  { id: 'days-3', name: '3 days', kind: 'days3Cal', cal: '2' },
  { id: 'days-5', name: '5 days', kind: 'days5Cal', cal: '2' },
  { id: 'no-calendar', name: 'No calendar', kind: 'forecast', cal: '', alone: true }
];
// The flick screens after the Default: the Health and Rain radar groups' plainest cards, the graph
// and its bar under the clock, without the calendar the Default shows.
const FLICKS = [
  { id: 'health', name: 'Health', kind: 'health', cal: '' },
  { id: 'radar', name: 'Radar', kind: 'radar', cal: '' }
];
// Each Default's sets of flick screens, in order.
const FLICK_SETS = [[], [FLICKS[0]], [FLICKS[1]], [FLICKS[0], FLICKS[1]]];
// The elegant presets, in their order, after the others: each the preset of the id `of` above, with
// ELEGANT_LOOK set over it. An id starts with 'elegant-' and names the preset it is made from, but the
// one with both flicks, whose 'elegant-hours-24-health-radar' would pass saved-presets.js ID_MAX: its
// name leaves the 24 hours out too.
const ELEGANT = [
  { id: 'elegant-hours-24', name: 'Elegant 24 hours', of: 'hours-24' },
  { id: 'elegant-days-3', name: 'Elegant 3 days', of: 'days-3' },
  { id: 'elegant-days-5', name: 'Elegant 5 days', of: 'days-5' },
  { id: 'elegant-no-calendar', name: 'Elegant, no calendar', of: 'no-calendar' },
  { id: 'elegant-health-radar', name: 'Elegant + Health + Radar', of: 'hours-24-health-radar' }
];
// What an elegant preset sets over the look, as the Watchface tab sets it: the Clock font's Bitham
// (Montserrat Medium on the colour watches, Bitham 42 Medium on the black and white ones; Roboto Bold
// is the default) and Bold values off.
const ELEGANT_LOOK = { timeFont: 'bitham', statusBoldAll: false };

/**
 * The version the presets name (FIRST_RELEASE): the newest release a preset migration came with,
 * FIRST_RELEASE at least.
 * @returns {string}
 */
function presetVersion() {
  return migrations.ENTRIES.reduce((v, e) => (migrations.savedBefore(v, e.since) ? e.since : v), FIRST_RELEASE);
}

/**
 * The watch's env as the phone hands it to the page (index.js offerEnv): its platform's facts
 * (platform.js computeEnv) and the phone's (PHONE).
 * @param {string} watch The watch ('' for one the page doesn't know).
 * @returns {Object}
 */
function envOf(watch) {
  return Object.assign(platformLib.computeEnv({ platform: watch }), PHONE);
}

/**
 * A new install's settings page for a watch, Keep it simple its only app's preset (Discover
 * presets' first).
 * @param {string} watch The watch.
 * @returns {Object} The page (page-harness.js bootGeneratedPage).
 */
function bootFor(watch) {
  const look = appPresets.all().filter((p) => p.id === LOOK);
  if (look.length !== 1) { throw new Error('The app\'s presets hold no ' + LOOK); }
  // A watch the page doesn't know boots with its own env (the harness takes basalt's for none).
  return bootGeneratedPage({}, watch || 'basalt', { env: envOf(watch),
    userData: { appVersion: presetVersion(), presets: presets.listText([]), appPresets: presets.packList(look) } });
}

/**
 * The card a Default or a flick screen takes, as Add a screen names it: its kind's group, then its
 * name (screen-presets.js cardName).
 * @param {Object} P The page's screen-presets.js (window.ScreenPresets).
 * @param {{kind: string, cal: string}} card The card.
 * @returns {string}
 */
function cardLabel(P, card) {
  const kind = P.KINDS.filter((k) => k.id === card.kind)[0];
  const group = P.GROUPS.filter((g) => g.id === kind.group)[0];
  return (group && group.name ? group.name + ', ' : '') + P.cardName(kind, card.cal);
}

/**
 * The presets a watch gets (WHICH PRESETS), each as its parts: the Default's card and the flick
 * screens' cards, and their names in Add a screen.
 * @param {string} watch The watch.
 * @returns {Array<{id: string, name: string, def: Object, flicks: Array<Object>, cards: string[], elegant: ?boolean}>}
 *   The elegant ones (ELEGANT) last, each with its preset's parts.
 */
function planFor(watch) {
  const page = bootFor(watch);
  const env = page.ctx.ENV;
  if (!page.window.ScreensPage.hasScreens(env)) { return []; }
  const P = page.window.ScreenPresets;
  const cards = P.cards(env);
  const offered = (c) => cards.some((card) => card.kind.id === c.kind && card.cal === c.cal);
  const lengths = DEFAULTS.filter((d) => !d.alone && offered(d));
  const defs = DEFAULTS.filter((d) => offered(d) && (!d.alone || lengths.length === 1));
  const sets = FLICK_SETS.filter((set) => set.every(offered));
  const out = [];
  defs.forEach((def) => sets.forEach((flicks) => {
    out.push({ id: [def.id].concat(flicks.map((f) => f.id)).join('-'),
      name: [def.name].concat(flicks.map((f) => f.name)).join(' + '), def, flicks,
      cards: [def].concat(flicks).map((c) => cardLabel(P, c)) });
  }));
  // The elegant ones last, each where the watch has the preset it is made from.
  const elegant = ELEGANT.map((e) => {
    const of = out.filter((plan) => plan.id === e.of)[0];
    return of ? Object.assign({}, of, { id: e.id, name: e.name, elegant: true }) : null;
  }).filter(Boolean);
  return out.concat(elegant);
}

/**
 * A plan's preset, made on the page as a user makes it: Keep it simple applied from Discover
 * presets, the Default's Change layout, each flick screen's Add a screen, an elegant one's Clock font
 * and Bold values (ELEGANT_LOOK) on the Watchface tab, then New preset.
 * @param {string} watch The watch.
 * @param {{name: string, def: Object, flicks: Array<Object>, elegant: ?boolean}} plan The preset's parts
 *   (planFor).
 * @returns {{preset: Object, screens: Array<Array<Object>>}} The preset as New preset saved it
 *   (plain data), and its screens' rows (screens.js screensOf).
 */
function make(watch, plan) {
  const page = bootFor(watch);
  const pick = (card) => {
    page.tapEditor({ se: 'pick', id: card.kind, cal: card.cal });
    page.tapEditor({ se: 'addnow' });
    page.tapEditor({ se: 'close' });
  };
  page.tapAction('presetTry', 'app/0');
  if (page.scroll.innerHTML.indexOf('class="prs-name">Keep it simple<') === -1) {
    throw new Error('The switcher names no Keep it simple: it wasn\'t tried');
  }
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'relayout' });
  pick(plan.def);
  plan.flicks.forEach((card) => {
    page.tapAction('addScreen');
    pick(card);
  });
  if (plan.elegant) { elegantOn(page); }
  page.tapAction('presetSave', 'card');
  page.docDispatch('input', { target: { getAttribute: (n) => (n === 'data-preset-field' ? 'name' : null),
    value: plan.name } });
  page.tapAction('presetNameOk');
  const list = page.S[PRESETS_KEY];
  const preset = JSON.parse(JSON.stringify(list[list.length - 1]));
  if (list.length !== 1 || preset.name !== plan.name) { throw new Error('New preset made no ' + plan.name); }
  const env = page.ctx.ENV;
  const screens = page.window.Screens.screensOf(page.window.PConf.hooks.runNormalize(page.S, env), env);
  const want = 1 + plan.flicks.length;
  if (screens.length !== want) { throw new Error(plan.name + ' made ' + screens.length + ' screens, not ' + want); }
  return { preset, screens: JSON.parse(JSON.stringify(screens)) };
}

/**
 * An elegant preset's look over the page's (ELEGANT_LOOK), set as a user sets it on the Watchface
 * tab: Bitham picked as the Clock font, and Bold values switched off. A screen with Daily summary
 * would show its own Bold values, which none of them has (the generator stops at one).
 * @param {Object} page The page (bootFor), its screens made.
 * @returns {void}
 * @throws {Error} Where the page didn't take them, or a screen shows Daily summary.
 */
function elegantOn(page) {
  page.tapSegment('timeFont', ELEGANT_LOOK.timeFont);
  if (page.S.statusBoldAll !== ELEGANT_LOOK.statusBoldAll) { page.clickToggle('statusBoldAll'); }
  Object.keys(ELEGANT_LOOK).forEach((k) => {
    if (page.S[k] !== ELEGANT_LOOK[k]) { throw new Error('The page didn\'t take ' + k + ' ' + ELEGANT_LOOK[k]); }
  });
  const env = page.ctx.ENV;
  page.window.Screens.screensOf(page.window.PConf.hooks.runNormalize(page.S, env), env).forEach((rows, i) => {
    if (rows.some((r) => r.k === 'daily')) {
      throw new Error('Screen ' + i + ' shows Daily summary: switch its own Bold values off too');
    }
  });
}

/**
 * Every watch's presets (WHICH PRESETS), made (make).
 * @returns {Array<{watch: string, made: Array<{id: string, name: string, def: Object,
 *   flicks: Array<Object>, preset: Object, screens: Array<Array<Object>>}>}>}
 */
function makeAll() {
  return WATCHES.map((watch) => ({ watch, made: planFor(watch).map((plan) => Object.assign({}, plan,
    make(watch, plan))) }));
}

/**
 * A text as an ES5 string literal, broken into lines of the module (`indent` before each but the
 * first) every `width` characters.
 * @param {string} text The text (no quote, backslash or line break: a packed list's letters).
 * @param {string} indent What starts each line after the first.
 * @param {number} width The longest piece.
 * @returns {string}
 */
function literal(text, indent, width) {
  if (/['\\\n]/.test(text)) { throw new Error('Not a packed text'); }
  const pieces = [];
  for (let i = 0; i < text.length; i += width) { pieces.push(text.slice(i, i + width)); }
  return pieces.length ? pieces.map((p) => '\'' + p + '\'').join('\n' + indent + '+ ') : '\'\'';
}

/**
 * A watch's presets as the module holds them: as a list of presets, each with its id, as the phone
 * stores a list (saved-presets.js cleanPreset, packList); '' for none.
 * @param {Array<{id: string, preset: Object}>} made The watch's presets (makeAll).
 * @returns {string}
 */
function packedOf(made) {
  return made.length ? presets.packList(made.map((m) => presets.cleanPreset(Object.assign({}, m.preset, { id: m.id }))))
    : '';
}

/**
 * The module's text: every watch's presets packed as a list (packedOf), under a line for each that
 * names it and its screens' cards.
 * @param {Array<{watch: string, made: Array<Object>}>} all makeAll's.
 * @returns {string}
 */
function moduleText(all) {
  const lines = [
    '// src/pkjs/settings/domain/app-presets.generated.js — GENERATED by scripts/gen-app-presets.js; never edit',
    '// by hand (AGENTS.md, Generated files). The app\'s presets made for each watch (app-presets.js MADE): the',
    '// owner\'s Keep it simple look with screens from Add a screen\'s cards, as the settings page saves them,',
    '// each watch\'s packed as a list of presets with their ids (saved-presets.js packList). Keyed by the',
    '// watch; \'\' is one the page doesn\'t know.',
    '// Pure data. ES5 (PKJS).',
    'module.exports = {'
  ];
  all.forEach((w, i) => {
    const width = Math.max(0, ...w.made.map((m) => m.id.length));
    w.made.forEach((m) => {
      lines.push('    // ' + m.id + ' '.repeat(width - m.id.length) + '  ' + m.name + ': ' + m.cards.join(' | '));
    });
    lines.push('    ' + (w.watch ? w.watch : '\'\'') + ': ' + literal(packedOf(w.made), '        ', 100)
      + (i < all.length - 1 ? ',' : ''));
  });
  lines.push('};');
  return lines.join('\n') + '\n';
}

/**
 * The module as the script writes it now (moduleText of makeAll): what the staleness test compares.
 * @returns {string}
 */
function build() {
  return moduleText(makeAll());
}

if (require.main === module) {
  const all = makeAll();
  if (process.argv.indexOf('--list') !== -1) {
    all.forEach((w) => {
      console.log(w.watch || '(a watch the page doesn\'t know)');
      w.made.forEach((m) => console.log('  ' + m.name + ' [' + m.id + ']: '
        + m.screens.map((rows) => rows.map((r) => r.k + (r.rows ? ' ' + r.rows : '')).join(' ')).join(' | ')));
    });
  } else {
    fs.writeFileSync(OUT, moduleText(all));
    console.log('Wrote ' + path.relative(ROOT, OUT) + ': '
      + all.map((w) => (w.watch || '\'\'') + ' ' + w.made.length).join(', '));
  }
}

module.exports = { OUT, WATCHES, DEFAULTS, FLICKS, ELEGANT, ELEGANT_LOOK, presetVersion, envOf, planFor, make,
  makeAll, packedOf, moduleText, build };
