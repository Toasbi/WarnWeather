// src/pkjs/page/health/health-schema.js — ES5, PKJS-parsed. The health graph's settings.
var sectionLink = require('../settings/schema-gates.js').sectionLink;

var HEALTH_GRAPH = {
    // ── Health pane ── the heart-rate line's scale (the health graph's one setting).
    pane: 'health',
    id: 'healthGraph',
    showWhen: {env: 'health'},
    items: [{
        type: 'range',
        messageKey: 'hrScale',
        label: 'Heart-rate scale',
        // Kept in lockstep with the watch's own HEALTH_HR_LO/HEALTH_HR_HI
        // (src/c/layers/health_graph_layer.c) and the clay-payload fallback:
        // all three are the same number, so a watch that never received the
        // key draws the same scale as one that did. 180 was the old top; 150
        // keeps a resting-to-brisk-walk day filling the plot instead of
        // hugging the floor, and anything above it still shows as edge dots.
        defaultValue: '40-150',
        min: 30, max: 220, step: 5, minSpan: 50, unit: 'BPM',
        hint: 'Sets the top and bottom of the heart-rate line in the health graph. '
            + 'A narrower range makes small changes visible. Hours outside the range '
            + 'are drawn as dots on the edge.',
        // The HR line lives only in the graph ('all'), and only emery/diorite
        // have a sensor (platform.js HR_PLATFORMS) — on anything else the line
        // is permanently absent, so a scale for it would be inert.
        showWhen: {all: [{env: 'hr'}, {key: 'healthMode', eq: 'all'}]}
    }, {
        // Its link brings the Screens card into view, as the radar pane's note's does.
        type: 'staticText',
        style: 'info',
        text: 'The heart-rate line is part of the health graph. Add the Health graph to a screen on the '
            + sectionLink('screens', 'Watchface tab') + '.',
        showWhen: {all: [{env: 'hr'}, {key: 'healthMode', ne: 'all'}]}
    }]
};

module.exports = {HEALTH_GRAPH: HEALTH_GRAPH};
