'use strict';
(() => {
    // mark the current week: a week starts with the Wednesday reset in Korea
    const now = Date.now(), week = 7 * 864e5;
    for (const tr of document.querySelectorAll('tr[data-start]')) {
        const start = Date.parse(tr.dataset.start + 'T06:00:00+09:00');
        if (now >= start && now < start + week) { tr.classList.add('now'); tr.title = 'This week'; }
    }
})();
