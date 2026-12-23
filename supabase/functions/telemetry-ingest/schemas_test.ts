import { assert, assertEquals } from "@std/assert";
import { batchEventSchema, batchPayloadSchema, durationMsSchema } from "./handler.ts";

// The request schemas on their own; handler_test.ts drives whole requests.

const EVENT = {
  t: 1_760_000_000_000,
  provider: "dwd",
  success: true,
  error: null,
  countryCode: "DEU",
};

const BATCH = {
  eventType: "weather_fetch_batch",
  accountToken: "a".repeat(32),
  appVersion: "2.6.1",
  buildProfile: "release",
  events: [EVENT],
};

/** durationMs after a batch-event parse; throws when the event is rejected. */
function batchDuration(durationMs: unknown): unknown {
  const parsed = batchEventSchema.safeParse({ ...EVENT, durationMs });
  assert(parsed.success, "event rejected for durationMs=" + String(durationMs));
  return parsed.data.durationMs ?? null;
}

/**
 * A settings header through the batch schema, as the ingest stores it.
 * @param settings The header as posted.
 * @returns The stored settings, or null when the header fails the whole batch.
 */
function storedSettings(settings: unknown): Record<string, unknown> | null {
  const parsed = batchPayloadSchema.safeParse({ ...BATCH, settings });
  return parsed.success ? parsed.data.settings as Record<string, unknown> : null;
}

Deno.test("durationMs in the int4 range passes through unchanged", () => {
  assertEquals(batchDuration(0), 0);
  assertEquals(batchDuration(1500), 1500);
  assertEquals(batchDuration(2147483647), 2147483647, "int4 max still inserts");
});

Deno.test("a clock-step durationMs is nulled, not rejected (it must never 400 or 500 the batch)", () => {
  // Forward step past int4 (phone booted at its build-time floor, then synced
  // network time mid-fetch): used to pass zod and 500 the insert on the int4
  // column — retried hourly, wedging the queue head for 72 h.
  assertEquals(batchDuration(1_700_000_000_000), null);
  assertEquals(batchDuration(2147483648), null, "one past int4 max");
  // Backward step: used to 400 the whole batch, dropping its good neighbours.
  assertEquals(batchDuration(-8000), null);
  assertEquals(batchDuration(1.5), null, "a fraction is not a whole-ms duration");
  assertEquals(batchDuration(null), null);
  assertEquals(batchDuration(undefined), null);
});

Deno.test("durationMsSchema still rejects a non-number (a type error is not a soft value)", () => {
  assert(!durationMsSchema.safeParse("1500").success);
});

// Regression pin, not coverage: radarProvider is z.string().optional(), so this passes by
// construction. It fails only if someone narrows the field to an enum and forgets the
// Rainbow (own key) source id, or 'disabled', the Off the apps before 1.10 sent and the
// apps after 2.6.1 send again. Either would 400 every batch from such an install.
Deno.test("a rainbowkey or disabled radarProvider is accepted and kept", () => {
  assertEquals(storedSettings({ radarProvider: "rainbowkey" }), { radarProvider: "rainbowkey" });
  assertEquals(storedSettings({ radarProvider: "disabled" }), { radarProvider: "disabled" });
});

// App 2.6.0 and 2.6.1 keep the radar's source apart from its Off switch (radarEnabled),
// which is no field here: the fold keeps the Off the strip step would drop.
Deno.test("radarEnabled false is stored as radarProvider 'disabled'; radarEnabled itself never is", () => {
  assertEquals(storedSettings({ radarProvider: "dwd", radarEnabled: false }), { radarProvider: "disabled" });
  assertEquals(storedSettings({ radarEnabled: false }), { radarProvider: "disabled" });
  assertEquals(storedSettings({ radarProvider: "dwd", radarEnabled: true }), { radarProvider: "dwd" });
  // Only a real false is Off: the switch is on by default, as the phone reads it.
  assertEquals(storedSettings({ radarProvider: "dwd", radarEnabled: "false" }), { radarProvider: "dwd" });
});

// The On demand fields (1.24.0) survive the strip step; the level refuses a value no
// watch sends. The code has no length bound (like alerts and warnLooks): a longer one,
// from a build with an item this ingest does not know, is kept, not a 400.
Deno.test("onDemand, batteryLowLevel and batteryLowDisplay are accepted and kept", () => {
  const onDemand = "RLLLLRRR-R" + "-".repeat(30);
  assertEquals(storedSettings({ onDemand, batteryLowLevel: 25, batteryLowDisplay: "value" }),
    { onDemand, batteryLowLevel: 25, batteryLowDisplay: "value" });
  const longer = onDemand + "-".repeat(4);
  assertEquals(storedSettings({ onDemand: longer }), { onDemand: longer });
  for (const settings of [{ batteryLowLevel: 101 }, { batteryLowLevel: 12.5 }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// The Moon phase slot's and the On demand Moon phase item's settings: the app's own words,
// kept as strings, so a Look or a mark added later passes.
Deno.test("the Moon phase slot's and item's settings are accepted and kept", () => {
  const moon = {
    moonSlotLook: "text", moonSlotShows: "full", moonSlotName: "short",
    moonItemShow: "always", moonItemDays: "tomorrow", moonItemNextDayMark: "raquo",
  };
  assertEquals(storedSettings(moon), moon);
  assertEquals(storedSettings({ moonSlotLook: "halo" }), { moonSlotLook: "halo" });
  assertEquals(storedSettings({ moonItemShow: 3 }), null, "a number is no Show");
});

// The Shows the Sunrise/sunset slots take: the app's own codes, comma-joined, kept as a string,
// so a Shows added later passes.
Deno.test("the Sunrise/sunset slots' Shows are accepted and kept", () => {
  assertEquals(storedSettings({ sunSlotShows: "sun,twilight,both" }), { sunSlotShows: "sun,twilight,both" });
  assertEquals(storedSettings({ sunSlotShows: "noon" }), { sunSlotShows: "noon" });
  assertEquals(storedSettings({ sunSlotShows: 2 }), null, "a number is no Shows");
});

// The Plugin value slots' fields: counts, the app's own codes and two booleans, never another
// app's names. The counts refuse what no phone sends (more slots than seven bars of three hold,
// more values than four in each, more plugins than values); the codes are strings, so a Look, an
// icon or a format added later passes.
Deno.test("the Plugin value fields are accepted and kept", () => {
  const plugin = {
    pluginValue: true, pluginValueSlots: 21, pluginValueLooks: "both,text,icon", pluginValueIcons: "switch,wifi",
    pluginValueLabel: false, pluginValueValues: 84, pluginValuePlugins: 84,
    pluginValueFormats: "bare,short,hm,dhm,d,dmhm,until",
  };
  assertEquals(storedSettings(plugin), plugin);
  assertEquals(storedSettings({ pluginValueValues: 0, pluginValuePlugins: 0, pluginValueFormats: "" }),
    { pluginValueValues: 0, pluginValuePlugins: 0, pluginValueFormats: "" });
  assertEquals(storedSettings({ pluginValueFormats: "later" }), { pluginValueFormats: "later" });
  for (const settings of [{ pluginValueSlots: 22 }, { pluginValueValues: 85 }, { pluginValuePlugins: 85 },
    { pluginValueValues: -1 }, { pluginValuePlugins: 1.5 }, { pluginValueFormats: 3 }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// The countdown alerts' fields: a count, a boolean and the app's own codes, never another kind,
// plugin or name. The count refuses more than 12, one of each kind with Calendar Enhanced, which
// waits for a later release (11 kinds until then); the codes are strings, so a Look, a Show seconds
// or a Check when added later passes.
Deno.test("the countdown fields are accepted and kept", () => {
  const countdowns = {
    countdowns: 12, countdownCalendar: false, countdownLooks: "both,text,icon",
    countdownSeconds: "lastMinute,always", countdownChecks: "auto,schedule,always",
  };
  assertEquals(storedSettings(countdowns), countdowns);
  assertEquals(storedSettings({ countdowns: 0, countdownLooks: "", countdownSeconds: "", countdownChecks: "" }),
    { countdowns: 0, countdownLooks: "", countdownSeconds: "", countdownChecks: "" });
  assertEquals(storedSettings({ countdownChecks: "later" }), { countdownChecks: "later" });
  for (const settings of [{ countdowns: 13 }, { countdowns: -1 }, { countdowns: 1.5 },
    { countdownCalendar: "true" }, { countdownLooks: 3 }, { countdownSeconds: ["always"] }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// The big alerts' After a flick (docs/adr/0012-big-alerts-answer-a-flick.md): the rain alert's and
// the countdowns' choices, the app's own codes, kept as strings; and Double flick to dismiss (the
// ADR's amendment of 2026-12-06), a boolean of its own, which the phone sends only as false.
Deno.test("the big alerts' After a flick fields and Double flick to dismiss are accepted and kept", () => {
  const flicks = { rainAlertFlick: "icon", countdownFlicks: "keep,icon" };
  assertEquals(storedSettings(flicks), flicks);
  const off = { rainAlertFlick: "keep", countdownFlicks: "icon", alertFlickDismiss: false };
  assertEquals(storedSettings(off), off);
  assertEquals(storedSettings({ alertFlickDismiss: true }), { alertFlickDismiss: true });
  for (const settings of [{ rainAlertFlick: true }, { countdownFlicks: ["keep", "icon"] }, { alertFlickDismiss: "false" },
    { alertFlickDismiss: 0 }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// The Weather tab fields: a toggle, an age in whole days and a count of saved places. The
// count has no max, so a page that saves more places is no 400; what no phone sends is.
Deno.test("the Weather tab fields are accepted and kept", () => {
  const tab = { startOnWeatherTab: true, weatherTabSeenDays: 0, weatherTabPlaces: 3 };
  assertEquals(storedSettings(tab), tab);
  assertEquals(storedSettings({ weatherTabSeenDays: 400, weatherTabPlaces: 5 }),
    { weatherTabSeenDays: 400, weatherTabPlaces: 5 });
  for (const settings of [{ weatherTabSeenDays: -1 }, { weatherTabSeenDays: 1.5 },
    { weatherTabPlaces: -1 }, { startOnWeatherTab: "true" }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// The settings page's warnings (3.5.0): each kind's letter with its count after it where there is
// more than one, the app's own codes, kept as a string, so a kind added later passes; '' for none.
Deno.test("the warnings' kinds and counts are accepted and kept", () => {
  assertEquals(storedSettings({ warnings: "lg3" }), { warnings: "lg3" });
  assertEquals(storedSettings({ warnings: "" }), { warnings: "" }, "none listed");
  assertEquals(storedSettings({ warnings: "l2c2n2r2a2kjpogifdws" }), { warnings: "l2c2n2r2a2kjpogifdws" },
    "the longest: the page's 20 warnings");
  assertEquals(storedSettings({ warnings: "z" }), { warnings: "z" }, "a later kind's letter");
  for (const settings of [{ warnings: 3 }, { warnings: ["k"] }, { warnings: { k: 1 } }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// Bold values (3.5.0), a switch: true while every value prints bold. The two Bold rows it took
// the place of, which the apps before 3.5.0 still send, are kept as they come.
Deno.test("Bold values is accepted and kept, and so are the Bold rows older apps send", () => {
  assertEquals(storedSettings({ statusBoldAll: true }), { statusBoldAll: true });
  assertEquals(storedSettings({ statusBoldAll: false }), { statusBoldAll: false });
  const older = { threshPhoneBatteryBoldMode: "always", threshConditionBoldMode: "off" };
  assertEquals(storedSettings(older), older);
  assertEquals(storedSettings({ statusBoldAll: "all" }), null, "the Bold card's old word is no switch");
});

// Color by temperature, a switch on the color watches: true while the first graph's temperature
// line has colors of its own below freezing and from 30 °C up, each reported as picked or
// "default". A black and white watch sends none.
Deno.test("Color by temperature and the temperature's colors are accepted and kept", () => {
  assertEquals(storedSettings({ colorByTemp: true }), { colorByTemp: true });
  assertEquals(storedSettings({ colorByTemp: false }), { colorByTemp: false });
  assertEquals(storedSettings({ colorByTemp: "red" }), null, "a word is no switch");
  const colors = { tempLineColor: "default", tempColdColor: "#00AAFF", tempHotColor: "#FF5500" };
  assertEquals(storedSettings(colors), colors);
});

// Daily summary (ADR 0015), each screen's in one number while a screen shows it: 0 without it,
// else 100000 with Stack high and low + 10000 with Bold values + its place * 1000 + its days * 100
// + 10 with Weather icons + 1 with Weekdays.
Deno.test("Daily summary's screens are accepted and kept", () => {
  const screens = { dailySummary0: 2511, dailySummary1: 0, dailySummary2: 6300 };
  assertEquals(storedSettings(screens), screens);
  const bold = { dailySummary0: 12511, dailySummary1: 16300, dailySummary2: 0 };
  assertEquals(storedSettings(bold), bold, "with Bold values");
  const stacked = { dailySummary0: 112511, dailySummary1: 102301, dailySummary2: 0 };
  assertEquals(storedSettings(stacked), stacked, "with Stack high and low");
  assertEquals(storedSettings({ dailySummary0: 9999 }), { dailySummary0: 9999 }, "a later place or look");
  for (const settings of [{ dailySummary0: -1 }, { dailySummary1: 2.5 }, { dailySummary2: "2511" }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// Each screen's Forecast length (docs/adr/0016), the option its forecast graph draws: 12, 24, 48 (the
// long span), 72 or 120, 0 for a screen without the forecast graph. The graph's own length, which
// the apps before it send, is kept as it comes.
Deno.test("each screen's Forecast length is accepted and kept, and so are the graph lengths older apps send", () => {
  const screens = { graphLength0: 24, graphLength1: 120, graphLength2: 0 };
  assertEquals(storedSettings(screens), screens);
  assertEquals(storedSettings({ graphLength0: 168 }), { graphLength0: 168 }, "a later length");
  const older = { forecastHours: 48, graphStyleCount: 2, graphStyle2Hours: 24 };
  assertEquals(storedSettings(older), older);
  for (const settings of [{ graphLength0: -1 }, { graphLength1: 2.5 }, { graphLength2: "24" }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// Each screen's graph display (docs/adr/0017) in one number: High and low (1 On axis, 2 On graph, 3
// Off) * 100 + the grid lines (0 off, else 1 + Grid line values' choice) * 10 + 1 with Day / night
// shading, 0 for a screen without the forecast graph. The first graph's High and low and grid,
// which the apps before it send, are kept as they come.
Deno.test("each screen's graph display is accepted and kept, and so are the first graph's values older apps send", () => {
  const screens = { graphDisplay0: 201, graphDisplay1: 151, graphDisplay2: 0 };
  assertEquals(storedSettings(screens), screens);
  assertEquals(storedSettings({ graphDisplay0: 461 }), { graphDisplay0: 461 }, "a later place or choice");
  const older = { forecastAxisNumbers: "graph", grid: 4, dayNightShading: true };
  assertEquals(storedSettings(older), older);
  for (const settings of [{ graphDisplay0: -1 }, { graphDisplay1: 2.5 }, { graphDisplay2: "201" }]) {
    assertEquals(storedSettings(settings), null, JSON.stringify(settings));
  }
});

// The settings this schema dropped (each read the same on every 2.6 watch, and provider
// repeats the event's own) are still sent by the apps in the field. The strip step drops
// them, so those apps keep posting whichever of them and this function deploys first.
Deno.test("a retired setting an older app still sends is dropped, never a 400", () => {
  const retired = {
    tempSlotSeparator: "brackets", tempSlotSeparatorSpaced: true, tempSlotOrder: "feels",
    uvSlotSeparator: "custom", uvSlotSeparatorSpaced: false, uvSlotOrder: "max",
    uvSlotNextDayMark: "star", aqiSlotDisplay: "both", windSlotDirection: true,
    pressureSlotUnit: true, countdownSlotUnit: true, dewSlotUnit: false, configTheme: "dark",
    provider: "dwd", precipLineFrom: "top", cloudLineFrom: "bottom", windLineFrom: "top",
    uvLineFrom: "bottom", rainBarFrom: "top", radarBarFrom: "bottom", radarEnabled: true,
  };
  assertEquals(storedSettings({ ...retired, theme: "dark" }), { theme: "dark" });
});
