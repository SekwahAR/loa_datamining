'use strict';
(() => {
    const box = UI.contents('.good');
    // one tab per collectible; the address keeps it (#worldtree_leaf)
    UI.tabs(document.querySelector('.tabs'), id => {
        box.hide();
        document.querySelectorAll('section.set').forEach(s => { s.hidden = s.dataset.set !== id; });
    });
})();
