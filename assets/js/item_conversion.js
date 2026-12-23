// Item conversions: renders the embedded rows {s: section, f: before item, t: after options, n: rows with that name}.
// Item = {kr, en, un: unofficial English, q: quantity, alt: other Korean names, looks: [[grade, icon]], money}.
(function () {
    var rows = JSON.parse(document.getElementById("conversion-data").textContent);
    var $ = function (id) { return document.getElementById(id); };
    var GRADES = ["Normal", "Uncommon", "Rare", "Epic", "Legendary", "Relic", "Ancient", "Esther"];
    var SECTIONS = [["all", "All"], ["item", "Becomes items"], ["money", "Becomes silver"], ["removed", "Removed"]];
    var section = "all";

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    function label(i) { return i.en || i.kr; }
    function gradesOf(i) {
        return i.looks.map(function (l) { return l[0]; }).filter(function (g, n, a) { return a.indexOf(g) === n; }).sort();
    }

    // ---- rendering ----
    function noIcon() { return el("span", "ico none", "?"); }

    function itemEl(i, row) {
        var box = el("div", "item"), icons = el("div", "icons"), text = el("div", "text");
        i.looks.forEach(function (l) {
            var img = el("img", "ico g" + l[0]);
            img.loading = "lazy"; img.alt = ""; img.width = img.height = 40;
            if (!i.money) img.title = GRADES[l[0]] || "";
            img.onerror = function () { img.replaceWith(noIcon()); };
            img.src = /^https:/.test(l[1]) ? l[1] : "../assets/icons/item_conversion/" + l[1];
            icons.append(img);
        });
        if (!i.looks.length) icons.append(noIcon());

        var grades = i.money ? [] : gradesOf(i);
        var name = el("div", "name" + (grades.length === 1 ? " g" + grades[0] : ""), label(i));
        if (i.q && (i.q > 1 || i.money || !row)) name.append(" ", el("span", "qty", "×" + i.q.toLocaleString("en-US")));
        text.append(name);

        if (!i.money) {
            var sub = el("div", "sub");
            if (i.un) sub.append(el("span", "", i.kr), " ", el("span", "tag un", "unofficial"), " ");  // Korean only where the English is ours
            if (row && row.n) {
                var b = el("button", "same", row.n + " results for this name");
                b.type = "button";
                b.onclick = function () { reset(); $("search").value = label(i); apply(); };
                sub.append(b);
            }
            if (sub.childNodes.length) text.append(sub);
        }
        box.append(icons, text);
        return box;
    }

    function rowEl(r) {
        var tr = el("tr"), a = el("td"), b = el("td");
        a.append(itemEl(r.f, r));
        if (!r.t) b.append(el("span", "gone", "Removed"));
        else {
            if (r.t.length > 1) b.append(el("div", "pick", "Choose one:"));
            r.t.forEach(function (option, n) {
                if (n) b.append(el("div", "or", "or"));
                option.forEach(function (i) { b.append(itemEl(i)); });
            });
        }
        tr.append(a, b);
        return tr;
    }

    // ---- model ----
    var targets = {};
    rows.forEach(function (r) {
        var after = (r.t || []).reduce(function (x, o) { return x.concat(o); }, []);
        r.targets = after.map(function (i) { return i.kr; }).filter(function (k, n, a) { return a.indexOf(k) === n; });
        after.forEach(function (i) { targets[i.kr] = targets[i.kr] || { name: label(i), n: 0 }; });
        r.targets.forEach(function (k) { targets[k].n++; });
        r.grades = gradesOf(r.f);
        r.text = [r.f].concat(after).map(function (i) { return [i.kr, i.en || ""].concat(i.alt || []).join(" "); }).join(" ").toLowerCase();
    });

    function fill(select, first, options) {
        select.append(new Option(first, ""));
        options.forEach(function (o) { select.append(new Option(o[1], o[0])); });
    }
    fill($("target"), "Converts into: anything", Object.keys(targets)
        .sort(function (a, b) { return targets[b].n - targets[a].n; })
        .map(function (k) { return [k, targets[k].name + " (" + targets[k].n + ")"]; }));
    fill($("grade"), "Any grade", GRADES.map(function (g, n) { return [n, g]; })
        .filter(function (o) { return rows.some(function (r) { return r.grades.indexOf(o[0]) >= 0; }); }));

    var tabs = SECTIONS.map(function (s) {
        var b = el("button", "tab-btn");
        b.type = "button";
        b.onclick = function () { section = s[0]; apply(); };
        $("tabs").append(b);
        return b;
    });

    // ---- filters ----
    function reset() {
        section = "all";
        ["search", "target", "grade"].forEach(function (id) { $(id).value = ""; });
    }

    function apply() {
        var words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean);
        var target = $("target").value, grade = $("grade").value;
        var hits = rows.filter(function (r) {
            return (!target || r.targets.indexOf(target) >= 0) && (!grade || r.grades.indexOf(+grade) >= 0)
                && words.every(function (w) { return r.text.indexOf(w) >= 0; });
        });
        SECTIONS.forEach(function (s, n) {   // tab counts follow the filters
            var c = hits.filter(function (r) { return s[0] === "all" || r.s === s[0]; }).length;
            tabs[n].textContent = s[1] + " (" + c.toLocaleString("en-US") + ")";
            tabs[n].classList.toggle("active", s[0] === section);
            tabs[n].setAttribute("aria-pressed", s[0] === section);
        });
        var shown = hits.filter(function (r) { return section === "all" || r.s === section; });
        var frag = document.createDocumentFragment();
        shown.forEach(function (r) { frag.append(r.el || (r.el = rowEl(r))); });
        $("rows").replaceChildren(frag);
        $("empty").classList.toggle("hidden", shown.length > 0);
        $("status").textContent = shown.length.toLocaleString("en-US") + " of " + rows.length.toLocaleString("en-US");
    }

    var timer;
    $("search").addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(apply, 120); });
    ["target", "grade"].forEach(function (id) { $(id).addEventListener("change", apply); });
    $("reset").onclick = function () { reset(); apply(); };
    apply();
})();
