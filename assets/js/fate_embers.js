// Fate Embers: the chosen reward stage / level, kept in the address as ?stage=.
'use strict';
const box = document.getElementById('stages'), count = box.children.length;
const best = +box.dataset.best;                                      // highest one reachable in the game
const seg = UI.seg(box, i => show(+i));

function show(i) {
    seg.show(i);
    document.querySelectorAll('[data-stage]').forEach(s => { s.hidden = +s.dataset.stage !== i; });
    UI.setQuery({ stage: i === best ? '' : i + 1 });
}
const picked = UI.query.get('stage') - 1;
show(picked >= 0 && picked < count ? picked : best);
UI.contents('.item');
