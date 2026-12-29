// Quests page (static, hand-edited). Structure follows Achievements/assets/js/achievements.js.
const STORAGE_KEY = "loa_completed_quests";
const EXPORT_META_KEY = "loa_completed_quests_export_meta";
const META = window.QUEST_META || { categories: [], zones: {}, dialogKinds: {} };

let categories;                  // UI.picker: the category filter
const rowText = new Map();       // row -> lowercased text (built once; textContent on 4k rows is slow)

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

function allRows() { return document.querySelectorAll("#q-table-all tbody tr[data-id]"); }

function applyCompletedState() {
    const completed = loadCompleted();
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
    const byId = new Map();
    allRows().forEach(r => byId.set(r.dataset.id, r));
    const seen = new Set([startId]);
    const walk = (id, attr) => {
        const stack = [id];
        while (stack.length) {
            const r = byId.get(stack.pop());
            if (!r) continue;
            (r.dataset[attr] || "").split(" ").filter(Boolean).forEach(n => {
                if (!seen.has(n)) { seen.add(n); stack.push(n); }
            });
        }
    };
    walk(startId, "req");
    walk(startId, "next");
    return seen;
}

// ---------- Data files loaded when first needed (3 MB of dialog would slow down every visit) ----------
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
            const title = document.querySelector(`#q${id} .q-name`);
            const style = title ? title.className.replace("q-name", "") : "";
            return `<li><a class="qlink${style}" href="#q${id}" data-q="${id}">${title ? title.innerHTML : id}</a>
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
    if (term && isTable && !window.QUEST_DIALOGS) {
        status.textContent = "Loading dialog…";
        loadData("src-dialogs").then(filterTable, () => { status.textContent = "Dialog could not be loaded"; });
        return;
    }
    const raw = document.getElementById("search").value.trim().toLowerCase();
    const found = { all: filterQuests("all", raw, term) };
    if (document.getElementById("q-table-new")) found.new = filterQuests("new", raw, term);
    if (pane("story")) found.story = filterStory(raw);
    if (pane("rep")) found.rep = filterReputation(raw);
    if (window.QUEST_NPCS) {
        const npcs = findNpcs(raw);
        found.npcs = [npcs.length, window.QUEST_NPCS.length];
        if (tab === "npcs") renderNpcs(npcs);
    } else if (tab === "npcs" || raw) {
        loadData("src-npcs").then(filterTable, () => { document.getElementById("npc-list").textContent = "NPC data could not be loaded."; });
    }
    tabs.counts(Object.fromEntries(Object.entries(found).map(([k, [n]]) => [k, n])));
    if (found[tab]) UI.results(...found[tab], tabs);
    else status.textContent = "Loading…";
}

function filterQuests(table, raw, term) {
    const value = id => document.getElementById(id).value;
    const fCont = value("filter-continent"), fZone = value("filter-zone"), fCompleted = value("filter-completed"), fDialog = value("filter-dialog");
    if (term && window.QUEST_DIALOGS) buildDialogText();

    const exactId = raw.match(/^#(\d+)$/)?.[1], chainId = raw.match(/^chain:#?(\d+)$/)?.[1];
    const chain = chainId ? chainIds(chainId) : null;
    if (table === "all") {
        document.getElementById("chain-info").innerHTML = chain ? `Chain of ${chainId}: ${chain.size} quests <button type="button" class="btn" onclick="clearSearch()">Clear</button>` : "";
    }

    let shown = 0, total = 0;
    document.querySelectorAll(`#q-table-${table} tbody tr[data-id]`).forEach(row => {
        let ok = true;
        if (exactId) ok = row.dataset.id === exactId;
        else if (chain) ok = chain.has(row.dataset.id);
        else {
            if (categories.hides(row.dataset.cat)) ok = false;
            if (ok && fCont !== "any" && row.dataset.cont !== fCont) ok = false;
            if (ok && fZone !== "any" && row.dataset.zone !== fZone) ok = false;
            if (ok && fCompleted !== "any" && row.dataset.completed !== fCompleted) ok = false;
            if (ok && fDialog !== "any" && row.dataset.dlg !== fDialog) ok = false;
            if (ok && raw) {
                if (!rowText.has(row)) rowText.set(row, row.textContent.toLowerCase());
                ok = rowText.get(row).includes(raw);
                if (term && dialogText) {
                    const hit = (dialogText.get(row.dataset.id) || "").includes(term);
                    markDialogHit(row, hit);
                    ok = ok || hit;
                }
            }
        }
        row.classList.toggle("chain-focus", !!chain && row.dataset.id === chainId);
        row.style.display = ok ? "" : "none";
        total++;
        if (ok) shown++;
    });
    return [shown, total];
}

function markDialogHit(row, hit) {
    const details = row.querySelector(".dlg-details");
    if (!details) return;
    details.classList.toggle("dlg-hit", hit);
    if (details.open) markLines(details);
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
    allRows().forEach(row => {
        const c = row.dataset.cat;
        const isDone = row.dataset.completed === "yes";
        const rx = parseInt(row.dataset.xp || "0", 10);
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

// ---------- Dialog (lazy, from data/quest_dialogs.js) ----------
function renderDialog(details) {
    const body = details.querySelector(".dlg-body");
    if (body.dataset.done) { markLines(details); return; }
    if (!window.QUEST_DIALOGS) {
        body.textContent = "Loading…";
        loadData("src-dialogs").then(() => renderDialog(details), () => { body.textContent = "Dialog could not be loaded."; });
        return;
    }
    const blocks = (window.QUEST_DIALOGS || {})[details.dataset.qid] || [];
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
    let row = document.getElementById("q" + id);
    if (!row) return;
    if (tabs.current !== "all") tabs.show("all");
    if (row.style.display === "none") {
        document.getElementById("search").value = "#" + id;
        filterTable();
    }
    row.scrollIntoView({ block: "center" });
    row.classList.remove("flash");
    void row.offsetWidth;
    row.classList.add("flash");
    UI.setHash("#q" + id);
}

const tabs = UI.tabs(document.querySelector(".tabs"), tab => {
    if (tab === "story") {
        const next = renderStoryProgress();
        if (next) next.closest(".chapter").open = true;
    }
    filterTable();
});

function goToNpc(name) {
    document.getElementById("search").value = `"${name}"`;
    tabs.show("npcs");
    window.scrollTo({ top: 0 });
}

function goToReputation(id) {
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
        btn.closest("tr").scrollIntoView({ block: "center" });
        return;
    }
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
    if (e.target.classList && e.target.classList.contains("dlg-details") && e.target.open) renderDialog(e.target);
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
    const present = new Set([...allRows()].map(r => r.dataset.cat));
    categories = UI.picker(field("filter-category"), META.categories.filter(([key]) => present.has(key)).map(([key, label, symbol]) => [key, categoryName(label, symbol)]),
                           { key: "cat", store: "loa_hidden_quest_categories" + (/kr_quests/.test(location.pathname) ? "_kr" : "") }, filterTable);
    renderCategorySummary();                            // the lists themselves: filterTable, called by the tabs
    updateExportHint();
    const m = location.hash.match(/^#(q|rep)(\d+)$/);
    if (m) (m[1] === "q" ? goToQuest : goToReputation)(m[2]);
}
initPage();
