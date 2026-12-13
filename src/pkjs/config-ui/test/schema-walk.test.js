// src/pkjs/config-ui/test/schema-walk.test.js — the schema's one walk (schema-walk.js eachItem):
// each item with its section, its tab and the pane its section shows in, so no caller looks the
// pane up again.
const test = require('node:test');
const assert = require('node:assert/strict');
const walk = require('../lib/schema-walk.js');

test('eachItem hands each item its section, its tab and the tab\'s pane the section shows in', () => {
  const forecast = { id: 'forecast', label: 'Forecast' };
  const radar = { id: 'radar', label: 'Rain radar' };
  const schema = { tabs: [
    { id: 'graphs', panes: [forecast, radar], sections: [
      { id: 'lines', pane: 'forecast', items: [{ messageKey: 'a' }] },
      { id: 'colors', pane: 'radar', items: [{ messageKey: 'b' }, { messageKey: 'c' }] },
      { id: 'everywhere', items: [{ messageKey: 'd' }] },
      { id: 'gone', pane: 'health', items: [{ messageKey: 'e' }] }] },
    { id: 'watchface', sections: [{ id: 'look', pane: 'forecast', items: [{ messageKey: 'f' }] }] }] };
  const seen = [];
  walk.eachItem(schema, (it, sec, tab, pane) => { seen.push([it.messageKey, sec.id, tab.id, pane]); });
  assert.deepEqual(seen.map((s) => [s[0], s[1], s[2], s[3] && s[3].id]), [
    ['a', 'lines', 'graphs', 'forecast'], ['b', 'colors', 'graphs', 'radar'], ['c', 'colors', 'graphs', 'radar'],
    ['d', 'everywhere', 'graphs', null], ['e', 'gone', 'graphs', null], ['f', 'look', 'watchface', null]],
    'a pane the tab doesn\'t have, or a tab without panes, is none');
  assert.equal(seen[1][3], radar, 'the tab\'s own pane, its gates and all');
});
