// Shared site bits for every page: adds "Back to index" and
// "Support me on Ko-fi" links to the end of the header's .last-updated line,
// and an NA/EU | KR switch next to the title when build_site.py found the page for both regions.
// Plain links, no third-party script. Edit KOFI_URL here to change it everywhere.
// On the live domain it also hides ".html" and "index.html" in the address bar and in links: GitHub Pages serves
// both forms. Not elsewhere, because a local preview only knows the real file names.
(function () {
    var LIVE_HOST = "vairgrys.fyi";
    var KOFI_URL = "https://ko-fi.com/F2F62CQXWW";
    var HOME_URL = "index.html";

    function clean(path) {
        return path.replace(/(^|\/)index(\.html)?$/, "$1").replace(/\.html$/, "");
    }

    function cleanUrls() {
        if (location.hostname !== LIVE_HOST) return;
        var path = clean(location.pathname);
        if (path !== location.pathname) history.replaceState(history.state, "", path + location.search + location.hash);
        document.querySelectorAll("a[href]").forEach(function (a) {
            if (a.origin === location.origin && clean(a.pathname) !== a.pathname) a.pathname = clean(a.pathname);
        });
    }

    function add() {
        if (document.querySelector(".kofi-link")) return;   // page already has one
        var host = document.querySelector(".header-grid .last-updated")
                || document.querySelector(".header-grid > div")
                || document.body;

        var wrap = document.createElement("span");
        wrap.className = "site-links";

        var home = document.createElement("a");
        home.className = "home-link";
        home.href = HOME_URL;
        home.textContent = "Back to index";

        var kofi = document.createElement("a");
        kofi.className = "kofi-link";
        kofi.href = KOFI_URL;
        kofi.target = "_blank";
        kofi.rel = "noopener";
        kofi.textContent = "Support me on Ko-fi";

        wrap.appendChild(home);
        wrap.appendChild(kofi);
        host.appendChild(wrap);
    }

    function addRegions() {
        var other = document.querySelector('meta[name="other-region"]');
        var title = document.querySelector(".header-grid h1");
        if (!other || !title) return;
        var toKr = /^kr_/.test(other.content);

        var here = document.createElement("span");
        here.setAttribute("aria-current", "page");
        var link = document.createElement("a");
        link.href = other.content;
        here.textContent = toKr ? "NA/EU" : "KR";
        link.textContent = toKr ? "KR" : "NA/EU";

        var nav = document.createElement("nav");
        nav.className = "region-switch";
        nav.setAttribute("aria-label", "Region");
        nav.append(toKr ? here : link, toKr ? link : here);
        title.classList.add("has-regions");
        title.after(nav);
    }

    function init() {
        add();
        addRegions();
        cleanUrls();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
