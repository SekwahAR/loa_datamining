'use strict';
(() => {
    const $ = id => document.getElementById(id);

    // dated shops, by the visitor's date; events close with the maintenance on their end date
    const now = new Date(), today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    for (const p of document.querySelectorAll('.period[data-end]')) {
        const section = p.closest('section');
        if (today >= p.dataset.end) {
            document.querySelector(`#shops button[data-shop="${section.dataset.shop}"]`).remove();
            section.remove();
            continue;
        }
        const state = today < p.dataset.start ? 'Upcoming' : 'Active';
        p.querySelector('.status').textContent = state;
        p.querySelector('.status').classList.add(state.toLowerCase());
    }
    document.querySelectorAll('.nav-row').forEach(r => { r.hidden = !r.querySelector('button'); });

    const sections = [...document.querySelectorAll('section.shop')];
    const buttons = [...document.querySelectorAll('#shops button')];
    const partButtons = [...document.querySelectorAll('.parts button')];
    const goods = [...document.querySelectorAll('.good')];

    const known = id => sections.some(s => s.dataset.shop === id);
    const fromHash = () => location.hash.slice(2);
    let shop = known(fromHash()) ? fromHash() : buttons[0].dataset.shop;
    let part = partButtons.length ? partButtons[0].dataset.part : '';

    const mark = (b, on) => { b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); };

    function render() {
        hide();
        sections.forEach(s => { s.hidden = s.dataset.shop !== shop; });
        document.querySelectorAll('.part').forEach(p => { p.hidden = p.dataset.part !== part; });
        buttons.forEach(b => mark(b, b.dataset.shop === shop));
        partButtons.forEach(b => mark(b, b.dataset.part === part));
    }

    function open(id) {
        shop = id;
        render();
    }

    buttons.forEach(b => {
        b.onclick = () => { history.replaceState(null, '', `#s${b.dataset.shop}`); open(b.dataset.shop); };
    });
    partButtons.forEach(b => { b.onclick = () => { part = b.dataset.part; render(); }; });
    window.onhashchange = () => { if (known(fromHash())) open(fromHash()); };

    // chest contents: hover a card with a mouse, or click / tap / Enter on its button to keep the box open
    const tip = $('tip');
    let shownFor = null, pinned = false, timer = 0;
    const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };

    function hide() {
        clearTimeout(timer);
        shownFor?.setAttribute('aria-expanded', 'false');
        shownFor = null;
        pinned = false;
        tip.hidden = true;
    }

    function show(button) {
        if (shownFor !== button) {
            hide();
            shownFor = button;
            button.setAttribute('aria-expanded', 'true');
            tip.replaceChildren($(button.dataset.contents).content.cloneNode(true));
            button.after(tip);                           // next in reading and tab order
            tip.hidden = false;
            tip.scrollTop = 0;
        }
        const b = button.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight, gap = 6;
        const below = h - b.bottom - 2 * gap, above = b.top - 2 * gap;
        tip.style.maxHeight = '';
        const up = tip.offsetHeight > below && above > below;
        tip.style.maxHeight = `${Math.max(120, Math.min(480, up ? above : below))}px`;
        tip.style.left = `${Math.max(gap, Math.min(b.left, w - tip.offsetWidth - gap))}px`;
        tip.style.top = `${up ? b.top - gap - tip.offsetHeight : b.bottom + gap}px`;
    }

    for (const g of goods) {
        const button = g.querySelector('.open');
        if (!button) continue;
        g.onpointerenter = e => { if (e.pointerType === 'mouse' && !pinned) later(() => show(button), shownFor === button ? 0 : 150); };
        g.onpointerleave = e => { if (e.pointerType === 'mouse' && !pinned) later(hide, 200); };
        button.onclick = () => {
            if (shownFor === button && pinned) return hide();
            clearTimeout(timer);
            show(button);
            pinned = true;
        };
    }
    document.addEventListener('click', e => { if (shownFor && !shownFor.closest('.good').contains(e.target)) hide(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    window.addEventListener('scroll', () => { if (shownFor) hide(); }, { passive: true });
    window.addEventListener('resize', hide);
    render();
})();
