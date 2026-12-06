// test/helpers/countdown-page.js
//
// The real settings page (test/helpers/page-harness.js) on an emery whose Pebble app reads
// plugins, for the tests of the Alerts tab's Countdowns (countdown-schema.js, countdown-page.js):
// its env (EMERY), the page booted (bootPage) with the Alerts tab in front (alertsTab), and a
// countdown's dialog opened from its row (openDialog).
'use strict';
const countdownSchema = require('../../src/pkjs/page/alerts/countdown-schema.js');
const settings = require('../../src/pkjs/alerts/domain/countdown-settings.js');
const platform = require('../../src/pkjs/config-ui/lib/platform.js');
const { bootGeneratedPage } = require('./page-harness.js');

/** The settings page's env on an emery whose Pebble app reads plugins. */
const EMERY = Object.assign(platform.computeEnv({ platform: 'emery' }), { plugins: true });

/**
 * The real settings page on an emery whose Pebble app reads plugins.
 * @param {Object} [cfg] Stored settings. @param {Object} [userData] What the phone handed the page.
 * @returns {Object} The harness's page.
 */
function bootPage(cfg, userData) {
  return bootGeneratedPage(Object.assign({ provider: 'dwd' }, cfg || {}), 'emery',
    { env: { plugins: true }, userData: userData });
}

/**
 * The real settings page on an emery whose Pebble app reads plugins, the Alerts tab in front.
 * @param {Object} [cfg] Stored settings. @param {Object} [userData] What the phone handed the page.
 * @returns {Object} The harness's page.
 */
function alertsTab(cfg, userData) {
  const p = bootPage(cfg, userData);
  p.clickTab('alerts');
  return p;
}

/**
 * @param {Object} p A booted page. @param {string} id A kind's id.
 * @returns {string} Its dialog's markup, opened from its row on the Countdowns card.
 */
function openDialog(p, id) {
  p.openEditSheet(countdownSchema.DIALOG + ':' + settings.keyOf(id));
  return p.modal.innerHTML;
}

module.exports = { EMERY, bootPage, alertsTab, openDialog };
