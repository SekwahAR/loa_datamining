// What every page shares: tabs, search result count, links that keep the tab / search / filters, chest contents box.
// Loaded before the page's own script. How to use it: site-index/STYLE_GUIDE.md.
'use strict';
window.UI = (() => {
    const $ = id => document.getElementById(id);

    /* ---------- Address: page?q=potion&kind=trade#tab ---------- */
    const query = new URLSearchParams(location.search);
    const fields = [];                       // [key, element, default]
    let timer = 0;

    const write = (hash = location.hash) => {
        const q = query.toString();
        history.replaceState(history.state, '', location.pathname + (q ? `?${q}` : '') + hash);
    };
    const read = el => el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value;

    /** Set address values ({key: value}); '' or null removes one. */
    function setQuery(values) {
        for (const [k, v] of Object.entries(values)) if (v === '' || v == null) query.delete(k); else query.set(k, v);
        clearTimeout(timer);
        timer = setTimeout(write, 250);      // browsers limit how often the address may change
    }

    /** Fields the address remembers, {key: input / select / checkbox}. Fills them from the address: call it when their options exist. */
    function remember(map) {
        for (const [key, el] of Object.entries(map)) {
            const normal = read(el);
            fields.push([key, el, normal]);
            if (!query.has(key)) continue;
            if (el.type === 'checkbox') el.checked = query.get(key) === '1';
            else el.value = query.get(key);
            if (el.tagName === 'SELECT' && el.selectedIndex < 0) el.value = normal;      // an option that is gone
        }
    }

    /** Write the remembered fields to the address. Call it from the page's render / filter function. */
    function save() {
        const now = {};
        let changed = false;
        for (const [key, el, normal] of fields) {
            now[key] = read(el) === normal ? '' : read(el);
            changed = changed || now[key] !== (query.get(key) || '');
        }
        if (changed) setQuery(now);
        const n = fields.filter(([, el, normal]) => el.closest('.filters') && read(el) !== normal).length + pickers.filter(p => p.off.size).length;
        document.querySelectorAll('.filters > summary .count').forEach(el => { el.textContent = n ? `(${n})` : ''; });
    }

    /* ---------- Dropdown with checkboxes: hide some, or "only" one ---------- */
    const pickers = [];
    /**
     * box: <details class="picker">. options: [[id, html name]]. key: name in the address (cat=1.4 = only these, cat=-1.4 = all but these).
     * store: localStorage key, remembers the hidden ids on the next visit; the address wins. -> { hides(id) }
     */
    function picker(box, options, { key, store }, onchange) {
        const ids = options.map(([id]) => String(id)), state = { off: new Set() };
        pickers.push(state);
        const given = query.get(key);
        if (given) {
            const list = given.replace(/^-/, '').split('.');
            state.off = new Set(ids.filter(id => list.includes(id) === given.startsWith('-')));
        } else {
            try { state.off = new Set(JSON.parse(localStorage.getItem(store) || '[]').map(String).filter(id => ids.includes(id))); } catch { /* nothing saved */ }
        }
        if (state.off.size === ids.length) state.off.clear();

        const list = document.createElement('div');
        list.innerHTML = '<button type="button" class="all">Show all</button>' + options.map(([id, name]) =>
            `<div class="row"><label><input type="checkbox" value="${id}"> <span>${name}</span></label><button type="button" data-only="${id}">only</button></div>`).join('');
        box.innerHTML = '<summary></summary>';
        box.append(list);

        function show() {
            const on = ids.filter(id => !state.off.has(id));
            list.querySelectorAll('input').forEach(i => { i.checked = !state.off.has(i.value); });
            box.classList.toggle('on', state.off.size > 0);
            box.querySelector('summary').textContent = !state.off.size ? 'Any' : on.length === 1
                ? list.querySelector(`input[value="${CSS.escape(on[0])}"] + span`).textContent : `${on.length} of ${ids.length}`;
            setQuery({ [key]: !state.off.size ? '' : on.length <= state.off.size ? on.join('.') : `-${[...state.off].join('.')}` });
        }
        function set(off) {
            state.off = off.size === ids.length ? new Set() : off;       // nothing ticked = no filter
            try { localStorage.setItem(store, JSON.stringify([...state.off])); } catch { /* private window */ }
            show();
            onchange();
        }
        list.addEventListener('change', () => set(new Set([...list.querySelectorAll('input:not(:checked)')].map(i => i.value))));
        list.addEventListener('click', e => {
            const only = e.target.dataset.only;
            if (only) set(new Set(ids.filter(id => id !== only)));
            else if (e.target.className === 'all') set(new Set());
        });
        document.addEventListener('click', e => { if (!box.contains(e.target)) box.open = false; });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') box.open = false; });
        show();
        return { hides: id => state.off.has(String(id)) };
    }

    /* ---------- Tabs ---------- */
    /**
     * bar: the .tabs element, its buttons have data-tab="<id>". onshow(id) shows the content.
     * The open tab is kept in the address as #<prefix><id>. A <details> in the bar is a menu for old content.
     * The first show() comes after the page's script has finished. hash: false = the page keeps the address and calls show(id) itself.
     * -> { current, show(id), counts({id: n}), others() }
     */
    function tabs(bar, onshow, { prefix = '', hash = true } = {}) {
        const buttons = [...bar.querySelectorAll('[data-tab]')];
        const known = id => buttons.some(b => b.dataset.tab === id);
        const fromHash = () => {
            let h = location.hash.slice(1);
            try { h = decodeURIComponent(h); } catch { /* not ours */ }
            return h.startsWith(prefix) && known(h.slice(prefix.length)) ? h.slice(prefix.length) : '';
        };
        const label = b => [...b.childNodes].filter(n => !n.classList?.contains('count')).map(n => n.textContent).join('').trim();
        const menu = bar.querySelector('details'), menuName = menu?.querySelector('summary').textContent;

        const pick = document.createElement('select');         // phones: the same tabs as a dropdown
        pick.className = 'tab-pick';
        pick.setAttribute('aria-label', bar.getAttribute('aria-label') || 'Section');
        buttons.forEach(b => pick.add(new Option(label(b), b.dataset.tab)));
        if (buttons.length > 4) { bar.classList.add('many'); bar.after(pick); }

        const api = {
            current: '',
            show(id, keep = true) {
                if (!known(id)) return;
                api.current = pick.value = id;
                buttons.forEach(b => {
                    b.classList.toggle('active', b.dataset.tab === id);
                    b.setAttribute('aria-pressed', b.dataset.tab === id);
                });
                if (menu) {
                    const old = menu.querySelector('.active');
                    menu.open = false;
                    menu.classList.toggle('on', !!old);
                    menu.querySelector('summary').textContent = old ? label(old) : menuName;
                }
                if (keep && hash) write(`#${prefix}${encodeURIComponent(id)}`);
                onshow(id);
            },
            /** Number behind a tab's name; null = none. */
            counts(numbers) {
                buttons.forEach((b, i) => {
                    if (!(b.dataset.tab in numbers)) return;
                    const n = numbers[b.dataset.tab];
                    let span = b.querySelector('.count');
                    if (!span) { span = document.createElement('span'); span.className = 'count'; b.append(' ', span); }
                    span.textContent = n == null ? '' : n.toLocaleString('en-US');
                    pick.options[i].textContent = label(b) + (n == null ? '' : ` (${n.toLocaleString('en-US')})`);
                });
            },
            /** [[name, number], ...] of the tabs with a number, without the open one. */
            others() {
                return buttons.filter(b => b.dataset.tab !== api.current && +b.querySelector('.count')?.textContent.replace(/,/g, ''))
                    .map(b => [label(b), b.querySelector('.count').textContent]);
            },
        };
        buttons.forEach(b => b.addEventListener('click', () => api.show(b.dataset.tab)));
        pick.addEventListener('change', () => api.show(pick.value));
        if (hash) window.addEventListener('hashchange', () => { if (fromHash()) api.show(fromHash(), false); });
        if (menu) {
            document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
            document.addEventListener('keydown', e => { if (e.key === 'Escape') menu.open = false; });
        }
        if (hash) queueMicrotask(() => { if (!api.current) api.show(fromHash() || buttons[0].dataset.tab, false); });
        return api;
    }

    /* ---------- Joined buttons (.seg with data-value buttons) ---------- */
    function seg(box, onpick) {
        const buttons = [...box.querySelectorAll('button')];
        const show = v => buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.value === String(v)));
        buttons.forEach(b => b.addEventListener('click', () => { show(b.dataset.value); onpick(b.dataset.value); }));
        return { show };
    }

    /* ---------- "12 of 172" beside the search, and the message of an empty list ---------- */
    function results(shown, total, bar) {
        const status = $('status'), empty = $('empty');
        if (status) status.textContent = `${shown.toLocaleString('en-US')} of ${total.toLocaleString('en-US')}`;
        if (!empty) return;
        empty.hidden = shown > 0;
        const others = bar ? bar.others() : [];
        empty.textContent = 'Nothing matches the search and filters'
            + (others.length ? ` here. In other tabs: ${others.map(([name, n]) => `${name} (${n})`).join(', ')}.` : '.');
    }

    /* ---------- Hover boxes: hover with a mouse, or click / tap / Enter on the button to keep the box open ---------- */
    /** cards: selector of what is hovered. button: selector of the button inside it. boxOf(button) -> the filled box, still hidden. */
    function popover(cards, button, boxOf) {
        let from = null, box = null, pinned = false, wait = 0;
        const later = (f, ms) => { clearTimeout(wait); wait = setTimeout(f, ms); };

        function hide() {
            clearTimeout(wait);
            if (!from) return;
            from.setAttribute('aria-expanded', 'false');
            box.hidden = true;
            from = null;
            pinned = false;
        }
        function show(b) {
            if (from === b) return;                          // open already: leave its scroll position alone
            hide();
            from = b;
            b.setAttribute('aria-expanded', 'true');
            box = boxOf(b);
            box.hidden = false;
            box.scrollTop = 0;
            place(box, b);
        }
        document.addEventListener('pointerover', e => {
            if (e.pointerType !== 'mouse' || pinned) return;
            if (from && box.contains(e.target)) return clearTimeout(wait);
            const b = e.target.closest?.(cards)?.querySelector(button);
            if (b) later(() => show(b), from === b ? 0 : 150);
            else if (from) later(hide, 200);
        });
        document.addEventListener('click', e => {
            const b = e.target.closest(button);
            if (b) {
                if (from === b && pinned) return hide();
                clearTimeout(wait);
                show(b);
                pinned = true;
            } else if (from && !box.contains(e.target)) hide();
        });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
        window.addEventListener('scroll', e => { if (from && e.target !== box) hide(); }, { passive: true, capture: true });
        window.addEventListener('resize', hide);
        return { hide };
    }

    /** Chest contents. The .open button in a card has data-contents="<id of a template>". Needs <div id="tip" hidden>. */
    function contents(cards) {
        const tip = $('tip');
        return popover(cards, '.open[data-contents]', b => {
            tip.replaceChildren($(b.dataset.contents).content.cloneNode(true));
            b.after(tip);                                    // next in reading and tab order
            return tip;
        });
    }

    /** Put a fixed box below an element, or above it when there is more room. */
    function place(tip, el) {
        const b = el.getBoundingClientRect(), w = document.documentElement.clientWidth, gap = 6;
        const below = window.innerHeight - b.bottom - 2 * gap, above = b.top - 2 * gap;
        tip.style.maxHeight = '';
        const up = tip.offsetHeight > below && above > below;
        tip.style.maxHeight = `${Math.max(120, Math.min(480, up ? above : below))}px`;
        tip.style.left = `${Math.max(gap, Math.min(b.left, w - tip.offsetWidth - gap))}px`;
        tip.style.top = `${up ? b.top - gap - tip.offsetHeight : b.bottom + gap}px`;
    }

    // <nav class="tabs" data-panels>: each tab shows the element with data-panel="<tab id>", no page script needed
    document.querySelectorAll('.tabs[data-panels]').forEach(bar => tabs(bar, id =>
        document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== id; })));

    popover('.about', '.info', b => b.nextElementSibling);       // page notes beside the title

    // <details class="fold">: always open on wide screens, closed at first on phones
    const wide = matchMedia('(min-width: 761px)');
    const fold = () => document.querySelectorAll('.fold').forEach(d => { d.open = wide.matches; });
    wide.addEventListener('change', fold);
    fold();

    return { query, setQuery, setHash: write, remember, save, tabs, seg, picker, results, contents, place };
})();
