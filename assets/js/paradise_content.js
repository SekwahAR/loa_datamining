// Paradise content: season tabs (newest first, open by default). #season-N in the URL opens that season.
(function () {
    function show(id) {
        var panel = document.getElementById(id);
        if (!panel) return;
        document.querySelectorAll(".season-panel").forEach(function (p) { p.classList.add("hidden"); });
        document.querySelectorAll(".tab-btn").forEach(function (b) {
            b.classList.toggle("active", b.dataset.tab === id);
        });
        panel.classList.remove("hidden");
    }

    document.querySelectorAll(".tab-btn").forEach(function (b) {
        b.addEventListener("click", function () {
            show(b.dataset.tab);
            history.replaceState(null, "", "#" + b.dataset.tab);
        });
    });

    if (location.hash) show(location.hash.slice(1));
})();
