'use strict';
// A status bar's slots in the settings, for the suites that set one up or read it back. Built
// from status-line-catalog.js LINES, so a renamed slot key fails here once.
const catalog = require('../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginValues = require('../../src/pkjs/status-bars/domain/plugin-values.js');
const pluginSlots = require('../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const { OWN_CALENDAR } = require('../../src/pkjs/alerts/domain/countdown-plugins.js');

/**
 * A bar's slot keys, left to right.
 * @param {string} bar 'top' | 'forecast' | 'radar' | 'health'.
 * @returns {string[]}
 */
function slotKeys(bar) {
  return catalog.LINES.find((line) => line.id === bar).slots;
}

/**
 * A bar never set up: every slot stored Empty (as the 2.6 move stored health items where health
 * was off).
 * @param {string} bar 'top' | 'forecast' | 'radar' | 'health'.
 * @returns {Object<string, string>} slot key -> 'empty'
 */
function blankBar(bar) {
  return Object.fromEntries(slotKeys(bar).map((key) => [key, 'empty']));
}

/**
 * A bar's slots as stored, left to right.
 * @param {Object} S Settings.
 * @param {string} bar 'top' | 'forecast' | 'radar' | 'health'.
 * @returns {string[]}
 */
function slotsOf(S, bar) {
  return slotKeys(bar).map((key) => S[key]);
}

/**
 * A slot's Plugin value settings as stored, of one value (plugin-value-slots.js): a plugin's value
 * (`plugin` its uuid, `id` 'category/item/property'; beside the Preferences plugin a complication's
 * id, plugin-values.js complicationId) at the first place in its item's list, at `position`, or
 * the entry `instance` names, none where `id` is ''. Beside it the slot text (`text`), the Look and
 * icon (`look`, `icon`), and how often the plugin is read (`every`: the plugin's own setting,
 * plugin-value-slots.js EVERY_KEY, which this one value writes whole).
 * @param {string} slotKey A slot's settings key.
 * @param {Object} pick Its parts by name: plugin, id, instance, position, text, look, icon, every,
 *   any of them.
 * @returns {Object<string, *>} Settings.
 */
const PICK_PARTS = ['plugin', 'id', 'instance', 'position', 'text', 'look', 'icon', 'every'];
function pluginValuePick(slotKey, pick) {
  const keys = catalog.pluginValueKeys(slotKey);
  const out = {};
  Object.keys(pick).forEach((part) => {
    if (!PICK_PARTS.includes(part)) { throw new Error('no Plugin value part ' + part); }
  });
  const source = pluginValues.sourceOf({ plugin: pick.plugin, id: pick.id, instance: pick.instance,
    position: pick.position });
  let value = null;
  if (source) {
    const own = source.complication === null;
    value = { source: own ? source.plugin.toLowerCase() : 'c' + source.complication, path: own ? source.id : '',
      position: source.instance ? 0 : source.position, id: source.instance, name: '', format: '', decimals: '',
      pluginName: '', valueName: '' };
  }
  if ('plugin' in pick || 'id' in pick) { out[keys.values] = value ? pluginSlots.formatValues([value]) : ''; }
  ['text', 'look', 'icon'].forEach((part) => { if (pick[part] !== undefined) { out[keys[part]] = pick[part]; } });
  if (pick.every !== undefined && value) {
    out[pluginSlots.EVERY_KEY] = pluginSlots.pluginOf(value).toLowerCase() + '=' + pick.every;
  }
  return out;
}

/**
 * A slot that holds the Plugin value with one value (pluginValuePick).
 * @param {string} slotKey A slot's settings key.
 * @param {Object} pick Its parts by name.
 * @returns {Object<string, *>} Settings.
 */
function pluginValueSlot(slotKey, pick) {
  return { [slotKey]: 'pluginValue', ...pluginValuePick(slotKey, pick) };
}

/**
 * A slot that holds the Plugin value with values of the next event in the Pebble app's own Calendar
 * (countdown-plugins.js OWN_CALENDAR), stored as Add values stores them (plugin-value-slots.js
 * formatValues): each at the events' first place, with the plugin's name and the value's (Name for
 * the event's name; none for another property).
 * @param {string} slotKey A slot's settings key.
 * @param {string[]} [properties] The event's properties, a value each: its name alone by default.
 * @returns {Object<string, *>} Settings.
 */
function calendarValueSlot(slotKey, properties = ['name']) {
  const values = properties.map((property) => ({ source: OWN_CALENDAR, path: 'calendar/event/' + property,
    position: 1, id: '', name: '', format: '', decimals: '', pluginName: 'Calendar',
    valueName: property === 'name' ? 'Name' : '' }));
  return { [slotKey]: 'pluginValue', [catalog.pluginValueKeys(slotKey).values]: pluginSlots.formatValues(values) };
}

module.exports = { blankBar, slotsOf, pluginValuePick, pluginValueSlot, calendarValueSlot };
