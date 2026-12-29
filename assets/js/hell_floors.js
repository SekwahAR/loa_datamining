'use strict';
(() => {
    const box = document.getElementById('special');
    UI.remember({ special: box });
    box.onchange = () => {
        document.querySelectorAll('.normal-row').forEach(r => { r.hidden = box.checked; });
        UI.save();
    };
    box.onchange();
})();
