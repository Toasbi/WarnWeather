// src/pkjs/page/alerts/level-notes-schema.js — ES5, PKJS-parsed. Where each weather alert's default
// levels come from: the notes under its dialog's level slider (alerts-schema.js alertSheet), one for
// each unit, AQI scale, or pollen source its default pair varies by (status-thresholds.js
// scaleVariant). Exactly one of a kind's notes shows, whatever levels are stored: it is the reference
// for picking others. The numbers are the seeds (status-thresholds.js SEEDS), written out because the
// words belong to them; test/page/alerts/level-notes.test.js holds every note to its pair.
// Each has one link, to the published levels. Plain CommonJS data, like schema.js.
var pollenSourceWhen = require('../settings/schema-gates.js').pollenSourceWhen;

/**
 * "This unit or AQI scale is in effect" as a showWhen predicate that resolves exactly
 * as status-thresholds.js scaleVariant does, its fallbacks included: any wind unit but
 * mph or knots (none stored too) reads as kph, and the European AQI scale needs the
 * Open-Meteo source AND a scale other than US. A fresh object per call, like every item.
 * @param {string} variant 'kph' | 'mph' | 'kn' (wind and gusts) or 'us' | 'eu' (AQI).
 * @returns {Object} The showWhen predicate.
 */
function scaleVariantWhen(variant) {
    if (variant === 'mph') { return {key: 'windUnits', eq: 'mph'}; }
    if (variant === 'kn') { return {key: 'windUnits', eq: 'knots'}; }
    if (variant === 'kph') { return {all: [{key: 'windUnits', ne: 'mph'}, {key: 'windUnits', ne: 'knots'}]}; }
    var eu = {all: [{key: 'aqiSource', eq: 'openmeteo'}, {key: 'aqiScale', ne: 'us'}]};
    if (variant === 'eu') { return eu; }
    if (variant === 'us') { return {not: eu}; }
    // Runs once at load: a variant scaleVariant never answers fails the build/tests here.
    throw new Error('scaleVariantWhen: no gate for ' + variant);
}
/**
 * A link to a published level, which opens outside the settings page.
 * @param {string} href The page (HTML-escaped: &amp; between query parameters).
 * @param {string} text The link text.
 * @returns {string} The anchor's HTML.
 */
function refLink(href, text) {
    return '<a target=\'_blank\' href=\'' + href + '\'>' + text + '</a>';
}
// The DWD's German pages are the owner's choice: the warnings table also lists kn and Bft, the
// glossary gives Beaufort in km/h.
var DWD_WARNINGS = refLink('https://www.dwd.de/DE/wetter/warnungen_aktuell/kriterien/warnkriterien.html',
    'warning levels of the German Weather Service');

/** The notes by the kind's key stem: [{text, showWhen?}]. */
module.exports = {
    Gust: [{
        showWhen: scaleVariantWhen('kph'),
        text: 'The defaults are the ' + DWD_WARNINGS + ': storm gusts from 65 kph, severe storm gusts from 90 kph.'
    }, {
        showWhen: scaleVariantWhen('mph'),
        text: 'The defaults are the steps nearest to the ' + DWD_WARNINGS
            + ': 40 mph for storm gusts, 55 mph for severe storm gusts.'
    }, {
        showWhen: scaleVariantWhen('kn'),
        text: 'The defaults are the steps nearest to the ' + DWD_WARNINGS
            + ': 35 kn for storm gusts, 50 kn for severe storm gusts.'
    }],
    Uv: [{
        text: 'The defaults follow the '
            + refLink('https://www.who.int/news-room/questions-and-answers/item/radiation-the-ultraviolet-%28uv%29-index',
                'WHO’s UV index scale')
            + ': High starts at 6, Very high at 8. The WHO advises sun protection from 3 on.'
    }],
    Aqi: [{
        showWhen: scaleVariantWhen('us'),
        text: 'The defaults follow the ' + refLink('https://www.airnow.gov/aqi/aqi-basics/', 'US EPA scale')
            + ': above 100, the air is unhealthy for sensitive groups. Above 150, other people can be affected too.'
    }, {
        showWhen: scaleVariantWhen('eu'),
        text: 'The defaults follow the '
            + refLink('https://airindex.eea.europa.eu/AQI/index.html', 'European Air Quality Index')
            + ': Poor starts at 60, Very poor at 80.'
    }],
    Pollen: [{
        showWhen: pollenSourceWhen('dwd'),
        text: 'The defaults follow the '
            + refLink('https://www.dwd.de/DE/leistungen/gefahrenindizespollen/erklaerungen.html',
                'pollen index of the German Weather Service (DWD)')
            + ': 2 is medium, 3 is high. A half level like 2-3 counts as 2.5. Very sensitive people can react '
            + 'at lower levels too.'
    }, {
        // The levels are pollen-days.js CAMS_TYPES: each type's day mean on its classes.
        showWhen: pollenSourceWhen('cams'),
        text: 'By default, warn is at 2 (medium) and danger at 3 (high). The level is the highest of all pollen '
            + 'types in the ' + refLink('https://open-meteo.com/en/docs/air-quality-api', 'CAMS forecast (Open-Meteo)')
            + ', in whole levels.'
    }],
    Wind: [{
        showWhen: scaleVariantWhen('kph'),
        text: 'The defaults follow the '
            + refLink('https://www.dwd.de/DE/service/lexikon/Functions/glossar.html?lv2=100310&amp;lv3=100390',
                'Beaufort scale')
            + ': at 40 kph, large branches sway. At 60 kph, whole trees move and walking against the wind is hard.'
    }, {
        showWhen: scaleVariantWhen('mph'),
        text: 'The defaults follow the Beaufort scale: at 25 mph, large branches sway. 40 mph is a gale, and the '
            + refLink('https://www.weather.gov/lwx/WarningsDefined', 'US National Weather Service’s High Wind Warning')
            + ' level.'
    }, {
        showWhen: scaleVariantWhen('kn'),
        text: 'The defaults follow the '
            + refLink('https://weather.metoffice.gov.uk/guides/coast-and-sea/beaufort-scale', 'Beaufort scale')
            + ': 20 kn is just below a strong breeze, and 35 kn is a gale.'
    }]
};
