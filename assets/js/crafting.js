'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const rows = [...document.querySelectorAll('#rows tr')];
    const buttons = [...document.querySelectorAll('#tabs button')];
    rows.forEach(r => { r.text = r.textContent.toLowerCase(); });
    let tab = '0';

    function render() {
        const kind = $('kind').value, words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
        let shown = 0;
        for (const r of rows) {
            // a search looks through every category
            const ok = (words.length ? words.every(w => r.text.includes(w)) : r.dataset.tab === tab)
                && (!kind || r.dataset.kind === kind);
            r.hidden = !ok;
            if (ok) r.classList.toggle('alt', shown++ % 2 === 1);
        }
        for (const b of buttons) {
            const on = !words.length && b.dataset.tab === tab;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on);
        }
        $('caption').textContent = `${shown} recipe${shown === 1 ? '' : 's'}${words.length ? ' in all categories' : ''}`;
    }

    buttons.forEach(b => { b.onclick = () => { tab = b.dataset.tab; $('search').value = ''; render(); }; });
    $('kind').onchange = render;
    $('search').oninput = render;
    render();
})();
