// src/pkjs/page/weather/weather-tab-schema.js — ES5, PKJS-parsed. The Weather tab: its provider,
// its places and its graphs. The tab is content, not configuration: live graphs and a 5-day
// outlook for the active location, fetched by the page itself (weather-tab/). Its keys are
// blob-only and never touch the watch's provider or location, nor any AppMessage.

/** The tab's cards, top to bottom. */
var SECTIONS = [{
    // Collapsed by default (collapsible sections start closed); the
    // header paints the current pick via titleFrom so the closed card
    // reads "PROVIDER · DWD" without opening it.
    id: 'graphsProviderCard',
    title: 'Provider',
    collapsible: true,
    titleFrom: {resolver: 'graphsProviderHeader'},
    items: [{
        type: 'select',
        messageKey: 'graphsProvider',
        label: 'Data source',
        defaultValue: 'auto',
        optionsFrom: {resolver: 'graphsProviderOptions'},
        // A keyed pick whose API key is momentarily empty (rotating a
        // key) is DORMANT, not invalid: render the Auto fallback but
        // keep the stored pick, so re-entering the key restores it
        // instead of a render+Save silently erasing it to 'auto'.
        dormantValues: ['openweathermap', 'tomorrowio'],
        hint: 'Used only for this tab’s graphs. The watchface keeps its own provider and location. Providers that need an API key appear once their key is set.'
    }]
}, {
    // Chips + graphs render as ONE card: two untitled sections sharing
    // a groupCard, each contributing its block (hidden items draw
    // nothing but still hydrate/serialize the tab's blob-only keys).
    id: 'weatherLocations',
    groupCard: 'weatherMain',
    block: 'weatherLocations',
    items: [{
        type: 'hidden', messageKey: 'graphsLocation', defaultValue: 'current'
    }, {
        type: 'hidden', messageKey: 'savedLocation1', defaultValue: ''
    }, {
        type: 'hidden', messageKey: 'savedLocation2', defaultValue: ''
    }, {
        type: 'hidden', messageKey: 'savedLocation3', defaultValue: ''
    }]
}, {
    id: 'weatherGraphs',
    groupCard: 'weatherMain',
    block: 'weatherGraphs',
    items: [{
        // Blob-only: stamped by the graphs block whenever it renders and
        // carried back by the next Save, so the phone knows the tab is in
        // use and keeps its data for the day (weather-tab-cache.js).
        // A stamp (item.stamp): it never lights Save, and Revert leaves it be.
        type: 'hidden', messageKey: 'weatherTabSeenAt', defaultValue: 0, stamp: true
    }]
}];

module.exports = {SECTIONS: SECTIONS};
