'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const body = $('rows'), rows = [...body.children];
    const buttons = [...document.querySelectorAll('#tabs button')];
    rows.forEach(r => {
        r.text = r.textContent.toLowerCase();
        r.bonuses = [...r.querySelectorAll('.bonuses li')];
    });
    let tab = 's';

    function render() {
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
        for (const b of buttons) {
            const on = b.dataset.tab === tab;
            b.textContent = `${b.dataset.tab === 's' ? 'Structures' : 'Outfits'} (${count[b.dataset.tab]})`;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on);
        }
        $('name-head').textContent = tab === 's' ? 'Structure' : 'Outfit';
        $('caption').textContent = `${shown} ${tab === 's' ? 'structure' : 'outfit'}${shown === 1 ? '' : 's'}${kindArea ? ', highest bonus first' : ''}`;
    }

    buttons.forEach(b => { b.onclick = () => { tab = b.dataset.tab; render(); }; });
    $('kind').onchange = $('target').onchange = $('search').oninput = render;
    render();
})();
