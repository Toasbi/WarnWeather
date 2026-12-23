#pragma once

#include <pebble.h>

void time_layer_create(Layer* parent_layer, GRect frame);

Layer *time_layer_get_root(void);

void time_layer_tick();

void time_layer_refresh();

#if defined(PBL_ROUND)
// round: whether the view on screen draws the clock's larger digits (MainLayout.clock_large). Set it
// before the refresh that follows a change of view.
void time_layer_set_large(bool large);
#endif

void time_layer_destroy();