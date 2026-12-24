// test/helpers/schema-places.js — a place of the settings page by its address, the tab's id
// ('setup') or "<tab>:<pane>" ('watchface:bars'), as page-harness.js clickTab takes it.
'use strict';
const assert = require('node:assert/strict');

/**
 * A tab, or one pane of a tab as if it were a tab of its own.
 * @param {Object} schema The settings schema.
 * @param {string} place The address.
 * @returns {Object} The tab, for a pane with that pane's sections alone.
 */
function placeOf(schema, place) {
  const [tabId, paneId] = place.split(':');
  const tab = schema.tabs.find((t) => t.id === tabId);
  assert.ok(tab, 'the page has the tab ' + tabId);
  if (!paneId) { return tab; }
  assert.ok((tab.panes || []).some((p) => p.id === paneId), 'the tab has the pane ' + place);
  return Object.assign({}, tab, { sections: tab.sections.filter((s) => s.pane === paneId) });
}

/**
 * A place's body as the engine renders it.
 * @param {Object} E The page's engine (config-ui/lib/engine.js).
 * @param {Object} schema The settings schema.
 * @param {string} place The address.
 * @param {Object} cx The render context.
 * @returns {string} Its markup.
 */
function renderPlace(E, schema, place, cx) {
  const [tabId, paneId] = place.split(':');
  return E.renderBody(schema, tabId, paneId ? Object.assign(cx, { activePane: { [tabId]: paneId } }) : cx);
}

module.exports = { placeOf, renderPlace };
