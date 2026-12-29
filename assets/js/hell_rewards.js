'use strict';
(() => {
    const all = q => [...document.querySelectorAll(q)];
    const box = UI.contents('.box');
    const rows = new Map(all('.seg').map(seg => [seg.dataset.mode, { seg, buttons: UI.seg(seg, open) }]));
    const has = (mode, level) => !!rows.get(mode).seg.querySelector(`[data-value="${CSS.escape(level)}"]`);
    const highest = mode => rows.get(mode).seg.querySelector('button:last-child').dataset.value;
    let level = UI.query.get('level') || '';

    // Additional Rewards: normal or Wealth amounts, the same choice in every table (?wealth=1)
    const wealth = all('.wealth');
    function rich(on) {
        document.body.classList.toggle('rich', on);
        wealth.forEach(b => b.setAttribute('aria-pressed', on));
    }
    wealth.forEach(b => b.addEventListener('click', () => {
        const on = !document.body.classList.contains('rich');
        rich(on);
        UI.setQuery({ wealth: on ? '1' : '' });
    }));
    rich(UI.query.get('wealth') === '1');

    const tabs = UI.tabs(document.querySelector('.tabs'), () => open(level));

    /** Tab = key, buttons = item level / combat power grade: the same one in every tab, else the highest. */
    function open(wanted) {
        const mode = tabs.current;
        level = has(mode, wanted) ? wanted : highest(mode);
        box.hide();
        for (const [m, { seg, buttons }] of rows) { seg.hidden = m !== mode; buttons.show(level); }
        all('.table-wrap').forEach(t => { t.hidden = t.dataset.mode !== mode || t.dataset.level !== level; });
        UI.setQuery({ level: level === highest(mode) ? '' : level });
    }
})();
