'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const body = $('rows'), rows = [...body.children];
    const tabs = UI.tabs(document.querySelector('.tabs'), render);
    UI.remember({ q: $('search'), bonus: $('kind'), for: $('target') });
    rows.forEach(r => {
        r.text = r.textContent.toLowerCase();
        r.bonuses = [...r.querySelectorAll('.bonuses li')];
    });

    function render() {
        const tab = tabs.current;
        const [kindArea, what] = $('kind').value.split('|'), [targetArea, target] = $('target').value.split('|');
        const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
        const filtered = Boolean(kindArea || targetArea);
        // a bonus for everything also applies to the picked category
        const hit = ({ dataset: d }) => (!kindArea || (d.area === kindArea && d.what === what))
            && (!targetArea || (d.area === targetArea && (!d.target || d.target === target)));
        const count = { s: 0, o: 0 };
        for (const r of rows) {
            const hits = filtered ? r.bonuses.filter(hit) : [];
            r.bonuses.forEach(b => b.classList.toggle('hit', hits.includes(b)));
            r.best = Math.max(0, ...hits.map(b => +b.dataset.value));
            r.ok = (!filtered || hits.length > 0) && words.every(w => r.text.includes(w));
            if (r.ok) count[r.dataset.tab]++;
        }
        // one bonus picked: highest first (rows keep the page order otherwise)
        const order = kindArea ? [...rows].sort((a, b) => b.best - a.best) : rows;
        let shown = 0;
        for (const r of order) {
            r.hidden = !(r.ok && r.dataset.tab === tab);
            if (!r.hidden) r.classList.toggle('alt', shown++ % 2 === 1);
        }
        body.append(...order);
        tabs.counts(count);
        $('name-head').textContent = tab === 's' ? 'Structure' : 'Outfit';
        UI.results(shown, rows.filter(r => r.dataset.tab === tab).length, tabs);
        UI.save();
    }

    $('kind').onchange = $('target').onchange = $('search').oninput = render;
})();
