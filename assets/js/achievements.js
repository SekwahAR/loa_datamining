const STORAGE_KEY = "loa_completed_achievements";
const EXPORT_META_KEY = "loa_completed_export_meta";

// Category toggles: ids of hidden categories (Category1Type), remembered per browser
const HIDDEN_CATS_KEY = "loa_hidden_categories";
let hiddenCategories = loadHiddenCategories();

function loadHiddenCategories() {
    try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_CATS_KEY) || "[]")); }
    catch { return new Set(); }
}

function saveHiddenCategories() {
    try { localStorage.setItem(HIDDEN_CATS_KEY, JSON.stringify([...hiddenCategories])); } catch {}
}

function loadCompleted() {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
}

function saveCompleted(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function saveExportMeta() {
    localStorage.setItem(
        EXPORT_META_KEY,
        JSON.stringify({ lastExport: new Date().toISOString() })
    );
}

function loadExportMeta() {
    try {
        return JSON.parse(localStorage.getItem(EXPORT_META_KEY)) || {};
    } catch {
        return {};
    }
}

function updateExportHint() {
    const hint = document.getElementById("export-hint");
    if (!hint) return;

    const meta = loadExportMeta();
    if (!meta.lastExport) {
        hint.textContent = "No exports yet";
        return;
    }

    const dt = new Date(meta.lastExport);
    hint.textContent = `Last export: ${dt.toLocaleString()}`;
}

function exportProgress() {
    const completed = loadCompleted();
    const payload = {
        exportedAt: new Date().toISOString(),
        completed
    };

    const blob = new Blob(
        [JSON.stringify(payload, null, 2)],
        { type: "application/json" }
    );

    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "lost_ark_achievement_progress.json";
    a.click();

    saveExportMeta();
    updateExportHint();
}

function importProgress(file) {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = e => {
        try {
            const data = JSON.parse(e.target.result);
            if (!data.completed || typeof data.completed !== "object") {
                alert("Invalid progress file");
                return;
            }

            saveCompleted(data.completed);
            applyCompletedState();
            renderCategorySummary();
            filterTable();
        } catch {
            alert("Failed to import progress file");
        }
    };

    reader.readAsText(file);
}


// Progress: {id: true}. Older exports may hold a tier count (number) from the tier-select version: not completed.
function isCompleted(id, completed) {
    return completed[id] === true;
}

function applyCompletedState() {
    const completed = loadCompleted();
    document.querySelectorAll("tr[data-id]").forEach(row => {
        const isDone = isCompleted(row.dataset.id, completed);
        row.dataset.completed = isDone ? "yes" : "no";
        row.classList.toggle("completed", isDone);
        const cb = row.querySelector(".completed-checkbox");
        if (cb) cb.checked = isDone;
    });
}

function filterTable() {
    const text = document.getElementById("search-box").value.toLowerCase();
    const fHidden = document.getElementById("filter-hidden").value;
    const fCompleted = document.getElementById("filter-completed").value;

    document
      .querySelectorAll(".ach-table:not(.hidden) tbody tr")
      .forEach(row => {

        let visible = true;

        if (fHidden !== "any" && row.dataset.hidden !== fHidden) visible = false;
        if (fCompleted !== "any" && row.dataset.completed !== fCompleted) visible = false;
        if (!row.textContent.toLowerCase().includes(text)) visible = false;
        if (hiddenCategories.has(row.dataset.catMain)) visible = false;

        row.style.display = visible ? "" : "none";
    });
}

document.addEventListener("change", e => {
    if (!e.target.classList.contains("completed-checkbox")) return;

    const id = e.target.dataset.id;
    const completed = loadCompleted();
    if (e.target.checked) completed[id] = true; else delete completed[id];
    saveCompleted(completed);
    applyCompletedState();
    renderCategorySummary();
});

// Init as soon as the HTML is parsed (this script is "defer"), NOT on window "load": that waits for all
// ~2,500 icons to download, which took seconds on GitHub Pages.
function initPage() {
    applyCompletedState();
    renderCategorySummary();
    filterTable();
    updateExportHint();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPage);
else initPage();


function showTab(btn, tab) {
    const tableAll = document.getElementById("ach-table-all");
    const tableNew = document.getElementById("ach-table-new");

    tableAll.classList.add("hidden");
    tableNew.classList.add("hidden");

    document.querySelectorAll(".tab-btn").forEach(b => {
        b.classList.remove("active");
    });

    btn.classList.add("active");

    if (tab === "all") {
        tableAll.classList.remove("hidden");
    } else {
        tableNew.classList.remove("hidden");
    }

    filterTable();
}

function computeCategoryStats() {
    const completed = loadCompleted();
    const stats = {};

    document.querySelectorAll("#ach-table-all tbody tr[data-cat-main]").forEach(row => {
        const main = row.dataset.catMain;
        const sub = row.dataset.catSub;
        const id = row.dataset.id;

        if (!stats[main]) {
            stats[main] = {
                total: 0,
                completed: 0,
                subs: {}
            };
        }

        const isDone = row.dataset.completed === "yes";
        stats[main].total++;

        if (isDone) {
            stats[main].completed++;
        }

        if (!stats[main].subs[sub]) {
            stats[main].subs[sub] = { total: 0, completed: 0 };
        }

        stats[main].subs[sub].total++;
        if (isDone) {
            stats[main].subs[sub].completed++;
        }
    });

    return stats;
}

function showAllCategories() {
    hiddenCategories.clear();
    saveHiddenCategories();
    renderCategorySummary();
    filterTable();
}

// click = hide/show this category; shift/ctrl/cmd+click = show only this one
function toggleCategory(catId, only) {
    if (only) {
        const all = Object.keys(computeCategoryStats());
        hiddenCategories = new Set(all.filter(c => c !== catId));
    } else if (hiddenCategories.has(catId)) {
        hiddenCategories.delete(catId);
    } else {
        hiddenCategories.add(catId);
    }
    saveHiddenCategories();
    renderCategorySummary();
    filterTable();
}


// ---------- Rank XP / rank ----------
function computePoints() {
    const completed = loadCompleted();
    // legacy*: preview of the announced change (Legacy achievements giving Rank XP again); not counted in earned/max
    let earned = 0, max = 0, legacyEarned = 0, legacyMax = 0;
    document.querySelectorAll("#ach-table-all tbody tr[data-id]").forEach(row => {
        const lp = parseInt(row.dataset.legacyPoints || "0", 10);
        if (lp) {
            legacyMax += lp;
            if (isCompleted(row.dataset.id, completed)) legacyEarned += lp;
        }
        const pts = parseInt(row.dataset.points || "0", 10);
        if (!pts) return;
        const done = isCompleted(row.dataset.id, completed);
        max += pts;
        if (done) earned += pts;
    });
    return { earned, max, legacyEarned, legacyMax };
}

function renderRankPanel() {
    const panel = document.getElementById("rank-panel");
    const ranks = window.ACH_RANKS || [];
    if (!panel || !ranks.length) return;

    const { earned, max, legacyEarned, legacyMax } = computePoints();
    let current = null, next = ranks[0];
    ranks.forEach((r, i) => {
        if (earned >= r.req_total) { current = r; next = ranks[i + 1] || null; }
    });

    const prevReq = current ? current.req_total : 0;
    const pct = next ? Math.min(100, (earned - prevReq) / (next.req_total - prevReq) * 100) : 100;
    const fmt = n => n.toLocaleString();
    const rankName = current
        ? `<span style="color:${current.color}">${current.name}</span>`
        : `<span class="muted">No rank yet</span>`;
    const nextTxt = next
        ? `Next: <span style="color:${next.color}">${next.name}</span> at ${fmt(next.req_total)}` +
          (next.req_total > max ? ` <span class="warn" title="More than the theoretical max with current data">(unreachable)</span>` : "")
        : "Max rank reached";

    panel.innerHTML = `
        <div class="rank-line"><strong>Rank:</strong> ${rankName}
            <span class="rank-xp">${fmt(earned)} XP</span></div>
        <div class="rank-bar"><div style="width:${pct}%"></div></div>
        <div class="rank-sub">${nextTxt}</div>
        <div class="rank-sub">Theoretical max: ${fmt(max)} XP (${(max ? earned / max * 100 : 0).toFixed(1)}%)</div>
        <div class="rank-sub legacy-preview" title="Legacy achievements are announced to give Rank XP again (not live yet). Same 20/30/50 per rarity assumed.">
            Legacy (upcoming): +${fmt(legacyEarned)} / ${fmt(legacyMax)} XP
            &rarr; ${fmt(earned + legacyEarned)} / ${fmt(max + legacyMax)}</div>`;
    panel.title = ranks.map(r =>
        `${r.name}: ${fmt(r.req_total)} XP` + (r.reward_title ? ` - title "${r.reward_title}"` : "") +
        (r.reward_item ? ` + ${r.reward_item}` : "")).join("\n");
}

function renderCategorySummary() {
    renderRankPanel();
    const stats = computeCategoryStats();
    const container = document.getElementById("category-summary");
    container.innerHTML = "";

    container.title = "Click: hide / show a category\nShift+click: show only that category\nAll: show every category";

    // ALL COUNTER (totals of the categories currently shown)
    let total = 0;
    let completed = 0;
    Object.entries(stats).forEach(([catId, cat]) => {
        if (hiddenCategories.has(catId)) return;
        total += cat.total;
        completed += cat.completed;
    });

    const allDiv = document.createElement("div");
    allDiv.className = "category-item";
    allDiv.innerHTML = `<strong>${hiddenCategories.size ? "Shown" : "All"}</strong>: ${completed} / ${total}`;
    allDiv.onclick = () => showAllCategories();
    if (!hiddenCategories.size) allDiv.classList.add("active");
    container.appendChild(allDiv);

    // CATEGORY TOGGLES
    Object.entries(stats).forEach(([catId, data]) => {
        const div = document.createElement("div");
        div.className = "category-item";
        div.dataset.catMain = catId;
        div.classList.toggle("off", hiddenCategories.has(catId));
        div.innerHTML = `<strong>${getCategoryName(catId)}</strong>: ${data.completed} / ${data.total}`;
        div.onclick = e => toggleCategory(catId, e.shiftKey || e.ctrlKey || e.metaKey);
        container.appendChild(div);
    });
}


function getCategoryName(catId) {
    const row = document.querySelector(`tr[data-cat-main="${catId}"]`);
    if (!row) return catId;
    const cell = row.querySelector(".col-cat");
    return cell ? cell.textContent.split(" / ")[0] : catId;
}
