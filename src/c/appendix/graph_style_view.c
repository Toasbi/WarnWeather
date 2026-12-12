// pebble.h first: the SDK build predefines _TIME_H_, so forecast_days.h takes localtime and
// strftime from it.
#include <pebble.h>
#include "graph_style_view.h"

#if defined(PBL_PLATFORM_EMERY)
// emery: the one watch with graph styles; on every other one this file compiles to nothing.
#include <string.h>
#include "forecast_days.h"
#include "persist.h"

bool graph_style_view_load(GraphStyleView *v, uint8_t k) {
    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    const int n = persist_get_graph_style(k, rec, sizeof(rec));
    const int len = graph_style_valid(rec, n) ? n : 0;
    if (k == v->k && len == v->len && memcmp(rec, v->rec, (size_t) len) == 0) { return false; }
    v->k = k;
    v->len = len;
    memcpy(v->rec, rec, (size_t) len);
    return true;
}

int graph_style_view_days(const GraphStyleView *v) {
    return v->len ? forecast_days_count(v->rec[GS_HOURS]) : 0;
}
#endif  // PBL_PLATFORM_EMERY
