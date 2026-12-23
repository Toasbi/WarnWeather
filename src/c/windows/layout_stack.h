#pragma once
// What the two geometry engines share: the rectangular screens' (layout.c layout_compute_spec) and
// the round ones' (layout_round.c). layout.c owns it all; nothing outside windows/layout*.c
// includes this.

#include "layout.h"

#if defined(PBL_ROUND) && !defined(PBL_PLATFORM_EMERY)
#error "The one round watch built is the Pebble Round 2 (gabbro), which wscript builds as emery"
#endif

// Band ids; A renders above B by canonicalization (the phone compiler assigns the
// visually-upper source to the wire's upper slot). STK_NONE is the "no neighbour"
// sentinel (the strip or the top edge above, nothing below).
// emery: Daily summary is a sixth band, STK_DAILY, which stands before any walk slot (ViewSpec.daily).
#if defined(PBL_PLATFORM_EMERY)
enum { STK_TOP = 0, STK_CLOCK = 1, STK_A = 2, STK_B = 3, STK_BODY = 4, STK_DAILY = 5, STK_NONE = 6 };
#define STK_BANDS 6
#else
enum { STK_TOP = 0, STK_CLOCK = 1, STK_A = 2, STK_B = 3, STK_BODY = 4, STK_NONE = 5 };
#define STK_BANDS 5
#endif

// The last band order code (layout.c STACK_ORDER; ViewSpec.order). A round screen has one more.
#if defined(PBL_ROUND)
#define ORDER_LAST 12
#else
#define ORDER_LAST 11
#endif

#if defined(PBL_ROUND)
// round: the bands `s` shows, in the order it stacks them, into `list`; returns how many.
int layout_stack_list(const ViewSpec *s, uint8_t list[STK_BANDS]);

// Rows a sized seat takes, 0 for a fill, `seat_default` for its own default (layout.c).
int band_rows(uint8_t code, int seat_default, bool forecast);

// Where a block nothing fills moves in its `slack` free rows (layout.c).
int stack_align_offset(uint8_t align, int slack, bool clock, int clock_y, int clock_target);
#endif
