// Shared site bits for every page under pages/: adds "Back to index" and
// "Support me on Ko-fi" links to the end of the header's .last-updated line.
// Plain links, no third-party script. Edit KOFI_URL here to change it everywhere.
(function () {
    var KOFI_URL = "https://ko-fi.com/F2F62CQXWW";
    var HOME_URL = "../index.html";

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

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", add);
    } else {
        add();
    }
})();
