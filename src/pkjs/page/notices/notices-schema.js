// src/pkjs/page/notices/notices-schema.js — ES5, PKJS-parsed. What the notices keep in the settings:
// the warnings' answers, and what is new to try on this watch.

var WARNINGS_ACK = {
    // The warnings' OK, Don't show again and Show (page/notices/warnings-panel.js: the
    // list under the header's warnings icon, which replaced the notices panel here), as
    // warning-texts.js formatAck writes them. They ride the Save return, and the phone
    // records them (notices/adapter/warnings-store.js acknowledge). A dialog no row opens,
    // for its hidden item: the tab draws nothing of it.
    sheetOnly: true,
    sheetId: 'warningsAck',
    items: [{
        type: 'hidden',
        messageKey: 'warningsAck',
        defaultValue: ''
    }]
};

var FEATURE_TIPS = {
    // What is new to try on this watch (feature-tips-panel.js), the tab's first card,
    // above the pinned preview: the card draws only while the phone hands over
    // tips this install has not seen, and until its Got it. Its card is an info note.
    id: 'featureTips',
    title: 'New in this update',
    block: 'featureTips',
    style: 'info',
    beforePin: true,
    items: [{
        type: 'hidden',
        messageKey: 'featureTipsAck',
        defaultValue: false
    }]
};

module.exports = {WARNINGS_ACK: WARNINGS_ACK, FEATURE_TIPS: FEATURE_TIPS};
