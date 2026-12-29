'use strict';
(() => {
    const all = q => [...document.querySelectorAll(q)];

    // dated shops, by the visitor's date; events close with the maintenance on their end date
    const now = new Date(), today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    for (const p of all('.period[data-end]')) {
        const section = p.closest('section');
        if (today >= p.dataset.end) {
            document.querySelector(`.shops button[data-value="${section.dataset.shop}"]`).remove();
            section.remove();
            continue;
        }
        const state = today < p.dataset.start ? 'Upcoming' : 'Active';
        p.querySelector('.when').textContent = state;
        p.querySelector('.when').classList.add(state.toLowerCase());
    }
    for (const row of all('.shops')) {
        if (row.querySelector('button')) continue;
        document.querySelector(`.tabs [data-tab="${row.dataset.group}"]`).remove();
        row.remove();
    }

    const box = UI.contents('.good');
    const last = {};                 // group -> shop that was open in it
    const rowOf = shop => document.querySelector(`.shops button[data-value="${shop}"]`)?.closest('.shops');
    const segs = new Map(all('.shops').map(row => [row, UI.seg(row, open)]));
    const tabs = UI.tabs(document.querySelector('.tabs'), group => {
        const row = all('.shops').find(r => r.dataset.group === group);
        open(last[group] || row.querySelector('button').dataset.value);
    }, { hash: false });

    /** The address keeps the shop (#s90000); its group is the tab. */
    function open(shop, keep = true) {
        const row = rowOf(shop);
        if (!row) return;
        box.hide();
        last[row.dataset.group] = shop;
        if (tabs.current !== row.dataset.group) return keep ? tabs.show(row.dataset.group) : quiet(row.dataset.group, shop);
        if (keep) UI.setHash(`#s${shop}`);
        all('.shops').forEach(r => { r.hidden = r !== row; });
        segs.get(row).show(shop);
        all('section.shop').forEach(s => { s.hidden = s.dataset.shop !== shop; });
    }
    /** Opened by the address or on load: nothing to write unless the visitor clicks. */
    function quiet(group, shop) {
        const hash = location.hash;
        tabs.show(group);
        if (location.hash !== hash) UI.setHash(hash);
    }

    const parts = document.querySelector('.parts');
    if (parts) {
        const showPart = id => { box.hide(); all('.part').forEach(p => { p.hidden = p.dataset.part !== id; }); UI.setQuery({ seal: id === first ? '' : id }); };
        const first = parts.querySelector('button').dataset.value, seg = UI.seg(parts, showPart);
        const start = parts.querySelector(`[data-value="${CSS.escape(UI.query.get('seal') || '')}"]`) ? UI.query.get('seal') : first;
        seg.show(start);
        showPart(start);
    }
    const fromHash = () => location.hash.slice(2);
    window.addEventListener('hashchange', () => open(fromHash(), false));
    open(rowOf(fromHash()) ? fromHash() : document.querySelector('.shops button').dataset.value, false);
})();
