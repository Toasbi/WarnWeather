// Host-run golden-rect tests for src/c/windows/layout.c.
// Build & run via scripts/test-c.sh (compiled twice: bare and -DPBL_PLATFORM_EMERY).
// "dump" arg prints actuals in table form for updating goldens deliberately.
#include <stdio.h>
#include <string.h>
#include "c/appendix/status_metrics.h"
#include "c/layers/calendar_metrics.h"
#include "c/windows/layout.h"
#include "c/appendix/daily_summary.h"   // emery: Daily summary's place and height

// The calendar's date font content height (CALENDAR_FONT_KEY: Gothic 18, emery Gothic 24).
#ifdef PBL_PLATFORM_EMERY
#define STATUS_CAL_FONT_H 24
#else
#define STATUS_CAL_FONT_H 18
#endif

static int s_failures = 0;
static int s_dump = 0;

static void check(const char *name, GRect got, int x, int y, int w, int h) {
    if (s_dump) {
        printf("    check(\"%s\", L.%s, %d, %d, %d, %d);\n",
               name, strchr(name, '.') + 1, got.origin.x, got.origin.y, got.size.w, got.size.h);
        return;
    }
    if (got.origin.x != x || got.origin.y != y || got.size.w != w || got.size.h != h) {
        printf("FAIL %s: got (%d,%d,%d,%d) want (%d,%d,%d,%d)\n", name,
               got.origin.x, got.origin.y, got.size.w, got.size.h, x, y, w, h);
        s_failures++;
    }
}

#ifdef PBL_PLATFORM_EMERY
#define BOUNDS GRect(0, 0, 200, 228)
#define FC_BAND_H 24
#else
#define BOUNDS GRect(0, 0, 144, 168)
#define FC_BAND_H 20
#endif

// The shipping ROBOTO metrics from src/c/layers/clock_ink.h. Roboto is the default font AND the
// one the retired clock lifts were hand-tuned on, so wherever the solver reproduces a golden
// below unchanged, that is the pre-change pixel being preserved rather than a coincidence.
#ifdef PBL_PLATFORM_EMERY
#define INK ((ClockInk){ 2, 46 })
#else
#define INK ((ClockInk){ 0, 35 })
#endif
#define MET(fc, ink) ((LayoutMetrics){ (int16_t)(fc), (ink) })


// Pack a 10-bit wire value, mirroring view-cycle.js packSpec():
// tier<<8 | top<<6 | body<<4 | statusUpper<<2 | statusLower.
static uint16_t pack(int tier, int top, int body, int su, int sl) {
    return (uint16_t)(((tier & 3) << 8) | ((top & 3) << 6) | ((body & 3) << 4)
                    | ((su & 3) << 2) | (sl & 3));
}

// The custom-layout bits on top of pack(): clockOff(10) | stripOff(11) | order(12-15).
static uint16_t pack_custom(uint16_t base, int clock_off, int strip_off, int order) {
    return (uint16_t)(base | ((clock_off ? 1 : 0) << 10) | ((strip_off ? 1 : 0) << 11)
                    | ((order & 15) << 12));
}

// Custom layout v2: the ext word (view_spec_apply_ext).
// ext bits: bodySize 0-2 | topSize 3-5 | topKind 6 | align 7-8 (view-cycle.js packExt).
static uint16_t ext_word(int body_size, int top_size, int top_kind, int align) {
    return (uint16_t)((body_size & 7) | ((top_size & 7) << 3) | ((top_kind & 1) << 6)
                    | ((align & 3) << 7));
}

// The body fills (BODY present at its default size) — the one-fill rule's winner.
static bool spec_fills_body(const ViewSpec *s) {
    return s->body != BODY_NONE && s->body_size == BAND_SIZE_DEFAULT;
}

// unpack + apply_ext, the order main_window runs them in.
static ViewSpec unpack_ext(uint16_t wire, uint16_t ext) {
    ViewSpec s = view_spec_unpack(wire);
    view_spec_apply_ext(&s, ext);
    return s;
}

// Golden-test shim for the retired layout_compute() production wrapper: geometry for a
// plain calendar+forecast view at the given tier. `two_rows` picks a single upper forecast
// row (default views) or the dual health-upper + forecast-lower stack, matching the named
// view constants in src/pkjs/layout/domain/view-cycle.js.
static MainLayout layout_compute(GRect bounds, uint8_t tier, bool two_rows, int fc_band_h) {
    uint8_t wire_tier = (tier == LAYOUT_TIER_FULL) ? 3
                      : (tier == LAYOUT_TIER_COMPACT) ? 2 : 1;
    int su = two_rows ? STATUS_SRC_HEALTH : STATUS_SRC_FORECAST;
    int sl = two_rows ? STATUS_SRC_FORECAST : STATUS_SRC_NONE;
    ViewSpec spec = view_spec_unpack(pack(wire_tier, 1, 0, su, sl));
    return layout_compute_spec(bounds, &spec, MET(fc_band_h, INK));
}

static void golden_rects(void) {
    MainLayout L;
#ifndef PBL_PLATFORM_EMERY
    // ── non-emery (144x168), fc_band_h 20 ──
    L = layout_compute(BOUNDS, LAYOUT_TIER_FULL, false, FC_BAND_H);
    if (s_dump) printf("  FULL !dual\n");
    // top_status 17 = status_min_band_h(Gothic 18), the shortest clamp-free strip band; the
    // calendar follows it at y=15 and keeps its 45px / 3 rows, so the 2px come out of the
    // calendar->clock gap. Clock, status band and forecast are unchanged: they anchor to
    // CALENDAR_STATUS_HEIGHT, not to the strip's band.
    // 15, not the band's 17: calendar_y is the strip's INK height (status_strip_ink_h ==
    // 17 - STATUS_TOP_STRIP_LIFT), so the calendar's first painted row sits on the strip's
    // first unpainted one. Those 2 rows move from the calendar's top gap to its bottom one,
    // where the upper status row's line was 1px away — see calendar_status_clearance.
    check("full.top_status",   L.top_status,   0, 0, 144, 17);
    check("full.top",          L.top,          0, 15, 144, 45);
    check("full.status",       L.status,       0, 97, 144, 20);
    check("full.status_lower", L.status_lower, 0, 97, 144, 20);
    check("full.time",         L.time,         0, 58, 144, 45);
    check("full.bottom",       L.bottom,       0, 117, 144, 51);
    check("full.loading",      L.loading,      0, 97, 144, 71);
    check("full.radar",        L.radar,        0, 15, 144, 45);

    L = layout_compute(BOUNDS, LAYOUT_TIER_COMPACT, false, FC_BAND_H);
    if (s_dump) printf("  COMPACT !dual\n");
    check("compact.top",          L.top,          0, 15, 144, 30);
    // Lone status: 17 = status_min_band_h(Gothic 18) instead of the calendar_h/3 slot's 15,
    // bottom-anchored 3px into the clock band (time_y 58 + 3 - 17). Its bottom row stays 60 as
    // before, so the seated line does not move; the 2 extra px grow up into the calendar band.
    check("compact.status",       L.status,       0, 44, 144, 17);
    check("compact.status_lower", L.status_lower, 0, 44, 144, 17);
    check("compact.time",         L.time,         0, 58, 144, 45);
    check("compact.bottom",       L.bottom,       0, 103, 144, 65);
    check("compact.loading",      L.loading,      0, 103, 144, 65);
    check("compact.radar",        L.radar,        0, 15, 144, 30);

    L = layout_compute(BOUNDS, LAYOUT_TIER_NONE, false, FC_BAND_H);
    if (s_dump) printf("  NONE !dual\n");
    check("none.top",     L.top,     0, 15, 144, 0);   // calendar hidden; band top tracks the strip ink
    // Unchanged by the clock solver, and that is the point: NONE_TIME_DROP was hand-tuned on
    // Roboto and clock_seat_y() lands on the same row from the fonts alone (ink 21..55, the
    // strip's cap floor 9 above and the status row's cap top 9 below — MEASURED 21..55).
    check("none.time",    L.time,    0, 16, 144, 45);
    check("none.status",  L.status,  0, 59, 144, 22);
    check("none.bottom",  L.bottom,  0, 81, 144, 87);
    check("none.loading", L.loading, 0, 81, 144, 87);
    check("none.radar",   L.radar,   0, 81, 144, 87);

    L = layout_compute(BOUNDS, LAYOUT_TIER_COMPACT, true, FC_BAND_H);
    if (s_dump) printf("  COMPACT dual\n");
    // Dense upper band: HEIGHT unchanged at 15 — two stacked rows squeeze to the smaller
    // full-tier font (Gothic 14), for which the calendar_h/3 slot is already clamp-free.
    // POSITION 43 -> 44: every compact preset now seats its band's TOP on the same row
    // (time_y 58 - COMPACT_STATUS_TOP_ABOVE_CLOCK 14 == compactCal's 44) instead of hanging its
    // BOTTOM off the clock, which made the gap under the preset-independent calendar depend on
    // the band's own height and font. MEASURED before the change (basalt, compactDense via
    // layoutPreset=compactDense + radarMode=status): the calendar's last digit row ended on 42
    // and this row's text cap started on 46, one row closer than compactCal's 47 — and its
    // highlight box, which starts at the band top, sat on row 43 with the calendar's ink ending
    // on 42, i.e. touching. Both now match compactCal exactly. The 1px comes out of the row's
    // own air BELOW its ink (its tails ended 6 blank rows above the clock's ink, now 5); the
    // clock, the lower band and the forecast are untouched, as the goldens below pin.
    // 45 = shared anchor 44 + dense ink lift -1 (COMPACT_DENSE_ROW_INK_LIFT): the dense
    // row's Gothic-14 ink sat high in its slot (ink gaps 3 above / 6 below, emulator
    // audit 2026-08-15); dropping the band 1px centres it at 4 / 5.
    check("dualc.status",       L.status,       0, 45, 144, 15);
    check("dualc.status_lower", L.status_lower, 0, 97, 144, 20);   // == full-mode weather band
    check("dualc.bottom",       L.bottom,       0, 117, 144, 51);  // == full-mode forecast
    check("dualc.loading",      L.loading,      0, 117, 144, 51);

    L = layout_compute(BOUNDS, LAYOUT_TIER_NONE, true, FC_BAND_H);
    if (s_dump) printf("  NONE dual\n");
    check("dualn.status",       L.status,       0, 59, 144, 22);
    check("dualn.status_lower", L.status_lower, 0, 81, 144, 22);
    check("dualn.bottom",       L.bottom,       0, 103, 144, 65);
    check("dualn.radar",        L.radar,        0, 103, 144, 65);
#else
    // ── emery (200x228), fc_band_h 24; pads x2/top2/bottom4; content 188 → 60/60/68 ──
    L = layout_compute(BOUNDS, LAYOUT_TIER_FULL, false, FC_BAND_H);
    if (s_dump) printf("  FULL !dual (emery)\n");
    // top_status 21 = status_min_band_h(Gothic 24), the shortest clamp-free strip band; the
    // calendar follows its INK at y=21 (2 + 21 - STATUS_TOP_STRIP_LIFT) and keeps its 60px /
    // 3 rows, so the px come out of the calendar->clock gap, which has room to spare on emery.
    // Everything below the strip (clock, status band, forecast) is anchored to
    // CALENDAR_STATUS_HEIGHT and unchanged. emery never showed the compact calendar->status
    // crowding basalt did (its ink gap was already 7px, see calendar_status_clearance); the
    // same derived anchor simply widens it, and nothing below the calendar moves.
    check("full.top_status",   L.top_status,   2, 2, 196, 21);
    check("full.top",          L.top,          2, 23, 196, 60);   // strip ink 21 + STATUS_STRIP_CAL_GAP 2
    check("full.status",       L.status,       2, 132, 196, 24);
    check("full.status_lower", L.status_lower, 2, 132, 196, 24);
    // 77, solved by clock_seat_y() from the calendar's last ink row (79) and the status row's
    // cap top: FULL_TIME_INK_LIFT and time_layer.c's MT_TIME_ROBOTO are both folded into
    // clock_ink.h's centre_off now. NOTE this block passes the 24px FC_BAND_H stand-in, which
    // moves the status band and so the neighbour below; on the SHIPPING fc_band_h of 20 the same
    // rule seats it at 78 (ink 87..132, gaps 7/8) — i.e. exactly the rows emery renders today.
    check("full.time",         L.time,         2, 77, 196, 60);
    check("full.bottom",       L.bottom,       2, 156, 198, 68);
    check("full.loading",      L.loading,      2, 132, 196, 92);  // was (2,142,196,82): unified rule = status top → bottom pad
    check("full.radar",        L.radar,        2, 23, 196, 60);

    L = layout_compute(BOUNDS, LAYOUT_TIER_COMPACT, false, FC_BAND_H);
    if (s_dump) printf("  COMPACT !dual (emery)\n");
    check("compact.top",     L.top,     2, 23, 196, 40);   // strip ink 21 + STATUS_STRIP_CAL_GAP 2
    // Lone status: 21 = status_min_band_h(Gothic 24) instead of the calendar_h/3 slot's 20,
    // bottom-anchored 3px into the clock band (time_y 82 + 3 - 21). Its bottom row stays 84 as
    // before, so the seated line does not move; the 1 extra px grows up into the calendar band.
    // 64 = the shared anchor, lone ink lift 0: the audit's 9 above / 7 below is centred
    // at 7 / 7 by the calendar's STATUS_STRIP_CAL_GAP drop alone.
    check("compact.status",  L.status,  2, 64, 196, 21);
    // 79: the lone upper row's cap bottom (80) above, the graph top (142) below. Independent
    // of fc_band_h — nothing sits between this clock and the body.
    check("compact.time",    L.time,    2, 79, 196, 60);
    check("compact.bottom",  L.bottom,  2, 142, 198, 82);
    check("compact.loading", L.loading, 2, 142, 196, 82);
    check("compact.radar",   L.radar,   2, 23, 196, 40);

    L = layout_compute(BOUNDS, LAYOUT_TIER_NONE, false, FC_BAND_H);
    if (s_dump) printf("  NONE !dual (emery)\n");
    check("none.top",     L.top,     2, 23, 196, 0);
    // 22, and VISUALLY unchanged: the band drops 2 rows but the deleted MT_TIME_ROBOTO nudge
    // (a uniform -2 on emery) exactly cancels it, so the ink stays on rows 31..76 — the
    // 14 / 14 this preset already measured.
    check("none.time",    L.time,    2, 22, 196, 60);
    check("none.status",  L.status,  2, 83, 196, 30);
    check("none.bottom",  L.bottom,  2, 113, 198, 111);
    check("none.loading", L.loading, 2, 113, 198, 111);
    check("none.radar",   L.radar,   2, 113, 198, 111);

    L = layout_compute(BOUNDS, LAYOUT_TIER_COMPACT, true, FC_BAND_H);
    if (s_dump) printf("  COMPACT dual (emery)\n");
    // Dense upper band: HEIGHT unchanged at 20 (the calendar_h/3 slot is already clamp-free at
    // the full-tier Gothic 18 both rows squeeze to). POSITION 63 = the shared anchor 64
    // (time_y 82 - COMPACT_STATUS_TOP_ABOVE_CLOCK 18) + dense ink lift 2
    // (COMPACT_DENSE_ROW_INK_LIFT 1): the dense row's Gothic-18 ink floated low in its
    // slot — gaps 11 above / 7 below (emulator audit 2026-08-15) — and the lift plus the
    // calendar's STATUS_STRIP_CAL_GAP drop centre it at 8 / 8.
    // The band top numerically returns to the pre-shared-anchor 62, but the defect that
    // position had — its full-band highlight box starting AT the band top, over the
    // calendar's clearance — is gone: the box is now font-sized and seated on the cap
    // (status_highlight_extent), so its top sits below the band top and still clears the
    // calendar by at least the compactCal reference (calendar_status_clearance pins both).
    check("dualc.status",       L.status,       2, 63, 196, 20);
    check("dualc.status_lower", L.status_lower, 2, 132, 198, 24);  // width copies L.bottom.size.w
                                                                    // (== forecast_w = w - PAD_X, not
                                                                    // content_w) at carve time
    check("dualc.bottom",       L.bottom,       2, 156, 198, 68);  // == full-mode forecast
    check("dualc.loading",      L.loading,      2, 156, 198, 68);

    L = layout_compute(BOUNDS, LAYOUT_TIER_NONE, true, FC_BAND_H);
    if (s_dump) printf("  NONE dual (emery)\n");
    check("dualn.status",       L.status,       2, 83, 196, 30);
    check("dualn.status_lower", L.status_lower, 2, 113, 198, 30);
    check("dualn.bottom",       L.bottom,       2, 143, 198, 81);
    check("dualn.radar",        L.radar,        2, 143, 198, 81);
#endif
}

static void expect(const char *name, bool got, bool want) {
    if (got != want) { printf("FAIL %s: got %d want %d\n", name, got, want); s_failures++; }
}

// ── Clockless geometry (custom layouts) ─────────────────────────────────────
// An order-0 view with clock_off renders its stored order (ANY omission is a custom
// trigger): TACB minus the clock, not the tier's legacy order. The ink solver is never
// consulted (no clock band to seat). With no clock there is no clock margin for a row to
// borrow, so every row is plainly stacked; each expected rect below follows from the
// engine's seats (144px / emery):
//   cursor start   content_y + CALENDAR_STATUS_HEIGHT (the strip reserve)   13 / 22
//   T calendar/    cal_h / N rows (cal3 45/60, cal2 30/40) + STATUS_FORECAST_CLEARANCE
//     radar        (3/1) after; leading under the strip the band RECT seats on the
//                  strip's ink (y 15 / 23 — the preset calendar/radar frame) while the
//                  cursor advances from the reserve
//   A/B rows       STATUS_LARGE_BAND_H (17/21) + clearance after — an omission
//                  un-squeezes the rows to the large font (status_tier_for); only rows
//                  seated under a clock take NONE_STATUS_HEIGHT
//   C clock        absent: zero-height rect parked at the cursor
//   body           cursor .. bottom pad (168 / 224); loading == body

static MainLayout compute_custom(uint16_t wire) {
    ViewSpec spec = view_spec_unpack(wire);
    return layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H, INK));
}

// A 3-row calendar with ONLY the lower status row, order 0, full chrome: no preset emits
// it, but a custom view can (✕ the upper row). One engine draws it in fullCal's seats: the
// lone row rests on the graph in fullCal's reserve, exactly where fullCal's own row sits.
static void golden_rects_full_lone_lower(void) {
    MainLayout L = compute_custom(pack(3, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST));
    if (s_dump) printf("  FULL LONE LOWER\n");
#ifndef PBL_PLATFORM_EMERY
    check("fll.time", L.time, 0, 58, 144, 45);                    // == full.time
    check("fll.status_lower", L.status_lower, 0, 97, 144, 20);    // == full.status
    check("fll.bottom", L.bottom, 0, 117, 144, 51);               // == full.bottom
    check("fll.loading", L.loading, 0, 117, 144, 51);
#else
    check("fll.time", L.time, 2, 77, 196, 60);
    check("fll.status_lower", L.status_lower, 2, 132, 198, 24);   // the lower band is graph-wide
    check("fll.bottom", L.bottom, 2, 156, 198, 68);
    check("fll.loading", L.loading, 2, 156, 198, 68);
#endif
}

static void golden_rects_clockless(void) {
    MainLayout L;
    const uint16_t c2A = pack_custom(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 0, 0);
    const uint16_t c2S = pack_custom(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 0, 0);
    const uint16_t c2D = pack_custom(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST), 1, 0, 0);
    const uint16_t c2B = pack_custom(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST), 1, 0, 0);
    const uint16_t c3A = pack_custom(pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 0, 0);
    const uint16_t c3S = pack_custom(pack(3, 1, 0, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 0, 0);
    const uint16_t c3D = pack_custom(pack(3, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST), 1, 0, 0);
    const uint16_t rdr = pack_custom(pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 0, 0);
    const uint16_t nA  = pack_custom(pack(1, 0, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 0, 0);
    const uint16_t nR  = pack_custom(pack(1, 0, 2, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 0, 0);
#ifndef PBL_PLATFORM_EMERY
    L = compute_custom(c2A);
    if (s_dump) printf("  CLOCKLESS cal2 lone-upper\n");
    // cursor 13 → T(30) rect@15, +30+3 → 46 → A(17)@46, +17+3 → 66 → body 66..168.
    check("cklc2A.status",       L.status,       0, 46, 144, 17);
    check("cklc2A.time",         L.time,         0, 66, 144, 0);
    check("cklc2A.bottom",       L.bottom,       0, 66, 144, 102);
    check("cklc2A.loading",      L.loading,      0, 66, 144, 102);
    L = compute_custom(c2S);
    if (s_dump) printf("  CLOCKLESS cal2 statusless\n");
    // cursor 13 → T(30)@15, +30+3 → 46; every absent band parks its zero rect there.
    check("cklc2S.status",       L.status,       0, 46, 144, 0);
    check("cklc2S.time",         L.time,         0, 46, 144, 0);
    check("cklc2S.bottom",       L.bottom,       0, 46, 144, 122);
    L = compute_custom(c2D);
    if (s_dump) printf("  CLOCKLESS cal2 dual\n");
    // TACB minus C: 13 → T@15 → 46 → A@46 → 66 → C zero@66 → B@66 → 86. Both rows in
    // the large clamp-free band (an omission un-squeezes the dual).
    check("cklc2D.status",       L.status,       0, 46, 144, 17);
    check("cklc2D.status_lower", L.status_lower, 0, 66, 144, 17);
    check("cklc2D.time",         L.time,         0, 66, 144, 0);
    check("cklc2D.bottom",       L.bottom,       0, 86, 144, 82);
    L = compute_custom(c2B);
    if (s_dump) printf("  CLOCKLESS cal2 lower-only\n");
    // A and C absent: B is the first band after the calendar — 46, +17+3 → 66.
    check("cklc2B.status_lower", L.status_lower, 0, 46, 144, 17);
    check("cklc2B.time",         L.time,         0, 46, 144, 0);
    check("cklc2B.bottom",       L.bottom,       0, 66, 144, 102);
    L = compute_custom(c3A);
    if (s_dump) printf("  CLOCKLESS cal3 lone-upper\n");
    // cursor 13 → T(45)@15, +45+3 → 61 → A(17)@61, +17+3 → 81.
    check("cklc3A.status",       L.status,       0, 61, 144, 17);
    check("cklc3A.time",         L.time,         0, 81, 144, 0);
    check("cklc3A.bottom",       L.bottom,       0, 81, 144, 87);
    L = compute_custom(c3S);
    if (s_dump) printf("  CLOCKLESS cal3 statusless\n");
    check("cklc3S.time",         L.time,         0, 61, 144, 0);
    check("cklc3S.bottom",       L.bottom,       0, 61, 144, 107);
    L = compute_custom(c3D);
    if (s_dump) printf("  CLOCKLESS cal3 dual\n");
    // 13 → T@15 → 61 → A@61 → 81 → B@81 → 101.
    check("cklc3D.status",       L.status,       0, 61, 144, 17);
    check("cklc3D.status_lower", L.status_lower, 0, 81, 144, 17);
    check("cklc3D.bottom",       L.bottom,       0, 101, 144, 67);
    L = compute_custom(rdr);
    if (s_dump) printf("  CLOCKLESS radar-top statusless\n");
    // A radar top leading under the strip seats on the strip's ink exactly like the
    // calendar (15, the frame the radar-top preset has always used); its slot, and so
    // everything below it, still starts at the reserve (13).
    check("cklrdr.top",          L.top,          0, 15, 144, 45);
    check("cklrdr.radar",        L.radar,        0, 15, 144, 45);
    check("cklrdr.time",         L.time,         0, 63, 144, 0);
    check("cklrdr.bottom",       L.bottom,       0, 63, 144, 105);
    L = compute_custom(nA);
    if (s_dump) printf("  CLOCKLESS none lone-upper\n");
    // No top band: A is first, at the cursor (13), in the font-derived 17 band —
    // a NONE row away from a clock takes the large-font band, not NONE_STATUS_HEIGHT 22.
    check("cklnA.status",        L.status,       0, 15, 144, 17);
    check("cklnA.time",          L.time,         0, 35, 144, 0);
    check("cklnA.bottom",        L.bottom,       0, 35, 144, 133);
    L = compute_custom(nR);
    if (s_dump) printf("  CLOCKLESS none statusless radar-body\n");
    // Nothing to stack: the body IS everything under the strip reserve.
    check("cklnR.time",          L.time,         0, 15, 144, 0);
    check("cklnR.bottom",        L.bottom,       0, 15, 144, 153);
    check("cklnR.radar",         L.radar,        0, 15, 144, 153);
#else
    L = compute_custom(c2A);
    if (s_dump) printf("  CLOCKLESS cal2 lone-upper (emery)\n");
    // cursor 22 → T(40) rect@23, +40+1 → 63 → A(21)@63, +21+1 → 85 → body 85..224.
    // loading == bottom here (no clock, so not the preset overlay): it takes the body's
    // 198 width (band rects are content_w 196; the body runs to the right edge).
    check("cklc2A.status",       L.status,       2, 63, 196, 21);
    check("cklc2A.time",         L.time,         2, 85, 196, 0);
    check("cklc2A.bottom",       L.bottom,       2, 85, 198, 139);
    check("cklc2A.loading",      L.loading,      2, 85, 198, 139);
    L = compute_custom(c2S);
    if (s_dump) printf("  CLOCKLESS cal2 statusless (emery)\n");
    // cursor 22 → T(40)@23, +40+1 → 63; absent bands park their zero rects there.
    check("cklc2S.status",       L.status,       2, 63, 196, 0);
    check("cklc2S.time",         L.time,         2, 63, 196, 0);
    check("cklc2S.bottom",       L.bottom,       2, 63, 198, 161);
    L = compute_custom(c2D);
    if (s_dump) printf("  CLOCKLESS cal2 dual (emery)\n");
    // 22 → T@23 → 63 → A@63 → 85 → C zero@85 → B@85 → 107. B is a stack band rect
    // now (content_w 196), no longer a carve out of the 198-wide body.
    check("cklc2D.status",       L.status,       2, 63, 196, 21);
    check("cklc2D.status_lower", L.status_lower, 2, 85, 196, 21);
    check("cklc2D.time",         L.time,         2, 85, 196, 0);
    check("cklc2D.bottom",       L.bottom,       2, 107, 198, 117);
    L = compute_custom(c2B);
    if (s_dump) printf("  CLOCKLESS cal2 lower-only (emery)\n");
    // A and C absent: B first after the calendar — 63, +21+1 → 85.
    check("cklc2B.status_lower", L.status_lower, 2, 63, 196, 21);
    check("cklc2B.time",         L.time,         2, 63, 196, 0);
    check("cklc2B.bottom",       L.bottom,       2, 85, 198, 139);
    L = compute_custom(c3A);
    if (s_dump) printf("  CLOCKLESS cal3 lone-upper (emery)\n");
    // cursor 22 → T(60)@23, +60+1 → 83 → A(21)@83, +21+1 → 105.
    check("cklc3A.status",       L.status,       2, 83, 196, 21);
    check("cklc3A.time",         L.time,         2, 105, 196, 0);
    check("cklc3A.bottom",       L.bottom,       2, 105, 198, 119);
    L = compute_custom(c3S);
    if (s_dump) printf("  CLOCKLESS cal3 statusless (emery)\n");
    check("cklc3S.time",         L.time,         2, 83, 196, 0);
    check("cklc3S.bottom",       L.bottom,       2, 83, 198, 141);
    L = compute_custom(c3D);
    if (s_dump) printf("  CLOCKLESS cal3 dual (emery)\n");
    // 22 → T@23 → 83 → A@83 → 105 → B@105 → 127.
    check("cklc3D.status",       L.status,       2, 83, 196, 21);
    check("cklc3D.status_lower", L.status_lower, 2, 105, 196, 21);
    check("cklc3D.bottom",       L.bottom,       2, 127, 198, 97);
    L = compute_custom(rdr);
    if (s_dump) printf("  CLOCKLESS radar-top statusless (emery)\n");
    // Radar top on the strip's ink (23) like the calendar; its slot starts at 22.
    check("cklrdr.top",          L.top,          2, 23, 196, 60);
    check("cklrdr.radar",        L.radar,        2, 23, 196, 60);
    check("cklrdr.time",         L.time,         2, 84, 196, 0);
    check("cklrdr.bottom",       L.bottom,       2, 84, 198, 140);
    L = compute_custom(nA);
    if (s_dump) printf("  CLOCKLESS none lone-upper (emery)\n");
    // A first at the cursor (22), font-derived 21 band (not NONE_STATUS_HEIGHT 30).
    check("cklnA.status",        L.status,       2, 22, 196, 21);
    check("cklnA.time",          L.time,         2, 44, 196, 0);
    check("cklnA.bottom",        L.bottom,       2, 44, 198, 180);
    L = compute_custom(nR);
    if (s_dump) printf("  CLOCKLESS none statusless radar-body (emery)\n");
    check("cklnR.time",          L.time,         2, 22, 196, 0);
    check("cklnR.bottom",        L.bottom,       2, 22, 198, 202);
    check("cklnR.radar",         L.radar,        2, 22, 198, 202);
#endif
}

// Stripless goldens (ViewSpec.strip_off): also their stored order. The strip band
// collapses and its reserve leaves the stack — the TACB cursor starts at the content
// top (0 / 2) instead of the reserve row (no strip also means no ink seat: the T rect
// sits at the cursor). A row between T and the clock takes T's FREED ROW (compactCal's
// upper row: a row_h slot, band top COMPACT_STATUS_TOP_ABOVE_CLOCK 14 / 18 above the
// clock slot); a row under the clock takes the RESERVE (row_h slot, the large band
// bottom-aligned in it). Clocked cases seat the clock's RECT by the ink solver
// against its actual stack neighbours; each derivation quotes the neighbour ink rows
// from the same font model the engine uses (144px Roboto ink {0,35}, band offset
// 45/2 + 0 - 35/2 = 5; emery {2,46}, offset 60/2 + 2 - 46/2 = 9), with
//   A cap floor  = band_ink_top(A) + status_cap_h - 1
//   ink top      = (above + below - ink_h + 1) / 2,  time.y = ink top - offset.
static void golden_rects_stripless(void) {
    MainLayout L;
    const uint16_t c2A_s  = pack_custom(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 1, 0);
    const uint16_t c3A_s  = pack_custom(pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 1, 0);
    const uint16_t c3D_s  = pack_custom(pack(3, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST), 0, 1, 0);
    const uint16_t c3S_cs = pack_custom(pack(3, 1, 0, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 1, 0);
    const uint16_t nA_s   = pack_custom(pack(1, 0, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 1, 0);
    const uint16_t nR_cs  = pack_custom(pack(1, 0, 2, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 1, 0);
#ifndef PBL_PLATFORM_EMERY
    L = compute_custom(c2A_s);
    if (s_dump) printf("  STRIPLESS cal2 lone-upper (clocked)\n");
    // cursor 0 → T(30)@0 → A in the freed row: slot 30..45, band 45-14 = 31 (17) →
    // C slot 45..90 → body 90. Clock: above = A cap floor 44 (band_ink_top 31-4+7 = 34,
    // +11-1), below = body 90 → ink top (44+90-35+1)/2 = 50, -5 → 45.
    check("sflc2A.top_status",   L.top_status,   0, 0, 144, 0);
    check("sflc2A.top",          L.top,          0, 0, 144, 30);
    check("sflc2A.status",       L.status,       0, 31, 144, 17);
    check("sflc2A.time",         L.time,         0, 45, 144, 45);
    check("sflc2A.bottom",       L.bottom,       0, 90, 144, 78);
    L = compute_custom(c3A_s);
    if (s_dump) printf("  STRIPLESS cal3 lone-upper (clocked) — TACB, row above the clock\n");
    // The view renders the order-0 band list literally: the lone A sits BETWEEN
    // calendar and clock (TACB), not down by the forecast where the FULL legacy order
    // seats it. cursor 0 → T(45)@0 → A freed row: slot 45..60, band 46 → C slot
    // 60..105 → body 105. Clock: above = A cap floor 59 (46-4+7 = 49, +11-1), below =
    // body 105 → ink top (59+105-35+1)/2 = 65, -5 → 60.
    check("sflc3A.top",          L.top,          0, 0, 144, 45);
    check("sflc3A.status",       L.status,       0, 46, 144, 17);
    check("sflc3A.time",         L.time,         0, 60, 144, 45);
    check("sflc3A.bottom",       L.bottom,       0, 105, 144, 63);
    L = compute_custom(c3D_s);
    if (s_dump) printf("  STRIPLESS cal3 dual (clocked)\n");
    // T@0 → A band 46 (slot 45..60) → C slot 60..105 → B in the reserve: slot 105..120,
    // band 103..120 → body 120. Clock: above = A cap floor 59, below = B ink top 106
    // (103-4+7) → ink top (59+106-35+1)/2 = 65, -5 → 60.
    check("sflc3D.status",       L.status,       0, 46, 144, 17);
    check("sflc3D.status_lower", L.status_lower, 0, 103, 144, 17);
    check("sflc3D.time",         L.time,         0, 60, 144, 45);
    check("sflc3D.bottom",       L.bottom,       0, 120, 144, 48);
    L = compute_custom(c3S_cs);
    if (s_dump) printf("  STRIPLESS cal3 statusless (clockless)\n");
    // cursor 0 → T(45)@0, +45+3 → 48; absent bands park their zero rects there.
    check("sflc3S.top",          L.top,          0, 0, 144, 45);
    check("sflc3S.time",         L.time,         0, 48, 144, 0);
    check("sflc3S.bottom",       L.bottom,       0, 48, 144, 120);
    L = compute_custom(nA_s);
    if (s_dump) printf("  STRIPLESS none lone-upper (clocked) — A above C\n");
    // No top band: TACB puts the status row FIRST, at the content top, in the
    // font-derived 17 band; the clock follows it. (The NONE tier's legacy order
    // seats the clock first — a stored order renders the editor's band list.) cursor 0 →
    // A(17)@0, +17+3 → 20 → C(45)@20 → 65. Clock: above = A cap floor 13
    // (0-4+7 = 3, +11-1), below = body 65 → ink top (13+65-35+1)/2 = 22, -5 → 17.
    check("sflnA.status",        L.status,       0, 0, 144, 17);
    check("sflnA.time",          L.time,         0, 17, 144, 45);
    check("sflnA.bottom",        L.bottom,       0, 65, 144, 103);
    L = compute_custom(nR_cs);
    if (s_dump) printf("  STRIPLESS none radar-body (clockless) — the 100%% radar\n");
    // Nothing to stack at all: the body is the whole screen.
    check("sflnR.top_status",    L.top_status,   0, 0, 144, 0);
    check("sflnR.time",          L.time,         0, 0, 144, 0);
    check("sflnR.bottom",        L.bottom,       0, 0, 144, 168);
    check("sflnR.radar",         L.radar,        0, 0, 144, 168);
#else
    L = compute_custom(c2A_s);
    if (s_dump) printf("  STRIPLESS cal2 lone-upper (clocked, emery)\n");
    // cursor 2 → T(40)@2 → A freed row: slot 42..62, band 62-18 = 44 (21) → C slot
    // 62..122 → body 122. Clock: above = A cap floor 60 (band_ink_top 44-7+10 = 47,
    // +14-1), below = body 122 → ink top (60+122-46+1)/2 = 68, -9 → 59.
    check("sflc2A.top_status",   L.top_status,   2, 2, 196, 0);
    check("sflc2A.top",          L.top,          2, 2, 196, 40);
    check("sflc2A.status",       L.status,       2, 44, 196, 21);
    check("sflc2A.time",         L.time,         2, 59, 196, 60);
    check("sflc2A.bottom",       L.bottom,       2, 122, 198, 102);
    L = compute_custom(c3A_s);
    if (s_dump) printf("  STRIPLESS cal3 lone-upper (clocked, emery) — TACB, row above the clock\n");
    // cursor 2 → T(60)@2 → A freed row: slot 62..82, band 64 → C slot 82..142 → body
    // 142. Clock: above = A cap floor 80 (64-7+10 = 67, +14-1), below = body 142 →
    // ink top (80+142-46+1)/2 = 88, -9 → 79.
    check("sflc3A.top",          L.top,          2, 2, 196, 60);
    check("sflc3A.status",       L.status,       2, 64, 196, 21);
    check("sflc3A.time",         L.time,         2, 79, 196, 60);
    check("sflc3A.bottom",       L.bottom,       2, 142, 198, 82);
    L = compute_custom(c3D_s);
    if (s_dump) printf("  STRIPLESS cal3 dual (clocked, emery)\n");
    // T@2 → A band 64 → C slot 82..142 → B reserve: slot 142..162, band 141..162,
    // carved from the body's width (198) → body 162. Clock: above = A cap floor 80,
    // below = B ink top 144 (141-7+10) → ink top (80+144-46+1)/2 = 89, -9 → 80.
    check("sflc3D.status",       L.status,       2, 64, 196, 21);
    check("sflc3D.status_lower", L.status_lower, 2, 141, 198, 21);
    check("sflc3D.time",         L.time,         2, 80, 196, 60);
    check("sflc3D.bottom",       L.bottom,       2, 162, 198, 62);
    L = compute_custom(c3S_cs);
    if (s_dump) printf("  STRIPLESS cal3 statusless (clockless, emery)\n");
    // cursor 2 → T(60)@2, +60+1 → 63.
    check("sflc3S.top",          L.top,          2, 2, 196, 60);
    check("sflc3S.time",         L.time,         2, 63, 196, 0);
    check("sflc3S.bottom",       L.bottom,       2, 63, 198, 161);
    L = compute_custom(nA_s);
    if (s_dump) printf("  STRIPLESS none lone-upper (clocked, emery) — A above C\n");
    // TACB with no top band: A first at the content top (font-derived 21 band, not
    // NONE_STATUS_HEIGHT 30), clock after it. cursor 2 → A(21)@2, +21+1 → 24 →
    // C(60)@24 → 84. Clock: above = A cap floor 18 (2-7+10 = 5, +14-1), below =
    // body 84 → ink top (18+84-46+1)/2 = 28, -9 → 19.
    check("sflnA.status",        L.status,       2, 2, 196, 21);
    check("sflnA.time",          L.time,         2, 19, 196, 60);
    check("sflnA.bottom",        L.bottom,       2, 84, 198, 140);
    L = compute_custom(nR_cs);
    if (s_dump) printf("  STRIPLESS none radar-body (clockless, emery) — the 100%% radar\n");
    check("sflnR.top_status",    L.top_status,   2, 2, 196, 0);
    check("sflnR.time",          L.time,         2, 2, 196, 0);
    check("sflnR.bottom",        L.bottom,       2, 2, 198, 222);
    check("sflnR.radar",         L.radar,        2, 2, 198, 222);
#endif
}

// ── Stacked engine (custom band orders 1-11) ────────────────────────────────

// Wire value for a stacked custom view: cal2-tier calendar top by default.
static uint16_t stk(int tier, int top, int su, int sl, int clock_off, int order) {
    return pack_custom(pack(tier, top, 0, su, sl), clock_off, 0, order);
}

// The canonical order list — MUST equal STACK_ORDERS in src/pkjs/layout/domain/view-cycle.js and
// STACK_ORDER in layout.c (pinned there through rendered band order, here as data).
static const char *STK_WANT[12] = {
    "TACB", "TCAB", "TABC", "CTAB", "CATB", "CABT",
    "ATCB", "ATBC", "ACTB", "ACBT", "ABTC", "ABCT",
};

// Render a full house (cal2 top, clock, A=forecast, B=health) at each order code and
// read the band sequence back off the rects — behavior pins the C table to the list.
static void stacked_order_parity(void) {
    for (int code = 1; code <= 11; code++) {
        ViewSpec s = view_spec_unpack(stk(2, 1, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH,
                                          0, code));
        MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
        struct { char id; int y; } band[4] = {
            { 'T', L.top.origin.y },
            { 'C', L.time.origin.y },
            { 'A', L.status.origin.y },
            { 'B', L.status_lower.origin.y },
        };
        // insertion sort by y (stable; all four present in a full house)
        for (int i = 1; i < 4; i++) {
            for (int j = i; j > 0 && band[j].y < band[j - 1].y; j--) {
                char tc = band[j].id; int ty = band[j].y;
                band[j].id = band[j - 1].id; band[j].y = band[j - 1].y;
                band[j - 1].id = tc; band[j - 1].y = ty;
            }
        }
        char got[5] = { band[0].id, band[1].id, band[2].id, band[3].id, 0 };
        if (strcmp(got, STK_WANT[code]) != 0) {
            printf("FAIL stacked_order_parity code %d: got %s want %s\n",
                   code, got, STK_WANT[code]);
            s_failures++;
        }
        // Body is always last and fills to the bottom pad (168 here / 224 emery,
        // matching every existing bottom golden).
#ifdef PBL_PLATFORM_EMERY
        const int body_floor = 224;
#else
        const int body_floor = 168;
#endif
        expect("stacked.body_last",
               L.bottom.origin.y >= band[3].y
               && L.bottom.origin.y + L.bottom.size.h == body_floor,
               true);
    }
    printf("stacked_order_parity OK\n");
}

// Every order x occupancy: present movable bands never overlap, the body starts at or
// below every band's floor, and dropping a band grows the body. One sibling overlap is the
// presets' own: a calendar seated on the strip's ink overhangs its slot by the slide, onto
// the blank top of a status row in its freed row (T A C, compactCal) — allowed only while
// the row starts below the calendar's last digit row, i.e. inside the calendar's blank
// margin. Decision 4 (same shape, same pixels) makes order 2 with a lone row (TABC minus
// B == compactCal's T A C) render exactly that shape.
static void stacked_property_tests(void) {
    const struct { int su, sl, clock_off; } occ[] = {
        { STATUS_SRC_FORECAST, STATUS_SRC_HEALTH, 0 },   // full house
        { STATUS_SRC_FORECAST, STATUS_SRC_NONE,   0 },   // lone A
        { STATUS_SRC_NONE,     STATUS_SRC_NONE,   0 },   // statusless
        { STATUS_SRC_FORECAST, STATUS_SRC_HEALTH, 1 },   // clockless dual
        { STATUS_SRC_NONE,     STATUS_SRC_NONE,   1 },   // clockless statusless
    };
    for (int code = 1; code <= 11; code++) {
        for (unsigned o = 0; o < sizeof(occ) / sizeof(occ[0]); o++) {
            ViewSpec s = view_spec_unpack(stk(2, 1, occ[o].su, occ[o].sl,
                                              occ[o].clock_off, code));
            MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
            GRect bands[4] = { L.top, L.time, L.status, L.status_lower };
            bool present[4] = {
                true,
                occ[o].clock_off == 0,
                occ[o].su != STATUS_SRC_NONE,
                occ[o].sl != STATUS_SRC_NONE,
            };
            for (int i = 0; i < 4; i++) {
                if (!present[i] || bands[i].size.h == 0) { continue; }
                expect("stacked.body_below_band",
                       L.bottom.origin.y >= bands[i].origin.y + bands[i].size.h
                       // the clock's solver may float its rect into a neighbour's
                       // blank margin; its BAND (cursor) placement is what stacks
                       || i == 1,
                       true);
                for (int j = 0; j < 4; j++) {
                    if (j == i || !present[j] || bands[j].size.h == 0) { continue; }
                    if (i == 1 || j == 1) { continue; }   // clock rect is solver-lifted
                    bool disjoint = bands[i].origin.y + bands[i].size.h <= bands[j].origin.y
                                 || bands[j].origin.y + bands[j].size.h <= bands[i].origin.y;
                    if (!disjoint && i == 0 && j >= 2) {
                        // a row starting under the calendar's last digit row (the calendar
                        // is rows 2 here, large-font date digits)
                        disjoint = bands[j].origin.y > calendar_last_row_ink_bottom(
                            bands[0].origin.y, bands[0].size.h, 2, STATUS_CAL_FONT_H);
                    } else if (!disjoint && j == 0 && i >= 2) {
                        continue;   // the (0, row) visit above decides the pair
                    }
                    expect("stacked.bands_disjoint", disjoint, true);
                }
            }
            // Dropping the clock must grow the body (compare against same occ clocked).
            if (occ[o].clock_off) {
                ViewSpec sc = view_spec_unpack(stk(2, 1, occ[o].su, occ[o].sl, 0, code));
                MainLayout Lc = layout_compute_spec(BOUNDS, &sc, MET(FC_BAND_H, INK));
                expect("stacked.clockless_body_grows",
                       L.bottom.size.h > Lc.bottom.size.h, true);
            }
        }
    }
    printf("stacked_properties OK\n");
}

static void golden_rects_stacked(void) {
    MainLayout L;
    // code 3 = CTAB: clock at the very top (under the strip), then calendar, then the
    // lone status row above the graph. code 11 = ABCT: both status rows first, clock,
    // calendar at the BOTTOM directly above the graph. code 5 = CABT with a radar top
    // band: clock, radar status row, then the radar strip above the graph.
    const uint16_t ctab = stk(2, 1, STATUS_SRC_FORECAST, STATUS_SRC_NONE, 0, 3);
    const uint16_t abct = stk(2, 1, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH, 0, 11);
    const uint16_t cabt = pack_custom(pack(3, 2, 0, STATUS_SRC_RADAR, STATUS_SRC_NONE),
                                      0, 0, 5);
#ifndef PBL_PLATFORM_EMERY
    L = compute_custom(ctab);
    if (s_dump) printf("  STACKED CTAB cal2 lone-upper\n");
    // Clock at the very top: leading under the strip, its slot takes the noCal seat
    // (reserve + 1: 14..59), so the calendar follows at 59 and the row (plainly stacked
    // after the calendar's clearance) at 92.
    check("stkctab.top_status",   L.top_status,   0, 0, 144, 17);
    check("stkctab.time",         L.time,         0, 14, 144, 45);
    check("stkctab.top",          L.top,          0, 59, 144, 30);
    check("stkctab.status",       L.status,       0, 92, 144, 17);
    check("stkctab.bottom",       L.bottom,       0, 112, 144, 56);
    L = compute_custom(abct);
    if (s_dump) printf("  STACKED ABCT cal2 dual\n");
    // Calendar at the BOTTOM, directly above the graph; the dual squeezes to the
    // fc_band_h pair at the top. The clock rect floats 2px into B's blank bottom
    // margin (solver ink-centring) — the established sibling-overlap style.
    check("stkabct.status",       L.status,       0, 15, 144, 20);
    check("stkabct.status_lower", L.status_lower, 0, 35, 144, 20);
    check("stkabct.time",         L.time,         0, 53, 144, 45);
    check("stkabct.top",          L.top,          0, 100, 144, 30);
    check("stkabct.bottom",       L.bottom,       0, 133, 144, 35);
    L = compute_custom(cabt);
    if (s_dump) printf("  STACKED CABT radar-top + radar row\n");
    // The radar strip band sits between the status row and the graph; L.radar
    // aliases it (radar-in-top), and the body keeps the forecast. The row right under
    // the clock takes fullCal's reserve (WEATHER_STATUS_HEIGHT slot 59..73, its
    // fc_band_h band bottom-aligned at 53..73 — rows under a radar top of 3 rows
    // squeeze like fullCal's), and the radar follows it at 73.
    check("stkcabt.time",         L.time,         0, 13, 144, 45);
    check("stkcabt.status",       L.status,       0, 53, 144, 20);
    check("stkcabt.top",          L.top,          0, 73, 144, 45);
    check("stkcabt.radar",        L.radar,        0, 73, 144, 45);
    check("stkcabt.bottom",       L.bottom,       0, 121, 144, 47);
#else
    L = compute_custom(ctab);
    if (s_dump) printf("  STACKED CTAB cal2 lone-upper (emery)\n");
    check("stkctab.top_status",   L.top_status,   2, 2, 196, 21);
    check("stkctab.time",         L.time,         2, 19, 196, 60);
    check("stkctab.top",          L.top,          2, 83, 196, 40);
    check("stkctab.status",       L.status,       2, 124, 196, 21);
    check("stkctab.bottom",       L.bottom,       2, 146, 198, 78);
    L = compute_custom(abct);
    if (s_dump) printf("  STACKED ABCT cal2 dual (emery)\n");
    check("stkabct.status",       L.status,       2, 22, 196, 24);
    check("stkabct.status_lower", L.status_lower, 2, 46, 196, 24);
    check("stkabct.time",         L.time,         2, 67, 196, 60);
    check("stkabct.top",          L.top,          2, 130, 196, 40);
    check("stkabct.bottom",       L.bottom,       2, 171, 198, 53);
    L = compute_custom(cabt);
    if (s_dump) printf("  STACKED CABT radar-top + radar row (emery)\n");
    check("stkcabt.time",         L.time,         2, 16, 196, 60);
    check("stkcabt.status",       L.status,       2, 73, 196, 24);
    check("stkcabt.top",          L.top,          2, 97, 196, 60);
    check("stkcabt.radar",        L.radar,        2, 97, 196, 60);
    check("stkcabt.bottom",       L.bottom,       2, 158, 198, 66);
#endif
}

// ── Graphless views + Position (custom layout v2) ───────────────────────────
// Three shapes × the four Positions, both platforms. The shapes are the spec's worked
// examples (docs spec §4.5): A = strip + clock only; B = TCAB cal2 + one weather row;
// and a CTAB cal3 + one weather row whose clock sits at the top. With no graph the
// stack ends at its last band (no trailing clearance) and the block moves rigidly by
// the Position's offset; the strip never moves. The Top rows are the top-anchored
// layout, seated exactly as the same bands would be over a graph (a clock leading under
// the strip takes the noCal seat, a row under the clock the reserve).
static MainLayout compute_ext(uint16_t wire, uint16_t ext) {
    ViewSpec spec = unpack_ext(wire, ext);
    return layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H, INK));
}

static void golden_rects_graphless(void) {
    MainLayout L;
    const uint16_t clk = pack(1, 0, 3, STATUS_SRC_NONE, STATUS_SRC_NONE);
    const uint16_t tcab = pack_custom(pack(2, 1, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 0, 1);
    const uint16_t ctab = pack_custom(pack(3, 1, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 0, 3);
#ifndef PBL_PLATFORM_EMERY
    // Example A (clock only): the noCal seat 14..59, time solved at 13 (ink 18..52);
    // block ends 59, slack 109. Clock: off 49 → time 62, ink 67..101, centre 84 = the
    // midline. Middle: off 54.
    // Example B (TCAB cal2 + A — compactCal-swap's seats): T slot 13..43, clock slot
    // 43..88 (solved 43), A in the reserve 86..103; block ends 103, slack 65. Clock:
    // off 19 → time 62. The loading overlay is the remainder under the shifted block
    // (0 rows under Bottom).
    // CTAB cal3 + A: the bands under the clock leave 44 rows of slack, less than the 48
    // the clock needs to reach the midline, so Clock clamps at the full slack.
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_CLOCK));
    if (s_dump) printf("  GRAPHLESS clk clock\n");
    check("gl_clk_clock.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_clk_clock.top", L.top, 0, 64, 144, 0);
    check("gl_clk_clock.time", L.time, 0, 62, 144, 45);
    check("gl_clk_clock.status", L.status, 0, 62, 144, 0);
    check("gl_clk_clock.bottom", L.bottom, 0, 108, 144, 0);
    check("gl_clk_clock.loading", L.loading, 0, 108, 144, 60);
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_TOP));
    if (s_dump) printf("  GRAPHLESS clk top\n");
    check("gl_clk_top.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_clk_top.top", L.top, 0, 15, 144, 0);
    check("gl_clk_top.time", L.time, 0, 13, 144, 45);
    check("gl_clk_top.status", L.status, 0, 13, 144, 0);
    check("gl_clk_top.bottom", L.bottom, 0, 59, 144, 0);
    check("gl_clk_top.loading", L.loading, 0, 59, 144, 109);
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_CENTRE));
    if (s_dump) printf("  GRAPHLESS clk centre\n");
    check("gl_clk_centre.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_clk_centre.top", L.top, 0, 69, 144, 0);
    check("gl_clk_centre.time", L.time, 0, 67, 144, 45);
    check("gl_clk_centre.status", L.status, 0, 67, 144, 0);
    check("gl_clk_centre.bottom", L.bottom, 0, 113, 144, 0);
    check("gl_clk_centre.loading", L.loading, 0, 113, 144, 55);
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_BOTTOM));
    if (s_dump) printf("  GRAPHLESS clk bottom\n");
    check("gl_clk_bottom.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_clk_bottom.top", L.top, 0, 124, 144, 0);
    check("gl_clk_bottom.time", L.time, 0, 122, 144, 45);
    check("gl_clk_bottom.status", L.status, 0, 122, 144, 0);
    check("gl_clk_bottom.bottom", L.bottom, 0, 168, 144, 0);
    check("gl_clk_bottom.loading", L.loading, 0, 168, 144, 0);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_CLOCK));
    if (s_dump) printf("  GRAPHLESS tcab clock\n");
    check("gl_tcab_clock.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_tcab_clock.top", L.top, 0, 34, 144, 30);
    check("gl_tcab_clock.time", L.time, 0, 62, 144, 45);
    check("gl_tcab_clock.status", L.status, 0, 105, 144, 17);
    check("gl_tcab_clock.bottom", L.bottom, 0, 122, 144, 0);
    check("gl_tcab_clock.loading", L.loading, 0, 122, 144, 46);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_TOP));
    if (s_dump) printf("  GRAPHLESS tcab top\n");
    check("gl_tcab_top.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_tcab_top.top", L.top, 0, 15, 144, 30);
    check("gl_tcab_top.time", L.time, 0, 43, 144, 45);
    check("gl_tcab_top.status", L.status, 0, 86, 144, 17);
    check("gl_tcab_top.bottom", L.bottom, 0, 103, 144, 0);
    check("gl_tcab_top.loading", L.loading, 0, 103, 144, 65);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_CENTRE));
    if (s_dump) printf("  GRAPHLESS tcab centre\n");
    check("gl_tcab_centre.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_tcab_centre.top", L.top, 0, 47, 144, 30);
    check("gl_tcab_centre.time", L.time, 0, 75, 144, 45);
    check("gl_tcab_centre.status", L.status, 0, 118, 144, 17);
    check("gl_tcab_centre.bottom", L.bottom, 0, 135, 144, 0);
    check("gl_tcab_centre.loading", L.loading, 0, 135, 144, 0);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_BOTTOM));
    if (s_dump) printf("  GRAPHLESS tcab bottom\n");
    check("gl_tcab_bottom.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_tcab_bottom.top", L.top, 0, 80, 144, 30);
    check("gl_tcab_bottom.time", L.time, 0, 108, 144, 45);
    check("gl_tcab_bottom.status", L.status, 0, 151, 144, 17);
    check("gl_tcab_bottom.bottom", L.bottom, 0, 168, 144, 0);
    check("gl_tcab_bottom.loading", L.loading, 0, 168, 144, 0);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_CLOCK));
    if (s_dump) printf("  GRAPHLESS ctab clock\n");
    check("gl_ctab_clock.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_ctab_clock.top", L.top, 0, 103, 144, 45);
    check("gl_ctab_clock.time", L.time, 0, 58, 144, 45);
    check("gl_ctab_clock.status", L.status, 0, 151, 144, 17);
    check("gl_ctab_clock.bottom", L.bottom, 0, 168, 144, 0);
    check("gl_ctab_clock.loading", L.loading, 0, 168, 144, 0);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_TOP));
    if (s_dump) printf("  GRAPHLESS ctab top\n");
    check("gl_ctab_top.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_ctab_top.top", L.top, 0, 59, 144, 45);
    check("gl_ctab_top.time", L.time, 0, 14, 144, 45);
    check("gl_ctab_top.status", L.status, 0, 107, 144, 17);
    check("gl_ctab_top.bottom", L.bottom, 0, 124, 144, 0);
    check("gl_ctab_top.loading", L.loading, 0, 124, 144, 44);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_CENTRE));
    if (s_dump) printf("  GRAPHLESS ctab centre\n");
    check("gl_ctab_centre.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_ctab_centre.top", L.top, 0, 81, 144, 45);
    check("gl_ctab_centre.time", L.time, 0, 36, 144, 45);
    check("gl_ctab_centre.status", L.status, 0, 129, 144, 17);
    check("gl_ctab_centre.bottom", L.bottom, 0, 146, 144, 0);
    check("gl_ctab_centre.loading", L.loading, 0, 146, 144, 0);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_BOTTOM));
    if (s_dump) printf("  GRAPHLESS ctab bottom\n");
    check("gl_ctab_bottom.top_status", L.top_status, 0, 0, 144, 17);
    check("gl_ctab_bottom.top", L.top, 0, 103, 144, 45);
    check("gl_ctab_bottom.time", L.time, 0, 58, 144, 45);
    check("gl_ctab_bottom.status", L.status, 0, 151, 144, 17);
    check("gl_ctab_bottom.bottom", L.bottom, 0, 168, 144, 0);
    check("gl_ctab_bottom.loading", L.loading, 0, 168, 144, 0);
#else
    // Example A (emery): the noCal seat 23..83, time 18 (ink 27..72); slack 141. Clock:
    // off 64 → time 82, ink 91..136 on the 114 midline. Example B: T slot 22..62, clock
    // slot 62..122 (solved 60), A reserve 121..142 (carved from the body's width 198);
    // slack 82, Clock off 22 → cal 45..85, time 82, A 143..164, loading 164..224.
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_CLOCK));
    if (s_dump) printf("  GRAPHLESS clk clock\n");
    check("gl_clk_clock.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_clk_clock.top", L.top, 2, 87, 196, 0);
    check("gl_clk_clock.time", L.time, 2, 82, 196, 60);
    check("gl_clk_clock.status", L.status, 2, 86, 196, 0);
    check("gl_clk_clock.bottom", L.bottom, 2, 147, 198, 0);
    check("gl_clk_clock.loading", L.loading, 2, 147, 198, 77);
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_TOP));
    if (s_dump) printf("  GRAPHLESS clk top\n");
    check("gl_clk_top.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_clk_top.top", L.top, 2, 23, 196, 0);
    check("gl_clk_top.time", L.time, 2, 18, 196, 60);
    check("gl_clk_top.status", L.status, 2, 22, 196, 0);
    check("gl_clk_top.bottom", L.bottom, 2, 83, 198, 0);
    check("gl_clk_top.loading", L.loading, 2, 83, 198, 141);
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_CENTRE));
    if (s_dump) printf("  GRAPHLESS clk centre\n");
    check("gl_clk_centre.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_clk_centre.top", L.top, 2, 93, 196, 0);
    check("gl_clk_centre.time", L.time, 2, 88, 196, 60);
    check("gl_clk_centre.status", L.status, 2, 92, 196, 0);
    check("gl_clk_centre.bottom", L.bottom, 2, 153, 198, 0);
    check("gl_clk_centre.loading", L.loading, 2, 153, 198, 71);
    L = compute_ext(clk, ext_word(0, 0, 0, ALIGN_BOTTOM));
    if (s_dump) printf("  GRAPHLESS clk bottom\n");
    check("gl_clk_bottom.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_clk_bottom.top", L.top, 2, 164, 196, 0);
    check("gl_clk_bottom.time", L.time, 2, 159, 196, 60);
    check("gl_clk_bottom.status", L.status, 2, 163, 196, 0);
    check("gl_clk_bottom.bottom", L.bottom, 2, 224, 198, 0);
    check("gl_clk_bottom.loading", L.loading, 2, 224, 198, 0);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_CLOCK));
    if (s_dump) printf("  GRAPHLESS tcab clock\n");
    check("gl_tcab_clock.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_tcab_clock.top", L.top, 2, 45, 196, 40);
    check("gl_tcab_clock.time", L.time, 2, 82, 196, 60);
    check("gl_tcab_clock.status", L.status, 2, 143, 198, 21);
    check("gl_tcab_clock.bottom", L.bottom, 2, 164, 198, 0);
    check("gl_tcab_clock.loading", L.loading, 2, 164, 198, 60);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_TOP));
    if (s_dump) printf("  GRAPHLESS tcab top\n");
    check("gl_tcab_top.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_tcab_top.top", L.top, 2, 23, 196, 40);
    check("gl_tcab_top.time", L.time, 2, 60, 196, 60);
    check("gl_tcab_top.status", L.status, 2, 121, 198, 21);
    check("gl_tcab_top.bottom", L.bottom, 2, 142, 198, 0);
    check("gl_tcab_top.loading", L.loading, 2, 142, 198, 82);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_CENTRE));
    if (s_dump) printf("  GRAPHLESS tcab centre\n");
    check("gl_tcab_centre.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_tcab_centre.top", L.top, 2, 64, 196, 40);
    check("gl_tcab_centre.time", L.time, 2, 101, 196, 60);
    check("gl_tcab_centre.status", L.status, 2, 162, 198, 21);
    check("gl_tcab_centre.bottom", L.bottom, 2, 183, 198, 0);
    check("gl_tcab_centre.loading", L.loading, 2, 183, 198, 0);
    L = compute_ext(tcab, ext_word(0, 0, 0, ALIGN_BOTTOM));
    if (s_dump) printf("  GRAPHLESS tcab bottom\n");
    check("gl_tcab_bottom.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_tcab_bottom.top", L.top, 2, 105, 196, 40);
    check("gl_tcab_bottom.time", L.time, 2, 142, 196, 60);
    check("gl_tcab_bottom.status", L.status, 2, 203, 198, 21);
    check("gl_tcab_bottom.bottom", L.bottom, 2, 224, 198, 0);
    check("gl_tcab_bottom.loading", L.loading, 2, 224, 198, 0);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_CLOCK));
    if (s_dump) printf("  GRAPHLESS ctab clock\n");
    check("gl_ctab_clock.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_ctab_clock.top", L.top, 2, 142, 196, 60);
    check("gl_ctab_clock.time", L.time, 2, 78, 196, 60);
    check("gl_ctab_clock.status", L.status, 2, 203, 196, 21);
    check("gl_ctab_clock.bottom", L.bottom, 2, 224, 198, 0);
    check("gl_ctab_clock.loading", L.loading, 2, 224, 198, 0);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_TOP));
    if (s_dump) printf("  GRAPHLESS ctab top\n");
    check("gl_ctab_top.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_ctab_top.top", L.top, 2, 83, 196, 60);
    check("gl_ctab_top.time", L.time, 2, 19, 196, 60);
    check("gl_ctab_top.status", L.status, 2, 144, 196, 21);
    check("gl_ctab_top.bottom", L.bottom, 2, 165, 198, 0);
    check("gl_ctab_top.loading", L.loading, 2, 165, 198, 59);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_CENTRE));
    if (s_dump) printf("  GRAPHLESS ctab centre\n");
    check("gl_ctab_centre.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_ctab_centre.top", L.top, 2, 112, 196, 60);
    check("gl_ctab_centre.time", L.time, 2, 48, 196, 60);
    check("gl_ctab_centre.status", L.status, 2, 173, 196, 21);
    check("gl_ctab_centre.bottom", L.bottom, 2, 194, 198, 0);
    check("gl_ctab_centre.loading", L.loading, 2, 194, 198, 0);
    L = compute_ext(ctab, ext_word(0, 0, 0, ALIGN_BOTTOM));
    if (s_dump) printf("  GRAPHLESS ctab bottom\n");
    check("gl_ctab_bottom.top_status", L.top_status, 2, 2, 196, 21);
    check("gl_ctab_bottom.top", L.top, 2, 142, 196, 60);
    check("gl_ctab_bottom.time", L.time, 2, 78, 196, 60);
    check("gl_ctab_bottom.status", L.status, 2, 203, 196, 21);
    check("gl_ctab_bottom.bottom", L.bottom, 2, 224, 198, 0);
    check("gl_ctab_bottom.loading", L.loading, 2, 224, 198, 0);
#endif
}

// ── Graphs in the top band (custom layout v2, Phase 2a) ──────────────────────
// A forecast or health graph in the top band: wire top 3 (tier NONE — no calendar
// rows, so the strip shows the full date) with the kind in the ext word. The rows take
// the tier of the top area's row count (status_tier_for), like a calendar of that size.
// Default height 3 rows of the calendar row unit, the graph's hour-label tail inside the
// rows (45 | 60), full graph width. Example C of the spec is the health-top TCAB view.
static const uint16_t TG_WIRES[6] = {
    // example C: health top, clock, weather row, forecast body (TCAB)
    (uint16_t)((1 << 8) | (3 << 6) | (0 << 4) | (STATUS_SRC_FORECAST << 2) | 0 | (1 << 12)),
    // forecast top, clock, health body (TCAB)
    (uint16_t)((1 << 8) | (3 << 6) | (1 << 4) | (1 << 12)),
    // forecast top below the clock, weather row, health body (CTAB)
    (uint16_t)((1 << 8) | (3 << 6) | (1 << 4) | (STATUS_SRC_FORECAST << 2) | (3 << 12)),
    // health top last, above the forecast body (ABCT: rows, clock, graph top)
    (uint16_t)((1 << 8) | (3 << 6) | (0 << 4) | (STATUS_SRC_FORECAST << 2) | (11 << 12)),
    // forecast top first under the strip, graphless (TACB, clock only): Clock alignment
    (uint16_t)((1 << 8) | (3 << 6) | (3 << 4)),
    // forecast top, weather row, clock, no body, stripless (TACB): Bottom alignment
    (uint16_t)((1 << 8) | (3 << 6) | (3 << 4) | (STATUS_SRC_FORECAST << 2) | (1 << 11)),
};
static const int TG_KIND[6] = { 1, 0, 0, 1, 0, 0 };
static const int TG_ALIGN[6] = { 0, 0, 0, 0, ALIGN_CLOCK, ALIGN_BOTTOM };

static void golden_rects_top_graph(void) {
    MainLayout L;
#ifndef PBL_PLATFORM_EMERY
    // tg0 = example C: health graph 15..60 (3 rows, slid onto the strip's ink like a
    // calendar), clock 58, weather row in fullCal's reserve (fc_band_h band 97..117 — a
    // 3-row top squeezes its row like fullCal's), forecast body 117..168, loading 97..168:
    // the fullCal preset's rects exactly — flicking between the two, nothing moves.
    // tg1: the forecast top's loading overlay starts at 17, under the strip band.
    // tg4: graphless forecast top + clock at Clock alignment: the ink sits on the midline.
    L = compute_ext(TG_WIRES[0], ext_word(0, 0, TG_KIND[0], TG_ALIGN[0]));
    if (s_dump) printf("  TOPGRAPH 0\n");
    check("tg0.top_status", L.top_status, 0, 0, 144, 17);
    check("tg0.top", L.top, 0, 15, 144, 45);
    check("tg0.time", L.time, 0, 58, 144, 45);
    check("tg0.status", L.status, 0, 97, 144, 20);
    check("tg0.bottom", L.bottom, 0, 117, 144, 51);
    check("tg0.loading", L.loading, 0, 97, 144, 71);
    check("tg0.radar", L.radar, 0, 117, 144, 51);
    L = compute_ext(TG_WIRES[1], ext_word(0, 0, TG_KIND[1], TG_ALIGN[1]));
    if (s_dump) printf("  TOPGRAPH 1\n");
    check("tg1.top_status", L.top_status, 0, 0, 144, 17);
    check("tg1.top", L.top, 0, 15, 144, 45);
    check("tg1.time", L.time, 0, 58, 144, 45);
    check("tg1.status", L.status, 0, 103, 144, 0);
    check("tg1.bottom", L.bottom, 0, 103, 144, 65);
    check("tg1.loading", L.loading, 0, 17, 144, 43);
    check("tg1.radar", L.radar, 0, 103, 144, 65);
    L = compute_ext(TG_WIRES[2], ext_word(0, 0, TG_KIND[2], TG_ALIGN[2]));
    if (s_dump) printf("  TOPGRAPH 2\n");
    check("tg2.top_status", L.top_status, 0, 0, 144, 17);
    check("tg2.top", L.top, 0, 59, 144, 45);
    check("tg2.time", L.time, 0, 14, 144, 45);
    check("tg2.status", L.status, 0, 107, 144, 20);
    check("tg2.bottom", L.bottom, 0, 127, 144, 41);
    check("tg2.loading", L.loading, 0, 59, 144, 45);
    check("tg2.radar", L.radar, 0, 127, 144, 41);
    L = compute_ext(TG_WIRES[3], ext_word(0, 0, TG_KIND[3], TG_ALIGN[3]));
    if (s_dump) printf("  TOPGRAPH 3\n");
    check("tg3.top_status", L.top_status, 0, 0, 144, 17);
    check("tg3.top", L.top, 0, 80, 144, 45);
    check("tg3.time", L.time, 0, 33, 144, 45);
    check("tg3.status", L.status, 0, 15, 144, 20);
    check("tg3.bottom", L.bottom, 0, 128, 144, 40);
    check("tg3.loading", L.loading, 0, 128, 144, 40);
    check("tg3.radar", L.radar, 0, 128, 144, 40);
    L = compute_ext(TG_WIRES[4], ext_word(0, 0, TG_KIND[4], TG_ALIGN[4]));
    if (s_dump) printf("  TOPGRAPH 4\n");
    check("tg4.top_status", L.top_status, 0, 0, 144, 17);
    check("tg4.top", L.top, 0, 19, 144, 45);
    check("tg4.time", L.time, 0, 62, 144, 45);
    check("tg4.status", L.status, 0, 62, 144, 0);
    check("tg4.bottom", L.bottom, 0, 107, 144, 0);
    check("tg4.loading", L.loading, 0, 19, 144, 45);
    check("tg4.radar", L.radar, 0, 107, 144, 0);
    L = compute_ext(TG_WIRES[5], ext_word(0, 0, TG_KIND[5], TG_ALIGN[5]));
    if (s_dump) printf("  TOPGRAPH 5\n");
    check("tg5.top_status", L.top_status, 0, 0, 144, 0);
    check("tg5.top", L.top, 0, 63, 144, 45);
    check("tg5.time", L.time, 0, 123, 144, 45);
    check("tg5.status", L.status, 0, 109, 144, 17);
    check("tg5.bottom", L.bottom, 0, 168, 144, 0);
    check("tg5.loading", L.loading, 0, 63, 144, 45);
    check("tg5.radar", L.radar, 0, 168, 144, 0);
#else
    // tg0 = example C on emery: graph 23..83 (3 rows, its hour-label tail inside them),
    // clock 77, row 132..156, body 156..224 — the fullCal preset's rects (host fc 24).
    // tg4: Clock off 3 seats the clock on the midline.
    L = compute_ext(TG_WIRES[0], ext_word(0, 0, TG_KIND[0], TG_ALIGN[0]));
    if (s_dump) printf("  TOPGRAPH 0\n");
    check("tg0.top_status", L.top_status, 2, 2, 196, 21);
    check("tg0.top", L.top, 2, 23, 198, 60);
    check("tg0.time", L.time, 2, 77, 196, 60);
    check("tg0.status", L.status, 2, 132, 196, 24);
    check("tg0.bottom", L.bottom, 2, 156, 198, 68);
    check("tg0.loading", L.loading, 2, 132, 196, 92);
    check("tg0.radar", L.radar, 2, 156, 198, 68);
    L = compute_ext(TG_WIRES[1], ext_word(0, 0, TG_KIND[1], TG_ALIGN[1]));
    if (s_dump) printf("  TOPGRAPH 1\n");
    check("tg1.top_status", L.top_status, 2, 2, 196, 21);
    check("tg1.top", L.top, 2, 23, 198, 60);
    check("tg1.time", L.time, 2, 79, 196, 60);
    check("tg1.status", L.status, 2, 142, 196, 0);
    check("tg1.bottom", L.bottom, 2, 142, 198, 82);
    check("tg1.loading", L.loading, 2, 23, 198, 60);
    check("tg1.radar", L.radar, 2, 142, 198, 82);
    L = compute_ext(TG_WIRES[2], ext_word(0, 0, TG_KIND[2], TG_ALIGN[2]));
    if (s_dump) printf("  TOPGRAPH 2\n");
    check("tg2.top_status", L.top_status, 2, 2, 196, 21);
    check("tg2.top", L.top, 2, 83, 198, 60);
    check("tg2.time", L.time, 2, 19, 196, 60);
    check("tg2.status", L.status, 2, 144, 196, 24);
    check("tg2.bottom", L.bottom, 2, 168, 198, 56);
    check("tg2.loading", L.loading, 2, 83, 198, 60);
    check("tg2.radar", L.radar, 2, 168, 198, 56);
    L = compute_ext(TG_WIRES[3], ext_word(0, 0, TG_KIND[3], TG_ALIGN[3]));
    if (s_dump) printf("  TOPGRAPH 3\n");
    check("tg3.top_status", L.top_status, 2, 2, 196, 21);
    check("tg3.top", L.top, 2, 106, 198, 60);
    check("tg3.time", L.time, 2, 43, 196, 60);
    check("tg3.status", L.status, 2, 22, 196, 24);
    check("tg3.bottom", L.bottom, 2, 167, 198, 57);
    check("tg3.loading", L.loading, 2, 167, 196, 57);
    check("tg3.radar", L.radar, 2, 167, 198, 57);
    L = compute_ext(TG_WIRES[4], ext_word(0, 0, TG_KIND[4], TG_ALIGN[4]));
    if (s_dump) printf("  TOPGRAPH 4\n");
    check("tg4.top_status", L.top_status, 2, 2, 196, 21);
    check("tg4.top", L.top, 2, 26, 198, 60);
    check("tg4.time", L.time, 2, 82, 196, 60);
    check("tg4.status", L.status, 2, 85, 196, 0);
    check("tg4.bottom", L.bottom, 2, 145, 198, 0);
    check("tg4.loading", L.loading, 2, 26, 198, 60);
    check("tg4.radar", L.radar, 2, 145, 198, 0);
    L = compute_ext(TG_WIRES[5], ext_word(0, 0, TG_KIND[5], TG_ALIGN[5]));
    if (s_dump) printf("  TOPGRAPH 5\n");
    check("tg5.top_status", L.top_status, 2, 2, 196, 0);
    check("tg5.top", L.top, 2, 84, 198, 60);
    check("tg5.time", L.time, 2, 161, 196, 60);
    check("tg5.status", L.status, 2, 146, 196, 21);
    check("tg5.bottom", L.bottom, 2, 224, 198, 0);
    check("tg5.loading", L.loading, 2, 84, 198, 60);
    check("tg5.radar", L.radar, 2, 224, 198, 0);
#endif
}

// ── Band sizes (custom layout v2, Phase 2b) ─────────────────────────────────
// Rows of the calendar row unit (15 | 20 px) or FILL. Default: a radar/graph top 3 rows,
// the body FILL. A forecast seat never takes 2 rows (clamped to 3). Spec example D is
// the 4-row forecast top over a filling health body.
#define W(tier, top, body, su, sl, order) \
    ((uint16_t)(((tier) << 8) | ((top) << 6) | ((body) << 4) | ((su) << 2) | (sl) | ((order) << 12)))
static const struct { uint16_t wire; uint16_t ext; } SZ[11] = {
    // 0: forecast top asked for 2 rows → 3 (clamp) + clock + health body fill (TCAB)
    { W(1, 3, 1, 0, 0, 1), 0 },
    // 1: health top 2 rows + clock + forecast body fill
    { W(1, 3, 0, 0, 0, 1), 0 },
    // 2: health top 4 rows + clock + weather row + forecast body fill
    { W(1, 3, 0, 1, 0, 1), 0 },
    // 3: forecast top FILL + clock + health body 3 rows
    { W(1, 3, 1, 0, 0, 1), 0 },
    // 4: radar top 4 rows + clock + forecast body fill (radar tops compile at tier FULL)
    { W(3, 2, 0, 0, 0, 1), 0 },
    // 5: example D — forecast top 4 rows, clock, health body fill (TCB)
    { W(1, 3, 1, 0, 0, 1), 0 },
    // 6: example D graphless — forecast top 4 rows, clock, no body, Clock alignment
    { W(1, 3, 3, 0, 0, 1), 0 },
    // 7: sized body — cal2 + weather row + forecast body 3 rows (TACB), Clock alignment
    { W(2, 1, 0, 1, 0, 0), 0 },
    // 8: the same at Bottom alignment
    { W(2, 1, 0, 1, 0, 0), 0 },
    // 9: both fill → the body fills, the radar top takes its 3-row default
    { W(3, 2, 0, 0, 0, 1), 0 },
    // 10: overflow — 4-row forecast top + clock + two full-tier rows + 4-row health body
    { W(1, 3, 1, 1, 2, 1), 0 },
};
static uint16_t sz_ext(int c) {
    switch (c) {
        case 0:  return ext_word(0, BAND_SIZE_2, 0, 0);
        case 1:  return ext_word(0, BAND_SIZE_2, 1, 0);
        case 2:  return ext_word(0, BAND_SIZE_4, 1, 0);
        case 3:  return ext_word(BAND_SIZE_3, BAND_SIZE_FILL, 0, 0);
        case 4:  return ext_word(0, BAND_SIZE_4, 0, 0);
        case 5:  return ext_word(0, BAND_SIZE_4, 0, 0);
        case 6:  return ext_word(0, BAND_SIZE_4, 0, ALIGN_CLOCK);
        case 7:  return ext_word(BAND_SIZE_3, 0, 0, ALIGN_CLOCK);
        case 8:  return ext_word(BAND_SIZE_3, 0, 0, ALIGN_BOTTOM);
        case 9:  return ext_word(0, BAND_SIZE_FILL, 0, 0);
        default: return ext_word(BAND_SIZE_4, BAND_SIZE_4, 0, 0);
    }
}

static void golden_rects_sized(void) {
    MainLayout L;
#ifndef PBL_PLATFORM_EMERY
    // sz5 = example D: forecast top 15..75 (4 rows), clock solved at 73, health body
    // 118..168 (50). sz6: its graphless variant clamps Clock to 0 (top-anchored).
    // sz10 = the overflow clamp: 13+60+45+14+20 = 152 (the two squeezed rows under the
    // clock take fullCal's reserve and stack flush) → the 4-row body gets 16 px.
    L = compute_ext(SZ[0].wire, sz_ext(0));
    if (s_dump) printf("  SIZED 0\n");
    check("sz0.top", L.top, 0, 15, 144, 45);
    check("sz0.time", L.time, 0, 58, 144, 45);
    check("sz0.status", L.status, 0, 103, 144, 0);
    check("sz0.status_lower", L.status_lower, 0, 103, 144, 0);
    check("sz0.bottom", L.bottom, 0, 103, 144, 65);
    check("sz0.loading", L.loading, 0, 17, 144, 43);
    L = compute_ext(SZ[1].wire, sz_ext(1));
    if (s_dump) printf("  SIZED 1\n");
    check("sz1.top", L.top, 0, 15, 144, 30);
    check("sz1.time", L.time, 0, 43, 144, 45);
    check("sz1.status", L.status, 0, 88, 144, 0);
    check("sz1.status_lower", L.status_lower, 0, 88, 144, 0);
    check("sz1.bottom", L.bottom, 0, 88, 144, 80);
    check("sz1.loading", L.loading, 0, 88, 144, 80);
    L = compute_ext(SZ[2].wire, sz_ext(2));
    if (s_dump) printf("  SIZED 2\n");
    check("sz2.top", L.top, 0, 15, 144, 60);
    check("sz2.time", L.time, 0, 73, 144, 45);
    check("sz2.status", L.status, 0, 112, 144, 20);
    check("sz2.status_lower", L.status_lower, 0, 112, 144, 20);
    check("sz2.bottom", L.bottom, 0, 132, 144, 36);
    check("sz2.loading", L.loading, 0, 112, 144, 56);
    L = compute_ext(SZ[3].wire, sz_ext(3));
    if (s_dump) printf("  SIZED 3\n");
    check("sz3.top", L.top, 0, 15, 144, 63);
    check("sz3.time", L.time, 0, 77, 144, 45);
    check("sz3.status", L.status, 0, 123, 144, 0);
    check("sz3.status_lower", L.status_lower, 0, 123, 144, 0);
    check("sz3.bottom", L.bottom, 0, 123, 144, 45);
    check("sz3.loading", L.loading, 0, 17, 144, 61);
    L = compute_ext(SZ[4].wire, sz_ext(4));
    if (s_dump) printf("  SIZED 4\n");
    check("sz4.top", L.top, 0, 15, 144, 60);
    check("sz4.time", L.time, 0, 73, 144, 45);
    check("sz4.status", L.status, 0, 118, 144, 0);
    check("sz4.status_lower", L.status_lower, 0, 118, 144, 0);
    check("sz4.bottom", L.bottom, 0, 118, 144, 50);
    check("sz4.loading", L.loading, 0, 118, 144, 50);
    L = compute_ext(SZ[5].wire, sz_ext(5));
    if (s_dump) printf("  SIZED 5\n");
    check("sz5.top", L.top, 0, 15, 144, 60);
    check("sz5.time", L.time, 0, 73, 144, 45);
    check("sz5.status", L.status, 0, 118, 144, 0);
    check("sz5.status_lower", L.status_lower, 0, 118, 144, 0);
    check("sz5.bottom", L.bottom, 0, 118, 144, 50);
    check("sz5.loading", L.loading, 0, 17, 144, 58);
    L = compute_ext(SZ[6].wire, sz_ext(6));
    if (s_dump) printf("  SIZED 6\n");
    check("sz6.top", L.top, 0, 15, 144, 60);
    check("sz6.time", L.time, 0, 73, 144, 45);
    check("sz6.status", L.status, 0, 118, 144, 0);
    check("sz6.status_lower", L.status_lower, 0, 118, 144, 0);
    check("sz6.bottom", L.bottom, 0, 118, 144, 0);
    check("sz6.loading", L.loading, 0, 17, 144, 58);
    L = compute_ext(SZ[7].wire, sz_ext(7));
    if (s_dump) printf("  SIZED 7\n");
    check("sz7.top", L.top, 0, 19, 144, 30);
    check("sz7.time", L.time, 0, 62, 144, 45);
    check("sz7.status", L.status, 0, 48, 144, 17);
    check("sz7.status_lower", L.status_lower, 0, 48, 144, 17);
    check("sz7.bottom", L.bottom, 0, 107, 144, 45);
    check("sz7.loading", L.loading, 0, 107, 144, 45);
    L = compute_ext(SZ[8].wire, sz_ext(8));
    if (s_dump) printf("  SIZED 8\n");
    check("sz8.top", L.top, 0, 35, 144, 30);
    check("sz8.time", L.time, 0, 78, 144, 45);
    check("sz8.status", L.status, 0, 64, 144, 17);
    check("sz8.status_lower", L.status_lower, 0, 64, 144, 17);
    check("sz8.bottom", L.bottom, 0, 123, 144, 45);
    check("sz8.loading", L.loading, 0, 123, 144, 45);
    L = compute_ext(SZ[9].wire, sz_ext(9));
    if (s_dump) printf("  SIZED 9\n");
    check("sz9.top", L.top, 0, 15, 144, 45);
    check("sz9.time", L.time, 0, 58, 144, 45);
    check("sz9.status", L.status, 0, 103, 144, 0);
    check("sz9.status_lower", L.status_lower, 0, 103, 144, 0);
    check("sz9.bottom", L.bottom, 0, 103, 144, 65);
    check("sz9.loading", L.loading, 0, 103, 144, 65);
    L = compute_ext(SZ[10].wire, sz_ext(10));
    if (s_dump) printf("  SIZED 10\n");
    check("sz10.top", L.top, 0, 15, 144, 60);
    check("sz10.time", L.time, 0, 73, 144, 45);
    check("sz10.status", L.status, 0, 112, 144, 20);
    check("sz10.status_lower", L.status_lower, 0, 132, 144, 20);
    check("sz10.bottom", L.bottom, 0, 152, 144, 16);
    check("sz10.loading", L.loading, 0, 17, 144, 58);
#else
    // sz5 = example D on emery: forecast top 23..103 (4 rows, the tail inside them),
    // clock 99, health body 162..224 (62).
    L = compute_ext(SZ[0].wire, sz_ext(0));
    if (s_dump) printf("  SIZED 0\n");
    check("sz0.top", L.top, 2, 23, 198, 60);
    check("sz0.time", L.time, 2, 79, 196, 60);
    check("sz0.status", L.status, 2, 142, 196, 0);
    check("sz0.status_lower", L.status_lower, 2, 142, 196, 0);
    check("sz0.bottom", L.bottom, 2, 142, 198, 82);
    check("sz0.loading", L.loading, 2, 23, 198, 60);
    L = compute_ext(SZ[1].wire, sz_ext(1));
    if (s_dump) printf("  SIZED 1\n");
    check("sz1.top", L.top, 2, 23, 198, 40);
    check("sz1.time", L.time, 2, 59, 196, 60);
    check("sz1.status", L.status, 2, 122, 196, 0);
    check("sz1.status_lower", L.status_lower, 2, 122, 196, 0);
    check("sz1.bottom", L.bottom, 2, 122, 198, 102);
    check("sz1.loading", L.loading, 2, 122, 196, 102);
    L = compute_ext(SZ[2].wire, sz_ext(2));
    if (s_dump) printf("  SIZED 2\n");
    check("sz2.top", L.top, 2, 23, 198, 80);
    check("sz2.time", L.time, 2, 97, 196, 60);
    check("sz2.status", L.status, 2, 152, 196, 24);
    check("sz2.status_lower", L.status_lower, 2, 152, 196, 24);
    check("sz2.bottom", L.bottom, 2, 176, 198, 48);
    check("sz2.loading", L.loading, 2, 152, 196, 72);
    L = compute_ext(SZ[3].wire, sz_ext(3));
    if (s_dump) printf("  SIZED 3\n");
    check("sz3.top", L.top, 2, 23, 198, 81);
    check("sz3.time", L.time, 2, 100, 196, 60);
    check("sz3.status", L.status, 2, 164, 196, 0);
    check("sz3.status_lower", L.status_lower, 2, 164, 196, 0);
    check("sz3.bottom", L.bottom, 2, 164, 198, 60);
    check("sz3.loading", L.loading, 2, 23, 198, 81);
    L = compute_ext(SZ[4].wire, sz_ext(4));
    if (s_dump) printf("  SIZED 4\n");
    check("sz4.top", L.top, 2, 23, 196, 80);
    check("sz4.time", L.time, 2, 99, 196, 60);
    check("sz4.status", L.status, 2, 162, 196, 0);
    check("sz4.status_lower", L.status_lower, 2, 162, 196, 0);
    check("sz4.bottom", L.bottom, 2, 162, 198, 62);
    check("sz4.loading", L.loading, 2, 162, 196, 62);
    L = compute_ext(SZ[5].wire, sz_ext(5));
    if (s_dump) printf("  SIZED 5\n");
    check("sz5.top", L.top, 2, 23, 198, 80);
    check("sz5.time", L.time, 2, 99, 196, 60);
    check("sz5.status", L.status, 2, 162, 196, 0);
    check("sz5.status_lower", L.status_lower, 2, 162, 196, 0);
    check("sz5.bottom", L.bottom, 2, 162, 198, 62);
    check("sz5.loading", L.loading, 2, 23, 198, 80);
    L = compute_ext(SZ[6].wire, sz_ext(6));
    if (s_dump) printf("  SIZED 6\n");
    check("sz6.top", L.top, 2, 23, 198, 80);
    check("sz6.time", L.time, 2, 99, 196, 60);
    check("sz6.status", L.status, 2, 162, 196, 0);
    check("sz6.status_lower", L.status_lower, 2, 162, 196, 0);
    check("sz6.bottom", L.bottom, 2, 162, 198, 0);
    check("sz6.loading", L.loading, 2, 23, 198, 80);
    L = compute_ext(SZ[7].wire, sz_ext(7));
    if (s_dump) printf("  SIZED 7\n");
    check("sz7.top", L.top, 2, 26, 196, 40);
    check("sz7.time", L.time, 2, 82, 196, 60);
    check("sz7.status", L.status, 2, 67, 196, 21);
    check("sz7.status_lower", L.status_lower, 2, 67, 196, 21);
    check("sz7.bottom", L.bottom, 2, 145, 198, 60);
    check("sz7.loading", L.loading, 2, 145, 198, 60);
    L = compute_ext(SZ[8].wire, sz_ext(8));
    if (s_dump) printf("  SIZED 8\n");
    check("sz8.top", L.top, 2, 45, 196, 40);
    check("sz8.time", L.time, 2, 101, 196, 60);
    check("sz8.status", L.status, 2, 86, 196, 21);
    check("sz8.status_lower", L.status_lower, 2, 86, 196, 21);
    check("sz8.bottom", L.bottom, 2, 164, 198, 60);
    check("sz8.loading", L.loading, 2, 164, 198, 60);
    L = compute_ext(SZ[9].wire, sz_ext(9));
    if (s_dump) printf("  SIZED 9\n");
    check("sz9.top", L.top, 2, 23, 196, 60);
    check("sz9.time", L.time, 2, 79, 196, 60);
    check("sz9.status", L.status, 2, 142, 196, 0);
    check("sz9.status_lower", L.status_lower, 2, 142, 196, 0);
    check("sz9.bottom", L.bottom, 2, 142, 198, 82);
    check("sz9.loading", L.loading, 2, 142, 196, 82);
    L = compute_ext(SZ[10].wire, sz_ext(10));
    if (s_dump) printf("  SIZED 10\n");
    check("sz10.top", L.top, 2, 23, 198, 80);
    check("sz10.time", L.time, 2, 97, 196, 60);
    check("sz10.status", L.status, 2, 152, 196, 24);
    check("sz10.status_lower", L.status_lower, 2, 176, 198, 24);
    check("sz10.bottom", L.bottom, 2, 200, 198, 24);
    check("sz10.loading", L.loading, 2, 23, 198, 80);
#endif
}

// Invariants for every graphless shape, order and Position (no golden numbers):
//   - every band stays inside [cursor start, floor] (the clock's RECT is solver-seated
//     into its neighbours' blank margins, so only its bottom is bounded), heights >= 0;
//   - the Position moves the block RIGIDLY by one offset in [0, slack], measured
//     against the Top (top-anchored) render, and never moves the strip;
//   - the loading overlay is exactly the remainder under the shifted block;
//   - under Clock, whenever the offset is not clamped, the clock's ink centre sits on
//     the screen midline (±1 for the half-row of an even ink height).
#ifdef PBL_PLATFORM_EMERY
#define GL_FLOOR 224
#define GL_MID 114
#define GL_START_STRIP 22     // content_y 2 + the strip reserve 20
#define GL_START_NOSTRIP 2
#define GL_LOADING_MIN 42     // 2 x STATUS_LARGE_BAND_H (21)
#define LAYOUT_PAD_X_T 2      // mirrors LAYOUT_PAD_X (graphs run to the right edge)
#else
#define GL_FLOOR 168
#define GL_MID 84
#define GL_START_STRIP 13
#define GL_START_NOSTRIP 0
#define GL_LOADING_MIN 34     // 2 x STATUS_LARGE_BAND_H (17)
#define LAYOUT_PAD_X_T 0
#endif
static void graphless_property_tests(void) {
    const struct { int tier, top, su, sl, clock_off, strip_off; } occ[] = {
        { 2, 1, STATUS_SRC_FORECAST, STATUS_SRC_NONE,   0, 0 },   // cal2 + A
        { 3, 1, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST, 0, 0 }, // cal3 dual
        { 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE,   0, 0 },   // no top + A
        { 3, 2, STATUS_SRC_RADAR,    STATUS_SRC_NONE,   0, 0 },   // radar top + A
        { 1, 0, STATUS_SRC_NONE,     STATUS_SRC_NONE,   0, 0 },   // clock only
        { 2, 1, STATUS_SRC_FORECAST, STATUS_SRC_NONE,   1, 0 },   // clockless cal2 + A
        { 2, 1, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST, 0, 1 }, // stripless cal2 dual
        { 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE,   1, 1 },   // lone status row
        { 2, 1, STATUS_SRC_NONE,     STATUS_SRC_NONE,   1, 0 },   // calendar only (ink-slid
        { 3, 1, STATUS_SRC_NONE,     STATUS_SRC_NONE,   1, 0 },   //  under the strip)
    };
    for (int code = 0; code <= 11; code++) {
        for (unsigned o = 0; o < sizeof(occ) / sizeof(occ[0]); o++) {
            uint16_t wire = pack_custom(pack(occ[o].tier, occ[o].top, 3, occ[o].su, occ[o].sl),
                                        occ[o].clock_off, occ[o].strip_off, code);
            MainLayout T = compute_ext(wire, ext_word(0, 0, 0, ALIGN_TOP));
            int cursor_start = occ[o].strip_off ? GL_START_NOSTRIP : GL_START_STRIP;
            int block_end = T.bottom.origin.y;
            int slack = GL_FLOOR - block_end;
            expect("gl.no_body_band", T.bottom.size.h == 0, true);
            expect("gl.block_fits", slack >= 0, true);
            for (int a = ALIGN_CLOCK; a <= ALIGN_BOTTOM; a++) {
                ViewSpec sp = unpack_ext(wire, ext_word(0, 0, 0, a));
                MainLayout L = layout_compute_spec(BOUNDS, &sp, MET(FC_BAND_H, INK));
                int off = L.bottom.origin.y - T.bottom.origin.y;
                expect("gl.off_in_range", off >= 0 && off <= slack, true);
                expect("gl.strip_pinned", memcmp(&L.top_status, &T.top_status, sizeof(GRect)) == 0, true);
                expect("gl.rigid_top", L.top.origin.y == T.top.origin.y + off
                       && L.top.size.h == T.top.size.h, true);
                expect("gl.rigid_time", L.time.origin.y == T.time.origin.y + off, true);
                expect("gl.rigid_status", L.status.origin.y == T.status.origin.y + off, true);
                expect("gl.rigid_lower", L.status_lower.origin.y == T.status_lower.origin.y + off, true);
                // The remainder under the block — or nothing, when it is too short for
                // the overlay's line of text (a sliver would clip it to glyph tops).
                int rem = GL_FLOOR - L.bottom.origin.y;
                expect("gl.loading_is_remainder",
                       L.loading.origin.y == L.bottom.origin.y
                       && L.loading.size.h == (rem >= GL_LOADING_MIN ? rem : 0), true);
                GRect bands[4] = { L.top, L.status, L.status_lower, L.bottom };
                for (int k = 0; k < 4; k++) {
                    expect("gl.h_nonneg", bands[k].size.h >= 0, true);
                    expect("gl.within_floor", bands[k].origin.y + bands[k].size.h <= GL_FLOOR, true);
                    expect("gl.below_start", bands[k].origin.y >= cursor_start, true);
                }
                expect("gl.clock_within_floor", L.time.origin.y + L.time.size.h <= GL_FLOOR, true);
                if (a == ALIGN_TOP) { expect("gl.top_is_zero_off", off == 0, true); }
                if (a == ALIGN_BOTTOM) { expect("gl.bottom_is_full_slack", off == slack, true); }
                if (a == ALIGN_CENTRE) { expect("gl.centre_is_half_slack", off == slack / 2, true); }
                if (a == ALIGN_CLOCK && !occ[o].clock_off && off > 0 && off < slack) {
                    int ink_top = L.time.origin.y + clock_ink_top_in_band(L.time.size.h, INK);
                    int centre2 = 2 * ink_top + INK.ink_h - 1;     // twice the ink centre
                    int d = centre2 - 2 * GL_MID;
                    expect("gl.clock_on_midline", d >= -2 && d <= 2, true);
                }
                if (a == ALIGN_CLOCK && occ[o].clock_off) {
                    expect("gl.clockless_clock_is_centre", off == slack / 2, true);
                }
            }
        }
    }
    printf("graphless_properties OK\n");
}

// Top-graph invariants over every order × occupancy × body × Position:
//   - graph bands (the top graph and the body) are disjoint from the A/B status bands
//     and from each other — the unchanged z-order (graphs created first, bars over them)
//     is safe only because the engine never overlaps a graph with a bar;
//   - both graph rects run the full graph width and stay within [strip reserve, floor];
//   - visibility shows exactly the graphs placed, never the same kind twice.
static bool rects_disjoint(GRect a, GRect b) {
    if (a.size.h == 0 || b.size.h == 0) { return true; }
    return a.origin.y + a.size.h <= b.origin.y || b.origin.y + b.size.h <= a.origin.y;
}

static void top_graph_property_tests(void) {
    const struct { int su, sl, clock_off, strip_off; } occ[] = {
        { STATUS_SRC_FORECAST, STATUS_SRC_NONE,   0, 0 },
        { STATUS_SRC_FORECAST, STATUS_SRC_RADAR,  0, 0 },
        { STATUS_SRC_NONE,     STATUS_SRC_NONE,   0, 0 },
        { STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST, 1, 0 },
        { STATUS_SRC_FORECAST, STATUS_SRC_NONE,   0, 1 },
    };
    const int bodies[3] = { BODY_FORECAST, BODY_HEALTH_GRAPH, BODY_NONE };
    for (int kind = 0; kind <= 1; kind++) {
        for (int bi = 0; bi < 3; bi++) {
            int body = bodies[bi];
            // one seat per graph kind: skip the pair resolve would fold (covered below)
            if ((kind == 0 && body == BODY_FORECAST) || (kind == 1 && body == BODY_HEALTH_GRAPH)) { continue; }
            for (int code = 0; code <= 11; code++) {
                for (unsigned o = 0; o < sizeof(occ) / sizeof(occ[0]); o++) {
                    for (int a = ALIGN_CLOCK; a <= ALIGN_BOTTOM; a++) {
                        uint16_t wire = pack_custom(pack(1, 3, body, occ[o].su, occ[o].sl),
                                                    occ[o].clock_off, occ[o].strip_off, code);
                        ViewSpec sp = view_spec_resolve(unpack_ext(wire, ext_word(0, 0, kind, a)),
                                                        true, true);
                        MainLayout L = layout_compute_spec(BOUNDS, &sp, MET(FC_BAND_H, INK));
                        GRect graphs[2] = { L.top, L.bottom };
                        GRect bars[2] = { L.status, sp.status_lower != STATUS_SRC_NONE
                                                    ? L.status_lower : GRect(0, 0, 0, 0) };
                        for (int g = 0; g < 2; g++) {
                            for (int r = 0; r < 2; r++) {
                                expect("tg.graph_clear_of_bars", rects_disjoint(graphs[g], bars[r]), true);
                            }
                            if (graphs[g].size.h > 0) {
                                expect("tg.graph_full_width", graphs[g].size.w == BOUNDS.size.w - LAYOUT_PAD_X_T, true);
                                expect("tg.graph_within_floor",
                                       graphs[g].origin.y + graphs[g].size.h <= GL_FLOOR, true);
                            }
                        }
                        expect("tg.graphs_disjoint", rects_disjoint(L.top, L.bottom), true);
                        LayerVisibility v = layout_visibility(&sp);
                        expect("tg.top_kind_shown", kind == 0 ? v.forecast : v.health_graph, true);
                        expect("tg.body_kind_shown",
                               body == BODY_FORECAST ? v.forecast
                               : body == BODY_HEALTH_GRAPH ? v.health_graph : true, true);
                        expect("tg.no_calendar", v.calendar, false);
                    }
                }
            }
        }
    }
    printf("top_graph_properties OK\n");
}

// Resolve folds for a graph in the top band (units), and the flick cursor.
static void top_graph_resolve_tests(void) {
    const uint16_t health_top_fc = pack(1, 3, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    // #1 a health top without health data empties the band (no calendar conjured)
    ViewSpec r = view_spec_resolve(unpack_ext(health_top_fc, ext_word(0, 0, 1, 0)), true, false);
    expect("tgr.health_top_empties", r.top == TOP_BAND_EMPTY && r.top_kind == 0, true);
    expect("tgr.health_top_keeps_body", r.body == BODY_FORECAST, true);
    expect("tgr.health_top_stays_stacked", r.stacked, true);
    // #2 a health BODY without health under a forecast top goes empty, not a 2nd forecast
    const uint16_t fc_top_health = pack(1, 3, BODY_HEALTH_GRAPH, STATUS_SRC_NONE, STATUS_SRC_NONE);
    r = view_spec_resolve(unpack_ext(fc_top_health, ext_word(0, 0, 0, 0)), true, false);
    expect("tgr.health_body_to_none", r.top == TOP_BAND_GRAPH && r.body == BODY_NONE, true);
    // ...and a radar body without radar data likewise
    const uint16_t fc_top_radar = pack(1, 3, BODY_RADAR, STATUS_SRC_NONE, STATUS_SRC_NONE);
    r = view_spec_resolve(unpack_ext(fc_top_radar, ext_word(0, 0, 0, 0)), false, true);
    expect("tgr.radar_body_to_none", r.body == BODY_NONE, true);
    // #3 dedupe: the same kind in both seats → the top keeps it
    r = view_spec_resolve(unpack_ext(pack(1, 3, BODY_FORECAST, 0, 0), ext_word(0, 0, 0, 0)), true, true);
    expect("tgr.dedupe_forecast", r.top == TOP_BAND_GRAPH && r.body == BODY_NONE, true);
    r = view_spec_resolve(unpack_ext(pack(1, 3, BODY_HEALTH_GRAPH, 0, 0), ext_word(0, 0, 1, 0)), true, true);
    expect("tgr.dedupe_health", r.body == BODY_NONE, true);
    // Visibility ORs: the top graph's layer shows, the calendar never does.
    r = view_spec_resolve(unpack_ext(fc_top_health, ext_word(0, 0, 0, 0)), true, true);
    LayerVisibility v = layout_visibility(&r);
    expect("tgr.vis_both_graphs", v.forecast && v.health_graph && !v.calendar && !v.radar, true);
    // The flick cursor skips a health-top slot without health (the ext word decides it).
    uint32_t health_top_word = (uint32_t) health_top_fc | ((uint32_t) ext_word(0, 0, 1, 0) << 16);
    expect("tgr.slot_needs_health", view_slot_available(health_top_word, true, false), false);
    expect("tgr.slot_ok_with_health", view_slot_available(health_top_word, true, true), true);
    uint32_t cycle[3] = { pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), health_top_word,
                          pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE) };
    expect("tgr.cursor_skips_health_top", view_cursor_next(0, cycle, true, false) == 2, true);
    printf("top_graph_resolve OK\n");
}

// Sizing invariants over every order × occupancy × top size × body size × Position:
//   - no rect is negative or passes the floor; graph bands stay clear of the status bars;
//   - a FILL band takes exactly the remainder (the block ends on the floor);
//   - a sized radar/health band is exactly rows × row_h whatever it shows (decision 3:
//     a graph's hour-label tail lies INSIDE its rows — the layer pads its own plot), a
//     sized forecast is never under 3 rows, and 2 / 3 rows equal cal2 / cal3 (30|40, 45|60);
//   - without a fill band the block moves rigidly within [0, slack].
#ifdef PBL_PLATFORM_EMERY
#define SZ_ROW 20
#else
#define SZ_ROW 15
#endif
static void sized_property_tests(void) {
    const struct { int top, kind, body, su, sl, clock_off, strip_off; } occ[] = {
        { 3, 0, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, STATUS_SRC_NONE, 0, 0 },
        { 3, 1, BODY_FORECAST,     STATUS_SRC_FORECAST, STATUS_SRC_RADAR, 0, 0 },
        { 3, 1, BODY_NONE,         STATUS_SRC_NONE,     STATUS_SRC_NONE, 0, 1 },
        { 2, 0, BODY_FORECAST,     STATUS_SRC_FORECAST, STATUS_SRC_NONE, 1, 0 },
        { 2, 0, BODY_HEALTH_GRAPH, STATUS_SRC_NONE,     STATUS_SRC_NONE, 0, 0 },
        { 1, 0, BODY_RADAR,        STATUS_SRC_FORECAST, STATUS_SRC_NONE, 0, 0 },
    };
    const int rows_of[5] = { 0, 2, 3, 4, 0 };
    const ClockInk ink = INK;
    for (unsigned o = 0; o < sizeof(occ) / sizeof(occ[0]); o++) {
        int tier = (occ[o].top == 2) ? 3 : (occ[o].top == 1) ? 2 : 1;
        for (int code = 0; code <= 11; code++) {
            for (int ts = 0; ts <= BAND_SIZE_FILL; ts++) {
                for (int bs = 0; bs <= BAND_SIZE_FILL; bs++) {
                    for (int a = ALIGN_CLOCK; a <= ALIGN_BOTTOM; a++) {
                        uint16_t wire = pack_custom(pack(tier, occ[o].top, occ[o].body, occ[o].su, occ[o].sl),
                                                    occ[o].clock_off, occ[o].strip_off, code);
                        ViewSpec sp = view_spec_resolve(unpack_ext(wire, ext_word(bs, ts, occ[o].kind, a)),
                                                        true, true);
                        MainLayout L = layout_compute_spec(BOUNDS, &sp, MET(FC_BAND_H, INK));
                        GRect all[6] = { L.top, L.time, L.status, L.status_lower, L.bottom, L.loading };
                        for (int k = 0; k < 6; k++) {
                            expect("sz.h_nonneg", all[k].size.h >= 0, true);
                            expect("sz.within_floor", all[k].origin.y + all[k].size.h <= GL_FLOOR
                                   || (k == 1 && all[k].size.h > 0), true);   // clock: solver-seated
                        }
                        GRect bars[2] = { L.status, sp.status_lower != STATUS_SRC_NONE ? L.status_lower : GRect(0, 0, 0, 0) };
                        GRect graphs[2] = { sp.top == TOP_BAND_GRAPH || sp.top == TOP_BAND_RADAR ? L.top : GRect(0, 0, 0, 0), L.bottom };
                        for (int g = 0; g < 2; g++) {
                            for (int r = 0; r < 2; r++) {
                                expect("sz.graph_clear_of_bars", rects_disjoint(graphs[g], bars[r]), true);
                            }
                        }
                        bool body_fills = sp.body != BODY_NONE && sp.body_size == 0;
                        bool top_fills = sp.top_size == BAND_SIZE_FILL;
                        expect("sz.one_fill", !(body_fills && top_fills), true);
                        // The alignment stage on sized stacks (nothing fills): one rigid offset
                        // in [0, slack] against the Top render, the strip pinned, every band
                        // at or below the cursor start, the clock on the midline when unclamped.
                        ViewSpec tp = view_spec_resolve(unpack_ext(wire, ext_word(bs, ts, occ[o].kind, ALIGN_TOP)),
                                                        true, true);
                        MainLayout T = layout_compute_spec(BOUNDS, &tp, MET(FC_BAND_H, INK));
                        int start = occ[o].strip_off ? GL_START_NOSTRIP : GL_START_STRIP;
                        expect("sz.strip_pinned", memcmp(&L.top_status, &T.top_status, sizeof(GRect)) == 0, true);
                        GRect placed[4] = { L.top, L.status, L.status_lower, L.bottom };
                        for (int k = 0; k < 4; k++) {
                            expect("sz.below_start", placed[k].size.h == 0 || placed[k].origin.y >= start, true);
                        }
                        if (!body_fills && !top_fills) {
                            int block_end = T.bottom.origin.y + T.bottom.size.h;   // body, or 0-h at block end
                            int slack = GL_FLOOR - block_end;
                            int off = L.bottom.origin.y - T.bottom.origin.y;
                            expect("sz.off_in_range", off >= 0 && off <= (slack > 0 ? slack : 0), true);
                            expect("sz.rigid", L.top.origin.y == T.top.origin.y + off
                                   && L.time.origin.y == T.time.origin.y + off
                                   && L.status.origin.y == T.status.origin.y + off
                                   && L.status_lower.origin.y == T.status_lower.origin.y + off, true);
                            if (a == ALIGN_CLOCK && !occ[o].clock_off && off > 0 && off < slack) {
                                int ink_top = L.time.origin.y + clock_ink_top_in_band(L.time.size.h, ink);
                                int d = 2 * ink_top + ink.ink_h - 1 - 2 * GL_MID;
                                expect("sz.clock_on_midline", d >= -2 && d <= 2, true);
                            }
                        } else {
                            // Something fills: alignment is moot — every rect equals the Top render.
                            expect("sz.fill_ignores_align", memcmp(&L, &T, sizeof(L)) == 0, true);
                            if (top_fills && sp.body != BODY_NONE) {
                                // a filling top takes exactly the remainder: the (sized, last)
                                // body then ends on the floor
                                expect("sz.fill_top_remainder",
                                       L.bottom.origin.y + L.bottom.size.h == GL_FLOOR, true);
                            }
                        }
                        if (body_fills) {
                            expect("sz.body_fill_to_floor", L.bottom.origin.y + L.bottom.size.h == GL_FLOOR, true);
                        } else if (sp.body != BODY_NONE && L.bottom.size.h > 0
                                   && L.bottom.origin.y + L.bottom.size.h < GL_FLOOR) {
                            // an unclamped sized body: exact rows, forecast >= 3 rows
                            int r = rows_of[sp.body_size];
                            if (sp.body == BODY_FORECAST && r == 2) { r = 3; }
                            int want = r * SZ_ROW;
                            expect("sz.body_rows", L.bottom.size.h == want, true);
                        }
                        if ((sp.top == TOP_BAND_RADAR || sp.top == TOP_BAND_GRAPH) && !top_fills
                                && L.top.origin.y + L.top.size.h < GL_FLOOR) {
                            int r = sp.top_size ? rows_of[sp.top_size] : 3;
                            if (sp.top == TOP_BAND_GRAPH && sp.top_kind == 0 && r == 2) { r = 3; }
                            int want = r * SZ_ROW;
                            expect("sz.top_rows", L.top.size.h == want, true);
                        }
                    }
                }
            }
        }
    }
    // 2 / 3 rows of a radar top equal the 2- / 3-row calendar (the row unit is shared).
    ViewSpec r2 = unpack_ext(pack_custom(pack(3, 2, 0, 0, 0), 0, 0, 1), ext_word(0, BAND_SIZE_2, 0, 0));
    ViewSpec r3 = unpack_ext(pack_custom(pack(3, 2, 0, 0, 0), 0, 0, 1), ext_word(0, BAND_SIZE_3, 0, 0));
    ViewSpec c2 = view_spec_unpack(pack_custom(pack(2, 1, 0, 0, 0), 0, 0, 1));
    ViewSpec c3 = view_spec_unpack(pack_custom(pack(3, 1, 0, 0, 0), 0, 0, 1));
    expect("sz.two_rows_is_cal2", layout_compute_spec(BOUNDS, &r2, MET(FC_BAND_H, INK)).top.size.h
           == layout_compute_spec(BOUNDS, &c2, MET(FC_BAND_H, INK)).top.size.h, true);
    expect("sz.three_rows_is_cal3", layout_compute_spec(BOUNDS, &r3, MET(FC_BAND_H, INK)).top.size.h
           == layout_compute_spec(BOUNDS, &c3, MET(FC_BAND_H, INK)).top.size.h, true);
    // Resolve re-normalises after its folds: a FILL health top over no body, without
    // health, empties — and leaves no size or alignment behind (the stored alignment was
    // already moot at decode, when the top filled; the phone never sends it then either).
    ViewSpec hf = view_spec_resolve(unpack_ext(pack(1, 3, 3, 0, 0), ext_word(0, BAND_SIZE_FILL, 1, ALIGN_TOP)),
                                    true, false);
    expect("sz.renormalise", hf.top == TOP_BAND_EMPTY && hf.top_size == 0 && hf.align == 0, true);
    ViewSpec hf2 = view_spec_resolve(unpack_ext(pack(1, 3, 3, 0, 0), ext_word(0, BAND_SIZE_FILL, 1, 0)),
                                     true, true);
    expect("sz.fill_top_kept_with_health", hf2.top == TOP_BAND_GRAPH && hf2.top_size == BAND_SIZE_FILL
           && hf2.align == 0, true);
    // A 2-row radar top without radar data falls back to the 2-row calendar — the same
    // height — so nothing below it moves and the fit the editor promised holds.
    const uint16_t r2w = pack_custom(pack(3, 2, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH), 0, 0, 1);
    ViewSpec with = view_spec_resolve(unpack_ext(r2w, ext_word(BAND_SIZE_2, BAND_SIZE_2, 0, 0)), true, true);
    ViewSpec without = view_spec_resolve(unpack_ext(r2w, ext_word(BAND_SIZE_2, BAND_SIZE_2, 0, 0)), false, true);
    MainLayout Lw = layout_compute_spec(BOUNDS, &with, MET(FC_BAND_H, INK));
    MainLayout Lo = layout_compute_spec(BOUNDS, &without, MET(FC_BAND_H, INK));
    expect("sz.radar2_folds_to_cal2", without.top == TOP_BAND_CALENDAR && without.calendar_rows == 2, true);
    expect("sz.radar2_same_body", Lw.bottom.origin.y == Lo.bottom.origin.y
           && Lw.bottom.size.h == Lo.bottom.size.h, true);
    ViewSpec r4 = view_spec_resolve(unpack_ext(r2w, ext_word(0, BAND_SIZE_4, 0, 0)), false, true);
    expect("sz.radar4_folds_to_cal3", r4.calendar_rows == 3, true);
    // The loading overlay never paints over the strip, whichever seat the forecast is in.
    ViewSpec lone = unpack_ext(pack_custom(pack(1, 0, BODY_FORECAST, 0, 0), 1, 0, 0), 0);
    MainLayout Ll = layout_compute_spec(BOUNDS, &lone, MET(FC_BAND_H, INK));
    expect("sz.loading_under_strip", Ll.loading.origin.y == Ll.top_status.origin.y + Ll.top_status.size.h
           && Ll.loading.origin.y + Ll.loading.size.h == GL_FLOOR && Ll.bottom.origin.y < Ll.loading.origin.y, true);
    printf("sized_properties OK\n");
}

// Order: an order-0 spec with an omission bit renders its stored order, not its tier's
// legacy order. Observable from the rects: the rendered band order is exactly TACB
// minus the absent band — which the goldens above pin pixel-exactly, and which the
// NONE tier's legacy order contradicts (it seats the clock under the strip with the
// status row below it; TACB puts A first).
static void dispatch_order0_omission_stacked(void) {
#ifdef PBL_PLATFORM_EMERY
    const int body_floor = 224;
#else
    const int body_floor = 168;
#endif
    // cal2 dual, clockless, order 0: the present bands must read T, A, B top-to-bottom
    // (TACB minus C), disjoint, with the body last and filling to the bottom pad —
    // the same stack the phone editor displays for this view.
    ViewSpec s = view_spec_unpack(pack_custom(
        pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST), 1, 0, 0));
    MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
    expect("dispatch0.time_collapsed", L.time.size.h == 0, true);
    expect("dispatch0.t_above_a",
           L.top.origin.y + L.top.size.h <= L.status.origin.y, true);
    expect("dispatch0.a_above_b",
           L.status.origin.y + L.status.size.h <= L.status_lower.origin.y, true);
    expect("dispatch0.b_above_body",
           L.status_lower.origin.y + L.status_lower.size.h <= L.bottom.origin.y, true);
    expect("dispatch0.body_fills",
           L.bottom.origin.y + L.bottom.size.h == body_floor, true);

    // NONE-tier stripless CLOCKED view: TACB puts A above C. The legacy order puts
    // the clock first — the sharpest observable that the omission switched orders.
    ViewSpec n = view_spec_unpack(pack_custom(
        pack(1, 0, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 1, 0));
    MainLayout Ln = layout_compute_spec(BOUNDS, &n, MET(FC_BAND_H, INK));
    expect("dispatch0.a_above_clock", Ln.status.origin.y < Ln.time.origin.y, true);
    printf("dispatch_order0_omission_stacked OK\n");
}

// The clocked FULL dual (3-row calendar or radar top + both status rows) historically
// overlapped its two bands by fc_band_h - WEATHER_STATUS_HEIGHT (6px / emery 10px) —
// which is why no preset ever emitted it. Custom layouts make it reachable, so the
// carve now reserves the full band height there: bands adjacent, body abuts the lower.
static void full_dual_fix_tests(void) {
    const uint16_t shapes[] = {
        pack(3, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST),   // cal3 dual, clocked
        pack(3, 2, 0, STATUS_SRC_RADAR,  STATUS_SRC_FORECAST),   // radar-top dual, clocked
    };
    for (unsigned i = 0; i < sizeof(shapes) / sizeof(shapes[0]); i++) {
        ViewSpec s = view_spec_unpack(shapes[i]);
        MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
        expect("full_dual.bands_adjacent",
               L.status_lower.origin.y == L.status.origin.y + L.status.size.h, true);
        expect("full_dual.body_abuts_lower",
               L.bottom.origin.y == L.status_lower.origin.y + L.status_lower.size.h, true);
        expect("full_dual.no_overlap",
               L.status.origin.y + L.status.size.h <= L.status_lower.origin.y, true);
    }
    printf("full_dual_fix OK\n");
}

// The strip's stack reserve — mirrors CALENDAR_STATUS_HEIGHT in layout.c (the cursor
// row every stacked view starts at while the strip is present), the same mirroring
// convention as the row lifts above.
#ifdef PBL_PLATFORM_EMERY
#define STRIP_RESERVE 20
#define STRIP_FREE_ROW 21   // reserve + a radar top's 1-row slide (the ink ends inside the reserve)
#else
#define STRIP_RESERVE 13
#define STRIP_FREE_ROW 15   // the first row the strip's descender tails do not reach (= reserve + slide)
#endif

// Property invariants for every clockless shape, both platforms — no golden numbers:
// the time band collapses, the ink solver is inert, the body strictly grows vs the
// clocked twin, and the status/lower/body chain never overlaps (reserve == band_h).
static void clockless_property_tests(void) {
    const uint16_t bases[] = {
        pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
        pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_NONE),
        pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST),
        pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST),
        pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
        pack(3, 1, 0, STATUS_SRC_NONE, STATUS_SRC_NONE),
        pack(3, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST),
        pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE),
        pack(1, 0, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
        pack(1, 0, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST),
        pack(1, 0, 2, STATUS_SRC_NONE, STATUS_SRC_NONE),
    };
    const ClockInk inks[] = { { 0, 35 }, { 2, 46 }, { -2, 29 }, { 1, 40 } };
    for (unsigned i = 0; i < sizeof(bases) / sizeof(bases[0]); i++) {
        uint16_t wire = pack_custom(bases[i], 1, 0, 0);
        ViewSpec s = view_spec_unpack(wire);
        MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));

        expect("ckl.time_collapsed", L.time.size.h == 0, true);

        // Ink inert: with no clock there is nothing to centre — every rect (L.time
        // included) must be byte-identical whatever the time font's ink says.
        for (unsigned k = 0; k < sizeof(inks) / sizeof(inks[0]); k++) {
            MainLayout Lk = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, inks[k]));
            expect("ckl.ink_inert", memcmp(&L, &Lk, sizeof(L)) == 0, true);
        }

        // The freed clock band converts into body pixels, always.
        ViewSpec sc = view_spec_unpack(bases[i]);
        MainLayout Lc = layout_compute_spec(BOUNDS, &sc, MET(FC_BAND_H, INK));
        expect("ckl.body_grows", L.bottom.size.h > Lc.bottom.size.h, true);

        // Band chain never overlaps: upper floor <= lower top, lower floor <= body top
        // (the FULL dual is the shape this proves). L.status_lower is only a real band
        // when the lower slot is filled — otherwise it aliases the upper band
        // (view_spec.h's "else == status" contract) and must not be tested against the body.
        if (s.status_lower != STATUS_SRC_NONE) {
            if (s.status_upper != STATUS_SRC_NONE) {
                expect("ckl.upper_clears_lower",
                       L.status.origin.y + L.status.size.h <= L.status_lower.origin.y, true);
            }
            expect("ckl.lower_clears_body",
                   L.status_lower.origin.y + L.status_lower.size.h <= L.bottom.origin.y, true);
        } else if (s.status_upper != STATUS_SRC_NONE) {
            expect("ckl.upper_clears_body",
                   L.status.origin.y + L.status.size.h <= L.bottom.origin.y, true);
        }

        // Stripless variants of the same shape: the strip band collapses and its
        // reserve leaves the stack. NOT asserted any more: "the stripless body grows
        // vs the clocked LEGACY view" — omission views reflow in their stored order,
        // whose un-squeezed large-font rows (band + clearance in flow) can cost more
        // than the strip frees (the cal2 dual on the 144px watches lands 1px short of
        // the clocked preset's body). What IS exact among omission views: removing the
        // strip frees its reserve row for row — the both-omissions body is the
        // clockless body plus exactly STRIP_RESERVE — and removing the clock from a
        // stripless view still converts its band into body pixels.
        ViewSpec ss = view_spec_unpack(pack_custom(bases[i], 0, 1, 0));
        MainLayout Ls = layout_compute_spec(BOUNDS, &ss, MET(FC_BAND_H, INK));
        expect("sfl.strip_collapsed", Ls.top_status.size.h == 0, true);
        ViewSpec sb = view_spec_unpack(pack_custom(bases[i], 1, 1, 0));
        MainLayout Lb = layout_compute_spec(BOUNDS, &sb, MET(FC_BAND_H, INK));
        // The strip frees its reserve (13 | 20 rows) — plus, on the 144 px watches, the
        // rows between the reserve and the strip's ink end that a band leading under it
        // keeps clear (a status row or the graph starts on row 15; a radar top slid onto
        // the ink owes its clearance from its real end): at most STRIP_FREE_ROW.
        int freed = Lb.bottom.size.h - L.bottom.size.h;
        expect("both.strip_reserve_freed", freed >= STRIP_RESERVE && freed <= STRIP_FREE_ROW, true);
        expect("both.body_grows_past_stripless", Lb.bottom.size.h > Ls.bottom.size.h, true);
    }
    printf("clockless_properties OK\n");
}

// Brief Task 3: positional unpack + visibility.
static void test_unpack_positional(void) {
    ViewSpec s = view_spec_unpack(pack(2 /*compact*/, 1 /*cal*/, 0 /*fc*/,
                                       STATUS_SRC_RADAR, STATUS_SRC_FORECAST));
    expect("unpack_positional.rows", s.calendar_rows == 2, true);
    expect("unpack_positional.su", s.status_upper == STATUS_SRC_RADAR, true);
    expect("unpack_positional.sl", s.status_lower == STATUS_SRC_FORECAST, true);
    LayerVisibility v = layout_visibility(&s);
    expect("unpack_positional.vis", v.radar_status && v.weather_status && !v.health_status, true);
    printf("unpack_positional OK\n");
}

// Custom-layout wire bits: clockOff(10) | stripOff(11) | order(12-15). Legacy values
// keep all three fields zero; resolve passes them through untouched (its demotions
// read content sources, never geometry flags).
static void test_unpack_custom_bits(void) {
    uint16_t base = pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE);   // CAL2 forecast

    ViewSpec legacy = view_spec_unpack(base);
    expect("custom_bits.legacy_clock_on", legacy.clock_off == 0, true);
    expect("custom_bits.legacy_strip_on", legacy.strip_off == 0, true);
    expect("custom_bits.legacy_order_zero", legacy.order == 0, true);

    ViewSpec s = view_spec_unpack(pack_custom(base, 1, 0, 0));
    expect("custom_bits.clock_off", s.clock_off == 1, true);
    expect("custom_bits.clock_off_only", s.strip_off == 0 && s.order == 0, true);
    s = view_spec_unpack(pack_custom(base, 0, 1, 0));
    expect("custom_bits.strip_off", s.strip_off == 1, true);
    s = view_spec_unpack(pack_custom(base, 0, 0, 11));
    expect("custom_bits.order", s.order == 11, true);
    // Bit 15 set (order >= 8): the value rides the AppMessage int16 as negative and is
    // recovered by config_wire's (uint16_t) cast — pin that a full-width value decodes.
    // Order 11 (0b1011) is the highest VALID code carrying bit 15.
    s = view_spec_unpack(pack_custom(base, 1, 1, 11));
    expect("custom_bits.full_width", s.clock_off == 1 && s.strip_off == 1 && s.order == 11, true);
    // Garbage order codes (12-15 — no compiler emits them) clamp to 0 at the decode
    // boundary, so spec.order is a trustworthy STACK_ORDER index everywhere downstream
    // (the engine's order lookup reads it unchecked). The flag and content bits
    // decode unharmed.
    s = view_spec_unpack(pack_custom(base, 0, 0, 12));
    expect("custom_bits.order_garbage_low_clamped", s.order == 0, true);
    s = view_spec_unpack(pack_custom(base, 1, 1, 15));
    expect("custom_bits.order_garbage_high_clamped",
           s.order == 0 && s.clock_off == 1 && s.strip_off == 1, true);
    // The 10-bit content fields are untouched by the new bits.
    expect("custom_bits.content_intact",
           s.calendar_rows == 2 && s.top == TOP_BAND_CALENDAR && s.body == BODY_FORECAST
           && s.status_upper == STATUS_SRC_FORECAST && s.status_lower == STATUS_SRC_NONE, true);

    // resolve: capability strips demote content but never touch the custom fields —
    // a clockless view stays clockless as configured while its graphs degrade. The status
    // bars are not among them: the Radar bar and the Health bar stay without their data.
    ViewSpec d = view_spec_unpack(pack_custom(
        pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_HEALTH), 1, 1, 7));
    ViewSpec r = view_spec_resolve(d, /*has_radar*/false, /*has_health*/false);
    expect("custom_bits.resolve_body_demoted", r.body == BODY_FORECAST, true);
    expect("custom_bits.resolve_status_bars_kept",
           r.status_upper == STATUS_SRC_RADAR && r.status_lower == STATUS_SRC_HEALTH, true);
    expect("custom_bits.resolve_keeps_clock_off", r.clock_off == 1, true);
    expect("custom_bits.resolve_keeps_strip_off", r.strip_off == 1, true);
    expect("custom_bits.resolve_keeps_order", r.order == 7, true);

    // The Health bar stays without health under either order: nothing is stripped, so no
    // row moves to the other band (3.0.0's named bars; before, a stripped upper promoted
    // the survivor under the legacy order).
    ViewSpec so = view_spec_unpack(pack_custom(
        pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST), 0, 0, 7));
    ViewSpec ro = view_spec_resolve(so, true, /*has_health*/false);
    expect("custom_bits.stacked_health_kept",
           ro.status_upper == STATUS_SRC_HEALTH && ro.status_lower == STATUS_SRC_FORECAST, true);
    ViewSpec lo = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
    ViewSpec rl = view_spec_resolve(lo, true, false);
    expect("custom_bits.legacy_health_kept",
           rl.status_upper == STATUS_SRC_HEALTH && rl.status_lower == STATUS_SRC_FORECAST, true);

    // Clockless views render the LARGE status font (status_tier_for): a clockless
    // dual keeps the COMPACT tier — the clock the squeeze makes room for is absent —
    // and a clockless FULL-tier seat un-squeezes too; the CLOCKED shapes keep the
    // historical tiers. Resolve applies the same rule to what survives.
    ViewSpec cd = view_spec_unpack(pack_custom(
        pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST), 1, 0, 0));
    expect("custom_bits.clockless_dual_large", cd.status_tier == LAYOUT_TIER_COMPACT, true);
    expect("custom_bits.clocked_dual_still_squeezed",
           view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST)).status_tier
           == LAYOUT_TIER_FULL, true);
    ViewSpec cf = view_spec_unpack(pack_custom(
        pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 0, 0));
    expect("custom_bits.clockless_full_large", cf.status_tier == LAYOUT_TIER_COMPACT, true);
    // Removing the TOP STRIP un-squeezes too — either chrome removal frees the rows
    // the large type wants; with both present the historical tier stands (presets).
    ViewSpec sf = view_spec_unpack(pack_custom(
        pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 1, 0));
    expect("custom_bits.stripless_full_large", sf.status_tier == LAYOUT_TIER_COMPACT, true);
    expect("custom_bits.full_chrome_stays_squeezed",
           view_spec_unpack(pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)).status_tier
           == LAYOUT_TIER_FULL, true);
    expect("custom_bits.resolve_matches_unpack_tier",
           view_spec_resolve(cd, true, true).status_tier == LAYOUT_TIER_COMPACT, true);
    printf("unpack_custom_bits OK\n");
}

static bool same_rect(GRect a, GRect b) {
    return a.origin.x == b.origin.x && a.origin.y == b.origin.y
        && a.size.w == b.size.w && a.size.h == b.size.h;
}

// ── Custom layout v2: the ext word (view_spec_apply_ext) ────────────────────
#ifdef PBL_PLATFORM_EMERY
// emery: a view's graph style rides ext bits 9-10 (view-cycle.js packExt); the other ext
// fields decode unharmed beside it, and code 3 (no compiler emits it) reads as the first.
static void graph_style_ext_tests(void) {
    expect("graph_style.none", view_ext_graph_style(0) == 0, true);
    expect("graph_style.second", view_ext_graph_style(1u << 9) == 1, true);
    expect("graph_style.third", view_ext_graph_style(2u << 9) == 2, true);
    expect("graph_style.code3_first", view_ext_graph_style(3u << 9) == 0, true);
    const uint16_t ext = (uint16_t) (3u | (2u << 7) | (2u << 9));   // bodySize 4, align 2, style 3
    expect("graph_style.beside_fields", view_ext_graph_style(ext) == 2, true);
    ViewSpec s = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    view_spec_apply_ext(&s, ext);
    expect("graph_style.fields_unharmed", s.body_size == 3 && s.align == 2, true);
    expect("graph_style.high_bits_ignored", view_ext_graph_style(0x7800) == 0, true);
}

// emery: bars 4 to 6 ride a row's source plus 3 when the row's ext bit is set (bit 11 the
// upper row, bit 12 the lower; view-cycle.js packExt), and a row that is off stays off. They
// are status rows like the others: the same bands and tier, a flick stop on their own,
// and resolve keeps them.
static void extra_bars_ext_tests(void) {
    const uint16_t dual = pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH);
    ViewSpec s = unpack_ext(dual, VIEW_EXT_UPPER_BAR_HI);
    expect("bars.upper_bar4",
           s.status_upper == STATUS_SRC_BAR4 && s.status_lower == STATUS_SRC_HEALTH, true);
    s = unpack_ext(dual, VIEW_EXT_LOWER_BAR_HI);
    expect("bars.lower_bar6",
           s.status_upper == STATUS_SRC_FORECAST && s.status_lower == STATUS_SRC_BAR6, true);
    s = unpack_ext(pack(2, 1, 0, STATUS_SRC_RADAR, STATUS_SRC_NONE),
                   VIEW_EXT_UPPER_BAR_HI | VIEW_EXT_LOWER_BAR_HI);
    expect("bars.upper_bar5_lower_off",
           s.status_upper == STATUS_SRC_BAR5 && s.status_lower == STATUS_SRC_NONE, true);
    // Beside the other ext fields, each unharmed.
    const uint16_t ext = (uint16_t)(ext_word(BAND_SIZE_2, 0, 0, ALIGN_TOP) | (2u << 9)
                                    | VIEW_EXT_UPPER_BAR_HI);
    s = unpack_ext(dual, ext);
    expect("bars.fields_unharmed", s.body_size == BAND_SIZE_2 && s.align == ALIGN_TOP
           && view_ext_graph_style(ext) == 2 && s.status_upper == STATUS_SRC_BAR4, true);

    ViewSpec bars = unpack_ext(dual, VIEW_EXT_UPPER_BAR_HI | VIEW_EXT_LOWER_BAR_HI);
    ViewSpec base = view_spec_unpack(dual);
    expect("bars.both", bars.status_upper == STATUS_SRC_BAR4
           && bars.status_lower == STATUS_SRC_BAR6, true);
    expect("bars.same_tier", bars.status_tier == base.status_tier
           && bars.stacked == base.stacked, true);
    MainLayout Lbars = layout_compute_spec(BOUNDS, &bars, MET(FC_BAND_H, INK));
    MainLayout Lbase = layout_compute_spec(BOUNDS, &base, MET(FC_BAND_H, INK));
    expect("bars.same_geometry", memcmp(&Lbars, &Lbase, sizeof(Lbars)) == 0, true);
    expect("bars.visible", layout_status_visible(&bars, STATUS_SRC_BAR4)
           && layout_status_visible(&bars, STATUS_SRC_BAR6), true);
    expect("bars.not_the_first_three", layout_status_visible(&bars, STATUS_SRC_FORECAST)
           || layout_status_visible(&bars, STATUS_SRC_RADAR)
           || layout_status_visible(&bars, STATUS_SRC_HEALTH), false);
    expect("bars.upper_band", same_rect(layout_status_band(&bars, &Lbars, STATUS_SRC_BAR4),
                                        Lbars.status), true);
    expect("bars.lower_band",
           same_rect(layout_status_band(&bars, &Lbars, STATUS_SRC_BAR6), Lbars.status_lower), true);
    ViewSpec r = view_spec_resolve(bars, false, false);
    expect("bars.resolve_keeps", r.status_upper == STATUS_SRC_BAR4
           && r.status_lower == STATUS_SRC_BAR6, true);
    // A flick view with only a bar 4 to 6 on it is a stop, as one with only a Forecast bar is.
    const uint32_t lone = (uint32_t) pack_custom(pack(1, 0, 3, STATUS_SRC_FORECAST,
                                                      STATUS_SRC_NONE), 1, 1, 0)
                        | ((uint32_t) VIEW_EXT_UPPER_BAR_HI << 16);
    expect("bars.lone_bar_is_a_stop", view_slot_available(lone, true, true), true);
    const uint32_t lone_lower = (uint32_t) pack_custom(pack(1, 0, 3, STATUS_SRC_NONE,
                                                            STATUS_SRC_RADAR), 1, 1, 0)
                              | ((uint32_t) VIEW_EXT_LOWER_BAR_HI << 16);
    expect("bars.lone_lower_bar_is_a_stop", view_slot_available(lone_lower, true, true), true);
    printf("extra_bars_ext OK\n");
}

// emery: Daily summary is a band of the stack (docs/adr/0015): view_spec_place_daily fixes it before
// a walk slot from CLAY_DAILY_SUMMARY's place (1 + how many bands stand above it); the engine
// stacks it at its own height, seated as a calendar is, flush over a forecast graph and
// DAILY_GRAPH_GAP rows under one (layout_daily_join).
static ViewSpec daily_at(uint16_t wire, uint16_t ext, uint8_t place, uint16_t look) {
    ViewSpec s = unpack_ext(wire, ext);
    view_spec_place_daily(&s, place, look);
    return s;
}

static void daily_summary_band_tests(void) {
    const uint16_t look = 5 | DAILY_LOOK_ICONS;   // 49 rows
    const int h = daily_summary_h(look);
    const LayoutMetrics m = MET(FC_BAND_H, INK);
    // No top area, the clock, the Forecast bar, the forecast graph: a NONE view walks T C A B.
    const uint16_t none_fc = pack(1, 0, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    ViewSpec s = daily_at(none_fc, 0, 1, look);
    expect("daily.first", s.daily == 2 && s.stacked && s.order == 1 && s.daily_look == look, true);
    // Beside it the rows take a 2-row calendar's tier: COMPACT, a clocked dual FULL; without it
    // the view keeps its own.
    expect("daily.compact_tier", s.status_tier == LAYOUT_TIER_COMPACT
           && view_spec_unpack(none_fc).status_tier == LAYOUT_TIER_NONE, true);
    expect("daily.dual_full_tier", daily_at(pack(1, 0, BODY_FORECAST, STATUS_SRC_FORECAST,
                                                 STATUS_SRC_RADAR), 0, 1, look).status_tier
           == LAYOUT_TIER_FULL, true);
    expect("daily.none_keeps_tier", daily_at(none_fc, 0, 0, look).status_tier == LAYOUT_TIER_NONE,
           true);
    expect("daily.first_stands_alone", layout_daily_join(&s) == DAILY_JOIN_NONE, true);
    s = daily_at(none_fc, 0, 2, look);
    expect("daily.after_the_clock", s.daily == 3, true);
    s = daily_at(none_fc, 0, 3, look);
    expect("daily.over_the_graph", s.daily == 5 && layout_daily_join(&s) == DAILY_JOIN_OVER, true);
    s = daily_at(none_fc, 0, 4, look);
    expect("daily.under_the_graph", s.daily == 6 && layout_daily_join(&s) == DAILY_JOIN_UNDER, true);
    s = daily_at(none_fc, 0, 6, look);
    expect("daily.past_them_all", s.daily == 6, true);
    s = daily_at(none_fc, 0, 0, look);
    expect("daily.none", s.daily == 0 && !s.stacked && s.order == 0, true);
    // A compact calendar keeps its legacy order (T A C B) as its order: after the calendar, before
    // the Forecast bar.
    s = daily_at(pack(2, 1, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 2, look);
    expect("daily.compact_order", s.order == 0 && s.stacked && s.daily == 2, true);
    // Beside a graph that is not the forecast: alone; a forecast top graph joins.
    s = daily_at(pack(1, 0, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 4, look);
    expect("daily.under_a_health_graph", layout_daily_join(&s) == DAILY_JOIN_NONE, true);
    const uint16_t fc_top = pack(1, 3, BODY_NONE, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    s = daily_at(fc_top, 0, 2, look);
    expect("daily.under_a_forecast_top", s.daily == 2 && layout_daily_join(&s) == DAILY_JOIN_UNDER,
           true);
    s = daily_at(fc_top, ext_word(0, 0, 1, 0), 2, look);
    expect("daily.under_a_health_top", layout_daily_join(&s) == DAILY_JOIN_NONE, true);
    // The slot is fixed on the configured view: a radar graph folded to the forecast joins it, and
    // a peek drops the band.
    s = daily_at(pack(1, 0, BODY_RADAR, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 3, look);
    expect("daily.over_the_radar", layout_daily_join(&s) == DAILY_JOIN_NONE, true);
    ViewSpec r = view_spec_resolve(s, false, true);
    expect("daily.over_the_folded_radar", r.daily == 5 && layout_daily_join(&r) == DAILY_JOIN_OVER,
           true);
    layout_peek_spec(&r);
    expect("daily.not_in_the_peek", r.daily == 0 && layout_daily_join(&r) == DAILY_JOIN_NONE, true);

    // First under the strip: the calendar's seat on the strip's ink, its own height, then the clock.
    ViewSpec cal = view_spec_unpack(pack_custom(pack(3, 1, BODY_FORECAST, STATUS_SRC_FORECAST,
                                                     STATUS_SRC_NONE), 0, 0, 1));
    MainLayout Lc = layout_compute_spec(BOUNDS, &cal, m);
    s = daily_at(none_fc, 0, 1, look);
    MainLayout L = layout_compute_spec(BOUNDS, &s, m);
    check("daily5.daily", L.daily, Lc.top.origin.x, Lc.top.origin.y, Lc.top.size.w, h);
    expect("daily5.height", h == 49, true);
    expect("daily5.clock_under", L.time.origin.y > L.daily.origin.y + h - 20, true);
    expect("daily5.graph_fills", L.bottom.origin.y + L.bottom.size.h == 224, true);
    s = daily_at(none_fc, 0, 1, 5);
    MainLayout L29 = layout_compute_spec(BOUNDS, &s, m);
    expect("daily5_no_icons.height", L29.daily.size.h == 29, true);
    expect("daily5_no_icons.graph_taller", L29.bottom.size.h == L.bottom.size.h + 20, true);
    // A screen's Bold values counts the room for the icon beside its high over its low: at 3 days
    // 52 rows (of 38); at 5 days as without (49). The look the fit draws is laid out at its own
    // rows: the icon beside its high over its low at 5 days, 43, the graph 6 rows taller.
    s = daily_at(none_fc, 0, 1, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD);
    expect("daily3_bold.height", layout_compute_spec(BOUNDS, &s, m).daily.size.h == 52, true);
    s = daily_at(none_fc, 0, 1, 3 | DAILY_LOOK_ICONS);
    expect("daily3.height", layout_compute_spec(BOUNDS, &s, m).daily.size.h == 38, true);
    s = daily_at(none_fc, 0, 1, look | DAILY_LOOK_BOLD);
    expect("daily5_bold.height", layout_compute_spec(BOUNDS, &s, m).daily.size.h == 49, true);
    s = daily_at(none_fc, 0, 1, look | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE | (2 << DAILY_LOOK_GAP_SHIFT));
    MainLayout L43 = layout_compute_spec(BOUNDS, &s, m);
    expect("daily5_beside.height", L43.daily.size.h == 43
           && L43.bottom.size.h == L.bottom.size.h + 6, true);
    // The clock's ink centres between the summary's ink (DAILY_PAD in from its edges) and the
    // row under it, the gaps within a row of each other.
    const int clock_ink_top = L.time.origin.y + L.time.size.h / 2 + INK.centre_off - INK.ink_h / 2;
    const int above = clock_ink_top - (L.daily.origin.y + h - DAILY_PAD);
    const int below = status_band_ink_top(L.status.origin.y, L.status.size.h, 24)
                      - (clock_ink_top + INK.ink_h);
    expect("daily5.clock_centred", above - below >= -1 && above - below <= 1, true);

    // Right over the filling forecast graph: flush on it.
    s = daily_at(none_fc, 0, 3, look);
    L = layout_compute_spec(BOUNDS, &s, m);
    expect("daily_over.flush", L.daily.origin.y + L.daily.size.h == L.bottom.origin.y
           && L.daily.size.h == h && L.daily.origin.y >= L.status.origin.y + L.status.size.h, true);
    expect("daily_over.graph_fills", L.bottom.origin.y + L.bottom.size.h == 224, true);
    // The clock, the Forecast bar, 5 days with icons and the forecast graph: the graph keeps its
    // 3-row floor (the Forecast bar at the compact tier's row).
    expect("daily_over.graph_floor", L.bottom.size.h >= 3 * 20, true);
    // Right under it: the graph leaves it its rows, DAILY_GRAPH_GAP of them first.
    s = daily_at(none_fc, 0, 4, look | DAILY_LOOK_NO_WD);
    L = layout_compute_spec(BOUNDS, &s, m);
    expect("daily_under.flush", L.bottom.origin.y + L.bottom.size.h == L.daily.origin.y
           && L.daily.size.h == 35 + DAILY_GRAPH_GAP && L.daily.origin.y + L.daily.size.h == 224,
           true);
    // Under the health graph: a calendar's clearance between.
    s = daily_at(pack(1, 0, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 4, look);
    L = layout_compute_spec(BOUNDS, &s, m);
    expect("daily_alone.clearance", L.daily.origin.y == L.bottom.origin.y + L.bottom.size.h
           + STATUS_FORECAST_CLEARANCE && L.daily.size.h == h, true);
    // Right under a forecast top graph: flush under its band, the next band after it.
    s = daily_at(pack_custom(fc_top, 0, 0, 1), 0, 2, look);
    L = layout_compute_spec(BOUNDS, &s, m);
    expect("daily_under_top.flush", L.top.origin.y + L.top.size.h == L.daily.origin.y
           && L.daily.size.h == h + DAILY_GRAPH_GAP
           && L.time.origin.y + L.time.size.h > L.daily.origin.y + L.daily.size.h, true);
    // Between two status bars, clear of both.
    const uint16_t two = pack(1, 0, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_RADAR);
    s = daily_at(two, 0, 3, look);
    L = layout_compute_spec(BOUNDS, &s, m);
    expect("daily_bars.between", L.daily.origin.y >= L.status.origin.y + L.status.size.h
           && L.status_lower.origin.y >= L.daily.origin.y + L.daily.size.h
           && L.bottom.origin.y + L.bottom.size.h == 224, true);
    // A view without it parks a band of no rows.
    s = unpack_ext(none_fc, 0);
    L = layout_compute_spec(BOUNDS, &s, m);
    expect("daily_none.no_rows", L.daily.size.h == 0, true);
    printf("daily_summary_band OK\n");
}
#endif

static void ext_decode_tests(void) {
    // ext 0 is the IDENTITY for every shape the goldens pin (presets and every custom
    // omission/order shape): no field moves, so no pre-v2 pixel can.
    const uint16_t wires[] = {
        pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
        pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
        pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST),
        pack(1, 0, 1, STATUS_SRC_HEALTH, STATUS_SRC_NONE),
        pack(1, 0, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE),
        pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE),
        pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_FORECAST),
        pack_custom(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 1, 11),
        pack_custom(pack(3, 2, 0, STATUS_SRC_RADAR, STATUS_SRC_NONE), 0, 0, 5),
        pack_custom(pack(1, 0, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 1, 0),
    };
    for (unsigned i = 0; i < sizeof(wires) / sizeof(wires[0]); i++) {
        ViewSpec a = view_spec_unpack(wires[i]);
        ViewSpec b = a;
        view_spec_apply_ext(&b, 0);
        expect("ext.identity", memcmp(&a, &b, sizeof(a)) == 0, true);
    }

    // Decode: every field lands where packExt put it.
    const uint16_t graphless = pack(2, 1, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    ViewSpec s = unpack_ext(graphless, ext_word(0, 0, 0, ALIGN_BOTTOM));
    expect("ext.body_none_decodes", s.body == BODY_NONE, true);
    expect("ext.align_decodes", s.align == ALIGN_BOTTOM, true);
    ViewSpec r = unpack_ext(pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE),
                            ext_word(BAND_SIZE_2, BAND_SIZE_4, 0, 0));
    expect("ext.sizes_decode", r.body_size == BAND_SIZE_2 && r.top_size == BAND_SIZE_4, true);

    // Normalisation (the phone's extFields applies the same rules):
    // seat defaults read 0 — an explicit fill body, a 3-row top.
    expect("ext.body_fill_is_default",
           unpack_ext(pack(2, 1, 0, 1, 0), ext_word(BAND_SIZE_FILL, 0, 0, 0)).body_size == 0, true);
    expect("ext.top_3_is_default",
           unpack_ext(pack(3, 2, 0, 0, 0), ext_word(0, BAND_SIZE_3, 0, 0)).top_size == 0, true);
    // sizes only where a seat takes them: never on a calendar/empty top, never on no body
    expect("ext.calendar_top_takes_no_size",
           unpack_ext(pack(3, 1, 0, 1, 0), ext_word(0, BAND_SIZE_4, 0, 0)).top_size == 0, true);
    expect("ext.empty_top_takes_no_size",
           unpack_ext(pack(1, 0, 0, 1, 0), ext_word(0, BAND_SIZE_FILL, 0, 0)).top_size == 0, true);
    expect("ext.no_body_takes_no_size",
           unpack_ext(graphless, ext_word(BAND_SIZE_4, 0, 0, 0)).body_size == 0, true);
    // top_kind only on a graph top; out-of-range size codes 5-7 → 0
    expect("ext.kind_needs_graph_top",
           unpack_ext(pack(3, 2, 0, 0, 0), ext_word(0, 0, 1, 0)).top_kind == 0, true);
    ViewSpec junk = unpack_ext(pack(3, 2, 0, 0, 0), ext_word(6, 7, 0, 0));
    expect("ext.out_of_range_sizes", junk.body_size == 0 && junk.top_size == 0, true);
    // one fill per view: a FILL radar top under a filling body → the body fills
    ViewSpec both = unpack_ext(pack(3, 2, 0, 0, 0), ext_word(0, BAND_SIZE_FILL, 0, 0));
    expect("ext.both_fill_body_wins", both.top_size == 0 && spec_fills_body(&both), true);
    // align survives only while nothing fills
    expect("ext.align_moot_with_fill",
           unpack_ext(pack(2, 1, 0, 1, 0), ext_word(0, 0, 0, ALIGN_BOTTOM)).align == 0, true);
    expect("ext.align_kept_sized_body",
           unpack_ext(pack(2, 1, 0, 1, 0), ext_word(BAND_SIZE_2, 0, 0, ALIGN_TOP)).align
           == ALIGN_TOP, true);
    expect("ext.align_moot_with_fill_top",
           unpack_ext(pack(3, 2, 3, 0, 0), ext_word(0, BAND_SIZE_FILL, 0, ALIGN_TOP)).align
           == 0, true);

    // Resolve re-normalises after its folds: a sized radar top without radar data folds
    // back to a calendar, which takes no size — the stale size must not survive.
    ViewSpec rt = unpack_ext(pack(3, 2, 3, STATUS_SRC_NONE, STATUS_SRC_NONE),
                             ext_word(0, BAND_SIZE_4, 0, ALIGN_TOP));
    ViewSpec rr = view_spec_resolve(rt, /*has_radar*/false, true);
    expect("ext.resolve_folded_top_drops_size",
           rr.top == TOP_BAND_CALENDAR && rr.top_size == 0, true);
    expect("ext.resolve_keeps_align_graphless", rr.align == ALIGN_TOP, true);

    // The status-tier body exemption (decided): a graphless view un-squeezes like a
    // clockless/stripless one — the removed graph frees the rows the large type wants.
    ViewSpec gd = view_spec_unpack(pack(2, 1, 3, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
    expect("ext.graphless_dual_large", gd.status_tier == LAYOUT_TIER_COMPACT, true);
    ViewSpec g3 = view_spec_unpack(pack(3, 1, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    expect("ext.graphless_cal3_large", g3.status_tier == LAYOUT_TIER_COMPACT, true);
    expect("ext.resolve_keeps_graphless_tier",
           view_spec_resolve(gd, true, true).status_tier == LAYOUT_TIER_COMPACT, true);
    expect("ext.graphed_dual_still_squeezed",
           view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST)).status_tier
           == LAYOUT_TIER_FULL, true);

    // No graph layer is visible for BODY_NONE.
    LayerVisibility v = layout_visibility(&gd);
    expect("ext.graphless_no_graph", v.forecast || v.health_graph || v.radar, false);

    // The ORDER is decided on the configured spec and survives resolve's folds: an
    // order-0 view stacked only by a sized radar top keeps its stored T A C when radar
    // data is missing (the top folds to a calendar and loses its size), instead of
    // falling back to the FULL tier's legacy T C A — the status row must not cross the
    // clock with the data.
    const uint16_t sized_radar = pack(3, 2, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    for (int has_radar = 0; has_radar <= 1; has_radar++) {
        ViewSpec sr = view_spec_resolve(unpack_ext(sized_radar, ext_word(0, BAND_SIZE_4, 0, 0)),
                                        has_radar, true);
        expect("ext.sticky_engine_flag", sr.stacked, true);
        MainLayout L = layout_compute_spec(BOUNDS, &sr, MET(FC_BAND_H, INK));
        expect("ext.sticky_engine_order", L.status.origin.y < L.time.origin.y, true);
    }
    // ...while a preset (nothing stacked configured) keeps its legacy order.
    expect("ext.preset_not_stacked",
           view_spec_resolve(view_spec_unpack(sized_radar), false, true).stacked, false);

    // A custom view with NOTHING on it (every source folded away) is never a flick stop.
    const uint32_t empty = pack_custom(pack(1, 0, 3, STATUS_SRC_NONE, STATUS_SRC_NONE), 1, 1, 0);
    expect("ext.empty_view_not_a_stop", view_slot_available(empty, true, true), false);
    const uint32_t lone_row = pack_custom(pack(1, 0, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 1, 0);
    expect("ext.lone_row_is_a_stop", view_slot_available(lone_row, true, true), true);
    const uint32_t lone_clock = pack(1, 0, 3, STATUS_SRC_NONE, STATUS_SRC_NONE);
    expect("ext.lone_clock_is_a_stop", view_slot_available(lone_clock, true, true), true);
    printf("ext_decode OK\n");
}

// Brief Task 3: per-band availability downgrades. The status rows are never downgraded
// (see test_resolve_health_bar_kept): each bar keeps its band without its data.
static void test_resolve_no_health_no_radar(void) {
    // health+forecast dense, neither capability: both rows keep their bands.
    ViewSpec s = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
    ViewSpec r = view_spec_resolve(s, /*has_radar*/false, /*has_health*/false);
    expect("resolve_nhnr.health_row_kept", r.status_upper == STATUS_SRC_HEALTH, true);
    expect("resolve_nhnr.fc_row_kept_below", r.status_lower == STATUS_SRC_FORECAST, true);
    // The Radar bar stays without radar data: both rows keep their bands.
    ViewSpec s2 = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_RADAR, STATUS_SRC_FORECAST));
    ViewSpec r2 = view_spec_resolve(s2, false, true);
    expect("resolve_nhnr.radar_row_kept", r2.status_upper == STATUS_SRC_RADAR, true);
    expect("resolve_nhnr.fc_row_kept", r2.status_lower == STATUS_SRC_FORECAST, true);
    printf("resolve_no_health_no_radar OK\n");
}

static void viewspec_tests(void) {
    // Packed 10-bit decode: tier<<8 | top<<6 | body<<4 | statusUpper<<2 | statusLower.
    // The wire `top` field uses EMPTY=0, CALENDAR=1, RADAR=2 (see src/pkjs/layout/domain/view-cycle.js);
    // view_spec_unpack translates it to the C TopBand enum. su/sl are StatusSource values.
    ViewSpec u = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)); // CAL2 forecast-upper
    expect("unpack.cal2.rows", u.calendar_rows == 2, true);
    expect("unpack.cal2.top", u.top == TOP_BAND_CALENDAR, true);
    expect("unpack.cal2.body", u.body == BODY_FORECAST, true);
    expect("unpack.cal2.su", u.status_upper == STATUS_SRC_FORECAST, true);
    expect("unpack.cal2.sl", u.status_lower == STATUS_SRC_NONE, true);

    u = view_spec_unpack(pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE));  // radar-top, statusless
    expect("unpack.rdrtop.rows", u.calendar_rows == 3, true);
    expect("unpack.rdrtop.top", u.top == TOP_BAND_RADAR, true);
    expect("unpack.rdrtop.body", u.body == BODY_FORECAST, true);
    LayerVisibility vn = layout_visibility(&u);
    expect("rdrtop.radar_visible", vn.radar, true);
    expect("rdrtop.calendar_hidden", vn.calendar, false);
    expect("rdrtop.forecast_visible", vn.forecast, true);
    expect("rdrtop.no_status", vn.weather_status || vn.radar_status || vn.health_status, false);

    // Dual (health upper + forecast lower) under a compact top view promotes the tier to FULL.
    u = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
    expect("unpack.dual.su", u.status_upper == STATUS_SRC_HEALTH, true);
    expect("unpack.dual.sl", u.status_lower == STATUS_SRC_FORECAST, true);
    expect("unpack.dual.tier_full", u.status_tier == LAYOUT_TIER_FULL, true);

    expect("unpack.off_tier", view_spec_unpack(0).calendar_rows == 0, true);

    // Availability resolve without health: the Health bar keeps its seat, so the dense pair
    // stays a DUAL on the squeezed full-tier font, as with health.
    ViewSpec r = view_spec_resolve(view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST)),
                                   true, false);
    expect("resolve.nohealth.health_upper_kept", r.status_upper == STATUS_SRC_HEALTH, true);
    expect("resolve.nohealth.fc_lower_kept", r.status_lower == STATUS_SRC_FORECAST, true);
    expect("resolve.nohealth.dual_full", r.status_tier == LAYOUT_TIER_FULL, true);
    r = view_spec_resolve(view_spec_unpack(pack(1, 0, 1, STATUS_SRC_HEALTH, STATUS_SRC_NONE)),
                          true, false);   // NONE tier, health graph body + health upper
    expect("resolve.nohealth.graph_to_forecast", r.body == BODY_FORECAST, true);
    expect("resolve.nohealth.health_status_kept", r.status_upper == STATUS_SRC_HEALTH, true);

    // Radar-in-body under a calendar stays radar WHEN data present.
    r = view_spec_resolve(view_spec_unpack(pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE)), true, true);
    expect("resolve.radar_body_with_cal_ok", r.body == BODY_RADAR, true);
    r = view_spec_resolve(view_spec_unpack(pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE)), false, true);
    expect("resolve.radar_body_fallback", r.body == BODY_FORECAST, true);
    expect("resolve.radar_body_status_kept", r.status_upper == STATUS_SRC_RADAR, true);

    // Radar-in-top without data falls back to a calendar top band.
    r = view_spec_resolve(view_spec_unpack(pack(3, 2, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)), false, true);
    expect("resolve.radar_top_fallback", r.top == TOP_BAND_CALENDAR, true);

    // Radar status row on a forecast body (the retired BODY_RADAR_STATUS, now positional):
    // radar row upper + forecast row lower, forecast graph in the body.
    ViewSpec rs = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_RADAR, STATUS_SRC_FORECAST));
    LayerVisibility vrs = layout_visibility(&rs);
    expect("rdrstat.radar_body_hidden", vrs.radar, false);   // no radar top/body band
    expect("rdrstat.forecast_shown", vrs.forecast, true);
    expect("rdrstat.radar_status_on", vrs.radar_status, true);
    expect("rdrstat.weather_status_on", vrs.weather_status, true);
    ViewSpec rsn = view_spec_resolve(rs, false, false);      // no radar data
    expect("rdrstat.no_radar_radar_row_kept", rsn.status_upper == STATUS_SRC_RADAR, true);
    expect("rdrstat.no_radar_fc_row_kept", rsn.status_lower == STATUS_SRC_FORECAST, true);
    // ...and it draws exactly as with radar data: nothing moves when the first frame lands.
    MainLayout Lrs = layout_compute_spec(BOUNDS, &rs, MET(FC_BAND_H, INK));
    MainLayout Lrsn = layout_compute_spec(BOUNDS, &rsn, MET(FC_BAND_H, INK));
    expect("rdrstat.no_radar_same_rows",
           Lrs.status.origin.y == Lrsn.status.origin.y && Lrs.status.size.h == Lrsn.status.size.h
           && Lrs.status_lower.origin.y == Lrsn.status_lower.origin.y
           && Lrs.time.origin.y == Lrsn.time.origin.y && Lrs.bottom.origin.y == Lrsn.bottom.origin.y,
           true);
}

static void peek_tests(void) {
    // layout_compute_peek: the active view minus its calendar, fit into the clear area above
    // a Timeline Quick View overlay. Date strip stays at top, then clock, status, body.
    // Start from a full-cal forecast+weather view; peek ignores top/calendar. Visibility:
    // calendar hidden (top emptied), forecast + weather status still on.
    ViewSpec s = view_spec_unpack(pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));   // CAL3 forecast
    layout_peek_spec(&s);   // the transform main_window applies (layout.h)
    LayerVisibility v = layout_visibility(&s);
    expect("peek.calendar_hidden",        v.calendar, false);
    expect("peek.forecast_visible",       v.forecast, true);
    expect("peek.weather_status_visible", v.weather_status, true);

#ifndef PBL_PLATFORM_EMERY
    GRect clear = GRect(0, 0, 144, 117);   // 168 - 51 overlay
#else
    GRect clear = GRect(0, 0, 200, 171);   // emery: 228 - 57 overlay (measured on the emulator)
#endif
    MainLayout L = layout_compute_peek(clear, &s, MET(FC_BAND_H, INK));
    // The strip band is the same clamp-free height peek creates on the main window (17 / 23),
    // so growing it shifts the peek's clock/status/body down by the same amount — peek has no
    // calendar to absorb it, and it is a transient overlay layout with no pinned clock.
#ifndef PBL_PLATFORM_EMERY
    // strip 17; available 117-17-20=80; clock 80*45/96=37; status@54 h20; forecast@74 h43.
    check("peek.top_status", L.top_status, 0, 0,  144, 17);
    check("peek.top",        L.top,        0, 17, 144, 0);
    check("peek.time",       L.time,       0, 17, 144, 37);
    check("peek.status",     L.status,     0, 54, 144, 20);
    check("peek.bottom",     L.bottom,     0, 74, 144, 43);
    expect("peek.graph_kept", s.body == BODY_FORECAST, true);   // the clock fits: 37 >= 35
#else
    // strip 21; available 171-21-24=126; clock 126*45/96=59; status@80 h24; forecast@104 h67.
    check("peek.top_status", L.top_status, 0, 0,  200, 21);
    check("peek.top",        L.top,        0, 21, 200, 0);
    // 19: clock_seat_y() centres the 46 rows of ink between the strip's ink and the row's.
    check("peek.time",       L.time,       0, 19, 200, 59);
    check("peek.status",     L.status,     0, 80, 200, 24);
    check("peek.bottom",     L.bottom,     0, 104, 200, 67);
    expect("peek.graph_kept", s.body == BODY_FORECAST, true);   // the clock fits: 59 >= 46
#endif

    // A statusless view: clock + body only, status band collapses to zero height.
    ViewSpec sn = view_spec_unpack(pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    sn.top = TOP_BAND_EMPTY; sn.calendar_rows = 0;
    sn.status_upper = STATUS_SRC_NONE; sn.status_lower = STATUS_SRC_NONE;
    MainLayout Ln = layout_compute_peek(clear, &sn, MET(FC_BAND_H, INK));
    expect("peekNone.status_zero_h", Ln.status.size.h == 0, true);
    expect("peekNone.body_fills",    Ln.bottom.size.h > L.bottom.size.h, true);

    // DUAL status stacks two bands between the clock and the body — health on L.status
    // (upper) above weather on L.status_lower (lower), the order render_active_view maps.
    ViewSpec sd = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));   // dual
    sd.top = TOP_BAND_EMPTY; sd.calendar_rows = 0; sd.status_tier = LAYOUT_TIER_FULL;
    LayerVisibility vd = layout_visibility(&sd);
    expect("peekDual.both_status", vd.weather_status && vd.health_status, true);
    MainLayout Ld = layout_compute_peek(clear, &sd, MET(FC_BAND_H, INK));
    LayerVisibility vd2 = layout_visibility(&sd);
#ifndef PBL_PLATFORM_EMERY
    // strip 17; available 117-17-40=60. The weights would leave the clock 60*45/96=28 rows, short
    // of its 35 rows of ink, and the graph 32: the clock takes all 60 instead, the rows sit on
    // the overlay (health@77 weather@97, h20) and the graph hides.
    check("peekDual.time",         Ld.time,         0, 17, 144, 60);
    check("peekDual.status",       Ld.status,       0, 77, 144, 20);
    check("peekDual.status_lower", Ld.status_lower, 0, 97, 144, 20);
    check("peekDual.bottom",       Ld.bottom,       0, 117, 144, 0);
    expect("peekDual.graph_hidden", sd.body == BODY_NONE && !vd2.forecast && !vd2.health_graph, true);
    expect("peekDual.rows_kept",    vd2.weather_status && vd2.health_status, true);
#else
    // strip 21; available 171-21-48=102; clock 102*45/96=47, room for its 46 rows of ink, so
    // the graph stays: health@68 weather@92 (h24); fc@116 h55.
    check("peekDual.time",         Ld.time,         0, 19, 200, 47);
    check("peekDual.status",       Ld.status,       0, 68, 200, 24);
    check("peekDual.status_lower", Ld.status_lower, 0, 92, 200, 24);
    check("peekDual.bottom",       Ld.bottom,       0, 116, 200, 55);
    expect("peekDual.graph_kept", sd.body == BODY_FORECAST && vd2.forecast, true);
#endif

    // A graphless custom flick (no graph, top bar and clock removed, a Position and a
    // stale size): peek puts the clock and strip back, clears the v2 geometry fields, and
    // keeps BODY_NONE — the peek body stays blank (decided), no graph layer unhides.
    ViewSpec g = unpack_ext(pack_custom(pack(2, 1, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 1, 1, 4),
                            ext_word(0, 0, 0, ALIGN_BOTTOM));
    layout_peek_spec(&g);
    expect("peekGraphless.chrome_back", g.clock_off == 0 && g.strip_off == 0, true);
    expect("peekGraphless.v2_cleared",
           g.align == 0 && g.top_size == 0 && g.body_size == 0 && g.top_kind == 0, true);
    expect("peekGraphless.body_none_kept", g.body == BODY_NONE, true);
    LayerVisibility vg = layout_visibility(&g);
    expect("peekGraphless.no_graph", vg.forecast || vg.health_graph || vg.radar, false);
    expect("peekGraphless.status_kept", vg.weather_status, true);

    // A graph alone in the top band is promoted into the peek body; a view with a body
    // graph peeks with that one (the top band is dropped either way).
    ViewSpec lone_fc = unpack_ext(pack(1, 3, 3, STATUS_SRC_NONE, STATUS_SRC_NONE), ext_word(0, 0, 0, 0));
    layout_peek_spec(&lone_fc);
    expect("peekTopGraph.forecast_promoted", lone_fc.body == BODY_FORECAST && lone_fc.top == TOP_BAND_EMPTY, true);
    ViewSpec lone_h = unpack_ext(pack(1, 3, 3, STATUS_SRC_NONE, STATUS_SRC_NONE), ext_word(0, 0, 1, 0));
    layout_peek_spec(&lone_h);
    expect("peekTopGraph.health_promoted", lone_h.body == BODY_HEALTH_GRAPH, true);
    ViewSpec both = unpack_ext(pack(1, 3, BODY_HEALTH_GRAPH, 0, 0), ext_word(0, 0, 0, 0));
    layout_peek_spec(&both);
    LayerVisibility vb = layout_visibility(&both);
    expect("peekTopGraph.body_graph_kept", both.body == BODY_HEALTH_GRAPH && vb.health_graph && !vb.forecast, true);
}

// Each graph layer frames to its seat: the top band when a custom layout put that graph
// there, else the body band.
static void graph_frame_tests(void) {
    ViewSpec s = unpack_ext(pack(1, 3, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, 0), ext_word(0, 0, 0, 0));
    MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
    expect("frame.forecast_in_top", layout_forecast_frame(&s, &L).origin.y == L.top.origin.y
           && layout_forecast_frame(&s, &L).size.h == L.top.size.h, true);
    expect("frame.health_in_body", layout_health_frame(&s, &L).origin.y == L.bottom.origin.y
           && layout_health_frame(&s, &L).size.h == L.bottom.size.h, true);
    ViewSpec h = unpack_ext(pack(1, 3, BODY_FORECAST, 0, 0), ext_word(0, 0, 1, 0));
    MainLayout Lh = layout_compute_spec(BOUNDS, &h, MET(FC_BAND_H, INK));
    expect("frame.health_in_top", layout_health_frame(&h, &Lh).origin.y == Lh.top.origin.y, true);
    expect("frame.forecast_in_body", layout_forecast_frame(&h, &Lh).origin.y == Lh.bottom.origin.y, true);
    ViewSpec p = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, 0));   // a preset
    MainLayout Lp = layout_compute_spec(BOUNDS, &p, MET(FC_BAND_H, INK));
    expect("frame.preset_body", layout_forecast_frame(&p, &Lp).origin.y == Lp.bottom.origin.y
           && layout_health_frame(&p, &Lp).origin.y == Lp.bottom.origin.y, true);
    printf("graph_frames OK\n");
}

static void radar_placement_tests(void) {
#ifndef PBL_PLATFORM_EMERY
    // radar in body under a 2-row calendar, radar status row (upper).
    ViewSpec s = view_spec_unpack(pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE));
    MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
    check("cal2radar.radar", L.radar, 0, 103, 144, 65);   // == compact L.bottom
    check("cal2radar.top",   L.top,   0, 15, 144, 30);    // 2-row calendar band intact

    // radar in body under a 3-row calendar.
    s = view_spec_unpack(pack(3, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE));
    L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
    check("cal3radar.radar", L.radar, 0, 117, 144, 51);   // == full L.bottom

    // radar in top, forecast in body, forecast status row (upper).
    s = view_spec_unpack(pack(3, 2, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
    // Radar shares L.top with the calendar, so it slides down with it under the taller strip.
    check("rdrtop.radar", L.radar, 0, 15, 144, 45);       // == full L.top
    check("rdrtop.bottom", L.bottom, 0, 117, 144, 51);    // status band present → squeezed forecast

    // statusless radar-top forecast flick.
    s = view_spec_unpack(pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE));
    L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H, INK));
    check("rdrtopNone.radar",  L.radar,  0, 15, 144, 45);   // radar keeps the full top band
    check("rdrtopNone.bottom", L.bottom, 0, 103, 144, 65);  // no status row → forecast == compact tier
    check("rdrtopNone.loading", L.loading, 0, 103, 144, 65);// loading covers the reclaimed forecast
#endif
}

// Brief Task 4: per-field band geometry. Relationship (not magic-pixel) assertions on a
// fixed 144x168 reference with fc_band_h 14 (== WEATHER_STATUS_HEIGHT, so a carved lower
// band exactly fills its reserved slot) — the relationships hold on both platform compiles.
// Ink-centring lifts — mirrors the *_INK_LIFT constants in src/c/windows/layout.c (same
// mirroring convention as the font table in the seating section below). Each compact preset
// lifts its upper band off the shared anchor by its own correction; the swapped view's
// clock rect lifts too.
// Only the two ROW lifts remain to mirror: the clock's own lifts are gone, derived now by
// clock_seat_y(), so no test may treat L.time.origin.y as a fixed anchor any more.
#ifdef PBL_PLATFORM_EMERY
#define LONE_ROW_LIFT 0     // COMPACT_LONE_ROW_INK_LIFT
#define DENSE_ROW_LIFT 1    // COMPACT_DENSE_ROW_INK_LIFT
#else
#define LONE_ROW_LIFT 0
#define DENSE_ROW_LIFT (-1)
#endif

static void test_geometry_lower_only(void) {
    // compactCal + swap: forecast in the lower band, upper empty.
    ViewSpec s = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST));
    MainLayout L = layout_compute_spec(GRect(0, 0, 144, 168), &s, MET(14 /*fc_band_h*/, INK));
    ViewSpec up = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));  // normal upper
    MainLayout Lu = layout_compute_spec(GRect(0, 0, 144, 168), &up, MET(14, INK));
    int freed_row = Lu.top.size.h / 2;   // 2-row compact calendar -> one row is cal_h/2
    // The lower band starts inside the clock band and abuts the forecast body top: it is carved
    // from the freed_row-sized slot at the top of the bottom band, but the clamp-free band is
    // TALLER than that slot, so its surplus grows UPWARD into the clock band's blank bottom
    // margin (the seated line and the forecast both keep exactly the pixels they had).
    expect("geometry_lower_only.below_clock_top",
           L.status_lower.origin.y > L.time.origin.y, true);
    // The clock's rect FLOATS now (clock_seat_y centres its ink between its neighbours), so it
    // is no longer a fixed reference. Reconstruct the unlifted anchor every band below still
    // derives from: in the swap layout L.bottom.origin.y == forecast_y + freed_row, so the
    // anchored clock bottom is L.bottom.origin.y - freed_row.
    int clock_bottom_anchor = L.bottom.origin.y - freed_row;
    expect("geometry_lower_only.overhangs_clock_slack",
           clock_bottom_anchor - L.status_lower.origin.y
               == L.status_lower.size.h - freed_row, true);
    // ...and the overhang is real, not zero: the clamp-free band IS taller than the slot.
    expect("geometry_lower_only.surplus_is_real",
           L.status_lower.size.h > freed_row, true);
    expect("geometry_lower_only.abuts_forecast",
           L.status_lower.origin.y + L.status_lower.size.h <= L.bottom.origin.y + 1, true);
    expect("geometry_lower_only.has_height", L.status_lower.size.h > 0, true);
    expect("geometry_lower_only.upper_collapsed", L.status.size.h == 0, true);
    // With no upper status the clock reclaims the freed 3rd-calendar-row: it sits exactly one
    // calendar row higher than in the un-swapped view (it can no longer be stated as "abuts
    // L.top's bottom" — the calendar band now slides down under the font-sized strip while the
    // clock stays anchored to the strip's reserve, so L.top overhangs the clock band's top).
    // Stated on the ANCHOR rather than the seated rect: the two presets have different ink
    // neighbours (swap sits under the calendar and over the lower row; the un-swapped sits under
    // the upper row and over the graph), so the solver legitimately places their rects a
    // different distance apart. What "reclaims the freed row" means is that the anchor moved by
    // exactly one calendar row, and that is still exact.
    expect("geometry_lower_only.clock_reclaims_freed_row",
           (L.bottom.origin.y - freed_row - L.time.size.h)
               == (Lu.bottom.origin.y - Lu.time.size.h) - freed_row, true);
    // Size-preserving swap: the lone lower status uses the SAME band height and COMPACT tier as a
    // lone upper status — swapping changes position, not size (a 100% top/bottom size swap).
    expect("geometry_lower_only.same_band_height_as_upper",
           L.status_lower.size.h == Lu.status.size.h, true);
    expect("geometry_lower_only.tier_compact", s.status_tier == LAYOUT_TIER_COMPACT, true);
    expect("geometry_lower_only.upper_tier_compact", up.status_tier == LAYOUT_TIER_COMPACT, true);
    printf("geometry_lower_only OK\n");
}

// The lone-status tier rule: only a DUAL (two stacked rows) squeezes to the smaller full-tier
// status font so both fit. A LONE status row keeps the larger compact font whether it lands in
// the upper (freed 3rd-cal-row) slot or the lower (swap) slot — so a lone lower row stays
// COMPACT, making the clock/status swap a size-preserving position change (see the FULL<COMPACT
// status-font sizes in layer_util.h / status_row.c).
static void test_resolve_tier_lower_only(void) {
    // Configured lone lower (the swap layout) stays compact too.
    ViewSpec c = view_spec_resolve(view_spec_unpack(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST)),
                                   true, true);
    expect("resolve_tier_lower_only.swap_compact", c.status_tier == LAYOUT_TIER_COMPACT, true);

    // A lone UPPER row under a compact calendar is compact as well.
    ViewSpec u = view_spec_resolve(view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)),
                                   true, true);
    expect("resolve_tier_lower_only.upper_only_compact", u.status_tier == LAYOUT_TIER_COMPACT, true);

    // Only a DUAL (two rows) promotes to the squeezed full tier.
    ViewSpec d = view_spec_resolve(view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST)),
                                   true, true);
    expect("resolve_tier_lower_only.dual_full", d.status_tier == LAYOUT_TIER_FULL, true);

    // Unpack alone (before resolve): lone lower stays compact.
    ViewSpec un = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST));
    expect("resolve_tier_lower_only.unpack_lone_lower_compact", un.status_tier == LAYOUT_TIER_COMPACT, true);
    printf("resolve_tier_lower_only OK\n");
}

// The Health bar is a status bar like the others (3.0.0's named bars: it holds what its
// slots hold), so it stays without health, as the Radar bar stays without radar data: its
// health slots show their placeholders. Concretely: compactDense's health default
// [CAL2_HF_D] while health is unavailable keeps the dense pair and draws exactly as with
// health, so nothing moves when health comes back. A view that shows the Health bar stays
// a flick stop; only the health GRAPH needs health.
static void test_resolve_health_bar_kept(void) {
    // compactDense health default (health upper + forecast lower), health missing.
    ViewSpec hf = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
    ViewSpec r = view_spec_resolve(hf, true, false);
    expect("health_bar.upper_kept", r.status_upper == STATUS_SRC_HEALTH, true);
    expect("health_bar.lower_kept", r.status_lower == STATUS_SRC_FORECAST, true);

    // It renders EXACTLY like the view with health.
    ViewSpec with = view_spec_resolve(hf, true, true);
    MainLayout Ln = layout_compute_spec(BOUNDS, &r, MET(FC_BAND_H, INK));
    MainLayout Lh = layout_compute_spec(BOUNDS, &with, MET(FC_BAND_H, INK));
    expect("health_bar.same_clock", Ln.time.origin.y == Lh.time.origin.y, true);
    expect("health_bar.same_status_bands",
           Ln.status.origin.y == Lh.status.origin.y && Ln.status.size.h == Lh.status.size.h
           && Ln.status_lower.origin.y == Lh.status_lower.origin.y, true);
    expect("health_bar.same_body", Ln.bottom.origin.y == Lh.bottom.origin.y
                                && Ln.bottom.size.h == Lh.bottom.size.h, true);

    // A configured lone lower (the swap layout) stays below.
    ViewSpec c = view_spec_resolve(view_spec_unpack(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST)),
                                   true, true);
    expect("health_bar.swap_untouched",
           c.status_upper == STATUS_SRC_NONE && c.status_lower == STATUS_SRC_FORECAST, true);

    // A dense Radar bar + Health bar view with neither radar nor health data: both bars keep
    // their seats, the chart body demotes.
    ViewSpec hu = view_spec_resolve(view_spec_unpack(pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_HEALTH)),
                                    false, false);
    expect("health_bar.radar_upper_kept", hu.status_upper == STATUS_SRC_RADAR, true);
    expect("health_bar.health_lower_kept", hu.status_lower == STATUS_SRC_HEALTH, true);
    expect("health_bar.body_fc", hu.body == BODY_FORECAST, true);

    // compactDense's radar default (radar upper + forecast lower) before the first radar
    // frame: the Radar bar stays, so the view is the dense pair it is with radar data.
    ViewSpec rd = view_spec_resolve(view_spec_unpack(pack(2, 1, 0, STATUS_SRC_RADAR, STATUS_SRC_FORECAST)),
                                    false, true);
    expect("health_bar.radar_bar_not_stripped",
           rd.status_upper == STATUS_SRC_RADAR && rd.status_lower == STATUS_SRC_FORECAST, true);

    // A screen showing the Health bar (alone, no clock) is still a flick stop without
    // health; the health graph is not.
    const uint32_t bar_only = pack_custom(pack(1, 0, 3, STATUS_SRC_HEALTH, STATUS_SRC_NONE), 1, 1, 0);
    expect("health_bar.bar_view_is_a_stop", view_slot_available(bar_only, true, false), true);
    const uint32_t graph_view = pack(1, 0, BODY_HEALTH_GRAPH, STATUS_SRC_HEALTH, STATUS_SRC_NONE);
    expect("health_bar.graph_view_needs_health", view_slot_available(graph_view, true, false), false);
    expect("health_bar.graph_view_with_health", view_slot_available(graph_view, true, true), true);
    printf("resolve_health_bar_kept OK\n");
}

// A lone status row in the NONE tier occupies the SAME band whether the wire names it upper
// or lower. There is no calendar row to swap it out of there — the row already sits directly
// under the clock — so a swapped (lower-only) NONE view must not leave the vacated upper slot
// as dead space above it (reported bug: compactCal + swap compiles its health/radar flick views
// as lower-only NONE views, which rendered clock / gap / status / short graph).
static void test_geometry_none_lone_row(void) {
    ViewSpec up = view_spec_unpack(pack(1, 0, 1, STATUS_SRC_HEALTH, STATUS_SRC_NONE));
    ViewSpec lo = view_spec_unpack(pack(1, 0, 1, STATUS_SRC_NONE, STATUS_SRC_HEALTH));
    MainLayout Lu = layout_compute_spec(BOUNDS, &up, MET(FC_BAND_H, INK));
    MainLayout Ll = layout_compute_spec(BOUNDS, &lo, MET(FC_BAND_H, INK));
    expect("geometry_none_lone_row.same_band_y", Ll.status_lower.origin.y == Lu.status.origin.y, true);
    expect("geometry_none_lone_row.same_band_h", Ll.status_lower.size.h == Lu.status.size.h, true);
    // The body (health graph / radar) keeps its full height — the swap moved nothing.
    expect("geometry_none_lone_row.body_full_height", Ll.bottom.size.h == Lu.bottom.size.h, true);
    expect("geometry_none_lone_row.body_y", Ll.bottom.origin.y == Lu.bottom.origin.y, true);
    // The row sits under the clock, with the body directly below it. (Compared against the
    // clock band's TOP: the NONE tier drops the clock by NONE_TIME_DROP into its own band, so
    // its nominal bottom overhangs the status band's top by those few px — true of the upper
    // row today as well.)
    expect("geometry_none_lone_row.below_clock",
           Ll.status_lower.origin.y > Ll.time.origin.y, true);
    expect("geometry_none_lone_row.abuts_body",
           Ll.status_lower.origin.y + Ll.status_lower.size.h == Ll.bottom.origin.y, true);
    expect("geometry_none_lone_row.upper_collapsed", Ll.status.size.h == 0, true);
    expect("geometry_none_lone_row.loading_covers_body",
           Ll.loading.origin.y == Ll.bottom.origin.y && Ll.loading.size.h == Ll.bottom.size.h, true);
    // A statusless NONE view reclaims the band too: the body starts right under the clock.
    ViewSpec no = view_spec_unpack(pack(1, 0, 0, STATUS_SRC_NONE, STATUS_SRC_NONE));
    MainLayout Ln = layout_compute_spec(BOUNDS, &no, MET(FC_BAND_H, INK));
    expect("geometry_none_lone_row.statusless_reclaims",
           Ln.bottom.origin.y == Lu.status.origin.y, true);
    printf("geometry_none_lone_row OK\n");
}

static void test_geometry_two_rows(void) {
    // radar upper + forecast lower.
    ViewSpec s = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_RADAR, STATUS_SRC_FORECAST));
    MainLayout L = layout_compute_spec(GRect(0, 0, 144, 168), &s, MET(14, INK));
    expect("geometry_two_rows.both_heights", L.status.size.h > 0 && L.status_lower.size.h > 0, true);
    expect("geometry_two_rows.upper_above_clock", L.status.origin.y < L.time.origin.y, true);
    expect("geometry_two_rows.lower_below_clock", L.status_lower.origin.y > L.time.origin.y, true);
    printf("geometry_two_rows OK\n");
}

// The shared tier/status helpers in appendix/view_spec.h — the rules layout.c, the aplite twin and
// main_window all read from one place instead of restating a ternary each.
// view_word_sources (main_window.c's in-use mask for status_bar_set_in_use) is the full
// decode's two rows, bit for bit, for every packed value, under every combination of the ext
// bits that move a row (bars 4 to 6 on emery) and one that moves none; a slot whose wire tier
// is off shows nothing.
static void view_word_sources_tests(void) {
#ifdef PBL_PLATFORM_EMERY
    const uint32_t exts[] = { 0, VIEW_EXT_UPPER_BAR_HI, VIEW_EXT_LOWER_BAR_HI,
                              VIEW_EXT_UPPER_BAR_HI | VIEW_EXT_LOWER_BAR_HI, 2u << 9 };
#else
    const uint32_t exts[] = { 0, 2u << 9 };
#endif
    int mismatches = 0;
    for (size_t e = 0; e < sizeof(exts) / sizeof(exts[0]); e++) {
        for (uint32_t v = 0; v <= 0xFFFF; v++) {
            const uint32_t word = v | (exts[e] << 16);
            uint8_t want = 0;
            if (((v >> 8) & 3) != 0) {
                ViewSpec s = view_spec_unpack((uint16_t) v);
                view_spec_apply_ext(&s, (uint16_t) exts[e]);
                want = (uint8_t) (((1u << s.status_upper) | (1u << s.status_lower))
                                  & ~(1u << STATUS_SRC_NONE));
            }
            if (view_word_sources(word) != want) { mismatches++; }
        }
    }
    expect("word_sources.matches_decode", mismatches == 0, true);
    expect("word_sources.off_slot", view_word_sources(pack(0, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH)) == 0,
           true);
    expect("word_sources.dual", view_word_sources(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH))
           == ((1u << STATUS_SRC_FORECAST) | (1u << STATUS_SRC_HEALTH)), true);
#ifdef PBL_PLATFORM_EMERY
    expect("word_sources.bar6", view_word_sources(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH)
           | ((uint32_t) VIEW_EXT_LOWER_BAR_HI << 16))
           == ((1u << STATUS_SRC_FORECAST) | (1u << STATUS_SRC_BAR6)), true);
#endif
    printf("view_word_sources OK\n");
}

static void tier_helper_tests(void) {
    // The composition identity: wire tier -> calendar_rows -> LayoutTier. Wire 0 (a disabled
    // cycle slot) and wire 1 (a deliberate no-calendar view) both land on NONE.
    struct { uint8_t wire; uint8_t rows; LayoutTier tier; } t[] = {
        { 0, 0, LAYOUT_TIER_NONE }, { 1, 0, LAYOUT_TIER_NONE },
        { 2, 2, LAYOUT_TIER_COMPACT }, { 3, 3, LAYOUT_TIER_FULL },
    };
    for (unsigned i = 0; i < sizeof(t) / sizeof(t[0]); i++) {
        expect("tier_helpers.rows_for_wire", layout_rows_for_wire_tier(t[i].wire) == t[i].rows, true);
        expect("tier_helpers.tier_for_rows",
               layout_tier_for_rows(layout_rows_for_wire_tier(t[i].wire)) == t[i].tier, true);
        // …and that is exactly what unpack puts in the spec (lone row: no promotion).
        ViewSpec s = view_spec_unpack(pack(t[i].wire, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
        expect("tier_helpers.unpack_agrees_rows", s.calendar_rows == t[i].rows, true);
        expect("tier_helpers.unpack_agrees_tier", s.status_tier == t[i].tier, true);
    }
    // calendar_rows == 1 is a value no producer emits (the field contract is 0/2/3). Pinning
    // the fallback so the choice is explicit: a corrupt value drops the calendar band rather
    // than being handed a 3-row one. layout_compute_spec used to answer FULL here while
    // view_spec_resolve answered NONE — they now agree on NONE.
    expect("tier_helpers.stray_rows_1_is_none",
           layout_tier_for_rows(1) == LAYOUT_TIER_NONE, true);

    // The promotion rule: only a DUAL squeezes a COMPACT status to the full-tier font.
    expect("tier_helpers.promote_compact_dual",
           layout_status_tier(LAYOUT_TIER_COMPACT, true) == LAYOUT_TIER_FULL, true);
    expect("tier_helpers.lone_compact_stays",
           layout_status_tier(LAYOUT_TIER_COMPACT, false) == LAYOUT_TIER_COMPACT, true);
    expect("tier_helpers.full_unchanged",
           layout_status_tier(LAYOUT_TIER_FULL, true) == LAYOUT_TIER_FULL, true);
    expect("tier_helpers.none_never_promotes",
           layout_status_tier(LAYOUT_TIER_NONE, true) == LAYOUT_TIER_NONE, true);

    // layout_status_visible / layout_status_band are positional: a source is visible from
    // either slot, and the band it renders in is the lower one only when the LOWER slot
    // carries it. Upper-only (the plain compact view) and lower-only (the swap layout).
    ViewSpec up = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    ViewSpec lo = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST));
    expect("tier_helpers.visible_upper_only", layout_status_visible(&up, STATUS_SRC_FORECAST), true);
    expect("tier_helpers.visible_lower_only", layout_status_visible(&lo, STATUS_SRC_FORECAST), true);
    expect("tier_helpers.invisible_other_source",
           layout_status_visible(&up, STATUS_SRC_HEALTH), false);
    MainLayout Lu = layout_compute_spec(BOUNDS, &up, MET(FC_BAND_H, INK));
    MainLayout Ll = layout_compute_spec(BOUNDS, &lo, MET(FC_BAND_H, INK));
    expect("tier_helpers.band_upper",
           layout_status_band(&up, &Lu, STATUS_SRC_FORECAST).origin.y == Lu.status.origin.y, true);
    expect("tier_helpers.band_lower",
           layout_status_band(&lo, &Ll, STATUS_SRC_FORECAST).origin.y == Ll.status_lower.origin.y, true);

    // The DUAL view is the only shape where the choice is observable in both
    // directions: a lone-upper layout sets L.status_lower = L.status (compute_with_
    // weights, `lower` false), so the upper assertion above compares a rect with
    // itself and would survive a helper that returned L->status_lower unconditionally.
    // Two stacked rows put the bands tens of pixels apart, which pins it.
    ViewSpec dual = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
    MainLayout Ld = layout_compute_spec(BOUNDS, &dual, MET(FC_BAND_H, INK));
    expect("tier_helpers.dual_bands_differ", Ld.status.origin.y != Ld.status_lower.origin.y, true);
    expect("tier_helpers.dual_lower_band",
           layout_status_band(&dual, &Ld, STATUS_SRC_FORECAST).origin.y == Ld.status_lower.origin.y, true);
    // The Health bar takes the upper band exactly, like every other bar (3.0.0 dropped its
    // 2 px drop at the full tier under a 2-row calendar, the dual view above). L.status is
    // tens of pixels from L.status_lower, which pins the upper-band choice too.
    expect("tier_helpers.dual_health_upper_band",
           same_rect(layout_status_band(&dual, &Ld, STATUS_SRC_HEALTH), Ld.status), true);
    // Swapped into the lower band, it takes that band exactly.
    ViewSpec dual_lo = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH));
    MainLayout Ldl = layout_compute_spec(BOUNDS, &dual_lo, MET(FC_BAND_H, INK));
    expect("tier_helpers.dual_health_lower_band",
           same_rect(layout_status_band(&dual_lo, &Ldl, STATUS_SRC_HEALTH), Ldl.status_lower), true);
    printf("tier_helpers OK\n");
}

// Cursor cycle slots, full 10-bit pack() encodings — the same value the phone packs and
// persist/wire now carries end-to-end (config.view_spec2 is uint16_t; the cursor API takes
// uint16_t slots). Encoding: statusLower(0-1) | statusUpper(2-3) | body(4-5) | top(6-7) |
// tier(8-9). tier 3=full, 2=compact, 1=none; wire top EMPTY0/CAL1/RADAR2. The tier bits (8-9)
// now ride along, so B_CAL2_* and B_CAL3_* differ (they shared a low byte before widening).
#define B_CAL3_FC_W    pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)  // full cal, forecast-upper
#define B_CAL3_RDR_W   pack(3, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE)     // full cal, radar body+upper
#define B_CAL2_FC_W    pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)  // compact cal, forecast-upper
#define B_CAL2_FC_H    pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_NONE)    // compact cal, health-upper
#define B_CAL2_RDR_W   pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE)     // compact cal, radar body+upper
#define B_RDR_FC_NONE  pack(3, 2, 0, STATUS_SRC_NONE, STATUS_SRC_NONE)      // radar-top forecast, no status
#define B_NONE_FC_W    pack(1, 0, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE)  // no cal, forecast-upper
#define B_NONE_GRAPH_H pack(1, 0, 1, STATUS_SRC_HEALTH, STATUS_SRC_NONE)    // no cal, health graph+upper
#define B_NONE_RDR_W   pack(1, 0, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE)     // no cal, radar body+upper

static void view_cursor_tests(void) {
    // ── The reported bug: live settings change after a flick ──────────────────
    // User flicked to slot 1 under compactCal+status+radar, then switched preset to
    // fullCal+off+radar (a different cycle). The cursor must return to the default view;
    // leaving it on slot 1 is exactly "stuck at flick 1, default never shows".
    uint32_t compactStatusRadar[3] = { B_CAL2_FC_W, B_CAL2_FC_H, B_RDR_FC_NONE };
    uint32_t fullCalRadar[3]       = { B_CAL3_FC_W, B_CAL3_RDR_W, 0x000 };
    expect("cursor.preset_switch_resets_to_default",
           view_cursor_after_config(1, compactStatusRadar, fullCalRadar) == 0, true);

    // Truncation guard (the reviewer's named risk): two cycles that differ ONLY in the tier
    // bits (8-9) — identical low bytes — must still read as a redefined cycle. A uint8 cursor
    // copy would collapse them to equal and wrongly KEEP the cursor; the full 10-bit
    // comparison detects the change and resets to the default view.
    uint32_t cycleCompact[3] = { B_CAL2_FC_W, 0x000, 0x000 };   // 0x244
    uint32_t cycleFull[3]    = { B_CAL3_FC_W, 0x000, 0x000 };   // 0x344 — low byte identical
    expect("cursor.tier_only_change_resets",
           view_cursor_after_config(1, cycleCompact, cycleFull) == 0, true);

    // noCal+all+radar reached with a carried-over non-default cursor → back to default.
    uint32_t noCalAllRadar[3] = { B_NONE_FC_W, B_NONE_GRAPH_H, B_NONE_RDR_W };
    expect("cursor.noCal_carryover_resets",
           view_cursor_after_config(2, compactStatusRadar, noCalAllRadar) == 0, true);

    // An unchanged cycle (radar/health availability re-apply, not a settings edit) must
    // keep the user on their chosen view.
    expect("cursor.unchanged_keeps",
           view_cursor_after_config(2, noCalAllRadar, noCalAllRadar) == 2, true);
    expect("cursor.unchanged_keeps_default",
           view_cursor_after_config(0, fullCalRadar, fullCalRadar) == 0, true);

    // Even a single-slot change redefines the cycle → reset (cursor could point anywhere).
    uint32_t fullCalRadar2[3] = { B_CAL3_FC_W, B_CAL3_RDR_W, B_NONE_FC_W };
    expect("cursor.single_slot_change_resets",
           view_cursor_after_config(1, fullCalRadar, fullCalRadar2) == 0, true);

    // Reported facet: parked on a health/radar flick slot, then health/radar toggled in
    // settings. The forecast (default, slot 0) must become reachable again. This is where
    // the OLD rule failed: it only reset when the current slot went disabled (byte 0), so
    // disabling BOTH health+radar returned to the forecast, but toggling to another
    // populated cycle left the cursor stranded off the forecast.
    uint32_t compactAllRadar[3]   = { B_CAL3_FC_W, B_NONE_GRAPH_H, B_NONE_RDR_W }; // health all + radar
    uint32_t compactOffNoRadar[3] = { B_CAL2_FC_W, 0x000, 0x000 };                 // both off (1 slot)
    uint32_t compactOffRadar[3]   = { B_CAL2_FC_W, B_CAL2_RDR_W, 0x000 };          // health off, radar on
    expect("cursor.disable_all_returns_to_forecast",
           view_cursor_after_config(2, compactAllRadar, compactOffNoRadar) == 0, true);
    expect("cursor.health_off_radar_on_returns_to_forecast",
           view_cursor_after_config(1, compactAllRadar, compactOffRadar) == 0, true);

    // ── Navigation (wrap + availability) ──────────────────────────────────────
    expect("next.3slot.0to1", view_cursor_next(0, noCalAllRadar, true, true) == 1, true);
    expect("next.3slot.1to2", view_cursor_next(1, noCalAllRadar, true, true) == 2, true);
    expect("next.3slot.2to0", view_cursor_next(2, noCalAllRadar, true, true) == 0, true);
    // Health off → the graph/health slot is skipped.
    expect("next.3slot.nohealth.0to2", view_cursor_next(0, noCalAllRadar, true, false) == 2, true);
    // No radar + no health → only the default is a valid stop.
    expect("next.3slot.nodata.stays0", view_cursor_next(0, noCalAllRadar, false, false) == 0, true);
    // 2-slot cycle toggles 0<->1; 1-slot cycle never leaves 0.
    expect("next.2slot.0to1", view_cursor_next(0, fullCalRadar, true, true) == 1, true);
    expect("next.2slot.1to0", view_cursor_next(1, fullCalRadar, true, true) == 0, true);
    uint32_t oneSlot[3] = { B_CAL3_FC_W, 0x000, 0x000 };
    expect("next.1slot.stays0", view_cursor_next(0, oneSlot, true, true) == 0, true);

    // The tap service is subscribed only while a flick can move the cursor: one view takes
    // no tap events, a second view anywhere in the cycle does, and a graph view counts
    // before its data arrives (data comes and goes between settings applies).
    expect("flickable.one_view", view_cycle_flickable(oneSlot), false);
    expect("flickable.two_views", view_cycle_flickable(fullCalRadar), true);
    uint32_t lastSlotOnly[3] = { B_CAL3_FC_W, 0x000, B_NONE_FC_W };
    expect("flickable.gap_then_view", view_cycle_flickable(lastSlotOnly), true);
    uint32_t radarOnly[3] = { B_CAL3_FC_W, B_CAL3_RDR_W, 0x000 };
    expect("flickable.radar_before_data", view_cycle_flickable(radarOnly), true);
    uint32_t healthOnly[3] = { B_CAL3_FC_W, B_NONE_GRAPH_H, 0x000 };
    expect("flickable.health_before_data", view_cycle_flickable(healthOnly), true);
    uint32_t ghostSlots[3] = { B_CAL3_FC_W, 0x400, 0x0FF };   // no wire tier: disabled
    expect("flickable.ghost_slots", view_cycle_flickable(ghostSlots), false);

    // A radar-status slot (the Radar bar on a forecast body) is a stop without radar data:
    // only the radar graph needs it. compact cal | forecast body | radar-upper | forecast-lower.
    uint32_t radarStatusSlot = pack(2, 1, 0, STATUS_SRC_RADAR, STATUS_SRC_FORECAST);
    expect("slot.radar_status_without_radar", view_slot_available(radarStatusSlot, false, true), true);
    expect("slot.radar_status_ok_with_data", view_slot_available(radarStatusSlot, true, true), true);
    // The radar graph does need it, in either seat, with or without the Radar bar.
    uint32_t radarBodySlot = pack(2, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE);
    uint32_t radarTopSlot = pack(3, 2, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    expect("slot.radar_body_needs_radar", view_slot_available(radarBodySlot, false, true), false);
    expect("slot.radar_top_needs_radar", view_slot_available(radarTopSlot, false, true), false);
    expect("slot.radar_body_ok_with_data", view_slot_available(radarBodySlot, true, true), true);
    // The cursor stops on the Radar bar view without radar data and skips the graph view.
    uint32_t barThenGraph[3] = { B_CAL3_FC_W, radarStatusSlot, radarBodySlot };
    expect("next.radar_bar_stop_without_radar", view_cursor_next(0, barThenGraph, false, true) == 1, true);
    expect("next.radar_graph_skipped_without_radar", view_cursor_next(1, barThenGraph, false, true) == 0, true);

    // ── Disabled-slot sentinel: the WIRE TIER decides, not the whole value ────
    // DELIBERATE BEHAVIOR CHANGE from `value == 0`: a value with stray custom bits over
    // a zeroed tier (0x400 = "clock off, everything else off") must not make a dead slot
    // flickable as a ghost view, and the pre-existing garbage class 0x001-0x0FF (content
    // bits, no tier) dies with it. No shipped compiler ever emitted either shape —
    // removed slots pack to exactly 0 — so nothing real changes availability.
    expect("slot.flags_only_ghost_disabled", view_slot_available(0x400, true, true), false);
    expect("slot.tierless_garbage_disabled", view_slot_available(0x001, true, true), false);
    // A live custom slot (tier >= 1) with custom bits stays available.
    expect("slot.custom_clockless_available",
           view_slot_available(pack_custom(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
                                           1, 1, 5), true, true), true);
    // Any custom-bit edit redefines the cycle: full-uint16 compare snaps the cursor home.
    uint32_t clocked[3]   = { B_CAL2_FC_W, B_CAL2_RDR_W, 0x000 };
    uint32_t clockless[3] = { B_CAL2_FC_W, pack_custom(B_CAL2_RDR_W, 1, 0, 0), 0x000 };
    expect("cursor.clock_bit_edit_resets",
           view_cursor_after_config(1, clocked, clockless) == 0, true);

    // ── Custom layout v2: whole 32-bit words ─────────────────────────────────
    // An ext-only save (a size or Position — bits 16-24, the 16-bit spec untouched) is a
    // redefined cycle too: the documented "any cycle redefinition resets" rule. A
    // 16-bit comparison would miss it and keep the cursor on a changed view.
    const uint32_t graphless = pack(2, 1, 3, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    uint32_t alignClock[3]  = { B_CAL2_FC_W, graphless, 0x000 };
    uint32_t alignBottom[3] = { B_CAL2_FC_W, graphless | ((uint32_t) ext_word(0, 0, 0, ALIGN_BOTTOM) << 16), 0x000 };
    expect("cursor.ext_only_change_resets",
           view_cursor_after_config(1, alignClock, alignBottom) == 0, true);
    expect("cursor.ext_unchanged_keeps",
           view_cursor_after_config(1, alignBottom, alignBottom) == 1, true);
    for (int bit = 16; bit <= 24; bit++) {
        uint32_t a[3] = { B_CAL2_FC_W, graphless, 0x000 };
        uint32_t b[3] = { B_CAL2_FC_W, graphless | (1u << bit), 0x000 };
        expect("cursor.each_ext_bit_resets", view_cursor_after_config(2, a, b) == 0, true);
    }
    // A graphless flick is a normal stop; an ext word over a zero TIER is still a ghost.
    expect("slot.graphless_available", view_slot_available(graphless, false, false), true);
    expect("slot.ext_only_ghost_disabled",
           view_slot_available((uint32_t) ext_word(0, 0, 0, ALIGN_BOTTOM) << 16, true, true), false);
}

static void view_timer_tests(void) {
    // Auto-return measures ELAPSED SECONDS since the flick, not minute-tick edges. The
    // old counter (s_minutes_since_flick, ++ per MINUTE_UNIT tick) counted the first
    // partial minute as a whole one: a flick at :59 hit the next :00 tick ~1s later and,
    // with view_reset_min = 1, snapped straight back. These pin the "full window must
    // actually pass" contract.
    const int32_t t0 = 1000000;   // arbitrary flick epoch (seconds)

    // reset_min = 0 disables auto-return entirely, regardless of elapsed time.
    expect("timer.disabled_never_returns", view_auto_return_due(t0 + 99999, t0, 0), false);

    // 1-minute window: one second after the flick must NOT return (the reported bug).
    expect("timer.1min.after_1s_stays", view_auto_return_due(t0 + 1, t0, 1), false);
    expect("timer.1min.after_59s_stays", view_auto_return_due(t0 + 59, t0, 1), false);
    // Exactly a full minute (and beyond) returns.
    expect("timer.1min.after_60s_returns", view_auto_return_due(t0 + 60, t0, 1), true);
    expect("timer.1min.after_2min_returns", view_auto_return_due(t0 + 120, t0, 1), true);

    // Larger window scales by 60s/min.
    expect("timer.5min.after_299s_stays", view_auto_return_due(t0 + 299, t0, 5), false);
    expect("timer.5min.after_300s_returns", view_auto_return_due(t0 + 300, t0, 5), true);
}

// A gate that has just taken one flick at `t` (armed when need_pair).
static ViewFlickGate flicked_at(uint32_t t, bool need_pair) {
    ViewFlickGate g = {0};
    view_flick_accept(&g, t, need_pair);
    return g;
}

static void view_flick_tests(void) {
    // The wrist-flick gate (view_flick_accept): today's 500 ms debounce in single mode, and
    // Double flick's arm-then-pair rule. t0 is an arbitrary point on the 32-bit ms clock.
    const uint32_t t0 = 1700000000u;
    ViewFlickGate g = {0};
    // Single flick: exactly the pre-option rule.
    expect("flick.boot.first_callback_counts", view_flick_accept(&g, t0, false), true);
    expect("flick.single.axis_echo_swallowed", view_flick_accept(&g, t0 + 120, false), false);
    expect("flick.single.499ms_swallowed", view_flick_accept(&g, t0 + 499, false), false);
    expect("flick.single.500ms_fires", view_flick_accept(&g, t0 + 500, false), true);
    expect("flick.single.never_arms", g.armed, false);
    expect("flick.single.debounce_from_accepted", view_flick_accept(&g, t0 + 800, false), false);
    expect("flick.single.debounce_from_accepted_fires", view_flick_accept(&g, t0 + 1000, false), true);
    // Double flick: the first only arms; its echo is swallowed and keeps the arm.
    g = (ViewFlickGate){0};
    expect("flick.double.first_only_arms", view_flick_accept(&g, t0, true), false);
    expect("flick.double.armed", g.armed, true);
    expect("flick.double.echo_swallowed", view_flick_accept(&g, t0 + 150, true), false);
    expect("flick.double.echo_keeps_armed", g.armed, true);
    expect("flick.double.second_fires", view_flick_accept(&g, t0 + 700, true), true);
    expect("flick.double.pair_consumed", g.armed, false);
    expect("flick.double.third_rearms", view_flick_accept(&g, t0 + 1400, true), false);
    expect("flick.double.fourth_fires", view_flick_accept(&g, t0 + 2000, true), true);
    // Any partner inside the window pairs: the earliest a BMI160 watch (basalt, ~1.28 s
    // any-motion latch) can deliver, a deliberate flick-pause-flick, and the window's edge.
    const struct { const char *name; uint32_t gap; } pairs[] = {
        { "flick.double.bmi160_gap_pairs", 1300 },
        { "flick.double.slow_cadence_pairs", 2500 },
        { "flick.double.window_edge_fires", VIEW_FLICK_PAIR_MS - 1 },
    };
    for (unsigned i = 0; i < sizeof(pairs) / sizeof(pairs[0]); i++) {
        g = flicked_at(t0, true);
        expect(pairs[i].name, view_flick_accept(&g, t0 + pairs[i].gap, true), true);
    }
    // At the window's end the partner is late: it re-arms as a new first flick.
    g = flicked_at(t0, true);
    expect("flick.double.window_expired_rearms",
           view_flick_accept(&g, t0 + VIEW_FLICK_PAIR_MS, true), false);
    expect("flick.double.expired_is_new_first", g.armed, true);
    expect("flick.double.late_pair_fires",
           view_flick_accept(&g, t0 + VIEW_FLICK_PAIR_MS + 600, true), true);
    // Faster than the debounce reads as ONE flick: still armed.
    g = flicked_at(t0, true);
    expect("flick.double.under_debounce_one_flick", view_flick_accept(&g, t0 + 400, true), false);
    expect("flick.double.under_debounce_still_armed", g.armed, true);
    // A shake train of N accepted flicks switches at most N/2 times.
    g = (ViewFlickGate){0};
    int fires = 0;
    for (int i = 0; i < 6; i++) { fires += view_flick_accept(&g, t0 + (uint32_t) i * 600, true); }
    expect("flick.double.burst_of_6_switches_3", fires == 3, true);
    // Settings toggled mid-gesture (need_pair is read live).
    g = flicked_at(t0, true);
    expect("flick.toggle.double_to_single_fires", view_flick_accept(&g, t0 + 700, false), true);
    expect("flick.toggle.single_clears_arm", g.armed, false);
    g = flicked_at(t0, false);
    expect("flick.toggle.single_to_double_needs_two", view_flick_accept(&g, t0 + 700, true), false);
    // Wall-clock steps (time_ms is UTC wall time).
    g = flicked_at(t0, true);
    expect("flick.clock_back.not_paired", view_flick_accept(&g, t0 - 5000, true), false);
    expect("flick.clock_back.rearmed", g.armed, true);
    expect("flick.clock_back.pairs_after", view_flick_accept(&g, t0 - 5000 + 700, true), true);
    g = flicked_at(t0, false);
    expect("flick.clock_back.single_fires", view_flick_accept(&g, t0 - 100, false), true);
    g = flicked_at(t0, true);
    expect("flick.clock_fwd.stale_arm_rearms", view_flick_accept(&g, t0 + 3600000, true), false);
    // The 32-bit ms clock wraps every 49.7 days: a pair across the wrap still pairs, and an
    // echo across it is still debounced.
    g = flicked_at(0xFFFFFF00u, true);
    expect("flick.wrap.echo_swallowed", view_flick_accept(&g, 0x00000010u, true), false);
    expect("flick.wrap.pair_fires", view_flick_accept(&g, 0x00000300u, true), true);
}

// ── Seating invariant: no band the layout produces may clamp ─────────────────
// Content height of the font each band's row renders in — mirrors row_font() in
// src/c/layers/status_row.c. A Gothic font's measured content height is exactly its nominal
// size (verified on device at 14 / 18 / 24), so the size doubles as the metric here.
#ifdef PBL_PLATFORM_EMERY
#define TOP_ROW_H 24        // STATUS_TOP_TIER_FONT_KEY
#define FULL_ROW_H 18       // STATUS_FULL_TIER_FONT_KEY (a DUAL squeezes both rows to this)
#define FC_CLEARANCE 1      // STATUS_FORECAST_CLEARANCE
#else
#define TOP_ROW_H 18
#define FULL_ROW_H 14
#define FC_CLEARANCE 3
#endif
// A compact or none-tier row draws in the top strip's font (layout.c STATUS_LARGE_FONT_H).
#define LARGE_ROW_H TOP_ROW_H
// The SHIPPING forecast-abutting band: status_forecast_band_h() == content_h + 2*clearance.
// (FC_BAND_H above is a 24px stand-in on emery; the seating sweep uses the real value.)
#define FC_BAND_H_SHIPPING (FULL_ROW_H + 2 * FC_CLEARANCE)

static int status_row_content_h(uint8_t tier) {
    return (tier == LAYOUT_TIER_NONE || tier == LAYOUT_TIER_COMPACT) ? LARGE_ROW_H : FULL_ROW_H;
}

// The invariant the band resize exists to hold: status_seat_y() must not CLAMP on any band the
// layout produces. A clamped line is lifted off the band centre, so the row reads high and its
// gaps to the neighbours above/below go asymmetric — and every mark that co-centres on the
// glyph (slot icons, the sun arrow, the threshold-highlight box) follows the lifted cap while
// the band itself does not. "No lift" == the seated cap centre lands exactly on band_h/2.
static void expect_no_lift(const char *view, const char *band, int band_h, int content_h) {
    if (band_h <= 0) { return; }   // collapsed band (row absent) — nothing is seated in it
    int cap_cy = status_glyph_center_y(status_seat_y(band_h, content_h), content_h);
    if (cap_cy != band_h / 2) {
        printf("FAIL seating %s.%s: band_h %d, font %d -> cap centre %d, band centre %d"
               " (shortest clamp-free band for this font is %d)\n",
               view, band, band_h, content_h, cap_cy, band_h / 2,
               status_min_band_h(content_h));
        s_failures++;
    }
}

// The top strip is the ONE line deliberately NOT cap-centred, so expect_no_lift() above is the
// wrong predicate for it: its band stays clamp-free (which is what keeps every band below it
// from moving, and what makes the strip's ink end exactly STATUS_TOP_STRIP_LIFT rows above its
// band bottom — see status_strip_ink_h, the calendar's anchor) but its CONTENT seats
// STATUS_TOP_STRIP_LIFT rows higher inside that band. Exempt because the strip's top edge IS the
// screen's top edge — the air a centred cap leaves above it is invisible, while the gap below,
// down to the calendar's first row, is what the eye reads.
//
// Stronger than merely tolerating a lift: pinned in both directions.
//   1. the band is still exactly the shortest clamp-free one (so no band below it moves),
//   2. the cap sits exactly STATUS_TOP_STRIP_LIFT rows above the band centre — no less (the
//      lift must actually move the line) and no more (the cap must stay clear of row 0), and
//   3. the descender tails still fit inside the band, so nothing is shaved at the bottom.
// Topmost row the cap-centred Gothic-18 strip line inks in its 17px band. MEASURED on a basalt
// emulator capture at abe81ac (rows 3..13); the seating model's own cap fraction cannot be
// inverted to a cap height, so the clipping bound is pinned against the measurement.
#define STRIP_CAP_TOP_ROW_CENTRED 3

static void expect_strip_lift(const char *view, int band_h, int content_h) {
    int free_h = status_min_band_h(content_h);
    if (band_h != free_h) {
        printf("FAIL seating %s.top_status: band_h %d, expected the clamp-free %d"
               " (the strip lifts its CONTENT, it must not resize its band)\n",
               view, band_h, free_h);
        s_failures++;
        return;
    }
    int seat = status_strip_seat_y(band_h, content_h);
    int cap = status_glyph_center_y(seat, content_h);
    if (cap != band_h / 2 - STATUS_TOP_STRIP_LIFT) {
        printf("FAIL seating %s.top_status: cap centre %d, expected %d"
               " (band centre %d lifted by %d)\n",
               view, cap, band_h / 2 - STATUS_TOP_STRIP_LIFT, band_h / 2,
               STATUS_TOP_STRIP_LIFT);
        s_failures++;
    }
    int tails = seat + content_h + status_descender_h(content_h);
    if (tails > band_h) {
        printf("FAIL seating %s.top_status: tails reach %d, past the %d band\n",
               view, tails, band_h);
        s_failures++;
    }
}

static void seating_no_lift(void) {
    // status_min_band_h's own values, so a change to the font-metric fractions surfaces here
    // rather than as a silent 1px drift in every band.
    expect("seating.min_band.gothic14", status_min_band_h(14) == 13, true);
    expect("seating.min_band.gothic18", status_min_band_h(18) == 17, true);
    // 21, not 23: status_glyph_below(24) models the MEASURED Gothic-24 cap (14 px, centre on
    // the content-box bottom minus 7) instead of the retired 5/9 fraction, which put the cap
    // centre 1 px high and so over-stated the reserve emery's bands need by 1 px each side.
    expect("seating.min_band.gothic24", status_min_band_h(24) == 21, true);
    // Teeth check: the pre-resize heights really did clamp (top strip 14, lone compact 15 /
    // 20). If these ever stop clamping the sweep below has become vacuous. emery's pre-resize
    // STRIP band (21) is deliberately absent: under the measured cap metric it is exactly
    // status_min_band_h(Gothic 24), i.e. it never actually clamped and abe81ac grew it on the
    // strength of the old metric's error alone.
    expect("seating.old_strip_clamped",
           status_glyph_center_y(status_seat_y(14, 18), 18) != 14 / 2, true);
    expect("seating.old_lone_compact_clamped",
           status_glyph_center_y(status_seat_y(15, 18), 18) != 15 / 2, true);
    expect("seating.old_emery_lone_compact_clamped",
           status_glyph_center_y(status_seat_y(20, 24), 24) != 20 / 2, true);
    // …and the general form of that teeth check, independent of any historical band:
    // status_min_band_h() is TIGHT, not merely sufficient — one pixel less clamps at every
    // status font, so no band the layout derives from it carries a spare row it could lose.
    const int fonts[] = { 14, 18, 24 };
    for (unsigned f = 0; f < sizeof(fonts) / sizeof(fonts[0]); f++) {
        int c = fonts[f], short_band = status_min_band_h(c) - 1;
        expect("seating.min_band_is_tight",
               status_glyph_center_y(status_seat_y(short_band, c), c) != short_band / 2, true);
    }
    // Teeth for the strip's lift itself (expect_strip_lift would pass vacuously at 0): it has to
    // be a real move, and it has to keep the cap clear of the screen's top edge. MEASURED on
    // basalt at abe81ac: the cap-centred Gothic-18 line inks rows 3..13 in its 17px band, so the
    // lift puts its topmost row on 3 - lift and a lift of 3 would sit it flush on row 0.
    expect("seating.strip_lift_moves_the_line", STATUS_TOP_STRIP_LIFT > 0, true);
    expect("seating.strip_lift_clears_row_0",
           STRIP_CAP_TOP_ROW_CENTRED - STATUS_TOP_STRIP_LIFT >= 1, true);

    struct { const char *name; int tier; int su; int sl; } views[] = {
        { "fullCal",      3, STATUS_SRC_FORECAST, STATUS_SRC_NONE     },
        { "fullCalNone",  3, STATUS_SRC_NONE,     STATUS_SRC_NONE     },
        { "compactCal",   2, STATUS_SRC_FORECAST, STATUS_SRC_NONE     },
        { "compactSwap",  2, STATUS_SRC_NONE,     STATUS_SRC_FORECAST },
        { "compactDense", 2, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST },
        { "noCal",        1, STATUS_SRC_FORECAST, STATUS_SRC_NONE     },
        { "noCalDense",   1, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST },
    };
    for (unsigned i = 0; i < sizeof(views) / sizeof(views[0]); i++) {
        ViewSpec spec = view_spec_unpack(pack(views[i].tier, 1, 0, views[i].su, views[i].sl));
        MainLayout L = layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H_SHIPPING, INK));
        int row_h = status_row_content_h(spec.status_tier);
        expect_strip_lift(views[i].name, L.top_status.size.h, TOP_ROW_H);
        if (spec.status_upper != STATUS_SRC_NONE) {
            expect_no_lift(views[i].name, "status", L.status.size.h, row_h);
        }
        if (spec.status_lower != STATUS_SRC_NONE) {
            expect_no_lift(views[i].name, "status_lower", L.status_lower.size.h, row_h);
        }
        // The two bands this resize introduced, tied to the rule that sized them.
        expect("seating.strip_is_shortest_clamp_free",
               L.top_status.size.h == status_min_band_h(TOP_ROW_H), true);
        if (views[i].tier == 2 && spec.status_upper != STATUS_SRC_NONE
                && spec.status_lower == STATUS_SRC_NONE) {
            expect("seating.lone_compact_is_shortest_clamp_free",
                   L.status.size.h == status_min_band_h(LARGE_ROW_H), true);
        }
    }

    // Quick-view peek: its status band(s) are the full-tier band, its strip the same as above.
    ViewSpec pk = view_spec_unpack(pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    pk.top = TOP_BAND_EMPTY; pk.calendar_rows = 0; pk.status_tier = LAYOUT_TIER_FULL;
    MainLayout Lp = layout_compute_peek(GRect(0, 0, 144, 117), &pk, MET(FC_BAND_H_SHIPPING, INK));
    expect_strip_lift("peek", Lp.top_status.size.h, TOP_ROW_H);
    expect_no_lift("peek", "status", Lp.status.size.h, FULL_ROW_H);
    printf("seating_no_lift OK\n");
}

// ── Calendar → upper-status ink clearance ────────────────────────────────────
// The defect this pins: on the compact tier the calendar band stacks straight onto the upper
// status row's band, and both were placed from BAND edges — the calendar from the strip's band
// bottom, the status row bottom-anchored to the clock. Nothing related the two INK edges, so
// once the strip's band became font-derived the calendar's last digit row slid to within 1px of
// the status row's ink, and the threshold-highlight box (which spans its whole band) overlapped
// that digit row outright. MEASURED on a basalt emulator capture at 49ae377, compactCal: the
// calendar's last row inked rows 34..44, the status row's leftmost slot icon row 46, its text
// cap rows 47..57, its band (and so its highlight box) row 44.
//
// The rule now: the calendar band starts on the strip's first UNPAINTED row
// (status_strip_ink_h), which moves the strip's lifted-line surplus from the dead air above the
// calendar into the gap below it. What that buys is an ink clearance, so an ink clearance is
// what is asserted — in the same unit as STATUS_FORECAST_CLEARANCE, the clearance this same row
// already keeps above the forecast graph.

// Cap height of a status line: content_h/2 + 2, the metric status_glyph_below() encodes
// (MEASURED 9 / 11 / 14 px at Gothic 14 / 18 / 24 — see status_metrics.h).
#define STATUS_CAP_H(content_h) ((content_h) / STATUS_DIGIT_CAP_SLOPE_DEN + STATUS_DIGIT_CAP_ADD)

// Topmost row a seated status line inks (its cap box's first row).
static int status_cap_top(int band_y, int band_h, int content_h) {
    return band_y + status_seat_y(band_h, content_h) + content_h - STATUS_CAP_H(content_h);
}

// The calendar's own text seating — MIRRORS calendar_text_rect()/calendar_cell_rect() in
// src/c/layers/calendar_layer.c (the same mirroring layout_test.c already does for
// status_row.c's font keys above). Non-emery lifts the cell's text rect by FONT_OFFSET; emery
// centres the measured line in the cell and then lifts it by EMERY_CALENDAR_TEXT_SHIFT_Y.
#ifdef PBL_PLATFORM_EMERY
#define CAL_FONT_H 24            // CALENDAR_FONT_KEY = FONT_KEY_GOTHIC_24
#define CAL_TEXT_LIFT 5          // EMERY_CALENDAR_TEXT_SHIFT_Y
#define CAL_TEXT_CENTRED 1
#else
#define CAL_FONT_H 18            // CALENDAR_FONT_KEY = FONT_KEY_GOTHIC_18
#define CAL_TEXT_LIFT 5          // FONT_OFFSET
#define CAL_TEXT_CENTRED 0
#endif

// Rows the calendar band PAINTS, counted from its top edge. Row 0 is painted: the
// today-highlight box fills a whole cell and config_n_today() only ever lands today in the
// FIRST row of a 2-row calendar (wday 0..6) or the first two rows of a 3-row one (wday+7 with
// prev_week), never the last — so the band's LAST ink is always the bottom row's digits, whose
// cap box ends on the content box's bottom edge (digits have no descender tails).
static int calendar_ink_h(int band_h, int rows) {
    int cell_h = band_h / rows;
    int cell_y = (rows - 1) * band_h / rows;    // last row's cell origin (calendar_cell_rect)
    int text_y = CAL_TEXT_CENTRED ? (cell_y + (cell_h - CAL_FONT_H) / 2 - CAL_TEXT_LIFT)
                                 : (cell_y - CAL_TEXT_LIFT);
    return text_y + CAL_FONT_H;
}

static void expect_at_least(const char *name, int got, int least) {
    if (got < least) {
        printf("FAIL %s: %d, expected at least %d\n", name, got, least);
        s_failures++;
    }
}

// Per-preset clearance figures, so the reference (compactCal) can be compared against.
typedef struct { int cal_ink_end; int box_top; int cap_top; bool has_cal_and_row; } Clearance;

// Topmost row of the row's threshold-highlight box: the digits' cap top minus the font's
// descender depth (the box is the cap box grown by descender_h on every side), clamped to
// the band top — MIRRORS the `above` side of status_highlight_extent() in
// src/c/appendix/status_row_layout.c, the same way status_cap_top above mirrors the seat. (A
// plain-digit box out of rows BELOW lowers its top to keep its air symmetric; it can never
// rise above this, so the bound stays safe.)
static int status_box_top(int band_y, int band_h, int content_h) {
    int cap_cy = band_y + status_glyph_center_y(status_seat_y(band_h, content_h), content_h);
    int above = status_cap_h(content_h) - status_glyph_below(content_h)
              + status_descender_h(content_h);
    if (above > cap_cy - band_y) { above = cap_cy - band_y; }
    return cap_cy - above;
}

static void calendar_status_clearance(void) {
    int content_y = BOUNDS.origin.y + (BOUNDS.size.w == 200 ? 2 : 0);   // LAYOUT_PAD_TOP
    // Every preset the layout produces, not just the lone-row one. `rows` 0 = no calendar.
    // compactSwap collapses the upper band (the row moves below the clock), so it has no
    // calendar clearance to pin — but its band ORIGIN still has to obey the shared compact
    // anchor, which assertion 2 below checks for it too.
    struct { const char *name; int tier; int su; int sl; int rows; } views[] = {
        { "fullCal",      3, STATUS_SRC_FORECAST, STATUS_SRC_NONE,     3 },
        { "compactCal",   2, STATUS_SRC_FORECAST, STATUS_SRC_NONE,     2 },
        { "compactDense", 2, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST, 2 },
        { "compactSwap",  2, STATUS_SRC_NONE,     STATUS_SRC_FORECAST, 2 },
        { "noCal",        1, STATUS_SRC_FORECAST, STATUS_SRC_NONE,     0 },
    };
    const unsigned nviews = sizeof(views) / sizeof(views[0]);
    Clearance got[sizeof(views) / sizeof(views[0])];
    int ref = -1;                       // index of compactCal, the user-approved reference
    int compact_drop = -1;              // L.time.origin.y - L.status.origin.y, shared

    for (unsigned i = 0; i < nviews; i++) {
        ViewSpec spec = view_spec_unpack(pack(views[i].tier, 1, 0, views[i].su, views[i].sl));
        MainLayout L = layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H_SHIPPING, INK));
        bool compact = (views[i].tier == 2);

        // 1. The anchor itself: the calendar's first painted row IS the strip's first
        //    unpainted one — no gap paid for, none stolen.
        int strip_ink_end = content_y + status_strip_ink_h(L.top_status.size.h, TOP_ROW_H);
        if (L.top.origin.y != strip_ink_end + STATUS_STRIP_CAL_GAP) {
            printf("FAIL clearance %s.anchor: calendar_y %d, strip ink + gap ends at %d\n",
                   views[i].name, L.top.origin.y, strip_ink_end + STATUS_STRIP_CAL_GAP);
            s_failures++;
        }

        // 2. The compact anchor, which is what makes the clearance preset-independent: EVERY
        //    compact preset seats its upper band's TOP on ONE shared anchor row above the
        //    clock band, plus its own documented ink-centring lift (the LIFT mirrors above) —
        //    the anchor equalizes where the bands start, the lift centres where each font's
        //    ink lands. Subtracting the lift back out must recover the same shared anchor for
        //    every preset; anything else is an undocumented drift.
        // Stated on the band's own row, not as a distance from the clock: the clock floats now,
        // so `L.time.origin.y - L.status.origin.y` varies by preset BY DESIGN. The invariant is
        // unchanged in substance — status_y is time_y - COMPACT_STATUS_TOP_ABOVE_CLOCK - lift and
        // time_y is preset-independent across the compact presets that HAVE an upper row, so
        // adding the lift back must recover one shared row.
        if (compact && L.status.size.h > 0) {
            int lift = (strcmp(views[i].name, "compactDense") == 0) ? DENSE_ROW_LIFT
                                                                    : LONE_ROW_LIFT;
            int anchor = L.status.origin.y + lift;
            if (compact_drop < 0) {
                compact_drop = anchor;
            } else if (anchor != compact_drop) {
                printf("FAIL clearance %s.compact_anchor: band top seats on row %d net of its"
                       " ink lift, the other compact presets use %d\n",
                       views[i].name, anchor, compact_drop);
                s_failures++;
            }
        }

        // 3. The clearance the anchor buys: the calendar's last digit row to the upper status
        //    row's cap. STATUS_FORECAST_CLEARANCE is the floor — the same ink clearance this
        //    row keeps above the forecast graph, mirrored here as FC_CLEARANCE — so both of its
        //    neighbours are pinned in the same unit. (The full tier's calendar has the CLOCK
        //    band below it, not a status row; its upper row rides the forecast, far below, so it
        //    clears trivially.)
        bool has_cal_and_row = (views[i].rows > 0) && (L.status.size.h > 0);
        int cal_ink_end = has_cal_and_row
            ? L.top.origin.y + calendar_ink_h(L.top.size.h, views[i].rows) : 0;
        int cap_top = status_cap_top(L.status.origin.y, L.status.size.h,
                                     status_row_content_h(spec.status_tier));
        got[i].cal_ink_end = cal_ink_end;
        got[i].box_top = status_box_top(L.status.origin.y, L.status.size.h,
                                        status_row_content_h(spec.status_tier));
        got[i].cap_top = cap_top;
        got[i].has_cal_and_row = has_cal_and_row;
        if (strcmp(views[i].name, "compactCal") == 0) { ref = (int)i; }
        if (!has_cal_and_row) {
            printf("  clearance %-13s no calendar/upper-row pair — nothing to clear\n",
                   views[i].name);
            continue;
        }
        expect_at_least(views[i].name, cap_top - cal_ink_end, FC_CLEARANCE);

        // 4. …and the threshold-highlight box (font-sized, seated on the cap — its top is
        //    status_box_top above, no longer the band top) must not reach the calendar's ink
        //    at all. This is the edge that actually overlapped before.
        expect_at_least("box", got[i].box_top - cal_ink_end, 0);

        printf("  clearance %-13s cal ink ends %3d | box top %3d cap %3d"
               " -> gap %d (box %d)\n",
               views[i].name, cal_ink_end, got[i].box_top, cap_top,
               cap_top - cal_ink_end, got[i].box_top - cal_ink_end);
    }

    // 5. No preset may come CLOSER to the calendar than compactCal, the one the user signed off
    //    on. Stated as ">=" rather than "==" on purpose: the box edge matches exactly on both
    //    platforms, but the CAP cannot on emery, where the dual's Gothic 18 seats its cap 5 rows
    //    into its band and the lone Gothic 24 seats its 3 — so the dual's text lands 2px lower
    //    than the reference's. More air than the reference is fine; less is the defect.
    if (ref < 0) {
        printf("FAIL clearance: no compactCal reference in the view table\n");
        s_failures++;
        return;
    }
    int ref_cap = got[ref].cap_top - got[ref].cal_ink_end;
    int ref_box = got[ref].box_top - got[ref].cal_ink_end;
    for (unsigned i = 0; i < nviews; i++) {
        if (!got[i].has_cal_and_row) { continue; }
        expect_at_least("vs_reference.cap", got[i].cap_top - got[i].cal_ink_end, ref_cap);
        expect_at_least("vs_reference.box", got[i].box_top - got[i].cal_ink_end, ref_box);
    }
    printf("  clearance reference (compactCal): cap %d, box %d\n", ref_cap, ref_box);

    // Teeth for assertions 4 and 5: the OLD compact rule hung the band's BOTTOM off the clock
    // band's top AND gave the box the whole band, i.e. box top = band top =
    // L.time.origin.y - band_h. Reconstruct that for the dual and check it really was closer
    // to the calendar than today's font-sized box on the ink-lifted band — so the ">="
    // comparisons are not vacuous. (The ink lifts put the emery dense BAND top back on the
    // old row; that is fine now precisely because the box no longer spans the band — the box
    // is what overlapped, and the box is what moved down.)
    {
        ViewSpec dn = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST));
        MainLayout Ld = layout_compute_spec(BOUNDS, &dn, MET(FC_BAND_H_SHIPPING, INK));
        int old_top = Ld.time.origin.y - Ld.status.size.h;
        int dense_cal_ink_end = Ld.top.origin.y + calendar_ink_h(Ld.top.size.h, 2);
        int content_h = status_row_content_h(dn.status_tier);
        int new_box_top = status_box_top(Ld.status.origin.y, Ld.status.size.h, content_h);
        expect("clearance.old_box_was_higher_than_new", old_top < new_box_top, true);
        expect("clearance.old_dual_box_was_closer_than_reference",
               old_top - dense_cal_ink_end < ref_box, true);
#ifndef PBL_PLATFORM_EMERY
        // The CAP was closer only on the 144px watches (3 vs the reference's 4 — MEASURED).
        // On emery the old dual cap already sat on the reference row (its Gothic 18 seats 5
        // rows into the band where Gothic 24 seats 3, cancelling the anchor error), and the
        // ink lifts have since re-tuned both caps — so only the box teeth above apply there.
        int old_cap = status_cap_top(old_top, Ld.status.size.h, content_h);
        expect("clearance.old_dual_cap_was_closer_than_reference",
               old_cap - dense_cal_ink_end < ref_cap, true);
#endif
    }

    // Teeth: the OLD anchor (the strip's BAND bottom, i.e. STATUS_TOP_STRIP_LIFT rows lower)
    // violated both — so neither assertion above is vacuous. Non-emery only: emery's compact
    // calendar was never crowded (its digits cleared the Gothic-24 cap by 7px even then), which
    // is why only basalt was reported; the same derived anchor just widens emery's gap.
#ifndef PBL_PLATFORM_EMERY
    ViewSpec cc = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    MainLayout Lc = layout_compute_spec(BOUNDS, &cc, MET(FC_BAND_H_SHIPPING, INK));
    int old_ink_end = Lc.top.origin.y + STATUS_TOP_STRIP_LIFT
                    + calendar_ink_h(Lc.top.size.h, 2);
    int cc_cap = status_cap_top(Lc.status.origin.y, Lc.status.size.h, LARGE_ROW_H);
    expect("clearance.old_anchor_was_short",
           cc_cap - old_ink_end < FC_CLEARANCE, true);
    expect("clearance.old_anchor_overlapped_box",
           Lc.status.origin.y - old_ink_end < 0, true);
    // And the model itself, against the capture named above: at the old anchor (calendar_y 17,
    // band 30) the last row's digits ended on row 44.
    expect("clearance.model_matches_capture", 17 + calendar_ink_h(30, 2) == 45, true);
#endif
    printf("calendar_status_clearance OK\n");
}

// ── Clock ink centring ───────────────────────────────────────────────────────────────────
// The rule windows/layout.c now derives instead of tabulating: the blank gap from the clock's
// ink up to the ink above equals the gap down to the ink below, with any odd spare row BELOW.
//
// Everything here re-derives the neighbours INDEPENDENTLY of layout.c — the cell arithmetic is
// transcribed rather than shared, and the per-preset "which band is the neighbour" choice is
// written out a second time. That duplication is the point: it is the choice, not the font
// model, where a wrong answer hides, and the property asserted (symmetry) is one the production
// code never states about itself.

// Inverse of clock_seat_y(): where the digits ink, given the seated band.
static int clock_ink_top_of(GRect time, ClockInk ink) {
    return time.origin.y + time.size.h / 2 + ink.centre_off - ink.ink_h / 2;
}

// Last inked row of the calendar's final row of digits. Transcribed from calendar_layer.c's
// text rect rather than calling calendar_metrics.h, so a change to that model has to be made
// deliberately in two places.
static int cal_ink_bottom_of(GRect top, int rows, int content_h) {
    int cell_y = top.origin.y + (rows - 1) * top.size.h / rows;
    int cell_h = top.size.h / rows;
#ifdef PBL_PLATFORM_EMERY
    int text_y = cell_y + (cell_h - content_h) / 2 - 5;   // CALENDAR_TEXT_SHIFT_Y
#else
    (void) cell_h;
    int text_y = cell_y - 5;                              // CALENDAR_FONT_OFFSET
#endif
    return text_y + content_h - 1;
}

// The clock's two ink neighbours for a laid-out view. Mirrors — deliberately, see above — the
// neighbour selection in layout.c's layout_compute_spec (for the preset orders).
static void clock_neighbours(const MainLayout *L, uint8_t tier, bool upper, bool lower,
                             int *above, int *below) {
    bool compact = (tier == LAYOUT_TIER_COMPACT);
    // Both rows draw in one font: the large one, but a compact DUAL squeezes both to the full
    // tier's, as every full-tier row is.
    int row_ch = (tier == LAYOUT_TIER_NONE || (compact && !(upper && lower))) ? LARGE_ROW_H
               : FULL_ROW_H;

    if (tier == LAYOUT_TIER_NONE) {
        // The strip's CAP floor — not its descender-inclusive ink floor; see layout.c.
        *above = L->top_status.origin.y
                 + status_strip_seat_y(L->top_status.size.h, TOP_ROW_H) + TOP_ROW_H - 1;
    } else if (compact && upper) {
        *above = status_band_ink_top(L->status.origin.y, L->status.size.h, row_ch)
                 + status_cap_h(row_ch) - 1;
    } else {
        *above = cal_ink_bottom_of(L->top, (tier == LAYOUT_TIER_FULL) ? 3 : 2, TOP_ROW_H);
    }

    if (upper && tier != LAYOUT_TIER_COMPACT) {
        *below = status_band_ink_top(L->status.origin.y, L->status.size.h, row_ch);
    } else if (lower) {
        *below = status_band_ink_top(L->status_lower.origin.y, L->status_lower.size.h, row_ch);
    } else {
        *below = L->bottom.origin.y;
    }
}

struct clock_case { const char *name; uint8_t tier; int su; int sl; };
static const struct clock_case CLOCK_CASES[] = {
    { "fullCal",       3, STATUS_SRC_FORECAST, STATUS_SRC_NONE     },
    { "fullCal+lower", 3, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST },
    { "compactCal",    2, STATUS_SRC_FORECAST, STATUS_SRC_NONE     },
    { "compactDense",  2, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST },
    { "compactSwap",   2, STATUS_SRC_NONE,     STATUS_SRC_FORECAST },
    { "noCal",         1, STATUS_SRC_FORECAST, STATUS_SRC_NONE     },
    { "noCal+lower",   1, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST },
};

// The SHIPPING metrics from clock_ink.h (the six measured pairs, and on 144px the one pair the
// anti-aliased strips change: basalt's Roboto inks 34 rows, not 35), plus two synthetic ones. The synthetics matter more
// than the real ones here: a rule that only balances the fonts it was measured on is a table in
// disguise, so one deliberately off-centre face and one with the opposite ink_h parity are swept
// too (parity is what made the naive "centre = (above+below)/2" formulation lean 2px).
static const ClockInk CLOCK_INKS[] = {
#ifdef PBL_PLATFORM_EMERY
    {  2, 46 }, {  2, 42 }, {  2, 45 },
#else
    {  0, 35 }, { -1, 29 }, { -2, 31 },
    {  0, 34 },    // basalt Roboto, anti-aliased glyphs (clock_glyphs_ink.h)
#endif
    {  7, 20 },    // wildly off-centre, even ink
    { -6, 33 },    // off-centre the other way, odd ink
};

static void clock_ink_symmetry(void) {
    for (unsigned c = 0; c < sizeof(CLOCK_CASES) / sizeof(CLOCK_CASES[0]); c++) {
        const struct clock_case *cc = &CLOCK_CASES[c];
        ViewSpec spec = view_spec_unpack(pack(cc->tier, 1, 0, cc->su, cc->sl));
        uint8_t tier = layout_tier_for_rows(spec.calendar_rows);
        bool upper = (spec.status_upper != STATUS_SRC_NONE);
        bool lower = (spec.status_lower != STATUS_SRC_NONE);
        for (unsigned k = 0; k < sizeof(CLOCK_INKS) / sizeof(CLOCK_INKS[0]); k++) {
            ClockInk ink = CLOCK_INKS[k];
            MainLayout L = layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H_SHIPPING, ink));
            int above, below;
            clock_neighbours(&L, tier, upper, lower, &above, &below);
            int ink_top = clock_ink_top_of(L.time, ink);
            int ink_bottom = ink_top + ink.ink_h - 1;
            int gap_above = ink_top - above - 1;
            int gap_below = below - ink_bottom - 1;
            // Symmetric, and when the span will not halve evenly the spare row goes BELOW —
            // air over the status row rather than under the calendar.
            int skew = gap_below - gap_above;
            if (skew != 0 && skew != 1) {
                printf("FAIL clock_ink_symmetry %s ink{%d,%d}: gaps %d above / %d below"
                       " (ink %d..%d between %d and %d)\n",
                       cc->name, ink.centre_off, ink.ink_h, gap_above, gap_below,
                       ink_top, ink_bottom, above, below);
                s_failures++;
            }
        }
    }
    printf("clock_ink_symmetry OK\n");
}

// The behaviour that motivated the whole change: drop the status row that sits between calendar
// and clock and the clock does not stay put — it rises into the space that just opened, and is
// still centred there. Nothing special-cases this; it falls out of the rule.
static void clock_ink_residual(void) {
    ClockInk ink = CLOCK_INKS[0];
    ViewSpec with = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE));
    ViewSpec without = view_spec_unpack(pack(2, 1, 0, STATUS_SRC_NONE, STATUS_SRC_FORECAST));
    MainLayout Lw = layout_compute_spec(BOUNDS, &with, MET(FC_BAND_H_SHIPPING, ink));
    MainLayout Lo = layout_compute_spec(BOUNDS, &without, MET(FC_BAND_H_SHIPPING, ink));
    expect("clock_ink_residual.clock_rises", Lo.time.origin.y < Lw.time.origin.y, true);

    int above, below;
    clock_neighbours(&Lo, LAYOUT_TIER_COMPACT, false, true, &above, &below);
    int ink_top = clock_ink_top_of(Lo.time, ink);
    int skew = (below - (ink_top + ink.ink_h - 1) - 1) - (ink_top - above - 1);
    expect("clock_ink_residual.still_symmetric", skew == 0 || skew == 1, true);
    // ...and it rose because the space above it grew, not because something below shifted.
    expect("clock_ink_residual.body_top_unmoved", Lo.bottom.origin.y == Lw.bottom.origin.y, true);
    printf("clock_ink_residual OK\n");
}

// ClockInk moves the clock and NOTHING else. Every other rect must be byte-identical, or the
// "the clock absorbs the residual alone" claim is false and a font change would reflow the
// screen. This is the assertion that makes the seating safe to keep at the end of the function.
static void clock_ink_nothing_below_moves(void) {
    for (unsigned c = 0; c < sizeof(CLOCK_CASES) / sizeof(CLOCK_CASES[0]); c++) {
        const struct clock_case *cc = &CLOCK_CASES[c];
        ViewSpec spec = view_spec_unpack(pack(cc->tier, 1, 0, cc->su, cc->sl));
        MainLayout ref = layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H_SHIPPING, CLOCK_INKS[0]));
        for (unsigned k = 1; k < sizeof(CLOCK_INKS) / sizeof(CLOCK_INKS[0]); k++) {
            MainLayout L = layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H_SHIPPING, CLOCK_INKS[k]));
            struct { const char *field; GRect a, b; } f[] = {
                { "top_status",   ref.top_status,   L.top_status   },
                { "top",          ref.top,          L.top          },
                { "status",       ref.status,       L.status       },
                { "status_lower", ref.status_lower, L.status_lower },
                { "bottom",       ref.bottom,       L.bottom       },
                { "loading",      ref.loading,      L.loading      },
                { "radar",        ref.radar,        L.radar        },
            };
            for (unsigned i = 0; i < sizeof(f) / sizeof(f[0]); i++) {
                if (f[i].a.origin.x != f[i].b.origin.x || f[i].a.origin.y != f[i].b.origin.y
                    || f[i].a.size.w != f[i].b.size.w || f[i].a.size.h != f[i].b.size.h) {
                    printf("FAIL clock_ink_nothing_below_moves %s.%s: ink{%d,%d} moved it"
                           " (%d,%d,%d,%d) -> (%d,%d,%d,%d)\n",
                           cc->name, f[i].field, CLOCK_INKS[k].centre_off, CLOCK_INKS[k].ink_h,
                           f[i].a.origin.x, f[i].a.origin.y, f[i].a.size.w, f[i].a.size.h,
                           f[i].b.origin.x, f[i].b.origin.y, f[i].b.size.w, f[i].b.size.h);
                    s_failures++;
                }
            }
            // The clock band's SIZE is fixed too — only its origin may move.
            if (L.time.size.h != ref.time.size.h || L.time.size.w != ref.time.size.w) {
                printf("FAIL clock_ink_nothing_below_moves %s.time_size\n", cc->name);
                s_failures++;
            }
        }
    }
    printf("clock_ink_nothing_below_moves OK\n");
}

// ── AM/PM label seating ──────────────────────────────────────────────────────────────────
// The label is a second, much smaller line parked beside the digits, and the alignment the eye
// reads is their shared TOP edge. layers/time_layer.c seats it with clock_label_seat_y(); what
// follows checks that the row it lands on is the same row clock_seat_y() put the digits' ink on
// — the two are computed from opposite ends (one from the band it was handed, one from the band
// the solver produced) and only agree if the whole chain does.
//
// The label's blank leading is transcribed, not imported: Gothic 18 MEASURED at 11 cap rows in an
// 18-row content box (the table in status_metrics.h), so 7 rows above the caps are empty. Writing
// the 7 out means a change to that measured model has to be made deliberately in both places.
#define AM_PM_LEADING 7

static void clock_am_pm_ink_meets_digits(void) {
    if (AM_PM_LEADING != status_ink_top(18)) {
        printf("FAIL clock_am_pm_ink_meets_digits.leading: status_ink_top(18) == %d, not %d\n",
               status_ink_top(18), AM_PM_LEADING);
        s_failures++;
    }
    for (unsigned c = 0; c < sizeof(CLOCK_CASES) / sizeof(CLOCK_CASES[0]); c++) {
        const struct clock_case *cc = &CLOCK_CASES[c];
        ViewSpec spec = view_spec_unpack(pack(cc->tier, 1, 0, cc->su, cc->sl));
        for (unsigned k = 0; k < sizeof(CLOCK_INKS) / sizeof(CLOCK_INKS[0]); k++) {
            ClockInk ink = CLOCK_INKS[k];
            MainLayout L = layout_compute_spec(BOUNDS, &spec, MET(FC_BAND_H_SHIPPING, ink));
            // What the label does: its BOX is seated band-relative, and its ink starts
            // AM_PM_LEADING rows into that box.
            int label_ink = L.time.origin.y
                            + clock_label_seat_y(L.time.size.h, ink, AM_PM_LEADING)
                            + AM_PM_LEADING;
            // What the digits do, derived the other way round — the inverse of clock_seat_y.
            int digit_ink = clock_ink_top_of(L.time, ink);
            if (label_ink != digit_ink) {
                printf("FAIL clock_am_pm_ink_meets_digits %s ink{%d,%d}: label inks at %d,"
                       " digits at %d (band y=%d h=%d)\n",
                       cc->name, ink.centre_off, ink.ink_h, label_ink, digit_ink,
                       L.time.origin.y, L.time.size.h);
                s_failures++;
            }
        }
    }
    printf("clock_am_pm_ink_meets_digits OK\n");
}

// ── Digits centring, and what the label costs it ─────────────────────────────────────────
// clock_seat_x's contract, stated as three properties rather than as goldens: the digits are
// dead-centre whenever the label fits beside them, the label never leaves the band, and when
// something has to give it is the smallest possible shift. The sweep covers clock strings from
// far narrower than the band to wider than it, and label widths from absent to oversized.
static void clock_digits_centring(void) {
    static const int BAND_W[] = { 144, 196 };            // the two shipping screen families
    static const int DIGITS_W[] = { 40, 72, 96, 110, 121, 130, 143, 150 };
    static const int LABEL_W[] = { 0, 18, 21, 24, 30 };  // 0 == label off; ~21 is "PM" at Gothic 18

    for (unsigned b = 0; b < sizeof(BAND_W) / sizeof(BAND_W[0]); b++) {
        int band_w = BAND_W[b];
        for (unsigned d = 0; d < sizeof(DIGITS_W) / sizeof(DIGITS_W[0]); d++) {
            int digits_w = DIGITS_W[d];
            int centred = band_w / 2 - digits_w / 2;
            for (unsigned l = 0; l < sizeof(LABEL_W) / sizeof(LABEL_W[0]); l++) {
                int label_w = LABEL_W[l];
                int left = clock_seat_x(band_w, digits_w, label_w);
                bool fits = (centred + digits_w + label_w <= band_w);

                // 1. Nothing is ever pushed off the LEFT edge to make room on the right.
                if (left < 0) {
                    printf("FAIL clock_digits_centring.left_edge band %d digits %d label %d:"
                           " left %d\n", band_w, digits_w, label_w, left);
                    s_failures++;
                }
                // 2. The digits are dead-centre whenever the label has room beside them — and
                //    "dead-centre" is exact, not within a pixel: both halves truncate the same
                //    way, so left + digits_w/2 lands on band_w/2 itself.
                if (fits && (left != centred || left + digits_w / 2 != band_w / 2)) {
                    printf("FAIL clock_digits_centring.centred band %d digits %d label %d:"
                           " left %d want %d\n", band_w, digits_w, label_w, left, centred);
                    s_failures++;
                }
                // 3. When it does not fit, the whole run still ends inside the band, and the
                //    clock gave up the MINIMUM: one pixel further right would overflow.
                if (!fits && digits_w + label_w <= band_w) {
                    if (left + digits_w + label_w != band_w) {
                        printf("FAIL clock_digits_centring.minimal band %d digits %d label %d:"
                               " right edge %d want %d\n", band_w, digits_w, label_w,
                               left + digits_w + label_w, band_w);
                        s_failures++;
                    }
                    if (left >= centred) {
                        printf("FAIL clock_digits_centring.moved_left band %d digits %d label"
                               " %d: left %d not left of centre %d\n",
                               band_w, digits_w, label_w, left, centred);
                        s_failures++;
                    }
                }
                // 4. Turning the label OFF must never move the digits off centre.
                if (label_w == 0 && centred >= 0 && left != centred) {
                    printf("FAIL clock_digits_centring.no_label band %d digits %d: left %d"
                           " want %d\n", band_w, digits_w, left, centred);
                    s_failures++;
                }
            }
            // 5. A wider label never pushes the digits RIGHT — the shift is monotone.
            int prev = clock_seat_x(band_w, digits_w, LABEL_W[0]);
            for (unsigned l = 1; l < sizeof(LABEL_W) / sizeof(LABEL_W[0]); l++) {
                int next = clock_seat_x(band_w, digits_w, LABEL_W[l]);
                if (next > prev) {
                    printf("FAIL clock_digits_centring.monotone band %d digits %d: label %d"
                           " gave %d after %d\n", band_w, digits_w, LABEL_W[l], next, prev);
                    s_failures++;
                }
                prev = next;
            }
        }
    }
    printf("clock_digits_centring OK\n");
}

// The air between the digits and the label is a preference; the label being wholly on screen —
// and the digits staying where clock_seat_x put them — are invariants. Swept over widths from
// far narrower than the band to wider than it, this pins which of the three gives way.
static void clock_label_gap_yields(void) {
    static const int BAND_W[] = { 144, 196 };
    static const int DIGITS_W[] = { 40, 96, 121, 123, 126, 140, 159, 180 };
    static const int LABEL_W[] = { 18, 21, 25 };
    static const int WANT[] = { 0, 2, 4, 8 };

    for (unsigned b = 0; b < sizeof(BAND_W) / sizeof(BAND_W[0]); b++) {
        int band_w = BAND_W[b];
        for (unsigned d = 0; d < sizeof(DIGITS_W) / sizeof(DIGITS_W[0]); d++) {
            int digits_w = DIGITS_W[d];
            for (unsigned l = 0; l < sizeof(LABEL_W) / sizeof(LABEL_W[0]); l++) {
                int label_w = LABEL_W[l];
                // The digits are seated WITHOUT reference to the gap — asking for air must not
                // be able to move them. Everything below shares this one left edge.
                int left = clock_seat_x(band_w, digits_w, label_w);
                // Does the clock font simply not fit beside its own label? Roboto on a 144px
                // watch is REAL: 126 px of digits plus a 19 px label is 145 in a 144 px band.
                // The sweep deliberately covers that regime rather than skipping it, because it
                // is where clock_seat_x's left clamp and clock_label_x's floor both fire — and
                // those two are exactly what keeps the visible ink from getting worse than it
                // was before any of this. It gets its own contract rather than an exemption.
                bool saturated = (digits_w + label_w > band_w);
                // THE point of taking the air from the margin: the digits do not move for it.
                // Checked against a centre computed HERE, never against another call to the
                // function under test, so a future change that folded the ask into the seat
                // fails here instead of quietly off-centring the clock on the widest string.
                int centred = band_w / 2 - digits_w / 2;
                int want_left = saturated ? 0 : (centred + digits_w + label_w > band_w
                                                 ? band_w - digits_w - label_w : centred);
                if (left != want_left) {
                    printf("FAIL clock_label_gap_yields.digits_pinned band %d digits %d label %d:"
                           " left %d want %d\n", band_w, digits_w, label_w, left, want_left);
                    s_failures++;
                }
                for (unsigned g = 0; g < sizeof(WANT) / sizeof(WANT[0]); g++) {
                    int want = WANT[g];
                    int label_x = clock_label_x(band_w, left + digits_w, want, label_w);
                    int gap = label_x - (left + digits_w);

                    // 1. The label never leaves the band — the invariant everything else yields
                    //    to. Saturated, that is impossible, and the contract flips: the label
                    //    keeps its own advance box rather than being dragged back over the last
                    //    digit, so its unpainted right bearing is what hangs off the edge.
                    if (!saturated && label_x + label_w > band_w) {
                        printf("FAIL clock_label_gap_yields.on_screen band %d digits %d label %d"
                               " want %d: right edge %d\n",
                               band_w, digits_w, label_w, want, label_x + label_w);
                        s_failures++;
                    }
                    if (saturated && label_x != left + digits_w) {
                        printf("FAIL clock_label_gap_yields.floor band %d digits %d label %d"
                               " want %d: label at %d, digits end %d\n",
                               band_w, digits_w, label_w, want, label_x, left + digits_w);
                        s_failures++;
                    }
                    // 2. Never more air than asked for, and never negative — a negative gap
                    //    would print the label over the last digit. Holds saturated too: there
                    //    the floor pins the gap at exactly 0.
                    if (gap < 0 || gap > want) {
                        printf("FAIL clock_label_gap_yields.range band %d digits %d label %d"
                               " want %d: gap %d\n", band_w, digits_w, label_w, want, gap);
                        s_failures++;
                    }
                    // 3. The full ask is honoured whenever the margin left beside the seated
                    //    digits can hold it — the tight case is the exception, not the rule.
                    if (left + digits_w + want + label_w <= band_w && gap != want) {
                        printf("FAIL clock_label_gap_yields.honoured band %d digits %d label %d"
                               " want %d: gap %d\n", band_w, digits_w, label_w, want, gap);
                        s_failures++;
                    }
                    // 4. Monotone in the ask: asking for MORE air never grants less of it. A
                    //    rule that trimmed unevenly would make the label jitter against the
                    //    digits as the clock string changed width through the day.
                    if (want > 0) {
                        int less = WANT[g - 1];
                        int less_gap = clock_label_x(band_w, left + digits_w, less, label_w)
                                       - (left + digits_w);
                        if (gap < less_gap) {
                            printf("FAIL clock_label_gap_yields.monotone band %d digits %d label"
                                   " %d: want %d gave %d after want %d gave %d\n",
                                   band_w, digits_w, label_w, want, gap, less, less_gap);
                            s_failures++;
                        }
                    }
                }
            }
        }
    }
    printf("clock_label_gap_yields OK\n");
}

// ── Decision 4: same-shape views keep the clock still ────────────────────────────────────
// [strip, T, clock, weather row, fill graph] for a top T of N rows — whatever T shows: the
// N-row calendar, the radar, a health or a forecast graph — inks the clock on the rows of the
// preset of that shape (N = 3 → fullCal, N = 2 → compactSwap), and [strip, T, weather row,
// clock, fill] for N = 2 on compactCal's. Swept over every CLOCK_INKS face at the shipping fc
// band, both platforms. The top band keeps the preset's frame, and the row's cap edge facing
// the clock sits on the preset's row too (the engine seats every row next to the clock on its
// shape's cap line, in whatever font the view renders its rows). The graph body keeps the
// preset's rect exactly, on both platforms: a view's rows take their tier from the top area's
// ROW count (3+ rows → the full tier, like fullCal), so the row renders in the preset's font.
// The top strip prints the FULL date only while no calendar is on screen. A radar top
// compiles at the full tier (calendar_rows 3) but draws no calendar: it used to get the
// month ("Sep 2026") as if the calendar were there.
static void full_date_tests(void) {
    ViewSpec s = view_spec_unpack(pack(3, 1, BODY_FORECAST, STATUS_SRC_FORECAST, 0));
    expect("full_date.cal3", layout_full_date(&s), false);
    s = view_spec_unpack(pack(2, 1, BODY_FORECAST, STATUS_SRC_FORECAST, 0));
    expect("full_date.cal2", layout_full_date(&s), false);
    s = view_spec_unpack(pack_custom(pack(3, 2, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1));
    expect("full_date.radar_top", layout_full_date(&s), true);
    // Without radar data the radar top folds to the calendar: the month again.
    ViewSpec r = view_spec_resolve(s, false, true);
    expect("full_date.radar_top_folded", layout_full_date(&r), false);
    s = view_spec_unpack(pack_custom(pack(1, 3, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, 0), 0, 0, 1));
    view_spec_apply_ext(&s, ext_word(0, 0, TOP_GRAPH_FORECAST, 0));
    expect("full_date.graph_top", layout_full_date(&s), true);
    s = view_spec_unpack(pack(1, 0, BODY_FORECAST, STATUS_SRC_FORECAST, 0));
    expect("full_date.no_top", layout_full_date(&s), true);
    // One rule, two readers: the strip's date density must agree with whether the
    // calendar layer is shown, for every tier/top/body and data state.
    int disagree = 0;
    for (int tier = 1; tier <= 3; tier++) {
        for (int top = 0; top <= 3; top++) {
            for (int body = 0; body <= 3; body++) {
                for (int data = 0; data < 4; data++) {
                    ViewSpec v = view_spec_resolve(
                        view_spec_unpack(pack((uint8_t) tier, (uint8_t) top, (uint8_t) body,
                                              STATUS_SRC_FORECAST, 0)),
                        (data & 1) != 0, (data & 2) != 0);
                    if (layout_full_date(&v) != !layout_visibility(&v).calendar) { disagree++; }
                }
            }
        }
    }
    expect("full_date.matches_calendar_visibility", disagree == 0, true);
}

static void decision4_same_shape_tests(void) {
    const uint16_t full_cal = pack(3, 1, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    const uint16_t swap = pack(2, 1, BODY_FORECAST, STATUS_SRC_NONE, STATUS_SRC_FORECAST);
    const uint16_t compact_cal = pack(2, 1, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
    const struct { const char *name; uint16_t wire; uint16_t ext; uint16_t preset; bool row_below; } cases[] = {
        { "cal3",         pack_custom(pack(3, 1, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          0, full_cal, true },
        { "radar3",       pack_custom(pack(3, 2, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          0, full_cal, true },
        { "health3",      pack_custom(pack(1, 3, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          ext_word(0, 0, TOP_GRAPH_HEALTH, 0), full_cal, true },
        { "forecast3",    pack_custom(pack(1, 3, BODY_HEALTH_GRAPH, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          ext_word(0, 0, TOP_GRAPH_FORECAST, 0), full_cal, true },
        { "cal2",         pack_custom(pack(2, 1, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          0, swap, true },
        { "radar2",       pack_custom(pack(3, 2, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          ext_word(0, BAND_SIZE_2, 0, 0), swap, true },
        { "health2",      pack_custom(pack(1, 3, BODY_FORECAST, STATUS_SRC_FORECAST, 0), 0, 0, 1),
          ext_word(0, BAND_SIZE_2, TOP_GRAPH_HEALTH, 0), swap, true },
        { "radar2.TACB",  pack(3, 2, BODY_FORECAST, STATUS_SRC_FORECAST, 0),
          ext_word(0, BAND_SIZE_2, 0, 0), compact_cal, false },
        { "health2.TACB", pack(1, 3, BODY_FORECAST, STATUS_SRC_FORECAST, 0),
          ext_word(0, BAND_SIZE_2, TOP_GRAPH_HEALTH, 0), compact_cal, false },
    };
    for (unsigned c = 0; c < sizeof(cases) / sizeof(cases[0]); c++) {
        ViewSpec s = view_spec_resolve(unpack_ext(cases[c].wire, cases[c].ext), true, true);
        ViewSpec p = view_spec_unpack(cases[c].preset);
        expect("d4.custom_order", s.stacked, true);
        expect("d4.preset_order", p.stacked, false);
        for (unsigned k = 0; k < sizeof(CLOCK_INKS) / sizeof(CLOCK_INKS[0]); k++) {
            ClockInk ink = CLOCK_INKS[k];
            MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H_SHIPPING, ink));
            MainLayout P = layout_compute_spec(BOUNDS, &p, MET(FC_BAND_H_SHIPPING, ink));
            if (clock_ink_top_of(L.time, ink) != clock_ink_top_of(P.time, ink)) {
                printf("FAIL d4.clock_still %s ink{%d,%d}: ink top %d, preset %d\n",
                       cases[c].name, ink.centre_off, ink.ink_h,
                       clock_ink_top_of(L.time, ink), clock_ink_top_of(P.time, ink));
                s_failures++;
            }
            expect("d4.top_frame", L.top.origin.y == P.top.origin.y
                   && L.top.size.h == P.top.size.h, true);
            // The row's cap edge facing the clock: its first cap row below the clock, its last
            // one above it, in the font each view renders its row at.
            GRect lr = L.status, pr = cases[c].preset == swap ? P.status_lower : P.status;
            int lch = status_row_content_h(s.status_tier), pch = status_row_content_h(p.status_tier);
            int l_edge = status_band_ink_top(lr.origin.y, lr.size.h, lch)
                         + (cases[c].row_below ? 0 : STATUS_CAP_H(lch) - 1);
            int p_edge = status_band_ink_top(pr.origin.y, pr.size.h, pch)
                         + (cases[c].row_below ? 0 : STATUS_CAP_H(pch) - 1);
            expect("d4.row_cap_line", l_edge == p_edge, true);
            expect("d4.body_floor", L.bottom.origin.y + L.bottom.size.h
                   == P.bottom.origin.y + P.bottom.size.h, true);
            expect("d4.body_top", L.bottom.origin.y == P.bottom.origin.y, true);
        }
    }
    // The health row's dense drop keys on the view's shape too: a health row under a 3-row
    // graph or radar top sits exactly where fullCal's does (no 2 px drop), and one under a
    // 2-row radar top in a dual drops like compactDense's.
    const struct { uint16_t wire; uint16_t ext; uint16_t preset; } hc[] = {
        { pack_custom(pack(1, 3, BODY_FORECAST, STATUS_SRC_HEALTH, 0), 0, 0, 1),
          ext_word(0, 0, TOP_GRAPH_HEALTH, 0), pack(3, 1, BODY_FORECAST, STATUS_SRC_HEALTH, 0) },
        { pack_custom(pack(3, 2, BODY_FORECAST, STATUS_SRC_HEALTH, 0), 0, 0, 1),
          0, pack(3, 1, BODY_FORECAST, STATUS_SRC_HEALTH, 0) },
        { pack(3, 2, BODY_FORECAST, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST),
          ext_word(0, BAND_SIZE_2, 0, 0), pack(2, 1, BODY_FORECAST, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST) },
    };
    for (unsigned c = 0; c < sizeof(hc) / sizeof(hc[0]); c++) {
        ViewSpec s = view_spec_resolve(unpack_ext(hc[c].wire, hc[c].ext), true, true);
        ViewSpec p = view_spec_unpack(hc[c].preset);
        MainLayout L = layout_compute_spec(BOUNDS, &s, MET(FC_BAND_H_SHIPPING, INK));
        MainLayout P = layout_compute_spec(BOUNDS, &p, MET(FC_BAND_H_SHIPPING, INK));
        GRect bs = layout_status_band(&s, &L, STATUS_SRC_HEALTH);
        GRect bp = layout_status_band(&p, &P, STATUS_SRC_HEALTH);
        expect("d4.health_row_band", bs.origin.y == bp.origin.y && bs.size.h == bp.size.h, true);
    }
    printf("decision4_same_shape OK\n");
}

int main(int argc, char **argv) {
    s_dump = (argc > 1 && strcmp(argv[1], "dump") == 0);
    golden_rects();
    golden_rects_clockless();
    golden_rects_stripless();
    golden_rects_stacked();
    golden_rects_graphless();
    golden_rects_top_graph();
    golden_rects_sized();
    golden_rects_full_lone_lower();
    if (!s_dump) clockless_property_tests();
    if (!s_dump) dispatch_order0_omission_stacked();
    if (!s_dump) full_dual_fix_tests();
    if (!s_dump) stacked_order_parity();
    if (!s_dump) stacked_property_tests();
    if (!s_dump) graphless_property_tests();
    if (!s_dump) top_graph_property_tests();
    if (!s_dump) top_graph_resolve_tests();
    if (!s_dump) graph_frame_tests();
    if (!s_dump) sized_property_tests();
    if (!s_dump) test_unpack_positional();
    if (!s_dump) test_unpack_custom_bits();
    if (!s_dump) ext_decode_tests();
#ifdef PBL_PLATFORM_EMERY
    if (!s_dump) graph_style_ext_tests();
    if (!s_dump) extra_bars_ext_tests();
    if (!s_dump) daily_summary_band_tests();
#endif
    if (!s_dump) test_resolve_no_health_no_radar();
    if (!s_dump) viewspec_tests();
    if (!s_dump) peek_tests();
    if (!s_dump) view_cursor_tests();
    if (!s_dump) view_timer_tests();
    if (!s_dump) view_flick_tests();
    if (!s_dump) radar_placement_tests();
    if (!s_dump) test_geometry_lower_only();
    if (!s_dump) test_resolve_tier_lower_only();
    if (!s_dump) test_resolve_health_bar_kept();
    if (!s_dump) test_geometry_none_lone_row();
    if (!s_dump) test_geometry_two_rows();
    if (!s_dump) tier_helper_tests();
    if (!s_dump) view_word_sources_tests();
    if (!s_dump) seating_no_lift();
    if (!s_dump) calendar_status_clearance();
    if (!s_dump) clock_ink_symmetry();
    if (!s_dump) clock_ink_residual();
    if (!s_dump) clock_ink_nothing_below_moves();
    if (!s_dump) clock_am_pm_ink_meets_digits();
    if (!s_dump) clock_digits_centring();
    if (!s_dump) clock_label_gap_yields();
    if (!s_dump) decision4_same_shape_tests();
    if (!s_dump) full_date_tests();
    if (s_dump) return 0;
    if (s_failures) { printf("%d golden-rect failure(s)\n", s_failures); return 1; }
    printf("layout golden rects OK%s\n",
#ifdef PBL_PLATFORM_EMERY
           " (emery)"
#else
           ""
#endif
    );
    return 0;
}
