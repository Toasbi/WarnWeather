#include "time_until.h"

// A mark's text (time_until.h): here once for its two callers, the Plugin value's slots
// (status_row.c, through time_until_expand) and the countdown alerts (countdown.c), rather than
// inlined into each.
void time_until_mark_text(char *out, const char *mark, size_t len, int32_t now_min,
                          int32_t today) {
    const int32_t at = time_until_digits(mark + 1, TIME_UNTIL_DIGITS);
    const int32_t lasts = len > 1 + TIME_UNTIL_DIGITS
        ? time_until_digits(mark + 1 + TIME_UNTIL_DIGITS, 2) : 1;
    if (at < 0 || lasts < 0) {
        strcpy(out, "--");
    } else if ((uint8_t)mark[0] == TIME_UNTIL_DAY_MARK) {
        time_until_day_text(out, at - today);
    } else {
        time_until_text(out, at - now_min, lasts > 0 ? lasts : 1);
    }
}
