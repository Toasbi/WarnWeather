// src/pkjs/page/health/health-schema.js — ES5, PKJS-parsed. The health graph's settings, for every
// screen that shows it.
var gates = require('../settings/schema-gates.js');

/** The dialog behind the Health graph's row in Your graphs and in the screen editor. */
var HEALTH_GRAPH = {
    sheetOnly: true,
    sheetId: 'healthGraph',
    title: 'Health graph',
    pinBlock: 'healthPreview',
    // Its one setting is the heart-rate line's, which only a watch with a sensor draws
    // (platform.js HR_PLATFORMS).
    showWhen: {env: 'hr'},
    items: [{
        type: 'staticText',
        style: 'info',
        text: 'No screen shows the health graph. Add it to a screen in ' + gates.SCREENS_LINK + '.',
        showWhen: {key: 'healthMode', ne: 'all'}
    }, gates.sharedByScreens(), {
        type: 'range',
        messageKey: 'hrScale',
        label: 'Heart-rate scale',
        // Kept in lockstep with the watch's own HEALTH_HR_LO/HEALTH_HR_HI
        // (src/c/layers/health_graph_layer.c) and the clay-payload fallback:
        // all three are the same number, so a watch that never received the
        // key draws the same scale as one that did. 40 to 150 keeps a
        // resting-to-brisk-walk day filling the plot instead of hugging the
        // floor, and anything above it still shows as edge dots.
        defaultValue: '40-150',
        min: 30, max: 220, step: 5, minSpan: 50, unit: 'BPM',
        hint: 'The top and bottom of the heart-rate line. A narrower range makes small changes visible. '
            + 'Hours outside it show as dots on the edge.'
    }]
};

module.exports = {HEALTH_GRAPH: HEALTH_GRAPH};
