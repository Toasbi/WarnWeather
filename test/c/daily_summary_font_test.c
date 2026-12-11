// Host test for the font Daily summary prints in (layers/daily_summary_layer.h
// daily_summary_font_key, emery only; docs/adr/0015, daily_summary.h THE FONT): Gothic 24 at 3 days
// and at 5, bold with the screen's Bold values, the size daily_summary.h lays its rows out for
// (DAILY_FONT_H). 3.6.0 printed 5 days in Gothic 18; the owner, 11 Dec, after it shipped: "i dont
// like that the 5 day forecast has the smaller font size now". Built as emery is.
#include <stdio.h>
#include <string.h>

#include "c/layers/daily_summary_layer.h"

static int s_failures;

static void expect(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got %s want %s\n", name, got, want);
        s_failures++;
    }
}

// The size a key names: "RESOURCE_ID_GOTHIC_24_BOLD" is 24.
static int key_size(const char *key) {
    const char *at = strstr(key, "GOTHIC_");
    return at ? (at[7] - '0') * 10 + (at[8] - '0') : -1;
}

int main(void) {
    expect("regular", daily_summary_font_key(false), FONT_KEY_GOTHIC_24);
    expect("bold", daily_summary_font_key(true), FONT_KEY_GOTHIC_24_BOLD);
    // The rows are laid out for the font the band prints in: a line's cap and the rows over it
    // (status_metrics.h status_cap_h, status_ink_top) are Gothic 24's, 14 and 10.
    for (int bold = 0; bold <= 1; ++bold) {
        const char *key = daily_summary_font_key(bold);
        if (key_size(key) != DAILY_FONT_H || (strstr(key, "_BOLD") != NULL) != (bool) bold) {
            printf("FAIL%s: %s, rows for %d\n", bold ? " bold" : "", key, DAILY_FONT_H);
            s_failures++;
        }
    }
    if (DAILY_FONT_H != 24 || status_cap_h(DAILY_FONT_H) != 14 || status_ink_top(DAILY_FONT_H) != 10) {
        printf("FAIL the rows: font %d, cap %d, ink top %d\n", DAILY_FONT_H, status_cap_h(DAILY_FONT_H),
               status_ink_top(DAILY_FONT_H));
        s_failures++;
    }
    if (s_failures) {
        printf("daily_summary_font_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_font_test OK\n");
    return 0;
}
