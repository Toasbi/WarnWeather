// test/page/settings/config-onbuild.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
var _L = [], _H = [], _S = [];
global.PConf = { hooks: { onLoad: function (fn) { _L.push(fn); }, onSubmit: function (fn) { _S.push(fn); },
    onHeal: function (keys, fn) { _H.push({ keys: keys, fn: fn }); } } };
const OB = require('../../../src/pkjs/page/settings/onbuild.js');

function loadContext(store, platform) {
    return {
        env: { platform: platform },
        get: function (k) { return store[k]; },
        set: function (k, v) { store[k] = v; },
        getInitial: function (k) { return store[k]; }
    };
}

test('onLoad resets transient toggles to false', function () {
    var store = { fetch: true, devStatsClear: true, reset: true, warningsAck: 'auth=s', featureTipsAck: true };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return store[k]; } };
    OB.onLoad(ctx);
    assert.equal(store.fetch, false);
    assert.equal(store.devStatsClear, false);
    // The destructive Reset toggle must never render pre-checked from a stale save.
    assert.equal(store.reset, false);
    // The warnings' OK, Don't show again and Show are what the user did at one visit; the last
    // save's must never come back at the next (the page would count them again).
    assert.equal(store.warningsAck, '');
    // Likewise the new-features card's Got it: a stale true would mark the tips seen at the next close.
    assert.equal(store.featureTipsAck, false);
});

test('onLoad derives locationMode from the stored location', function () {
    var manual = { location: 'Berlin' };
    OB.onLoad({ get: function (k) { return manual[k]; }, set: function (k, v) { manual[k] = v; }, getInitial: function () {} });
    assert.equal(manual.locationMode, 'manual');

    var gps = { location: '' };
    OB.onLoad({ get: function (k) { return gps[k]; }, set: function (k, v) { gps[k] = v; }, getInitial: function () {} });
    assert.equal(gps.locationMode, 'gps');
});

test('the heal forces radar and health off on aplite', function () {
    var store = { radarProvider: 'dwd', healthMode: 'all', radarMode: 'graph' };
    OB.onHeal(store, { platform: 'aplite' });
    assert.equal(store.healthMode, 'off');
    assert.equal(store.radarMode, 'off');
});

test('the heal preserves radar and health settings on non-aplite platforms', function () {
    var store = { radarProvider: 'dwd', healthMode: 'all', radarMode: 'graph' };
    OB.onHeal(store, { platform: 'basalt' });
    assert.equal(store.radarProvider, 'dwd');
    assert.equal(store.healthMode, 'all');
    assert.equal(store.radarMode, 'graph');
});

test('onLoad starts the visit afresh and heals nothing: the heal is onHeal\'s, which writes only the keys it names', function () {
    var stale = { theme: 'light', threshAqiWarnColor: '#FFFFFF', statusTopOnDemandLeftItems: 'snooze,bt,bt',
        radarMode: 'graph', healthMode: 'all', location: '' };
    var loaded = Object.assign({}, stale);
    OB.onLoad({ env: { platform: 'aplite' }, get: function (k) { return loaded[k]; },
        set: function (k, v) { loaded[k] = v; }, getInitial: function (k) { return stale[k]; } });
    ['threshAqiWarnColor', 'statusTopOnDemandLeftItems', 'radarMode', 'healthMode']
        .forEach(function (k) { assert.equal(loaded[k], stale[k], k + ' is no visit\'s'); });
    var healed = Object.assign({}, stale);
    OB.onHeal(healed, { platform: 'aplite' });
    var moved = Object.keys(healed).filter(function (k) { return healed[k] !== stale[k]; });
    ['threshAqiWarnColor', 'statusTopOnDemandLeftItems', 'radarMode', 'healthMode']
        .forEach(function (k) { assert.ok(moved.indexOf(k) !== -1, k + ' healed'); });
    assert.equal(healed.theme, 'light');
    moved.forEach(function (k) { assert.ok(OB.HEAL_KEYS.indexOf(k) !== -1, k + ' is a key the heal names'); });
    var again = Object.assign({}, healed);
    OB.onHeal(again, { platform: 'aplite' });
    assert.deepEqual(again, healed, 'idempotent');
});

test('onSubmit clears location in GPS mode and that change forces a refetch', function () {
    var store = { fetch: false, provider: 'wunderground', owmApiKey: '', locationMode: 'gps', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.location, '');
    assert.equal(store.fetch, true);
});

test('onSubmit keeps the manual location and does not refetch when unchanged', function () {
    var store = { fetch: false, provider: 'wunderground', owmApiKey: '', locationMode: 'manual', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.location, 'Berlin');
    assert.equal(store.fetch, false);
});

test('onSubmit sets fetch=true when provider changes', function () {
    var store = { fetch: false, provider: 'openmeteo', owmApiKey: '', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.fetch, true);
});

test('onSubmit forces a refetch when tomorrowioApiKey changed', function () {
    var store = { fetch: false, provider: 'wunderground', owmApiKey: '', tomorrowioApiKey: 'new', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', tomorrowioApiKey: '', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.fetch, true);
});

test('onSubmit trims paste whitespace off rainbowApiKey', function () {
    var store = { fetch: false, provider: 'wunderground', owmApiKey: '', rainbowApiKey: '  rbw-key \n', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', rainbowApiKey: '', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.rainbowApiKey, 'rbw-key');
});

test('onSubmit forces a refetch when rainbowApiKey changed', function () {
    var store = { fetch: false, provider: 'wunderground', owmApiKey: '', rainbowApiKey: 'new', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', rainbowApiKey: 'old', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.fetch, true);
});

test('onSubmit leaves fetch alone when rainbowApiKey is unchanged', function () {
    var store = { fetch: false, provider: 'wunderground', owmApiKey: '', rainbowApiKey: 'same', location: 'Berlin' };
    var initial = { provider: 'wunderground', owmApiKey: '', rainbowApiKey: 'same', location: 'Berlin' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.fetch, false);
});

test('registers into PConf.hooks', function () {
    assert.equal(_L.length, 1);
    assert.equal(_S.length, 1);
    assert.equal(_H.length, 1);
    assert.equal(_H[0].fn, OB.onHeal);
    assert.deepEqual(_H[0].keys, OB.HEAL_KEYS, 'the heal names the keys it may write');
});

test('onSubmit raises a GPS interval below the update interval up to the interval', function () {
    var store = { locationMode: 'gps', location: '', provider: 'wunderground', owmApiKey: '', fetchIntervalMin: '60', gpsCacheMin: '30' };
    var initial = { provider: 'wunderground', owmApiKey: '', location: '' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function (k) { return initial[k]; } };
    OB.onSubmit(ctx);
    assert.equal(store.gpsCacheMin, '60');
});

test('onSubmit leaves a GPS interval at or above the interval unchanged', function () {
    var store = { locationMode: 'gps', location: '', provider: 'wunderground', owmApiKey: '', fetchIntervalMin: '15', gpsCacheMin: '30' };
    var ctx = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; }, getInitial: function () { return ''; } };
    OB.onSubmit(ctx);
    assert.equal(store.gpsCacheMin, '30');
});

// --- the tomorrow.io budget guard at save time --------------------------------------
// The page snaps fetchIntervalMin into its budget list only while that row renders (the
// Setup tab); the screens, which decide whether the radar is fetched, are on the Watchface tab.
function budgetCtx(over) {
    var store = Object.assign({
        provider: 'tomorrowio', radarProvider: 'tomorrowio', radarMode: 'graph',
        sleepNightEnabled: false, sleepStartHour: 22, sleepEndHour: 7,
        tomorrowioFitBudget: true, fetchIntervalMin: '5', gpsCacheMin: '5',
        locationMode: 'gps', location: ''
    }, over || {});
    return { store: store, ctx: loadContext(store, 'basalt') };
}

test('onSubmit fits an interval the tomorrow.io budget no longer affords', function () {
    // Weather + radar on tomorrow.io, no night pause: 5 min = 576 calls/day > 500.
    var b = budgetCtx();
    OB.onSubmit(b.ctx);
    assert.equal(b.store.fetchIntervalMin, '15', 'the item default, which fits');
    assert.equal(b.store.gpsCacheMin, '15', 'and the GPS interval\'s raise sees the fitted interval');
});

test('onSubmit leaves an interval alone when it fits, the guard is off, or no tomorrow.io call is made', function () {
    var fits = budgetCtx({ radarProvider: 'rainbow' });   // 1 call/cycle: 288/day
    OB.onSubmit(fits.ctx);
    assert.equal(fits.store.fetchIntervalMin, '5');

    var paused = budgetCtx({ sleepNightEnabled: true });  // 9 h pause: 360/day
    OB.onSubmit(paused.ctx);
    assert.equal(paused.store.fetchIntervalMin, '5');

    var off = budgetCtx({ tomorrowioFitBudget: false });
    OB.onSubmit(off.ctx);
    assert.equal(off.store.fetchIntervalMin, '5', 'guard off: the page only warns');

    var none = budgetCtx({ provider: 'dwd', radarProvider: 'dwd', fetchIntervalMin: '20' });
    OB.onSubmit(none.ctx);
    assert.equal(none.store.fetchIntervalMin, '20', 'no tomorrow.io in play: not this guard\'s business');
});

// --- the own-key Rainbow budget guard at save time ------------------------------------
// "Rainbow (own key)" is a Rain radar source with a free plan of its own. That
// plan's 10,000 calls a month cover 5-minute updates with no night pause (8,928 in a
// 31-day month), so Save keeps every step of the ladder.
function rainbowCtx(over) {
    return budgetCtx(Object.assign({
        provider: 'openmeteo', radarProvider: 'rainbowkey', rainbowFitBudget: true
    }, over || {}));
}

test('onSubmit keeps 5 min on the own-key Rainbow free plan, which affords it', function () {
    // No night pause: 5 min = 24 * 12 * 31 = 8928 calls/month <= 10,000.
    var b = rainbowCtx();
    OB.onSubmit(b.ctx);
    assert.equal(b.store.fetchIntervalMin, '5', 'every step fits the month');
});

test('onSubmit leaves the interval alone when the Rainbow guard is off, it fits, or no Rainbow key call is made', function () {
    var off = rainbowCtx({ rainbowFitBudget: false });
    OB.onSubmit(off.ctx);
    assert.equal(off.store.fetchIntervalMin, '5', 'guard off');

    var ten = rainbowCtx({ fetchIntervalMin: '10' });     // 4464/month
    OB.onSubmit(ten.ctx);
    assert.equal(ten.store.fetchIntervalMin, '10');

    var paused = rainbowCtx({ sleepNightEnabled: true, sleepStartHour: 20 });  // 11 h: 4836/month
    OB.onSubmit(paused.ctx);
    assert.equal(paused.store.fetchIntervalMin, '5');

    var radarOff = rainbowCtx({ radarMode: 'off' });
    OB.onSubmit(radarOff.ctx);
    assert.equal(radarOff.store.fetchIntervalMin, '5', 'radar off: no Rainbow call is made');

    var shared = rainbowCtx({ radarProvider: 'rainbow' });
    OB.onSubmit(shared.ctx);
    assert.equal(shared.store.fetchIntervalMin, '5', '"Rainbow (limited)": the shared radar bills the user nothing');
});

test('onSubmit snaps an interval off the ladder while the Rainbow guard is on, and keeps it while it is off', function () {
    // 4 min is no step of the ladder (an old or hand-edited setting): 11,160 calls a month, over
    // the plan. With the guard on Save stores the item default; with it off the page only warns.
    var on = rainbowCtx({ fetchIntervalMin: '4' });
    OB.onSubmit(on.ctx);
    assert.equal(on.store.fetchIntervalMin, '15', 'guard on');
    var off = rainbowCtx({ fetchIntervalMin: '4', rainbowFitBudget: false });
    OB.onSubmit(off.ctx);
    assert.equal(off.store.fetchIntervalMin, '4', 'guard off');
});

test('onSubmit fits to every active guard: weather on tomorrow.io beside the Rainbow key keeps 5 min', function () {
    // Weather on tomorrow.io (5 min fits its 500/day) with radar on the Rainbow key (5 min
    // fits its month): both guards are on and neither drops a step.
    var both = rainbowCtx({ provider: 'tomorrowio' });
    OB.onSubmit(both.ctx);
    assert.equal(both.store.fetchIntervalMin, '5', 'both guards on, each fits 5 min');

    var tioOff = rainbowCtx({ provider: 'tomorrowio', tomorrowioFitBudget: false });
    OB.onSubmit(tioOff.ctx);
    assert.equal(tioOff.store.fetchIntervalMin, '5', 'Rainbow\'s guard alone');

    var rbOff = rainbowCtx({ provider: 'tomorrowio', rainbowFitBudget: false });
    OB.onSubmit(rbOff.ctx);
    assert.equal(rbOff.store.fetchIntervalMin, '5', 'only tomorrow.io\'s guard: weather alone fits 5 min');
});
