'use strict';
(() => {
    const data = JSON.parse(document.getElementById('honing-data').textContent);
    const $ = id => document.getElementById(id);
    const VIEWS = {
        try: 'Cost of a single attempt.',
        avg: 'Average cost to reach each level, counting failures.',
        max: 'Worst case: every attempt fails until Artisan\'s Energy is full.',
    };
    const starred = name => name + (data.unofficial.includes(name) ? ' <abbr title="Unofficial translation">*</abbr>' : '');
    const state = { view: UI.query.get('view') in VIEWS ? UI.query.get('view') : 'try' };
    const views = UI.seg($('views'), v => { state.view = v; UI.setQuery({ view: v === 'try' ? '' : v }); render(); });
    const tabs = UI.tabs(document.querySelector('.tabs'), render), ids = [...document.querySelectorAll('.tab-btn')].map(b => b.dataset.tab);
    const fmt = n => Math.round(n).toLocaleString('en-US');
    const pct = r => +(r / 100).toFixed(2) + '%';

    // rate in 1/10000; fails = failures needed to fill Artisan's Energy, the next attempt always succeeds
    function attempts(l, boost) {
        const rate = l.rate * (boost ? 2 : 1), p = rate / 10000;
        const max = Math.ceil(l.energy / rate) + 1;
        const avg = (1 - (1 - p) ** max) / p;
        // boosted = attempts that use the optional material: not the guaranteed one
        return { rate, max, avg, boosted: { try: 1, avg: avg - (1 - p) ** (max - 1), max: max - 1 } };
    }

    const head = (name, icon, cls = '') =>
        `<th class="${cls}" scope="col">${icon ? `<img src="${icon}" alt="">` : ''}<span>${name}</span></th>`;
    const statText = list => list.map(([n, v]) => `<div>+${fmt(v)} ${starred(n)}</div>`).join('');

    function render() {
        const g = data.groups[ids.indexOf(tabs.current)], boost = $('boost').checked, single = state.view === 'try';
        const add = data.items[g.add];
        const from = +$('from').value, to = +$('to').value;
        $('boost-label').innerHTML = `Use the maximum ${starred(add.name)} (doubles the rate)`;
        $('caption').innerHTML = VIEWS[state.view] +
            (g.slots.length > 1 ? ` Same for each of: ${g.slots.map(starred).join(', ')}.` : '');

        $('head').innerHTML = '<tr>' + head('Level') + head('Success rate') +
            head(starred(data.items[g.stone].name), data.items[g.stone].icon) + head(starred(data.items[g.fusion].name), data.items[g.fusion].icon) +
            head('Silver', data.money.silver) + head('Gold', data.money.gold) +
            head(starred(add.name) + (single ? ' (optional)' : ''), add.icon) +
            head('Average attempts') + head('Guaranteed on attempt') + head('Stats gained', '', 'stats') + '</tr>';

        const sum = { stone: 0, fusion: 0, silver: 0, gold: 0, add: 0, avg: 0, max: 0 }, stats = new Map();
        $('rows').innerHTML = g.levels.slice(from, to).map((l, i) => {
            const a = attempts(l, boost), n = single ? 1 : a[state.view];
            const cost = { stone: l.stone * n, fusion: l.fusion * n, silver: l.silver * n, gold: l.gold * n, add: boost ? l.add * a.boosted[state.view] : 0 };
            for (const k in cost) sum[k] += cost[k];
            sum.avg += a.avg;
            sum.max += a.max;
            l.stats.forEach(([name, v]) => stats.set(name, (stats.get(name) || 0) + v));
            const addCell = single ? `up to ${l.add}<div class="sub">+${+(l.addRate / 1000).toFixed(3)}% each</div>` : fmt(cost.add);
            return `<tr><th scope="row">${from + i} → ${from + i + 1}</th><td>${pct(a.rate)}</td><td>${fmt(cost.stone)}</td>` +
                `<td>${fmt(cost.fusion)}</td><td>${fmt(cost.silver)}</td><td>${fmt(cost.gold)}</td><td>${addCell}</td>` +
                `<td>${a.avg.toFixed(1)}</td><td>${a.max}</td><td class="stats">${statText(l.stats)}</td></tr>`;
        }).join('');
        $('total').innerHTML = single ? '' : `<tr><th scope="row">Total ${from} → ${to}</th><td></td><td>${fmt(sum.stone)}</td>` +
            `<td>${fmt(sum.fusion)}</td><td>${fmt(sum.silver)}</td><td>${fmt(sum.gold)}</td><td>${fmt(sum.add)}</td>` +
            `<td>${sum.avg.toFixed(1)}</td><td>${fmt(sum.max)}</td><td class="stats">${statText([...stats])}</td></tr>`;
        UI.save();
    }

    const top = data.groups[0].levels.length;
    for (let i = 0; i <= top; i++) {
        if (i < top) $('from').add(new Option(i, i));
        if (i > 0) $('to').add(new Option(i, i));
    }
    $('to').value = top;
    UI.remember({ from: $('from'), to: $('to'), boost: $('boost') });
    if (+$('to').value <= +$('from').value) $('to').value = top;
    views.show(state.view);
    $('from').onchange = () => { if (+$('to').value <= +$('from').value) $('to').value = +$('from').value + 1; render(); };
    $('to').onchange = () => { if (+$('from').value >= +$('to').value) $('from').value = +$('to').value - 1; render(); };
    $('boost').onchange = render;
})();
