#pragma once
#include <pebble.h>
#include "../appendix/status_line.h"        // StatusSlotView, the slot text sizes
#include "../appendix/status_threshold.h"   // ThreshLook
#include "../appendix/countdown.h"          // COUNTDOWN_SHOWN_MAX

// A slot's short form, at most this many bytes: the condition's as the phone baked it
// (STATUS_TEXT_ALT_MAX), or the date's, which the watch formats (date_format.h
// DATE_FORMAT_SHORT_MAX, the longer one; status_row.c checks the two against it).
#define STATUS_ROW_ALT_MAX 6
// A slot's text, at most this many bytes: a countdown alert's, where one stands in for the slot
// (countdown.h), is longer than any slot's own.
#if defined(WW_COUNTDOWNS)
#define STATUS_ROW_TEXT_MAX COUNTDOWN_SHOWN_MAX
#else
#define STATUS_ROW_TEXT_MAX STATUS_TEXT_MID_MAX
#endif

// One slot of a status row resolved to everything a pass needs that does NOT depend on
// measurement (status_row.c resolve_slot), every field on every path. The refresh pass
// signs these fields (the look through the blob it is read from), the draw pass measures
// and paints them, and On demand derives the slot's short family from them
// (status_on_demand_layout) and writes the member it picks over `text`: one resolution,
// every consumer.
//
// NO measurement here, deliberately: status_row.c measure_slot() reads the row's
// glyphs, which are only valid after its ensure_glyphs(), and a resolver that measured
// would drag glyph loads onto every minute tick's refresh. The draw measures and
// draws each slot in the one of the row's two fonts its look picks (`look.bold`).
typedef struct {
    StatusSlotView slot;                       // the packed slot
    char    text[STATUS_ROW_TEXT_MAX + 1];     // direction sentinel already stripped
    char    alt[STATUS_ROW_ALT_MAX + 1];       // its short form, if it brought one ("")
    int8_t  dir;                               // wind sector 0..15, -1 = none
    int8_t  merged_item;                       // the OdItem of the weather alert the slot
                                               // merged (alert_set_merge); -1 none, and
                                               // always on the refresh path
    uint8_t level;                             // ThreshLevel, gated on the Highlight switch
    ThreshLook look;                           // box, bold bit, RAW accent byte at `level`
#if defined(WW_COUNTDOWNS)
    // The countdown alert the slot holds (status_row.c), which stands in for it (its kind is
    // COUNTDOWN_SLOT_KIND) or sits after its text, in the suffix lane after the wind arrow, or,
    // shrunk to its icon by a flick (emery), leads the slot's own content:
    int8_t  cd_name;                           // the name's characters it shows
                                               // (countdown_text's `name`)
    int16_t cd_floor_w;                        // a stand-in's text width without its name,
                                               // which On demand may shorten it to; 0 none
    int16_t tail_w;                            // the countdown beside the text: its width at
                                               // the suffix lane's end; 0 none
    int16_t tail_floor_w;                      // ... and its width without its name, which
                                               // On demand may take it to; 0 none
#if defined(WW_ALERT_FLICK)
    int16_t cd_lead_w;                         // emery: a countdown a flick shrank to its icon
                                               // where it would stand in: the width it leads
                                               // the slot's icon by (status_slot_lead_w); 0 none
#endif
#endif
} StatusRowSlot;

// The width of the countdown after slot `s`'s text, at its suffix lane's end (0 for none): the
// lane holds the wind arrow only while it is wider. And whether `s` holds a countdown alert, in
// its place, after its text, or shrunk to its icon before its own content.
#if defined(WW_COUNTDOWNS)
#define STATUS_ROW_TAIL_W(s) ((s)->tail_w)
#if defined(WW_ALERT_FLICK)
// emery: and the countdown a flick shrank, before the slot's own content.
#define STATUS_ROW_HOLDS_COUNTDOWN(s) \
    ((s)->slot.kind == COUNTDOWN_SLOT_KIND || (s)->tail_w > 0 || (s)->cd_lead_w > 0)
#else
#define STATUS_ROW_HOLDS_COUNTDOWN(s) ((s)->slot.kind == COUNTDOWN_SLOT_KIND || (s)->tail_w > 0)
#endif
#else
#define STATUS_ROW_TAIL_W(s) 0
#define STATUS_ROW_HOLDS_COUNTDOWN(s) false
#endif
