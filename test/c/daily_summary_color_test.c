// Host test for the colour Daily summary prints a day's low and the '|' before it in
// (layers/daily_summary_layer.h daily_summary_low_color, emery only; docs/adr/0015): light grey on
// the dark theme, black on the light one (the owner, 11 Dec: "black it is then"), and the ink on the
// black-and-white themes. Built as emery is, a colour watch with the light polarity, over the
// theme's own accessors (appendix/theme.c), which read the theme from a fake config.
#include <stdio.h>

#include "c/layers/daily_summary_layer.h"

static int s_failures;
static Config s_config;

const Config *config_get(void) {
    return &s_config;
}

static void expect(const char *name, GColor got, GColor want) {
    if (got.argb != want.argb) {
        printf("FAIL %s: got 0x%02X want 0x%02X\n", name, got.argb, want.argb);
        s_failures++;
    }
}

int main(void) {
    // Config.theme: dark 0, light 1, bw 2, bw-light 3.
    s_config.theme = 0;
    expect("dark: light grey", daily_summary_low_color(), GColorLightGray);
    s_config.theme = 1;
    expect("light: black, where it was dark grey", daily_summary_low_color(), GColorBlack);
    expect("light: as dark as the ink", daily_summary_low_color(), theme_fg());
    s_config.theme = 2;
    expect("bw: the ink", daily_summary_low_color(), GColorWhite);
    s_config.theme = 3;
    expect("bw-light: the ink", daily_summary_low_color(), GColorBlack);
    if (s_failures) {
        printf("daily_summary_color_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_color_test OK\n");
    return 0;
}
