// src/pkjs/page/weather/weather-tab/weather-tab.js — the Weather tab's glue: the location
// chip row + saved-location editor overlay, the tab-local provider select,
// the graphs/daily-strip block, in-page fetch orchestration, and the pan +
// crosshair gestures. ES5, WebView.
//
// DISPLAY-ONLY contract: nothing in this tab reads or writes the watch's
// `provider`/`location`/`locationMode` keys. The tab's own keys
// (graphsProvider, graphsLocation, savedLocation1..3) are blob-only and never
// ride an AppMessage — they exist so the graphs remember the user's picks,
// and as the storage base a future multi-location watch feature can build on.
//
// Async shape: block renderers are synchronous string-returners re-run on
// every settings change, so the weather data lives in module state; a fetch
// completion patches state and asks the engine for a repaint via the ctx
// captured at onReady (the news.js/screens-page.js pattern) — only while this
// tab is the one showing (repaintIfShown).
//
// Gesture shape (the app's): a horizontal drag on any chart pans EVERY
// panel together, one day per viewport, snapping to day boundaries on
// release (flicks advance one day); a tap sets the shared crosshair; a
// day tile jumps straight to that day. Pans and taps are direct DOM writes
// (transform / attribute updates) — never a re-render mid-gesture.
/* global PConf, WeatherTabModel, WeatherTabData, WeatherTabCharts, SunCalc */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : {};

(function () {
    'use strict';

    var model = (typeof require !== 'undefined')
        ? require('../../../weather/domain/weather-tab-model.js') : window.WeatherTabModel;
    var data = (typeof require !== 'undefined')
        ? require('../../../weather/adapter/weather-tab-data.js') : window.WeatherTabData;
    var charts = (typeof require !== 'undefined')
        ? require('./weather-tab-charts.js') : window.WeatherTabCharts;
    // Opens the city search as a window that holds the focus.
    var focus = (typeof require !== 'undefined')
        ? require('../../../config-ui/lib/focus.js') : PConf.focus;
    // The page's history entries, one per layer open: the phone's Back closes the city search.
    var backSteps = (typeof require !== 'undefined')
        ? require('../../../config-ui/lib/back-steps.js') : PConf.backSteps;
    // The page's shared parts (config-ui/lib/ui.js): the tab's styles go on the page through it.
    var kit = (typeof require !== 'undefined')
        ? require('../../../config-ui/lib/ui.js') : PConf.ui;

    // Module state: the engine re-renders blocks wholesale, so everything
    // async or cross-render lives here.

    // Engine context from onReady.
    var ctx = null;
    var fetchState = { key: null, status: 'idle', data: null, error: null, view: null };
    // Key currently being fetched.
    var inFlight = null;
    // The next fetch is a manual refresh: skip the cache.
    var forceNext = false;
    // Crosshair index shared by all panels.
    var scrubIndex = null;
    // Day currently in the viewport (0-based).
    var panDay = 0;
    // The open city search's close (openOverlay), for the phone's Back; null while none is open.
    var closeSearch = null;
    // {lat, lon, name}: a page-acquired fix fresher than the injected seed.
    var gpsSeed = null;
    // An applyStripPan is scheduled for the render being built.
    var stripPending = false;
    // Clears the tiles' inline highlight once a settle has finished.
    var tileTimer = null;
    // The palette the last render drew with (the tile fade mixes its inks).
    var lastPal = null;
    // Per-panel scale metadata from the last render (dots/bars/tips).
    var panelMarks = null;
    // Night-resolved per-hour icon ids from the last render (the chip swap).
    var stripIcons = null;
    // Panel id → bar index currently lit by the crosshair.
    var litBars = {};
    // Pending re-show of tips that rode a pan off-viewport.
    var settleTimer = null;
    // Rewrites the "x ago" beside the 5-day title in place.
    var ageTimer = null;
    // Fine enough that "just now" gives way to "1 min ago" within a few
    // seconds of the minute turning; coarse enough to be free.
    var AGE_TICK_MS = 15000;
    var PANEL_IDS = ['temp', 'wind', 'hum', 'press'];
    // This tab's schema id.
    var WEATHER_TAB = 'weather';

    /**
     * Repaint for an async completion (weather data, a GPS fix, a city name)
     * — but only while the Weather tab is the one on screen. render() rebuilds
     * the ACTIVE tab wholesale, so a completion landing after the user moved
     * on would tear down whatever they are doing there: a focused text field
     * loses its node, its focus and the soft keyboard. Skipping is safe:
     * every render reads this module's state, so the render that switches
     * back to Weather paints what landed meanwhile (and fires any fetch a
     * GPS answer left due). A ctx without activeTab (tests) always repaints.
     * @returns {void}
     */
    function repaintIfShown() {
        if (!ctx) { return; }
        if (typeof ctx.activeTab === 'function' && ctx.activeTab() !== WEATHER_TAB) { return; }
        ctx.render();
    }

    /**
     * The effective current-location seed: a fix this page acquired itself
     * (manual refresh re-reads the phone GPS, so the Current chip follows
     * the user around after the page has been open a while), else the seed
     * the phone injected at page open, else null. `gps` carries whether the
     * watch follows the phone's position (the injected seed's flag; a
     * page-acquired fix only exists because it did) — a manual watch
     * location is never swapped for the phone's.
     * @param {Object} userData Injected userData.
     * @returns {?{lat: number, lon: number, name: string, gps: boolean}} Seed or null.
     */
    function seedOf(userData) {
        var s = userData && userData.graphsSeed;
        var base = (!s || !isFinite(Number(s.lat)) || !isFinite(Number(s.lon)))
            ? null
            : { lat: Number(s.lat), lon: Number(s.lon), name: s.name || 'Current location', gps: s.gps === true };
        if (gpsSeed) {
            return { lat: gpsSeed.lat, lon: gpsSeed.lon, name: gpsSeed.name || (base && base.name) || 'Current location', gps: true };
        }
        return base;
    }

    /**
     * Hand the phone's stored copy (userData.weatherTabCache, injected at page
     * open) to the data module's cache when it is this provider and place
     * (within SAME_PLACE_KM) and from today — so every open after the day's
     * first shows it without a request. The page's own copy of a newer fetch
     * is never replaced (primeCache keeps the newer entry).
     * @param {string} provider Resolved graphs provider.
     * @param {{lat: number, lon: number}} loc Active location.
     * @param {Object} userData Injected userData.
     * @returns {void}
     */
    function primeFromPhone(provider, loc, userData) {
        var stored = userData && userData.weatherTabCache;
        var meta = stored && stored.meta;
        if (!meta || meta.provider !== provider) { return; }
        if (!model.sameLocalDay(Number(meta.fetchedAt), Date.now())) { return; }
        if (!(model.distanceKm(Number(meta.lat), Number(meta.lon), loc.lat, loc.lon) <= model.SAME_PLACE_KM)) { return; }
        data.primeCache(provider, loc.lat, loc.lon, stored);
    }

    /**
     * Kick (or reuse) the fetch for the active provider+location. Never
     * fetches twice for the same key; repaints through ctx when data lands.
     * Data from the phone's current day is served from the cache: within a page
     * open for every place, and across opens for the place the tab opens on
     * (primed from the phone's copy). Other places fetch once per page open. The
     * Refresh button and pull-to-refresh always go to the network.
     * @param {Object} state Live settings state.
     * @param {Object} userData Injected userData.
     * @returns {void}
     */
    function ensureFetch(state, userData) {
        var loc = model.activeLocation(state, seedOf(userData));
        if (!loc) { return; }
        var provider = model.resolveGraphsProvider(state);
        var key = provider + '|' + loc.lat.toFixed(3) + '|' + loc.lon.toFixed(3);
        // Same key: whatever the outcome was (ok, loading, error), don't fire
        // again from a render — errors retry only through the Retry action, or
        // this would XHR-loop (each failure repaints, each repaint refetches).
        if (fetchState.key === key && fetchState.status !== 'idle') { return; }
        if (inFlight === key) { return; }
        var isNewKey = fetchState.key !== key;
        inFlight = key;
        // Refetch keeps the frame: hold the previous view (dimmed by the
        // renderer) instead of flashing a skeleton.
        fetchState = { key: key, status: 'loading', data: fetchState.data, error: null, view: fetchState.view };
        var force = forceNext;
        forceNext = false;
        if (!force) { primeFromPhone(provider, loc, userData); }
        // A cache hit answers on the SAME tick, while this very call sits
        // inside an engine render — repainting then would re-enter render().
        // The synchronous flag skips it; the block reads the updated state
        // as it continues.
        var sync = true;
        data.fetchWeather(provider, loc.lat, loc.lon, state, function (result, err) {
            if (inFlight !== key) { return; }  // superseded by a newer pick
            inFlight = null;
            if (err && !isNewKey && fetchState.view) {
                // A refresh of the place already on screen failed: the charts
                // it was refreshing are still this key's, and still the best
                // there is — keep them and say the update failed. 'ok', not
                // 'idle': a same-key 'ok' never refetches from a render.
                // (A NEW key must not keep them: the held frame is another
                // place's charts.)
                fetchState = { key: key, status: 'ok', data: fetchState.data, error: null, view: fetchState.view, refreshError: err };
            } else if (err) {
                fetchState = { key: key, status: 'error', data: null, error: err, view: null };
            } else {
                var view = charts.prepareView(result, Date.now());
                fetchState = { key: key, status: view ? 'ok' : 'error', data: result, error: view ? null : 'empty', view: view };
                scrubIndex = null;
                // A new location starts on its own today; the strip follows
                // panDay by itself, so there is nothing else to reset.
                if (isNewKey) { panDay = 0; }
            }
            if (!sync) { repaintIfShown(); }
        }, force);
        sync = false;
    }

    /**
     * Options for the tab's provider select: Auto (resolving to the watch
     * provider when the page can fetch it, else Open-Meteo) + every provider
     * whose key, if any, is present.
     * @param {Object} state Live settings state.
     * @returns {Array<Array<string>>} [label, value] pairs.
     */
    function graphsProviderOptions(state) {
        // No Object.assign here: the page bundle carries no polyfills (they are
        // PKJS-side), so ancient Android WebViews would throw.
        var probe = {};
        for (var k in state) {
            if (Object.prototype.hasOwnProperty.call(state, k)) { probe[k] = state[k]; }
        }
        probe.graphsProvider = 'auto';
        var resolved = model.resolveGraphsProvider(probe);
        var label = 'Auto';
        var avail = model.availableProviders(state);
        for (var i = 0; i < avail.length; i += 1) {
            if (avail[i].id === resolved) { label = 'Auto (' + avail[i].label + ')'; }
        }
        var out = [[label, 'auto']];
        for (i = 0; i < avail.length; i += 1) {
            out.push([avail[i].label, avail[i].id]);
        }
        return out;
    }

    /**
     * The collapsed Provider card's header value: the label of the current
     * graphsProvider pick ("Auto (DWD)", "Open-Meteo", …). Falls back to the
     * Auto label when the stored pick is no longer offered (key removed).
     * @param {Object} state Live settings state.
     * @returns {string} Display label for the section header.
     */
    function graphsProviderHeader(state) {
        var opts = graphsProviderOptions(state);
        var v = (state && state.graphsProvider) || 'auto';
        for (var i = 0; i < opts.length; i += 1) {
            if (opts[i][1] === v) { return opts[i][0]; }
        }
        return opts[0][0];
    }

    // --- location chips ---------------------------------------------------------

    /**
     * The location chip row block: Current + up to three saved slots + Add,
     * with Edit/Remove links for the active saved slot.
     * @param {Object} state Live settings state.
     * @param {Object} env Env facts.
     * @param {Object} userData Injected userData.
     * @returns {string} HTML.
     */
    function weatherLocationsBlock(state, env, userData) {
        var seed = seedOf(userData);
        var active = model.activeLocation(state, seed);
        var activeKey = active ? active.key : 'current';
        var h = '<div class="wx-chips">';
        var chip = function (key, label, disabled) {
            return '<button type="button" class="wx-chip' + (key === activeKey ? ' on' : '') + '"'
                + (disabled ? ' disabled' : '')
                + ' data-action="wxSelectLocation" data-action-arg="' + key + '">' + charts.esc(label) + '</button>';
        };
        h += chip('current', seed ? seed.name : 'Current', !seed);
        var slotCount = 0;
        for (var i = 1; i <= 3; i += 1) {
            var slot = model.parseSlot(state[model.SLOT_KEYS[i - 1]]);
            if (!slot) { continue; }
            slotCount += 1;
            h += chip(String(i), slot.name, false);
        }
        if (slotCount < 3) {
            h += '<button type="button" class="wx-chip add" data-action="wxEditLocation" data-action-arg="new">+ Add</button>';
        }
        h += '</div>';
        if (activeKey !== 'current') {
            h += '<div class="wx-chip-tools">'
                + '<button type="button" data-action="wxEditLocation" data-action-arg="' + activeKey + '">Replace</button>'
                + '<button type="button" data-action="wxRemoveLocation" data-action-arg="' + activeKey + '">Remove</button>'
                + '</div>';
        }
        if (!seed && slotCount === 0) {
            h += '<div class="wx-hint">No location yet. The watch hasn’t fetched weather on this phone. Add a city to see its graphs.</div>';
        }
        return h;
    }

    // --- graphs block -------------------------------------------------------------

    /**
     * One panel wrapper: title, legend keys, chart body. No readout line
     * under the title — the floating tip is the value surface, and the
     * in-plot axes carry the scale.
     * @param {string} title Panel title.
     * @param {Array<Array<string>>} legend [label, color, kind('line'|'rect')] triples.
     * @param {string} body Chart viewport markup.
     * @returns {string} HTML.
     */
    function panelHtml(title, legend, body) {
        var h = '<div class="wx-panel">';
        h += '<div class="wx-panel-head"><span class="wx-panel-title">' + charts.esc(title) + '</span>';
        for (var i = 0; i < legend.length; i += 1) {
            var mark = legend[i][2] === 'rect'
                ? '<span class="wx-key-rect" style="background:' + legend[i][1] + '"></span>'
                : '<span class="wx-key-line" style="background:' + legend[i][1] + '"></span>';
            h += '<span class="wx-key">' + mark + charts.esc(legend[i][0]) + '</span>';
        }
        h += '</div>';
        return h + body + '</div>';
    }

    /**
     * The graphs block: fetch status, the 5-day selector strip, the shared
     * hour strip, and the five pannable panels.
     * @param {Object} state Live settings state.
     * @param {Object} env Env facts.
     * @param {Object} userData Injected userData.
     * @returns {string} HTML.
     */
    function weatherGraphsBlock(state, env, userData) {
        var seed = seedOf(userData);
        var loc = model.activeLocation(state, seed);
        if (!loc) { return ''; }
        // Tell the phone the tab is in use (a blob-only key; it arrives with the
        // next Save), so it keeps the day's data for the next opens
        // (weather-tab-cache.js tabInUse).
        state.weatherTabSeenAt = Date.now();
        ensureFetch(state, userData);
        var pal = charts.palette(pageTheme(state));
        // The tile highlight is interpolated in JS frame by frame while a
        // swipe is in flight, so the fade needs the very inks this render
        // used — not a palette re-resolved against a theme that may have
        // changed since.
        lastPal = pal;
        if (fetchState.status === 'loading' && !fetchState.view) {
            return '<div class="wx-status">Loading ' + charts.esc(loc.name) + '…</div>';
        }
        if (fetchState.status === 'error') {
            return '<div class="wx-status">Couldn’t load weather (' + charts.esc(fetchState.error || 'error') + ').'
                + ' <button type="button" class="wx-retry" data-action="wxRetryWeather">Retry</button></div>';
        }
        if (!fetchState.view) { return ''; }
        var refetching = fetchState.status === 'loading';
        var view = fetchState.view;
        var settings = state;
        if (panDay > view.days - 1) { panDay = view.days - 1; }
        var idx = scrubIndex === null ? dayAnchorIndex(view, panDay) : scrubIndex;
        var sunCalcLib = (typeof require !== 'undefined') ? require('../../theme/vendor-suncalc.js') : window.SunCalc;
        var vp = function (id, spec) { return charts.viewportHtml(id, spec, view, panDay); };
        var specs = {
            temp: charts.tempPanelSvg(view, settings, pal),
            wind: charts.windPanelSvg(view, settings, pal),
            hum: charts.humidityPanelSvg(view, settings, pal),
            press: charts.pressurePanelSvg(view, settings, pal)
        };
        // The specs' scale metadata is what paintScrub places dots, bars
        // and tips with; the render replaces the DOM, so drop the lit-bar
        // memory with it.
        panelMarks = { temp: specs.temp.marks, wind: specs.wind.marks, hum: specs.hum.marks, press: specs.press.marks };
        litBars = {};
        // The chip swaps hour icons by href while scrubbing; it has to
        // agree with the strip's night resolution, so stash the same
        // resolved ids the renderer uses.
        stripIcons = charts.stripIconIds(view, loc, sunCalcLib);
        var h = '';
        // The 5-day strip leads (the app's layout) and doubles as the day
        // selector for everything below it; only its TITLE stays behind
        // when the pinned block below takes off. The freshness of the data
        // rides on that title line: it is the first thing on the block, so
        // the reader learns how old ALL of it is before reading any of it.
        // Neither the location nor the provider is repeated here — the chip
        // row and the Provider card each already name theirs.
        var meta = fetchState.data && fetchState.data.meta;
        // A failed refresh keeps the charts it was refreshing; the note rides
        // beside the age (never inside #wx-age, whose ticker rewrites it).
        var refreshFailed = !refetching && Boolean(fetchState.refreshError);
        h += '<div class="wx-panel"><div class="wx-panel-head">'
            + '<span class="wx-panel-title">5-day forecast</span>'
            + '<span class="wx-fresh">'
            + (refreshFailed ? '<span class="wx-stale">Update failed</span>' : '')
            + '<span class="wx-age" id="wx-age">'
            + (refetching ? 'updating…' : (meta ? charts.agoText(meta.fetchedAt, Date.now()) : ''))
            + '</span>'
            // Manual refresh only: no timer refetches. Pull-to-refresh is the
            // touch path; this button is the visible (and mouse) affordance.
            + (refetching ? '' : '<button type="button" class="wx-refresh" data-action="wxRefreshWeather">Refresh</button>')
            + '</span></div></div>';
        // The pinned block: the day tiles AND the shared time axis (hour
        // ruler + condition icons + night shading + the highlighted hour's
        // chip) pin together below the tab bar while the panels scroll
        // (the card wrapper uses overflow:clip precisely so descendant
        // sticky survives; engines that only know overflow:hidden degrade
        // to normal scrolling).
        // Today is the FETCH's today (view.nowMs), the clock the panels, the
        // now line and the settled past were built on: a re-render past the
        // location's midnight without a refetch must not move the label onto
        // tile 1 while every chart still stands on day 0. The age line says
        // how old that frame is; Refresh moves all of it forward together.
        h += '<div class="wx-sticky">'
            + charts.dailyStripHtml(view.daily, settings, pal, view.offsetSec, view.nowMs, panDay, view.days)
            + vp('strip', charts.timeStripSvg(view, loc, pal, sunCalcLib, idx)) + '</div>';
        // The Measured|Forecast caption sits OUTSIDE the pinned block: the
        // pin ends at the hourly ticks, so the caption scrolls away with
        // the panels while still panning with the days.
        h += '<div class="wx-stripfoot">' + vp('foot', charts.timeFootSvg(view, pal)) + '</div>';
        h += panelHtml('Temperature & precipitation',
            [['Temp', pal.temp, 'line'], ['Rain', pal.water, 'rect']],
            vp('temp', specs.temp));
        // A panel title names the QUANTITY, never the unit: appended to the
        // heading it read as a label stuck onto it, and the values that need
        // a unit already carry one — the floating tip prints "12 km/h" and
        // "1012 hPa" per hour, in whatever unit the watch is set to. The
        // in-plot axes stay bare numbers, as they were beside a unit-bearing
        // title anyway.
        h += panelHtml('Wind & gusts',
            [['Wind', pal.water, 'line'], ['Gusts', pal.gust, 'line']],
            vp('wind', specs.wind));
        h += panelHtml('Humidity & dew point',
            [['Humidity', pal.water, 'rect'], ['Temp', pal.temp, 'line'], ['Dew point', pal.dew, 'line']],
            vp('hum', specs.hum));
        h += panelHtml('Pressure', [],
            vp('press', specs.press));
        if (sunCalcLib) {
            h += panelHtml('Sun & moon',
                [['Sun', pal.sun, 'line'], ['Moon', pal.moon, 'line']],
                vp('sun', charts.sunMoonPanelSvg(view, loc, pal, sunCalcLib)));
        }
        // The age line above is written once, here; from now on its own
        // ticker keeps it true. A refetch parks it — that render puts
        // "updating…" in the line, and an age for the data being replaced
        // has no business painting over the word.
        if (!refetching && meta) { startAgeTicker(meta.fetchedAt); } else { stopAgeTicker(); }
        // A render rebuilds the day strip at offset 0, so the row has to be
        // put back on the viewed day once the new DOM stands — its resting
        // offset is measured from the tiles, which do not exist yet while
        // this string is being built. Nothing user-owned is lost that way:
        // the row is no longer a scroll container, so where it sits is a
        // pure function of the viewed day.
        if (typeof document !== 'undefined' && typeof setTimeout !== 'undefined') {
            stripPending = true;
            afterRender(applyStripPan);
            // The rendered string parks the crosshair extras (dots, bars,
            // tip); if a scrub was active, put them back once the new DOM
            // stands.
            afterRender(repaintScrub);
        }
        // Refetch keeps the frame: the previous charts stay up, dimmed, while
        // the new location/provider loads — never a skeleton flash.
        return refetching ? '<div style="opacity:0.55">' + h + '</div>' : h;
    }

    /**
     * Keep the age beside the 5-day title telling the truth. Nothing on
     * this tab re-renders while it is used — swiping days and scrubbing
     * hours both write the DOM directly — so a label computed once at
     * render would still read "just now" forty minutes later, which is the
     * one claim it exists to make. A light ticker rewrites that single
     * node's text in place: no re-render, and emphatically no refetch, so
     * the tab's manual-only fetch discipline (and any keyed provider's
     * quota) is untouched.
     * @param {number} at When the shown data was fetched (epoch ms).
     * @returns {void}
     */
    function startAgeTicker(at) {
        stopAgeTicker();
        if (typeof document === 'undefined' || typeof setInterval !== 'function') { return; }
        ageTimer = setInterval(function () {
            var el = document.getElementById('wx-age');
            // The block is gone (another tab, an error, a refetch): the
            // ticker has nothing left to keep true.
            if (!el) { stopAgeTicker(); return; }
            var next = charts.agoText(at, Date.now());
            if (el.textContent !== next) { el.textContent = next; }
        }, AGE_TICK_MS);
    }

    /**
     * Stop the age ticker, if one is running.
     * @returns {void}
     */
    function stopAgeTicker() {
        if (ageTimer) { clearInterval(ageTimer); ageTimer = null; }
    }

    /**
     * Run a post-render fix-up in the frame the browser is ABOUT to paint,
     * not the one after it. A plain setTimeout(0) can land AFTER a paint,
     * and that paint showed the tile row parked at Today for one frame
     * before it jumped back to the viewed day (145 px on a 420 px phone).
     * requestAnimationFrame runs before the paint, so the row is already
     * where it belongs when the frame goes up; the timeout stays as the
     * fallback for WebViews without rAF and for a hidden page, where rAF
     * never fires at all. Both may run: applyStripPan clears stripPending
     * so the later call is a no-op, and repaintScrub only repaints from
     * state.
     * @param {function():void} fn The fix-up to run once the DOM stands.
     * @returns {void}
     */
    function afterRender(fn) {
        if (typeof requestAnimationFrame === 'function') { requestAnimationFrame(fn); }
        setTimeout(fn, 0);
    }

    /**
     * The theme the page renders: 'light', 'dark' or 'black' (the charts pick their
     * validated palette per surface, weather-tab-charts.js palette).
     * @param {Object} state Live settings state (configTheme).
     * @returns {string} The resolved theme.
     */
    function pageTheme(state) {
        var prefersLight = false;
        if (typeof window !== 'undefined' && window.matchMedia) {
            try {
                prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
            } catch (ex) { /* keep false */ }
        }
        // The engine owns theme resolution (applyTheme uses the same call);
        // reuse it so the chart palette tracks the page chrome exactly. The
        // fallback covers the first render (before onReady hands us ctx) and
        // the Node tests.
        if (ctx && ctx.schema && PConf.engine && PConf.engine.resolveTheme) {
            return PConf.engine.resolveTheme(ctx.schema, state, prefersLight);
        }
        var pick = state && state.configTheme;
        if (pick === 'light' || pick === 'dark' || pick === 'black') { return pick; }
        return prefersLight ? 'light' : 'dark';
    }

    // --- overlay: city search ------------------------------------------------------

    // The tab's stylesheet strings live in weather-tab-css.js; injected
    // below in the onReady hook.
    var css = (typeof require !== 'undefined')
        ? require('./weather-tab-css.js') : window.WeatherTabCss;

    // The pointer mechanics (pan gesture, tap-to-scrub handoff,
    // pull-to-refresh) live in weather-tab-interact.js; the wire() call at
    // the bottom hands it this tab's state hooks.
    var interact = (typeof require !== 'undefined')
        ? require('./weather-tab-interact.js') : window.WeatherTabInteract;

    /**
     * Land the viewport on a day: apply the pan, re-mark the tiles, and —
     * only when the day actually changed — re-anchor the crosshair chip and
     * center the day strip (a same-day spring-back must not touch either).
     * Shared by the pan gesture's snap and the day-tile tap.
     * @param {number} d Target day (already clamped by the caller); rounded
     *   here, because panDay is a WHOLE day by contract.
     * @returns {void}
     */
    function commitDay(d) {
        var view = fetchState.view;
        var days = view ? view.days : 1;
        var before = panDay;
        // panDay is the source of truth for four things that test it with
        // === : the tiles' .sel class, the rendered strip's selected tile,
        // the hour a tap resolves to, and the day the panels rest on. A
        // fraction reaching it silently fails all four at once — no tile
        // matches, so the whole row loses its border — and the fraction
        // can be tiny enough that the page still looks landed. The callers
        // hand over a whole day; this is the invariant stated where it is
        // relied on rather than only where it is produced.
        panDay = Math.round(d);
        interact.setPan(interact.panPct(d, days), true);
        syncDayCards();
        // The strip finishes the hand-over the drag started — on the same
        // eased curve the panels just took, whether this is a new day or a
        // spring-back to the one already shown.
        panStrip(d, true);
        if (d !== before) {
            restScrub();
        } else {
            // Spring-back to the same day: the crosshair survives, so the
            // tips that rode the drag have to land back on their values —
            // on the same eased curve setPan just gave the panels.
            panTips(d, true);
        }
    }

    /**
     * Open the city-search overlay targeting a slot (1..3); one at a time.
     * @param {number} slotIndex Slot to write.
     * @returns {void}
     */
    function openOverlay(slotIndex) {
        if (typeof document === 'undefined' || closeSearch) { return; }
        var el = document.createElement('dialog');
        el.id = 'wxloc';
        el.className = 'ui-win';
        el.innerHTML = '<div class="hd"><b id="wxloc-ttl">Add location</b><button type="button" id="wxloc-cancel">Cancel</button></div>'
            + '<div class="bd"><input id="wxloc-q" type="text" placeholder="Search city…" autocomplete="off">'
            + '<div class="res" id="wxloc-res"><div class="note">Type at least two letters.</div></div></div>';
        document.body.appendChild(el);
        var input = document.getElementById('wxloc-q');
        var res = document.getElementById('wxloc-res');
        var timer = null;
        var closeOverlay = function () {
            closeSearch = null;
            // A search typed just before it closed goes out no more.
            if (timer) { clearTimeout(timer); timer = null; }
            focus.close(el, function () {
                if (el.parentNode) { el.parentNode.removeChild(el); }
                backSteps.sync();
            });
        };
        closeSearch = closeOverlay;
        focus.open(el, 'wxloc-ttl', closeOverlay);
        backSteps.sync();
        document.getElementById('wxloc-cancel').onclick = closeOverlay;
        var renderResults = function (list, err) {
            if (err) {
                res.innerHTML = '<div class="note">Search failed (' + charts.esc(err) + '). Check your connection.</div>';
                return;
            }
            if (!list.length) {
                res.innerHTML = '<div class="note">No matches.</div>';
                return;
            }
            var h = '';
            for (var i = 0; i < list.length; i += 1) {
                var c = list[i];
                var sub = [c.admin, c.country].join(c.admin && c.country ? ' · ' : '');
                h += '<button type="button" data-i="' + i + '">' + charts.esc(c.name)
                    + '<small>' + charts.esc(sub) + '</small></button>';
            }
            res.innerHTML = h;
            var buttons = res.getElementsByTagName('button');
            var pick = function (c) {
                return function () {
                    if (ctx) {
                        ctx.set(model.SLOT_KEYS[slotIndex - 1], model.serializeSlot({
                            name: c.name, lat: c.lat, lon: c.lon, country: c.country
                        }));
                        ctx.set('graphsLocation', String(slotIndex));
                    }
                    closeOverlay();
                    fetchState.key = null;   // force a refetch for the new pick
                    if (ctx) { ctx.render(); }
                    // The third place takes + Add away: on to the place just added.
                    if (!focus.focused()) { focus.quiet(document.querySelector('.wx-chip.on')); }
                };
            };
            for (i = 0; i < buttons.length; i += 1) {
                buttons[i].onclick = pick(list[Number(buttons[i].getAttribute('data-i'))]);
            }
        };
        input.oninput = function () {
            var q = input.value;
            if (timer) { clearTimeout(timer); }
            if (!q || q.length < 2) {
                res.innerHTML = '<div class="note">Type at least two letters.</div>';
                return;
            }
            timer = setTimeout(function () {
                res.innerHTML = '<div class="note">Searching…</div>';
                data.geocodeSearch(q, function (list, err) {
                    if (input.value !== q) { return; }
                    renderResults(list || [], err);
                });
            }, 350);
        };
        try { input.focus(); } catch (ex) { /* some webviews refuse */ }
    }

    /**
     * The first empty slot index, or null when all three are taken.
     * @param {Object} S Live settings state.
     * @returns {?number} 1..3 or null.
     */
    function firstFreeSlot(S) {
        for (var i = 0; i < model.SLOT_KEYS.length; i += 1) {
            if (!model.parseSlot(S[model.SLOT_KEYS[i]])) { return i + 1; }
        }
        return null;
    }

    /**
     * Straight-line distance between two coordinates (the model's shared
     * distanceKm) — plenty at the "did the phone leave town?" scale this gates.
     * @param {number} aLat First latitude.
     * @param {number} aLon First longitude.
     * @param {number} bLat Second latitude.
     * @param {number} bLon Second longitude.
     * @returns {number} Kilometres.
     */
    function moveKm(aLat, aLon, bLat, bLon) {
        return model.distanceKm(aLat, aLon, bLat, bLon);
    }

    // Beyond this, the seed's city name is presumed stale along with its coords.
    var NAME_STALE_KM = 2;
    var GENERIC_NAME = 'Current location';
    var revFor = null;   // the gpsSeed a city lookup is in flight for

    /**
     * One in-flight city lookup for an adopted fix (the phone side's own
     * ArcGIS endpoint): relabels the Current chip in place when it answers.
     * The seed's OBJECT IDENTITY is the token — a later far move replaces
     * the object, so a stale answer can never label the wrong place, while
     * same-place refreshes keep the object and the pending answer still
     * lands.
     * @param {{lat: number, lon: number, name: string}} seed The gpsSeed to label.
     * @returns {void}
     */
    function requestCityName(seed) {
        revFor = seed;
        data.reverseGeocode(seed.lat, seed.lon, function (city) {
            if (revFor === seed) { revFor = null; }
            if (city && gpsSeed === seed) {
                seed.name = city;
                repaintIfShown();
            }
        });
    }

    /**
     * Adopt a fresh device fix as the Current seed — but only a REAL move
     * (beyond NAME_STALE_KM). Metres of GPS jitter neither move the seed nor
     * rename it: keeping the previous coordinates keeps the fetch key stable
     * (the refetch stays same-key, so the viewed day survives a stationary
     * refresh) and pins the staleness baseline to the last adopted position
     * instead of letting it creep fix by fix. A far move resets the name to
     * the generic label and asks the reverse geocoder for the city; if that
     * one lookup failed, the next same-place refresh retries it — the
     * placeholder never sticks for the whole page session.
     * @param {{lat: number, lon: number}} fix Device coordinates.
     * @returns {void}
     */
    function applyGpsFix(fix) {
        var prev = seedOf(ctx && ctx.USERDATA);
        if (prev && moveKm(prev.lat, prev.lon, fix.lat, fix.lon) <= NAME_STALE_KM) {
            if (gpsSeed && gpsSeed.name === GENERIC_NAME && revFor !== gpsSeed) {
                requestCityName(gpsSeed);
            }
            return;
        }
        gpsSeed = { lat: fix.lat, lon: fix.lon, name: GENERIC_NAME };
        requestCityName(gpsSeed);
    }

    /**
     * Force a refetch of the CURRENT provider+location. Manual only — this
     * tab never refetches on a timer; data updates the first time a place is
     * shown on a new day or in a new page open (the place the tab opens on is
     * served across opens from the phone's copy), and through this (the Refresh
     * button beside the 5-day title, and pull-to-refresh). Keeps fetchState.key and .view, so
     * ensureFetch refires for the same key and the charts stay up (dimmed)
     * on the day the user was viewing. That fetch bypasses the page cache
     * rather than clearing it: a refresh that fails (offline) keeps the
     * charts on screen with an "Update failed" note, and the other saved
     * locations stay served from their cached data either way.
     *
     * When the Current chip is the active location AND the watch follows the
     * phone's GPS (the seed's `gps` flag), the refresh first re-reads the
     * phone's GPS so the charts follow the user, not the fix from page open:
     * fetchState holds 'loading' (dimmed charts, ensureFetch off) until the
     * fix answers — one fetch, at the right place — then goes idle so the
     * next render fetches. Every failure shape (no API, denied, timeout)
     * degrades to a plain refresh of the previous coordinates. A manual
     * watch location is the Current chip's place whatever the phone's
     * position, so it refreshes in place like a saved slot.
     * @returns {boolean} True when a refetch was kicked off (re-render due).
     */
    function refreshWeather() {
        if (fetchState.status === 'loading') { return false; }
        forceNext = true;
        var seed = ctx ? seedOf(ctx.USERDATA) : null;
        var active = ctx && ctx.S ? model.activeLocation(ctx.S, seed) : null;
        if (active && active.key === 'current' && seed && seed.gps) {
            fetchState.status = 'loading';
            data.getGpsFix(function (fix) {
                if (fix) { applyGpsFix(fix); }
                // Release only the hold WE placed: a pick switched mid-wait
                // already has its own fetch in flight — leave it alone.
                if (!inFlight && fetchState.status === 'loading') { fetchState.status = 'idle'; }
                repaintIfShown();
            });
        } else {
            fetchState.status = 'idle';
        }
        return true;
    }



    /**
     * The anchor index a freshly shown day rests on: "now" while today is
     * in the viewport, that day's noon otherwise.
     * @param {Object} view Prepared view.
     * @param {number} day Day index in the viewport.
     * @returns {number} Hour index into the view arrays.
     */
    function dayAnchorIndex(view, day) {
        var i = (view.nowIndex >= day * 24 && view.nowIndex < (day + 1) * 24)
            ? view.nowIndex : day * 24 + 12;
        if (i > view.times.length - 1) { i = view.times.length - 1; }
        return i;
    }

    /**
     * Place a filled value tip horizontally for its hour at a (possibly
     * fractional) day offset, and HIDE it once that hour has left the
     * visible day window. A swipe must not leave the overlay floating
     * over a value the viewport no longer shows — so the tip rides its
     * value out of frame and goes with it. Only the horizontal half
     * moves with a pan; paintScrub owns the vertical anchor.
     * @param {Element} tip The tip element (already filled).
     * @param {number} i Hour index the tip describes.
     * @param {number} dayOff Day offset — fractional while a drag is live.
     * @returns {void}
     */
    function placeTipX(tip, i, dayOff) {
        var view = fetchState.view;
        if (!view) { return; }
        var boxEl = tip.parentNode;
        var vw = boxEl && boxEl.clientWidth;
        var crossPx = (charts.xAt(view, i) - dayOff * charts.DAY_W) / charts.DAY_W * (vw || 0);
        // Half a pixel of slack at both edges: mid-drag (panTips) the day
        // offset is fractional, and an hour on a seam can compute a hair
        // outside it. It is still on screen; hiding it would flicker its
        // tip as the finger crosses.
        if (vw && (crossPx < -0.5 || crossPx > vw + 0.5)) {
            tip.style.display = 'none';
            return;
        }
        tip.style.display = 'block';
        if (crossPx < 0) { crossPx = 0; }
        if (vw && crossPx > vw) { crossPx = vw; }
        var left = crossPx;
        var half = tip.offsetWidth / 2 + 4;
        if (vw) {
            if (left < half) { left = half; }
            if (left > vw - half) { left = vw - half; }
        }
        tip.style.left = vw ? Math.round(left) + 'px' : '50%';
    }

    /**
     * Put a tip on (or off) the pan's settle curve, so a release carries it
     * at exactly the speed of the values it floats over. The curve is the
     * one the release ARMED, not a constant: a carrying settle and a
     * spring-back last different lengths, and a tip on the wrong one
     * arrives over a value that is still moving.
     * @param {Element} tip The tip element.
     * @param {boolean} on Whether its next move rides the settle.
     * @returns {void}
     */
    function easeTip(tip, on) {
        var css = on ? 'left ' + interact.settleCss() : '';
        tip.style.webkitTransition = css;
        tip.style.transition = css;
    }

    /**
     * Carry every live value tip along with a pan: each rides its own hour
     * and vanishes the moment that hour scrolls out of the viewport.
     * Called per drag frame with the gesture's fractional day, and on
     * release with the day it settles on.
     *
     * A release moves the panels through the settle the gesture armed, so
     * the tips are moved through the same one — they would otherwise arrive
     * at their resting x at a different moment than the values they float
     * over. A tip that has already gone off-viewport with its value waits
     * the settle out instead: showing it now would park it over a value
     * that has not arrived, and it is already invisible, so nothing
     * flickers.
     * @param {number} dayOff Day offset — fractional mid-drag.
     * @param {boolean} animated True when the pan is easing home.
     * @returns {void}
     */
    function panTips(dayOff, animated) {
        if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
        if (scrubIndex === null || !fetchState.view) { return; }
        if (typeof document === 'undefined' || !document.getElementById) { return; }
        var waiting = [];
        for (var k = 0; k < PANEL_IDS.length; k += 1) {
            var tip = document.getElementById('wx-tip-' + PANEL_IDS[k]);
            if (!tip || !tip.innerHTML) { continue; }
            if (animated && tip.style.display === 'none') {
                waiting.push(tip);
                continue;
            }
            easeTip(tip, Boolean(animated));
            placeTipX(tip, scrubIndex, dayOff);
        }
        if (waiting.length) {
            var at = scrubIndex;
            var restore = function () {
                // A fresh scrub while the pan eased owns the tips now —
                // paintScrub has already placed them.
                if (scrubIndex !== at) { return; }
                for (var w = 0; w < waiting.length; w += 1) {
                    easeTip(waiting[w], false);
                    placeTipX(waiting[w], at, dayOff);
                }
            };
            // Waited out on the ARMED curve, not a constant: a carrying
            // settle and a spring-back are different lengths, and a tip
            // that comes back early parks over a value still in flight.
            settleTimer = setTimeout(function () {
                settleTimer = null;
                restore();
            }, interact.settleMs());
        }
    }

    /**
     * Put a bar back to its resting look: the panel's own dim, and no
     * border. Both halves have to come off together — a bar left outlined
     * at dim opacity reads as a second selection.
     * @param {?Element} el The bar rect, or null when it is not drawn.
     * @param {Object} bar The panel's marks.bar.
     * @returns {void}
     */
    function dimBar(el, bar) {
        if (!el) { return; }
        el.setAttribute('opacity', bar.dim);
        el.setAttribute('stroke', 'none');
    }

    /**
     * Paint the shared crosshair state at one hour by direct DOM writes (no
     * re-render): every panel's guideline, a highlight dot on every line
     * series (at the same y its path used — the scale comes from the
     * panel's marks), the touched hour's bar lit, the floating value tip,
     * and the hour strip's chip (moved to the hour, relabeled, its icon
     * swapped to that hour's own glyph). `active` false is the parked
     * state: guides, dots, lit bars and tips withdraw; the chip rests on
     * the anchor hour.
     * @param {number} i Hour index into the view.
     * @param {boolean} active True while a crosshair scrub is showing.
     * @returns {void}
     */
    function paintScrub(i, active) {
        var view = fetchState.view;
        if (!view || !ctx || typeof document === 'undefined' || !document.getElementById) { return; }
        if (i < 0) { i = 0; }
        if (i > view.times.length - 1) { i = view.times.length - 1; }
        var x = charts.xAt(view, i);
        // On the current hour the crosshair stands down. Both marks live on
        // that hour's tick now, and the crosshair — drawn last, and the
        // muted one — would cover the now line and leave the strongest
        // statement on the page looking like the weakest. Everything else
        // the scrub does still happens: the dots, the lit bar, the tip and
        // the chip all land on the hour; it is only the line that yields,
        // because there is already a line there saying more.
        var drawLine = active && i !== view.nowIndex;
        for (var k = 0; k < PANEL_IDS.length; k += 1) {
            var id = PANEL_IDS[k];
            var line = document.getElementById('wx-scrub-' + id);
            if (line) {
                line.setAttribute('x1', drawLine ? x : -10);
                line.setAttribute('x2', drawLine ? x : -10);
            }
            var marks = panelMarks && panelMarks[id];
            if (!marks) { continue; }
            for (var m = 0; m < marks.lines.length; m += 1) {
                var ln = marks.lines[m];
                var dot = document.getElementById('wx-dot-' + id + '-' + ln.key);
                if (!dot) { continue; }
                var v = ln.vals[i];
                if (active && v !== null && v !== undefined && ln.max > ln.min) {
                    dot.setAttribute('cx', x);
                    dot.setAttribute('cy',
                        (marks.bottom - (v - ln.min) / (ln.max - ln.min) * (marks.bottom - marks.top)).toFixed(1));
                } else {
                    dot.setAttribute('cx', -10);
                    dot.setAttribute('cy', -10);
                }
            }
            if (marks.bar) {
                if (litBars[id] !== undefined && litBars[id] !== null && litBars[id] !== i) {
                    dimBar(document.getElementById(marks.bar.prefix + '-' + litBars[id]), marks.bar);
                    litBars[id] = null;
                }
                if (active) {
                    var bar = document.getElementById(marks.bar.prefix + '-' + i);
                    if (bar) {
                        // Outlined, not merely brightened: a wet hour can be
                        // one unit tall, and at that height a change of
                        // opacity is nothing to see. The border draws round
                        // the whole span the hour occupies.
                        bar.setAttribute('opacity', 1);
                        bar.setAttribute('stroke', marks.bar.lit);
                        litBars[id] = i;
                    }
                } else if (litBars[id] === i) {
                    dimBar(document.getElementById(marks.bar.prefix + '-' + i), marks.bar);
                    litBars[id] = null;
                }
            }
            var tip = document.getElementById('wx-tip-' + id);
            if (tip) {
                var html = active ? charts.tipHtml(id, view, i, ctx.S) : '';
                if (html) {
                    // Fill and show first, THEN measure: the placement
                    // below needs the tip's real rendered size.
                    tip.innerHTML = html;
                    tip.style.display = 'block';
                    // The tip lives in the panel's .wx-bleed — the same
                    // box as the viewport, but unclipped — so a negative
                    // top simply hangs above the plot.
                    var boxEl = tip.parentNode;
                    var vh = boxEl && boxEl.clientHeight;
                    // ALWAYS just above the hour's topmost mark — the
                    // highest dot or bar top (viewBox units → px via the
                    // panel height the marks carry). Near the plot top
                    // the tip overflows the graph upward, over the title
                    // row — allowed by design: it beats dodging sideways
                    // or below, where it read as detached from the value.
                    var topSvg = null;
                    for (var t = 0; t < marks.lines.length; t += 1) {
                        var lt = marks.lines[t];
                        var lv = lt.vals[i];
                        if (lv !== null && lv !== undefined && lt.max > lt.min) {
                            var cy = marks.bottom - (lv - lt.min) / (lt.max - lt.min) * (marks.bottom - marks.top);
                            if (topSvg === null || cy < topSvg) { topSvg = cy; }
                        }
                    }
                    var barTop = (marks.bar && marks.bar.tops
                        && marks.bar.tops[i] !== null && marks.bar.tops[i] !== undefined)
                        ? marks.bar.tops[i] : null;
                    if (barTop !== null && (topSvg === null || barTop < topSvg)) {
                        topSvg = barTop;
                    }
                    var topPx = 4;
                    if (vh && topSvg !== null && marks.H) {
                        topPx = Math.round(topSvg / marks.H * vh - tip.offsetHeight - 8);
                    }
                    tip.style.top = topPx + 'px';
                    // The horizontal half rides the pan, so it lives in
                    // its own function — this resting call and every drag
                    // frame place the tip the same way. A scrub lands at
                    // once: a settle curve left on the tip by an earlier pan
                    // would drag its jump out over that curve's duration.
                    easeTip(tip, false);
                    placeTipX(tip, i, panDay);
                } else {
                    tip.style.display = 'none';
                    // Clear the markup too: a filled tip is exactly a LIVE
                    // tip, which is what panTips reads to tell which ones
                    // to carry along with a drag.
                    tip.innerHTML = '';
                }
            }
        }
        // The chip IS the selection — a dark box with a white border round
        // one hour. At rest nothing is selected, so the only hour that still
        // earns it is NOW, and only one day has a now. Parked on every other
        // day it sat on an arbitrary noon and read as a selection nobody had
        // made: swipe away from an hour you picked and the highlight seemed
        // to follow you onto the next day. It is still POSITIONED while
        // hidden, so it is already in place if a scrub brings it back.
        var showChip = active || i === view.nowIndex;
        var chip = document.getElementById('wx-strip-hi');
        if (chip) {
            // The chip takes the renderer's clamped x (nudged off the day
            // seams), not the crosshair's raw x.
            chip.setAttribute('transform', 'translate(' + charts.stripChipX(view, i) + ' 0)');
            chip.setAttribute('display', showChip ? 'inline' : 'none');
        }
        var tick = document.getElementById('wx-strip-hi-tick');
        if (tick) {
            // The ruler tick under the chip stays on the (near-)true hour
            // x — the renderer's seam nudge, not the chip's wide clamp.
            var tx = charts.stripTickX(view, i);
            tick.setAttribute('x1', tx);
            tick.setAttribute('x2', tx);
            tick.setAttribute('display', showChip ? 'inline' : 'none');
        }
        var chipText = document.getElementById('wx-strip-hi-text');
        if (chipText) {
            var hh = model.localHour(view.times[i], view.offsetSec);
            chipText.textContent = (hh < 10 ? '0' + hh : String(hh)) + ':00';
        }
        var chipIcon = document.getElementById('wx-strip-hi-icon');
        if (chipIcon) {
            // Both href flavors, like the renderer (old WebViews read
            // xlink). The night-resolved id from the render, so a 2am
            // scrub wears the moon like the strip does; a data-less hour
            // gets the renderer's blank placeholder — never the previous
            // hour's stale glyph.
            var icId = stripIcons ? stripIcons[i] : view.icon[i];
            var ref = icId ? '#wxi-h' + icId : '#wxi-hnone';
            chipIcon.setAttribute('href', ref);
            try {
                chipIcon.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', ref);
            } catch (ex) { /* pre-namespace DOM: href alone has to do */ }
        }
    }

    /**
     * Re-establish the crosshair paint after a render replaced the DOM
     * (the rendered string parks all the crosshair extras).
     * @returns {void}
     */
    function repaintScrub() {
        var view = fetchState.view;
        if (!view) { return; }
        paintScrub(scrubIndex === null ? dayAnchorIndex(view, panDay) : scrubIndex, scrubIndex !== null);
    }

    /**
     * Drop the crosshair and put the strip back to its unselected rest —
     * direct DOM, like the pan itself. Two things ask for it: a day change,
     * because the selected hour belonged to the day being left, and a second
     * tap on the hour already selected.
     * @returns {void}
     */
    function restScrub() {
        scrubIndex = null;
        var view = fetchState.view;
        if (!view) { return; }
        paintScrub(dayAnchorIndex(view, panDay), false);
    }

    /**
     * Move the day strip with the pan and hand its highlight over: the row
     * travels its own equal step per day while the panels travel a whole
     * viewport, and each tile's border and weekday name carry the weight of
     * how much of the viewport its day owns. Mid-drag that is a live fade —
     * the day being swiped TO colours up exactly as fast as the one being
     * left lets go; on release both finish on the settle curve.
     * @param {number} f Day — fractional mid-drag, whole once landed.
     * @param {boolean} animated True when the pan is easing home.
     * @returns {void}
     */
    function panStrip(f, animated) {
        var view = fetchState.view;
        interact.setDayStrip(f, view ? view.days : 1, animated);
        fadeDayCards(f, animated);
    }

    /**
     * Paint the tiles' highlight at a fractional day.
     *
     * The inline inks are the DRAG's: at rest the .sel class owns the
     * colours, so an eased call clears them once the settle is over and
     * lands on exactly the same values the stylesheet would have drawn.
     * @param {number} f Day — fractional mid-drag, whole once landed.
     * @param {boolean} animated True when the pan is easing home.
     * @returns {void}
     */
    function fadeDayCards(f, animated) {
        if (typeof document === 'undefined' || !document.querySelectorAll) { return; }
        var pal = lastPal || charts.palette('dark');
        var tiles = document.querySelectorAll('.wx-day');
        if (tileTimer) { clearTimeout(tileTimer); tileTimer = null; }
        for (var i = 0; i < tiles.length; i += 1) {
            var el = tiles[i];
            // A triangular weight: 1 when this tile's day fills the
            // viewport, 0 once a whole day away — so the pair the drag sits
            // between always sums to 1 and the hand-over never dips or
            // doubles. Tiles past the timeline's end can't be landed on.
            // The day comes off the tile's own action arg, the same place
            // syncDayCards reads it, so the fade and the .sel class can
            // never disagree about which tile is which day.
            var w = 1 - Math.abs(Number(el.getAttribute('data-action-arg')) - f);
            if (w < 0 || el.disabled) { w = 0; }
            // Named rather than left empty: an empty string falls back to
            // the stylesheet's DEFAULT settle, and the release may have
            // armed a longer or shorter one — the colours would then finish
            // at a different moment than the row they are painted on.
            // 'none' is what makes a drag frame track the finger instead of
            // chasing it.
            el.style.webkitTransition = animated ? 'border-color ' + interact.settleCss() : 'none';
            el.style.transition = animated ? 'border-color ' + interact.settleCss() : 'none';
            el.style.borderColor = charts.fadeInk(pal.link, w);
            var nm = el.querySelector ? el.querySelector('.wx-day-name') : null;
            if (nm) {
                nm.style.webkitTransition = animated ? 'color ' + interact.settleCss() : 'none';
                nm.style.transition = animated ? 'color ' + interact.settleCss() : 'none';
                nm.style.color = charts.mixInk(pal.ink, pal.linkOn, w);
            }
        }
        if (animated) { tileTimer = setTimeout(clearTileInk, interact.settleMs()); }
    }

    /**
     * Drop the inline highlight once a settle has run, handing the tiles
     * back to the .sel rule they now agree with.
     * @returns {void}
     */
    function clearTileInk() {
        tileTimer = null;
        if (typeof document === 'undefined' || !document.querySelectorAll) { return; }
        var tiles = document.querySelectorAll('.wx-day');
        for (var i = 0; i < tiles.length; i += 1) {
            tiles[i].style.borderColor = '';
            tiles[i].style.webkitTransition = '';
            tiles[i].style.transition = '';
            var nm = tiles[i].querySelector ? tiles[i].querySelector('.wx-day-name') : null;
            if (nm) { nm.style.color = ''; nm.style.webkitTransition = ''; nm.style.transition = ''; }
        }
    }

    /**
     * Put the rebuilt strip back under the viewed day after a render (the
     * engine replaces #scroll.innerHTML wholesale, which leaves the row at
     * offset 0 with the .sel class already correct).
     * @returns {void}
     */
    function applyStripPan() {
        if (!stripPending) { return; }   // a queued duplicate already ran
        stripPending = false;
        var view = fetchState.view;
        interact.setDayStrip(panDay, view ? view.days : 1, false);
    }

    /**
     * Re-mark the day tiles after a pan (direct DOM — no re-render).
     * @returns {void}
     */
    function syncDayCards() {
        if (typeof document === 'undefined' || !document.querySelectorAll) { return; }
        var tiles = document.querySelectorAll('.wx-day');
        for (var i = 0; i < tiles.length; i += 1) {
            var el = tiles[i];
            var on = Number(el.getAttribute('data-action-arg')) === panDay && !el.disabled;
            var name = ' ' + el.className + ' ';
            var has = name.indexOf(' sel ') !== -1;
            if (on && !has) { el.className = el.className + ' sel'; }
            if (!on && has) { el.className = name.replace(' sel ', ' ').replace(/^\s+|\s+$/g, ''); }
        }
    }


    /**
     * The clipping viewport an in-panel element rides in — the one thing in
     * the chain that holds still when the day changes.
     * @param {?Element} el Element inside a panel.
     * @returns {?Element} Its [data-wxvp] ancestor, or null.
     */
    function viewportOf(el) {
        var n = el;
        for (var k = 0; n && k < 4; k += 1) {
            if (n.getAttribute && n.getAttribute('data-wxvp')) { return n; }
            n = n.parentNode;
        }
        return null;
    }

    /**
     * Move the shared crosshair to the tapped hour and repaint every
     * panel's scrub state (guideline, dots, lit bar, value tip, strip
     * chip) by direct DOM writes — no re-render. The in-plot axes carry
     * the scale, so the charts stay readable without a scrub.
     *
     * Measured against the VIEWPORT, never the wide svg inside it. The wide
     * one is the element that pans, so while a day change is settling its
     * box is wherever the curve has got to — but panDay was committed at
     * release, and everything the paint then does (placeTipX, the strip
     * chip) is in panDay's frame. Reading the moving box answers a question
     * nobody asked — which hour was under the finger of a page halfway to
     * somewhere else — and the answer is a whole day out: the crosshair
     * landed off-screen and the tip hid itself, so the tap looked like it
     * had done nothing. The viewport holds still, and one day fits it
     * exactly.
     * @param {Element} svg The panel SVG under the pointer (the WIDE one).
     * @param {number} clientX Pointer x.
     * @returns {void}
     */
    function scrubTo(svg, clientX) {
        var view = fetchState.view;
        if (!view || !ctx) { return; }
        var vp = viewportOf(svg);
        if (!vp) { return; }
        var rect = vp.getBoundingClientRect();
        if (!rect.width) { return; }
        var into = (clientX - rect.left) / rect.width;
        // Only a tap lands here (a drag pans or scrolls instead), and a
        // tap is read where the finger LIFTS, which may be a few px past
        // the viewport it pressed in. It still means this screen: floored,
        // a lift past the right edge would name the next day's midnight
        // (its chip and bar a whole viewport away, its tip on the seam),
        // and one past the left edge the day before's 23:00. So it is held
        // to this day's 24 hours.
        if (into < 0) { into = 0; }
        if (into >= 1) { into = 1 - 0.5 / 24; }
        var vx = panDay * charts.DAY_W + into * charts.DAY_W;
        // The hour whose BAR the finger is on, not the tick it is nearest.
        // A bar fills the span that STARTS at its own tick (see
        // charts.barX), so the span between tick 15 and tick 16 is hour 15 —
        // the tick the finger has just cleared. Rounding to the nearest tick
        // lights a bar the finger is not on half the time.
        var i = Math.floor(vx / charts.HOUR_W);
        if (i < 0) { i = 0; }
        if (i > view.times.length - 1) { i = view.times.length - 1; }
        // Tapping the hour that is already selected puts it down again.
        // Without it there is no way back to the unselected page short of
        // swiping to another day and back: every tap was a select and the
        // crosshair, once raised, stayed up.
        if (scrubIndex === i) {
            restScrub();
            return;
        }
        scrubIndex = i;
        paintScrub(i, true);
    }



    // --- registrations ------------------------------------------------------------

    if (PConf.blocks && PConf.blocks.register) {
        PConf.blocks.register('weatherLocations', weatherLocationsBlock);
        PConf.blocks.register('weatherGraphs', weatherGraphsBlock);
    }

    if (PConf.optionsResolvers && PConf.optionsResolvers.register) {
        PConf.optionsResolvers.register('graphsProviderOptions', function (S) {
            return graphsProviderOptions(S);
        });
    }

    if (PConf.displayResolvers && PConf.displayResolvers.register) {
        PConf.displayResolvers.register('graphsProviderHeader', function (S) {
            return graphsProviderHeader(S);
        });
    }

    // The phone's Back closes the city search, as its Cancel does.
    backSteps.add({
        /** @returns {number} 1 while the city search is up, else 0. */
        depth: function () { return closeSearch ? 1 : 0; },
        /** @returns {void} */
        close: function () { closeSearch(); }
    });

    if (PConf.actions) {
        PConf.actions.wxSelectLocation = function (arg, S) {
            S.graphsLocation = String(arg);
            scrubIndex = null;
            return true;
        };
        PConf.actions.wxEditLocation = function (arg, S) {
            var slot = arg === 'new' ? firstFreeSlot(S) : parseInt(arg, 10);
            if (!slot) { return false; }
            openOverlay(slot);
            return false;
        };
        PConf.actions.wxRemoveLocation = function (arg, S) {
            var idx = parseInt(arg, 10);
            if (!(idx >= 1 && idx <= 3)) { return false; }
            S[model.SLOT_KEYS[idx - 1]] = '';
            if (S.graphsLocation === String(idx)) { S.graphsLocation = 'current'; }
            fetchState.key = null;
            return true;
        };
        PConf.actions.wxShowDay = function (arg) {
            var view = fetchState.view;
            if (!view) { return false; }
            // A drag across the tiles ends over one of them, and the click
            // that follows the release is that pan's tail — honouring it
            // would jump to whatever day the finger happened to lift over.
            if (interact.tapSuppressed()) { return false; }
            var d = parseInt(arg, 10);
            if (!(d >= 0)) { return false; }
            if (d > view.days - 1) { d = view.days - 1; }
            // A tap has no speed behind it, so it starts from a standstill
            // rather than on whatever curve the last swipe left armed — but
            // it does have a DISTANCE, and three days away is not the same
            // journey as the day next door.
            interact.armJump(panDay, d);
            commitDay(d);
            return false;
        };
        PConf.actions.wxRetryWeather = function () {
            data.clearCache();
            fetchState = { key: null, status: 'idle', data: null, error: null, view: null };
            return true;
        };
        PConf.actions.wxRefreshWeather = function () {
            return refreshWeather();
        };
    }

    if (PConf.hooks && PConf.hooks.onReady) {
        PConf.hooks.onReady(function (engineCtx) {
            ctx = engineCtx;
            kit.style('wx-style', css.WX_CSS + css.OVERLAY_CSS);
        });
    }

    // Hand the interaction module this tab's state hooks; it attaches the
    // document listeners that block no scroll once.
    interact.wire({
        view: function () { return fetchState.view; },
        day: function () { return panDay; },
        commitDay: commitDay,
        scrub: scrubTo,
        panTips: panTips,
        panStrip: panStrip,
        canPull: function () { return Boolean(ctx); },
        refresh: function () {
            if (refreshWeather() && ctx) { ctx.render(); }
        }
    });

    // Its touch listeners only while this tab is on screen: on the document,
    // they make a touch anywhere on the page wait for the main thread before
    // it scrolls (weather-tab-interact.js listen; ADR 0018). Every way to a
    // tab ends in a render, and the render hook names the tab on screen.
    if (PConf.hooks && PConf.hooks.onRender) {
        PConf.hooks.onRender(function (c) { interact.listen(Boolean(c) && c.tab === WEATHER_TAB); });
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            weatherLocationsBlock: weatherLocationsBlock,
            weatherGraphsBlock: weatherGraphsBlock,
            graphsProviderOptions: graphsProviderOptions,
            graphsProviderHeader: graphsProviderHeader,
            firstFreeSlot: firstFreeSlot,
            // The pan mechanics live in weather-tab-interact.js; re-exported
            // for the existing tests.
            snapTargetDay: interact.snapTargetDay,
            panPct: interact.panPct,
            refreshWeather: refreshWeather,
            // Test seams.
            _scrubTo: scrubTo,
            _panTips: panTips,
            _panStrip: panStrip,
            _fadeDayCards: fadeDayCards,
            _applyStripPan: applyStripPan,
            _commitDay: commitDay,
            _repaintScrub: repaintScrub,
            _setCtx: function (c) { ctx = c; },
            _fetchState: function () { return fetchState; },
            _panDay: function () { return panDay; },
            _gpsSeed: function () { return gpsSeed; },
            _resetState: function () {
                ctx = null;
                fetchState = { key: null, status: 'idle', data: null, error: null, view: null };
                inFlight = null;
                forceNext = false;
                scrubIndex = null;
                panDay = 0;
                gpsSeed = null;
                revFor = null;
                stripPending = false;
                lastPal = null;
                panelMarks = null;
                stripIcons = null;
                litBars = {};
                if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
                if (tileTimer) { clearTimeout(tileTimer); tileTimer = null; }
            }
        };
    }
})();
