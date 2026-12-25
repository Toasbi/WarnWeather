#include <string.h>

#include "persist_store.h"

#if !defined(PBL_PLATFORM_APLITE)
// What each key's first read found, while the arena has room: its bytes, that it is not
// stored, or that only the flash has its bytes (the arena had no room for them, or they are
// more than a record's length can say). Only this module calls the SDK's persist API, so
// every write and delete passes here and keeps the copy exact; a write the firmware refuses,
// or a read that fails, leaves the key to the flash. There is no eviction: once the arena is
// full, a key it never noted asks the flash each time.
#if defined(PBL_PLATFORM_EMERY)
// emery: the long span's trends, bars 4 to 6's lines, and the countdown entries, up to the
// 256 B a value can hold, which the bars read every second while one counts seconds.
typedef uint16_t StoreLen;
#define STORE_ARENA_BYTES 2560
#else
typedef uint8_t StoreLen;
#define STORE_ARENA_BYTES 1088
#endif
// Room for every value the face stores, each at its longest (test/c/persist_store_test.c
// every_value_at_its_longest_fits). The host test also builds a small arena, to fill it.
#if !defined(STORE_CACHE_BYTES)
#define STORE_CACHE_BYTES STORE_ARENA_BYTES
#endif

// On a record's key: the value is stored, its bytes only in flash. persist.c's keys are all
// below it.
#define STORE_IN_FLASH 0x80

// len 0: a key not stored, or, with STORE_IN_FLASH on its key, one whose bytes are only in
// flash.
typedef struct __attribute__((__packed__)) {
    uint8_t key;
    StoreLen len;
    uint8_t bytes[];
} StoreRecord;

static struct {
    uint16_t used;
    uint8_t arena[STORE_CACHE_BYTES];   // records, one after the other
} s_store;

static StoreRecord *record_at(uint16_t offset) {
    return (StoreRecord *) &s_store.arena[offset];
}

static StoreRecord *find(uint32_t key) {
    for (uint16_t at = 0; at < s_store.used; at += sizeof(StoreRecord) + record_at(at)->len) {
        if ((record_at(at)->key & ~STORE_IN_FLASH) == key) { return record_at(at); }
    }
    return NULL;
}

// Whether a new record of `len` bytes has room.
static bool fits(int len) {
    return len <= (StoreLen) ~0 && s_store.used + sizeof(StoreRecord) + len <= STORE_CACHE_BYTES;
}

// The store now holds `len` bytes of `data` for `key` (0: nothing; `data` NULL: bytes not
// to copy), or only the flash knows (len < 0). Returns the key's record, NULL when the
// arena keeps none.
static StoreRecord *note(uint32_t key, const void *data, int len) {
    StoreRecord *rec = find(key);
    if (rec) {
        uint8_t *const next = rec->bytes + rec->len;
        const size_t after = s_store.arena + s_store.used - next;
        s_store.used -= sizeof(StoreRecord) + rec->len;
        memmove(rec, next, after);
    }
    if (len < 0 || key >= STORE_IN_FLASH || !fits(0)) { return NULL; }
    const int copied = data && fits(len) ? len : 0;
    rec = record_at(s_store.used);
    rec->key = (uint8_t) (key | (len > copied ? STORE_IN_FLASH : 0));
    rec->len = (StoreLen) copied;
    if (copied) { memmove(rec->bytes, data, (size_t) copied); }   // a first read already sits there
    s_store.used += sizeof(StoreRecord) + copied;
    return rec;
}

// `key` as RAM holds it, filled on its first ask: its length with *val at its bytes, 0
// while it is not stored, -1 while it is stored and only the flash has its bytes, or -2
// when RAM knows nothing (a key past the flag, no room left to note one, or a length
// read that failed).
static int peek(uint32_t key, const uint8_t **val) {
    StoreRecord *rec = find(key);
    if (!rec && key < STORE_IN_FLASH && fits(0)) {
        const int len = persist_get_size(key);   // the one search: whether it is stored, how long
        if (len < 0 && len != E_DOES_NOT_EXIST) { return -2; }
        uint8_t *const tail = record_at(s_store.used)->bytes;   // read into its record's place
        const bool read = len > 0 && fits(len) && persist_read_data(key, tail, (size_t) len) == len;
        rec = note(key, read ? tail : NULL, len > 0 ? len : 0);
    }
    if (!rec) { return -2; }
    if (rec->key & STORE_IN_FLASH) { return -1; }
    *val = rec->bytes;
    return rec->len;
}

bool store_exists(uint32_t key) {
    const uint8_t *val;
    const int n = peek(key, &val);
    return n == -2 ? persist_exists(key) : n != 0;
}

int store_get_size(uint32_t key) {
    const uint8_t *val;
    const int n = peek(key, &val);
    if (n == 0) { return E_DOES_NOT_EXIST; }
    return n > 0 ? n : persist_get_size(key);
}

int store_read_data(uint32_t key, void *buffer, size_t size) {
    const uint8_t *val;
    const int n = peek(key, &val);
    if (n == 0) { return E_DOES_NOT_EXIST; }
    if (n < 0) { return persist_read_data(key, buffer, size); }
    const size_t copied = (size_t) n < size ? (size_t) n : size;
    memcpy(buffer, val, copied);
    return (int) copied;
}

// The firmware's reads of an int and a bool: 0 unless the stored value holds the whole
// type, else its first bytes.
int32_t store_read_int(uint32_t key) {
    int32_t value = 0;
    return store_read_data(key, &value, sizeof(value)) == (int) sizeof(value) ? value : 0;
}

bool store_read_bool(uint32_t key) {
    uint8_t byte = 0;
    store_read_data(key, &byte, 1);
    return byte != 0;
}

// The firmware stores the first `r` bytes it reports (0 deletes the key).
int store_write_data(uint32_t key, const void *data, size_t size) {
    const int r = persist_write_data(key, data, size);
    note(key, data, r);
    return r;
}

// An int or a bool goes in as its bytes: the firmware's persist_write_int and
// persist_write_bool store exactly what persist_write_data does with them, and report the
// same count (applib/persist.c: each is one settings_file_set).
status_t store_write_int(uint32_t key, int32_t value) {
    return store_write_data(key, &value, sizeof(value));
}

status_t store_write_bool(uint32_t key, bool value) {
    const uint8_t byte = value;
    return store_write_data(key, &byte, 1);
}

status_t store_delete(uint32_t key) {
    const status_t r = persist_delete(key);
    note(key, NULL, (r >= 0 || r == E_DOES_NOT_EXIST) ? 0 : -1);
    return r;
}

void store_cache_drop(void) {
    s_store.used = 0;
}
#else
// aplite forwards each call to the SDK (persist_store.h). Keep the translation unit
// non-empty so a -pedantic build never warns on an empty TU.
typedef int persist_store_forwards_only;
#endif  // !PBL_PLATFORM_APLITE
