'use strict';
(() => {
    const data = JSON.parse(document.getElementById('honing-data').textContent);
    const $ = id => document.getElementById(id);
    const VIEWS = [
        ['try', 'Per attempt', 'Cost of a single attempt.'],
        ['avg', 'Average total', 'Average cost to reach each level, counting failures.'],
        ['max', 'Guaranteed total', 'Worst case: every attempt fails until Artisan\'s Energy is full.'],
    ];
    const state = { slot: 0, view: 'try' };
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

    function buttons(box, names, active, pick) {
        box.replaceChildren(...names.map((name, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'tab-btn' + (i === active ? ' active' : '');
            b.setAttribute('aria-pressed', i === active);
            b.textContent = name;
            b.onclick = () => { pick(i); render(); };
            return b;
        }));
    }

    const head = (name, icon, cls = '') =>
        `<th class="${cls}" scope="col">${icon ? `<img src="${icon}" alt="">` : ''}<span>${name}</span></th>`;
    const statText = list => list.map(([n, v]) => `<div>+${fmt(v)} ${n}</div>`).join('');

    function render() {
        const g = data.groups[state.slot], boost = $('boost').checked, single = state.view === 'try';
        const add = data.items[g.add];
        const from = +$('from').value, to = +$('to').value;
        buttons($('slots'), data.groups.map(x => x.slots.length > 1 ? 'Armor (each piece)' : x.slots[0]), state.slot, i => { state.slot = i; });
        buttons($('views'), VIEWS.map(v => v[1]), VIEWS.findIndex(v => v[0] === state.view), i => { state.view = VIEWS[i][0]; });
        $('boost-label').textContent = `Use the maximum ${add.name} (doubles the rate)`;
        $('caption').textContent = VIEWS.find(v => v[0] === state.view)[2] +
            (g.slots.length > 1 ? ` Same for each of: ${g.slots.join(', ')}.` : '');

        $('head').innerHTML = '<tr>' + head('Level') + head('Success rate') +
            head(data.items[g.stone].name, data.items[g.stone].icon) + head(data.items[g.fusion].name, data.items[g.fusion].icon) +
            head('Silver', data.money.silver) + head('Gold', data.money.gold) +
            head(add.name + (single ? ' (optional)' : ''), add.icon) +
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
    }

    const top = data.groups[0].levels.length;
    for (let i = 0; i <= top; i++) {
        if (i < top) $('from').add(new Option(i, i));
        if (i > 0) $('to').add(new Option(i, i));
    }
    $('to').value = top;
    $('from').onchange = () => { if (+$('to').value <= +$('from').value) $('to').value = +$('from').value + 1; render(); };
    $('to').onchange = () => { if (+$('from').value >= +$('to').value) $('from').value = +$('to').value - 1; render(); };
    $('boost').onchange = render;
    render();
})();
