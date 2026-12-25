#pragma once
#include <stddef.h>
#include <stdint.h>

// Fold `len` bytes into a content signature: a status row's (seeded 5381 by the
// refresh), which status_row.c and status_on_demand.c fold into together, so a change in
// either is a change of the row; the overlay's text (loading_layer.c) and the health
// graph's numbers. One copy, in status_row.c: inlined, every call site carried the loop.
// The aplite twin keeps its own static copy (feature-frozen) and calls no other.
uint16_t sig_fold(uint16_t sig, const uint8_t *data, size_t len);
