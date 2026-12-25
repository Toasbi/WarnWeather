#!/usr/bin/env bash
# Host-compiled C tests (no Pebble SDK): geometry goldens for src/c/windows/layout.c.
# layout.c is compiled twice so both platform variants of the #ifdefs are covered.
# PBL_HEALTH is defined so the dual-status carve compiles on the host.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build/host
CFLAGS="-std=c11 -Wall -Wextra -Werror -DPBL_HEALTH -Itest/c/stub -Isrc"
# WW_QUICK_VIEW / WW_CLOCK_INK are defined for every non-aplite platform (wscript); the host
# layout test represents that evolving-platform build, so it exercises the peek view/layout and
# the clock ink centring. The aplite twin build below deliberately defines neither.
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK test/c/layout_test.c src/c/windows/layout.c -o build/host/layout_test
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK -DPBL_PLATFORM_EMERY test/c/layout_test.c src/c/windows/layout.c -o build/host/layout_test_emery
build/host/layout_test "${1:-}"
build/host/layout_test_emery "${1:-}"
# The big alerts' flick (emery, WW_ALERT_FLICK): its router (layout.h flick_route and flick_act,
# on the gate view_flick_accept), and its store (appendix/alert_flick.c), built as emery's are.
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK -DPBL_PLATFORM_EMERY -DWW_ON_DEMAND \
   -DWW_COUNTDOWNS -DWW_ALERT_FLICK test/c/alert_flick_test.c src/c/windows/layout.c \
   src/c/appendix/alert_flick.c src/c/appendix/countdown.c src/c/appendix/time_until.c \
   src/c/appendix/status_line.c src/c/appendix/status_row_layout.c -o build/host/alert_flick_test
build/host/alert_flick_test
# What a flick does once routed (windows/flick_alerts.c), and what follows the countdowns' clock
# tick (windows/countdown_clock.c), each over fakes of the bars, persist and the window.
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK -DPBL_PLATFORM_EMERY -DWW_ON_DEMAND \
   -DWW_COUNTDOWNS -DWW_ALERT_FLICK test/c/flick_alerts_test.c src/c/windows/flick_alerts.c \
   src/c/appendix/alert_flick.c src/c/appendix/countdown.c src/c/appendix/time_until.c \
   src/c/appendix/status_line.c src/c/appendix/status_row_layout.c -o build/host/flick_alerts_test
build/host/flick_alerts_test
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK -DPBL_PLATFORM_EMERY -DWW_ON_DEMAND \
   -DWW_COUNTDOWNS -DWW_ALERT_FLICK test/c/countdown_clock_test.c src/c/windows/countdown_clock.c \
   src/c/appendix/countdown.c src/c/appendix/time_until.c src/c/appendix/status_line.c \
   src/c/appendix/status_row_layout.c -o build/host/countdown_clock_test
build/host/countdown_clock_test
# The phone's fit check (view-cycle.js stackNeed) must measure every custom shape exactly as
# the watch's layout engine lays it out, and the settings page's pictures of the watch
# (view-cycle.js stackLayout) must put every band where the engine does: dump the engine's
# block heights and band placements per screen family and compare them line by line
# (scripts/check-fit-lockstep.js).
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK test/c/fit_lockstep_dump.c src/c/windows/layout.c -o build/host/fit_lockstep_dump
cc $CFLAGS -DWW_QUICK_VIEW -DWW_VIEW_CYCLE -DWW_CLOCK_INK -DPBL_PLATFORM_EMERY test/c/fit_lockstep_dump.c src/c/windows/layout.c -o build/host/fit_lockstep_dump_emery
{ build/host/fit_lockstep_dump; build/host/fit_lockstep_dump_emery; } > build/host/fit_lockstep.txt
node scripts/check-fit-lockstep.js build/host/fit_lockstep.txt
# Aplite lean twin: compiled exactly as the aplite platform build (no PBL_HEALTH,
# no WW_QUICK_VIEW, no WW_VIEW_CYCLE), goldens equal layout_test.c's forecast cases.
cc -std=c11 -Wall -Wextra -Werror -Itest/c/stub -Isrc -DPBL_PLATFORM_APLITE \
   test/c/layout_aplite_test.c src/c/windows/layout_aplite.c -o build/host/layout_aplite_test
build/host/layout_aplite_test
# sizeof(Config) <= 64 (persist.c's change-compare buffer) for each platform arm of
# config.h: the evolving build, emery (large_graph_font), and aplite (no PBL_HEALTH, no
# !APLITE tail). A compile-time _Static_assert — the run just prints the size.
cc $CFLAGS test/c/config_size_test.c -o build/host/config_size_test
build/host/config_size_test
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/config_size_test.c -o build/host/config_size_test_emery
build/host/config_size_test_emery
cc -std=c11 -Wall -Wextra -Werror -Itest/c/stub -Isrc -DPBL_PLATFORM_APLITE \
   test/c/config_size_test.c -o build/host/config_size_test_aplite
build/host/config_size_test_aplite
# The Clay bundle's parse (appendix/config_wire.c): the core keys all or nothing, each
# optional key read as sent or left 0, on each platform arm of config.h.
cc $CFLAGS test/c/config_wire_test.c src/c/appendix/config_wire.c -o build/host/config_wire_test
build/host/config_wire_test
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/config_wire_test.c src/c/appendix/config_wire.c \
   -o build/host/config_wire_test_emery
build/host/config_wire_test_emery
cc -std=c11 -Wall -Wextra -Werror -Itest/c/stub -Isrc -DPBL_PLATFORM_APLITE \
   test/c/config_wire_test.c src/c/appendix/config_wire.c -o build/host/config_wire_test_aplite
build/host/config_wire_test_aplite
# The two palette channels (appendix/palette.c): a set changes and saves only new stops, a
# malformed blob changes nothing, and the first read comes from persist or the defaults.
# Built per theme.h arm the watches take: colour (basalt; emery, with the graph styles'
# parse) and B&W (diorite, flint). aplite has its twin, palette_aplite.c.
cc $CFLAGS -DPBL_COLOR -DWW_THEME_POLARITY test/c/palette_test.c src/c/appendix/palette.c \
   -o build/host/palette_test
build/host/palette_test
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_THEME_POLARITY test/c/palette_test.c \
   src/c/appendix/palette.c -o build/host/palette_test_emery
build/host/palette_test_emery
cc $CFLAGS -DWW_THEME_POLARITY test/c/palette_test.c src/c/appendix/palette.c \
   -o build/host/palette_test_bw
build/host/palette_test_bw
# The Bluetooth disconnect vibe (services/disconnect_vibe.h): a drop buzzes only while Quiet
# Time is off.
cc $CFLAGS test/c/disconnect_vibe_test.c -o build/host/disconnect_vibe_test
build/host/disconnect_vibe_test
# Timeline Quick View (services/quick_view.c): one re-render per show or hide, once it settles.
cc $CFLAGS -DWW_QUICK_VIEW test/c/quick_view_test.c src/c/services/quick_view.c -o build/host/quick_view_test
build/host/quick_view_test
cc $CFLAGS test/c/health_build_test.c src/c/services/health_build.c -o build/host/health_build_test
build/host/health_build_test
cc $CFLAGS test/c/health_test.c src/c/services/health.c -o build/host/health_test
build/host/health_test
cc $CFLAGS test/c/health_summary_test.c src/c/services/health_summary.c -o build/host/health_summary_test
build/host/health_summary_test
# WW_HOST_FAKE_TIME reroutes time(NULL) inside health_cache.c to the test's
# controllable clock (see test/c/stub/pebble.h).
cc $CFLAGS -DWW_HOST_FAKE_TIME test/c/health_cache_test.c src/c/services/health_cache.c src/c/services/health_build.c -o build/host/health_cache_test
build/host/health_cache_test
cc $CFLAGS test/c/radar_axis_test.c src/c/appendix/radar_axis.c -o build/host/radar_axis_test
build/host/radar_axis_test
cc $CFLAGS test/c/status_line_test.c src/c/appendix/status_line.c -o build/host/status_line_test
build/host/status_line_test
# Again as every watch but aplite walks a line, with the slots' Icon picks (WW_SLOT_ICONS); the
# build above is aplite's walk, which refuses them.
cc $CFLAGS -DWW_SLOT_ICONS test/c/status_line_test.c src/c/appendix/status_line.c \
   -o build/host/status_line_test_slot_icons
build/host/status_line_test_slot_icons
# An Icon pick changes only the drawing a slot draws: every other reader of a slot (its bold
# kind, its short forms, its text cap, its icon's width, the battery's lane, the sun arrow)
# reads it as the same slot without the pick. None draws no drawing, so the slot measures no
# icon.
cc $CFLAGS -DWW_SLOT_ICONS test/c/slot_icon_test.c src/c/appendix/status_line.c \
   src/c/appendix/status_threshold.c -o build/host/slot_icon_test
build/host/slot_icon_test
cc $CFLAGS test/c/status_threshold_test.c src/c/appendix/status_threshold.c -o build/host/status_threshold_test
build/host/status_threshold_test
# The thresholds blob's On demand bytes: the item cells, their compiled defaults and the
# Battery byte. Shares test/c/status_threshold_fixtures.h with the test above.
cc $CFLAGS test/c/status_threshold_on_demand_test.c src/c/appendix/status_threshold.c \
   -o build/host/status_threshold_on_demand_test
build/host/status_threshold_on_demand_test
# Again for emery, whose bars 4 to 6 read their cells behind the blob (THRESH_SCRATCH_BYTES).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/status_threshold_on_demand_test.c \
   src/c/appendix/status_threshold.c -o build/host/status_threshold_on_demand_test_emery
build/host/status_threshold_on_demand_test_emery
# The weather alerts' pure half (the entries' parse, item map and text lanes, and the
# rain alert's text).
# Its body sits behind WW_ON_DEMAND (wscript: every platform but aplite), so the flag
# is required here or the module compiles to nothing and the test fails to link; its
# companion WW_THRESHOLD_HIGHLIGHT too, which alert_set.h requires beside it (every
# such platform has both). Linked with the thresholds blob reader the entry's box is
# judged through.
cc $CFLAGS -DWW_ON_DEMAND -DWW_THRESHOLD_HIGHLIGHT test/c/alert_set_test.c src/c/appendix/alert_set.c \
   src/c/appendix/status_threshold.c -o build/host/alert_set_test
build/host/alert_set_test
# A tomorrow alert and a slot showing tomorrow's peak print the same mark: dump every
# metric text lane the watch builds (per day code, value and values flag) and check
# each against the phone's slot text (scripts/check-alert-lane-lockstep.js).
cc $CFLAGS -DWW_ON_DEMAND -DWW_THRESHOLD_HIGHLIGHT test/c/alert_lane_dump.c src/c/appendix/alert_set.c \
   src/c/appendix/status_threshold.c -o build/host/alert_lane_dump
build/host/alert_lane_dump > build/host/alert_lane.txt
node scripts/check-alert-lane-lockstep.js build/host/alert_lane.txt
# The long time span's label names the whole hours the watch shows: dump the watch's count
# (forecast_span.h forecast_span_whole, emery only) for every long feed on every plot width
# and check each against the settings page's rule (scripts/check-forecast-span-lockstep.js).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/forecast_span_dump.c -o build/host/forecast_span_dump
build/host/forecast_span_dump > build/host/forecast_span.txt
node scripts/check-forecast-span-lockstep.js build/host/forecast_span.txt
# The grid lines' rules (temp_grid.h, emery only) against the settings page's mirror
# (src/pkjs/forecast-graphs/domain/temp-grid.js): dump the header's lines and numbers over a grid
# of plots, bands and units and recompute each (scripts/check-temp-grid-lockstep.js).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/temp_grid_dump.c -o build/host/temp_grid_dump
build/host/temp_grid_dump > build/host/temp_grid.txt
node scripts/check-temp-grid-lockstep.js build/host/temp_grid.txt
# The days graph's columns (forecast_days.h, emery only) against the settings page's mirror
# (src/pkjs/forecast-graphs/domain/days-graph.js): dump the header's days, pitches, bars, marks,
# whole days and past steps and recompute each (scripts/check-forecast-days-lockstep.js).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/forecast_days_dump.c -o build/host/forecast_days_dump
build/host/forecast_days_dump > build/host/forecast_days.txt
node scripts/check-forecast-days-lockstep.js build/host/forecast_days.txt
# Daily summary's look (daily_summary.h, emery only) against the settings page's mirror
# (src/pkjs/layout/domain/daily-summary-look.js): dump the header's rows, columns, days across, fits,
# past days, the wire's places, the base and plot looks, and recompute each
# (scripts/check-daily-summary-lockstep.js).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/daily_summary_dump.c -o build/host/daily_summary_dump
build/host/daily_summary_dump > build/host/daily_summary.txt
node scripts/check-daily-summary-lockstep.js build/host/daily_summary.txt
# The On demand layout (appendix/on_demand.c), in five tests sharing
# test/c/on_demand_fixtures.h: the make-room ladder (one side, looks before slots, the
# bleed, the drops, the invariants over random bars, down to "a quiet bar is the plain
# row layout, byte for byte"); two sides at once (the shared middle, the drop order, the
# far slot, the relax); the Battery stand-in; a weather alert merged into the slot on
# its side (out while that slot shows, standing in where it hides); and which short
# form a slot draws (the widest that fits with the gap to its neighbours, on either
# side, the elastic city's floor, the real date/week/sun families from
# status_short_text.h). The module's body sits behind WW_ON_DEMAND like alert_set.c's,
# and it places its slots through the row layout it is linked with.
# on_demand_ladder_test.c includes the engine's source (its middle invariants measure
# layouts through the engine's own eval()), so the other four link it. OD_TEST_PROBES
# adds the ladder row each side ends on (OdLayout.stage), which the tests read and the
# watch build leaves out.
# The suites' bars, sweeps and pinned cases are laid out for a 4 px gap between slots
# (status_row_layout.h STATUS_ROW_GROUP_GAP), the gap they were found at, and for a middle
# that keeps no more air than that (STATUS_ROW_MIDDLE_GAP at the same 4 px places it as
# before that gap came in); the engine reads both as parameters, so OD_FIXTURE_GAP builds
# them there, row layout and engine alike. The ladder suite's checks over random bars then
# run again at the watch's own gaps (OD_INVARIANTS_ONLY), with the items' tighter
# OD_ITEM_GAP as the watch has it.
OD_FIXTURE_GAP="-DSTATUS_ROW_GROUP_GAP=4 -DSTATUS_ROW_MIDDLE_GAP=4"
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES test/c/on_demand_ladder_test.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_ladder_test
build/host/on_demand_ladder_test
cc $CFLAGS -DWW_ON_DEMAND -DOD_TEST_PROBES -DOD_INVARIANTS_ONLY test/c/on_demand_ladder_test.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_ladder_test_watch_gap
build/host/on_demand_ladder_test_watch_gap
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES test/c/on_demand_sides_test.c src/c/appendix/on_demand.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_sides_test
build/host/on_demand_sides_test
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES test/c/on_demand_battery_test.c src/c/appendix/on_demand.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_battery_test
build/host/on_demand_battery_test
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES test/c/on_demand_merge_test.c src/c/appendix/on_demand.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_merge_test
build/host/on_demand_merge_test
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES test/c/on_demand_short_test.c src/c/appendix/on_demand.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_short_test
build/host/on_demand_short_test
# The Rain alert's "Replace slot text" (on_demand.h od_replace_slots): a side with a rain
# alert lays out as though its own slot were empty; the metric alerts never take it.
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES test/c/on_demand_replace_test.c src/c/appendix/on_demand.c \
   src/c/appendix/status_row_layout.c -o build/host/on_demand_replace_test
build/host/on_demand_replace_test
# The ladder and the short forms again as emery's engine has them (WW_COUNTDOWNS): room for one
# more member, and the elastic member only ellipsized; every bar of theirs lays out the same.
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES -DWW_COUNTDOWNS \
   test/c/on_demand_ladder_test.c src/c/appendix/status_row_layout.c \
   -o build/host/on_demand_ladder_test_emery
build/host/on_demand_ladder_test_emery
cc $CFLAGS $OD_FIXTURE_GAP -DWW_ON_DEMAND -DOD_TEST_PROBES -DWW_COUNTDOWNS \
   test/c/on_demand_short_test.c src/c/appendix/on_demand.c src/c/appendix/status_row_layout.c \
   -o build/host/on_demand_short_test_emery
build/host/on_demand_short_test_emery
# The slots' side of that layout (layers/status_on_demand_slots.h): the short family each slot
# brings, measured in a fake font, the engine's layout of them and the member each slot takes,
# as status_on_demand.c runs them, at the watch's own gaps. Built as the 64 KB watches have On
# demand, and as emery has it, with the countdown alerts and Today's high and low, whose high
# alone is its last short member. Then emery's countdown alerts, which fit before the layout, and
# the countdowns after the slots' texts that give their names up for a slot it hid.
cc $CFLAGS -DWW_ON_DEMAND -DWW_THRESHOLD_HIGHLIGHT test/c/status_on_demand_test.c \
   src/c/appendix/on_demand.c src/c/appendix/status_row_layout.c -o build/host/status_on_demand_test
build/host/status_on_demand_test
cc $CFLAGS -DPBL_PLATFORM_EMERY -DWW_VIEW_CYCLE -DWW_ON_DEMAND -DWW_THRESHOLD_HIGHLIGHT \
   -DWW_COUNTDOWNS -DWW_ALERT_FLICK -DWW_HIGH_LOW test/c/status_on_demand_test.c src/c/appendix/on_demand.c \
   src/c/appendix/status_row_layout.c -o build/host/status_on_demand_test_emery
build/host/status_on_demand_test_emery
cc $CFLAGS -DPBL_PLATFORM_EMERY -DWW_VIEW_CYCLE -DWW_ON_DEMAND -DWW_THRESHOLD_HIGHLIGHT \
   -DWW_COUNTDOWNS -DWW_ALERT_FLICK -DWW_HIGH_LOW test/c/status_on_demand_countdown_test.c \
   src/c/appendix/on_demand.c src/c/appendix/countdown.c src/c/appendix/time_until.c \
   src/c/appendix/status_line.c src/c/appendix/status_row_layout.c \
   -o build/host/status_on_demand_countdown_test
build/host/status_on_demand_countdown_test
# A status icon's faded pixels: read off their mark, shaded between the paper and the ink on the
# colour watches (layers/faded_pixel.h).
cc $CFLAGS -DPBL_COLOR test/c/faded_pixel_test.c -o build/host/faded_pixel_test
build/host/faded_pixel_test
# The clock's glyph images, which stay loaded while the heap has room (layers/clock_glyphs.c):
# what each draw loads and frees, a heap without room, a failed allocation, and every pixel as the
# firmware would blend it. basalt, and emery, whose images take a byte a pixel.
cc $CFLAGS -DPBL_COLOR -DPBL_PLATFORM_BASALT -DWW_THEME_POLARITY test/c/clock_glyphs_test.c \
   src/c/appendix/theme.c -o build/host/clock_glyphs_test
build/host/clock_glyphs_test
cc $CFLAGS -DPBL_COLOR -DPBL_PLATFORM_EMERY -DWW_THEME_POLARITY test/c/clock_glyphs_test.c \
   src/c/appendix/theme.c -o build/host/clock_glyphs_test_emery
build/host/clock_glyphs_test_emery
# Every height a bar asks for has its pixel drawing (status_icon_size.h, the generated tables),
# on the colour 144-px watch, the black and white ones (PBL_BW) and the Pebble Time 2.
cc $CFLAGS test/c/status_icon_drawings_test.c -o build/host/status_icon_drawings_test
build/host/status_icon_drawings_test
cc $CFLAGS -DPBL_BW test/c/status_icon_drawings_test.c -o build/host/status_icon_drawings_test_bw
build/host/status_icon_drawings_test_bw
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/status_icon_drawings_test.c -o build/host/status_icon_drawings_test_emery
build/host/status_icon_drawings_test_emery
# The heights the watch asks for, held to the sizes the icon scripts make drawings at, both ways
# (scripts/check-icon-sizes.js): no height without its drawing, no drawing no height asks for.
{ build/host/status_icon_drawings_test --sizes; build/host/status_icon_drawings_test_emery --sizes; } > build/host/icon_sizes.txt
node scripts/check-icon-sizes.js build/host/icon_sizes.txt
cc $CFLAGS test/c/hr_scale_test.c src/c/appendix/hr_scale.c -o build/host/hr_scale_test
build/host/hr_scale_test
# The health graph's step scale (header-only, step_scale.h): every mark it picks draws,
# and a quiet window keeps the 0.1k scale.
cc $CFLAGS test/c/step_scale_test.c -o build/host/step_scale_test
build/host/step_scale_test
# The forecast plot's layout (only a series with a value above 0 takes a stripe band or
# anchors an edge), the temperature-axis margins on anchored edges and the hi/lo labels lined
# up with the curve (header-only, temp_axis_pad.h).
cc $CFLAGS test/c/temp_axis_pad_test.c -o build/host/temp_axis_pad_test
build/host/temp_axis_pad_test
# Again for emery, whose 12 h and long spans read the hi/lo labels back off the bytes on
# screen (temp_axis_byte_temp, emery only).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/temp_axis_pad_test.c -o build/host/temp_axis_pad_test_emery
build/host/temp_axis_pad_test_emery
# Emery's grid lines (header-only, temp_grid.h): the scale through the curve's fit, the lines'
# steps, rows, doubling and order in °C and °F, the numbers' rhythm, places and giving way.
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/temp_grid_test.c -o build/host/temp_grid_test
build/host/temp_grid_test
# The forecast's time span (forecast_span.h, header-only) and the hour axis's cadence
# (forecast_grid.c, #included): built for a 24 h platform and for emery, whose 12 h / 24 h /
# long classes, the long span's edge (fill) rule and floors, and the edge labels are pinned here.
cc $CFLAGS -DPBL_PLATFORM_BASALT test/c/forecast_span_test.c -o build/host/forecast_span_test
build/host/forecast_span_test
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/forecast_span_test.c -o build/host/forecast_span_test_emery
build/host/forecast_span_test_emery
# Emery's hourly grid pinned (the slot/time mapping, the hour axis and the night bands over a
# sweep), so the days graph's step (docs/adr/0014) leaves today's graphs pixel-identical.
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/forecast_hourly_pin_test.c -o build/host/forecast_hourly_pin_test
build/host/forecast_hourly_pin_test
# Emery's days graph (docs/adr/0014): its columns, bars, axis, weekdays and past steps
# (forecast_days.h, forecast_grid.c's days axis) and the days series' layout (days_series.h).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/forecast_days_test.c -o build/host/forecast_days_test
build/host/forecast_days_test
# Emery's Daily summary (docs/adr/0015): its data, height, rows, columns, fit, days before
# today, the wire and its join to a forecast graph (daily_summary.h).
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/daily_summary_test.c -o build/host/daily_summary_test
build/host/daily_summary_test
# The colour its lows print in, by the theme (layers/daily_summary_layer.h), built as emery is: a
# colour watch with the light polarity, over the theme's accessors (appendix/theme.c).
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_THEME_POLARITY test/c/daily_summary_color_test.c \
   src/c/appendix/theme.c -o build/host/daily_summary_color_test
build/host/daily_summary_color_test
# The font it prints in (layers/daily_summary_layer.h daily_summary_font_key): Gothic 24 at 3 days
# and at 5, the size daily_summary.h lays its rows out for.
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_THEME_POLARITY test/c/daily_summary_font_test.c \
   -o build/host/daily_summary_font_test
build/host/daily_summary_font_test
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/graph_style_test.c -o build/host/graph_style_test
build/host/graph_style_test
# Compiled twice like layout_test: status_highlight_extent's strip floor depends on the
# per-platform STATUS_STRIP_CAL_GAP.
cc $CFLAGS test/c/status_row_layout_test.c src/c/appendix/status_row_layout.c -o build/host/status_row_layout_test
# The row layout with the short forms swapped in, over a sweep of slots, checked against the
# settings page's copy (scripts/check-row-swap-lockstep.js). Again as emery has it (WW_HIGH_LOW),
# where Today's high and low tries its steps before its short form, and where the dump first
# settles each slot's short form and own bit as the row does (status_slot_swap_form), which the
# page must settle the same way.
cc $CFLAGS test/c/row_swap_dump.c src/c/appendix/status_row_layout.c -o build/host/row_swap_dump
build/host/row_swap_dump > build/host/row_swap.txt
node scripts/check-row-swap-lockstep.js build/host/row_swap.txt
cc $CFLAGS -DWW_HIGH_LOW test/c/row_swap_dump.c src/c/appendix/status_row_layout.c \
   -o build/host/row_swap_dump_emery
build/host/row_swap_dump_emery > build/host/row_swap_emery.txt
node scripts/check-row-swap-lockstep.js build/host/row_swap_emery.txt
build/host/status_row_layout_test
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/status_row_layout_test.c src/c/appendix/status_row_layout.c -o build/host/status_row_layout_test_emery
build/host/status_row_layout_test_emery
cc $CFLAGS test/c/status_row_alloc_test.c src/c/appendix/status_row_alloc.c -o build/host/status_row_alloc_test
build/host/status_row_alloc_test
# Header-only pure date-slot formatters (static inline in date_format.h, no .c file —
# the status_icon_size.h pattern). Built once: no platform #ifdefs inside; aplite
# never compiles the caller (its status_row twin keeps the hardcoded formats).
cc $CFLAGS test/c/date_format_test.c -o build/host/date_format_test
build/host/date_format_test
# Time until (appendix/time_until.c): the countdowns a Plugin value slot's time marks write, the
# marks' bytes and the day a day mark counts from, over the table
# test/status-bars/domain/value-format.test.js holds the settings page's twin to. Only
# status_row.c and countdown.c call it, so aplite never links it.
cc $CFLAGS test/c/time_until_test.c src/c/appendix/time_until.c -o build/host/time_until_test
build/host/time_until_test
# The countdown alerts (appendix/countdown.c, behind WW_COUNTDOWNS like alert_set.c's body behind
# WW_ON_DEMAND): the entries, the slots they take and how they fit there, and the texts they show.
cc $CFLAGS -DWW_COUNTDOWNS test/c/countdown_test.c src/c/appendix/countdown.c \
   src/c/appendix/time_until.c src/c/appendix/status_line.c src/c/appendix/status_row_layout.c \
   -o build/host/countdown_test
build/host/countdown_test
# emery: and with the flick, whose shrunk countdowns fit as an icon alone (WW_ALERT_FLICK).
cc $CFLAGS -DWW_VIEW_CYCLE -DWW_ON_DEMAND -DWW_COUNTDOWNS -DWW_ALERT_FLICK test/c/countdown_test.c \
   src/c/appendix/countdown.c src/c/appendix/time_until.c src/c/appendix/status_line.c \
   src/c/appendix/status_row_layout.c -o build/host/countdown_test_flick
build/host/countdown_test_flick
# The countdown entries the phone packs (src/pkjs/alerts/domain/countdown-wire.js) as the watch's
# parser reads them: random lists packed on the phone, read back field by field, and the tuples
# the phone never sends refused (scripts/check-countdown-wire-lockstep.js).
cc $CFLAGS -DWW_COUNTDOWNS test/c/countdown_wire_dump.c src/c/appendix/countdown.c \
   src/c/appendix/time_until.c src/c/appendix/status_line.c src/c/appendix/status_row_layout.c \
   -o build/host/countdown_wire_dump
node scripts/check-countdown-wire-lockstep.js build/host/countdown_wire_dump
# The Sleep item's two Z's (appendix/snooze.c), every area up to 40 x 25 as drawn.
cc $CFLAGS test/c/snooze_test.c -o build/host/snooze_test
build/host/snooze_test
# The status slots' short forms (status_short_text.h, header-only like date_format.h):
# every kind's family, the date's year and day members over date_format.h's real
# outputs, the city's word ladder, whose vector table test/status-bars/domain/city-ladder.test.js also
# runs the phone's twin over, and that no family outgrows on_demand.h's OD_VARIANTS.
# Only On demand's callers include it, so aplite never does.
cc $CFLAGS test/c/status_short_text_test.c -o build/host/status_short_text_test
build/host/status_short_text_test
# Again as emery has them (WW_HIGH_LOW): Today's high and low ends its family with its high alone.
cc $CFLAGS -DWW_HIGH_LOW test/c/status_short_text_test.c -o build/host/status_short_text_test_high_low
build/host/status_short_text_test_high_low
# Today's high and low's triangles (status_text_marks.h, header-only): which texts take the
# marks' path (none but a high and low's), the walk over runs and marks, the triangles' rows and
# seat at Gothic 18 and 24, the width the row measures a marked text at, and the high alone the
# pair brings as its short form, and its steps before it, placed in a row by the row layout it is
# linked with. Only emery's status_row.c includes it (WW_HIGH_LOW), so it is built as emery has it.
cc $CFLAGS -DWW_HIGH_LOW test/c/status_text_marks_test.c src/c/appendix/status_row_layout.c \
   -o build/host/status_text_marks_test
build/host/status_text_marks_test
# The fixed Quiet Time / Bluetooth / snooze indicators, which only aplite's strip twin
# (top_status_layer_aplite.c) still resolves; every other platform draws them as On
# demand items.
cc $CFLAGS test/c/top_status_indicators_test.c -o build/host/top_status_indicators_test
build/host/top_status_indicators_test
# Header-only pure curve (static inline in hatch.h, no .c file — same pattern as
# top_status_indicators_test above). Compiled twice so both arms of
# HATCH_BASE_PLOT_H's emery #ifdef are covered.
cc $CFLAGS test/c/hatch_stride_test.c -o build/host/hatch_stride_test
build/host/hatch_stride_test
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/hatch_stride_test.c -o build/host/hatch_stride_test_emery
build/host/hatch_stride_test_emery
# The hatch's absolute phase (hatch.h hatch_first_y): split at the top stripe band's
# edge, the night hatch draws exactly the dots of one unsplit pass (chart.c extend_top).
cc $CFLAGS test/c/hatch_seam_test.c -o build/host/hatch_seam_test
build/host/hatch_seam_test
# The band status rows (forecast / radar / health) share ONE owner, so one test
# covers all three — including the radar row, which had no test of its own before
# and was the one carrying the missing-live-health bug. Built TWICE: the evolving
# build (all three bars) and an aplite-flavoured one with neither WW_RAIN_RADAR nor
# PBL_HEALTH, which is the only place STATUS_BAR_COUNT == 1 and a stray unguarded
# STATUS_BAR_RADAR / STATUS_BAR_HEALTH becomes a compile error — the shared CFLAGS
# force -DPBL_HEALTH everywhere else.
cc $CFLAGS -DWW_RAIN_RADAR -DWW_VIEW_CYCLE -DWW_ON_DEMAND test/c/status_bar_test.c src/c/layers/status_bar.c -o build/host/status_bar_test
build/host/status_bar_test
# emery: bars 4 to 6 are three more of them (STATUS_BAR_COUNT == 6), and a flick reaches the big
# alerts the visible ones show (WW_ALERT_FLICK, with the countdowns it needs).
cc $CFLAGS -DWW_RAIN_RADAR -DWW_VIEW_CYCLE -DWW_ON_DEMAND -DPBL_PLATFORM_EMERY -DWW_COUNTDOWNS \
   -DWW_ALERT_FLICK test/c/status_bar_test.c src/c/layers/status_bar.c -o build/host/status_bar_test_emery
build/host/status_bar_test_emery
cc -std=c11 -Wall -Wextra -Werror -Itest/c/stub -Isrc -DPBL_PLATFORM_APLITE \
   test/c/status_bar_test.c src/c/layers/status_bar.c -o build/host/status_bar_test_aplite
build/host/status_bar_test_aplite
# Which parts of the window draw (appendix/paint.c): what they leave on screen, against a full
# draw of the same state, over random windows and changes.
cc $CFLAGS test/c/paint_test.c src/c/appendix/paint.c -o build/host/paint_test
build/host/paint_test

# Header-only pure predicate (static inline in persist.h, no .c file — the
# date_format_test pattern): the acceptance rule for the inbound
# CLAY_NIGHT_LIGHT_UINT8 "Dim backlight" tuple, which is the one decision in
# app_message.c's unpack path that is not an SDK call (app_message.c itself needs
# the whole AppMessage + layer surface, so it cannot be host-compiled). Built THREE
# times: the wire itself is platform-independent, but persist.h's night-light
# accessors sit behind NIGHT_LIGHT_SUPPORTED, and both of that gate's terms
# (PBL_RGB_BACKLIGHT, the SDK capability, and PBL_PLATFORM_EMERY, the board that has
# it today) have to declare them — the test's own #error pins that, and each gated
# build proves the declarations parse.
cc $CFLAGS test/c/night_light_wire_test.c -o build/host/night_light_wire_test
build/host/night_light_wire_test
cc $CFLAGS -DPBL_RGB_BACKLIGHT test/c/night_light_wire_test.c -o build/host/night_light_wire_test_rgb
build/host/night_light_wire_test_rgb
cc $CFLAGS -DPBL_PLATFORM_EMERY test/c/night_light_wire_test.c -o build/host/night_light_wire_test_emery
build/host/night_light_wire_test_emery

# The other end of the same feature: the window predicate that decides, from the
# clock, whether the "Dim backlight" tint should be burning right now, plus its
# colour packer. Both are static inlines in appendix/night_light.h — the module's .c
# drives the LED through applib and reads flash through persist.h, so it cannot be
# host-compiled, and this is the only executable check the apply path gets. Built
# TWICE: without the gate (every platform but emery, where the header must still
# compile down to just these two helpers) and with -DWW_COLOR_BACKLIGHT, the flag
# wscript sets for emery, which additionally declares night_light_init/focus/refresh/deinit.
# The runtime assertions are identical — the window arithmetic is not platform-bound.
cc $CFLAGS test/c/night_light_window_test.c -o build/host/night_light_window_test
build/host/night_light_window_test
cc $CFLAGS -DWW_COLOR_BACKLIGHT test/c/night_light_window_test.c -o build/host/night_light_window_test_color
build/host/night_light_window_test_color

# The third side of the same feature: the NIGHT_LIGHT persist accessors, run for
# real. appendix/persist.c (through persist_store.c) needs nothing from the SDK but the
# persistent-storage syscalls, so the test fakes those over a RAM map and EXECUTES
# persist_set/get_night_light — which is what pins the change gating (a re-save of
# identical bytes must not reach flash) and the getter's short-read guard, neither
# of which any header-only test can reach. Built TWICE, once per term of persist.h's
# NIGHT_LIGHT_SUPPORTED gate, so both spellings are proven to DEFINE the accessors
# rather than merely declare them.
cc $CFLAGS -DPBL_RGB_BACKLIGHT test/c/night_light_persist_test.c src/c/appendix/persist.c \
   src/c/appendix/persist_store.c -o build/host/night_light_persist_test
build/host/night_light_persist_test
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR test/c/night_light_persist_test.c src/c/appendix/persist.c \
   src/c/appendix/persist_store.c -o build/host/night_light_persist_test_emery
build/host/night_light_persist_test_emery

# The LINE_STYLES byte decode (per-line marker styles, wire bytes [9..11] of
# CLAY_LINE_STYLE_UINT8) and the flag byte's Bold values bit: header-only static
# inlines in persist.h, mirrored against the JS packer's pins in
# test/forecast-graphs/domain/line-style.test.js and graph-wire.test.js so the two wire ends
# cannot drift. Built with WW_LINE_STYLE — the only configuration that declares
# the helpers; aplite compiles them out together with their callers.
cc $CFLAGS -DWW_LINE_STYLE test/c/line_style_decode_test.c \
   -o build/host/line_style_decode_test
build/host/line_style_decode_test
# The solid line's gap/run kernel (chart_runs.h, header-only): segmentation of
# a polyline across absent samples, incl. the metric lines' zero_absent
# "wire byte 0 draws nothing" reading and the zero a JOIN line still comes down
# to next to a reading. The previews' twin (chart-curve.js lineRuns) runs the same
# LINE_RUN_VECTORS in test/page/settings/config-blocks.test.js.
cc $CFLAGS test/c/chart_absent_test.c -o build/host/chart_absent_test
build/host/chart_absent_test
# The stripe line style's arithmetic (chart_stripe.h, header-only): value ->
# level, the background->colour blend and the B&W dither. Mirrored against the
# preview's stripe pins in test/page/settings/config-blocks.test.js.
cc $CFLAGS test/c/chart_stripe_test.c -o build/host/chart_stripe_test
build/host/chart_stripe_test
# The chart's one vertical rule, "Draw from" / "Bars from" (chart_flip.h, header-only):
# the zero row + direction, the mirrored vertex and span mappings, the hanging vertex
# hold (a value under one pixel stays off the gap row under a top stripe band) and
# the palette's Top flag. Mirrored by the previews (test/page/forecast-graphs/config-draw-from.test.js).
cc $CFLAGS test/c/chart_flip_test.c -o build/host/chart_flip_test
build/host/chart_flip_test
# Every line's rounded corners (chart_corner.h, header-only): the quadratic corner its rule
# describes against a floating point one, never past a peak or a trough, within R px and half of
# each piece, over every pitch the watch draws; then the settings page's path
# (src/pkjs/forecast-graphs/domain/chart-curve.js) against the rows the header's walk draws, over
# test/c/chart_corner_dump.c (scripts/check-chart-corner-lockstep.js). The corner suite is built
# with -O2: its floating point corners, 2.6 million columns, take a second unoptimised.
cc $CFLAGS -O2 test/c/chart_corner_test.c -lm -o build/host/chart_corner_test
build/host/chart_corner_test
cc $CFLAGS test/c/chart_corner_dump.c -o build/host/chart_corner_dump
build/host/chart_corner_dump > build/host/chart_corner.txt
node scripts/check-chart-corner-lockstep.js build/host/chart_corner.txt
# The chart engine's pixels (appendix/chart.c over hatch.c, and theme.c over a fake config):
# the bars' ring and outline in the dark, light and black-and-white themes, standing and
# hanging, the hatch under a contour, and the rounded corners' area and strokes, each drawn
# onto a small canvas and compared with the watch's picture. Built as basalt is (straight
# lines), as Pebble 2 and Pebble 2 Duo are (black and white, with the corners), and as emery is.
cc $CFLAGS -DPBL_COLOR -DWW_THEME_POLARITY -DWW_LINE_STYLE -DWW_RAIN_RADAR test/c/chart_raster_test.c \
   src/c/appendix/chart.c src/c/appendix/hatch.c src/c/appendix/theme.c -o build/host/chart_raster_test
build/host/chart_raster_test
cc $CFLAGS -DWW_THEME_POLARITY -DWW_LINE_STYLE -DWW_RAIN_RADAR -DWW_LINE_CURVE \
   test/c/chart_raster_test.c src/c/appendix/chart.c src/c/appendix/hatch.c src/c/appendix/theme.c \
   -o build/host/chart_raster_test_bw
build/host/chart_raster_test_bw
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_THEME_POLARITY -DWW_LINE_STYLE -DWW_RAIN_RADAR \
   -DWW_LINE_CURVE test/c/chart_raster_test.c src/c/appendix/chart.c src/c/appendix/hatch.c \
   src/c/appendix/theme.c -o build/host/chart_raster_test_emery
build/host/chart_raster_test_emery
# The radar sky blob decode + bolt glyph (radar_sky.h, header-only), mirrored
# against radar-sky.js's packSky pin in test/weather/domain/radar/radar-sky.test.js.
cc $CFLAGS test/c/radar_sky_test.c -o build/host/radar_sky_test
build/host/radar_sky_test
# The radar notice (RAIN_RADAR_LIMITED, the phone's line: a request limit or a place
# outside the source's coverage): its pure decisions, header-only static inlines in
# radar_limit.h (when the notice moves; whether the radar has a window or the notice
# to show; what the empty state says), and the RADAR_NOTICE persist accessors run for
# real over a faked flash (slot 58, change gating, absent = no notice, the UTF-8-safe
# bound). The accessors are unguarded, so the plain host build must define them.
cc $CFLAGS test/c/radar_limit_test.c -o build/host/radar_limit_test
build/host/radar_limit_test
cc $CFLAGS test/c/radar_notice_persist_test.c src/c/appendix/persist.c src/c/appendix/persist_store.c \
   -o build/host/radar_notice_persist_test
build/host/radar_notice_persist_test
# Where the status lines live in flash: the first four side by side, bars 4 to 6's lines and
# On demand cells in the slots appended for them (emery). Built for emery, with On demand
# (whose accessors the cells ride), and plain.
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_ON_DEMAND test/c/status_line_persist_test.c \
   src/c/appendix/persist.c src/c/appendix/persist_store.c src/c/appendix/status_line.c \
   -o build/host/status_line_persist_test_emery
build/host/status_line_persist_test_emery
cc $CFLAGS test/c/status_line_persist_test.c src/c/appendix/persist.c src/c/appendix/persist_store.c \
   src/c/appendix/status_line.c -o build/host/status_line_persist_test
build/host/status_line_persist_test
# What a flick left of the big alerts, through a relaunch (emery, WW_ALERT_FLICK): slot 69, read
# back as written, another size read as nothing, change gating, and absent while nothing is left.
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_ON_DEMAND -DWW_COUNTDOWNS -DWW_VIEW_CYCLE \
   -DWW_ALERT_FLICK test/c/alert_flick_persist_test.c src/c/appendix/persist.c \
   src/c/appendix/persist_store.c src/c/appendix/status_line.c src/c/appendix/alert_flick.c \
   src/c/appendix/countdown.c src/c/appendix/time_until.c src/c/appendix/status_row_layout.c \
   -o build/host/alert_flick_persist_test
build/host/alert_flick_persist_test
# Bold values for the forecast graph's high and low, through a relaunch (WW_LINE_STYLE: every
# watch but aplite): slot 70, absent while off, change gating.
cc $CFLAGS -DWW_LINE_STYLE test/c/forecast_numbers_bold_persist_test.c src/c/appendix/persist.c \
   src/c/appendix/persist_store.c -o build/host/forecast_numbers_bold_persist_test
build/host/forecast_numbers_bold_persist_test
# The temperature line's three colors through a relaunch (PBL_COLOR): slot 74, the defaults of an
# absent or short one in each theme, change gating. Built as basalt is and as emery is.
cc $CFLAGS -DPBL_COLOR -DWW_THEME_POLARITY -DWW_LINE_STYLE test/c/temp_colors_persist_test.c \
   src/c/appendix/persist.c src/c/appendix/persist_store.c src/c/appendix/theme.c \
   -o build/host/temp_colors_persist_test
build/host/temp_colors_persist_test
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_THEME_POLARITY -DWW_LINE_STYLE \
   test/c/temp_colors_persist_test.c src/c/appendix/persist.c src/c/appendix/persist_store.c \
   src/c/appendix/theme.c -o build/host/temp_colors_persist_test_emery
build/host/temp_colors_persist_test_emery
# Daily summary's days through a relaunch (emery, docs/adr/0015): slot 73, read back at the first
# ask, change gating, and absent while there are none.
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_LINE_STYLE test/c/daily_summary_persist_test.c \
   src/c/appendix/daily_summary.c src/c/appendix/persist.c src/c/appendix/persist_store.c \
   -o build/host/daily_summary_persist_test
build/host/daily_summary_persist_test
# The graph style on screen and its record (emery, appendix/graph_style_view.c): every load reads
# the record stored now, the same style's too (graph_style_view.h says why); a change only when
# the style or its record changed.
cc $CFLAGS -DPBL_PLATFORM_EMERY -DPBL_COLOR -DWW_LINE_STYLE test/c/graph_style_view_test.c \
   src/c/appendix/graph_style_view.c src/c/appendix/persist.c src/c/appendix/persist_store.c \
   -o build/host/graph_style_view_test
build/host/graph_style_view_test
# persist_store.c's RAM copy of the store (every watch but aplite): a key's second read costs no
# flash call, absent keys too, every write keeps the copy exact, and it holds every value
# persist.c stores (the test includes persist.c), each at its longest. Built as basalt is, which
# stores the most of the 64 KB watches, as emery is, and again with an arena the values fill, so
# the way back to the flash runs too.
STORE_DEFS="-DPBL_COLOR -DWW_THEME_POLARITY -DWW_LINE_STYLE -DWW_RAIN_RADAR -DWW_ON_DEMAND
            -DWW_THRESHOLD_HIGHLIGHT -DWW_CURVE_INSET"
STORE_EMERY="-DPBL_PLATFORM_EMERY -DWW_COUNTDOWNS -DWW_VIEW_CYCLE -DWW_ALERT_FLICK"
STORE_EMERY_SRC="src/c/appendix/status_line.c src/c/appendix/alert_flick.c src/c/appendix/countdown.c
                 src/c/appendix/time_until.c src/c/appendix/status_row_layout.c"
cc $CFLAGS $STORE_DEFS test/c/persist_store_test.c src/c/appendix/persist_store.c \
   src/c/appendix/theme.c -o build/host/persist_store_test
build/host/persist_store_test
cc $CFLAGS $STORE_DEFS $STORE_EMERY test/c/persist_store_test.c src/c/appendix/persist_store.c \
   src/c/appendix/theme.c $STORE_EMERY_SRC -o build/host/persist_store_test_emery
build/host/persist_store_test_emery
cc $CFLAGS $STORE_DEFS $STORE_EMERY -DSTORE_CACHE_BYTES=384 test/c/persist_store_test.c \
   src/c/appendix/persist_store.c src/c/appendix/theme.c $STORE_EMERY_SRC \
   -o build/host/persist_store_test_small
build/host/persist_store_test_small
