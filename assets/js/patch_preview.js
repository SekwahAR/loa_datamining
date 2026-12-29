// KR Patch Preview: renders the embedded patch-diff overview export (one entry per class / category).
// Class list on the left (grouped by base class), overview on the right, search across everything.
// URL hash = selected class (#Berserker), so a class view can be shared.
(function () {
    var doc = JSON.parse(document.getElementById("preview-data").textContent);
    var nav = document.getElementById("nav");
    var content = document.getElementById("content");
    var search = document.getElementById("search");
    var ALL = "all";

    function slug(c) { return (c.en || c.name).replace(/[^\w\uac00-\ud7a3()]+/g, "_"); }

    var STATUS = / - (ADDED|CHANGED|REMOVED|unchanged|only wording[^-]*)$/;  // end of an entry's first line -> status tag
    // lines that start their own card inside a section although they are indented
    function ownCard(l, text, sec) {
        return l.indent === 2 && ((l.tag === "old" && /^Removed\b/.test(text)) || (l.tag === "new" && /^Added\b/.test(text))
            || (l.tag === "label" && /^Class-wide damage/.test(sec.title)));
    }
    function kind(word) {
        return /^(added|changed|removed)$/i.test(word) ? word.toLowerCase() : "same";
    }

    // ---- model: class -> header lines + sections -> blocks (one owner each) ----
    function model(c) {
        var head = [], sections = [], sec = null, block = null, style = null;
        c.lines.forEach(function (l) {
            var text = l.runs.map(function (r) { return r[1] === "icon" ? "" : r[0]; }).join("");
            if (l.tag === "section") {
                sec = { line: l, blocks: [], title: text }; sections.push(sec); block = null; style = null; return;
            }
            if (!sec) { head.push(l); return; }
            if (l.tag === "sep") { block = null; style = null; return; }
            if (l.tag === "style") { block = null; style = l; return; }  // ark passive style divider, drawn above its first shown node
            if (!text.trim() && !l.icon) return;  // spacing comes from the cards
            if (!block || l.indent === 0 || ownCard(l, text, sec)) {  // an owner line (or the first line) starts a block
                block = { lines: [], text: "", style: style }; sec.blocks.push(block);
                var st = text.match(STATUS);
                block.kind = st ? kind(st[1]) : l.tag === "old" ? "removed" : l.tag === "new" ? "added" : "";
            }
            block.lines.push(l);
            block.text += " " + text.toLowerCase();
        });
        return { cls: c, head: head, sections: sections, id: slug(c) };
    }
    var models = doc.classes.map(model);

    // ---- rendering ----
    function badge(word) {
        var s = document.createElement("span");
        s.className = "badge " + kind(word); s.textContent = word;
        return s;
    }

    function lineEl(l, first) {
        var status = null, last = l.runs[l.runs.length - 1], m0;
        if (first && last && !last[1] && (m0 = last[0].match(STATUS))) {  // "name - CHANGED" -> name + coloured tag
            status = m0[1];
            l = Object.assign({}, l, { runs: l.runs.slice(0, -1).concat([[last[0].slice(0, m0.index), ""]]) });
        } else if (l.runs.length && (m0 = l.runs[0][0].match(/^Tripod (added|removed): /))) {
            status = m0[1].toUpperCase();
            l = Object.assign({}, l, { tag: "label", runs: [["Tripod: " + l.runs[0][0].slice(m0[0].length), l.runs[0][1]]].concat(l.runs.slice(1)) });
        }
        var d = document.createElement("div");
        d.className = "ln" + (l.tag ? " " + l.tag : "") + (first ? " title" : "");
        if (l.indent > 2) d.style.marginLeft = ((l.indent - 2) * 0.55) + "em";
        if (/^[-+] /.test(l.runs.length ? l.runs[0][0] : "") && (l.tag === "old" || l.tag === "new")) d.classList.add("diff");
        if (l.icon) {  // OnStove CDN icon; hidden when the CDN does not have it (e.g. unreleased content)
            var img = document.createElement("img");
            img.className = "ico"; img.src = l.icon; img.loading = "lazy"; img.alt = "";
            img.onerror = function () { this.remove(); };
            d.appendChild(img);
        }
        var chip = null;  // icon inside the line (skills of a class-wide damage change) + the name after it, kept on one line
        l.runs.forEach(function (r) {
            if (r[1] === "icon") {
                var ic = document.createElement("img");
                ic.className = "ico"; ic.src = r[0]; ic.loading = "lazy"; ic.alt = "";
                ic.onerror = function () { this.remove(); };
                chip = document.createElement("span"); chip.className = "chip";
                chip.appendChild(ic); d.appendChild(chip);
            } else if (r[1]) {
                var s = document.createElement("span"); s.className = r[1]; s.textContent = r[0]; (chip || d).appendChild(s);
            } else if (chip) {  // "name, " -> the name stays with its icon, the separator may wrap
                var m = r[0].match(/^(.*?)(,\s*)?$/);
                chip.appendChild(document.createTextNode(m[1]));
                if (m[2]) d.appendChild(document.createTextNode(m[2]));
                chip = null;
            } else d.appendChild(document.createTextNode(r[0]));
        });
        if (status) d.appendChild(badge(status));
        if (!l.runs.length) d.innerHTML = "&nbsp;";
        return d;
    }

    function matches(block, words) {
        return words.every(function (w) { return block.text.indexOf(w) >= 0; });
    }

    function renderClass(m, words) {
        var hits = 0, wrap = document.createElement("section");
        wrap.className = "cls"; wrap.id = m.id;
        var total;
        m.head.forEach(function (l) {
            if (!l.runs.length) return;
            var el = wrap.appendChild(lineEl(l));
            if (/^\d+ changes?$/.test(el.textContent.trim())) total = el;
        });
        m.sections.forEach(function (s) {
            var shown = s.blocks.filter(function (b) { return !words.length || matches(b, words); });
            if (!shown.length) return;
            hits += shown.length;
            var box = document.createElement("div");
            box.className = "sec-card";
            box.appendChild(lineEl(s.line));
            wrap.appendChild(box);
            shown.forEach(function (b, i) {
                if (b.style && (!i || shown[i - 1].style !== b.style)) box.appendChild(lineEl(b.style));
                var bd = document.createElement("div");
                bd.className = "card" + (b.kind ? " " + b.kind : "");
                b.lines.forEach(function (l, n) { bd.appendChild(lineEl(l, n === 0 && b.kind !== "")); });
                box.appendChild(bd);
            });
        });
        if (total) total.textContent = hits + (hits === 1 ? " change" : " changes");       // same number as in the class list
        return { el: wrap, hits: hits };
    }

    function words() {
        return search.value.toLowerCase().split(/\s+/).filter(Boolean);
    }

    function render() {
        var sel = tabs.current, ws = words(), counts = {}, all = { hits: 0, total: 0 }, here = { hits: 0, total: 0 };
        content.innerHTML = "";
        models.forEach(function (m) {
            var r = renderClass(m, ws), entries = m.sections.reduce(function (n, s) { return n + s.blocks.length; }, 0);
            counts[m.id] = r.hits;
            [all].concat(sel === ALL || sel === m.id ? here : []).forEach(function (x) { x.hits += r.hits; x.total += entries; });
            if ((sel === ALL || sel === m.id) && (!ws.length || r.hits)) content.appendChild(r.el);
        });
        counts[ALL] = ws.length ? all.hits : null;
        tabs.counts(counts);
        nav.querySelectorAll(".tab-btn").forEach(function (b) { b.classList.toggle("none", ws.length > 0 && !counts[b.dataset.tab]); });
        UI.results(here.hits, here.total, tabs);
        UI.save();
    }

    // ---- class list ----
    function button(id, label) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "tab-btn"; b.dataset.tab = id; b.textContent = label;
        nav.appendChild(b);
    }

    function heading(text) {
        var h = document.createElement("div"); h.className = "nav-group"; h.textContent = text; nav.appendChild(h);
    }

    button(ALL, "Everything");
    var groups = doc.groups || {};
    Object.keys(groups).sort(function (a, b) { return a - b; }).forEach(function (g) {
        var ms = models.filter(function (m) { return String(m.cls.group) === g; });
        if (!ms.length) return;
        heading(groups[g].en || groups[g].kr);
        ms.forEach(function (m) { button(m.id, m.cls.en || m.cls.name); });
    });
    var other = models.filter(function (m) { return m.cls.group == null || !groups[String(m.cls.group)]; });
    if (other.length) {
        heading("Other");
        other.forEach(function (m) { button(m.id, m.cls.en || m.cls.name); });
    }

    var timer = null;
    search.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(render, 200); });
    UI.remember({ q: search });
    // one tab per class; the address keeps it (#Berserker)
    var opened = false, tabs = UI.tabs(nav, function () { render(); if (opened) window.scrollTo(0, 0); opened = true; });
})();
