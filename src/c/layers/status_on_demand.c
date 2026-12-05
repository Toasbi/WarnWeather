// Every include stays ABOVE the WW_ON_DEMAND guard, on purpose: waf's dependency
// scanner does not evaluate -D macros, so an `#include <pebble.h>` inside the guard
// would be invisible to it and this file could compile before the generated
// src/resource_ids.auto.h exists (night_light.c records the failure). Including a
// header emits no code, so aplite still compiles this file to an empty object.
#include <pebble.h>
#include <stdio.h>
#include <string.h>
#include "status_on_demand.h"
#include "../appendix/alert_flick.h"
#include "battery_item.h"
#include "status_highlight.h"
#include "status_row.h"
#include "status_row_icons.h"
#include "c/appendix/status_row_layout.h"
#include "status_on_demand_slots.h"
#include "status_sig.h"
#include "../appendix/config.h"
#include "../appendix/persist.h"
#include "../appendix/rain_countdown.h"
#include "../appendix/snooze.h"
#include "../appendix/status_threshold.h"
#include "../appendix/theme.h"
#include "../services/watch_services.h"

#if defined(WW_ON_DEMAND)

// Glyph keys: the metric icons and the moons are their StatusIconId (to STATUS_ICON_MAX), the
// system glyphs and Heavy rain their in-memory ids (status_icon_size.h); the rain alert's glyph
// is its bucket's (status_rain_glyph), so drizzle -> rain swaps the glyph, and a Rain alert
// shares the condition icon's drawing; the Moon phase item shares the Moon phase slot's.
// Quiet time, one Bluetooth variant, rain, the five metric kinds and the moon: every item
// but the drawn Battery and Sleep.
#define GLYPH_SLOTS 9
_Static_assert(GLYPH_SLOTS == OD_ITEM_COUNT - 2, "one glyph slot per item with a glyph");

struct StatusOnDemandCache {
    StatusIcon images[GLYPH_SLOTS];
    uint8_t keys[GLYPH_SLOTS];   // 0 = free
    int16_t target_h;
    GColor fg;
};

// NULL on OOM: the glyph items then measure text-only (or not at all) until a later
// draw manages to allocate; the procedural Battery and Sleep need no glyph.
static StatusOnDemandCache *cache_create(void) {
    StatusOnDemandCache *cache = malloc(sizeof(StatusOnDemandCache));
    if (cache) { memset(cache, 0, sizeof(*cache)); }
    return cache;
}

static void evict(StatusOnDemandCache *cache, int slot) {
    cache->images[slot] = (StatusIcon){ 0, 0, 0 };
    cache->keys[slot] = 0;
}

void status_on_demand_release(StatusOnDemandRow *row) {
    if (!row->cache) { return; }
    for (int i = 0; i < GLYPH_SLOTS; i++) { evict(row->cache, i); }
    free(row->cache);
    row->cache = NULL;
}

// The Bluetooth glyph's ink, `hue` PictonBlue connected and red disconnected. The
// light theme draws it in the foreground — a saturated blue reads poorly on a white
// strip; a dark colour theme keeps the hue, and B&W collapses to the foreground
// through theme_pick().
static GColor bt_ink(GColor hue) {
    return theme_is_light() ? theme_fg() : theme_pick(hue, theme_fg());
}

static int find_key(const StatusOnDemandCache *cache, uint8_t key) {
    for (int i = 0; i < GLYPH_SLOTS; i++) {
        if (cache->keys[i] == key) { return i; }
    }
    return -1;
}

// Make the cache hold exactly the glyphs in `keys` (n of them, 0 for none): load each at
// `target_h` (the row's icon tier, through status_row_icons_load) and EVICT every cached glyph no
// longer wanted — resident only while its item is active, so an idle bar holds no
// glyph heap. The foreground and the icon height are part of the key: a theme or tier
// change reloads the glyphs.
static void ensure(StatusOnDemandCache *cache, const uint8_t *keys, int n, int target_h) {
    GColor fg = theme_fg();
    bool env = target_h != cache->target_h || !gcolor_equal(fg, cache->fg);
    for (int i = 0; i < GLYPH_SLOTS; i++) {
        uint8_t key = cache->keys[i];
        if (key == 0) { continue; }
        bool wanted = false;
        for (int k = 0; k < n; k++) {
            if (keys[k] == key) { wanted = true; }
        }
        if (env || !wanted) { evict(cache, i); }
    }
    cache->target_h = (int16_t)target_h;
    cache->fg = fg;
    for (int k = 0; k < n; k++) {
        uint8_t key = keys[k];
        if (key == 0 || find_key(cache, key) >= 0) { continue; }
        int slot = find_key(cache, 0);
        if (slot < 0) { break; }   // unreachable: at most GLYPH_SLOTS distinct keys
        // A load that finds no drawing leaves the slot free, so the next draw — the
        // minute's redraw at the latest — tries again; until then the item measures
        // text-only, or not at all (Bluetooth, Quiet time).
        cache->images[slot] = status_row_icons_load(key, target_h);
        if (cache->images[slot].resource) { cache->keys[slot] = key; }
    }
}

static StatusIcon image_for(const StatusOnDemandCache *cache, uint8_t key) {
    const StatusIcon none = { 0, 0, 0 };
    if (!cache || key == 0) { return none; }
    int slot = find_key(cache, key);
    return slot >= 0 ? cache->images[slot] : none;
}

#if defined(WW_ALERT_FLICK)
// emery: the rain alert as a flick left it (appendix/alert_flick.h), while it is a big alert, its
// Text look: left out, or its icon alone, which gives its side's slot back. What the row reports
// of it into s->rain_flick (STATUS_OD_FLICK_RAIN*).
static void flick_rain(StatusOnDemandState *s, const uint8_t blob[THRESH_SCRATCH_BYTES]) {
    if (!s->active[OD_RAIN] || s->rain_display != THRESH_RAIN_DISPLAY_TEXT) { return; }
    const bool icon = status_threshold_rain_flick_icon(blob);
    const AlertState state = alert_flick_rain(alert_flick_live(), icon);
    if (state == ALERT_DISMISSED) {
        s->active[OD_RAIN] = false;
        return;
    }
    if (state == ALERT_ICON) {
        s->rain_display = THRESH_RAIN_DISPLAY_ICON;
        s->rain_replaces = false;
        s->rain_flick = STATUS_OD_FLICK_RAIN | STATUS_OD_FLICK_RAIN_SHRUNK;
    } else {
        s->rain_flick = STATUS_OD_FLICK_RAIN | (icon ? STATUS_OD_FLICK_RAIN_SHRINKS : 0);
    }
}
#endif

// Everything that decides what the bar's items draw: which item sits on which side
// of `bar`, which of them are active, what they show and the glyph each draws (the
// Bluetooth rune or its crossed one, Quiet time's, the rain's drops by their bucket, a
// metric alert's icon, the moon's picture; none for the drawn Battery and Sleep). Beside
// the battery state (the Battery item's charge, and whether the slots' battery glyph keeps
// its bolt lane), only what an assigned item needs is read — the link for Bluetooth, the
// radar cache for Rain, the entries for a metric alert, the levels word for the Moon phase
// — so a bar without items costs a cell read per item and a battery peek. The moon comes
// from `levels`, the pass's levels word.
// The rain alert comes from the cache rain_countdown_refresh() keeps, every pass —
// O(1) and flash-free — which is why a bar with items is refreshed on the minute tick
// and after a radar rescan; the metric alerts from the stored tuple (one flash read —
// app_message.c has already checked it with alert_set_bytes_ok). Returns the tuple
// bytes read into s->bytes: 0 when none is stored, or the bar has no metric item; -1
// when the bar has no item at all.
static int collect(StatusOnDemandState *s, int bar, const uint8_t blob[THRESH_SCRATCH_BYTES],
                   int levels) {
    memset(&s->set, 0, sizeof(s->set));
    memset(s->key, 0, sizeof(s->key));
    s->rain_display = THRESH_RAIN_DISPLAY_TEXT;
    s->battery_value = false;
    s->rain_replaces = status_threshold_rain_replaces(blob);
    s->moon_day = 0;
    s->ticks = false;
#if defined(WW_ALERT_FLICK)
    s->rain_flick = 0;
#endif
    BatteryChargeState bs = watch_services_battery_state();
    s->charge = bs.charge_percent;
    s->charging = bs.is_charging || bs.is_plugged;
    int assigned = 0;   // bit 0: an item sits on this bar; bit 1: a metric item does
    for (int item = 0; item < OD_ITEM_COUNT; item++) {
        s->side[item] = (uint8_t)status_threshold_on_demand_side(blob, bar, item);
        s->active[item] = false;
        if (s->side[item] != OD_SIDE_NONE) {
            assigned |= od_item_is_metric(item) ? 3 : 1;
            s->ticks |= od_item_ticks(item);
        }
    }
    if (s->side[OD_BATTERY] != OD_SIDE_NONE) {
        s->battery_value = status_threshold_battery_value(blob);
        s->active[OD_BATTERY] = status_threshold_battery_low(s->charge,
                                                             status_threshold_battery_level(blob));
    }
    if (s->side[OD_BLUETOOTH] != OD_SIDE_NONE) {
        const Config *cfg = config_get();
        bool connected = connection_service_peek_pebble_app_connection();
        bool show = cfg && (connected ? cfg->show_bt : cfg->show_bt_disconnect);
        s->key[OD_BLUETOOTH] = show ? (connected ? STATUS_ROW_ICON_BT : STATUS_ROW_ICON_BT_OFF) : 0;
        s->active[OD_BLUETOOTH] = show;
    }
    if (s->side[OD_QUIET_TIME] != OD_SIDE_NONE) {
        s->active[OD_QUIET_TIME] = quiet_time_is_active();
        s->key[OD_QUIET_TIME] = s->active[OD_QUIET_TIME] ? STATUS_ROW_ICON_QUIET : 0;
    }
    if (s->side[OD_SLEEP] != OD_SIDE_NONE) {
        s->active[OD_SLEEP] = persist_get_is_sleeping();
    }
    if (s->side[OD_RAIN] != OD_SIDE_NONE) {
        s->rain_display = status_threshold_rain_display(blob);
        s->active[OD_RAIN] = rain_countdown_get(&s->rain, watch_services_now());
#if defined(WW_ALERT_FLICK)
        flick_rain(s, blob);
#endif
        s->key[OD_RAIN] = s->active[OD_RAIN] ? status_rain_glyph(s->rain.bucket) : 0;
    }
    if (s->side[OD_MOON] != OD_SIDE_NONE) {
        // The phone baked the day's moon into the levels word, which it judges with the
        // levels (status_threshold.h).
        OdMoon moon;
        s->active[OD_MOON] = od_moon_of(levels, &moon);
        if (s->active[OD_MOON]) {
            s->key[OD_MOON] = (uint8_t)(STATUS_ICON_MOON_NEW + moon.picture);
            s->moon_day = moon.day;
        }
    }
    if (!(assigned & 2)) { return assigned - 1; }   // no metric item: 0, or -1 for none
    const int n = persist_get_alert_entries(s->bytes, sizeof(s->bytes));   // >= 0
    alert_set_parse(s->bytes, (size_t)n, &s->set);
    for (int item = OD_GUST; item <= OD_WIND; item++) {
        const AlertEntry *e = alert_set_entry(&s->set, item);
        s->active[item] = s->side[item] != OD_SIDE_NONE && e;
        s->key[item] = s->active[item] ? alert_set_item_icon(item) : 0;
    }
    return n;
}

// The active item's text on `lane` into `buf` ("" = none), and the font it prints in:
// the Battery's "8%" with the Look Icon + value (off with the values), the rain
// alert's text or its minutes (alert_set_rain_text), each bold when its bit in the blob
// says so (status_threshold_battery_bold, status_threshold_rain_bold), a metric entry's
// alert_set_lane — its value inside tomorrow's mark, in bold when its look says so
// (danger, warn per the kind's Bold mode, 'Always') — and the Moon phase's tomorrow mark,
// on every lane: a mark is no value. Bluetooth, Quiet time and Sleep have no text; the
// mark never bolds.
static GFont item_text(const StatusOnDemandState *s, int item, int lane,
                       const StatusOnDemandEnv *env, char *buf, size_t cap) {
    buf[0] = '\0';
    int rd;
    bool values;
    od_lane_look(s->rain_display, lane, &rd, &values);
    if (item == OD_BATTERY) {
        if (s->battery_value && values) { snprintf(buf, cap, "%d%%", s->charge); }
        return env->fonts[status_threshold_battery_bold(env->blob)];
    }
    if (item == OD_RAIN) {
        if (rd != THRESH_RAIN_DISPLAY_ICON) {
            alert_set_rain_text(&s->rain, rd == THRESH_RAIN_DISPLAY_MINUTES, buf, cap);
        }
        return env->fonts[status_threshold_rain_bold(env->blob)];
    }
    if (item == OD_MOON) {
        // The mark alone: an entry of the moon's day with no value bytes.
        const AlertEntry mark = { .day = s->moon_day };
        alert_set_lane(&mark, false, buf, cap);
        return env->fonts[0];
    }
    const AlertEntry *e = alert_set_entry(&s->set, item);
    if (!e) { return env->fonts[0]; }
    alert_set_lane(e, values, buf, cap);
    return status_threshold_look(env->blob, e->kind, e->level).bold
        ? env->fonts[1] : env->fonts[0];
}

// The width of active item `item`'s glyph: the battery's, Sleep's square, a cached
// glyph's bounds; 0 = no glyph. Needs the glyphs, so ensure() runs first. The measure
// and the paint both ask it, in the same draw, so they agree.
static int16_t item_icon_w(const StatusOnDemandRow *row, const StatusOnDemandState *s,
                           const StatusOnDemandEnv *env, int item) {
    if (item == OD_BATTERY) { return battery_item_width(env->icon_h, s->charging); }
    if (item == OD_SLEEP) { return env->icon_h; }
    return status_row_icons_width(image_for(row->cache, s->key[item]));
}

// The width of a lane's text `buf` in `font`. A lane's text is never cut: measured in a
// box no text reaches. The measure takes it into the footprint, and the paint reads it
// back out of that (paint_item), so it draws each lane at the width the layout placed.
static int16_t lane_text_w(const char *buf, GFont font) {
    return status_row_text_w(buf, font, 1000, 100);
}

// Measure `item`'s footprint on every lane into `w` (od_item_footprint: a boxed metric
// entry pads STATUS_ON_DEMAND_BOX_PAD_X a side).
static void measure(const StatusOnDemandState *s, const StatusOnDemandRow *row,
                    const StatusOnDemandEnv *env, int item, int16_t w[OD_LANES]) {
    const int16_t icon_w = item_icon_w(row, s, env, item);
    for (int lane = 0; lane < OD_LANES; lane++) {
        char buf[ALERT_SET_LANE_CAP];
        GFont font = item_text(s, item, lane, env, buf, sizeof(buf));
        int16_t tw = lane_text_w(buf, font);
        int16_t fw = od_item_footprint(icon_w, tw, od_item_boxed(item),
                                       STATUS_ON_DEMAND_BOX_PAD_X);
        // A lane with nothing left to draw keeps the lane before's width: it can give
        // nothing more.
        if (fw <= 0 && lane > 0) { fw = w[lane - 1]; }
        w[lane] = fw;
    }
}

// The items' inputs beyond the blob, as an explicit list: the live state, the entries
// tuple as stored, and the rain alert's numbers. The charge only while Battery is
// active, and the minutes and whether it rains only while the rain look prints them,
// or an idle Battery or an icon-only rain alert would repaint every minute for nothing.
uint16_t status_on_demand_fold(StatusOnDemandRow *row, uint16_t sig, int bar,
                               const uint8_t blob[THRESH_SCRATCH_BYTES], int levels) {
    StatusOnDemandState s;
    const int n = collect(&s, bar, blob, levels);
    row->assigned = n >= 0;
    row->ticks = s.ticks;
#if defined(WW_ALERT_FLICK)
    row->flick_rain = s.rain_flick;
#endif
    if (n < 0) {
        // Nothing can draw here: give the glyphs back now rather than at teardown.
        status_on_demand_release(row);
        return sig;
    }
    // One fold: what an inactive item would add stays 0, so it changes nothing.
    const bool batt = s.active[OD_BATTERY];
    const bool rain = s.active[OD_RAIN];
    const bool text = rain && s.rain_display != THRESH_RAIN_DISPLAY_ICON;
    uint8_t live[] = { (uint8_t)batt, s.key[OD_BLUETOOTH], (uint8_t)s.active[OD_QUIET_TIME],
                         (uint8_t)s.active[OD_SLEEP], (uint8_t)rain,
                         batt ? s.charge : 0, (uint8_t)(batt && s.charging),
                         rain ? s.rain.bucket : 0, text ? s.rain.mins : 0,
                         (uint8_t)(text && s.rain.raining), s.key[OD_MOON], s.moon_day };
    sig = sig_fold(sig, live, sizeof(live));
#if defined(WW_ALERT_FLICK)
    // emery: what a flick left of the rain alert, which its numbers can't always tell.
    sig = sig_fold(sig, &s.rain_flick, 1);
#endif
    return sig_fold(sig, s.bytes, (size_t)n);
}

void status_on_demand_collect(const StatusOnDemandRow *row, StatusOnDemandPass *pass,
                              int bar, const uint8_t blob[THRESH_SCRATCH_BYTES], int levels) {
    if (row->assigned && bar >= 0) {
        collect(&pass->state, bar, blob, levels);
    } else {
        memset(&pass->state.set, 0, sizeof(pass->state.set));   // no slot merges an alert
    }
}

void status_on_demand_layout(StatusOnDemandRow *row, StatusOnDemandPass *pass,
                             const StatusOnDemandEnv *env, StatusRowSlot slots[3],
                             StatusSlotMeasure m[3], StatusSlotPlace places[3],
                             int16_t content_w) {
    pass->any = false;
    if (!row->assigned || env->bar < 0) {
        status_row_layout(content_w, m, places);
        return;
    }
    StatusOnDemandState *s = &pass->state;
    // The glyphs the active items need (s->key: at most GLYPH_SLOTS distinct ones, the
    // rest 0); the cache is created by the first draw that has one, and emptied of the
    // rest by every draw.
    bool any_key = false;
    for (int item = 0; item < OD_ITEM_COUNT; item++) { any_key |= s->key[item] != 0; }
    if (!row->cache && any_key) { row->cache = cache_create(); }
    if (row->cache) {
        ensure(row->cache, s->key, OD_ITEM_COUNT, env->icon_h);
    }
    // Each side's active items, nearest the side's own slot first: the item order is
    // the priority.
    memset(pass->sides, 0, sizeof(pass->sides));
    for (int item = 0; item < OD_ITEM_COUNT; item++) {
        if (!s->active[item]) { continue; }
        int16_t w[OD_LANES];
        measure(s, row, env, item, w);
        if (w[0] <= 0) { continue; }   // nothing to draw (a glyph that failed to load)
        const int d = s->side[item] == OD_SIDE_LEFT ? 0 : 1;
        OdSideIn *side = &pass->sides[d];
        int i = side->n++;
        // The alert the side's own slot (0 left, 2 right) merged stands in for that slot
        // only (on_demand.h).
        if (item == slots[2 * d].merged_item) { side->merged = (uint8_t)(i + 1); }
        side->rank[i] = (uint8_t)item;
        for (int lane = 0; lane < OD_LANES; lane++) { side->w[lane][i] = w[lane]; }
    }
    if (pass->sides[0].n == 0 && pass->sides[1].n == 0) {
        status_row_layout(content_w, m, places);
        return;
    }
    // The slots' short forms, measured now that a side has something to show.
    StatusOdFamilies f;
    f.charging = s->charging;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], env, content_w); }
    // A rain alert that replaces its side's slot: that slot is laid out as empty, so it
    // does not show and the side's items start at the edge. A countdown's slot stays.
    if (s->rain_replaces) {
        od_replace_slots(f.in, pass->sides, (uint8_t)(STATUS_ROW_HOLDS_COUNTDOWN(&slots[0])
                         | (STATUS_ROW_HOLDS_COUNTDOWN(&slots[2]) << 2)));
    }
    const int8_t bleed[2] = { env->bleed_left, 0 };
    // W7: a slot of this bar that shows the watch battery (the glyph or the Battery %,
    // anywhere) already says what the Battery item would, whatever its Look, so the
    // item stands in only once the layout has hidden every such slot.
    uint8_t battery_slots = 0;
    for (int i = 0; i < 3 && s->active[OD_BATTERY]; i++) {
        if (od_slot_shows_battery(slots[i].slot.kind)) { battery_slots |= (uint8_t)(1 << i); }
    }
    od_layout(content_w, f.in, pass->sides, bleed, battery_slots, &pass->layout);
#if defined(WW_COUNTDOWNS)
    // emery: and again where the countdowns after the slots' texts give their names up for a slot
    // the layout hid (status_od_nameless), kept where that gains a slot. The second layout is
    // the pass's too, in the paint scratch: the draw's stack is at its deepest here.
    if (status_od_nameless(&f, slots, pass->sides, &pass->layout)) {
        od_layout(content_w, f.in, pass->sides, bleed, battery_slots, &pass->again);
        if (status_od_gains(&pass->layout, &pass->again)) {
            pass->layout = pass->again;
        } else {
            status_od_name_back(&f, slots);
        }
    }
#endif
    // Each slot draws the member the layout picked: its measure (the boxes and the
    // paint read it) and its text, derived again as status_od_family() derived it and
    // written over the full one.
    for (int i = 0; i < 3; i++) {
        places[i] = pass->layout.place[i];
        uint8_t v = pass->layout.variant[i];
        if (v == 0 || v >= f.in[i].n) { continue; }
        status_od_take(&f, i, v, &slots[i], &m[i]);
    }
    pass->any = true;
}

// Paint one item at content-absolute `x`, `w` wide (its footprint on `lane`). Its parts
// are derived again as measure() derived them: the same state, glyphs and text; the
// text's width from `w`.
static void paint_item(GContext *ctx, const StatusOnDemandRow *row,
                       const StatusOnDemandState *s, const StatusOnDemandEnv *env,
                       int item, int lane, int16_t x, int16_t w) {
    char buf[ALERT_SET_LANE_CAP];
    GFont font = item_text(s, item, lane, env, buf, sizeof(buf));
    int16_t icon_w = item_icon_w(row, s, env, item);
    int16_t icon_x = (int16_t)(x + (od_item_boxed(item) ? STATUS_ON_DEMAND_BOX_PAD_X : 0));
    int16_t text_x = (int16_t)(icon_x + icon_w + (icon_w > 0 ? STATUS_ROW_ICON_TEXT_GAP : 0));
    // The text's width is what the footprint leaves it (od_item_footprint backwards):
    // the measure took the footprint from this same text in this draw.
    int16_t text_w = buf[0] == '\0' ? 0 : (int16_t)(x + w - text_x - (od_item_boxed(item)
        ? STATUS_ON_DEMAND_BOX_PAD_X - OD_TEXT_TRAIL_SPACING : 0));
    if (od_item_text_first(item) && text_w > 0) {
        // The text first, then the glyph at the footprint's end: the same footprint the
        // other way round (such an item is never boxed).
        text_x = x;
        icon_x = (int16_t)(x + w - icon_w);
        text_w = (int16_t)(icon_x - x - (icon_w > 0 ? STATUS_ROW_ICON_TEXT_GAP : 0));
    }
    int16_t icon_top = (int16_t)(env->glyph_cy - env->icon_h / 2);
    StatusPaint paint = status_paint_theme();
    // A metric entry is boxed at DANGER always (filled) and at WARN per its kind's
    // warn look, painted as its slot would be (status_highlight_paint), judged at the
    // entry's real level — the slot's Highlight switch does not touch the alert. The
    // box IS the footprint: the padding was measured in either way, so the widths do
    // not shift when a box appears.
    if (od_item_boxed(item)) {
        const AlertEntry *e = alert_set_entry(&s->set, item);
        ThreshLook look = status_threshold_look(env->blob, e->kind, e->level);
        if (look.box != THRESH_BOX_NONE) {
            StatusHighlightExtent v = status_highlight_extent(
                env->band.origin.y, env->band.size.h, env->glyph_cy, env->content_h,
                env->top_strip, text_w > 0 && status_text_has_descender(buf));
            paint = status_highlight_paint(ctx, GRect(x, v.y, w, v.h), look);
        }
    }
    if (item == OD_BATTERY) {
        battery_item_draw(ctx, GPoint(icon_x, icon_top), env->icon_h, s->charge, s->charging, paint.ink);
    } else if (item == OD_SLEEP) {
        snooze_draw(ctx, GRect(icon_x, icon_top, env->icon_h, env->icon_h), paint.ink);
    } else {
        const uint8_t key = s->key[item];
        const StatusIcon image = image_for(row->cache, key);
        if (image.resource) {
            StatusPaint glyph = paint;
            if (item == OD_BLUETOOTH) {
                glyph.ink = bt_ink(key == STATUS_ROW_ICON_BT ? GColorPictonBlue : GColorRed);
            }
            status_row_icons_draw(ctx, image, icon_x, env->glyph_cy, glyph);
        }
    }
    if (text_w > 0 && buf[0] != '\0') {
        // The frame is the lane's whole measured width: the trailing letter spacing a
        // boxed footprint leaves out is blank and sits inside the pad, so the text
        // never ellipsises against the width it was measured at.
        int16_t band_bottom = (int16_t)(env->band.origin.y + env->band.size.h);
        graphics_context_set_text_color(ctx, paint.ink);
        graphics_draw_text(ctx, buf, font,
            GRect(text_x, env->text_y, text_w, (int16_t)(band_bottom - env->text_y)),
            GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
    }
}

void status_on_demand_paint(GContext *ctx, const StatusOnDemandRow *row,
                            const StatusOnDemandPass *pass, const StatusOnDemandEnv *env) {
    if (!pass->any) { return; }
    const OdLayout *l = &pass->layout;
    for (int d = 0; d < 2; d++) {
        const OdSideIn *side = &pass->sides[d];
        for (int k = l->first[d]; k < l->first[d] + l->n[d]; k++) {
            if (k + 1 == l->skip[d]) { continue; }   // the merged alert its slot says
            paint_item(ctx, row, &pass->state, env, side->rank[k], l->lane[d],
                       (int16_t)(env->x + l->item_x[d][k]), side->w[l->lane[d]][k]);
        }
    }
}

#endif
