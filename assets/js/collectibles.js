'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const sections = [...document.querySelectorAll('section.set')];
    const buttons = [...document.querySelectorAll('#sets button')];
    const goods = [...document.querySelectorAll('.good')];

    // one tab per collectible; the address keeps it (#worldtree_leaf)
    const known = id => sections.some(s => s.dataset.set === id);
    const fromHash = () => location.hash.slice(1);
    let current = known(fromHash()) ? fromHash() : buttons[0].dataset.set;

    function render() {
        hide();
        sections.forEach(s => { s.hidden = s.dataset.set !== current; });
        buttons.forEach(b => {
            b.classList.toggle('active', b.dataset.set === current);
            b.setAttribute('aria-pressed', b.dataset.set === current);
        });
    }

    buttons.forEach(b => {
        b.onclick = () => { current = b.dataset.set; history.replaceState(null, '', `#${current}`); render(); };
    });
    window.onhashchange = () => { if (known(fromHash())) { current = fromHash(); render(); } };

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
