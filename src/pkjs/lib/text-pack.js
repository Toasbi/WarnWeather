// src/pkjs/lib/text-pack.js — ES5. A text packed into fewer characters, each of which a URL carries
// as it is (pack), and the text back (unpack); and a packed text in letters and digits alone, for a
// text people pass on through chat apps (toLetters, fromLetters).
//
// The coder is LZ77's: the text becomes literals (a character as it is) and copies (so many
// characters from so far back), and a repeat (a copy from as far back as the last copy) costs a
// copy without its distance. A text that says the same things again and again (a list of presets,
// each holding the keys of the one before it and most of its values) packs to a tenth of its
// length or less. The tokens are written in bits (BITS below), six bits a character of base64url
// (A-Z a-z 0-9 - _), after the format's character '~': every character is one a URL carries as it
// is, and none is a quote or a backslash, so a packed text costs a URL, or the settings page's
// script literal (lib/script-literal.js), one character a character. pack is deterministic: its
// answer depends on the text alone (integers only, on every engine).
//
// BITS, most significant first:
//   gamma(n + 1)                       the text's length n
//   then, until n characters are out, one token after another:
//     0 c                              a literal: c in 7 bits where it is below 127, else 1111111
//                                      and c in 16 bits
//     1 0 gamma(len - 2) gamma(d) f    a copy of len (3 or more) characters from dist back:
//                                      d = ((dist - 1) >> FAR_BITS) + 1, f dist - 1's low FAR_BITS
//     1 1 gamma(len - 1)               a repeat: len (2 or more) characters from as far back as
//                                      the last copy
//   then the text's checksum in 24 bits (sumOf), and zero bits to the last character's end.
// gamma(v), for a v of 1 or more: as many zero bits as v has bits after its first one, then v.
//
// unpack throws on anything pack didn't write: a character outside the alphabet, a token that
// reaches before the text's start or past its end, a checksum that disagrees, a character left
// over. A packed text that doesn't read is a bug or a broken store (docs/adr/0005). It writes no
// more than the length its caller allows, so a crafted text can't make it write without end.
//
// LETTERS: the same bits five a character of a-z and 2-7 (base32's), without the format's
// character (toLetters). Chat apps rewrite '-', '_' and '~' (strikethrough, italics, a dash), never a
// letter or a digit. fromLetters gives the packed text back, whatever the letters' case and
// whatever blanks a paste put among them, and throws where pack's bits can't be read from them.
//
// Dual context: the settings page loads it as a plain script (scripts/build-config-page.js
// APP_FILES: window.TextPack), and PKJS requires it. No third-party code.
(function () {
    /** The format's character: what a packed text starts with. */
    var FORMAT = '~';
    var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    /** The letters' alphabet (LETTERS in the header): base32's, in lower case. */
    var LETTERS = 'abcdefghijklmnopqrstuvwxyz234567';
    /**
     * The blanks a paste may put among the letters, which fromLetters reads past: white space and the
     * zero-width ones.
     */
    var BLANKS = '\\s\\u200b-\\u200d\\u2060';
    var BLANKS_RE = new RegExp('[' + BLANKS + ']+', 'g');
    /** A text of letters alone, in either case, and blanks (isLetters). */
    var LETTERS_ONLY_RE = new RegExp('^[' + LETTERS + LETTERS.toUpperCase() + BLANKS + ']*$');
    /** The shortest copy and the shortest repeat. */
    var MIN_COPY = 3, MIN_REPEAT = 2;
    /** The low bits of a copy's distance, written as they are. */
    var FAR_BITS = 10;
    /** A literal's escape: a character of 127 or more follows in 16 bits. */
    var WIDE = 127;
    /** The longest copy or repeat. */
    var MAX_LEN = 65535;
    /** The hash table's bits, and how many earlier places one search tries. */
    var HASH_BITS = 15, CHAIN = 256;
    /** A copy this long ends a search; one shorter than LAZY asks first whether the next place has a longer one. */
    var NICE = 256, LAZY = 32;
    /** A repeat is written over a copy up to this many characters longer: it costs no distance. */
    var REPEAT_SLACK = 1;
    /** The checksum's modulus: the largest prime below 2^24. */
    var SUM_MOD = 16777213;
    /** No copy. */
    var NONE = { len: 0, dist: 0 };

    // The alphabet's value of each character code below 128, -1 for one outside it; and the
    // letters', either case.
    var VALUE_OF = [], LETTER_OF = [];
    (function () {
        var i;
        for (i = 0; i < 128; i++) {
            VALUE_OF.push(-1);
            LETTER_OF.push(-1);
        }
        for (i = 0; i < ALPHABET.length; i++) { VALUE_OF[ALPHABET.charCodeAt(i)] = i; }
        for (i = 0; i < LETTERS.length; i++) {
            LETTER_OF[LETTERS.charCodeAt(i)] = i;
            LETTER_OF[LETTERS.toUpperCase().charCodeAt(i)] = i;
        }
    })();

    /**
     * The text's checksum, which unpack checks the text it wrote against.
     * @param {string} text The text.
     * @returns {number} 0 to SUM_MOD - 1.
     */
    function sumOf(text) {
        var h = 0, i;
        for (i = 0; i < text.length; i++) { h = (h * 31 + text.charCodeAt(i)) % SUM_MOD; }
        return h;
    }

    /**
     * @param {number} v A whole number of 1 or more, below 2^30.
     * @returns {number} How many bits it has after its first one.
     */
    function topBit(v) {
        var k = 0;
        while (v >= 2) {
            v = Math.floor(v / 2);
            k += 1;
        }
        return k;
    }

    /**
     * What a copy costs, in bits (BITS).
     * @param {number} len Its length. @param {number} dist Its distance.
     * @returns {number}
     */
    function copyBits(len, dist) {
        return 2 + 2 * topBit(len - MIN_COPY + 1) + 1 + 2 * topBit(Math.floor((dist - 1) / (1 << FAR_BITS)) + 1) + 1
            + FAR_BITS;
    }

    // ── Bits in and out ─────────────────────────────────────────────────────

    /**
     * A writer of bits into characters of the alphabet, after FORMAT.
     * @returns {{bits: function(number, number): void, gamma: function(number): void,
     *   text: function(): string}}
     */
    function writer() {
        var out = [FORMAT], acc = 0, n = 0;
        /**
         * @param {number} v A value below 2^count. @param {number} count Its bits, 0 to 24.
         * @returns {void}
         */
        function put(v, count) {
            acc = (acc << count) | v;
            n += count;
            while (n >= 6) {
                n -= 6;
                out.push(ALPHABET.charAt((acc >>> n) & 63));
            }
            acc &= (1 << n) - 1;
        }
        /**
         * @param {number} v A whole number below 2^count. @param {number} count Its bits, up to 30.
         * @returns {void}
         */
        function bits(v, count) {
            if (count > 24) {
                put(Math.floor(v / (1 << 24)), count - 24);
                put(v % (1 << 24), 24);
            } else {
                put(v, count);
            }
        }
        /** @param {number} v A whole number of 1 or more, below 2^30. @returns {void} */
        function gamma(v) {
            var k = topBit(v);
            bits(0, k);
            bits(v, k + 1);
        }
        /** @returns {string} What was written, its last character filled with zero bits. */
        function text() {
            if (n > 0) { put(0, 6 - n); }
            return out.join('');
        }
        return { bits: bits, gamma: gamma, text: text };
    }

    /**
     * Throw for a packed text that doesn't read.
     * @param {string} why What is wrong with it.
     * @returns {void}
     * @throws {Error} Always.
     */
    function bad(why) {
        throw new Error('Not a packed text: ' + why);
    }

    /**
     * A reader of the bits a packed text holds (writer's way back).
     * @param {string} packed The packed text.
     * @returns {{bits: function(number): number, gamma: function(): number, end: function(): void}}
     */
    function reader(packed) {
        var at = 1, acc = 0, n = 0;
        if (packed.charAt(0) !== FORMAT) { bad('it starts with no format this app knows'); }
        /**
         * @param {number} count Bits to read, 0 to 24.
         * @returns {number} Their value.
         */
        function take(count) {
            var c, v;
            while (n < count) {
                if (at >= packed.length) { bad('it ends too soon'); }
                c = packed.charCodeAt(at);
                v = c < 128 ? VALUE_OF[c] : -1;
                if (v < 0) { bad('a character outside the alphabet'); }
                acc = (acc << 6) | v;
                n += 6;
                at += 1;
            }
            n -= count;
            v = (acc >>> n) & ((1 << count) - 1);
            acc &= (1 << n) - 1;
            return v;
        }
        /** @param {number} count Bits to read, up to 30. @returns {number} Their value. */
        function bits(count) {
            return count > 24 ? take(count - 24) * (1 << 24) + take(24) : take(count);
        }
        /** @returns {number} A gamma's value (BITS). */
        function gamma() {
            var k = 0;
            while (take(1) === 0) {
                k += 1;
                if (k > 29) { bad('a number too long'); }
            }
            return k ? (1 << k) + bits(k) : 1;
        }
        /** Check that nothing but the last character's zero bits is left. @returns {void} */
        function end() {
            if (at !== packed.length || acc !== 0) { bad('more after its end'); }
        }
        return { bits: bits, gamma: gamma, end: end };
    }

    // ── Pack ────────────────────────────────────────────────────────────────

    /**
     * The text packed (the header's BITS): each place's longest copy of the places before it that
     * the hash table finds (CHAIN tries), a repeat where one is about as long, else a literal.
     * @param {string} text A text shorter than 2^29 characters.
     * @returns {string} FORMAT, then characters of the alphabet.
     */
    function pack(text) {
        var size = text.length, w = writer();
        // Each hash's last place, and each place's one before it with the same hash: a hash with no
        // place yet reads undefined, which ends a chain as a place before 0 would (find: q >= 0).
        var mask = (1 << HASH_BITS) - 1, head = new Array(mask + 1), prev = [], hashed = 0;
        var i = 0, rep = 0, rl, found, next = null, c;

        /** @param {number} p A place with two more characters after it. @returns {number} Its hash. */
        function hashAt(p) {
            return ((text.charCodeAt(p) << 10) ^ (text.charCodeAt(p + 1) << 5) ^ text.charCodeAt(p + 2)) & mask;
        }
        /**
         * @param {number} a An earlier place. @param {number} b A place. @param {number} max The most.
         * @returns {number} How many characters from a are those from b, up to max.
         */
        function same(a, b, max) {
            var l = 0;
            while (l < max && text.charCodeAt(a + l) === text.charCodeAt(b + l)) { l += 1; }
            return l;
        }
        /**
         * The longest copy for a place (the nearest of the longest) that costs less than its
         * literals, from the places before it that the hash table holds.
         * @param {number} p The place.
         * @returns {{len: number, dist: number}} NONE for none.
         */
        function find(p) {
            var max = Math.min(MAX_LEN, size - p), best = 0, dist = 0, tries = CHAIN, q, l, lits, j;
            if (max < MIN_COPY) { return NONE; }
            for (; hashed < p; hashed++) {
                if (hashed + 2 < size) {
                    q = hashAt(hashed);
                    prev.push(head[q]);
                    head[q] = hashed;
                } else {
                    prev.push(-1);
                }
            }
            for (q = head[hashAt(p)]; q >= 0 && tries > 0; q = prev[q], tries--) {
                if (text.charCodeAt(q + best) !== text.charCodeAt(p + best)) { continue; }
                l = same(q, p, max);
                if (l > best) {
                    best = l;
                    dist = p - q;
                    if (l >= NICE || l >= max) { break; }
                }
            }
            if (best < MIN_COPY) { return NONE; }
            for (lits = 0, j = 0; j < best; j++) { lits += text.charCodeAt(p + j) < WIDE ? 8 : 24; }
            return copyBits(best, dist) < lits ? { len: best, dist: dist } : NONE;
        }

        w.gamma(size + 1);
        while (i < size) {
            rl = rep ? same(i - rep, i, Math.min(MAX_LEN, size - i)) : 0;
            found = next && next.at === i ? next.found : find(i);
            next = null;
            if (rl >= MIN_REPEAT && rl + REPEAT_SLACK >= found.len) {
                w.bits(3, 2);
                w.gamma(rl - MIN_REPEAT + 1);
                i += rl;
                continue;
            }
            if (found.len && found.len < LAZY && i + 1 < size) {
                next = { at: i + 1, found: find(i + 1) };
                if (next.found.len > found.len + 1) { found = NONE; }
            }
            if (found.len) {
                w.bits(2, 2);
                w.gamma(found.len - MIN_COPY + 1);
                w.gamma(Math.floor((found.dist - 1) / (1 << FAR_BITS)) + 1);
                w.bits((found.dist - 1) % (1 << FAR_BITS), FAR_BITS);
                rep = found.dist;
                i += found.len;
                continue;
            }
            c = text.charCodeAt(i);
            w.bits(0, 1);
            if (c < WIDE) {
                w.bits(c, 7);
            } else {
                w.bits(WIDE, 7);
                w.bits(c, 16);
            }
            i += 1;
        }
        w.bits(sumOf(text), 24);
        return w.text();
    }

    /**
     * The longest text pack gives for a text of so many characters, worked out without packing it:
     * each character a literal as wide as one is (24 bits; a copy is written only where it costs less
     * than its literals, and a repeat always does), after the text's length, then the checksum, in
     * characters of six bits after the format's character.
     * @param {number} length The text's characters, below 2^29.
     * @returns {number} Characters.
     */
    function packedMax(length) {
        return 1 + Math.ceil((2 * topBit(length + 1) + 1 + 24 * length + 24) / 6);
    }

    // ── Unpack ──────────────────────────────────────────────────────────────

    /**
     * A packed text's text (pack's way back).
     * @param {string} packed What pack gave.
     * @param {number} max The longest text to give back: one longer throws before it is written.
     * @returns {string} The text.
     * @throws {Error} For anything pack didn't write, or a text longer than max.
     */
    function unpack(packed, max) {
        var r, size, codes = [], rep = 0, len, dist, from, c, j, parts = [], text;
        if (typeof packed !== 'string') { bad('it is no text'); }
        r = reader(packed);
        size = r.gamma() - 1;
        if (size > max) { bad('its text is longer than ' + max + ' characters'); }
        while (codes.length < size) {
            if (r.bits(1) === 0) {
                c = r.bits(7);
                if (c === WIDE) {
                    c = r.bits(16);
                    if (c < WIDE) { bad('a narrow character written wide'); }
                }
                codes.push(c);
                continue;
            }
            if (r.bits(1) === 0) {
                len = r.gamma() + MIN_COPY - 1;
                dist = (r.gamma() - 1) * (1 << FAR_BITS) + r.bits(FAR_BITS) + 1;
                rep = dist;
            } else {
                if (!rep) { bad('a repeat before any copy'); }
                len = r.gamma() + MIN_REPEAT - 1;
                dist = rep;
            }
            if (dist > codes.length || len > size - codes.length) { bad('a copy outside the text'); }
            from = codes.length - dist;
            for (j = 0; j < len; j++) { codes.push(codes[from + j]); }
        }
        for (j = 0; j < size; j += 8192) { parts.push(String.fromCharCode.apply(null, codes.slice(j, j + 8192))); }
        text = parts.join('');
        if (r.bits(24) !== sumOf(text)) { bad('its checksum disagrees'); }
        r.end();
        return text;
    }

    // ── Letters ─────────────────────────────────────────────────────────────

    /**
     * A packed text in letters (the header's LETTERS): its bits five a character of a-z and 2-7,
     * the last filled with zero bits, without the format's character.
     * @param {string} packed What pack gave.
     * @returns {string} Letters and digits.
     * @throws {Error} For a text pack didn't write: a bug.
     */
    function toLetters(packed) {
        var out = [], acc = 0, n = 0, i, c, v;
        if (typeof packed !== 'string' || packed.charAt(0) !== FORMAT) { bad('it starts with no format this app knows'); }
        for (i = 1; i < packed.length; i++) {
            c = packed.charCodeAt(i);
            v = c < 128 ? VALUE_OF[c] : -1;
            if (v < 0) { bad('a character outside the alphabet'); }
            acc = (acc << 6) | v;
            n += 6;
            while (n >= 5) {
                n -= 5;
                out.push(LETTERS.charAt((acc >>> n) & 31));
            }
            acc &= (1 << n) - 1;
        }
        if (n > 0) { out.push(LETTERS.charAt((acc << (5 - n)) & 31)); }
        return out.join('');
    }

    /**
     * The packed text letters hold (toLetters' way back): a character of a-z or 2-7 in either case,
     * the blanks among them left out (a paste may break a long line, or start one with a space).
     * @param {string} letters The letters.
     * @returns {string} The packed text, for unpack.
     * @throws {Error} For a character that is no letter or blank, or bits left over that aren't zero.
     */
    function fromLetters(letters) {
        var text = String(letters).replace(BLANKS_RE, '');
        var out = [FORMAT], acc = 0, n = 0, i, c, v;
        for (i = 0; i < text.length; i++) {
            c = text.charCodeAt(i);
            v = c < 128 ? LETTER_OF[c] : -1;
            if (v < 0) { bad('a character that is no letter'); }
            acc = (acc << 5) | v;
            n += 5;
            if (n >= 6) {
                n -= 6;
                out.push(ALPHABET.charAt((acc >>> n) & 63));
            }
            acc &= (1 << n) - 1;
        }
        if (acc !== 0) { bad('more after its end'); }
        return out.join('');
    }

    /**
     * Whether a text holds nothing but what fromLetters reads: letters, in either case, and blanks.
     * @param {string} text The text (a line of a paste).
     * @returns {boolean}
     */
    function isLetters(text) {
        return LETTERS_ONLY_RE.test(text);
    }

    var api = {
        pack: pack,
        packedMax: packedMax,
        unpack: unpack,
        toLetters: toLetters,
        fromLetters: fromLetters,
        isLetters: isLetters
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.TextPack = api; }
})();
