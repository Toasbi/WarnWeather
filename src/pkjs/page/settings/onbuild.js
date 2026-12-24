// src/pkjs/page/settings/onbuild.js — ES5, WebView. Registers WarnWeather's onBuild hooks: what each
// visit starts afresh (onLoad), the look as every visit holds it (onHeal), and what a Save settles
// (onSubmit).
/* global PConf */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : { hooks: { onLoad: function () {}, onHeal: function () {}, onSubmit: function () {} } };

(function () {
    // The threshold contract (status-thresholds.js), concatenated ahead of this file
    // in the flat page (scripts/build-config-page.js APP_FILES).
    var thresholds = (typeof require !== 'undefined')
        ? require('../../alerts/domain/status-thresholds.js') : window.StatusThresholds;
    // The On demand contract (on-demand.js), concatenated ahead of this file.
    var onDemand = (typeof require !== 'undefined')
        ? require('../../status-bars/domain/on-demand.js') : window.OnDemand;
    // The page bundle's single-source int -> '#RRGGBB' (lib/color.js,
    // concatenated ahead of every app file).
    var intToHex = (typeof require !== 'undefined')
        ? require('../../lib/color.js').intToHex : PConf.color.intToHex;
    var COLOR_ROLES = ['Warn', 'Danger'];

    /**
     * The settings onHeal may move: each threshold kind's two colours (but a bold-only kind's,
     * which has none), each bar's two On demand lists, and the modes aplite sets off.
     * @returns {string[]}
     */
    function healKeys() {
        var out = [];
        thresholds.KINDS.forEach(function (kind) {
            if (kind.boldOnly) { return; }
            COLOR_ROLES.forEach(function (role) { out.push('thresh' + kind.key + role + 'Color'); });
        });
        onDemand.BARS.forEach(function (b) {
            out.push(onDemand.itemsKey(b.bar, 'left'), onDemand.itemsKey(b.bar, 'right'));
        });
        return out.concat(['radarMode', 'healthMode']);
    }
    var HEAL_KEYS = healKeys();

    /**
     * Heal each threshold kind's highlight colours on every open, so the pickers
     * show what the watch draws. A colour that is AUTO (status-thresholds.js
     * isAutoColor: unset, the old parseResponse bug's null, unparseable, or black or
     * white) is rewritten to what the contract's colour rule (thresholdColor)
     * resolves it to under the current theme: the text colour for a weather warn
     * colour and for a weather danger picked black or white, the contract's red for
     * an unset weather danger, the goal green for a goal kind's two. Re-derived on
     * every open, so a theme switch carries it along; a user pick survives
     * untouched. Whether warn draws a box at all is the kind's warn look
     * (thresh<K>WarnLook), not the colour: a blank warn colour no longer means "no
     * outline" (the one-time conversion of that old meaning is settings/domain/migrations/v1_24.js
     * migrateWarnLook).
     *
     * The highlight toggle (thresh<K>On — a weather kind's slot-sheet 'Alert
     * highlighting' row, a goal kind's Goals switch) is STORED state and hydrates
     * as-is: kindConfig() packs the enable bit from it (AND an ordered pair), and
     * the levels live on while it is off, so deriving it from the pair here would
     * undo a user's OFF on the next open. The one-time pair-derived backfill for
     * blobs saved before the split is settings/domain/migrations/v1_24.js
     * migrateThresholdHighlightToggles, which runs on the phone before the page can
     * open.
     * @param {Object} S Settings (changed in place).
     * @returns {void}
     */
    function healThresholdColors(S) {
        var theme = S.theme;
        for (var i = 0; i < thresholds.KINDS.length; i++) {
            var kind = thresholds.KINDS[i];
            if (kind.boldOnly) { continue; }   // no colours to heal
            for (var r = 0; r < COLOR_ROLES.length; r++) {
                var key = 'thresh' + kind.key + COLOR_ROLES[r] + 'Color';
                var raw = S[key];
                if (!thresholds.isAutoColor(raw)) { continue; }
                var s = {theme: theme};
                s[key] = raw;
                S[key] = intToHex(thresholds.thresholdColor(s, kind.key, COLOR_ROLES[r]));
            }
        }
    }

    /**
     * Heal each bar's On demand lists on every open: both sides read canonically
     * (unknown codes and duplicates dropped, priority order — on-demand.js read, which
     * also reads a non-string list as its default), then anything the left side holds
     * leaves the right (on-demand.js untickFrom; the watch's Left-wins reading of an
     * overlap, which only a hand-edited blob can hold). A list is written back only when
     * it changed.
     * @param {Object} S Settings (changed in place).
     * @returns {void}
     */
    function healOnDemandLists(S) {
        for (var b = 0; b < onDemand.BARS.length; b++) {
            var bar = onDemand.BARS[b].bar;
            var leftKey = onDemand.itemsKey(bar, 'left');
            var rightKey = onDemand.itemsKey(bar, 'right');
            var lists = {};
            lists[leftKey] = onDemand.parse(onDemand.read(S, leftKey)).join(',');
            lists[rightKey] = onDemand.parse(onDemand.read(S, rightKey)).join(',');
            onDemand.untickFrom(lists, rightKey, onDemand.parse(lists[leftKey]));
            if (S[leftKey] !== lists[leftKey]) { S[leftKey] = lists[leftKey]; }
            if (S[rightKey] !== lists[rightKey]) { S[rightKey] = lists[rightKey]; }
        }
    }

    /**
     * onHeal (HEAL_KEYS): the look as the page holds it at every visit, the settings stored
     * before its rules: each threshold kind's colours (healThresholdColors) and each bar's On
     * demand lists (healOnDemandLists), and on aplite, which draws no rain radar and no
     * health, both modes off.
     * @param {Object} S Settings (changed in place).
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function onHeal(S, env) {
        healThresholdColors(S);
        healOnDemandLists(S);
        if (env && env.platform === 'aplite') {
            S.radarMode = 'off';
            S.healthMode = 'off';
        }
    }

    /**
     * onLoad: reset transient toggles so they never persist across open/close, and
     * mirror the stored location into the GPS/Manual picker (locationMode has no
     * watch-side meaning — an empty vs set location is the real GPS/manual contract,
     * see index.js). Deriving it here makes an existing manual location preselect
     * Manual instead of defaulting to GPS, which would silently clear it on save.
     * @param {{ env: Object, get: function, set: function, getInitial: function }} ctx
     */
    function onLoad(ctx) {
        ctx.set('fetch', false);
        ctx.set('devStatsClear', false);
        // The warnings' OK, Don't show again and Show (warnings-panel.js) are what the user
        // did at this visit, read on webviewclosed: never let the last save's come back
        // (the phone holds them now, in each warning it hands over).
        ctx.set('warningsAck', '');
        // Likewise the new-features card's Got it (feature-tips-panel.js).
        ctx.set('featureTipsAck', false);
        // "Reset watchface" is one-shot and destructive: never let a prior save
        // leave it pre-checked on the next open.
        ctx.set('reset', false);
        ctx.set('locationMode', ctx.get('location') ? 'manual' : 'gps');
    }

    /**
     * Keep the saved update interval inside every free-tier budget whose "Fit update
     * interval to rate limit" guard is on — tomorrow.io's (500 calls/day, 25/hour) and
     * own-key Rainbow's (10,000 calls/month). The page enforces it by snapping
     * fetchIntervalMin into its fetchIntervalBudget option list (blocks.js), but only when
     * that row RENDERS — and the row lives on the Setup tab while the screens, which decide
     * whether the radar is fetched, are edited on the Watchface tab. Adding a radar screen with
     * a keyed radar (Tomorrow.io, "Rainbow (own key)") and saving without a look at Setup would
     * store an interval the added calls no longer afford, and the free plan would run out
     * every evening.
     * Same list as that snap and the same rule (interval-budget.js fitInterval, shared
     * with the resolver and the budget read-outs): keep a value the list still offers,
     * else the item's schema default '15' when it fits, else the first (shortest) fitting
     * interval.
     * @param {{ get: function, set: function }} ctx onSubmit context
     * @returns {void}
     */
    function fitIntervalToBudget(ctx) {
        // Node (tests): CommonJS require. Webview: interval-budget.js is concatenated into
        // the flat page and publishes itself on PConf (resolved here, at submit time).
        var ib = (typeof require !== 'undefined') ? require('../weather/budgets/interval-budget.js') : PConf.intervalBudget;
        if (!ib) { return; }
        var S = {};
        for (var i = 0; i < ib.STATE_KEYS.length; i++) {
            S[ib.STATE_KEYS[i]] = ctx.get(ib.STATE_KEYS[i]);
        }
        var stored = String(ctx.get('fetchIntervalMin'));
        var fitted = ib.fitInterval(S, stored);   // no guarded call: stored as-is
        if (fitted !== stored) { ctx.set('fetchIntervalMin', fitted); }
    }

    /**
     * onSubmit: fit the update interval to the budgets, keep the location consistent with
     * the picker, trim paste whitespace off the API keys, then force a re-fetch when any
     * provider-identity field or API key changed. GPS mode must leave location empty so the
     * watch falls back to GPS; clearing it before the change check also means flipping
     * Manual to GPS is correctly detected as a location change.
     * @param {{ get: function, set: function, getInitial: function }} ctx
     */
    function onSubmit(ctx) {
        // First: the gpsCacheMin raise below must see the interval this may raise.
        fitIntervalToBudget(ctx);
        if (ctx.get('locationMode') === 'gps') {
            ctx.set('location', '');
        }
        // A pasted key often carries a trailing space. The Test buttons trim it, so
        // the key tests fine and then 401s on the watch. Store it trimmed, and do it
        // before the change check so a key that only lost its whitespace still refetches.
        ['owmApiKey', 'yandexApiKey', 'tomorrowioApiKey', 'rainbowApiKey'].forEach(function (k) {
            var v = ctx.get(k);
            if (typeof v === 'string' && v !== v.trim()) {
                ctx.set(k, v.trim());
            }
        });
        if (
            ctx.get('provider') !== ctx.getInitial('provider') ||
            ctx.get('owmApiKey') !== ctx.getInitial('owmApiKey') ||
            ctx.get('yandexApiKey') !== ctx.getInitial('yandexApiKey') ||
            ctx.get('tomorrowioApiKey') !== ctx.getInitial('tomorrowioApiKey') ||
            ctx.get('rainbowApiKey') !== ctx.getInitial('rainbowApiKey') ||
            ctx.get('location') !== ctx.getInitial('location')
        ) {
            ctx.set('fetch', true);
        }
        // The GPS interval must never be shorter than the update interval: re-acquiring GPS more often
        // than we fetch wastes battery for no benefit. Raise a stale-low (or missing) value up.
        var cacheMin = parseInt(ctx.get('gpsCacheMin'), 10);
        var intervalMin = parseInt(ctx.get('fetchIntervalMin'), 10);
        if (!isNaN(intervalMin) && (isNaN(cacheMin) || cacheMin < intervalMin)) {
            ctx.set('gpsCacheMin', String(intervalMin));
        }
    }

    PConf.hooks.onLoad(onLoad);
    PConf.hooks.onHeal(HEAL_KEYS, onHeal);
    PConf.hooks.onSubmit(onSubmit);

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { onLoad: onLoad, onHeal: onHeal, onSubmit: onSubmit, HEAL_KEYS: HEAL_KEYS };
    }
})();
