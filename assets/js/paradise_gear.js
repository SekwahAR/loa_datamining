function toggleRow(el) {
    const td = el.closest("td");
    if (!td) return;

    const container = td.querySelector(".resonance-container");
    if (!container) return;

    container.classList.toggle("active");

    const icon = el.querySelector(".expand-icon");
    icon.textContent = container.classList.contains("active") ? "▼ Collapse" : "▶ Expand";
}

/* ---------- Gear cards (base / resonance / restoration per slot) ---------- */

const PG_STATE_KEY = 'loa_paradise_gear_opts';
const PG_DEFAULTS = { variant: '6-2', main: 'int', quality: 100, resto: 18, tier: 15, rank: 4, restoOpen: false };

function pgLoadState() {
    try {
        return Object.assign({}, PG_DEFAULTS, JSON.parse(localStorage.getItem(PG_STATE_KEY) || '{}'));
    } catch (e) {
        return Object.assign({}, PG_DEFAULTS);
    }
}

let pgState = pgLoadState();
// the address keeps the choices (?variant=6-2&rank=3), so a link shows the same cards
for (const [k, v] of Object.entries(PG_DEFAULTS)) {
    if (k === 'restoOpen' || !UI.query.has(k)) continue;
    const value = typeof v === 'number' ? Number(UI.query.get(k)) : UI.query.get(k);
    if (typeof v !== 'number' || Number.isInteger(value) && value >= 0) pgState[k] = value;
}
const pgAddress = () => UI.setQuery(Object.fromEntries(Object.keys(PG_DEFAULTS).filter(k => k !== 'restoOpen')
    .map(k => [k, pgState[k] === PG_DEFAULTS[k] ? '' : pgState[k]])));

function pgSave() {
    localStorage.setItem(PG_STATE_KEY, JSON.stringify(pgState));
    pgAddress();
}

const pgNum = n => Number(n).toLocaleString('en-US');
const pgCommas = html => html.replace(/^\s*<br>/, '').replace(/\b\d{4,}\b/g, m => pgNum(m));
const pgStars = n => n ? ' ' + '★'.repeat(n) : '';

function pgVariantKeys(season) {
    const keys = Object.keys(season.slots[0].variants);
    return keys.sort((a, b) => {
        const [ga, sa] = a.split('-').map(Number), [gb, sb] = b.split('-').map(Number);
        return ga - gb || sa - sb;
    });
}

function pgControls(name, season) {
    const s = pgState;
    const keys = pgVariantKeys(season);
    const first = season.slots[0];
    const variant = keys.includes(s.variant) ? s.variant : keys[keys.length - 1];
    const hasRes = season.slots.some(sl => sl.resonance.length);
    const hasResto = season.slots.some(sl => sl.restoration.length);
    const tiers = hasRes ? season.slots.find(sl => sl.resonance.length).resonance : [];

    const variantOpts = keys.map(k => {
        const v = first.variants[k];
        return `<option value="${k}" ${k === variant ? 'selected' : ''}>${v.grade_label}${pgStars(v.stars)}</option>`;
    }).join('');
    const mainOpts = Object.entries(season.main_labels).map(([k, label]) =>
        `<option value="${k}" ${k === s.main ? 'selected' : ''}>${label}</option>`).join('');
    const tierOpts = tiers.map((t, i) =>
        `<option value="${i}" ${i === Math.min(s.tier, tiers.length - 1) ? 'selected' : ''}>${t.tier}</option>`).join('');
    const rankBtns = season.rank_labels.map((r, i) =>
        `<button type="button" aria-pressed="${i === s.rank}" data-rank="${i}">${r}</button>`).join('');

    return `
    <div class="controls">
        <label>Grade <select data-opt="variant">${variantOpts}</select></label>
        <label>Main stat <select data-opt="main">${mainOpts}</select></label>
        <label title="Main stat = Value − Deviation × (100 − Quality) / 100">Quality
            <input type="range" min="0" max="100" value="${s.quality}" data-opt="quality">
            <span class="opt-val">${s.quality}</span></label>
        ${hasResto ? `<label>Restoration
            <input type="range" min="0" max="18" value="${s.resto}" data-opt="resto">
            <span class="opt-val">Lv. ${s.resto}</span></label>` : ''}
        ${hasRes ? `<label>Resonance <select data-opt="tier">${tierOpts}</select></label>
        <span class="rank">Rank <span class="seg" role="group" aria-label="Rank">${rankBtns}</span></span>` : ''}
    </div>`;
}

// Chances and cost of one resonance attempt at the selected level. Rank changes: user's in-game knowledge, not in the tables or tooltips.
const PG_OUTCOMES = [['Great success', '+2 ranks', 'up'], ['Success', '+1 rank', 'up'], ['Failure', 'no change', ''], ['Great failure', '−1 rank', 'down']];

function pgAttempt(season) {
    const a = season.resonance_attempts;
    if (!a || !a.levels.length) return '';
    const lv = a.levels[Math.min(pgState.tier, a.levels.length - 1)];
    const icon = a.icon ? `<img src="assets/icons/item/${a.icon}" alt="">` : '';
    const outcomes = PG_OUTCOMES.map(([name, change, dir], i) =>
        `<span class="ra-item ${dir}">${name} <span class="ra-change">(${change})</span> <b>${lv.rates[i] / 100}%</b></span>`).join('');
    return `
    <div class="res-attempt">
        <span class="ra-title">Resonance attempt <span class="gc-sub">${lv.tier}</span></span>
        ${outcomes}
        <span class="ra-item">Cost ${icon}<b>${lv.cost}</b> ${a.material}</span>
    </div>`;
}

function pgCard(slot, season) {
    const s = pgState;
    const keys = pgVariantKeys(season);
    const v = slot.variants[keys.includes(s.variant) ? s.variant : keys[keys.length - 1]];
    const mainLabel = (season.main_labels[s.main] || s.main).replace(/\s*\(.*\)$/, '');  // classes only in the dropdown
    const [val, dev] = v.main[s.main] || [0, 0];
    const mainValue = Math.round(val - dev * (100 - s.quality) / 100);  // verified in-game: Bell Q99, Liquor Glass Q100

    const icon = v.icon ? `<img class="gc-icon" src="assets/icons/item/${v.icon}" alt="">` : '';
    const emo = slot.emo ? `<img class="gc-emo" src="assets/icons/slot/${slot.emo}" alt="">` : '';

    const base = [
        `<div class="gc-line">${mainLabel} +${pgNum(mainValue)}</div>`,
        ...v.extras.map(t => `<div class="gc-line">${t}</div>`),
        ...v.star.map(t => `<div class="gc-line gc-star">★ ${t}</div>`),
    ].join('');

    let res = '';
    if (slot.resonance.length) {
        const t = slot.resonance[Math.min(s.tier, slot.resonance.length - 1)];
        res = `
        <div class="gc-sec">
            <div class="gc-title">Resonance Effect <span class="gc-sub">${t.tier} · ${season.rank_labels[s.rank]}</span></div>
            <div class="gc-line gc-effect">${t.effect}</div>
            <div class="gc-line gc-res">${pgCommas(t.text[s.rank] || '')}</div>
        </div>`;
    }

    let resto = '';
    if (slot.restoration.length) {
        const lines = slot.restoration.map(r =>
            `<div class="gc-line ${r.level <= s.resto ? '' : 'off'}">
                <span class="gc-lv">Lv. ${r.level}</span><span>${r.text}</span>
                <span class="gc-rate" title="Restoration success rate">${r.rate / 100}%</span></div>`).join('');
        resto = `
        <details class="gc-sec gc-resto" ${s.restoOpen ? 'open' : ''}>
            <summary class="gc-title">Restoration Effect <span class="gc-sub">Lv. ${s.resto} / ${slot.restoration.length}</span></summary>
            ${lines}
        </details>`;
    }

    return `
    <div class="gear-card">
        <div class="gc-head">
            ${icon}
            <div>
                <div class="gc-name" style="color:${v.color}">${v.name}</div>
                <div class="gc-slot">${emo}${slot.name}</div>
            </div>
        </div>
        <div class="gc-sec">
            <div class="gc-title">Base Effect</div>
            ${base}
        </div>
        ${res}
        ${resto}
    </div>`;
}

function pgRender() {
    document.querySelectorAll('.gear-panel').forEach(panel => {
        const season = (window.PG_GEAR || {})[panel.dataset.season];
        if (!season) return;
        panel.innerHTML = `
            <h2>Gear</h2>
            ${pgControls(panel.dataset.season, season)}
            ${pgAttempt(season)}
            <div class="gear-grid">${season.slots.map(sl => pgCard(sl, season)).join('')}</div>
            ${season.current ? '' : '<div class="gear-note">Restoration effects are only in the current client data (latest season).</div>'}`;
    });
}

document.addEventListener('DOMContentLoaded', () => {
    pgRender();
    pgAddress();

    document.addEventListener('input', e => {
        const opt = e.target.dataset && e.target.dataset.opt;
        if (!opt || !e.target.closest('.gear-panel')) return;
        pgState[opt] = (opt === 'variant' || opt === 'main') ? e.target.value : Number(e.target.value);
        pgSave();
        if (e.target.type === 'range') {
            // keep the slider focused while dragging: update cards only
            document.querySelectorAll('.gear-panel').forEach(panel => {
                const season = window.PG_GEAR[panel.dataset.season];
                panel.querySelectorAll(`[data-opt="${opt}"]`).forEach(inp => {
                    inp.value = pgState[opt];
                    inp.nextElementSibling.textContent = opt === 'resto' ? `Lv. ${pgState[opt]}` : pgState[opt];
                });
                panel.querySelector('.gear-grid').innerHTML = season.slots.map(sl => pgCard(sl, season)).join('');
            });
        } else {
            pgRender();
        }
    });

    document.addEventListener('click', e => {
        const btn = e.target.closest('.gear-panel .seg button');
        if (!btn) return;
        pgState.rank = Number(btn.dataset.rank);
        pgSave();
        pgRender();
    });

    document.addEventListener('toggle', e => {
        if (!e.target.classList || !e.target.classList.contains('gc-resto')) return;
        if (pgState.restoOpen === e.target.open) return;
        pgState.restoOpen = e.target.open;
        pgSave();
        pgRender();
    }, true);
});
