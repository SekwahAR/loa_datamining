// Quests page (static, hand-edited). Search, filters and counters work on the records in quest_rows.js (window.QUEST_ROWS);
// table rows are drawn from them a page at a time while scrolling. Steps, tabs, NPCs and dialog are files of their own.
const STORAGE_KEY = "loa_completed_quests";
const EXPORT_META_KEY = "loa_completed_quests_export_meta";
const META = window.QUEST_META || { categories: [], zones: {}, dialogKinds: {}, totals: {}, dialogParts: 0 };
const QUESTS = (window.QUEST_ROWS || []).map(q => ({ ...q, id: String(q.i), cont: String(q.co ?? ""), zone: String(q.z || 0) }));
const byId = new Map(QUESTS.map(q => [q.id, q]));
const PAGE = 60;                 // rows drawn at a time

let categories;                  // UI.picker: the category filter
const rowText = new Map();       // quest id -> lowercased text of its row

// ---------- Progress storage (same format as achievements: {id: true}) ----------
function loadCompleted() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
}
function saveCompleted(data) { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }

function loadExportMeta() {
    try { return JSON.parse(localStorage.getItem(EXPORT_META_KEY)) || {}; } catch { return {}; }
}
function updateExportHint() {
    const hint = document.getElementById("export-hint");
    const meta = loadExportMeta();
    hint.textContent = meta.lastExport ? `Last export: ${new Date(meta.lastExport).toLocaleString()}` : "No exports yet";
}
function exportProgress() {
    const payload = { exportedAt: new Date().toISOString(), completed: loadCompleted() };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    a.download = "lost_ark_quest_progress.json";
    a.click();
    localStorage.setItem(EXPORT_META_KEY, JSON.stringify({ lastExport: new Date().toISOString() }));
    updateExportHint();
}
function importProgress(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const data = JSON.parse(e.target.result);
            if (!data.completed || typeof data.completed !== "object") { alert("Invalid progress file"); return; }
            saveCompleted(data.completed);
            refresh();
        } catch { alert("Failed to import progress file"); }
    };
    reader.readAsText(file);
}

function applyCompletedState() {
    const completed = loadCompleted();
    QUESTS.forEach(q => { q.done = completed[q.id] === true; });
    document.querySelectorAll("tr[data-id], .story-list li[data-id]").forEach(row => {
        const done = completed[row.dataset.id] === true;
        row.dataset.completed = done ? "yes" : "no";
        row.classList.toggle("completed", done);
        const cb = row.querySelector(".completed-checkbox");
        if (cb) cb.checked = done;
    });
    renderStoryProgress();
}

// ---------- Main story ----------
function storyItems() { return [...document.querySelectorAll(".story-list li[data-id]")]; }

function renderStoryProgress() {
    const next = storyItems().find(li => li.dataset.completed !== "yes");
    storyItems().forEach(li => li.classList.toggle("st-next", li === next));
    document.querySelectorAll(".chapter").forEach(ch => {
        const items = [...ch.querySelectorAll("li")];
        const done = items.filter(li => li.dataset.completed === "yes").length;
        ch.querySelector(".ch-count").textContent = `${done} / ${items.length}`;
        ch.classList.toggle("ch-done", done === items.length);
    });
    return next;
}

function completeStoryUpTo(id) {
    const items = storyItems();
    const ids = items.slice(0, items.findIndex(li => li.dataset.id === id) + 1).map(li => li.dataset.id);
    const completed = loadCompleted();
    const added = ids.filter(i => completed[i] !== true);
    if (!added.length || !confirm(`Mark ${added.length.toLocaleString()} main story quests as completed?`)) return;
    added.forEach(i => { completed[i] = true; });
    saveCompleted(completed);
    refresh();
}

// ---------- Chains ----------
function chainIds(startId) {
    // every quest reachable backwards (requires) and forwards (unlocks) from startId
    const seen = new Set([startId]);
    const walk = (id, next) => {
        const stack = [id];
        while (stack.length) {
            const q = byId.get(stack.pop());
            if (q) next(q).map(String).forEach(n => {
                if (!seen.has(n)) { seen.add(n); stack.push(n); }
            });
        }
    };
    walk(startId, q => [...(q.rq || []), ...(q.ra || [])]);
    walk(startId, q => q.un || []);
    return seen;
}

// ---------- One table row ----------
const STAR = ' <abbr title="Unofficial translation">*</abbr>';
function questLink(id) {
    const q = byId.get(String(id)), other = (window.QUEST_OTHERS || {})[id];
    if (q) return `<a class="qlink qn qs-${q.s}" href="#q${id}" data-q="${id}" title="${id}">${escapeHtml(q.t)}</a>`;
    if (other) return `<a class="other-page qn qs-${other[1]}" href="quests.html#q${id}" title="${id}, on the NA/EU page">${escapeHtml(other[0])}</a>`;
    return `<a class="qlink" href="#q${id}" data-q="${id}" title="${id}">[missing ${id}]</a>`;
}
const npcLink = name => `<a class="nlink" href="#npcs" title="Every quest with ${escapeHtml(name)}">${escapeHtml(name)}</a>`;
const categoryLabels = new Map(META.categories.map(([key, label]) => [key, label]));

function stepsHtml(id) {
    return (window.QUEST_STEPS[id] || []).map(([step, text, objectives]) =>
        `<li><div class="step-head">Step ${step}${text ? `: ${text}` : ""}</div><ul class="objective-list">${objectives.map(([type, html]) =>
            `<li><span class="obj-type">${escapeHtml(type)}</span> ${html}</li>`).join("")}</ul></li>`).join("");
}

/** anchor: the row links point to (#q<id>), in the All Quests table only. steps: put the steps in as well (for the search text); in the page they are filled in when opened. */
function rowHtml(q, steps = false, anchor = false) {
    const chip = (text, title) => `<span class="chip"${title ? ` title="${escapeHtml(title)}"` : ""}>${text}</span>`;
    const badges = `<span class="qtype cat-${q.c.replace(".", "-")}">${escapeHtml(categoryLabels.get(q.c) || "")}</span>`
        + (q.rep ? chip(q.rep) : "") + (q.ro ? chip("Roster", "Can be progressed only once per Roster") : "")
        + (q.lv ? chip(`Lv ${q.lv}`) : "") + (q.il ? chip(`iLvl ${q.il}`) : "") + (q.cl ? chip("Class only", q.cl) : "")
        + (q.ko ? '<span class="kr" title="No English title in GameMsg (Korean from the client)">KR only</span>' : "");
    const npcs = [["From", q.from], ["Turn in", q.to]].filter(([, names]) => names).map(([label, names]) => `${label}: ${names.map(npcLink).join(", ")}`).join(" · ");
    const chain = [["Requires", q.rq], ["Any of", q.ra], ["Unlocks", q.un]].filter(([, ids]) => ids)
        .map(([label, ids]) => `<div><span class="ch-label">${label}:</span> ${ids.map(questLink).join(", ")}</div>`).join("");
    const page = /kr_quests/.test(location.pathname) ? "kr_achievements.html" : "achievements.html";
    return `<tr${anchor ? ` id="q${q.id}"` : ""} class="${[q.new && "is-new", q.done && "completed", q.id === focusId && "chain-focus"].filter(Boolean).join(" ")}" data-id="${q.id}">
<td class="col-id">${q.id}</td><td class="col-quest"><div class="q-name qn qs-${q.s}" title="${escapeHtml(q.kr || "")}">${escapeHtml(q.t)}${q.star ? STAR : ""}</div><div class="q-badges">${badges}</div>
        ${npcs ? `<div class="q-npcs">${npcs}</div>` : ""}</td><td class="col-desc"><div class="desc-block"><div class="desc-text">${q.d || ""}</div>${q.g ? `<div class="goal">Goal: ${q.g}</div>` : ""}${
    q.st ? `<details class="obj-details" data-qid="${q.id}"><summary>Steps (${q.st})</summary><ol class="step-list">${steps ? stepsHtml(q.id) : ""}</ol></details>` : ""}${
    q.dl ? `<details class="dlg-details${dialogHits.has(q.id) ? " dlg-hit" : ""}" data-qid="${q.id}"><summary>Dialog (${q.dl} lines)</summary><div class="dlg-body"></div></details>` : ""}</div></td>
<td class="col-rewards">${q.rw || '<span class="rw-none">—</span>'}</td><td class="col-region">${escapeHtml(q.cn || "")}<div class="zone">${escapeHtml(q.zn || "")}</div></td><td class="col-chain">${chain}${
    chain ? `<button class="chain-btn" data-q="${q.id}" title="Show every quest before and after this one">Show chain</button>` : ""}${
    q.ach ? `<div class="ach-links"><span class="ch-label">Achievements:</span> ${q.ach.map(([id, name]) => `<a href="${page}#a${id}">${escapeHtml(name)}</a>`).join(", ")}</div>` : ""}</td>
<td class="col-completed"><input type="checkbox" class="completed-checkbox" data-id="${q.id}"${q.done ? " checked" : ""}></td></tr>`;
}

// ---------- Drawing the open table: PAGE rows, more when the end comes near ----------
let focusId = "";                // the quest "Show chain" started from
let dialogHits = new Set();      // quests whose dialog has the searched text
const drawn = {};                // table -> { list, from, to }
const body = table => document.querySelector(`#q-table-${table} > tbody`);

const rowsBetween = (table, from, to) => drawn[table].list.slice(from, to).map(q => rowHtml(q, false, table === "all")).join("");

function draw(table, list, from = 0) {
    const to = Math.min(list.length, from + PAGE);
    drawn[table] = { list, from, to };
    body(table).innerHTML = rowsBetween(table, from, to);
    if (from) body(table).insertAdjacentHTML("afterbegin", `<tr class="rows-above"><td colspan="7"><button type="button" class="btn" data-above="more"></button>
        <button type="button" class="btn" data-above="start">Back to the first quest</button></td></tr>`);
    aboveLabel(table);
    watchEnd();
}
function aboveLabel(table) {
    const button = body(table).querySelector("[data-above=more]"), { from } = drawn[table];
    if (!button) return;
    if (from) button.textContent = `Show ${Math.min(PAGE, from)} of the ${from.toLocaleString()} quests above`;
    else button.closest("tr").remove();
}
function drawBelow() {
    const table = tabs.current, d = drawn[table];
    if (!d || d.to >= d.list.length) return;
    const to = Math.min(d.list.length, d.to + PAGE);
    body(table).insertAdjacentHTML("beforeend", rowsBetween(table, d.to, to));
    d.to = to;
    watchEnd();
}
function drawAbove() {           // keeps what is on screen where it is
    const table = tabs.current, d = drawn[table], first = body(table).querySelector("tr[data-id]"), top = first.getBoundingClientRect().top;
    const from = Math.max(0, d.from - PAGE);
    first.insertAdjacentHTML("beforebegin", rowsBetween(table, from, d.from));
    d.from = from;
    aboveLabel(table);
    window.scrollBy(0, first.getBoundingClientRect().top - top);
}
const endWatcher = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) drawBelow(); }, { rootMargin: "1500px 0px" });
function watchEnd() {            // observing again reports the current state, also when the end is still in view
    const end = document.getElementById("more-rows");
    endWatcher.unobserve(end);
    endWatcher.observe(end);
}

/** Draw the matches of the open table; rows that are still right stay (scroll position, opened steps). */
function showRows(table, list) {
    const d = drawn[table];
    if (!d || d.list.length !== list.length || d.list.some((q, i) => q !== list[i])) { draw(table, list); return; }
    body(table).querySelectorAll("tr[data-id]").forEach(row => {
        row.classList.toggle("chain-focus", row.dataset.id === focusId);
        const details = row.querySelector(".dlg-details");
        if (!details) return;
        details.classList.toggle("dlg-hit", dialogHits.has(row.dataset.id));
        if (details.open) markLines(details);
    });
    watchEnd();
}

// ---------- Data files loaded when first needed, steps and tabs in the background ----------
const loading = {};
function loadData(id) {
    loading[id] = loading[id] || new Promise((resolve, reject) => {
        const src = document.getElementById(id);
        const el = document.createElement("script");
        el.src = `${src.dataset.src}?v=${src.dataset.v}`;
        el.onload = resolve;
        el.onerror = () => { delete loading[id]; reject(new Error("not loaded")); };
        document.head.appendChild(el);
    });
    return loading[id];
}
const dialogParts = [...Array(META.dialogParts).keys()];
let allDialog = false;           // every part of the dialog is here
const loadDialog = id => loadData(`src-dialogs-${id % META.dialogParts}`);
const loadAllDialog = () => Promise.all(dialogParts.map(loadDialog)).then(() => { allDialog = true; });
const loadSteps = () => loadData("src-steps");
const loadTabs = () => loadData("src-tabs").then(() => {
    if (!window.QUEST_TABS) return;
    for (const [tab, html] of Object.entries(window.QUEST_TABS)) if (pane(tab)) pane(tab).querySelector(".tab-body").innerHTML = html;
    window.QUEST_TABS = null;
    tabsReady = true;
    applyCompletedState();
});
let tabsReady = false;

// ---------- Dialog search ----------
let dialogText = null;           // quest id -> lowercased plain dialog, built on the first dialog search
function buildDialogText() {
    if (dialogText) return;
    dialogText = new Map();
    for (const [qid, blocks] of Object.entries(window.QUEST_DIALOGS)) {
        dialogText.set(qid, blocks.map(b => b[3].map(pages => pages.map(plainText).join(" ")).join("\n")).join("\n").toLowerCase());
    }
}
function plainText(h) {
    return h.replace(/<br>/g, " ").replace(/<[^>]*>/g, "")
        .replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function dialogSearchTerm() {
    const raw = document.getElementById("search").value.trim().toLowerCase();
    return document.getElementById("search-dialog").checked && raw && !/^(#|chain:#?)\d+$/.test(raw) ? raw : "";
}

// ---------- NPC tab ----------
const ROLES = { a: "gives", c: "turn in", p: "talks during", o: "other lines" };
const NPC_LIMIT = 100;
function findNpcs(raw) {
    const exact = raw.match(/^"(.+)"$/);
    return window.QUEST_NPCS.filter(([name]) => exact ? name.toLowerCase() === exact[1] : name.toLowerCase().includes(raw));
}
function renderNpcs(found) {
    const open = found.length <= 3 ? " open" : "";
    document.getElementById("npc-list").innerHTML = found.slice(0, NPC_LIMIT).map(([name, quests]) => {
        const items = quests.map(([id, roles]) => {
            return `<li>${byId.has(String(id)) ? questLink(id).replace("</a>", `${byId.get(String(id)).star ? STAR : ""}</a>`) : id}
                <span class="muted">${[...roles].map(r => ROLES[r]).join(", ")}</span></li>`;
        }).join("");
        return `<details class="npc"${open}><summary><b>${escapeHtml(name)}</b> <span class="muted">${quests.length} quest${quests.length > 1 ? "s" : ""}</span></summary><ul>${items}</ul></details>`;
    }).join("") + (found.length > NPC_LIMIT ? `<p class="caption">First ${NPC_LIMIT} shown. Type a name to narrow it down.</p>` : "");
}

// ---------- Tabs that are not a quest table ----------
const pane = tab => document.querySelector(`.tab-pane[data-pane="${tab}"]`);
function filterStory(raw) {
    let shown = 0, total = 0;
    pane("story").querySelectorAll(".chapter").forEach(ch => {
        let n = 0;
        const all = raw && ch.querySelector("summary b").textContent.toLowerCase().includes(raw);
        ch.querySelectorAll("li").forEach(li => {
            const ok = !raw || all || li.dataset.id === raw.replace("#", "") || li.textContent.toLowerCase().includes(raw);
            li.style.display = ok ? "" : "none";
            total++;
            if (ok) n++;
        });
        ch.style.display = n ? "" : "none";
        if (raw && n) ch.open = true;
        shown += n;
    });
    return [shown, total];
}
function filterReputation(raw) {
    const cards = [...pane("rep").querySelectorAll(".rep-card")];
    cards.forEach(card => { card.style.display = !raw || card.textContent.toLowerCase().includes(raw) ? "" : "none"; });
    return [cards.filter(c => c.style.display !== "none").length, cards.length];
}

// ---------- Filtering: every tab, so its name shows how many match ----------
function filterTable() {
    const tab = tabs.current, isTable = tab === "all" || tab === "new", status = document.getElementById("status");
    document.querySelectorAll(".table-only").forEach(el => { el.hidden = !isTable; });
    document.querySelectorAll(".q-table").forEach(t => { t.hidden = t.id !== `q-table-${tab}`; });
    document.querySelectorAll(".tab-pane").forEach(p => { p.hidden = p.dataset.pane !== tab; });
    UI.save();

    const term = dialogSearchTerm();
    if (term && isTable && !allDialog) {
        status.textContent = "Loading dialog…";
        loadAllDialog().then(filterTable, () => { status.textContent = "Dialog could not be loaded"; });
        return;
    }
    const raw = document.getElementById("search").value.trim().toLowerCase();
    if (raw && !window.QUEST_STEPS) loadSteps().then(filterTable, () => { /* the search goes without the steps */ });
    const lists = filterQuests(raw, term);
    const found = { all: [lists.all.length, QUESTS.length], new: [lists.new.length, META.totals.new] };
    if (isTable) showRows(tab, lists[tab]);
    if (tabsReady) {
        if (pane("story")) found.story = filterStory(raw);
        if (pane("rep")) found.rep = filterReputation(raw);
    } else {
        if (!raw) { found.story = [META.totals.story]; found.rep = [META.totals.rep]; }
        if (raw || pane(tab)) loadTabs().then(openStory).then(filterTable, () => { if (pane(tab)) status.textContent = "Could not be loaded"; });
    }
    if (window.QUEST_NPCS) {
        const npcs = findNpcs(raw);
        found.npcs = [npcs.length, window.QUEST_NPCS.length];
        if (tab === "npcs") renderNpcs(npcs);
    } else if (!raw) found.npcs = [META.totals.npcs];
    if (!window.QUEST_NPCS && (tab === "npcs" || raw)) {
        loadData("src-npcs").then(filterTable, () => { document.getElementById("npc-list").textContent = "NPC data could not be loaded."; });
    }
    tabs.counts(Object.fromEntries(Object.entries(found).map(([k, [n]]) => [k, n])));
    if (found[tab]?.length === 2) UI.results(...found[tab], tabs);
    else status.textContent = "Loading…";
}

/** The quests that match, for both tables: { all: [...], new: [...] } */
function filterQuests(raw, term) {
    const value = id => document.getElementById(id).value;
    const fCont = value("filter-continent"), fZone = value("filter-zone"), fCompleted = value("filter-completed"), fDialog = value("filter-dialog");
    if (term && allDialog) buildDialogText();

    const exactId = raw.match(/^#(\d+)$/)?.[1], chainId = raw.match(/^chain:#?(\d+)$/)?.[1];
    const chain = chainId ? chainIds(chainId) : null;
    document.getElementById("chain-info").innerHTML = chain ? `Chain of ${chainId}: ${chain.size} quests <button type="button" class="btn" onclick="clearSearch()">Clear</button>` : "";
    focusId = chainId || "";
    dialogHits = new Set();

    const all = QUESTS.filter(q => {
        if (exactId) return q.id === exactId;
        if (chain) return chain.has(q.id);
        if (categories.hides(q.c)) return false;
        if (fCont !== "any" && q.cont !== fCont) return false;
        if (fZone !== "any" && q.zone !== fZone) return false;
        if (fCompleted !== "any" && q.done !== (fCompleted === "yes")) return false;
        if (fDialog !== "any" && !!q.dl !== (fDialog === "1")) return false;
        if (!raw) return true;
        if (term && allDialog && (dialogText.get(q.id) || "").includes(term)) dialogHits.add(q.id);
        return dialogHits.has(q.id) || searchText(q).includes(raw);
    });
    return { all, new: all.filter(q => q.new) };
}

/** Everything written in the quest's row, steps included. Kept once the steps are here. */
function searchText(q) {
    if (rowText.has(q.id)) return rowText.get(q.id);
    const text = plainText(rowHtml(q, !!window.QUEST_STEPS)).toLowerCase();
    if (window.QUEST_STEPS) rowText.set(q.id, text);
    return text;
}

function markLines(details) {
    const term = dialogSearchTerm();
    details.querySelectorAll(".dlg-line").forEach(line => {
        const text = [...line.children].map(p => plainText(p.innerHTML)).join(" ").toLowerCase();
        line.classList.toggle("hit", !!term && text.includes(term));
    });
}

let searchTimer = null;
function onSearchInput() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(filterTable, 200);
}
function clearSearch() {
    document.getElementById("search").value = "";
    filterTable();
}

function fillZones() {
    const cont = document.getElementById("filter-continent").value;
    const sel = document.getElementById("filter-zone");
    const zones = cont === "any" ? [] : (META.zones[cont] || []);
    sel.replaceChildren();
    sel.innerHTML = `<option value="any">Any</option>` +
        zones.map(([id, name]) => `<option value="${id}">${escapeHtml(name)}</option>`).join("");
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

// ---------- Counters / summary ----------
function renderCategorySummary() {
    const stats = {};
    let total = 0, done = 0, xp = 0, xpMax = 0;
    QUESTS.forEach(q => {
        const c = q.c, isDone = q.done, rx = q.xp || 0;
        stats[c] = stats[c] || { total: 0, completed: 0 };
        stats[c].total++; total++;
        xpMax += rx;
        if (isDone) { stats[c].completed++; done++; xp += rx; }
    });

    const container = document.getElementById("category-summary");
    container.replaceChildren(...META.categories.filter(([key]) => stats[key]).map(([key, label, symbol]) => {
        const { completed, total: all } = stats[key], div = document.createElement("div");
        div.className = "category-item" + (completed === all ? " done" : "");
        div.innerHTML = `${categoryName(label, symbol)} <span>${completed.toLocaleString()} / ${all.toLocaleString()}</span>`;
        return div;
    }));

    const pct = total ? (done / total * 100) : 0;
    document.getElementById("summary-panel").innerHTML = `
        <div class="rank-line"><strong>Completed:</strong> ${done.toLocaleString()} / ${total.toLocaleString()}
            <span class="rank-xp">${pct.toFixed(1)}%</span></div>
        <div class="rank-bar"><div style="width:${pct}%"></div></div>
        <div class="rank-sub">Roster XP from quests: ${xp.toLocaleString()} / ${xpMax.toLocaleString()}</div>`;
}

const categoryName = (label, symbol) => `<b${symbol ? ` class="qn qs-${symbol}"` : ""}>${escapeHtml(label)}</b>`;

function refresh() {
    applyCompletedState();
    renderCategorySummary();
    filterTable();
}

// ---------- Steps and dialog, filled in when opened ----------
function renderSteps(details) {
    const list = details.querySelector(".step-list");
    if (list.childElementCount) return;
    if (window.QUEST_STEPS) { list.innerHTML = stepsHtml(details.dataset.qid); return; }
    list.textContent = "Loading…";
    loadSteps().then(() => renderSteps(details), () => { list.textContent = "Steps could not be loaded."; });
}

function renderDialog(details, loaded = false) {
    const body = details.querySelector(".dlg-body");
    if (body.dataset.done) { markLines(details); return; }
    const blocks = (window.QUEST_DIALOGS || {})[details.dataset.qid] || [];
    if (!blocks.length && !loaded) {
        body.textContent = "Loading…";
        loadDialog(details.dataset.qid).then(() => renderDialog(details, true), () => { body.textContent = "Dialog could not be loaded."; });
        return;
    }
    body.innerHTML = blocks.map(([npc, kind, step, lines]) => {
        const label = (META.dialogKinds[kind] || kind) + (kind === "progress" && step ? ` (step ${step})` : "");
        const linesHtml = lines.map(pages =>
            `<div class="dlg-line">${pages.map(p => `<div class="dlg-page">${p}</div>`).join("")}</div>`).join("");
        return `<div class="dlg-block k-${kind}"><div class="dlg-who"><a class="nlink" href="#npcs">${escapeHtml(npc)}</a> · ${escapeHtml(label)}</div>${linesHtml}</div>`;
    }).join("") || `<div class="muted">No dialog</div>`;
    body.dataset.done = "1";
    markLines(details);
}

// ---------- Navigation ----------
function goToQuest(id) {
    if (!byId.has(id)) return;
    if (tabs.current !== "all") tabs.show("all");
    if (!drawn.all || !drawn.all.list.includes(byId.get(id))) {
        document.getElementById("search").value = "#" + id;
        filterTable();
    }
    if (!document.getElementById("q" + id)) draw("all", drawn.all.list, Math.max(0, drawn.all.list.indexOf(byId.get(id)) - 5));
    const row = document.getElementById("q" + id);
    row.scrollIntoView({ block: "center" });
    row.classList.remove("flash");
    void row.offsetWidth;
    row.classList.add("flash");
    UI.setHash("#q" + id);
}

const tabs = UI.tabs(document.querySelector(".tabs"), tab => {
    openStory();
    filterTable();
});
function openStory() {           // the chapter with the next quest
    const next = tabs.current === "story" && renderStoryProgress();
    if (next) next.closest(".chapter").open = true;
}

function goToNpc(name) {
    document.getElementById("search").value = `"${name}"`;
    tabs.show("npcs");
    window.scrollTo({ top: 0 });
}

function goToReputation(id) {
    if (!tabsReady) { loadTabs().then(() => goToReputation(id), () => {}); return; }
    const card = document.getElementById("rep" + id);
    if (!card) return;
    document.getElementById("search").value = "";
    tabs.show("rep");
    card.scrollIntoView({ block: "center" });
    card.classList.add("flash");
    UI.setHash("#rep" + id);
}

// ---------- Events ----------
document.addEventListener("change", e => {
    const t = e.target;
    if (t.classList.contains("completed-checkbox")) {
        const completed = loadCompleted();
        if (t.checked) completed[t.dataset.id] = true; else delete completed[t.dataset.id];
        saveCompleted(completed);
        applyCompletedState();
        renderCategorySummary();
        return;
    }
    if (t.id === "filter-continent") fillZones();
    if (t.matches(".controls select") || t.id === "search-dialog") filterTable();
});

document.addEventListener("click", e => {
    const link = e.target.closest(".qlink");
    if (link) { e.preventDefault(); goToQuest(link.dataset.q); return; }
    const npc = e.target.closest(".nlink");
    if (npc) { e.preventDefault(); goToNpc(npc.textContent); return; }
    const rep = e.target.closest(".replink");
    if (rep) { e.preventDefault(); goToReputation(rep.hash.slice(4)); return; }
    const upTo = e.target.closest(".st-upto");
    if (upTo) { completeStoryUpTo(upTo.dataset.q); return; }
    const btn = e.target.closest(".chain-btn");
    if (btn) {
        document.getElementById("search").value = "chain:#" + btn.dataset.q;
        tabs.show("all");
        document.getElementById("q" + btn.dataset.q)?.scrollIntoView({ block: "center" });
        return;
    }
    const above = e.target.closest("[data-above]");
    if (above && above.dataset.above === "more") { drawAbove(); return; }
    if (above) { draw(tabs.current, drawn[tabs.current].list); window.scrollTo({ top: 0 }); return; }
    const say = e.target.closest(".say-text");
    if (say) {
        navigator.clipboard.writeText(say.textContent).then(() => {
            say.classList.add("copied");
            setTimeout(() => say.classList.remove("copied"), 800);
        });
    }
});

// a search made for one kind of tab (one NPC, a chain) means nothing in the others: dropped before the tab opens
for (const [type, what] of [["click", ".tab-btn"], ["change", ".tab-pick"]]) {
    document.addEventListener(type, e => {
        const search = document.getElementById("search");
        if (e.target.closest(what) && /^("|chain:)/.test(search.value)) search.value = "";
    }, true);
}

document.addEventListener("toggle", e => {
    if (!e.target.open || !e.target.classList) return;
    if (e.target.classList.contains("dlg-details")) renderDialog(e.target);
    if (e.target.classList.contains("obj-details")) renderSteps(e.target);
}, true);

// Not on window "load": that waits for every icon to download.
function initPage() {
    document.getElementById("search").addEventListener("input", onSearchInput);
    const field = id => document.getElementById(id);
    UI.remember({ q: field("search"), dialog: field("search-dialog"), continent: field("filter-continent"),
                  completed: field("filter-completed"), spoken: field("filter-dialog") });
    fillZones();
    UI.remember({ zone: field("filter-zone") });
    applyCompletedState();
    const present = new Set(QUESTS.map(q => q.c));
    categories = UI.picker(field("filter-category"), META.categories.filter(([key]) => present.has(key)).map(([key, label, symbol]) => [key, categoryName(label, symbol)]),
                           { key: "cat", store: "loa_hidden_quest_categories" + (/kr_quests/.test(location.pathname) ? "_kr" : "") }, filterTable);
    renderCategorySummary();                            // the lists themselves: filterTable, called by the tabs
    updateExportHint();
    const m = location.hash.match(/^#(q|rep)(\d+)$/);
    if (m) (m[1] === "q" ? goToQuest : goToReputation)(m[2]);
}

// Once the first rows are on screen: fetch what the search and the other tabs need, and prepare the search text a bit at a time.
function prepare() {
    const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 50));
    loadTabs().then(filterTable, () => {});
    loadSteps().then(() => {
        let next = 0;
        const work = deadline => {
            while (next < QUESTS.length && deadline.timeRemaining() > 2) searchText(QUESTS[next++]);
            if (next < QUESTS.length) idle(work);
        };
        idle(work);
    }, () => {});
}
initPage();
requestAnimationFrame(() => setTimeout(prepare, 200));
