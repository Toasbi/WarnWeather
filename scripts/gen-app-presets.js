// scripts/gen-app-presets.js — makes the app's presets for each watch (CONTEXT.md, App's presets):
// src/pkjs/settings/domain/app-presets.generated.js, which Discover presets shows after the owner's
// marked first and before the owner's others (settings/domain/app-presets.js forWatch). Run it by
// hand after a change to the cards, the owner's Keep it simple or a setting's default:
// test/settings/domain/app-presets-generated.test.js fails while the module is stale.
//
// Each preset is what the settings page itself saves (the owner, 13 Dec: "Most users are not heavy
// users and it's better if I cam give the a good preset"): the real page, built from source and
// booted in Node on a new install's settings for the watch (test/helpers/page-harness.js), and
// worked by the functions its taps call: the owner's Keep it simple applied as Discover presets'
// Apply does (saved-presets-page.js applyToPage: its colors, status bars and graphs, as far as the
// watch has them), the Default's Change layout and each flick screen's Add a screen as their cards
// add them (screens-page.js pickOf, relayoutGraph, addChosen), an elegant one's look set as the
// Watchface tab's controls set it (the engine's setValue), and the preset taken as New preset makes
// it (saved-presets-look.js makePreset), which the module holds as its Copy gives it
// (saved-presets.js toText). One page makes a watch's presets: its settings go back to where a
// preset starts from as the engine's Revert puts them back (restoreState), a Default's after Keep
// it simple and its Change layout for each set of flick screens, and an elegant one is the preset
// it is made from with its look set over it.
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
// other clock font, and no bold values"): a few of those above, each with the clock's Font Bitham and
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
// Add a screen's cards, and which watches have screens, as the page reads them (both load in Node).
const cardsLib = require(path.join(ROOT, 'src/pkjs/page/layout/screen-presets.js'));
const screensPage = require(path.join(ROOT, 'src/pkjs/page/layout/screens-page.js'));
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
// What an elegant preset sets over the look, as the Watchface tab sets it: the clock's Font Bitham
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
 * Keep it simple, the only one of the app's presets a page is handed (bootFor), packed as the phone
 * hands them over (userData.appPresets).
 * @returns {string}
 */
function lookText() {
  const look = appPresets.all().filter((p) => p.id === LOOK);
  if (look.length !== 1) { throw new Error('The app\'s presets hold no ' + LOOK); }
  return presets.packList(look);
}

/**
 * A new install's settings page for a watch, Keep it simple its only app's preset (Discover
 * presets' first).
 * @param {string} watch The watch.
 * @returns {Object} The page (page-harness.js bootGeneratedPage).
 */
function bootFor(watch) {
  // A watch the page doesn't know boots with its own env (the harness takes basalt's for none).
  return bootGeneratedPage({}, watch || 'basalt', { env: envOf(watch),
    userData: { appVersion: presetVersion(), presets: presets.listText([]), appPresets: lookText() } });
}

/**
 * The card a Default or a flick screen takes, as Add a screen names it: its kind's group, then its
 * name (screen-presets.js cardName).
 * @param {{kind: string, cal: string}} card The card.
 * @returns {string}
 */
function cardLabel(card) {
  const kind = cardsLib.byId(card.kind);
  const group = cardsLib.GROUPS.filter((g) => g.id === kind.group)[0];
  return (group && group.name ? group.name + ', ' : '') + cardsLib.cardName(kind, card.cal);
}

/**
 * The presets a watch gets (WHICH PRESETS), each as its parts: the Default's card and the flick
 * screens' cards, and their names in Add a screen. Read off the cards as Add a screen offers them
 * on the watch (screen-presets.js cards, on the env the phone hands its page: envOf), with no page.
 * @param {string} watch The watch.
 * @returns {Array<{id: string, name: string, def: Object, flicks: Array<Object>, cards: string[], elegant: ?boolean,
 *   of: ?string}>} The elegant ones (ELEGANT) last, each with its preset's parts and that preset's id (`of`).
 */
function planFor(watch) {
  const env = envOf(watch);
  if (!screensPage.hasScreens(env)) { return []; }
  const cards = cardsLib.cards(env);
  const offered = (c) => cards.some((card) => card.kind.id === c.kind && card.cal === c.cal);
  const lengths = DEFAULTS.filter((d) => !d.alone && offered(d));
  const defs = DEFAULTS.filter((d) => offered(d) && (!d.alone || lengths.length === 1));
  const sets = FLICK_SETS.filter((set) => set.every(offered));
  const out = [];
  defs.forEach((def) => sets.forEach((flicks) => {
    out.push({ id: [def.id].concat(flicks.map((f) => f.id)).join('-'),
      name: [def.name].concat(flicks.map((f) => f.name)).join(' + '), def, flicks,
      cards: [def].concat(flicks).map(cardLabel) });
  }));
  // The elegant ones last, each where the watch has the preset it is made from.
  const elegant = ELEGANT.map((e) => {
    const of = out.filter((plan) => plan.id === e.of)[0];
    return of ? Object.assign({}, of, { id: e.id, name: e.name, elegant: true, of: e.of }) : null;
  }).filter(Boolean);
  return out.concat(elegant);
}

/**
 * The page's screens now, as Save would store them (screens.js screensOf, on the normalized
 * settings).
 * @param {Object} page The page (bootFor).
 * @returns {Array<Array<Object>>}
 */
function screensNow(page) {
  const w = page.window, env = page.ctx.ENV;
  return w.Screens.screensOf(w.PConf.hooks.runNormalize(page.S, env), env);
}

/**
 * The page's settings as they are now, to come back to (restore): a copy, as the engine keeps the
 * settings Revert goes back to.
 * @param {Object} page The page.
 * @returns {Object}
 */
function keep(page) {
  return Object.assign({}, page.S);
}

/**
 * The page's settings put back as kept (keep), as the engine's Revert puts them back: in place
 * (restoreState), then the onReplaced hooks.
 * @param {Object} page The page.
 * @param {Object} kept keep's.
 * @returns {void}
 */
function restore(page, kept) {
  const w = page.window;
  w.PConf.engine.restoreState(page.S, Object.assign({}, kept));
  w.PConf.hooks.runReplaced({ S: page.S, env: page.ctx.ENV });
}

/**
 * Keep it simple applied as Discover presets' Apply applies it (saved-presets-page.js applyToPage),
 * held as the page holds the presets it is handed (saved-presets-look.js holdList).
 * @param {Object} page The page (bootFor).
 * @returns {void}
 * @throws {Error} Where the watch had no room for one of its values.
 */
function applyLook(page) {
  const w = page.window, env = page.ctx.ENV, schema = page.ctx.schema;
  const look = w.SavedPresetsLook.holdList(schema, w.SavedPresets.unpackList(lookText()), env)[0];
  const done = w.SavedPresetsPage.applyToPage(page.S, look, env, schema);
  if (!done.set.length || done.skipped.length) {
    throw new Error(look.name + ' set ' + done.set.length + ' values, and skipped ' + done.skipped.join(', '));
  }
}

/**
 * A card's screen added as its card in Add a screen adds it (screens-page.js pickOf, addChosen):
 * after the others, or with `into` in that screen's place, as Change layout does, the roll starting
 * on the graph the screen draws (relayoutGraph).
 * @param {Object} page The page.
 * @param {{kind: string, cal: string}} card The card.
 * @param {number} into The screen it replaces, -1 for none.
 * @returns {void}
 * @throws {Error} Where the card adds no screen.
 */
function addCard(page, card, into) {
  const w = page.window, S = page.S, env = page.ctx.ENV, SP = w.ScreensPage;
  const graph = into >= 0 ? SP.relayoutGraph(S, env, w.Screens.screensOf(S, env)[into] || []) : null;
  const pick = SP.pickOf(w.ScreenPresets.byId(card.kind), card.cal, graph);
  if (SP.addChosen(S, env, pick.id, pick.cal, pick.v, pick.span, into) < 0) {
    throw new Error('Add a screen added no ' + cardLabel(card));
  }
}

/**
 * An elegant preset's look over the page's (ELEGANT_LOOK), set as the Watchface tab's controls set
 * it (the engine's setValue: the setting, then its onChange hooks): Bitham as the clock's Font, and Bold
 * values off. A screen with Daily summary would show its own Bold values, which none of them has (the
 * generator stops at one).
 * @param {Object} page The page, its screens made.
 * @returns {void}
 * @throws {Error} Where the page didn't take them, or a screen shows Daily summary.
 */
function elegantOn(page) {
  Object.keys(ELEGANT_LOOK).forEach((k) => {
    if (page.S[k] !== ELEGANT_LOOK[k]) { page.ctx.setValue(k, ELEGANT_LOOK[k]); }
  });
  Object.keys(ELEGANT_LOOK).forEach((k) => {
    if (page.S[k] !== ELEGANT_LOOK[k]) { throw new Error('The page didn\'t take ' + k + ' ' + ELEGANT_LOOK[k]); }
  });
  screensNow(page).forEach((rows, i) => {
    if (rows.some((r) => r.k === 'daily')) {
      throw new Error('Screen ' + i + ' shows Daily summary: switch its own Bold values off too');
    }
  });
}

/**
 * A plan's preset taken off the page as New preset makes it (saved-presets-look.js makePreset, on the
 * normalized settings, under the plan's name and the release the presets name), with the page's
 * screens.
 * @param {Object} page The page, the plan's look and screens on it.
 * @param {{name: string, flicks: Array<Object>}} plan The plan (planFor).
 * @returns {{preset: Object, screens: Array<Array<Object>>}} Plain data.
 * @throws {Error} Where the page shows another number of screens than the plan's.
 */
function take(page, plan) {
  const w = page.window, env = page.ctx.ENV;
  const preset = w.SavedPresetsLook.makePreset(page.ctx.schema, w.PConf.hooks.runNormalize(page.S, env), env,
    plan.name, presetVersion());
  const screens = screensNow(page);
  const want = 1 + plan.flicks.length;
  if (screens.length !== want) { throw new Error(plan.name + ' made ' + screens.length + ' screens, not ' + want); }
  return { preset: JSON.parse(JSON.stringify(preset)), screens: JSON.parse(JSON.stringify(screens)) };
}

/**
 * A watch's presets (planFor), made on one page for the watch (bootFor), each as a user makes it
 * there: from a new install's settings, Keep it simple applied, its Default's Change layout picked,
 * its flick screens added; an elegant one with its look set over the preset it is made from.
 * @param {string} watch The watch.
 * @returns {Array<{id: string, name: string, def: Object, flicks: Array<Object>, cards: string[],
 *   preset: Object, screens: Array<Array<Object>>}>} In the plan's order.
 */
function makeFor(watch) {
  const plans = planFor(watch);
  if (!plans.length) { return []; }
  const page = bootFor(watch);
  const fresh = keep(page);
  const made = {};
  plans.filter((plan) => !plan.elegant).forEach((plan) => {
    restore(page, fresh);
    applyLook(page);
    addCard(page, plan.def, 0);
    plan.flicks.forEach((card) => addCard(page, card, -1));
    made[plan.id] = take(page, plan);
    plans.filter((e) => e.of === plan.id).forEach((e) => {
      elegantOn(page);
      made[e.id] = take(page, e);
    });
  });
  return plans.map((plan) => Object.assign({}, plan, made[plan.id]));
}

/**
 * Every watch's presets (WHICH PRESETS), made (makeFor).
 * @returns {Array<{watch: string, made: Array<Object>}>}
 */
function makeAll() {
  return WATCHES.map((watch) => ({ watch, made: makeFor(watch) }));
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
  return made.length ? presets.packList(made.map((m) => appPresets.withId(m.preset, m.id))) : '';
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

module.exports = { OUT, WATCHES, ELEGANT, ELEGANT_LOOK, presetVersion, planFor, build };
