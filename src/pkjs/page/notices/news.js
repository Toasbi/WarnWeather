// src/pkjs/page/notices/news.js — config UI (phone webview) + Node-testable.
//
// News pill + popup for the settings header: renders announcements from the
// `news` Supabase edge function (general + exact-version-targeted) out of the
// phone-side 1h cache injected as userData.newsCache (see ../news-cache.js) —
// the page itself never sends the list request, so the pill and its unread
// badge (against a server-side per-account watermark) appear immediately on
// load. Renders a small escaped-first markdown subset and sends poll votes
// (rate-limited server-side to 10/day). Messages go through the Pebble Store
// listing or a GitHub issue, which the popup links to. Pure helpers are
// exported for unit tests; the webview wiring lives at the bottom, guarded
// like owm-key-test.js.
(function () {
    // The wire-protocol half (payload shapes, cache parse, unread count) lives
    // in news-protocol.js — dual-context: required under Node, concatenated
    // before this file in the webview (window.NewsProtocol).
    var protocol = (typeof require !== 'undefined')
        ? require('../../notices/domain/news-protocol.js') : window.NewsProtocol;
    var countUnread = protocol.countUnread;
    var maxId = protocol.maxId;
    var parseNewsCache = protocol.parseNewsCache;
    var buildListPayload = protocol.buildListPayload;
    var buildSeenPayload = protocol.buildSeenPayload;
    var buildVotePayload = protocol.buildVotePayload;
    // The page's shared parts (config-ui/lib/ui.js): the popup's frame and header, the look
    // in shell.html (.ui-pop*), the same as Support's. window's: this file's own PConf (below)
    // is hoisted over the page's.
    var kit = (typeof require !== 'undefined') ? require('../../config-ui/lib/ui.js') : window.PConf.ui;
    // Opens the popup as a window that holds the focus.
    var focus = (typeof require !== 'undefined') ? require('../../config-ui/lib/focus.js') : window.PConf.focus;
    // The page's history entries, one per layer open: the phone's Back closes the popup.
    var backSteps = (typeof require !== 'undefined') ? require('../../config-ui/lib/back-steps.js') : window.PConf.backSteps;

    /**
     * Escape the HTML metacharacters. Runs BEFORE any markdown transform so
     * authored (or mis-authored) markup can never reach the DOM live.
     *
     * @param {string} s Raw text.
     * @returns {string} Escaped text.
     */
    function escapeHtml(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /**
     * Zero-pad a date part to two digits.
     *
     * @param {number} n Month or day number.
     * @returns {string} Two-digit string.
     */
    function pad2(n) {
        return (n < 10 ? '0' : '') + n;
    }

    /**
     * An item's calendar day in the user's own time zone. created_at arrives as a
     * UTC timestamptz, so its first ten characters are the UTC day: a post made
     * late in the UTC evening showed the day before east of UTC, an early-UTC one
     * the next day west of it. The fraction is cut to milliseconds first, because
     * ES5 only specifies `.sss` and older engines give NaN for PostgREST's
     * microseconds; anything unparseable (or a bare date) keeps its date part.
     *
     * @param {*} createdAt ISO 8601 timestamp.
     * @returns {string} YYYY-MM-DD.
     */
    function localDay(createdAt) {
        var s = String(createdAt);
        var d = /T/.test(s) ? new Date(s.replace(/(\.\d{3})\d+/, '$1')) : new Date(NaN);
        if (isNaN(d.getTime())) {
            return s.slice(0, 10);
        }
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }

    /**
     * Inline markdown on one already-escaped line: links (http/https only),
     * then bold, then italic. Anything else stays literal text.
     *
     * @param {string} line Escaped line.
     * @returns {string} Line with inline HTML.
     */
    function renderInline(line) {
        return line
            .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
                '<a href="$2" target="_blank" rel="noopener">$1</a>')
            .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
            .replace(/\*([^*]+)\*/g, '<i>$1</i>');
    }

    /**
     * Render the supported markdown subset to HTML. Escapes first; supports
     * **bold**, *italic*, [text](http(s)://url), `- ` bullet lists, and line
     * breaks. Unknown syntax degrades to plain text.
     *
     * @param {string} md Markdown source.
     * @returns {string} HTML.
     */
    function renderMarkdown(md) {
        var lines = escapeHtml(md).split(/\r?\n/);
        var out = [], list = null, i, line, prev;
        for (i = 0; i < lines.length; i += 1) {
            line = lines[i];
            if (line.indexOf('- ') === 0) {
                if (!list) {
                    // A list block carries no leading <br>: drop the trailing
                    // <br> the previous text line appended before it opens.
                    list = [];
                    prev = out.length - 1;
                    if (prev >= 0 && out[prev].slice(-4) === '<br>') {
                        out[prev] = out[prev].slice(0, -4);
                    }
                }
                list.push('<li>' + renderInline(line.slice(2)) + '</li>');
            } else {
                if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
                out.push(renderInline(line) + '<br>');
            }
        }
        if (list) { out.push('<ul>' + list.join('') + '</ul>'); }
        var html = out.join('');
        // Strip every trailing <br> (a trailing newline emits an empty line).
        while (html.length >= 4 && html.lastIndexOf('<br>') === html.length - 4) {
            html = html.slice(0, -4);
        }
        return html;
    }

    
    
    
    /**
     * Interpret a vote's XHR status into a user-facing verdict.
     *
     * @param {number} status XHR status (0 for network/timeout failures).
     * @returns {{ok: boolean, message: string}} Verdict + message.
     */
    function interpretReplyStatus(status) {
        if (status >= 200 && status < 300) {
            return { ok: true, message: 'Sent ✓' };
        }
        if (status === 429) {
            return { ok: false, message: 'Daily limit reached (10 a day). Try again tomorrow.' };
        }
        if (!status) {
            return { ok: false, message: 'Couldn’t send. Check your connection.' };
        }
        return { ok: false, message: 'Unexpected response (' + status + ').' };
    }

    
    
    
    
    /**
     * Render a poll's option buttons plus its status line for one news item.
     * Labels are escaped; the account's current vote carries the "on" class.
     *
     * @param {{id: number, choices: ?Array<string>, myChoice: ?number}} item News item.
     * @returns {string} HTML, or '' when the item has no poll.
     */
    function renderChoicesHtml(item) {
        var choices = item && item.choices;
        if (!choices || !choices.length) { return ''; }
        var html = '<div class="news-choices">', i, on;
        for (i = 0; i < choices.length; i += 1) {
            on = (item.myChoice === i);
            html += '<button class="news-choice' + (on ? ' on' : '') + '"'
                + ' data-news-vote="' + item.id + '" data-choice-index="' + i + '">'
                + escapeHtml(String(choices[i])) + '</button>';
        }
        html += '</div><div class="news-vote-status" data-news-vote-status="' + item.id + '"></div>';
        return html;
    }

    /**
     * Render the accessible contents of the icon-only news button.
     *
     * @param {number} unread Number of unread news items.
     * @returns {string} Bell markup, including the unread dot when needed.
     */
    function renderNewsBellHtml(unread) {
        return '<span class="sr-only">News</span>'
            + '<svg class="news-bell" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
            + '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'
            + '</svg>' + (unread > 0 ? '<span class="news-badge"></span>' : '');
    }

    /**
     * Render the popup's inner HTML from cached news items. Titles are
     * escaped; bodies go through renderMarkdown (which escapes first).
     * Per-item poll voting is omitted when no account token is available. A line
     * under the items says where to send a message: the Pebble Store listing or a
     * GitHub issue, where an answer can come back.
     *
     * @param {Array<Object>} items News items.
     * @param {boolean} canReply Whether account-backed voting is available.
     * @returns {string} Modal HTML.
     */
    function renderNewsListHtml(items, canReply) {
        // Header and contact line sit outside the scroll wrapper so they pin to the
        // top and bottom of the flex-column modal; only the items scroll.
        var html = kit.popupHeader('News', 'newsTitle', { 'data-news-close': '1' })
            + '<div class="news-scroll">';
        if (!items.length) {
            html += '<div class="news-item news-empty">Nothing here yet. Check back after the next update.</div>';
        }
        var i, it;
        for (i = 0; i < items.length; i += 1) {
            it = items[i];
            html += '<div class="news-item">'
                + '<div class="news-title">' + escapeHtml(it.title) + '</div>'
                + '<div class="news-date">' + escapeHtml(localDay(it.created_at)) + '</div>'
                + '<div class="news-body">' + renderMarkdown(it.body_md) + '</div>';
            if (canReply) {
                html += renderChoicesHtml(it);
            }
            html += '</div>';
        }
        html += '</div>'; // .news-scroll
        html += '<div class="news-message"><div class="news-message-hint">Questions or ideas? Write to me through the '
            + '<a href="https://apps.repebble.com/67d6f1fcdb264341b850f79a" target="_blank" rel="noopener">Pebble Store listing</a> or open a '
            + '<a href="https://github.com/Toasbi/WarnWeather/issues" target="_blank" rel="noopener">GitHub issue</a>.</div></div>';
        return html;
    }

    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;

    if (PConf && typeof document !== 'undefined') {
        var USERDATA = (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || {};
        var newsItems = [];
        var newsLastSeenId = null;
        var newsOverlay = null;
        var newsPill = null;
        var newsSeenSent = false;

        /**
         * POST a JSON payload to the news edge function.
         *
         * @param {Object} payload Request body.
         * @param {number} timeoutMs XHR timeout.
         * @param {function(number, string)} cb Called with (status, responseText); status 0 on network/timeout failure.
         */
        var postNews = function (payload, timeoutMs, cb) {
            var xhr = new XMLHttpRequest();
            // A synchronous throw here (e.g. a malformed endpoint) must not leave
            // the caller's Send/vote buttons stuck disabled — report it as a
            // network failure (status 0) so onload/onerror handling is uniform.
            try {
                xhr.open('POST', USERDATA.newsEndpoint);
                xhr.setRequestHeader('Content-Type', 'application/json');
                xhr.timeout = timeoutMs;
                xhr.onload = function () { cb(xhr.status, xhr.responseText || ''); };
                xhr.onerror = function () { cb(0, ''); };
                xhr.ontimeout = function () { cb(0, ''); };
                xhr.send(JSON.stringify(payload));
            } catch (e) {
                cb(0, '');
                return;
            }
        };

        var injectNewsStyles = function () {
            var css = ''
                + '.news-hdr-left { display: flex; align-items: center; }'
                + '#newsHint { position: relative; box-sizing: border-box; width: 24px; height: 24px; margin: 0 0 0 10px; padding: 2px;'
                +   ' border: none; background: none; color: var(--fg);'
                +   ' line-height: 1; cursor: pointer; }'
                + '#newsHint.muted { opacity: 0.65; }'
                + '#newsHint .news-bell { display: block; width: 20px; height: 20px; fill: none;'
                +   ' stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }'
                // -7px, not -9px: at -9px the dot crowds the support mug beside it.
                + '#newsHint .news-badge { position: absolute; top: -2px; right: -7px; width: 7px; height: 7px;'
                +   ' border-radius: 50%; background: #FA4A35; }'
                + '@keyframes news-bell-shake {'
                +   ' 0%, 12%, 100% { transform: rotate(0); }'
                +   ' 2% { transform: rotate(14deg); } 4% { transform: rotate(-12deg); }'
                +   ' 6% { transform: rotate(9deg); } 8% { transform: rotate(-6deg); }'
                +   ' 10% { transform: rotate(3deg); } }'
                + '#newsHint.has-unread .news-bell { transform-origin: 50% 15%;'
                +   ' animation: news-bell-shake 6s ease-in-out 1.5s infinite; }'
                + '@media (prefers-reduced-motion: reduce) {'
                +   ' #newsHint.has-unread .news-bell { animation: none; } }'
                // The popup's frame (.ui-pop, .ui-pop-card, its header) and .sr-only are
                // the page's own (shell.html); only the popup's body is styled here.
                + '.news-scroll { flex: 1 1 auto; overflow-y: auto; padding: 0 16px; }'
                + '.news-message { flex: 0 0 auto; border-top: 1px solid var(--row-line); padding: 12px 16px 16px; background: var(--card); }'
                + '.news-message-hint { color: var(--muted); font-size: 12px; line-height: 1.4; margin: 0; }'
                + '.news-message-hint a { color: var(--link); }'
                + '.news-item { border-top: 1px solid var(--row-line); padding: 10px 0 12px; }'
                + '.news-empty { color: var(--muted); font-size: 13px; }'
                + '.news-scroll > .news-item:first-child { border-top: none; }'
                + '.news-title { font-weight: 700; }'
                + '.news-date { color: var(--muted); font-size: 11px; margin: 2px 0 6px; }'
                + '.news-body { font-size: 13px; line-height: 1.45; }'
                + '.news-body a { color: var(--link); }'
                + '.news-body ul { margin: 4px 0; padding-left: 20px; }'
                + '.news-choices { margin-top: 8px; }'
                + '.news-choice { border: 1px solid var(--ctl-line); border-radius: 9px; background: var(--ctl);'
                +   ' color: var(--fg); font: 600 12px \'Inter\', sans-serif; padding: 5px 10px; cursor: pointer;'
                +   ' margin: 0 6px 6px 0; }'
                + '.news-choice.on { border-color: #FA4A35; box-shadow: 0 0 0 1px #FA4A35; }'
                + '.news-vote-status { color: var(--muted); font-size: 12px; min-height: 14px; }';
            kit.style('news-style', css);
        };
        var sendNewsVote = function (btn) {
            // Re-tapping the already-selected option is a no-op: it would burn a
            // shared daily action (10/day, replies + votes) on a redundant re-vote.
            if (btn.className.indexOf(' on') !== -1) { return; }
            var id = btn.getAttribute('data-news-vote');
            var idx = Number(btn.getAttribute('data-choice-index'));
            var statusEl = newsOverlay.querySelector('[data-news-vote-status="' + id + '"]');
            btn.disabled = true;
            if (statusEl) { statusEl.textContent = 'Sending…'; }
            postNews(buildVotePayload(USERDATA, Number(id), idx), 8000, function (status) {
                var verdict = interpretReplyStatus(status);
                btn.disabled = false;
                if (statusEl) { statusEl.textContent = verdict.message; }
                if (verdict.ok) {
                    var all = newsOverlay.querySelectorAll('[data-news-vote="' + id + '"]');
                    var i;
                    for (i = 0; i < all.length; i += 1) { all[i].className = 'news-choice'; }
                    btn.className = 'news-choice on';
                }
            });
        };

        /**
         * Close the popup (its ×, a tap on the dimmed page, the phone's Back).
         * @returns {void}
         */
        var closeNewsPopup = function () {
            focus.close(newsOverlay, function () {
                newsOverlay.style.display = 'none';
                backSteps.sync();
            });
        };
        var openNewsPopup = function () {
            if (!newsOverlay) {
                injectOverlay();
            }
            newsOverlay.style.display = 'flex';
            focus.open(newsOverlay, 'newsTitle', closeNewsPopup);
            backSteps.sync();
            // Advance the server-side watermark once per page load; failure is
            // silent — the badge just reappears next open and heals then.
            if (USERDATA.accountToken && !newsSeenSent && maxId(newsItems) > (newsLastSeenId || 0)) {
                newsSeenSent = true;
                postNews(buildSeenPayload(USERDATA, maxId(newsItems)), 6000, function () {});
            }
            var badge = newsPill.querySelector('.news-badge');
            if (badge) { badge.parentNode.removeChild(badge); }
            newsPill.className = 'muted';
        };
        var injectOverlay = function () {
            newsOverlay = document.createElement('dialog');
            newsOverlay.className = 'ui-win ui-pop';
            newsOverlay.innerHTML = '<div class="ui-pop-card">'
                + renderNewsListHtml(newsItems, Boolean(USERDATA.accountToken)) + '</div>';
            newsOverlay.addEventListener('click', function (e) {
                var t;
                if (e.target === newsOverlay || e.target.closest('[data-news-close]')) {
                    closeNewsPopup();
                    return;
                }
                if ((t = e.target.closest('[data-news-vote]'))) {
                    sendNewsVote(t);
                }
            });
            document.body.appendChild(newsOverlay);
            // Back closes it as its × does.
            backSteps.add({
                /** @returns {number} 1 while the popup shows, else 0. */
                depth: function () { return newsOverlay.style.display === 'flex' ? 1 : 0; },
                close: closeNewsPopup
            });
        };

        var injectNewsPill = function () {
            var hdr = document.querySelector('.hdr');
            var saveBtn = document.getElementById('save');
            if (!hdr || !saveBtn) { return; }
            injectNewsStyles();
            newsPill = document.createElement('button');
            newsPill.id = 'newsHint';
            newsPill.type = 'button';
            newsPill.setAttribute('aria-label', 'News');
            newsPill.title = 'News';
            var unread = countUnread(newsItems, newsLastSeenId);
            newsPill.innerHTML = renderNewsBellHtml(unread);
            newsPill.className = (unread === 0) ? 'muted' : 'has-unread';
            newsPill.onclick = openNewsPopup;
            // Sit the bell just right of the title (padded): group the two so the
            // header's space-between keeps the pair on the left and Save right.
            var titleEl = hdr.querySelector('h1');
            if (titleEl) {
                var left = document.createElement('div');
                left.className = 'news-hdr-left';
                hdr.insertBefore(left, titleEl);
                left.appendChild(titleEl);
                left.appendChild(newsPill);
            } else {
                hdr.insertBefore(newsPill, saveBtn);
            }
        };

        var initNews = function () {
            // Render synchronously from the phone-injected cache — no list
            // request from the page, so the pill never pops in late. The pill
            // shows whenever the feature is configured (endpoint), even while
            // the cache is still empty; the popup then shows the empty state.
            if (!USERDATA.newsEndpoint && !USERDATA.newsCache) { return; }
            var cached = parseNewsCache(USERDATA.newsCache);
            newsItems = cached.items;
            newsLastSeenId = cached.lastSeenId;
            injectNewsPill();
        };

        initNews();
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            renderMarkdown: renderMarkdown,
            interpretReplyStatus: interpretReplyStatus,
            renderChoicesHtml: renderChoicesHtml,
            renderNewsBellHtml: renderNewsBellHtml,
            renderNewsListHtml: renderNewsListHtml
        };
    }
}());
