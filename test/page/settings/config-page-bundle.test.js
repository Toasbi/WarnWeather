// The settings page ships as ONE flat concatenated <script> with no require(), so a module
// that is missing from scripts/build-config-page.js's APP_FILES simply does not exist in the
// webview. Consumers written defensively (window.X || fallback) then degrade to doing nothing
// instead of throwing, which makes an omission invisible: every Node test still passes,
// because Node takes the require() branch. That is exactly how the wizard's defaults policy
// shipped as a production no-op once. These tests read the GENERATED page and assert the
// behaviour-carrying strings are actually in it. The build minifies the page's script
// (build-page.js minifyJs): it shortens every name declared inside a function and rewrites some
// literals (false is !1). So a needle holds only what minifying keeps, a property's or a global's
// name and a string, spelled as the page spells them: no spaces, strings in single quotes. PConf
// is a local in some files, so a needle starts at the property after it. An assignment is found
// by its left side (assignedAt): what it assigns is a local. A needle that must name a local
// takes its name in the page from the file's api (localName).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { placeOf } = require('../../helpers/schema-places.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const GENERATED = path.join(ROOT, 'src/pkjs/settings/page.generated.js');

/**
 * Where the page first assigns to a global or a property: its left side, then '=' (not '==').
 * @param {string} src The generated page.
 * @param {string} target The left side as the page spells it: 'window.OnDemand', or
 *   '.tomorrowioBudget' where the file holds PConf in a local.
 * @returns {number} Where that assignment starts, or -1.
 */
function assignedAt(src, target) {
  return src.search(new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=(?!=)'));
}

/**
 * The name a file's local goes by in the generated page, which the build shortens: read off the
 * api the file exports it in ('syncMirrors:ve').
 * @param {string} part The file's part of the page (partOf).
 * @param {string} key The api's key for it.
 * @returns {string} Its name in the page.
 */
function localName(part, key) {
  const m = new RegExp('[{,]' + key + ':([\\w$]+)[,}]').exec(part);
  assert.ok(m, 'the part\'s api names no ' + key);
  return m[1];
}

/**
 * One app file's part of the generated page, from its marker comment to the next file's.
 * @param {string} src The generated page.
 * @param {string} file The file's name, as its marker names it: 'night-hours.js'.
 * @returns {string} Its part.
 */
function partOf(src, file) {
  const from = src.indexOf('/* app: ' + file + ' */');
  assert.notEqual(from, -1, file + ' is not in the generated page');
  const to = src.indexOf('/* app: ', from + 1);
  return src.slice(from, to === -1 ? src.length : to);
}

/**
 * @returns {string} the generated flat settings page
 */
function page() {
  assert.ok(fs.existsSync(GENERATED),
    'page.generated.js is missing — run `node scripts/build-config-page.js` (mise test does this for you)');
  return fs.readFileSync(GENERATED, 'utf8');
}


// The registry (PConf) each name in the schema is looked up in, by the property that holds it:
// {resolver: name}, or the name itself.
const REGISTRIES = {
  resolver: { titleFrom: 'displayResolvers', displayFrom: 'displayResolvers', optionsFrom: 'optionsResolvers',
    defaultFrom: 'defaultsResolvers', hintFrom: 'hintResolvers', hintTailFrom: 'hintResolvers',
    navNoteFrom: 'hintResolvers', editSheetFrom: 'sheetResolvers', editBadgeFrom: 'badgeResolvers',
    pictureFrom: 'pictureResolvers', rangeFrom: 'rangeResolvers', attentionFrom: 'attentionResolvers' },
  name: { block: 'blocks', blockBefore: 'blocks', blockAfter: 'blocks', pinBlock: 'blocks', when: 'whenResolvers',
    onChange: 'onChange', writeWith: 'checkWriters', recommendFrom: 'recommendResolvers' }
};

/**
 * Every name the schema looks up in a registry.
 * @returns {Object<string, Set<string>>} The names, by registry.
 */
function namesInSchema() {
  const names = {};
  const add = (registry, name) => (names[registry] = names[registry] || new Set()).add(name);
  (function walk(node) {
    if (!node || typeof node !== 'object') { return; }
    Object.keys(node).forEach((key) => {
      const value = node[key];
      if (REGISTRIES.resolver[key] && value && value.resolver) { add(REGISTRIES.resolver[key], value.resolver); }
      if (REGISTRIES.name[key]) {
        [].concat(value).filter((name) => typeof name === 'string').forEach((name) => add(REGISTRIES.name[key], name));
      }
      walk(value);
    });
  })(require('../../../src/pkjs/page/settings/schema.js'));
  return names;
}

test('every name the schema looks up is registered in the generated page', () => {
  const { PConf } = bootGeneratedPage({}, 'emery').window;
  const names = namesInSchema();
  assert.ok(names.hintResolvers.has('calendarSummary') && names.blocks.has('watchPreview'), 'premise');
  const missing = Object.keys(names).flatMap((registry) => Array.from(names[registry])
    .filter((name) => typeof PConf[registry].get(name) !== 'function').map((name) => registry + ': ' + name));
  assert.deepEqual(missing, [], 'its file is missing from APP_FILES in scripts/build-config-page.js');
});

test('every defaults-policy rule id reaches the generated settings page', () => {
  const policy = require('../../../src/pkjs/page/settings/defaults-policy.js');
  const src = page();
  assert.ok(policy.RULES.length > 0, 'the rule table is empty — nothing to pin');
  policy.RULES.forEach((rule) => {
    assert.ok(src.indexOf(rule.id) !== -1,
      'rule "' + rule.id + '" is not in page.generated.js: defaults-policy.js is probably ' +
      'missing from APP_FILES in scripts/build-config-page.js, which makes the wizard\'s ' +
      'defaults a silent no-op on a real phone');
  });
});

test('the generated page installs the DefaultsPolicy global the wizard reads', () => {
  const src = page();
  assert.ok(src.indexOf('window.DefaultsPolicy') !== -1,
    'nothing assigns window.DefaultsPolicy — the wizard would resolve undefined and apply nothing');
});

// on-demand.js reads window.VIEW_CYCLE while its own body runs and status-thresholds.js
// binds window.OnDemand while ITS body runs: out of order, the first status-bar summary,
// checklist or bake that reads the contract throws on a real phone, while every Node test
// passes through require().
test('the On demand contract is bundled after view-cycle and before status-thresholds', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('layout/domain/view-cycle.js') < idx('status-bars/domain/on-demand.js'),
    'view-cycle.js must precede on-demand.js');
  assert.ok(idx('status-bars/domain/on-demand.js') < idx('alerts/domain/status-thresholds.js'),
    'on-demand.js must precede status-thresholds.js');
  assert.ok(assignedAt(page(), 'window.OnDemand') !== -1,
    'nothing assigns window.OnDemand in the generated page');
});

test('defaults-policy is bundled BEFORE the wizard part that binds it', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => appFiles.findIndex((f) => f.endsWith('/' + suffix));
  const policyAt = idx('page/settings/defaults-policy.js');
  const finishAt = idx('page/settings/wizard/wizard-finish.js');
  assert.notEqual(policyAt, -1, 'defaults-policy.js is not in APP_FILES at all');
  assert.notEqual(finishAt, -1, 'wizard-finish.js is not in APP_FILES at all');
  assert.ok(policyAt < finishAt,
    'defaults-policy.js must be concatenated before wizard-finish.js, which binds it while its body runs');
});

// The wizard's parts are the same silent shape: wizard.js binds each one's window global while its
// own body runs, and the forecast step binds the sample and the preview, so a part left out of
// APP_FILES, or out of order, breaks setup on a real phone while every Node test (require())
// passes. Pin each one's place and its global in the page.
test('the setup wizard\'s parts reach the page ahead of wizard.js, each after what it binds', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  const wizard = idx('page/settings/wizard/wizard.js');
  const parts = { 'page/settings/wizard/wizard-css.js': 'WizardCss', 'page/settings/wizard/wizard-screens.js': 'WizardScreens',
    'page/settings/wizard/wizard-forecast.js': 'WizardForecast', 'page/settings/wizard/wizard-finish.js': 'WizardFinish',
    'page/settings/wizard/wizard-upsell.js': 'WizardUpsell', 'page/layout/screens-page.js': 'ScreensPage' };
  Object.keys(parts).forEach((file) => {
    assert.ok(idx(file) < wizard, file + ' must precede wizard.js');
    assert.ok(assignedAt(page(), 'window.' + parts[file]) !== -1, 'nothing assigns window.' + parts[file]);
  });
  ['forecast-graphs/domain/line-style.js', 'forecast-graphs/domain/draw-from.js', 'forecast-graphs/domain/forecast-axis.js', 'theme/domain/resolve-ink.js', 'theme/domain/theme-flip.js',
    'forecast-graphs/domain/graph-styles.js', 'weather/domain/forecast-span-hours.js', 'page/forecast-graphs/forecast-sample.js',
    'page/forecast-graphs/preview-forecast.js'].forEach((file) => {
    assert.ok(idx(file) < idx('page/settings/wizard/wizard-forecast.js'), file + ' must precede wizard-forecast.js');
  });
  assert.ok(idx('layout/domain/screens.js') < idx('page/settings/wizard/wizard-screens.js'));
  assert.ok(idx('status-bars/domain/status-line-catalog.js') < idx('page/settings/wizard/wizard-finish.js'));
  assert.ok(idx('settings/domain/country-defaults.js') < idx('page/settings/wizard/wizard-upsell.js'));
  ['ForecastSample', 'PreviewForecast'].forEach((name) => {
    assert.ok(assignedAt(page(), 'window.' + name) !== -1,
      'nothing assigns window.' + name + ': the forecast step would draw an empty card');
  });
});

// preview-status-bars.js binds window.Condition while its body runs (its sample's names), and
// blocks.js' list of every condition reads it at render: out of order, or missing, the Status bars
// tab throws on a real phone while Node (require()) passes.
test('the weather condition vocabulary reaches the page ahead of the Status bars preview and blocks', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith(suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('weather/domain/condition.js') < idx('page/status-bars/preview-status-bars.js'),
    'condition.js must precede preview-status-bars.js');
  assert.ok(idx('weather/domain/condition.js') < idx('page/settings/blocks.js'), 'condition.js must precede blocks.js');
  assert.ok(assignedAt(page(), 'window.Condition') !== -1, 'nothing assigns window.Condition');
});

// plugin-value-page.js binds window.KnownValues while its body runs: out of order, or missing, the
// status bars throw on a real phone while Node (require()) passes.
test('the plugin values WarnWeather knows reach the page ahead of the Plugin value dialog', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith(suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('status-bars/domain/known-values.js') < idx('page/status-bars/plugin-value-page.js'),
    'known-values.js must precede plugin-value-page.js');
  assert.ok(assignedAt(page(), 'window.KnownValues') !== -1, 'nothing assigns window.KnownValues');
});

// The status slots' Icon picks (window.SlotIcons) bind StatusLineCatalog and PluginValues while their
// body runs, and the Plugin value's dialog (its None), preview-status-bars.js and the Icon rows' file
// (window.SlotIconPage, which binds PluginValuePage) bind them while theirs do: out of order, or
// missing, the status bars throw on a real phone, or the Icon rows list nothing, while Node
// (require()) passes.
test('the status slots\' Icon picks reach the page after the Plugin value\'s rules, the Icon rows after its dialog', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith(suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('status-bars/domain/status-line-catalog.js') < idx('status-bars/domain/slot-icons.js')
    && idx('status-bars/domain/plugin-values.js') < idx('status-bars/domain/slot-icons.js'),
  'slot-icons.js must follow the catalog and plugin-values.js');
  assert.ok(idx('status-bars/domain/slot-icons.js') < idx('page/status-bars/preview-status-bars.js'),
    'slot-icons.js must precede preview-status-bars.js');
  assert.ok(idx('status-bars/domain/slot-icons.js') < idx('page/status-bars/plugin-value-page.js'),
    'slot-icons.js must precede plugin-value-page.js, whose None is its NONE');
  assert.ok(idx('status-bars/domain/slot-icons.js') < idx('page/status-bars/slot-icon-page.js')
    && idx('page/status-bars/plugin-value-page.js') < idx('page/status-bars/slot-icon-page.js'),
  'slot-icon-page.js must follow slot-icons.js and plugin-value-page.js');
  const src = page();
  ['window.SlotIcons', 'window.SlotIconPage'].forEach((name) =>
    assert.ok(assignedAt(src, name) !== -1, 'nothing assigns ' + name));
  const part = partOf(src, 'slot-icon-page.js');
  assert.ok(part.indexOf(".optionsResolvers.register('slotIcons'") !== -1, 'the Icon rows\' list is registered');
  assert.ok(part.indexOf(".pictureResolvers.register('slotIconPicture'") !== -1, 'and their pictures');
});

// watch-layout.js binds VIEW_CYCLE while its body runs and preview-watch.js binds window.WatchLayout
// while its own does: out of order, or missing, every picture of the watch throws on a real phone
// while Node (require()) passes.
test('the watch\'s band placement reaches the page after view-cycle and ahead of the watch preview', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith(suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('layout/domain/view-cycle.js') < idx('page/layout/watch-layout.js'), 'view-cycle.js must precede watch-layout.js');
  assert.ok(idx('page/layout/watch-layout.js') < idx('page/layout/preview-watch.js'),
    'watch-layout.js must precede preview-watch.js');
  assert.ok(assignedAt(page(), 'window.WatchLayout') !== -1, 'nothing assigns window.WatchLayout');
});

// preview-watch.js and wizard.js bind window.ScreenFrame while their bodies run: out of order, or
// missing, every screen picture on the page throws on a real phone while Node (require()) passes.
test('the screen pictures\' frame reaches the page ahead of the watch preview and the wizard', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('page/layout/screen-frame.js') < idx('page/layout/preview-watch.js'),
    'screen-frame.js must precede preview-watch.js');
  assert.ok(idx('page/layout/screen-frame.js') < idx('page/settings/wizard/wizard.js'),
    'screen-frame.js must precede wizard.js');
  assert.ok(assignedAt(page(), 'window.ScreenFrame') !== -1, 'nothing assigns window.ScreenFrame');
});

// The metrics' names (forecast-metrics.js) are bound while graph-styles-page.js, forecast-hints.js,
// blocks.js and wizard-forecast.js run: out of order, the metric pickers, the line summaries and
// the graph rows lose their names on a real phone while Node (require()) passes.
test('the metrics\' names reach the page ahead of the modules that bind them', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  ['page/forecast-graphs/graph-styles-page.js', 'page/forecast-graphs/forecast-hints.js', 'page/settings/blocks.js', 'page/settings/wizard/wizard-forecast.js']
    .forEach((reader) =>
    assert.ok(idx('page/forecast-graphs/forecast-metrics.js') < idx(reader), 'forecast-metrics.js must precede ' + reader));
  assert.ok(assignedAt(page(), 'window.ForecastMetrics') !== -1, 'nothing assigns window.ForecastMetrics');
});

// The screens page is the same silent-no-op shape as the defaults policy: its consumers,
// the screen buttons' and the Screens card's [data-action] dispatch, guard its absence, so
// dropping screens-page.js from APP_FILES keeps every Node test green while the shipped
// page's screens do nothing on a tap. Pin the ASSIGNMENTS, and the order: it binds
// window.Screens and window.PreviewWatch while its IIFE runs.
test('the screens page reaches the generated page, after the screens model and the watch picture', () => {
  const src = page();
  assert.ok(assignedAt(src, 'PConf.actions.openScreen') !== -1,
    'nothing assigns PConf.actions.openScreen: a tap on a screen would do nothing');
  assert.ok(src.indexOf(".blocks.register('screensCard'") !== -1, 'the Screens card is missing from the page');
  assert.ok(assignedAt(src, 'window.Screens') !== -1, 'nothing assigns window.Screens');
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => appFiles.findIndex((f) => f.endsWith('/' + suffix));
  const at = idx('page/layout/screens-page.js');
  assert.notEqual(at, -1, 'screens-page.js is not in APP_FILES at all');
  ['layout/domain/view-cycle.js', 'status-bars/domain/status-line-catalog.js', 'status-bars/domain/on-demand.js'].forEach((dep) =>
    assert.ok(idx(dep) !== -1 && idx(dep) < idx('layout/domain/screens.js'), dep + ' must precede screens.js'));
  assert.ok(idx('layout/domain/screens.js') < at, 'screens.js must precede screens-page.js');
  assert.ok(idx('page/layout/preview-watch.js') < at, 'preview-watch.js must precede screens-page.js');
});

// screen-presets.js publishes window.ScreenPresets, which screens-page.js and wizard-screens.js
// bind while their bodies run: out of order (or dropped), Add screen's presets and setup's Health
// screen throw on a real phone while every Node test passes through require().
test('the screen presets are bundled ahead of the screens page and setup\'s screens', () => {
  assert.ok(assignedAt(page(), 'window.ScreenPresets') !== -1, 'nothing assigns window.ScreenPresets');
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => appFiles.findIndex((f) => f.endsWith('/' + suffix));
  const at = idx('page/layout/screen-presets.js');
  assert.notEqual(at, -1, 'screen-presets.js is not in APP_FILES');
  assert.ok(at < idx('page/layout/screens-page.js'), 'screen-presets.js must precede screens-page.js');
  assert.ok(at < idx('page/settings/wizard/wizard-screens.js'), 'screen-presets.js must precede wizard-screens.js');
  assert.ok(idx('layout/domain/screens.js') < idx('page/settings/wizard/wizard-screens.js'));
});

// screen-legend.js binds the graph previews' legends (window.PreviewForecast, PreviewHealth,
// PreviewRadar), window.PreviewWatch, GraphStylesPage, ForecastMetrics and PreviewSvg while its
// body runs, and screens-page.js binds window.ScreenLegend while its own does: out of order (or
// dropped), Add a screen throws on a real phone while every Node test passes through require().
test('Add a screen\'s legend is bundled after the pictures it reads and ahead of the screens page', () => {
  const src = page();
  ['ScreenLegend', 'PreviewHealth', 'PreviewRadar', 'PreviewForecast', 'PreviewWatch'].forEach((name) =>
    assert.ok(assignedAt(src, 'window.' + name) !== -1, 'nothing assigns window.' + name));
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  const at = idx('page/layout/screen-legend.js');
  ['page/forecast-graphs/preview-forecast.js', 'page/health/preview-health.js', 'page/weather/preview-radar.js', 'page/layout/preview-watch.js',
    'page/forecast-graphs/graph-styles-page.js', 'page/forecast-graphs/forecast-metrics.js', 'page/settings/preview-svg.js']
    .forEach((dep) => assert.ok(idx(dep) < at, dep + ' must precede screen-legend.js'));
  assert.ok(at < idx('page/layout/screens-page.js'), 'screen-legend.js must precede screens-page.js');
});

// line-alert.js binds window.StatusThresholds and window.LineStyle while its own body
// runs, and forecast-hints.js and preview-forecast.js bind window.LineAlert while theirs do: out
// of order, the Show row's hint and the preview of an Alert line throw on a real phone
// while every Node test passes through require().
test('the Show [All | Alert] module is bundled after its deps and before its readers', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('alerts/domain/status-thresholds.js') < idx('alerts/domain/line-alert.js'),
    'status-thresholds.js must precede line-alert.js');
  assert.ok(idx('forecast-graphs/domain/line-style.js') < idx('alerts/domain/line-alert.js'),
    'line-style.js must precede line-alert.js');
  assert.ok(idx('alerts/domain/line-alert.js') < idx('page/forecast-graphs/preview-forecast.js'),
    'line-alert.js must precede preview-forecast.js');
  assert.ok(idx('alerts/domain/line-alert.js') < idx('page/forecast-graphs/forecast-hints.js'),
    'line-alert.js must precede forecast-hints.js');
  const src = page();
  assert.ok(assignedAt(src, 'window.LineAlert') !== -1,
    'nothing assigns window.LineAlert in the generated page');
  assert.ok(src.indexOf(".hintResolvers.register('lineShowHint'") !== -1,
    'nothing registers the Show row\'s hint in the generated page');
});

// draw-from.js (window.DrawFrom) binds window.LineStyle while its own body runs, and
// preview-forecast.js, preview-radar.js and forecast-hints.js bind window.DrawFrom while theirs
// do: out of order, the Draw from row's hint, the previews and the page's boot throw on
// a real phone while every Node test passes through require().
test('the Draw from module is bundled after line-style.js and before its readers', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('forecast-graphs/domain/line-style.js') < idx('forecast-graphs/domain/draw-from.js'), 'line-style.js must precede draw-from.js');
  ['page/forecast-graphs/preview-forecast.js', 'page/weather/preview-radar.js', 'page/forecast-graphs/forecast-hints.js']
    .forEach((reader) => {
      assert.ok(idx('forecast-graphs/domain/draw-from.js') < idx(reader), 'draw-from.js must precede ' + reader);
    });
  const src = page();
  assert.ok(assignedAt(src, 'window.DrawFrom') !== -1, 'nothing assigns window.DrawFrom in the generated page');
  assert.ok(src.indexOf(".hintResolvers.register('lineFromHint'") !== -1,
    'nothing registers the Draw from row\'s hint in the generated page');
});

// forecast-axis.js (window.ForecastAxis, the forecast's left axis options) binds
// window.LineStyle while its own body runs, and preview-forecast.js and when-resolvers.js bind
// window.ForecastAxis while theirs do: out of order, the forecast preview and the Left axis
// card's gate throw on a real phone while every Node test passes through require().
test('the left axis module is bundled after line-style.js and before its readers', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('forecast-graphs/domain/line-style.js') < idx('forecast-graphs/domain/forecast-axis.js'),
    'line-style.js must precede forecast-axis.js');
  ['page/forecast-graphs/preview-forecast.js', 'page/settings/when-resolvers.js'].forEach((reader) => {
    assert.ok(idx('forecast-graphs/domain/forecast-axis.js') < idx(reader), 'forecast-axis.js must precede ' + reader);
  });
  const src = page();
  assert.ok(assignedAt(src, 'window.ForecastAxis') !== -1,
    'nothing assigns window.ForecastAxis in the generated page');
});

// graph-display.js (window.GraphDisplay, a screen's graph display: docs/adr/0017) binds
// window.VIEW_CYCLE, window.ForecastAxis and window.ForecastSpanHours (a days graph's On axis:
// axisPicked) while its own body runs, and graph-styles.js binds window.GraphDisplay while its own
// does: out of order, the page throws at boot on a real phone while every Node test passes through
// require().
test('the graph display module is bundled after view-cycle.js, forecast-axis.js and forecast-span-hours.js, '
  + 'before graph-styles.js', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  ['layout/domain/view-cycle.js', 'forecast-graphs/domain/forecast-axis.js',
    'weather/domain/forecast-span-hours.js'].forEach((dep) => {
    assert.ok(idx(dep) < idx('forecast-graphs/domain/graph-display.js'), dep + ' must precede graph-display.js');
  });
  assert.ok(idx('forecast-graphs/domain/graph-display.js') < idx('forecast-graphs/domain/graph-styles.js'),
    'graph-display.js must precede graph-styles.js');
  assert.ok(assignedAt(page(), 'window.GraphDisplay') !== -1, 'nothing assigns window.GraphDisplay in the generated page');
});

// forecast-span-hours.js (window.ForecastSpanHours, the long time span's whole hours) binds
// window.ForecastAxis while its own body runs, and forecast-hints.js binds
// window.ForecastSpanHours while its own does: out of order, the page throws at boot on a real
// phone while every Node test passes through require(). The Forecast length row and its
// resolver, forecastSpanOptions, are gone: the length is each screen's (docs/adr/0016).
test('the span hours module is bundled after forecast-axis.js, before forecast-hints.js', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('forecast-graphs/domain/forecast-axis.js') < idx('weather/domain/forecast-span-hours.js'),
    'forecast-axis.js must precede forecast-span-hours.js');
  assert.ok(idx('weather/domain/forecast-span-hours.js') < idx('page/forecast-graphs/forecast-hints.js'),
    'forecast-span-hours.js must precede forecast-hints.js');
  const src = page();
  assert.ok(assignedAt(src, 'window.ForecastSpanHours') !== -1,
    'nothing assigns window.ForecastSpanHours in the generated page');
  const from = src.indexOf('/* app: forecast-hints.js */');
  const part = src.slice(from, src.indexOf('/* app: ', from + 1));
  assert.ok(part.indexOf('window.ForecastSpanHours') !== -1, 'forecast-hints.js binds window.ForecastSpanHours');
  assert.equal(src.indexOf("register('forecastSpanOptions'"), -1, 'no Forecast length row, so no resolver of it');
});

// The forecast preview and its axis mirrors (preview-axis.js, window.PreviewAxis), each with the
// window globals it binds while its own body runs. Each must be assigned earlier in the page:
// out of order, the forecast preview throws on a real phone while every Node test passes
// through require().
const BINDS_AT_LOAD = {
  'preview-axis.js': ['window.ForecastSpanHours'],
  'preview-forecast.js': ['window.PreviewSvg', 'window.PreviewRain', 'window.LineStyle', 'window.LineAlert',
    'window.StripeLevels', 'window.DrawFrom', 'window.ForecastAxis', 'window.PreviewAxis', 'window.ResolveInk',
    'window.PreviewStripe'],
  // The Watchface tab's watch draws its bars and graphs through these (the radar and health
  // previews it reads off the block registry when it draws, so they need no place here).
  'preview-watch.js': ['window.PreviewSvg', 'window.ResolveInk', 'window.PreviewStatusBars', 'window.PreviewForecast',
    'window.ForecastSample', 'window.ForecastSpanHours']
};

test('the forecast preview and its axis mirrors are bundled after every global they bind at load', () => {
  const src = page();
  Object.keys(BINDS_AT_LOAD).forEach((file) => {
    const at = src.indexOf('/* app: ' + file + ' */');
    assert.notEqual(at, -1, file + ' is not in the generated page');
    BINDS_AT_LOAD[file].forEach((global) => {
      const set = assignedAt(src, global);
      assert.notEqual(set, -1, 'nothing assigns ' + global + ' in the generated page');
      assert.ok(set < at, global + ' must be assigned before ' + file + ' runs');
    });
  });
});

// when-resolvers.js answers the schema's { when } leaves. It binds window.LineStyle,
// window.DrawFrom, window.OnDemand, window.ForecastAxis, window.PollenDays and VIEW_CYCLE
// while its own body runs, so it follows all six. Out of the page, nothing throws: an unregistered leaf reads false, so the
// rows that ask it would silently never show (or always, under a `not`) on a real phone
// while every Node test passes through blocks.js' require().
test('the when resolvers are bundled after the modules they ask', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  ['forecast-graphs/domain/line-style.js', 'forecast-graphs/domain/draw-from.js', 'status-bars/domain/on-demand.js',
    'layout/domain/view-cycle.js', 'weather/domain/pollen-days.js'].forEach((dep) =>
    assert.ok(idx(dep) < idx('page/settings/when-resolvers.js'), dep + ' must precede when-resolvers.js'));
  const src = page();
  ['lineRow', 'onDemandPlaced', 'defaultViewLacksOnDemand', 'pollenSource'].forEach((id) =>
    assert.ok(src.indexOf(".whenResolvers.register('" + id + "'") !== -1,
      'nothing registers the ' + id + ' when resolver in the generated page'));
});

// forecast-hints.js holds the Forecast tab's line resolvers: the metric and style pickers'
// options and the hints of the rows under them. It binds window.LineStyle, window.LineAlert,
// window.DrawFrom and window.StripeLevels while its own body runs (the stripe hints are
// written at load), so it follows all four. Out of the page, nothing throws: the pickers
// offer no options and those rows lose their hints on a real phone, while every Node test
// passes through blocks.js' require(). The ids come from the schema: every resolver the
// forecast lines' rows name (each line's dialog, its colours row aside —
// that one is blocks.js's), each registered by forecast-hints.js's own part of the page.
test('the forecast line resolvers are bundled after the line modules they read', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  ['forecast-graphs/domain/line-style.js', 'alerts/domain/line-alert.js', 'forecast-graphs/domain/draw-from.js', 'forecast-graphs/domain/stripe-levels.js'].forEach((dep) =>
    assert.ok(idx(dep) < idx('page/forecast-graphs/forecast-hints.js'), dep + ' must precede forecast-hints.js'));
  const lines = placeOf(require('../../../src/pkjs/page/settings/schema.js'), 'watchface:graphs').sections
    .filter((sec) => /^line(Main|Second|Third|Fourth)$/.test(sec.sheetId))
    .map((sec) => sec.items.filter((item) => item.label !== 'Colors'));
  assert.equal(lines.length, 4, 'one dialog per forecast line');
  const ids = new Set();
  (function collect(node) {
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (!node || typeof node !== 'object') { return; }
    if (typeof node.resolver === 'string') { ids.add(node.resolver); }
    Object.keys(node).forEach((k) => collect(node[k]));
  })(lines);
  // The tail on the rows every graph style shares is graph-styles-page.js's, which the pickers'
  // limit binds as forecast-hints.js loads: it precedes forecast-hints.js and registers it.
  assert.ok(ids.delete('graphStyleShared'), 'the shared rows carry the graph styles\' tail');
  assert.ok(idx('page/forecast-graphs/graph-styles-page.js') < idx('page/forecast-graphs/forecast-hints.js'),
    'graph-styles-page.js must precede forecast-hints.js');
  assert.deepEqual([...ids].sort(), ['forecastMetric', 'forecastMetricHint', 'lineFromHint', 'lineShowHint',
    'lineStyleHint', 'lineStyleOptions', 'windScaleHint'], 'the resolvers the forecast lines\' rows name');
  const src = page();
  const gsFrom = src.indexOf('/* app: graph-styles-page.js */');
  assert.notEqual(gsFrom, -1, 'graph-styles-page.js is not in the generated page');
  assert.ok(src.slice(gsFrom, src.indexOf('/* app: ', gsFrom + 1)).indexOf("register('graphStyleShared'") !== -1);
  const from = src.indexOf('/* app: forecast-hints.js */');
  assert.notEqual(from, -1, 'forecast-hints.js is not in the generated page');
  const part = src.slice(from, src.indexOf('/* app: ', from + 1));
  ids.forEach((id) => assert.ok(part.indexOf("Resolvers.register('" + id + "'") !== -1,
    'forecast-hints.js does not register the ' + id + ' resolver in the generated page'));
});

// alerts-page.js holds the Alerts tab's resolvers. It binds PConf.thresholdLevels, which
// blocks.js publishes while its own body runs, so it follows blocks.js; before it, the page
// throws at boot. Out of the page, nothing throws: the Alert settings card's rows, the Shows
// on grids and the bars' Alerts rows silently lose what those resolvers answer on a real
// phone, while every Node test passes through blocks.js' require(). The ids come from the
// schema: every resolver the Alerts tab's sections and a bar's Alerts row name.
test('the Alerts tab\'s resolvers are bundled after blocks.js, which they read', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('page/settings/blocks.js') < idx('page/alerts/alerts-page.js'),
    'blocks.js must precede alerts-page.js, which reads PConf.thresholdLevels at load');
  const alerts = require('../../../src/pkjs/page/alerts/alerts-schema.js');
  const ids = new Set();
  (function collect(node) {
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (!node || typeof node !== 'object') { return; }
    if (typeof node.resolver === 'string') { ids.add(node.resolver); }
    Object.keys(node).forEach((k) => collect(node[k]));
  })([alerts.cardSections(), alerts.sheetSections(), alerts.onDemandRow('statusTop', null)]);
  ['alertLevelBadge', 'alertLevelsHint', 'rainAlertHint', 'onDemandBars', 'onDemandBarIcons',
    'onDemandSleepText'].forEach((id) => assert.ok(ids.has(id), 'the Alerts schema names ' + id));
  const src = page();
  const published = assignedAt(src, 'PConf.thresholdLevels');
  assert.notEqual(published, -1, 'nothing publishes PConf.thresholdLevels in the generated page');
  ids.forEach((id) => {
    const at = src.indexOf(".register('" + id + "'");
    assert.notEqual(at, -1, 'nothing registers the ' + id + ' resolver in the generated page');
  });
  ['alertLevelBadge', 'onDemandBars', 'onDemandSleepText'].forEach((id) =>
    assert.ok(src.indexOf(".register('" + id + "'") > published,
      id + ' must register after blocks.js publishes PConf.thresholdLevels'));
});

// stripe-levels.js (window.StripeLevels) is the table the bake shades every stripe by;
// preview-forecast.js, preview-radar.js and forecast-hints.js bind it while their own bodies
// run (forecast-hints.js writes its stripe hints from it at load). Out of the page, or after
// them, the forecast and radar previews and the page's boot throw on a real phone while
// every Node test passes through require().
test('the stripe scales are bundled before the previews and the forecast hints that read them', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  ['page/forecast-graphs/preview-forecast.js', 'page/weather/preview-radar.js', 'page/forecast-graphs/forecast-hints.js'].forEach((reader) => {
    assert.ok(idx('forecast-graphs/domain/stripe-levels.js') < idx(reader), 'stripe-levels.js must precede ' + reader);
  });
  assert.ok(assignedAt(page(), 'window.StripeLevels') !== -1,
    'nothing assigns window.StripeLevels in the generated page');
});

// The key status under a keyed weather provider: key-status.js reads window.KeySources (each
// picker's keyed sources; the rows carry no table in their args), window.KeyFingerprint and
// window.KeyResult (the phone's answers to each key) while its own body runs, and blocks.js
// registers tomorrow.io's usage line into PConf.keyStatus while ITS body runs. Out of the
// page, the Edit button, its summary line, the missing-key note, the tab's dot and the Save
// dialog all quietly vanish (or throw) on a real phone while every Node test passes through
// require().
test('the key status, its tables, its fingerprint and the key results are bundled before blocks.js and the key tests', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('page/weather/keys/key-sources.js') < idx('page/weather/keys/key-status.js'),
    'key-sources.js must precede key-status.js');
  assert.ok(idx('weather/domain/keys/key-fingerprint.js') < idx('page/weather/keys/key-status.js'),
    'key-fingerprint.js must precede key-status.js');
  assert.ok(idx('weather/domain/keys/key-result.js') < idx('page/weather/keys/key-status.js'),
    'key-result.js must precede key-status.js');
  assert.ok(idx('page/weather/keys/key-status.js') < idx('page/settings/blocks.js'),
    'key-status.js must precede blocks.js');
  assert.ok(idx('page/weather/keys/key-status.js') < idx('page/weather/keys/key-test.js'),
    'key-status.js must precede key-test.js');
  const src = page();
  ['window.KeySources', 'window.KeyFingerprint', 'window.KeyResult'].forEach((g) =>
    assert.ok(assignedAt(src, g) !== -1, 'nothing assigns ' + g));
  [".attentionResolvers.register('keyAttention'", ".hintResolvers.register('keyRowSummary'",
    ".hintResolvers.register('keyMissingNote'",
    ".registerUsage('tomorrowio'"].forEach((s) =>
    assert.ok(src.indexOf(s) !== -1, 'the generated page lacks ' + s));
});

// The forecast preview resolves every graph colour through line-style.js (and its two
// deps) instead of re-implementing the colour model. Same silent-no-op hazard as the
// defaults policy above, one step worse: these three must also be in the RIGHT ORDER,
// because each reads the previous one's window global while its own top-level body runs.
test('the graph-colour resolver and its deps reach the generated settings page', () => {
  const src = page();
  ['window.PebbleColors', 'window.ResolveInk', 'window.LineStyle',
    'window.PreviewSvg', 'window.PreviewRain'].forEach((global) => {
    assert.ok(src.indexOf(global) !== -1,
      'nothing assigns ' + global + ' — it is probably missing from APP_FILES in ' +
      'scripts/build-config-page.js, which leaves the forecast preview unable to resolve ' +
      'its colours on a real phone while every Node test passes');
  });
});

// Every preview block is its own file, and each of them reads a window global that a
// file earlier in APP_FILES publishes. Dropping one does not throw: an unregistered
// block id renders nothing and only warns, so the block would silently vanish from a
// real phone's settings page while every Node test still passed through require().
const PREVIEW_BLOCK_FILES = ['page/forecast-graphs/preview-forecast.js', 'page/weather/preview-radar.js',
  'page/telemetry/preview-diagnostics.js', 'page/layout/preview-watch.js', 'page/health/preview-health.js'];

test('the graph-colour modules and the preview kit are bundled in dependency order', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  // resolve-ink reads window.PebbleColors and line-style reads both, each at load time,
  // so a wrong order throws at page boot rather than degrading quietly.
  assert.ok(idx('theme/domain/pebble-colors.js') < idx('theme/domain/resolve-ink.js'),
    'pebble-colors.js must precede resolve-ink.js');
  assert.ok(idx('theme/domain/resolve-ink.js') < idx('forecast-graphs/domain/line-style.js'),
    'resolve-ink.js must precede line-style.js');
  assert.ok(idx('theme/domain/resolve-ink.js') < idx('page/settings/preview-svg.js'),
    'resolve-ink.js must precede preview-svg.js, which reads window.ResolveInk at IIFE time');
  // theme-flip.js reads window.ResolveInk at IIFE time (barColorDefault /
  // BAR_COLOR_KEYS), and theme-convert.js reads window.ThemeFlip at IIFE time to
  // register the onChange hooks. These orderings fail WORSE than the others: the
  // page still boots (the read just binds undefined) and only dies when someone
  // flips the Theme control, which no Node test exercises because those take the
  // require() branch.
  assert.ok(idx('theme/domain/resolve-ink.js') < idx('theme/domain/theme-flip.js'),
    'resolve-ink.js must precede theme-flip.js, which reads window.ResolveInk at IIFE time');
  assert.ok(idx('theme/domain/theme-flip.js') < idx('page/theme/theme-convert.js'),
    'theme-flip.js must precede theme-convert.js, which reads window.ThemeFlip at IIFE time');
  assert.ok(idx('page/settings/preview-svg.js') < idx('page/forecast-graphs/preview-rain.js'),
    'preview-svg.js must precede preview-rain.js, which reads window.PreviewSvg at IIFE time');
  // The lines' rounded corners: the forecast's and the Health graph's pictures read
  // window.ChartCurve at IIFE time, and only draw with it, so out of order a picture throws only
  // once a line is drawn.
  ['page/forecast-graphs/preview-forecast.js', 'page/health/preview-health.js'].forEach((file) =>
    assert.ok(idx('forecast-graphs/domain/chart-curve.js') < idx(file),
      'chart-curve.js must precede ' + file + ', which reads window.ChartCurve at IIFE time'));
  PREVIEW_BLOCK_FILES.forEach((file) => {
    assert.ok(idx('forecast-graphs/domain/line-style.js') < idx(file) &&
      idx('page/settings/preview-svg.js') < idx(file) &&
      idx('page/forecast-graphs/preview-rain.js') < idx(file),
      file + ' must follow line-style.js, preview-svg.js and preview-rain.js — it reads ' +
      'their window globals while its own IIFE body runs');
  });
});

// blocks.js reads window.LineStyle while its own IIFE body runs, so a wrong order leaves
// it undefined and every resolver built on it throws on a real phone with every Node test
// still green. The night tint is the one that would fail silently in the other direction:
// its badge dot and its picker swatch both paint the CASCADED colour through
// line-style's graphNightTint, so a rename that only Node sees would show a stale swatch.
test('the night-tint display rule reaches the generated page, after line-style', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('forecast-graphs/domain/line-style.js') < idx('page/settings/blocks.js'),
    'line-style.js must precede blocks.js, which reads window.LineStyle at IIFE time');
  const src = page();
  assert.ok(src.indexOf(".displayResolvers.register('graphNightTint'") !== -1,
    'nothing registers the night-tint display resolver — the tint picker would show the ' +
    'untouched key while the graph paints the fill colour');
  assert.ok(src.indexOf('graphNightTint:') !== -1,
    'line-style.js reaches the page without the cascade both surfaces call');
});

test('every preview block reaches the generated settings page', () => {
  const src = page();
  ['forecastPreview', 'radarPreview', 'devStats', 'lastFetch', 'watchPreview', 'statusBarsPreview',
    'healthPreview']
    .forEach((id) => {
      assert.ok(src.indexOf(".blocks.register('" + id + "'") !== -1,
        'nothing registers the ' + id + ' block — its file is probably missing from ' +
        'APP_FILES in scripts/build-config-page.js, which drops the block from the page ' +
        'on a real phone while every Node test passes');
    });
});

// The two page files the six-tab layout added. Neither throws when dropped: the Status
// bars tab would lose its pinned preview (an unregistered block renders nothing), and the
// Watchface tab's Night hours would open on undefined and write nothing, while every Node
// test still passes through require(). preview-status-bars.js reads window.StatusLineCatalog,
// window.OnDemand, window.PreviewSvg, VIEW_CYCLE and the slot-text chain (window.Utf8,
// window.StatusPair, window.SlotText — each reading the ones before it — and
// window.DateFormat) at IIFE time, so it must follow all of them.
test('the Status bars preview and the Night hours reach the page, in dependency order', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('status-bars/domain/status-line-catalog.js') < idx('page/status-bars/preview-status-bars.js'));
  assert.ok(idx('status-bars/domain/on-demand.js') < idx('page/status-bars/preview-status-bars.js'));
  assert.ok(idx('page/settings/preview-svg.js') < idx('page/status-bars/preview-status-bars.js'),
    'preview-status-bars.js reads window.PreviewSvg (the theme ink) at IIFE time');
  assert.ok(idx('layout/domain/view-cycle.js') < idx('page/status-bars/preview-status-bars.js'));
  assert.ok(idx('status-bars/domain/status-line-catalog.js') < idx('status-bars/domain/status-pair.js'));
  assert.ok(idx('lib/utf8.js') < idx('status-bars/domain/status-pair.js'), 'status-pair.js reads window.Utf8');
  assert.ok(idx('status-bars/domain/status-pair.js') < idx('status-bars/domain/slot-text.js'), 'slot-text.js reads window.StatusPair');
  assert.ok(idx('status-bars/domain/slot-text.js') < idx('page/status-bars/preview-status-bars.js'));
  // The watch battery's text: battery-days.js binds window.StatusPair while its body runs,
  // the preview binds window.BatteryDays while its own does, and blocks.js window.SlotText
  // (the battery's Look, for its Edit badge). Out of order the page throws at boot on a
  // real phone.
  assert.ok(idx('status-bars/domain/status-pair.js') < idx('status-bars/domain/battery-days.js'),
    'battery-days.js reads window.StatusPair');
  assert.ok(idx('status-bars/domain/battery-days.js') < idx('page/status-bars/preview-status-bars.js'),
    'preview-status-bars.js reads window.BatteryDays');
  assert.ok(idx('status-bars/domain/slot-text.js') < idx('page/settings/blocks.js'), 'blocks.js reads window.SlotText');
  assert.ok(assignedAt(page(), 'window.BatteryDays') !== -1, 'nothing assigns window.BatteryDays');
  assert.ok(assignedAt(page(), 'window.SlotText') !== -1, 'nothing assigns window.SlotText');
  assert.ok(idx('calendar/domain/date-format.js') < idx('page/status-bars/preview-status-bars.js'));
  idx('page/theme/night-hours.js');
  const part = partOf(page(), 'night-hours.js');
  [".displayResolvers.register('nightHoursValue'", ".displayResolvers.register('nightHoursSeparate'",
    ".onChange.register('nightHoursSync'", ".onChange.register('nightHoursMode'",
    ".hintResolvers.register('nightHoursHint'", ".hintResolvers.register('nightFeatureHint'",
    '.hooks.onSubmit(' + localName(part, 'onSubmit') + ')'].forEach((needle) =>
    assert.ok(part.indexOf(needle) !== -1, 'night-hours.js\'s part of the generated page lacks ' + needle));
});

// support.js is the quietest omission of the lot: nothing else in the page references it,
// so leaving it out of APP_FILES just means the coffee mug never appears — no throw, no
// warning, and every Node test still green through the require() branch.
test('the support mug reaches the generated page, after news.js', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('page/notices/news.js') < idx('page/settings/support.js'),
    'news.js must precede support.js, which appends its button into the .news-hdr-left ' +
    'header group news.js builds');
  const src = page();
  assert.ok(src.indexOf('buymeacoffee.com/toaster2') !== -1,
    'the support popup\'s Buy Me a Coffee link is not in page.generated.js — support.js is ' +
    'probably missing from APP_FILES in scripts/build-config-page.js');
  assert.ok(src.indexOf('bmc-steam-rise') !== -1,
    'the steam keyframes are not in page.generated.js — the mug would render without its ' +
    'animation');
});

// APP_FILES is SHARED — build-config-page.js ships the page and
// preview-config-page.js requires that same array to render `mise
// preview-config`, so the two can no longer drift. test/scripts/preview-config-page.test.js's
// last test pins that it stays one array rather than becoming a copy again.

// The Weather tab is nine files, each reading a window global a file earlier
// in APP_FILES publishes (SunCalc / WeatherTabModel / WeatherTabData /
// WeatherTabIcons / WeatherTabReadouts / WeatherTabCharts / WeatherTabCss /
// WeatherTabInteract) while its own IIFE body runs. Same silent-no-op hazard
// as the preview kit: an unregistered block renders nothing and only warns.
// Pin the ASSIGNMENT, not the bare name — every consumer's `: window.X;`
// fallback read keeps the bare string in the page even with the publisher
// dropped from APP_FILES.
test('the Weather tab kit reaches the generated page in dependency order', () => {
  const src = page();
  ['window.SunCalc', 'window.WeatherTabModel', 'window.WeatherTabData', 'window.WeatherTabIcons',
    'window.WeatherTabReadouts', 'window.WeatherTabCharts', 'window.WeatherTabCss',
    'window.WeatherTabInteract'].forEach((g) => {
    assert.ok(assignedAt(src, g) !== -1,
      'nothing assigns ' + g + ' — probably missing from APP_FILES in scripts/build-config-page.js');
  });
  assert.ok(src.indexOf("register('weatherGraphs'") !== -1,
    'weather-tab.js does not register the weatherGraphs block in the page');
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('weather/domain/weather-tab-model.js') < idx('weather/adapter/weather-tab-data.js'),
    'weather-tab-model.js must precede weather-tab-data.js (reads window.WeatherTabModel at IIFE time)');
  assert.ok(idx('weather/domain/weather-tab-model.js') < idx('page/weather/weather-tab/weather-tab-charts.js'),
    'weather-tab-model.js must precede weather-tab-charts.js');
  assert.ok(idx('page/weather/weather-tab/weather-tab-icons.js') < idx('page/weather/weather-tab/weather-tab-charts.js'),
    'weather-tab-icons.js must precede weather-tab-charts.js (reads window.WeatherTabIcons at IIFE time)');
  assert.ok(idx('page/weather/weather-tab/weather-tab-readouts.js') < idx('page/weather/weather-tab/weather-tab-charts.js'),
    'weather-tab-readouts.js must precede weather-tab-charts.js (aliases its helpers at IIFE time)');
  assert.ok(idx('weather/domain/weather-tab-model.js') < idx('page/weather/weather-tab/weather-tab-readouts.js'),
    'weather-tab-model.js must precede weather-tab-readouts.js');
  // The one that cannot be caught by running the suite: in Node,
  // weather-tab-css.js takes its require() branch, so every test passes with
  // the fatal order. In the flat page it reads window.WeatherTabInteract at
  // IIFE time to bake the pan's settle curve into its stylesheet, and the
  // whole bundle is ONE <script> ending in boot() — so a throw here leaves
  // the entire settings page blank, not merely an unstyled Weather tab.
  assert.ok(idx('page/weather/weather-tab/weather-tab-interact.js') < idx('page/weather/weather-tab/weather-tab-css.js'),
    'weather-tab-interact.js must precede weather-tab-css.js (SETTLE_CSS at IIFE time)');
  ['page/theme/vendor-suncalc.js', 'weather/domain/weather-tab-model.js',
    'weather/adapter/weather-tab-data.js', 'page/weather/weather-tab/weather-tab-icons.js',
    'page/weather/weather-tab/weather-tab-readouts.js', 'page/weather/weather-tab/weather-tab-charts.js',
    'page/weather/weather-tab/weather-tab-css.js', 'page/weather/weather-tab/weather-tab-interact.js'].forEach((dep) => {
    assert.ok(idx(dep) < idx('page/weather/weather-tab/weather-tab.js'),
      dep + ' must precede weather-tab.js, which reads its window global at IIFE time');
  });
});

// The status-slot row glyphs are the quietest omission of all: an item.icon naming an
// unregistered id prints nothing, by design, so a status-slot-icons.js dropped from
// APP_FILES would just leave the rows bare on a real phone. Pin the file and each of its
// register() calls into the generated page.
test('status-slot-icons.js reaches the generated page and registers every glyph', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const at = appFiles.findIndex((f) => f.endsWith('/status-slot-icons.js'));
  assert.notEqual(at, -1, 'status-slot-icons.js is not in APP_FILES');
  const src = page();
  const IDS = ['rain', 'uv', 'wind', 'gust', 'aqi', 'pollen', 'battery', 'bluetooth', 'quiet', 'snooze', 'moon',
    'temp', 'dew', 'countdown', 'phoneBattery', 'distance', 'steps', 'sleep', 'hr', 'sun', 'condition',
    'switchOn', 'switchOff', 'wifi', 'wifiOff', 'bluetoothOff', 'plug', 'tide', 'timer', 'timerPaused', 'pomodoro',
    'flag', 'plane', 'train', 'ball', 'parcel', 'dusk', 'dawn', 'dayLength',
    'moonNew', 'moonWaxCres', 'moonFirstQtr', 'moonWaxGib', 'moonFull', 'moonWanGib', 'moonLastQtr', 'moonWanCres'];
  // And the Calendar's, the countdown's, by the name its Countdowns row asks for (countdown-plugins.js icon).
  IDS.concat(['calendar']).forEach((id) => {
    assert.ok(src.indexOf("icons.register('" + id + "'") !== -1,
      'no register(\'' + id + '\' in page.generated.js — status-slot-icons.js did not reach the page');
  });
  // And what it registers is what the module exports (the map the tests read).
  const icons = require('../../../src/pkjs/page/status-bars/status-slot-icons.js').ICONS;
  assert.deepEqual(Object.keys(icons).sort(), IDS.slice().sort());
  // The weather icons read window.ConditionIcons while its IIFE runs: it has to be on the page
  // first, or the page throws at boot on a real phone.
  const dep = 'page/weather/condition-icons.js';
  const i = appFiles.findIndex((f) => f.endsWith(dep));
  assert.ok(i !== -1 && i < at, dep + ' must precede status-slot-icons.js');
  const defined = assignedAt(src, 'window.ConditionIcons');
  assert.ok(defined !== -1 && defined < src.indexOf("icons.register('condition'"),
    'the page carries window.ConditionIcons ahead of the weather icons\' registration');
  // The pictures of the watch read window.PixelIcon while preview-watch.js's IIFE runs, and
  // PixelIcon reads window.StatusPixels while its own does: both ahead, in that order.
  const pw = appFiles.findIndex((f) => f.endsWith('page/layout/preview-watch.js'));
  const pixels = appFiles.findIndex((f) => f.endsWith('settings/status-pixels.generated.js'));
  const pixelIcon = appFiles.findIndex((f) => f.endsWith('page/weather/pixel-icon.js'));
  assert.ok(pixels !== -1 && pixels < pixelIcon && pixelIcon < pw,
    'status-pixels.generated.js, then pixel-icon.js, ahead of preview-watch.js');
  assert.ok(assignedAt(src, 'window.StatusPixels') !== -1
    && assignedAt(src, 'window.PixelIcon') !== -1,
    'the page carries the watch\'s drawings');
});

// The update-interval budget modules are the same silent-no-op shape: blocks.js and
// onbuild.js read PConf.tomorrowioBudget / rainbowBudget / intervalBudget, and
// rainbow-budget.js and interval-budget.js read their predecessors WHILE THEIR OWN IIFE
// RUNS — so a missing or misordered file throws at page boot (or leaves the Update
// interval row without options) on a real phone while every Node test passes.
test('the budget modules reach the generated page in dependency order, ahead of blocks.js', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('page/weather/budgets/tomorrowio-budget.js') < idx('page/weather/budgets/rainbow-budget.js'),
    'tomorrowio-budget.js must precede rainbow-budget.js, which reads PConf.tomorrowioBudget at IIFE time');
  assert.ok(idx('page/weather/budgets/rainbow-budget.js') < idx('page/weather/budgets/interval-budget.js'),
    'rainbow-budget.js must precede interval-budget.js, which reads PConf.rainbowBudget at IIFE time');
  assert.ok(idx('page/weather/budgets/interval-budget.js') < idx('page/settings/blocks.js'),
    'interval-budget.js must precede blocks.js, which reads PConf.intervalBudget at IIFE time');

  // ...and the generated page really carries them, in that order.
  const src = page();
  const at = (i, what) => {
    assert.notEqual(i, -1, what + ' is not in page.generated.js');
    return i;
  };
  const tioAt = at(assignedAt(src, '.tomorrowioBudget'), 'PConf.tomorrowioBudget\'s assignment');
  const rbAt = at(assignedAt(src, '.rainbowBudget'), 'PConf.rainbowBudget\'s assignment');
  const ibAt = at(assignedAt(src, '.intervalBudget'), 'PConf.intervalBudget\'s assignment');
  const blockAt = at(src.indexOf('register(\'rainbowBudget\''), 'register(\'rainbowBudget\'');
  assert.ok(tioAt < rbAt && rbAt < ibAt && ibAt < blockAt,
    'the page must define tomorrowio-budget, then rainbow-budget, then interval-budget, then blocks.js');
  assert.ok(src.indexOf('PConf.intervalBudget') !== -1, 'blocks.js / onbuild.js read PConf.intervalBudget');
});

// The Rainbow key Test button is another silent no-op hazard: rainbow-key-test.js reads
// window.KeyTest WHILE ITS IIFE RUNS (a throw at page boot if key-test.js comes later), and
// without the file in APP_FILES the Test button's action is simply never registered — the
// button does nothing on a real phone while every Node test passes.
test('the Rainbow key Test reaches the generated page after key-test.js', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('page/weather/keys/key-test.js') < idx('page/weather/keys/rainbow-key-test.js'),
    'key-test.js must precede rainbow-key-test.js, which reads window.KeyTest at IIFE time');
  const src = page();
  const action = src.indexOf("action:'testRainbowKey'");
  assert.ok(action !== -1, 'rainbow-key-test.js does not register testRainbowKey in the page');
  const defined = assignedAt(src, 'window.KeyTest');
  assert.ok(defined !== -1 && defined < action,
    'the page must define window.KeyTest before rainbow-key-test.js runs');
});

// The threshold contract is bound ONCE, at load: preview-radar.js, blocks.js and
// onbuild.js each read window.StatusThresholds while their own IIFE body runs (no lazy
// lookup, no no-contract fallback), and the contract itself reads window.ResolveInk
// while its own runs. Concatenated out of that order, a binding is undefined and the
// first sheet, badge, hint or radar preview that reads it throws on a real phone while
// every Node test passes through require().
test('the threshold contract reaches the generated page between resolve-ink and every file that binds it', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  assert.ok(idx('theme/domain/resolve-ink.js') < idx('alerts/domain/status-thresholds.js'),
    'resolve-ink.js must precede status-thresholds.js, which reads window.ResolveInk at IIFE time');
  ['page/weather/preview-radar.js', 'page/settings/blocks.js', 'page/settings/onbuild.js'].forEach((file) => {
    assert.ok(idx('alerts/domain/status-thresholds.js') < idx(file),
      'status-thresholds.js must precede ' + file + ', which reads window.StatusThresholds at IIFE time');
  });
  const src = page();
  const defined = assignedAt(src, 'window.StatusThresholds');
  assert.notEqual(defined, -1, 'nothing assigns window.StatusThresholds in the page');
  assert.ok(defined < src.indexOf("register('thresholdRange'"),
    'the page must define window.StatusThresholds before blocks.js runs');
});

// The card of new features to try is a block the Watchface tab's first card names
// (schema.js block: 'featureTips'). An unregistered block draws nothing and throws nothing, so
// with its file dropped from APP_FILES the card would never show on a real phone, while every
// Node test passes through require().
test('the new-features card reaches the generated page and registers its block', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  assert.notEqual(appFiles.findIndex((f) => f.endsWith('/page/notices/feature-tips-panel.js')), -1,
    'feature-tips-panel.js is not in APP_FILES at all');
  const src = page();
  assert.ok(src.indexOf(".blocks.register('featureTips'") !== -1, 'the page registers no featureTips block');
  // The generated file holds the page as one JSON string: a '"' of the page reads '\\"' there.
  assert.ok(src.indexOf('data-k=\\"featureTipsAck\\"') !== -1, 'its Got it flips the flag the phone reads');
  assert.ok(partOf(src, 'onbuild.js').indexOf(".set('featureTipsAck',") !== -1,
    'the flag is cleared on every open (onbuild.js onLoad)');
});

// The Weather dialog's page part (page/weather/weather-sources-page.js) binds the provider
// table, the source plan and the drawn rule while its body runs, and drawn-readings.js binds
// the line, graph style, slot and alert modules while ITS body runs: out of order, the Setup tab
// throws on a real phone while every Node test passes through require().
test('where the weather comes from: each module is bundled ahead of the ones that bind it', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => {
    const at = appFiles.findIndex((f) => f.endsWith('/' + suffix));
    assert.notEqual(at, -1, suffix + ' is not in APP_FILES at all');
    return at;
  };
  ['forecast-graphs/domain/line-style.js', 'forecast-graphs/domain/graph-styles.js',
    'status-bars/domain/status-line-catalog.js', 'alerts/domain/status-thresholds.js'].forEach((file) => {
    assert.ok(idx(file) < idx('weather/domain/drawn-readings.js'), file + ' must precede drawn-readings.js');
  });
  assert.ok(idx('weather/domain/open-meteo-models.js') < idx('weather/domain/provider-readings.js'),
    'the table binds the Open-Meteo models while its body runs');
  assert.ok(idx('weather/domain/provider-readings.js') < idx('weather/domain/source-plan.js'));
  ['page/weather/budgets/tomorrowio-budget.js', 'weather/domain/forecast-span-hours.js'].forEach((file) => {
    assert.ok(idx('weather/domain/source-plan.js') < idx(file), file + ' binds the plan while its body runs');
  });
  ['weather/domain/source-plan.js', 'weather/domain/drawn-readings.js'].forEach((file) => {
    assert.ok(idx(file) < idx('page/weather/weather-sources-page.js'), file + ' must precede weather-sources-page.js');
  });
  ['window.OpenMeteoModels', 'window.ProviderReadings', 'window.SourcePlan', 'window.DrawnReadings',
    'window.WeatherSourcesPage'].forEach((g) =>
    assert.ok(assignedAt(page(), g) !== -1, 'nothing assigns ' + g + ' in the generated page'));
  assert.ok(page().indexOf("register('weatherAmountPickTail'") !== -1,
    "register('weatherAmountPickTail' is not in the generated page");
});

// plugin-value-page.js binds PluginValues, PluginValueSlots, PluginValueText, ValueCards,
// StatusLineCatalog and StatusSlotIcons while its body runs (PluginValueText binds ValueFormat and
// PluginValueSlots, ValueCards binds PluginValueSlots,
// StatusSlotIcons binds StatusLineCatalog and ConditionIcons while their own do), and
// preview-status-bars.js binds window.PluginValuePage, StatusSlotIcons and PixelIcon while its own
// does (PixelIcon binds StatusPixels and StatusLineCatalog), and blocks.js binds StatusSlotIcons
// (the Moon phase's list of every phase): out of order, or missing, the status bars throw on
// a real phone while every Node test passes through require(). The phone's own parts stay off the
// page, whose URL every byte rides.
test('the Plugin value slot\'s rules and dialog reach the page ahead of the Status bars preview', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => appFiles.findIndex((f) => f.endsWith('/' + suffix));
  const order = ['status-bars/domain/status-line-catalog.js', 'status-bars/domain/slot-text.js',
    'status-bars/domain/plugin-values.js', 'status-bars/domain/value-format.js',
    'status-bars/domain/plugin-value-slots.js', 'status-bars/domain/plugin-value-text.js',
    'settings/status-pixels.generated.js', 'page/weather/pixel-icon.js',
    'page/weather/condition-icons.js', 'page/status-bars/status-slot-icons.js',
    'page/status-bars/value-cards.js', 'page/status-bars/plugin-value-page.js',
    'page/status-bars/preview-status-bars.js'];
  order.forEach((file) => assert.notEqual(idx(file), -1, file + ' is not in APP_FILES at all'));
  order.slice(1).forEach((file, i) => assert.ok(idx(order[i]) < idx(file), order[i] + ' must precede ' + file));
  // blocks.js binds window.PluginValues as it loads too: the Edit button's badge reads the Look.
  assert.ok(idx('status-bars/domain/plugin-values.js') < idx('page/settings/blocks.js'),
    'plugin-values.js must precede blocks.js');
  assert.ok(idx('page/status-bars/status-slot-icons.js') < idx('page/settings/blocks.js'),
    'status-slot-icons.js must precede blocks.js');
  assert.ok(assignedAt(page(), 'window.StatusSlotIcons') !== -1, 'the page carries the outlines\' api');
  assert.ok(assignedAt(page(), 'window.PreviewStatusBars') !== -1, 'the page carries the preview\'s api');
  ['window.PluginValues', 'window.ValueFormat', 'window.PluginValueSlots', 'window.PluginValueText',
    'window.ValueCards', 'window.PluginValuePage'].forEach((g) =>
    assert.ok(assignedAt(page(), g) !== -1, 'nothing assigns ' + g + ' in the generated page'));
  ["register('pluginValueTextCard'", "register('pluginValueValueCard'", "register('pluginValueUpdatesPicked'",
    "register('pluginValueAddPlugins'", "register('pluginValueAddPresets'", "register('pluginValueAddValues'",
    "register('pluginValueIcons'", "register('pluginValueIconHint'", "register('pluginValueIconPicture'",
    "register('pluginValueFit'", "register('pluginValueNeither'", "register('pluginValueLookHint'"
  ].forEach((s) => {
    assert.ok(page().indexOf(s) !== -1, s + ' is not in the generated page');
  });
  ['status-bars/domain/plugin-value-list.js', 'status-bars/domain/plugin-value-reads.js',
    'status-bars/domain/complications.js'].forEach((file) =>
    assert.equal(idx(file), -1, file + ' is the phone\'s alone'));
});

// countdown-page.js binds window.CountdownPlugins and window.CountdownSettings (CountdownSettings
// binds CountdownPlugins while its own body runs), window.OnDemand and window.Screens while its body
// runs: out of order, or missing, the Alerts tab throws on a real phone while every Node test passes
// through require(). The phone's own parts (reading the plugins, packing and sending the entries)
// stay off the page, whose URL every byte rides.
test('the countdowns reach the page ahead of the Alerts tab\'s Countdowns, and their reading stays off it', () => {
  const appFiles = require('../../../scripts/build-config-page.js').APP_FILES;
  const idx = (suffix) => appFiles.findIndex((f) => f.endsWith('/' + suffix));
  const order = ['alerts/domain/countdown-plugins.js', 'alerts/domain/countdown-settings.js',
    'page/alerts/countdown-page.js'];
  order.forEach((file) => assert.notEqual(idx(file), -1, file + ' is not in APP_FILES at all'));
  order.slice(1).forEach((file, i) => assert.ok(idx(order[i]) < idx(file), order[i] + ' must precede ' + file));
  ['status-bars/domain/on-demand.js', 'layout/domain/screens.js', 'status-bars/domain/plugin-values.js'].forEach((file) =>
    assert.ok(idx(file) !== -1 && idx(file) < idx('page/alerts/countdown-page.js'),
      file + ' must precede countdown-page.js'));
  ['window.CountdownPlugins', 'window.CountdownSettings', 'window.CountdownPage'].forEach((g) =>
    assert.ok(assignedAt(page(), g) !== -1, 'nothing assigns ' + g + ' in the generated page'));
  ["register('countdownSummary'", "register('countdownShowIn'", "register('countdownAddKinds'",
    "register('countdownTimes'", "register('countdownHas'"
  ].forEach((s) => {
    assert.ok(page().indexOf(s) !== -1, s + ' is not in the generated page');
  });
  // The page spells the file's locals as its api names them (localName).
  const part = partOf(page(), 'countdown-page.js');
  const removes = '.actions[' + localName(part, 'ACTS') + '.remove]=' + localName(part, 'removePicked');
  assert.ok(part.indexOf(removes) !== -1, 'countdown-page.js does not register its remove action');
  assert.ok(part.indexOf('.hooks.onRender(' + localName(part, 'syncMirrors') + ')') !== -1,
    'countdown-page.js does not sync its mirrors at each render');
  ['alerts/domain/countdown-reads.js', 'alerts/domain/countdown-entries.js', 'alerts/domain/countdown-wire.js',
    'alerts/adapter/countdown-source.js'].forEach((file) =>
    assert.equal(idx(file), -1, file + ' is the phone\'s alone'));
});
