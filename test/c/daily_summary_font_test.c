// Host test for the font Daily summary prints in (layers/daily_summary_layer.h
// daily_summary_font_key, emery only; docs/adr/0015, daily_summary.h THE FONT): Gothic 24 at 3
// days, Gothic 18 at 5 (the owner, 11 Dec: "make it a notch smaller"), bold with the screen's Bold
// values, whatever else the look holds, and always the size daily_look_font_h lays the rows out
// for. Built as emery is.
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

// The size a key names: "RESOURCE_ID_GOTHIC_18_BOLD" is 18.
static int key_size(const char *key) {
    const char *at = strstr(key, "GOTHIC_");
    return at ? (at[7] - '0') * 10 + (at[8] - '0') : -1;
}

int main(void) {
    expect("5 days", daily_summary_font_key(5 | DAILY_LOOK_ICONS, false), FONT_KEY_GOTHIC_18);
    expect("5 days bold", daily_summary_font_key(5 | DAILY_LOOK_ICONS, true), FONT_KEY_GOTHIC_18_BOLD);
    expect("3 days", daily_summary_font_key(3 | DAILY_LOOK_ICONS, false), FONT_KEY_GOTHIC_24);
    expect("3 days bold", daily_summary_font_key(3 | DAILY_LOOK_ICONS, true), FONT_KEY_GOTHIC_24_BOLD);
    // The fit's looks keep the days: the icon beside its high over its low, every high over its
    // low without the weekdays, the icons off, the gap.
    expect("5 days beside", daily_summary_font_key(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE,
                                                   true), FONT_KEY_GOTHIC_18_BOLD);
    expect("5 days stacked", daily_summary_font_key(5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, false),
           FONT_KEY_GOTHIC_18);
    expect("3 days stacked", daily_summary_font_key(3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, true),
           FONT_KEY_GOTHIC_24_BOLD);
    // Every look, bold or not: the font the rows are laid out for, its bold the screen's.
    for (int look = 0; look < 0x800; ++look) {
        for (int bold = 0; bold <= 1; ++bold) {
            const char *key = daily_summary_font_key((DailyLook) look, bold);
            if (key_size(key) != daily_look_font_h((DailyLook) look)
                || (strstr(key, "_BOLD") != NULL) != (bool) bold) {
                printf("FAIL look %d%s: %s, rows for %d\n", look, bold ? " bold" : "", key,
                       daily_look_font_h((DailyLook) look));
                s_failures++;
            }
        }
    }
    if (s_failures) {
        printf("daily_summary_font_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_font_test OK\n");
    return 0;
}
