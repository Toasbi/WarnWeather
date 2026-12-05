'use strict';
// sky-slots.js: the sun and moon slots worked out on the phone: Sunrise/sunset in its Shows Dawn
// and dusk ('twilight') and Both ('sunBoth'), Day length and Moon phase. Their times follow the
// phone's zone, so the cases run in a child process started in the zone (test/helpers/in-zone.js),
// at the places sun-events.test.js pins.
const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const skySlots = require('../../../src/pkjs/status-bars/domain/sky-slots.js');
const { inZone } = require('../../helpers/in-zone.js');

const SKY = require.resolve('../../../src/pkjs/status-bars/domain/sky-slots.js');
const I = catalog.ICONS;
const BERLIN = { lat: 52.52, lon: 13.40 };
const SYDNEY = { lat: -33.87, lon: 151.21 };
const LONGYEARBYEN = { lat: 78.22, lon: 15.65 };
const ALL = ['twilight', 'sunBoth', 'dayLength', 'moon'];

/**
 * Each slot's text and icon at some local times in a zone.
 * @param {string} zone An IANA zone.
 * @param {?{lat: number, lon: number}} place Where the sky is seen from.
 * @param {string[]} times Local times, 'YYYY-MM-DDTHH:MM'.
 * @param {Object} [settings] The slots' settings.
 * @param {string[]} [codes] The slots shown.
 * @returns {Array<Object<string, string>>} Per time, per code: 'text icon'.
 */
function slotsAt(zone, place, times, settings, codes) {
  return inZone(zone, { sky: SKY }, ({ sky }, { place, times, settings, codes }) => times.map((iso) => {
    const now = new Date(iso);
    const readings = sky.readingsAt(codes, now, () => place);
    const out = {};
    codes.forEach((code) => {
      out[code] = sky.textOf(code, readings, settings, code === 'moon' ? 19 : 8, now) + ' '
        + sky.iconOf(code, readings, settings);
    });
    return out;
  }), { place, times, settings: settings || {}, codes: codes || ALL });
}

/**
 * The next turn of the given slots at some local times in a zone, as a local time.
 * @param {string} zone An IANA zone.
 * @param {?{lat: number, lon: number}} place Where the sky is seen from.
 * @param {string[]} times Local times.
 * @param {string[]} codes The slots shown.
 * @param {boolean} [midnightToo] Whether something else turns at midnight (the Moon phase item).
 * @returns {Array<?string>} 'D HH:MM:SS' local, or null.
 */
function turnsAt(zone, place, times, codes, midnightToo) {
  return inZone(zone, { sky: SKY }, ({ sky }, { place, times, codes, midnightToo }) => times.map((iso) => {
    const now = new Date(iso);
    const turn = sky.turnAt(codes, now, () => place, midnightToo);
    const pad = (n) => (n < 10 ? '0' : '') + n;
    if (turn === null) { return null; }
    const d = new Date(turn);
    return d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }), { place, times, codes, midnightToo: Boolean(midnightToo) });
}

test('Berlin on 28 Nov 2026: the dusk through the day, the dawn through the night, the day\'s length, a waning gibbous', () => {
  assert.deepEqual(slotsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00', '2026-11-28T20:00']), [
    { twilight: '16:40 ' + I.DUSK, sunBoth: '16:01 ' + I.DRAWN_SUNSET, dayLength: '8h10 ' + I.DAY_LENGTH,
      moon: 'Wan gib ' + I.MOON_WAN_GIB },
    { twilight: '7:13 ' + I.DAWN, sunBoth: '7:13 ' + I.DAWN, dayLength: '8h10 ' + I.DAY_LENGTH,
      moon: 'Wan gib ' + I.MOON_WAN_GIB }
  ]);
});

test('Both draws each turn of the sun as it comes: the dawn, the sun pointed up, the sun pointed down, the dusk', () => {
  assert.deepEqual(slotsAt('Europe/Berlin', BERLIN, ['2026-11-28T06:00', '2026-11-28T07:30', '2026-11-28T12:00',
    '2026-11-28T16:20'], {}, ['sunBoth']).map((s) => s.sunBoth),
  ['7:11 ' + I.DAWN, '7:51 ' + I.DRAWN_SUNRISE, '16:01 ' + I.DRAWN_SUNSET, '16:40 ' + I.DUSK]);
});

test('a slot\'s Sunrise/sunset shows the reading its own Shows picks, and aplite the forecast\'s', () => {
  const key = 'statusTopRight';
  const shows = (value, env) => skySlots.codeOf('sun', { [catalog.sunShowsKey(key)]: value }, key, env);
  assert.equal(shows(undefined), null, 'the default prints the forecast\'s sun events');
  assert.equal(shows('sun'), null);
  assert.equal(shows('twilight'), 'twilight');
  assert.equal(shows('both'), 'sunBoth');
  assert.equal(shows('anything else'), null);
  assert.equal(shows('both', { platform: 'aplite' }), null, 'aplite has no Shows');
  assert.equal(shows('both', { platform: 'basalt' }), 'sunBoth');
  assert.equal(skySlots.codeOf('sun', { statusTopLeftSunShows: 'both' }, key), null, 'another slot\'s Shows');
  assert.equal(skySlots.codeOf('dayLength', {}, key), 'dayLength');
  assert.equal(skySlots.codeOf('moon', {}, key), 'moon');
  assert.ok(!['condition', 'city', 'empty'].some((code) => skySlots.codeOf(code, {}, key)));
});

test('south of the equator the moon\'s picture is the other way round, and its name the same', () => {
  // 28 Nov 2026 in Sydney: the same waning gibbous, lit on the side the north sees waxing.
  const [got] = slotsAt('Australia/Sydney', SYDNEY, ['2026-11-28T22:00'], {}, ['moon']);
  assert.equal(got.moon, 'Wan gib ' + I.MOON_WAX_GIB);
  // Every phase swaps waxing for waning; new and full moon stay.
  const swapped = inZone('Australia/Sydney', { sky: SKY }, ({ sky }) => {
    const out = [];
    for (let d = 1; d <= 30; d += 1) {
      const now = new Date(2026, 10, d, 22);
      const north = sky.iconOf('moon', sky.readingsAt(['moon'], now, () => ({ lat: 1, lon: 151 })), {});
      const south = sky.iconOf('moon', sky.readingsAt(['moon'], now, () => ({ lat: -1, lon: 151 })), {});
      out.push([north, south]);
    }
    return out;
  });
  const SWAP = { [I.MOON_NEW]: I.MOON_NEW, [I.MOON_FULL]: I.MOON_FULL, [I.MOON_WAX_CRES]: I.MOON_WAN_CRES,
    [I.MOON_FIRST_QTR]: I.MOON_LAST_QTR, [I.MOON_WAX_GIB]: I.MOON_WAN_GIB, [I.MOON_WAN_GIB]: I.MOON_WAX_GIB,
    [I.MOON_LAST_QTR]: I.MOON_FIRST_QTR, [I.MOON_WAN_CRES]: I.MOON_WAX_CRES };
  swapped.forEach(([north, south]) => assert.equal(south, SWAP[north], north + ' south'));
  assert.equal(new Set(swapped.map(([north]) => north)).size, 8, 'a month shows all eight');
});

test('before a place is known, the sun\'s slots show -- and the moon shows, drawn as the north sees it', () => {
  assert.deepEqual(slotsAt('Europe/Berlin', null, ['2026-11-28T20:00']), [
    { twilight: '-- ' + I.DUSK, sunBoth: '-- ' + I.DRAWN_SUNSET, dayLength: '-- ' + I.DAY_LENGTH,
      moon: 'Wan gib ' + I.MOON_WAN_GIB }
  ]);
});

test('the Moon phase draws by its Look: the full moon beside the full moon\'s day, none in the Text look', () => {
  const at = (settings) => slotsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00'], settings, ['moon'])[0].moon;
  assert.equal(at({ moonSlotShows: 'full' }), 'Full 24 Dec ' + I.MOON_FULL);
  assert.equal(at({ moonSlotLook: 'text' }), 'Wan gib ' + I.MOON_TEXT);
  assert.equal(at({ moonSlotLook: 'text', moonSlotShows: 'full' }), 'Full 24 Dec ' + I.MOON_TEXT);
  // The Icon look shows tonight's moon alone: Shows does not apply.
  assert.equal(at({ moonSlotLook: 'icon', moonSlotShows: 'full' }), ' ' + I.MOON_WAN_GIB);
  assert.match(at({ moonSlotShows: 'lit' }), new RegExp('^\\d+% ' + I.MOON_WAN_GIB + '$'));
});

test('only the slots shown are worked out', () => {
  const now = new Date(Date.UTC(2026, 10, 28, 12));
  const moonOnly = skySlots.readingsAt(['moon'], now, () => BERLIN);
  assert.equal(moonOnly.twilight, null);
  assert.equal(moonOnly.sunBoth, null);
  assert.equal(moonOnly.dayLength, null);
  assert.equal(moonOnly.moon.phase, 5);
  const sunOnly = skySlots.readingsAt(['twilight', 'dayLength'], now, () => BERLIN);
  assert.equal(sunOnly.moon, null);
  assert.equal(sunOnly.sunBoth, null);
  assert.equal(sunOnly.dayLength, 490);
  assert.equal(sunOnly.twilight.type, 'dusk');
  assert.equal(skySlots.readingsAt(['sunBoth'], now, () => BERLIN).sunBoth.type, 'sunset');
  // The place is read only for what needs it: the sun's slots, and the moon's picture only on a
  // day whose moon swaps south of the equator (not the full moon of 24 Dec).
  const readsFor = (codes, at) => {
    let reads = 0;
    skySlots.readingsAt(codes, at, () => { reads += 1; return BERLIN; });
    return reads;
  };
  assert.equal(readsFor(['moon'], now), 1, 'a waning gibbous');
  assert.equal(readsFor(['moon'], new Date(Date.UTC(2026, 11, 24, 12))), 0, 'the full moon');
  assert.equal(readsFor(['twilight'], now) > 0, true);
  assert.equal(readsFor(['sunBoth'], now) > 0, true);
  assert.deepEqual(skySlots.CODES, ALL);
});

test('the next turn: the turn of the sun shown, midnight for the day length and the moon', () => {
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00', '2026-11-28T16:40', '2026-11-28T20:00'],
    ['twilight']), ['28 16:40:19', '28 16:40:19', '29 07:12:36']);
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T07:30', '2026-11-28T12:00', '2026-11-28T16:20',
    '2026-11-28T20:00'], ['sunBoth']), ['28 07:51:01', '28 16:00:30', '28 16:40:19', '29 07:12:36']);
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00', '2026-11-28T23:59'], ['moon']),
    ['29 00:00:00', '29 00:00:00']);
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00'], ['dayLength']), ['29 00:00:00']);
  // Whichever comes first: Both's sunset, then midnight.
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00', '2026-11-28T20:00'], ALL),
    ['28 16:00:30', '29 00:00:00']);
  // The On demand Moon phase item turns at midnight too, with no slot or beside one; at midnight
  // itself, at the next.
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-23T12:00', '2026-11-23T23:59', '2026-11-24T00:00'],
    [], true), ['24 00:00:00', '24 00:00:00', '25 00:00:00']);
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00', '2026-11-28T20:00'], ['twilight'], true),
    ['28 16:40:19', '29 00:00:00']);
  assert.deepEqual(turnsAt('Europe/Berlin', BERLIN, ['2026-11-28T12:00'], []), [null]);
});

test('the turn reads the place only for the sun\'s slots, never for the moon\'s picture', () => {
  const now = new Date(Date.UTC(2026, 10, 28, 12));
  const readsFor = (codes) => {
    let reads = 0;
    skySlots.turnAt(codes, now, () => { reads += 1; return BERLIN; }, true);
    return reads;
  };
  // A waning gibbous, whose picture the slot's readings read the place for.
  assert.equal(readsFor(['moon']), 0);
  assert.equal(readsFor([]), 0);
  assert.equal(readsFor(['twilight']), 1);
  assert.equal(readsFor(['sunBoth']), 1);
  assert.equal(readsFor(ALL), 1);
});

test('without a place nothing but the moon turns; with no turn of the sun in reach the sun\'s slots do not', () => {
  assert.deepEqual(turnsAt('Europe/Berlin', null, ['2026-11-28T12:00'], ['twilight', 'sunBoth', 'dayLength']),
    [null]);
  assert.deepEqual(turnsAt('Europe/Berlin', null, ['2026-11-28T12:00'], ALL), ['29 00:00:00']);
  // Longyearbyen in the polar night: no dawn within two days. A fetch's bake finds the first.
  assert.deepEqual(turnsAt('Arctic/Longyearbyen', LONGYEARBYEN, ['2026-12-21T12:00'], ['twilight', 'sunBoth']),
    [null]);
});

test('a dawn more than a day ahead turns once it is a day ahead, as its day leaves the text', () => {
  // The polar night's first dawn in Longyearbyen, 31 Jan 2027 at 11:21:13.
  assert.deepEqual(slotsAt('Arctic/Longyearbyen', LONGYEARBYEN, ['2027-01-30T00:00', '2027-01-30T11:22'],
    {}, ['twilight']).map((s) => s.twilight), ['Su 11:21 ' + I.DAWN, '11:21 ' + I.DAWN]);
  assert.deepEqual(turnsAt('Arctic/Longyearbyen', LONGYEARBYEN, ['2027-01-30T00:00', '2027-01-30T11:22'],
    ['twilight']), ['30 11:21:13', '31 11:21:13']);
});
