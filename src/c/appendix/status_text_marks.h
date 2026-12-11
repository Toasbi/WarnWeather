#pragma once

// Today's high and low's triangles. The phone puts a mark before the high and one before the low
// in the slot's text (status_line.h STATUS_TEXT_MARK_HIGH and _LOW), and the watch draws a filled
// triangle in each one's place, pointing up before the high and down before the low. The fonts
// have no triangle, so the row splits the text at its marks: it measures and draws each run of
// text between them as it draws any text, and fills each triangle row by row, with no GPath and
// no heap (status_row.c, emery only: WW_HIGH_LOW, the one watch the phone offers the slot on).
// The pair brings its high alone as its short form (status_text_high_alt), which the row swaps in
// before it lays the bar out where the pair's own text would be cut and its room holds none of
// the pair's steps (status_short_text.h status_short_step), and which On demand takes as the
// pair's last short member (status_short_text.h).
//
// Pure and SDK-free, like status_metrics.h, so test/c/status_text_marks_test.c pins the walk and
// the geometry on the host. LOCKSTEP: the settings page's pictures of the watch draw the same
// triangles (src/pkjs/page/layout/watch-text.js markShape), and
// test/page/layout/watch-text.test.js pins them to the same numbers.

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include "status_line.h"
#include "status_metrics.h"

// Whether byte `c` of a slot's text is one of the marks.
static inline bool status_text_is_mark(char c) {
    return c == STATUS_TEXT_MARK_HIGH || c == STATUS_TEXT_MARK_LOW;
}

// Whether the C string `text` holds a mark: only such a text takes the marks' path, so every
// other text measures and draws exactly as before.
static inline bool status_text_has_mark(const char *text) {
    for (; *text != '\0'; text++) {
        if (status_text_is_mark(*text)) { return true; }
    }
    return false;
}

// The next piece of `text` from byte `*at`, which it moves past the piece: a mark, whose byte it
// returns, or a run of text up to the next mark or the end, copied into `run` as a C string (at
// most `cap` - 1 bytes of it; `cap` > 0), for which it returns 0. -1 at the end of the text.
static inline int status_text_piece(const char *text, size_t *at, char *run, size_t cap) {
    size_t i = *at;
    if (text[i] == '\0') { return -1; }
    if (status_text_is_mark(text[i])) {
        *at = i + 1;
        return (uint8_t)text[i];
    }
    size_t n = 0;
    for (; text[i] != '\0' && !status_text_is_mark(text[i]); i++) {
        if (n + 1 < cap) { run[n++] = text[i]; }
    }
    run[n] = '\0';
    *at = i;
    return 0;
}

// A triangle's rows: a third of the digits' cap height, rounded (status_cap_h): 4 at Gothic 18,
// 5 at Gothic 24, the two sizes emery's status rows draw in.
static inline int status_mark_h(int content_h) {
    return (status_cap_h(content_h) + 1) / 3;
}

// Its columns: sides at 45 degrees, one column at the tip and two more each row (7 at Gothic 18,
// 9 at Gothic 24).
static inline int status_mark_w(int content_h) {
    return 2 * status_mark_h(content_h) - 1;
}

// The blank column each side of a triangle, as a glyph's own bearings leave beside its ink.
#define STATUS_MARK_PAD 1

// How far a mark moves the pen: its triangle and the blank column each side.
static inline int status_mark_advance(int content_h) {
    return status_mark_w(content_h) + 2 * STATUS_MARK_PAD;
}

// A triangle's top row, below the top of the text's box (graphics_draw_text's): in the middle of
// the digits' cap box, an odd row of slack going above the triangle pointing up and below the one
// pointing down, so each one's broad half sits on the cap's centre and its tip points away.
static inline int status_mark_top(int content_h, bool up) {
    int slack = status_cap_h(content_h) - status_mark_h(content_h);
    return status_ink_top(content_h) + (up ? slack / 2 : (slack + 1) / 2);
}

// A triangle's rows by how far each is from its tip, `k` (0 the tip): where the row is below the
// triangle's top (the triangle pointing up has its tip on top, the one pointing down at the
// bottom), its first inked column after the pad, and how many it inks, one at the tip and two
// more each row, centred under the tip.
static inline int status_mark_row_y(int content_h, bool up, int k) {
    return up ? k : status_mark_h(content_h) - 1 - k;
}
static inline int status_mark_row_x(int content_h, int k) {
    return status_mark_h(content_h) - 1 - k;
}
static inline int status_mark_row_w(int k) {
    return 2 * k + 1;
}

// What the walk does with each piece of a marked text (status_marked_walk): `mark` is the mark's
// byte, or 0 for a run of text in `run`, and `x` where the pen stands, from the text's left. It
// answers how far the piece moves the pen (a run: its width, which the watch measures as the
// firmware measures any text, the sum of its glyphs' advances; a mark: status_mark_advance), or
// a negative number to end the walk there.
typedef int (*StatusMarkedPiece)(void *ctx, int mark, const char *run, int x);

// Walks `text`'s pieces left to right, the pen from 0, and returns where it stopped: the text's
// width, unless a piece ended the walk. `run` is the caller's buffer for the runs (`cap` bytes).
// The row measures a marked text with it, and draws one (status_row.c marked_piece).
static inline int status_marked_walk(const char *text, char *run, size_t cap,
                                     StatusMarkedPiece piece, void *ctx) {
    int x = 0;
    size_t at = 0;
    int mark;
    while ((mark = status_text_piece(text, &at, run, cap)) >= 0) {
        int w = piece(ctx, mark, run, x);
        if (w < 0) { break; }
        x += w;
    }
    return x;
}

// The next-day mark tomorrow's pair carries before its high (status-pair.js markNextDay, '»'), a
// run of its own before the high's mark.
#define STATUS_TEXT_NEXT_DAY "\xC2\xBB"

// What the row does with a piece of a marked text, `w` wide, where `left` pixels of the text's room
// are left (status_row.c marked_piece), a mark's advance being `mark_w` (status_mark_advance):
// draws it (STATUS_PIECE_DRAW); draws a run cut short with the firmware's ellipsis, which ends the
// text (STATUS_PIECE_CUT); or ends the text before the piece, drawing none of it
// (STATUS_PIECE_END): a triangle that doesn't fit, or tomorrow's mark without room for the high's
// triangle after it, so the row never draws a lone '»'. A mark's `run` is never read: the walk's
// buffer still holds the run before it.
// LOCKSTEP: src/pkjs/page/layout/watch-text.js pieceFit, which fit cuts by; both are held to
// test/c/status_text_marks_test.c PIECE_FIT_VECTORS.
typedef enum { STATUS_PIECE_DRAW, STATUS_PIECE_CUT, STATUS_PIECE_END } StatusPieceFit;

static inline StatusPieceFit status_marked_piece_fit(int mark, const char *run, int w, int left,
                                                     int mark_w) {
    const bool next_day = !mark && run[0] == STATUS_TEXT_NEXT_DAY[0]
        && run[1] == STATUS_TEXT_NEXT_DAY[1] && run[2] == '\0';
    if (w + (next_day ? mark_w : 0) <= left) { return STATUS_PIECE_DRAW; }
    return mark || next_day ? STATUS_PIECE_END : STATUS_PIECE_CUT;
}

// The longest high alone a slot brings as its short form (status_text_high_alt), the room of its
// short form (status_row_slot.h STATUS_ROW_ALT_MAX): the next-day mark (2 bytes), the high's mark,
// a value such as "-12" and its degree (2 bytes) come to 8. A longer one brings none.
#define STATUS_TEXT_HIGH_MAX 8

// How many bytes of `text` make Today's high and low's high alone: the next-day mark before it if
// any, the high's mark, its value (a '-' and its digits, as the phone formats a temperature) and
// its degree where the pair has one. 0 for a text without the high's mark. The separator, the
// spaces around it and the low stay out. A custom separator that starts with a digit reads as
// part of the high, as it does in the pair itself.
// LOCKSTEP: src/pkjs/status-bars/domain/status-pair.js highAlone.
static inline size_t status_text_high_len(const char *text) {
    size_t i = 0;
    while (text[i] != '\0' && text[i] != STATUS_TEXT_MARK_HIGH) { i++; }
    if (text[i] == '\0') { return 0; }
    i++;
    if (text[i] == '-') { i++; }
    while (text[i] >= '0' && text[i] <= '9') { i++; }
    if ((uint8_t)text[i] == 0xC2 && (uint8_t)text[i + 1] == 0xB0) { i += 2; }
    return i;
}

// The short form Today's high and low brings: its high alone (status_text_high_len), copied into
// `alt` (`cap` bytes, its NUL included) where the text holds more than that and it fits. False,
// `alt` left as it was, for any other text. status_slot_swap_form fills a slot's short form with
// it, so a pair too wide for its room shows the widest of its steps its room holds
// (status_short_text.h status_short_step), else its high alone, never a cut separator or a cut
// low: the row swaps it in before it lays the bar out, only where the pair's own text would be
// cut (status_row_layout.h status_row_swap_short_forms, `own`, as the date's) and its room holds
// none of its steps, and lays the bar out again around it.
// LOCKSTEP: src/pkjs/status-bars/domain/status-pair.js highAloneForm.
static inline bool status_text_high_alt(const char *text, char *alt, size_t cap) {
    const size_t n = status_text_high_len(text);
    if (n == 0 || text[n] == '\0' || n >= cap) { return false; }
    for (size_t i = 0; i < n; i++) { alt[i] = text[i]; }
    alt[n] = '\0';
    return true;
}

// The short form a slot of `kind` showing `text` brings for the row to swap in, and whether it
// takes it only where its own text would be cut. `alt` (`cap` bytes) comes in holding the one the
// slot brought, "" for none: the short form the phone baked after STATUS_TEXT_ALT_SEP (the weather
// condition's "P.cldy") or the date's (format_status_date). A text slot that brought none brings
// its high alone where its text is Today's high and low (status_text_high_alt). Returns its `own`
// bit (status_row_layout.h status_row_swap_short_forms): set for the date and for a text with a
// mark, so the pair keeps its low wherever its own text fits; any other slot's short form also
// comes in to make room for the texts beside it. status_row.c resolve_slot settles every slot with
// it, the host tests and test/c/row_swap_dump.c call it as the row does, and the dump holds the
// settings page's copy to it (scripts/check-row-swap-lockstep.js).
// LOCKSTEP: src/pkjs/page/status-bars/preview-status-bars.js swapForm.
static inline bool status_slot_swap_form(uint8_t kind, const char *text, char *alt, size_t cap) {
    if (kind == SLOT_TEXT && alt[0] == '\0') { status_text_high_alt(text, alt, cap); }
    return kind == SLOT_LIVE_DATE || status_text_has_mark(text);
}
