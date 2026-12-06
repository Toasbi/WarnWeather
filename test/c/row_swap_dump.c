// Host dump for scripts/check-row-swap-lockstep.js: the watch's status row layout
// (status_row_layout.c status_row_layout) with the short forms the slots brought swapped in
// (status_row_swap_short_forms), over a sweep of three slots' measures and three row widths,
// so the settings page's copy (preview-watch.js swapShortForms) can be compared line by
// line. Built by scripts/test-c.sh as every watch has the rule and as emery has it
// (WW_HIGH_LOW), where Today's high and low brings steps to try before its short form. Line
// format:
//   "<content_w> <slot> <slot> <slot> <swapped> <place> <place> <place>"
// a slot "<icon_w>,<text_w>,<suffix_w>,<alt_w>,<own>" (alt_w -1: it brought no short form;
// own 1: it gives way only where its own text is cut, as the date does) or "-" when empty;
// <swapped> the slots that swapped, bit i for slot i; a place "<x>,<text_w>" for a slot that
// shows, x its group's left edge, or "-" for one that doesn't. Built as emery has it, a slot
// also carries its steps' text widths, ",<step_w>,<step_w>" (-1 past the last), and <swapped>
// is followed by the step each slot took, "<took>,<took>,<took>" (0 none).
#include <stdio.h>
#include "c/appendix/status_row_layout.h"

#define COUNT(a) ((int)(sizeof(a) / sizeof((a)[0])))

static const int16_t WIDTHS[] = { 64, 138, 196 };
static const int16_t ICONS[] = { 0, 10 };
static const int16_t TEXTS[] = { 0, 30, 90 };
static const int16_t SUFFIXES[] = { 0, 6 };
#if defined(WW_HIGH_LOW)
// The short form a slot brought: none, one, or one it takes only where its own text is cut;
// emery: that one after two steps or after one, as Today's high and low brings them.
static const int16_t ALTS[] = { -1, 20, 20, 20, 20 };
static const uint8_t OWNS[] = { 0, 0, 1, 1, 1 };
static const int16_t STEPS[][STATUS_ROW_STEPS] = {
    { -1, -1 }, { -1, -1 }, { -1, -1 }, { 80, 50 }, { 25, -1 },
};
#else
// The short form a slot brought: none, one, or one it takes only where its own text is cut.
static const int16_t ALTS[] = { -1, 20, 20 };
static const uint8_t OWNS[] = { 0, 0, 1 };
#endif
#define OPTIONS (1 + COUNT(ICONS) * COUNT(TEXTS) * COUNT(SUFFIXES) * COUNT(ALTS))

// Option `o` of a slot: 0 empty, else one of the measures above; `a` which short form.
static void option(int o, StatusSlotMeasure *m, int *a) {
    *m = (StatusSlotMeasure) { false, 0, 0, 0 };
    *a = 0;
    if (o == 0) { return; }
    o--;
    *a = o % COUNT(ALTS);
    o /= COUNT(ALTS);
    int s = o % COUNT(SUFFIXES);
    o /= COUNT(SUFFIXES);
    int t = o % COUNT(TEXTS);
    o /= COUNT(TEXTS);
    *m = (StatusSlotMeasure) { true, ICONS[o], TEXTS[t], SUFFIXES[s] };
}

int main(void) {
    for (int w = 0; w < COUNT(WIDTHS); w++) {
        for (int o = 0; o < OPTIONS * OPTIONS * OPTIONS; o++) {
            StatusSlotMeasure m[3];
            int a[3];
            option(o % OPTIONS, &m[0], &a[0]);
            option((o / OPTIONS) % OPTIONS, &m[1], &a[1]);
            option(o / (OPTIONS * OPTIONS), &m[2], &a[2]);
            int16_t alt[3];
            uint8_t owns = 0;
#if defined(WW_HIGH_LOW)
            int16_t steps[3][STATUS_ROW_STEPS];
#endif
            printf("%d", WIDTHS[w]);
            for (int k = 0; k < 3; k++) {
                alt[k] = ALTS[a[k]];
                owns |= (uint8_t)(OWNS[a[k]] << k);
#if defined(WW_HIGH_LOW)
                steps[k][0] = STEPS[a[k]][0];
                steps[k][1] = STEPS[a[k]][1];
#endif
                if (m[k].present) {
                    printf(" %d,%d,%d,%d,%u", m[k].icon_w, m[k].text_w, m[k].suffix_w, alt[k],
                           (unsigned)OWNS[a[k]]);
#if defined(WW_HIGH_LOW)
                    printf(",%d,%d", steps[k][0], steps[k][1]);
#endif
                } else {
                    printf(" -");
                }
            }
            // The plain layout first: the swap leaves it as it is when no slot brought a form.
            StatusSlotPlace p[3];
            status_row_layout(WIDTHS[w], m, p);
#if defined(WW_HIGH_LOW)
            uint8_t took[3];
            uint8_t swapped = status_row_swap_short_forms(WIDTHS[w], m, alt, owns, p, steps, took);
            printf(" %u %u,%u,%u", (unsigned)swapped, (unsigned)took[0], (unsigned)took[1],
                   (unsigned)took[2]);
#else
            uint8_t swapped = status_row_swap_short_forms(WIDTHS[w], m, alt, owns, p);
            printf(" %u", (unsigned)swapped);
#endif
            for (int k = 0; k < 3; k++) {
                if (p[k].visible) {
                    printf(" %d,%d", p[k].icon_x, p[k].text_w);
                } else {
                    printf(" -");
                }
            }
            printf("\n");
        }
    }
    return 0;
}
