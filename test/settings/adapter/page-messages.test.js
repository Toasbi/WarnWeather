'use strict';
// The phone's end of the settings page's line to PKJS (settings/adapter/page-messages.js): the
// ping, each type's handler, and what a message that is none is answered. The page's end is
// test/page/settings/phone-messages.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');

const pageMessages = require('../../../src/pkjs/settings/adapter/page-messages.js');

/**
 * A Pebble app that hands PKJS the page's messages.
 * @returns {Object} The fake, with .send(data): the page's message as the Pebble app delivers
 *   it, handing back every answer it got.
 */
function fakePebble() {
  const listeners = {};
  return {
    sendConfigMessage: () => {},
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    listeners,
    send(data) {
      const answers = [];
      (listeners.configmessage || []).forEach((fn) => fn({ data, respond: (reply) => { answers.push(reply); } }));
      return answers;
    }
  };
}

/** Every line logged while fn runs. */
function logsOf(fn) {
  const lines = [];
  const real = console.log;
  console.log = (...args) => { lines.push(args.join(' ')); };
  try { fn(); } finally { console.log = real; }
  return lines;
}

test('a ping is answered at once, before any handler', () => {
  const pebble = fakePebble();
  assert.equal(pageMessages.init(pebble, {}), true);
  assert.deepEqual(pebble.send({ type: 'ping' }), [{ ok: true }]);
});

test('each type is answered by its handler, with the message and once', () => {
  const pebble = fakePebble();
  const seen = [];
  pageMessages.init(pebble, {
    pluginRead: (message, respond) => {
      seen.push(message);
      respond({ at: 1 });
      respond({ at: 2 });
    }
  });
  assert.deepEqual(pebble.send({ type: 'pluginRead', plugin: 'p' }), [{ at: 1 }]);
  assert.deepEqual(seen, [{ type: 'pluginRead', plugin: 'p' }]);
});

test('a handler may answer later', () => {
  const pebble = fakePebble();
  let later = null;
  const answers = [];
  pageMessages.init(pebble, { pluginRead: (message, respond) => { later = respond; } });
  pebble.listeners.configmessage[0]({ data: { type: 'pluginRead' }, respond: (r) => answers.push(r) });
  assert.deepEqual(answers, []);
  later({ at: 3 });
  assert.deepEqual(answers, [{ at: 3 }]);
});

test('a message that is none, or of no type known, is answered with its code', () => {
  const pebble = fakePebble();
  pageMessages.init(pebble, { pluginRead: () => {} });
  assert.deepEqual(pebble.send(null), [{ error: 'BAD_MESSAGE' }]);
  assert.deepEqual(pebble.send('ping'), [{ error: 'BAD_MESSAGE' }]);
  assert.deepEqual(pebble.send({ type: '' }), [{ error: 'BAD_MESSAGE' }]);
  assert.deepEqual(pebble.send({ type: 42 }), [{ error: 'BAD_MESSAGE' }]);
  const lines = logsOf(() => { assert.deepEqual(pebble.send({ type: 'secret stuff' }), [{ error: 'UNKNOWN' }]); });
  assert.deepEqual(lines, ['page-messages: a message of no type known (UNKNOWN).']);
  logsOf(() => { assert.deepEqual(pebble.send({ type: 'hasOwnProperty' }), [{ error: 'UNKNOWN' }]); });
});

test('a handler that throws is answered FAILED, and the log names its type alone', () => {
  const pebble = fakePebble();
  pageMessages.init(pebble, { pluginRead: () => { throw new Error('Room 4 at 14:30'); } });
  let answers;
  const lines = logsOf(() => { answers = pebble.send({ type: 'pluginRead', plugin: 'Room 4' }); });
  assert.deepEqual(answers, [{ error: 'FAILED' }]);
  assert.deepEqual(lines, ['page-messages: pluginRead failed (FAILED).']);
});

test('an event without respond, or without data, throws nothing', () => {
  const pebble = fakePebble();
  pageMessages.init(pebble, {});
  assert.doesNotThrow(() => pebble.listeners.configmessage[0]({ data: { type: 'ping' } }));
  assert.doesNotThrow(() => pebble.listeners.configmessage[0](null));
});

test('a Pebble app without events, or one that refuses this one, is not listened to', () => {
  assert.equal(pageMessages.init(null, {}), false);
  assert.equal(pageMessages.init({}, {}), false);
  assert.equal(pageMessages.init({ addEventListener: () => { throw new Error('unknown event'); } }, {}), false);
});

test('available says whether the Pebble app has the line', () => {
  assert.equal(pageMessages.available(fakePebble()), true);
  assert.equal(pageMessages.available({ addEventListener: () => {} }), false);
  assert.equal(pageMessages.available(null), false);
});
