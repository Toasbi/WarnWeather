// src/pkjs/page/settings/presets-schema.js — ES5, PKJS-parsed. The saved presets: the switcher over
// the watch, their card, and the two windows it opens (saved-presets-page.js,
// saved-presets-window.js).
// The hidden item the saved presets ride a Save in (page/settings/saved-presets-page.js), named once.
var PRESETS_KEY = require('../../settings/domain/private-settings.js').PRESETS_KEY;
// What a preset holds, over My presets and Discover presets alike.
var PRESET_INTRO = 'A preset saves how the watch looks: its screens, graphs, status bars, and colors. It leaves out '
    + 'how the watch behaves and your own settings, such as your location, API keys, and goals.';

var SWITCHER = {
    // The presets' switcher (saved-presets-page.js, block presetSwitcher): the preset's name
    // between ‹ and ›, as it comes, with no card around it (bare), under the tips and over
    // the pinned watch, scrolling away with the page (beforePin).
    id: 'presetSwitcher',
    block: 'presetSwitcher',
    bare: true,
    beforePin: true,
    items: []
};

var MY_PRESETS = {
    // My presets (saved-presets-window.js, block myPresets), from the Presets card: the
    // user's own presets in a column, the one on first, each with the screens it makes,
    // Apply, Copy, a pencil and a ×; New preset and Import preset at the top. Its × keeps
    // what it changed (closeKeeps): the window has no Done, and Apply closes it.
    sheetOnly: true,
    sheetId: 'myPresets',
    id: 'myPresets',
    title: 'My presets',
    closeKeeps: true,
    intro: PRESET_INTRO,
    block: 'myPresets',
    items: []
};

var DISCOVER = {
    // Discover presets (saved-presets-window.js, block discoverPresets), from the Presets
    // card: presets to try, in sections of their own (From WarnWeather: the app's presets,
    // settings/domain/app-presets.js), each with the screens it makes, Apply (which tries it
    // on the page, nothing saved, and closes the window) and Add to My presets. Its × keeps
    // what it changed, as My presets' does.
    sheetOnly: true,
    sheetId: 'discoverPresets',
    id: 'discoverPresets',
    title: 'Discover presets',
    closeKeeps: true,
    intro: PRESET_INTRO,
    block: 'discoverPresets',
    items: []
};

var PRESETS = {
    // The presets (page/settings/saved-presets-page.js), right after the Screens card (on
    // aplite, after Layout): My presets, with how many there are, and Discover presets, which
    // open their windows above; New preset, which keeps how the watch looks under a name (its
    // name field in the row's place). A link to the presets (the 3.7.0 tip's Show me) lands
    // here. The list rides the hidden presets item on Save (copy on write: '' while
    // untouched); the phone takes it out of the settings and stores it
    // (settings/adapter/saved-presets-store.js). On every build and every watch (the owner,
    // 12 Dec: "lets enable the presets for all").
    id: 'presets',
    title: 'Presets',
    items: [{
        type: 'sheet',
        sheetId: 'myPresets',
        label: 'My presets',
        navNoteFrom: {resolver: 'presetsCount'}
    }, {
        // Where the phone handed over app's presets for this watch: none on aplite
        // (settings/domain/app-presets.js forWatch).
        type: 'sheet',
        sheetId: 'discoverPresets',
        label: 'Discover presets',
        showWhen: {when: 'discoverHas'}
    }, {
        type: 'block',
        block: 'presetsNew'
    }, {
        type: 'hidden',
        messageKey: PRESETS_KEY,
        defaultValue: '',
        // Absent from the Save until the list is edited, so an untouched list costs the
        // Save nothing and never overwrites the stored one.
        sticky: false
    }]
};

module.exports = {SWITCHER: SWITCHER, MY_PRESETS: MY_PRESETS, DISCOVER: DISCOVER, PRESETS: PRESETS};
