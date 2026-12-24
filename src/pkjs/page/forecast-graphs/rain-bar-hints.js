// src/pkjs/page/forecast-graphs/rain-bar-hints.js — ES5, PKJS-parsed. What the settings say of the
// rain bars, the forecast graph's and the rain radar's alike: their scale and their colors. The
// steps are rain-tier.js MAX_TENTHS' (a test holds the two together).
// The Bars from rows' one hint, for Top (Bottom, the default, has none).
var BARS_TOP_HINT = 'The more rain, the further down they reach.';

// Color swatches (5 intensity bands), each with the most rain it stands for.
var SWATCHES = '<span style="display:inline-flex;gap:7px;margin-top:6px;align-items:flex-end;">' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#AAAAAA;margin-bottom:3px;"></span>0.1</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#55FFFF;margin-bottom:3px;"></span>0.5</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#00FF00;margin-bottom:3px;"></span>2</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#FFFF00;margin-bottom:3px;"></span>10</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#FF5555;margin-bottom:3px;"></span>&gt;10</span>' + '</span>';
// Bar color's one hint, for Multicolor.
var MULTICOLOR_HINT = 'The color shows how heavy the rain is, in mm/h:' + SWATCHES;
var SCALE_NOTE = 'The height has 5 parts, split at 0.1, 0.5, 2, and 10 mm/h, so light rain stays visible.';

module.exports = {
    BARS_TOP_HINT: BARS_TOP_HINT,
    MULTICOLOR_HINT: MULTICOLOR_HINT,
    SCALE_NOTE: SCALE_NOTE
};
