// Item conversions: renders the embedded rows {s: section, f: before item, t: after options, n: rows with that name}.
// Item = {kr, en, un: unofficial English, b: binding (r roster, c character, none = tradable), q: quantity, alt: other Korean names, looks: [[grade, icon]], money}.
(function () {
    var rows = JSON.parse(document.getElementById("conversion-data").textContent);
    var $ = function (id) { return document.getElementById(id); };
    var GRADES = ["Normal", "Uncommon", "Rare", "Epic", "Legendary", "Relic", "Ancient", "Esther"];
    var SECTIONS = [["all", "All"], ["item", "Becomes items"], ["money", "Becomes silver"], ["removed", "Removed"]];
    var BINDS = { r: "Roster bound", c: "Character bound", "": "Tradable" };
    var section = "all";

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    function label(i) { return i.en || i.kr; }
    function only(i) {   // show this item (exact name + binding), all other filters off
        reset();
        if (i.money) $("target").value = targetKey(i);   // currency: an ore is also called Silver
        else $("search").value = '"' + label(i) + '" ' + BINDS[i.b || ""].toLowerCase();
        apply();
    }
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
        var name = el("div", "name" + (grades.length === 1 ? " g" + grades[0] : "")), link = el("button", "pickitem", label(i));
        link.type = "button"; link.title = "Show only this item";
        link.onclick = function () { only(i); };
        name.append(link);
        if (i.q && (i.q > 1 || i.money || !row)) name.append(" ", el("span", "qty", "×" + i.q.toLocaleString("en-US")));
        if (!i.money) name.append(" ", el("span", "tag " + (i.b ? "bound" : "trade"), BINDS[i.b || ""]));
        text.append(name);

        if (!i.money) {
            var sub = el("div", "sub");
            if (i.un) sub.append(el("span", "", i.kr), " ", el("span", "tag un", "unofficial"), " ");  // Korean only where the English is ours
            if (row && row.n) {
                var b = el("button", "same", row.n + " results for this name");
                b.type = "button";
                b.onclick = function () { only(i); };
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
    function targetKey(i) { return i.kr + "|" + (i.b || ""); }
    var targets = {};
    rows.forEach(function (r) {
        var after = (r.t || []).reduce(function (x, o) { return x.concat(o); }, []);
        r.targets = after.map(targetKey).filter(function (k, n, a) { return a.indexOf(k) === n; });
        after.forEach(function (i) {
            var k = targetKey(i);
            targets[k] = targets[k] || { name: label(i), b: i.b, money: i.money, n: 0 };
        });
        r.targets.forEach(function (k) { targets[k].n++; });
        r.grades = gradesOf(r.f);
        r.items = [r.f].concat(after).map(function (i) {
            var names = [i.kr, i.en || ""].concat(i.alt || []).map(function (n) { return n.toLowerCase(); });
            return { names: names, text: names.join(" "), bind: i.b || "", money: i.money };
        });
    });

    function fill(select, first, options) {
        select.append(new Option(first, ""));
        options.forEach(function (o) { select.append(new Option(o[1], o[0])); });
    }
    fill($("target"), "Converts into: anything", Object.keys(targets)
        .sort(function (a, b) { return targets[b].n - targets[a].n; })
        .map(function (k) {
            var t = targets[k], both = Object.keys(targets).filter(function (o) { return targets[o].name === t.name; }).length > 1;
            return [k, t.name + (both ? ", " + BINDS[t.b || ""].toLowerCase() : "") + " (" + t.n + ")"];
        }));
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

    // "a b, c": rows with an item matching (a and b) or c. "quoted" = the exact name; roster bound / character bound / bound / tradable
    // (unbound) = binding of that same item. A comma between digits belongs to the name (1,640).
    var BINDING = { bound: "rc", untradable: "rc", untradeable: "rc", unbound: "", tradable: "", tradeable: "" };
    function parse(query) {
        var terms = [{ words: [] }], re = /"([^"]*)"?|\b(roster|char|character)[ -]bound\b|((?:(?<=\d),(?=\d)|[^\s,"])+)|,/g, m;
        while ((m = re.exec(query.toLowerCase()))) {
            var t = terms[terms.length - 1];
            if (m[2]) t.bound = m[2].charAt(0);
            else if (m[3]) { if (BINDING.hasOwnProperty(m[3])) t.bound = BINDING[m[3]]; else t.words.push(m[3]); }
            else if (m[1] !== undefined) { if (m[1].trim()) t.exact = m[1].trim(); }
            else terms.push({ words: [] });
        }
        return terms.filter(function (t) { return t.words.length || t.exact || t.bound !== undefined; });
    }
    function itemMatches(i, t) {
        return (t.bound === undefined || (!i.money && (t.bound ? i.bind && t.bound.indexOf(i.bind) >= 0 : !i.bind))) && (!t.exact || i.names.indexOf(t.exact) >= 0)
            && t.words.every(function (w) { return i.text.indexOf(w) >= 0; });
    }

    function apply() {
        var terms = parse($("search").value);
        var target = $("target").value, grade = $("grade").value;
        var hits = rows.filter(function (r) {
            return (!target || r.targets.indexOf(target) >= 0) && (!grade || r.grades.indexOf(+grade) >= 0)
                && (!terms.length || terms.some(function (t) {
                    return r.items.some(function (i) { return itemMatches(i, t); });
                }));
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
