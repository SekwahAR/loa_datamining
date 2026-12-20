// Index only: give every card the height of the tallest one, across all groups,
// so cards line up whatever their description or buttons. Re-measured on resize.
(function () {
    function equalize() {
        var cards = document.querySelectorAll(".card");
        var max = 0, i;
        for (i = 0; i < cards.length; i++) cards[i].style.minHeight = "";
        for (i = 0; i < cards.length; i++) max = Math.max(max, cards[i].offsetHeight);
        for (i = 0; i < cards.length; i++) cards[i].style.minHeight = max + "px";
    }

    var timer;
    window.addEventListener("resize", function () {
        clearTimeout(timer);
        timer = setTimeout(equalize, 100);
    });
    window.addEventListener("load", equalize);   // after icons and fonts
    equalize();
})();
