#pragma once
// The circle of a round screen (PBL_ROUND, the SDK's own macro; the Pebble Round 2, gabbro, is the
// one such watch built): how wide the screen is at a row. Integer math and no SDK, so the round
// layout engine (windows/layout_round.c), the layers and the host tests share it. A row is a pixel
// row counted from the screen's top; `d` is the screen's diameter in px (260 on the Round 2).
// Mirrored by src/pkjs/layout/domain/round-screen.js.
#include <stdbool.h>

// floor(sqrt(v)) for 0 <= v < 2^20.
static inline int round_isqrt(int v) {
    int root = 0;
    for (int bit = 1 << 9; bit > 0; bit >>= 1) {
        const int next = root | bit;
        if (next * next <= v) { root = next; }
    }
    return root;
}

// The columns the circle takes of row `y` at either end: the row's first column whole on screen, so
// d - 2 * inset columns are (the screen lights the one beside it too where its middle is inside the
// circle). Measured at the row's middle; a row off the screen is all inset.
static inline int round_inset(int d, int y) {
    const int off = 2 * y + 1 - d;   // the row's middle from the screen's, in half px
    if (off <= -d || off >= d) { return d / 2; }
    return (d - round_isqrt(d * d - off * off) + 1) / 2;
}

// The inset that keeps a box on screen from row `y0` to row `y1`: the wider of its two ends', as
// the circle narrows to both.
static inline int round_inset_box(int d, int y0, int y1) {
    const int a = round_inset(d, y0);
    const int b = round_inset(d, y1);
    return a > b ? a : b;
}

// The first row from the top at least `w` columns wide; as many rows from the bottom are.
static inline int round_first_row(int d, int w) {
    return (d - round_isqrt(d * d - w * w)) / 2;
}

// Whether the clock's AM/PM label stands on the digits' last rows rather than their first: on the
// edge nearer the screen's middle, where the circle leaves it more columns. The digits' `ink_h`
// rows start at row `ink_top`.
static inline bool round_label_low(int d, int ink_top, int ink_h) {
    return 2 * ink_top + ink_h < d;
}
