'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const rows = [...document.querySelectorAll('#rows tr')];
    rows.forEach(r => { r.text = r.textContent.toLowerCase(); });
    const tabs = UI.tabs(document.querySelector('.tabs'), render, { prefix: 'tab' });
    UI.remember({ q: $('search'), crystals: $('kind') });

    function render() {
        const kind = $('kind').value, words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
        const count = {};
        let shown = 0;
        for (const r of rows) {
            const ok = words.every(w => r.text.includes(w)) && (!kind || r.dataset.kind === kind), tab = r.dataset.tab;
            count[tab] = (count[tab] || 0) + ok;
            r.hidden = !(ok && tab === tabs.current);
            if (!r.hidden) r.classList.toggle('alt', shown++ % 2 === 1);
        }
        tabs.counts(count);
        UI.results(shown, rows.filter(r => r.dataset.tab === tabs.current).length, tabs);
        UI.save();
    }
    $('kind').onchange = $('search').oninput = render;
})();
