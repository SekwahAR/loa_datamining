'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const all = (q, r = document) => [...r.querySelectorAll(q)];
    const { raids, items, gold } = JSON.parse($('data').textContent);
    const main = $('raid'), overview = document.querySelector('section[data-raid="overview"]'), tip = $('tip');
    const DASH = '<span class="none">&ndash;</span>';

    // view = icons | table, chests = separate | added, gates = total | each (kept for the next visit)
    const state = { view: 'icons', chests: 'separate', gates: 'total' };
    const TOGGLES = { chests: ['separate', 'added'], gates: ['total', 'each'] };
    // the game spends them in this order
    const GOLDS = ['Character-bound Gold', 'Roster-bound Gold', 'Gold'];
    const isGold = i => GOLDS.includes(items[i].text);
    const KEY = 'raid-rewards-view';
    try { Object.assign(state, JSON.parse(localStorage.getItem(KEY))); } catch { /* no storage */ }

    /* ---------- Amounts: [guaranteed, [count, chance, times] ...] ---------- */
    function merge(cells) {
        const out = [0];
        for (const [fixed, ...chances] of cells.filter(Boolean)) {
            out[0] += fixed;
            for (const [n, ratio, times] of chances) {
                const same = out.slice(1).find(c => c[0] === n && c[1] === ratio);
                if (same) same[2] += times; else out.push([n, ratio, times]);
            }
        }
        return out[0] || out.length > 1 ? out : null;
    }
    const number = n => n.toLocaleString('en-US');
    const amount = ([fixed, ...chances]) => [fixed ? number(fixed) : '',
        ...chances.map(([n, ratio, times]) => `<span class="chance">${n * times > 1 ? `${n * times}&times;` : ''}${ratio}%</span>`)].filter(Boolean).join('+');

    /** The gate with its bonus chest bought: contents added, cost taken off its gold (cost = what is left to pay, paid = {gold item: amount}). */
    function bought(m, g) {
        const clear = Object.fromEntries(m.order.map(i => [i, merge([g.clear[i], g.chest[i]])]).filter(x => x[1]));
        const paid = {};
        let cost = g.cost;
        for (const i of m.order.filter(isGold).sort((a, b) => GOLDS.indexOf(items[a].text) - GOLDS.indexOf(items[b].text))) {
            if (!clear[i]) continue;
            paid[i] = Math.min(cost, clear[i][0]);
            clear[i] = [clear[i][0] - paid[i], ...clear[i].slice(1)];
            cost -= paid[i];
            if (!clear[i][0] && clear[i].length === 1) delete clear[i];
        }
        return { ...g, clear, chest: {}, cost, paid };
    }

    /** The rows to show: only the total, or every gate and the total. */
    function gates(m) {
        const list = m.gates.map(g => ({ name: `Gate ${g.gate}`, ...state.chests === 'added' ? bought(m, g) : g }));
        const sum = side => Object.fromEntries(m.order.map(i => [i, merge(list.map(g => g[side][i]))]).filter(x => x[1]));
        const add = f => list.reduce((n, g) => n + (f(g) || 0), 0);
        if (list.length > 1) list.push({ name: 'Total', total: true, cost: add(g => g.cost), paid: Object.fromEntries(m.order.map(i => [i, add(g => g.paid?.[i])])), clear: sum('clear'), chest: sum('chest') });
        return state.gates === 'each' ? list : list.slice(-1);
    }

    /* ---------- Pieces ---------- */
    const img = src => `<img src="${src}" alt="">`;
    const box = x => `data-item="${x}"`;
    const loss = n => `<span class="loss">&minus;${number(n)}</span>`;
    const gift = m => Object.keys(m.first).map(i => `<span class="gift" tabindex="0" data-first ${box(i)}>${img(items[i].src)}</span>`).join('');
    const first = m => Object.entries(m.first).map(([i, n]) =>
        `<span class="gift" tabindex="0" ${box(i)}>${img(items[i].src)}<span>${items[i].name}${n > 1 ? ` &times;${number(n)}` : ''}</span></span>`).join('');
    const segment = (label, list) => `<div class="seg" role="group" aria-label="${label}">${list.map(([attrs, text, on]) =>
        `<button type="button" ${attrs} aria-pressed="${on}">${text}</button>`).join('')}</div>`;

    const toggle = (k, text) => `<button type="button" class="toggle" data-set="${k}" aria-pressed="${state[k] === TOGGLES[k][1]}">${text}</button>`;

    /* ---------- Icons: one difficulty ---------- */
    function icons(m) {
        const tile = (i, cell, paid) => `<button type="button" class="tile g${items[i].grade}${cell[0] ? '' : ' luck'}" ${box(i)}${paid ? ` data-paid="${paid}"` : ''}>${img(items[i].src)}<b>${amount(cell).replaceAll('+', '<br>+')}</b></button>`;
        const cost = g => g.cost ? `<button type="button" class="tile pay" data-item="cost">${img(gold)}<b>${loss(g.cost)}</b></button>` : '';
        const tiles = (g, side, price) => {
            const list = m.order.filter(i => g[side][i]).map(i => [isGold(i), tile(i, g[side][i], g.paid?.[i])]);
            const at = list.filter(x => x[0]).length;        // the cost goes right behind the gold
            return `<div class="tiles">${list.slice(0, at).map(x => x[1]).join('')}${price}${list.slice(at).map(x => x[1]).join('')}</div>`;
        };
        const paid = m.gates.some(g => g.cost), two = paid && state.chests === 'separate';
        const heads = ['', paid && !two ? 'Clear + bonus chest, cost deducted' : 'Clear', ...two ? ['Bonus chest'] : []];
        return `<table class="loot"><thead><tr>${heads.map(h => h ? `<th scope="col">${h}</th>` : '<td></td>').join('')}</tr></thead><tbody>`
            + gates(m).map(g => `<tr${g.total && state.gates === 'each' ? ' class="total"' : ''}><th scope="row">${g.name}</th><td data-head="${heads[1]}">${tiles(g, 'clear', two ? '' : cost(g))}</td>`
                + `${two ? `<td class="chest" data-head="Bonus chest">${g.cost ? tiles(g, 'chest', cost(g)) : ''}</td>` : ''}</tr>`).join('') + '</tbody></table>';
    }

    /* ---------- Table: every difficulty of the raid ---------- */
    function table(modes) {
        const sureIn = (m, i) => m.gates.some(g => g.clear[i]?.[0] || g.chest[i]?.[0]);
        const lucky = i => modes.every(m => !sureIn(m, i));
        // versions of one material (Destiny Leapstone / Great Destiny Leapstone) share a column; the cell shows which one it is
        const columns = [];
        const own = modes.map(m => {
            const used = new Map();
            const put = (i, c) => { if (!c.all.includes(i)) c.all.push(i); used.set(c, i); };
            const rest = m.order.filter(i => { const c = columns.find(x => x.all.includes(i)); if (c && !used.has(c)) put(i, c); return !c || used.get(c) !== i; });
            for (const i of rest) {
                const luck = lucky(i);
                let c = !luck && columns.find(x => !x.luck && !used.has(x) && items[x.all[0]].family === items[i].family);
                if (!c) columns.push(c = { all: [], luck });
                put(i, c);
            }
            return used;
        });
        const place = c => { const at = modes.flatMap((m, n) => own[n].has(c) ? [m.order.indexOf(own[n].get(c)) / m.order.length] : []); return at.reduce((a, b) => a + b, 0) / at.length; };
        columns.forEach(c => { c.place = place(c); });
        columns.sort((a, b) => a.place - b.place);
        const sure = columns.filter(c => !c.luck), luck = columns.filter(c => c.luck);
        const paid = modes.some(m => gates(m).some(g => g.cost)), each = state.gates === 'each';
        // what every difficulty needs or gives stands once above the table
        const shared = modes[0].needs.filter(x => modes.length > 1 && modes.every(m => m.needs.includes(x)));
        const oneGift = first(modes[0]) && modes.every(m => first(m) === first(modes[0]));

        const head = c => {
            const i = c.all[0], many = c.all.length > 1;
            const name = many ? items[i].family + (items[i].name.includes('<abbr') ? ' <abbr title="Unofficial translation">*</abbr>' : '') : items[i].name;
            return `<th scope="col"${many ? '' : ` tabindex="0" ${box(i)}`}>${img(items[i].src)}<span${items[i].box && !many ? ' class="more"' : ''}>${name}</span></th>`;
        };
        const both = (g, i) => {
            const a = g.clear[i], b = g.chest[i];
            return !a && !b ? '' : (a ? amount(a) : '&ndash;') + (b ? `<br><span class="extra">+${amount(b)}</span>` : '');
        };
        const rows = modes.map((m, n) => {
            const list = gates(m);
            return list.map((g, k) => {
                const cells = sure.map(c => {
                    const i = own[n].get(c), text = i === undefined ? '' : both(g, i);
                    if (!text) return `<td>${DASH}</td>`;
                    return `<td>${c.all.length > 1 ? `<span class="which" tabindex="0" ${box(i)}>${img(items[i].src)}<span>${text}</span></span>` : text}</td>`;
                }).join('');
                const chances = luck.map(c => {
                    const i = own[n].get(c), text = i === undefined ? '' : both(g, i).replace('&ndash;<br>', '');
                    return text && `<span tabindex="0" ${box(i)}>${img(items[i].src)}${text}</span>`;
                }).join('');
                const diff = k ? '' : `<th scope="rowgroup" class="diff" rowspan="${list.length}"><strong>${m.name}${oneGift ? '' : gift(m)}</strong>${m.needs.filter(x => !shared.includes(x)).map(x => `<small>${x}</small>`).join('')}</th>`;
                return `<tr class="${k ? '' : 'begin'}${g.total && each ? ' total' : ''}">${diff}${each ? `<th scope="row" class="gate">${g.name}</th>` : ''}`
                    + (paid ? `<td>${g.cost ? loss(g.cost) : DASH}</td>` : '') + cells + (luck.length ? `<td><div class="lucky">${chances || DASH}</div></td>` : '') + '</tr>';
            }).join('');
        }).join('');
        return (shared.length || oneGift ? `<p class="needs">${shared.map(x => `<b>${x}</b>`).join('')}${oneGift ? `<span>First clear: ${first(modes[0])}</span>` : ''}</p>` : '')
            + `<div class="wide" tabindex="0" role="region" aria-label="Rewards"><table class="top"><thead><tr><td class="diff"></td>${each ? '<td class="gate"></td>' : ''}${paid ? `<th scope="col">${img(gold)}<span>Bonus chest cost</span></th>` : ''}`
            + `${sure.map(head).join('')}${luck.length ? '<th scope="col" class="luck">Chance to drop</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`
            + (!modes.some(m => m.gates.some(g => g.cost)) ? '' : state.chests === 'added' ? '<p class="key">Bonus chests included, their cost is deducted from the gold.</p>'
                : '<p class="key">White: clearing the raid. <span class="extra">+Blue</span>: the bonus chests.</p>');
    }

    /* ---------- Page: #r37541 = a raid, #r37541-1 = one of its difficulties (c = with companions) ---------- */
    const opened = () => { const raid = location.hash.slice(1).split('-')[0]; return raids[raid] ? raid : 'overview'; };

    function render() {
        hide();
        const id = location.hash.slice(1), raid = opened();
        overview.hidden = raid !== 'overview';
        main.hidden = raid === 'overview';
        if (tabs.current !== raid) tabs.show(raid);
        if (raid === 'overview') return;

        const { name, modes } = raids[raid], m = modes.find(x => x.id === id) || modes[0], isTable = state.view === 'table';
        const paid = modes.some(x => x.gates.some(g => g.cost));
        main.innerHTML = `<h2 class="sr-only">${name}</h2><div class="bar">`
            + (isTable ? '' : segment('Difficulty', modes.map(x => [`data-go="${x.id}"`, x.name, x === m])))
            + `<div class="view">${modes.some(x => x.gates.length > 1) ? toggle('gates', 'Show each gate') : ''}${paid ? toggle('chests', 'Include bonus chests') : ''}`
            + segment('View', [['data-set="view" data-value="icons"', 'Icons', !isTable], ['data-set="view" data-value="table"', 'Table', isTable]]) + '</div></div>'
            + (isTable ? table(modes) : `<p class="needs"><span>${m.needs[0]}</span>${m.needs.slice(1).map(n => `<b>${n}</b>`).join('')}${first(m) && `<span>First clear: ${first(m)}</span>`}</p>${icons(m)}`);
    }

    const go = id => { UI.setHash(`#${id}`); render(); };
    const tabs = UI.tabs($('raids'), id => { if (id !== opened()) go(id); }, { hash: false });
    window.addEventListener('hashchange', render);

    /* ---------- Hover box: name, binding, contents. A click / tap / Enter keeps it open ---------- */
    let from = null, pinned = false, timer = 0;
    const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };

    function hide() {
        clearTimeout(timer);
        from = null;
        pinned = false;
        tip.hidden = true;
    }

    function show(el) {
        from = el;
        const i = items[el.dataset.item];
        tip.innerHTML = ('first' in el.dataset ? '<small>First clear</small>' : '') + (i ? `<div class="title">${i.name}</div>${i.note ? `<small>${i.note}</small>` : ''}` : '<div class="title">Bonus chest cost</div>')
            + (el.dataset.paid ? `<div class="how">${loss(+el.dataset.paid)} for the bonus chests already deducted</div>` : '');
        if (i?.box) tip.append($(i.box).content.cloneNode(true));
        tip.hidden = false;
        tip.scrollTop = 0;
        UI.place(tip, el);
    }

    document.addEventListener('pointerover', e => {
        if (e.pointerType !== 'mouse' || pinned) return;
        const el = e.target.closest('[data-item]');
        if (el) { if (el === from) clearTimeout(timer); else later(() => show(el), 100); }
        else if (tip.contains(e.target)) clearTimeout(timer);
        else later(hide, 200);
    });
    document.addEventListener('click', e => {
        const set = e.target.closest('[data-set]'), to = e.target.closest('[data-go]'), el = e.target.closest('[data-item]');
        if (set) {
            const k = set.dataset.set;
            state[k] = set.dataset.value || TOGGLES[k].find(x => x !== state[k]);
            try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* no storage */ }
            render();
            document.querySelector(`[data-set="${k}"]${set.dataset.value ? `[data-value="${set.dataset.value}"]` : ''}`)?.focus();
        } else if (to) {
            const id = to.dataset.go, inside = main.contains(to);
            go(id);
            if (inside) main.querySelector(`[data-go="${id}"]`)?.focus();
        } else if (el) {
            const close = pinned && from === el;
            hide();
            if (!close) { show(el); pinned = true; }
        } else if (!tip.contains(e.target)) hide();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') hide();
        if (e.key === 'Enter' && e.target.matches('[data-item]:not(button)')) { show(e.target); pinned = true; }
    });
    window.addEventListener('scroll', () => { if (from) hide(); }, { passive: true, capture: false });
    window.addEventListener('resize', hide);
    render();
})();
