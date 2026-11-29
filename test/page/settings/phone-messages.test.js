'use strict';
// The settings page's line to the phone side (page/settings/phone-messages.js): it pings until
// one ping is answered and asks nothing before, gives up after CONNECT_MS, and hands each answer
// on as it came or as {error: code}. The phone's end is test/settings/adapter/page-messages.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');

const phoneMessages = require('../../../src/pkjs/page/settings/phone-messages.js');

/** Lets the promises settled so far run their callbacks. */
const settled = () => new Promise((resolve) => setImmediate(resolve));

/**
 * The page's Pebble object, as the Pebble app gives it: each message goes to `answer`, which
 * gives the reply (a value, or a function of the message), or rejects with `reject`.
 * @param {function(Object): *} answer The phone side, or the Pebble app's error.
 * @returns {Object} The fake, with .sent: every [target, message].
 */
function fakePebble(answer) {
  const pebble = { sent: [] };
  pebble.sendMessage = (target, message) => {
    pebble.sent.push([target, message]);
    try {
      return Promise.resolve(answer(message));
    } catch (err) {
      return Promise.reject(err);
    }
  };
  return pebble;
}

/** Timers only the test runs: .run(ms) fires each interval as often as ms holds it. */
function fakeTimers() {
  const intervals = new Map();
  let next = 1;
  return {
    setInterval: (fn, ms) => { intervals.set(next, { fn, ms, due: ms }); return next++; },
    clearInterval: (id) => { intervals.delete(id); },
    count: () => intervals.size,
    run(ms) {
      for (let t = 0; t < ms; t++) {
        intervals.forEach((iv) => {
          iv.due -= 1;
          if (iv.due === 0) { iv.due = iv.ms; iv.fn(); }
        });
      }
    }
  };
}

/** A line on the fake Pebble object and timers. */
function lineOf(pebble, timers) {
  return phoneMessages.create({ pebble: () => pebble, setInterval: timers.setInterval, clearInterval: timers.clearInterval });
}

test('without a line every question is answered NO_LINE at once, and nothing pings', async () => {
  const timers = fakeTimers();
  const line = lineOf(null, timers);
  const answers = [];
  assert.equal(line.available(), false);
  line.ask({ type: 'pluginRead' }, (a) => answers.push(a));
  line.connect();
  assert.deepEqual(answers, [{ error: 'NO_LINE' }]);
  assert.equal(timers.count(), 0);
  assert.equal(lineOf({ openUrl: () => {} }, timers).available(), false);
});

test('a question waits for an answered ping, goes out once, and the pings stop', async () => {
  const timers = fakeTimers();
  let listening = false;
  const pebble = fakePebble((m) => {
    if (!listening) { return { error: 'no configmessage listener registered' }; }
    return m.type === 'ping' ? { ok: true } : { at: 5, instances: [] };
  });
  const line = lineOf(pebble, timers);
  const answers = [];
  line.ask({ type: 'pluginRead', plugin: 'p' }, (a) => answers.push(a));
  await settled();
  assert.equal(line.state(), 'probing');
  timers.run(phoneMessages.PROBE_MS);
  await settled();
  assert.deepEqual(answers, []);
  listening = true;
  timers.run(phoneMessages.PROBE_MS);
  await settled();
  await settled();
  assert.equal(line.state(), 'answering');
  assert.deepEqual(answers, [{ at: 5, instances: [] }]);
  assert.deepEqual(pebble.sent.map((s) => s[1].type), ['ping', 'ping', 'ping', 'pluginRead']);
  assert.ok(pebble.sent.every((s) => s[0] === 'pkjs'));
  assert.equal(timers.count(), 0);
  // Answering: the next question goes out at once, with no ping before it.
  line.ask({ type: 'pluginRead', plugin: 'q' }, (a) => answers.push(a));
  await settled();
  assert.deepEqual(pebble.sent.map((s) => s[1].type), ['ping', 'ping', 'ping', 'pluginRead', 'pluginRead']);
  assert.equal(answers.length, 2);
});

test('the line gives up after CONNECT_MS, and a question after that pings again', async () => {
  const timers = fakeTimers();
  const pebble = fakePebble(() => ({ error: 'WarnWeather did not answer' }));
  const line = lineOf(pebble, timers);
  const answers = [];
  line.ask({ type: 'pluginRead' }, (a) => answers.push(a));
  timers.run(phoneMessages.CONNECT_MS - 1);
  await settled();
  assert.deepEqual(answers, []);
  timers.run(1);
  await settled();
  assert.deepEqual(answers, [{ error: 'NO_ANSWER' }]);
  assert.equal(line.state(), 'gone');
  assert.equal(timers.count(), 0);
  // The pings: one at once, then one a PROBE_MS until the last, which gives up instead.
  assert.equal(pebble.sent.length, phoneMessages.CONNECT_MS / phoneMessages.PROBE_MS);
  line.ask({ type: 'pluginRead' }, (a) => answers.push(a));
  assert.equal(line.state(), 'probing');
  assert.equal(timers.count(), 1);
});

test('connect pings once at a time, however often it is called', async () => {
  const timers = fakeTimers();
  const pebble = fakePebble(() => new Promise(() => {}));
  const line = lineOf(pebble, timers);
  line.connect();
  line.connect();
  line.ask({ type: 'pluginRead' }, () => {});
  assert.equal(timers.count(), 1);
  assert.equal(pebble.sent.length, 1);
});

test('an answer is handed on as it came, an error as the phone side coded it, else NO_ANSWER', async () => {
  const timers = fakeTimers();
  const replies = { a: { error: 'NOT_LISTED' }, b: { error: 'no script called \'pkjs\' (have: )' }, c: null, d: 'text' };
  const pebble = fakePebble((m) => {
    if (m.type === 'ping') { return { ok: true }; }
    if (m.type === 'boom') { throw new Error('bridge'); }
    return replies[m.type];
  });
  const line = lineOf(pebble, timers);
  const answers = {};
  ['a', 'b', 'c', 'd', 'boom'].forEach((type) => line.ask({ type }, (r) => { answers[type] = r; }));
  await settled();
  await settled();
  assert.deepEqual(answers, { a: { error: 'NOT_LISTED' }, b: { error: 'NO_ANSWER' }, c: { error: 'NO_ANSWER' },
    d: { error: 'NO_ANSWER' }, boom: { error: 'NO_ANSWER' } });
});

test('a sendMessage that throws, or hands back no promise, answers NO_ANSWER', async () => {
  const timers = fakeTimers();
  const answers = [];
  const throwing = lineOf({ sendMessage: () => { throw new Error('no native config bridge'); } }, timers);
  throwing.ask({ type: 'pluginRead' }, (a) => answers.push(a));
  timers.run(phoneMessages.CONNECT_MS);
  assert.deepEqual(answers, [{ error: 'NO_ANSWER' }]);
  const bare = lineOf({ sendMessage: () => undefined }, fakeTimers());
  assert.doesNotThrow(() => bare.connect());
});

test('the Pebble object is read at each question: one handed over later is used', async () => {
  const timers = fakeTimers();
  let pebble = null;
  const line = phoneMessages.create({ pebble: () => pebble, setInterval: timers.setInterval,
    clearInterval: timers.clearInterval });
  assert.equal(line.available(), false);
  pebble = fakePebble((m) => (m.type === 'ping' ? { ok: true } : { at: 1 }));
  const answers = [];
  line.ask({ type: 'pluginRead' }, (a) => answers.push(a));
  await settled();
  await settled();
  assert.deepEqual(answers, [{ at: 1 }]);
});

test('isAnswer: an object without an error', () => {
  assert.equal(phoneMessages.isAnswer({ ok: true }), true);
  assert.equal(phoneMessages.isAnswer({ error: 'X' }), false);
  assert.equal(phoneMessages.isAnswer(null), false);
  assert.equal(phoneMessages.isAnswer('ok'), false);
});
