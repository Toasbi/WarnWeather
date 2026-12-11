#include <stdio.h>
#include <string.h>
#include "c/appendix/status_text_marks.h"
#include "c/appendix/status_short_text.h"
#include "c/appendix/status_row_layout.h"

// Host tests for Today's high and low's triangles (appendix/status_text_marks.h, header-only):
// which texts take the marks' path, the walk over a text's runs and marks, the triangles' size and
// seat at the two fonts emery's status rows draw in, the width the row measures a marked text at
// (status_row.c status_row_text_w), its runs in a fake font, and the high alone the pair brings as
// its short form, and its steps before it, placed in a row as the row lays it out
// (status_row_layout.c). Only emery's status_row.c includes the header (WW_HIGH_LOW), so every
// other watch's image is the same as without it; scripts/test-c.sh builds this as emery has it.

static int s_failures = 0;

static void expect(const char *name, long got, long want) {
    if (got != want) {
        printf("FAIL %s: got %ld want %ld\n", name, got, want);
        s_failures++;
    }
}

static void expect_str(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\" want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

#define HI "\x11"
#define LO "\x12"

// Only a text with a mark takes the new path: every other byte a slot's text carries, the control
// bytes of the other slots included, leaves it measured and drawn in one piece, as before.
static void which_texts(void) {
    expect("the marks' bytes", STATUS_TEXT_MARK_HIGH * 0x100 + STATUS_TEXT_MARK_LOW, 0x1112);
    expect("a high and low", status_text_has_mark(HI "21|" LO "12"), 1);
    expect("tomorrow's", status_text_has_mark("\xC2\xBB" HI "8|" LO "2"), 1);
    expect("a low alone", status_text_has_mark("12" LO), 1);
    const char *const plain[] = {
        "", "21", "21\xC2\xB0|18\xC2\xB0", "Frankfurt a. M.", "\xC2\xBB" "21/11", "--",
        "12/30kph\x01", "12\x10", "83%\x1E|5d", "\x1E", "Partly cloudy\x1F" "P.cldy",
        "Tide \x1B\x1C\x1D", "\x7F", "\xE2\x96\xB2" "21",
    };
    for (size_t i = 0; i < sizeof(plain) / sizeof(plain[0]); i++) {
        char name[48];
        snprintf(name, sizeof(name), "no mark in text %u", (unsigned)i);
        expect(name, status_text_has_mark(plain[i]), 0);
    }
    for (int c = 1; c < 0x100; c++) {
        char name[32];
        snprintf(name, sizeof(name), "byte 0x%02X", c);
        expect(name, status_text_is_mark((char)c), c == 0x11 || c == 0x12);
    }
}

// The pieces of `text` as the walk hands them out, "^" for the high's mark and "v" for the low's,
// runs in brackets, into `out`.
static void pieces(const char *text, size_t cap, char *out, size_t out_cap) {
    char run[32];
    size_t at = 0;
    int mark;
    out[0] = '\0';
    while ((mark = status_text_piece(text, &at, run, cap)) >= 0) {
        size_t n = strlen(out);
        if (mark == STATUS_TEXT_MARK_HIGH) { snprintf(out + n, out_cap - n, "^"); }
        else if (mark == STATUS_TEXT_MARK_LOW) { snprintf(out + n, out_cap - n, "v"); }
        else { snprintf(out + n, out_cap - n, "[%s]", run); }
    }
}

static void walk(void) {
    char got[96];
    pieces(HI "21|" LO "12", 32, got, sizeof(got));
    expect_str("a pair", got, "^[21|]v[12]");
    pieces(HI "21\xC2\xB0 | " LO "12\xC2\xB0", 32, got, sizeof(got));
    expect_str("spaced, with degrees", got, "^[21\xC2\xB0 | ]v[12\xC2\xB0]");
    pieces("\xC2\xBB" HI "-5" LO "-12", 32, got, sizeof(got));
    expect_str("tomorrow's, no separator", got, "[\xC2\xBB]^[-5]v[-12]");
    pieces(HI LO, 32, got, sizeof(got));
    expect_str("two marks", got, "^v");
    pieces("Frankfurt a. M.", 32, got, sizeof(got));
    expect_str("no mark: the whole text, one run", got, "[Frankfurt a. M.]");
    pieces("", 32, got, sizeof(got));
    expect_str("nothing", got, "");
    // A run longer than the buffer is cut to it, and the walk still goes on past it.
    pieces(HI "123456" LO "7", 4, got, sizeof(got));
    expect_str("a run cut to the buffer", got, "^[123]v[7]");
}

// A triangle's pixels in its own box ('#' inked), its rows joined by '/', drawn from the row
// helpers the way status_row.c fill_mark draws it.
static const char *art(int content_h, bool up) {
    static char out[160];
    char grid[8][16];
    const int h = status_mark_h(content_h);
    const int w = status_mark_w(content_h);
    memset(grid, '.', sizeof(grid));
    for (int k = 0; k < h; k++) {
        for (int c = 0; c < status_mark_row_w(k); c++) {
            grid[status_mark_row_y(content_h, up, k)][status_mark_row_x(content_h, k) + c] = '#';
        }
    }
    size_t n = 0;
    for (int r = 0; r < h; r++) {
        if (r) { out[n++] = '/'; }
        memcpy(out + n, grid[r], (size_t)w);
        n += (size_t)w;
    }
    out[n] = '\0';
    return out;
}

// The triangles at Gothic 18 (the full tier's rows) and Gothic 24 (the top strip, and the compact
// and none tiers' rows): their rows, columns, advance and seat, each inside the digits' cap box.
// LOCKSTEP: test/page/layout/watch-text.test.js holds the settings page's triangles to the same
// numbers and pixels.
static void geometry(void) {
    struct { int content_h, h, w, advance, top_up, top_down; } sizes[] = {
        { 18, 4, 7, 9, 10, 11 },
        { 24, 5, 9, 11, 14, 15 },
    };
    for (size_t i = 0; i < sizeof(sizes) / sizeof(sizes[0]); i++) {
        const int ch = sizes[i].content_h;
        char name[64];
        snprintf(name, sizeof(name), "Gothic %d rows", ch);
        expect(name, status_mark_h(ch), sizes[i].h);
        snprintf(name, sizeof(name), "Gothic %d columns", ch);
        expect(name, status_mark_w(ch), sizes[i].w);
        snprintf(name, sizeof(name), "Gothic %d advance", ch);
        expect(name, status_mark_advance(ch), sizes[i].advance);
        snprintf(name, sizeof(name), "Gothic %d top, up", ch);
        expect(name, status_mark_top(ch, true), sizes[i].top_up);
        snprintf(name, sizeof(name), "Gothic %d top, down", ch);
        expect(name, status_mark_top(ch, false), sizes[i].top_down);
        for (int up = 0; up <= 1; up++) {
            const int top = status_mark_top(ch, up);
            snprintf(name, sizeof(name), "Gothic %d %s: inside the cap box", ch, up ? "up" : "down");
            expect(name, top >= status_ink_top(ch)
                   && top + status_mark_h(ch) <= status_ink_top(ch) + status_cap_h(ch), 1);
        }
    }
    // The pixels, as status_row.c fill_mark fills them row by row from the tip.
    expect_str("Gothic 18, up", art(18, true), "...#.../..###../.#####./#######");
    expect_str("Gothic 18, down", art(18, false), "#######/.#####./..###../...#...");
    expect_str("Gothic 24, up", art(24, true),
               "....#..../...###.../..#####../.#######./#########");
    expect_str("Gothic 24, down", art(24, false),
               "#########/.#######./..#####../...###.../....#....");
}

// status_row.c marked_piece over a fake font, 7 px a code point (as Gothic 18's digits advance):
// a run measures its code points, a mark its advance at `content_h`. With a `room` (>= 0) it
// draws as the row does, by status_marked_piece_fit: each piece drawn is noted in `drawn` with
// its pen, "^12 " for the high's triangle at 12, "[21|]0 " for a run at 0, and a run cut short as
// "cut[21]9", which ends the walk, as does a piece the row draws none of.
typedef struct {
    int content_h;
    int room;          // -1: measure only
    int measures;      // how many runs were measured
    char drawn[128];
} FakeRow;

static int fake_piece(void *ctx, int mark, const char *run, int x) {
    FakeRow *t = ctx;
    int w;
    if (mark) {
        w = status_mark_advance(t->content_h);
    } else {
        int cps = 0;
        for (const unsigned char *p = (const unsigned char *)run; *p; p++) {
            if ((*p & 0xC0) != 0x80) { cps++; }
        }
        w = cps * 7;
        t->measures++;
    }
    if (t->room < 0) { return w; }
    const StatusPieceFit fit = status_marked_piece_fit(mark, run, w, t->room - x,
                                                       status_mark_advance(t->content_h));
    size_t n = strlen(t->drawn);
    if (fit == STATUS_PIECE_END) { return -1; }
    if (fit == STATUS_PIECE_CUT) {
        snprintf(t->drawn + n, sizeof(t->drawn) - n, "cut[%s]%d", run, x);
        return -1;
    }
    if (mark) {
        snprintf(t->drawn + n, sizeof(t->drawn) - n, "%s%d ",
                 mark == STATUS_TEXT_MARK_HIGH ? "^" : "v", x);
    } else {
        snprintf(t->drawn + n, sizeof(t->drawn) - n, "[%s]%d ", run, x);
    }
    return w;
}

static FakeRow s_row;

// The width the row measures `text` at (no room: it measures only).
static int width(const char *text, int content_h) {
    char run[32];
    memset(&s_row, 0, sizeof(s_row));
    s_row.content_h = content_h;
    s_row.room = -1;
    return status_marked_walk(text, run, sizeof(run), fake_piece, &s_row);
}

// What the row draws of `text` in `room` px, as fake_piece notes it, walked as status_row.c
// draw_slot_text walks it.
static const char *drawn(const char *text, int content_h, int room) {
    char run[32];
    memset(&s_row, 0, sizeof(s_row));
    s_row.content_h = content_h;
    s_row.room = room;
    status_marked_walk(text, run, sizeof(run), fake_piece, &s_row);
    return s_row.drawn;
}

static void widths(void) {
    // "21|" and "12" are 3 and 2 code points; each mark its triangle and a pad each side.
    expect("a pair at Gothic 18", width(HI "21|" LO "12", 18), 9 + 21 + 9 + 14);
    expect("its runs, measured once each", s_row.measures, 2);
    expect("a pair at Gothic 24", width(HI "21|" LO "12", 24), 11 + 21 + 11 + 14);
    expect("spaced, with degrees", width(HI "21\xC2\xB0 | " LO "12\xC2\xB0", 18), 9 + 42 + 9 + 21);
    expect("tomorrow's", width("\xC2\xBB" HI "-5" LO "-12", 18), 7 + 9 + 14 + 9 + 21);
    expect("marks alone", width(HI LO, 18), 18);
    expect("their runs: none", s_row.measures, 0);
    // A text without marks would be one run, measured whole in one call; the row never walks one
    // (status_text_has_mark), and measures and draws it as before.
    expect("no mark", width("Frankfurt", 18), 63);
    expect("no mark: one measure", s_row.measures, 1);
    expect("nothing", width("", 18), 0);
}

// HIGH_ALONE_VECTORS: Today's high and low's texts and their high alone, one row per text: the
// text; its high alone, the bytes status_text_high_len counts ("" for none); and the short form it
// brings, status_text_high_alt's ("" for none). test/status-bars/domain/status-pair.test.js
// parses this table and runs status-pair.js highAlone and highAloneForm over it: keep one row per
// line, in this shape, each string plain UTF-8 between the marks' HI and LO.
static const char *const HIGH_ALONE_VECTORS[][3] = {
    { HI "21|" LO "12", HI "21", HI "21" },
    { HI "-5|" LO "-12", HI "-5", HI "-5" },
    { HI "-12" LO "-20", HI "-12", HI "-12" },
    { HI "21° | " LO "12°", HI "21°", HI "21°" },
    { HI "21(" LO "12)", HI "21", HI "21" },
    // A middle dot starts with the degree's first byte, and stays out.
    { HI "21·" LO "12", HI "21", HI "21" },
    { HI "21-" LO "12", HI "21", HI "21" },
    // A custom separator that starts with a digit reads as part of the high, as in the pair.
    { HI "211" LO "12", HI "211", HI "211" },
    { "»" HI "8|" LO "2", "»" HI "8", "»" HI "8" },
    // Tomorrow's, spaced, with degrees: the longest, STATUS_TEXT_HIGH_MAX bytes.
    { "»" HI "-12° | " LO "-20°", "»" HI "-12°", "»" HI "-12°" },
    // A byte longer: no short form.
    { "»" HI "-12345" LO "1", "»" HI "-12345", "" },
    // The high alone already, with its degree or without: no short form.
    { HI "21", HI "21", "" },
    { HI "21°", HI "21°", "" },
    { "12" LO, "", "" },
    { "Frankfurt", "", "" },
    { "", "", "" },
};

// The high alone: the next-day mark, the high's mark, its value and its degree, never the
// separator, its spaces or the low; and the short form it makes, where it is shorter than the
// text and fits the slot's short form (status_row_slot.h STATUS_ROW_ALT_MAX).
static void high_alone(void) {
    const size_t rows = sizeof(HIGH_ALONE_VECTORS) / sizeof(HIGH_ALONE_VECTORS[0]);
    size_t longest = 0;
    for (size_t r = 0; r < rows; r++) {
        const char *text = HIGH_ALONE_VECTORS[r][0];
        const char *form = HIGH_ALONE_VECTORS[r][2];
        char name[64];
        char got[32];
        const size_t n = status_text_high_len(text);
        snprintf(name, sizeof(name), "row %u: its high alone", (unsigned)r);
        expect(name, n < sizeof(got), 1);
        if (n >= sizeof(got)) { continue; }
        memcpy(got, text, n);
        got[n] = '\0';
        expect_str(name, got, HIGH_ALONE_VECTORS[r][1]);
        char alt[STATUS_TEXT_HIGH_MAX + 1] = "x";
        const bool brought = status_text_high_alt(text, alt, sizeof(alt));
        snprintf(name, sizeof(name), "row %u: its short form", (unsigned)r);
        expect_str(name, brought ? alt : "", form);
        if (!brought) {
            snprintf(name, sizeof(name), "row %u: none, the short form left as it was", (unsigned)r);
            expect_str(name, alt, "x");
        }
        if (strlen(form) > longest) { longest = strlen(form); }
    }
    expect("the table has its rows", rows >= 12, 1);
    expect("the longest fills the short form's room", (long)longest, STATUS_TEXT_HIGH_MAX);
}

// The short form each slot brings and its own bit, as status_row.c resolve_slot settles them
// (status_slot_swap_form): what a slot brought stays; a text slot that brought none brings its
// high alone where its text is Today's high and low; the date and a text with a mark take theirs
// only where their own text is cut, any other slot's comes in to make room beside it.
// scripts/check-row-swap-lockstep.js holds the settings page's copy to the same answers.
static void swap_forms(void) {
    static const struct {
        const char *name;
        uint8_t kind;
        const char *text;
        const char *brought;
        const char *alt;
        bool own;
    } CASES[] = {
        { "a city: none", SLOT_TEXT, "Berlin", "", "", false },
        { "a condition: its short form, which gives way", SLOT_TEXT, "Partly cloudy", "P.cldy", "P.cldy", false },
        { "the date: its shorter format, its own", SLOT_LIVE_DATE, "Sep 2026", "Sep", "Sep", true },
        { "the date with none shorter", SLOT_LIVE_DATE, "Sep", "", "", true },
        { "the pair: its high alone, its own", SLOT_TEXT, HI "21° | " LO "11°", "", HI "21°", true },
        { "tomorrow's, the longest", SLOT_TEXT, "»" HI "-12° | " LO "-20°", "", "»" HI "-12°", true },
        { "a high too long: none", SLOT_TEXT, "»" HI "-12345" LO "1", "", "", true },
        { "the high alone already: none", SLOT_TEXT, HI "21°", "", "", true },
        { "a short form brought stays", SLOT_TEXT, HI "21|" LO "11", "P.cldy", "P.cldy", true },
        { "not a text slot: no high alone", SLOT_PLUGIN_TEXT, HI "21|" LO "11", "", "", true },
        { "a live reading: none", SLOT_LIVE_STEPS, "6.2k", "", "", false },
    };
    for (size_t c = 0; c < sizeof(CASES) / sizeof(CASES[0]); c++) {
        char alt[STATUS_TEXT_HIGH_MAX + 1];
        char name[96];
        snprintf(alt, sizeof(alt), "%s", CASES[c].brought);
        const bool own = status_slot_swap_form(CASES[c].kind, CASES[c].text, alt, sizeof(alt));
        snprintf(name, sizeof(name), "%s: its short form", CASES[c].name);
        expect_str(name, alt, CASES[c].alt);
        snprintf(name, sizeof(name), "%s: its own bit", CASES[c].name);
        expect(name, own, CASES[c].own);
    }
}

// A bar's slots as status_row.c resolve_slot settles them (status_slot_swap_form): slot i of
// `kind` showing `text`, which brought `brought` (""), gets its short form's width in the fake
// font at Gothic 18 into alt_w[i] (-1 for none), and its own bit into `*own`.
static void settle(int i, uint8_t kind, const char *text, const char *brought, int16_t alt_w[3],
                   uint8_t *own) {
    char alt[STATUS_TEXT_HIGH_MAX + 1];
    snprintf(alt, sizeof(alt), "%s", brought);
    if (status_slot_swap_form(kind, text, alt, sizeof(alt))) { *own |= (uint8_t)(1u << i); }
    alt_w[i] = alt[0] != '\0' ? (int16_t)width(alt, 18) : -1;
}

// A bar whose slots bring no short form but slot i, Today's high and low's `text`, settled as
// status_row.c resolve_slot settles it: its short form's width into alt_w (-1 for the others), and
// the bar's own bits returned.
static uint8_t pair_at(int i, const char *text, int16_t alt_w[3]) {
    uint8_t own = 0;
    alt_w[0] = alt_w[1] = alt_w[2] = -1;
    settle(i, SLOT_TEXT, text, "", alt_w, &own);
    return own;
}

// PIECE_FIT_VECTORS: what the row does with a piece of a marked text (status_marked_piece_fit),
// one row per case: the piece's mark (0 for a run of text), its run (plain UTF-8; a mark's is the
// run the walk's buffer still holds, which it never reads), its width, the room left, a mark's
// advance, and what the row does with it. test/page/layout/watch-text.test.js parses this table
// and runs watch-text.js pieceFit over it: keep one row per line, in this shape.
static const struct {
    int mark;
    const char *run;
    int w;
    int left;
    int mark_w;
    StatusPieceFit fit;
} PIECE_FIT_VECTORS[] = {
    { 0, "21|", 21, 21, 9, STATUS_PIECE_DRAW },
    { 0, "21|", 21, 20, 9, STATUS_PIECE_CUT },
    { 0, "21|", 21, 0, 9, STATUS_PIECE_CUT },
    { 0, "-12°", 28, 40, 9, STATUS_PIECE_DRAW },
    { STATUS_TEXT_MARK_HIGH, "", 9, 9, 9, STATUS_PIECE_DRAW },
    { STATUS_TEXT_MARK_HIGH, "", 9, 8, 9, STATUS_PIECE_END },
    { STATUS_TEXT_MARK_HIGH, "", 9, 0, 9, STATUS_PIECE_END },
    { STATUS_TEXT_MARK_LOW, "", 11, 11, 11, STATUS_PIECE_DRAW },
    { STATUS_TEXT_MARK_LOW, "", 11, 10, 11, STATUS_PIECE_END },
    { 0, "»", 7, 16, 9, STATUS_PIECE_DRAW },
    { 0, "»", 7, 15, 9, STATUS_PIECE_END },
    { 0, "»", 7, 7, 9, STATUS_PIECE_END },
    { 0, "»", 9, 20, 11, STATUS_PIECE_DRAW },
    { 0, "»", 9, 19, 11, STATUS_PIECE_END },
    { 0, "»8", 14, 16, 9, STATUS_PIECE_DRAW },
    { 0, "»8", 14, 13, 9, STATUS_PIECE_CUT },
    { 0, "»»", 14, 13, 9, STATUS_PIECE_CUT },
    { 0, "«", 7, 6, 9, STATUS_PIECE_CUT },
    { STATUS_TEXT_MARK_HIGH, "»", 9, 9, 9, STATUS_PIECE_DRAW },
    { STATUS_TEXT_MARK_HIGH, "»", 9, 8, 9, STATUS_PIECE_END },
};

// Each row's piece as the row does it: drawn, cut or ending the text, a triangle never cut and
// tomorrow's mark drawn only with room for the high's triangle after it.
static void piece_fit(void) {
    const size_t rows = sizeof(PIECE_FIT_VECTORS) / sizeof(PIECE_FIT_VECTORS[0]);
    for (size_t r = 0; r < rows; r++) {
        char name[64];
        snprintf(name, sizeof(name), "piece fit row %u", (unsigned)r);
        expect(name, status_marked_piece_fit(PIECE_FIT_VECTORS[r].mark, PIECE_FIT_VECTORS[r].run,
                                             PIECE_FIT_VECTORS[r].w, PIECE_FIT_VECTORS[r].left,
                                             PIECE_FIT_VECTORS[r].mark_w),
               PIECE_FIT_VECTORS[r].fit);
    }
    expect("the piece fit table has its rows", rows >= 16, 1);
}

// Each piece at the pen the widths before it leave, and where the room ends, the piece past it
// ends the text: a run cut short, never a triangle cut or a lone '»'. A pair too wide for its room
// never gets here: the row swapped its high alone in before it laid the bar out (in_a_row).
static void drawing(void) {
    expect_str("the whole pair", drawn(HI "21|" LO "12", 18, 53), "^0 [21|]9 v30 [12]39 ");
    expect_str("at Gothic 24", drawn(HI "21|" LO "12", 24, 57), "^0 [21|]11 v32 [12]43 ");
    expect_str("tomorrow's", drawn("\xC2\xBB" HI "-5" LO "-12", 18, 60),
               "[\xC2\xBB]0 ^7 [-5]16 v30 [-12]39 ");
    expect_str("the high alone", drawn(HI "21", 18, 23), "^0 [21]9 ");
    expect_str("narrower than the high: cut", drawn(HI "21", 18, 22), "^0 cut[21]9");
    expect_str("the low's triangle past the room: the pair ends before it",
               drawn(HI "21|" LO "12", 18, 38), "^0 [21|]9 ");
    expect_str("no room for the high's triangle: nothing", drawn(HI "21", 18, 8), "");
    expect_str("no room", drawn(HI "21", 18, 0), "");
    expect_str("tomorrow's mark with its triangle", drawn("\xC2\xBB" HI "8", 18, 16),
               "[\xC2\xBB]0 ^7 cut[8]16");
    expect_str("tomorrow's mark without room for its triangle: never a lone mark",
               drawn("\xC2\xBB" HI "8", 18, 15), "");
    expect_str("room for the mark alone", drawn("\xC2\xBB" HI "8", 18, 7), "");
    expect_str("a text without the high's mark", drawn("12" LO, 18, 10), "cut[12]0");
}

// Slot i's place, one number to compare: shown, text shown, its group's left edge, its text width.
static long place_key(const StatusSlotPlace *p) {
    return p->visible * 1000000L + p->text_visible * 100000L + p->icon_x * 1000L + p->text_w;
}

static void expect_places(const char *name, const StatusSlotPlace got[3],
                          const StatusSlotPlace want[3]) {
    for (int i = 0; i < 3; i++) {
        char label[96];
        snprintf(label, sizeof(label), "%s: slot %d", name, i);
        expect(label, place_key(&got[i]), place_key(&want[i]));
    }
}

// status_row_swap_short_forms for slots that bring no steps: the date's and the condition's short
// forms, and Today's high and low's high alone where its text has no step to take.
static uint8_t swap(int16_t content_w, StatusSlotMeasure m[3], const int16_t alt_w[3], uint8_t own,
                    StatusSlotPlace p[3]) {
    const int16_t none[3][STATUS_ROW_STEPS] = { { -1, -1 }, { -1, -1 }, { -1, -1 } };
    uint8_t took[3];
    return status_row_swap_short_forms(content_w, m, alt_w, own, p, none, took);
}

// The high alone the pair brings as its short form (status_text_high_alt) in a row, the slot
// settled as status_row.c resolve_slot settles it (status_slot_swap_form: settle): it has the
// `own` bit, as the date's, so status_row_swap_short_forms swaps it in only where the pair's own
// text is cut, and lays the row out again around it. Its place is as wide as the high alone,
// centred in the middle or against the margin at an edge, with no blank after it for a box or a
// countdown to span. The fake font as above, at Gothic 18.
static void in_a_row(void) {
    const int16_t pair = (int16_t)width(HI "21|" LO "12", 18);
    const int16_t high = (int16_t)width(HI "21", 18);
    StatusSlotPlace p[3];
    StatusSlotPlace want[3];

    // In the middle, between two edges that leave it 60 px of its pair's 66: its high alone,
    // centred on the row.
    StatusSlotMeasure mid[3] = { { true, 10, 20, 0 }, { true, 10, pair, 0 }, { true, 10, 20, 0 } };
    status_row_layout(138, mid, p);
    expect("the middle pair: cut in the plain row", p[1].text_w < pair, 1);
    int16_t mid_alt[3];
    const uint8_t mid_own = pair_at(1, HI "21|" LO "12", mid_alt);
    expect("the middle pair: its short form, the high alone", mid_alt[1], high);
    expect("the middle pair: its own bit", mid_own, 2);
    expect("the middle pair: its high alone swaps in",
           swap(138, mid, mid_alt, mid_own, p), 2);
    StatusSlotMeasure mid_again[3] = { { true, 10, 20, 0 }, { true, 10, high, 0 },
                                       { true, 10, 20, 0 } };
    status_row_layout(138, mid_again, want);
    expect_places("the middle: laid out again around it", p, want);
    expect("the middle: its text as wide as the high alone", p[1].text_w, high);
    expect("the middle: centred", p[1].icon_x, (138 - status_group_w(10, high, 0)) / 2);

    // At the right edge, its own text cut beside a wider left edge: its high alone, against the
    // margin.
    StatusSlotMeasure right[3] = { { true, 10, 90, 0 }, { false, 0, 0, 0 }, { true, 10, pair, 0 } };
    status_row_layout(120, right, p);
    expect("the right pair: cut in the plain row", p[2].text_w < pair, 1);
    int16_t right_alt[3];
    const uint8_t right_own = pair_at(2, HI "21|" LO "12", right_alt);
    expect("the right pair: its high alone swaps in",
           swap(120, right, right_alt, right_own, p), 4);
    expect("the right: its text as wide as the high alone", p[2].text_w, high);
    expect("the right: against the margin", p[2].icon_x + status_group_w(10, high, 0), 120);

    // At the left edge beside a middle that is cut, its own text whole: it keeps its low, as the
    // date keeps its name.
    StatusSlotMeasure left[3] = { { true, 10, pair, 0 }, { true, 0, 90, 0 }, { false, 0, 0, 0 } };
    int16_t left_alt[3];
    const uint8_t left_own = pair_at(0, HI "21|" LO "12", left_alt);
    expect("the left pair, its own text whole: it keeps it",
           swap(138, left, left_alt, left_own, p), 0);
    expect("the left: the whole pair", p[0].text_w, pair);
    expect("the left: the middle cut beside it", p[1].text_w < 90, 1);
    // A weather condition there gives way instead, its own text whole: its short form, which has
    // no `own` bit, makes room for the middle.
    StatusSlotMeasure cond[3] = { { true, 10, (int16_t)width("Showers", 18), 0 }, { true, 0, 90, 0 },
                                  { false, 0, 0, 0 } };
    int16_t cond_alt[3] = { -1, -1, -1 };
    uint8_t cond_own = 0;
    settle(0, SLOT_TEXT, "Showers", "Shwr", cond_alt, &cond_own);
    expect("a condition: no own bit", cond_own, 0);
    expect("a condition beside the cut middle gives way",
           swap(138, cond, cond_alt, cond_own, p), 1);
}

// Today's high and low's steps in a row (status_short_text.h status_short_step, which status_row.c
// swap_in_short_forms measures it with): where the bar cuts the pair, at its turn it tries each,
// widest first, the row laid out again for each, and takes the first its room holds, its high alone
// only where its room holds neither, so it shows the widest of its family its room holds. A pair
// whose room another slot's short form makes keeps its text whole. The fake font as above, at
// Gothic 18: the spaced pair with its units is 81 px, without its spaces 67, without the low's
// unit too 60, and its high alone 30.
static void steps_in_a_row(void) {
    static const char PAIR[] = HI "21° | " LO "11°";
    char text[32];
    snprintf(text, sizeof(text), "%s", PAIR);
    const int16_t pair = (int16_t)width(text, 18);
    const int16_t high = (int16_t)width(HI "21°", 18);
    int16_t steps[3][STATUS_ROW_STEPS] = { { -1, -1 }, { -1, -1 }, { -1, -1 } };
    int t = 0;
    for (int k = 0; k < STATUS_ROW_STEPS
            && status_short_step(SLOT_TEXT, STATUS_ICON_TEMP, text, &t); k++) {
        steps[1][k] = (int16_t)width(text, 18);
    }
    expect("the pair", pair, 81);
    expect("without its spaces", steps[1][0], 67);
    expect("without the low's unit too", steps[1][1], 60);
    expect("its high alone", high, 30);
    int16_t alt[3];
    const uint8_t own = pair_at(1, PAIR, alt);
    expect("its short form, the high alone", alt[1], high);
    StatusSlotPlace p[3];
    StatusSlotPlace want[3];
    uint8_t took[3];

    // In the middle between two edges that leave its text `room` px (content_w - 91: the edges'
    // groups, 33 px each, the gap to each, and its own icon and gap).
    static const struct { const char *name; int room; uint8_t took; uint8_t swapped; } MID[] = {
        { "room for the pair: whole", 81, 0, 0 },
        { "room for its first step", 70, 1, 0 },
        { "room for its second step", 62, 2, 0 },
        { "room for its second step, just", 60, 2, 0 },
        { "room for neither: its high alone", 59, 0, 2 },
    };
    for (size_t c = 0; c < sizeof(MID) / sizeof(MID[0]); c++) {
        const int16_t cw = (int16_t)(91 + MID[c].room);
        StatusSlotMeasure m[3] = { { true, 10, 20, 0 }, { true, 10, pair, 0 }, { true, 10, 20, 0 } };
        char name[96];
        status_row_layout(cw, m, p);
        snprintf(name, sizeof(name), "%s: the room", MID[c].name);
        expect(name, p[1].text_w, MID[c].room < pair ? MID[c].room : pair);
        const uint8_t swapped = status_row_swap_short_forms(cw, m, alt, own, p, steps, took);
        snprintf(name, sizeof(name), "%s: swapped", MID[c].name);
        expect(name, swapped, MID[c].swapped);
        snprintf(name, sizeof(name), "%s: the step taken", MID[c].name);
        expect(name, took[1], MID[c].took);
        const int16_t shown = MID[c].swapped ? high
            : MID[c].took ? steps[1][MID[c].took - 1] : pair;
        snprintf(name, sizeof(name), "%s: its measure", MID[c].name);
        expect(name, m[1].text_w, shown);
        StatusSlotMeasure again[3] = { { true, 10, 20, 0 }, { true, 10, shown, 0 },
                                       { true, 10, 20, 0 } };
        status_row_layout(cw, again, want);
        snprintf(name, sizeof(name), "%s: laid out again around it", MID[c].name);
        expect_places(name, p, want);
        snprintf(name, sizeof(name), "%s: whole", MID[c].name);
        expect(name, p[1].text_w, shown);
    }

    // At the right edge, beside a wider left edge that brought no short form: the two share the
    // row, and the pair's room holds its second step.
    int16_t right_alt[3];
    const uint8_t right_own = pair_at(2, PAIR, right_alt);
    int16_t right_steps[3][STATUS_ROW_STEPS] = { { -1, -1 }, { -1, -1 },
                                                 { steps[1][0], steps[1][1] } };
    StatusSlotMeasure right[3] = { { true, 10, 90, 0 }, { false, 0, 0, 0 }, { true, 10, pair, 0 } };
    expect("the right pair: no swap", status_row_swap_short_forms(156, right, right_alt, right_own,
                                                                   p, right_steps, took), 0);
    expect("the right pair: its second step", took[2], 2);
    expect("the right: whole", p[2].text_w, steps[1][1]);
    expect("the right: against the margin", p[2].icon_x + status_group_w(10, steps[1][1], 0), 156);

    // Beside a wider weather condition at the left edge, which gives way first: its short form
    // makes the pair's room, and the pair keeps its text whole.
    int16_t cond_alt[3];
    uint8_t cond_own = pair_at(2, PAIR, cond_alt);
    settle(0, SLOT_TEXT, "Partly cloudy", "P.cldy", cond_alt, &cond_own);
    StatusSlotMeasure cond[3] = { { true, 10, (int16_t)width("Partly cloudy", 18), 0 },
                                  { false, 0, 0, 0 }, { true, 10, pair, 0 } };
    expect("beside a condition: it gives way", status_row_swap_short_forms(156, cond, cond_alt,
                                                                           cond_own, p, right_steps,
                                                                           took), 1);
    expect("beside a condition: no step taken", took[2], 0);
    expect("beside a condition: the whole pair", p[2].text_w, pair);
}

int main(void) {
    which_texts();
    walk();
    geometry();
    widths();
    high_alone();
    swap_forms();
    piece_fit();
    drawing();
    in_a_row();
    steps_in_a_row();
    if (s_failures) {
        printf("%d status_text_marks failure(s)\n", s_failures);
        return 1;
    }
    printf("status_text_marks: all passed\n");
    return 0;
}
