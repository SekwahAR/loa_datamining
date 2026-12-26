const STORAGE_KEY = "loa_completed_achievements";
const EXPORT_META_KEY = "loa_completed_export_meta";

// Page options written by the generator for the theme format (KR rework of 2026-12-23): hiddenCatsKey, legacyCounts,
// categories {id: name}, themeRewards {id: {xp, title, item}}. Empty = old category format.
const PAGE = window.ACH_PAGE || {};

// Category toggles: ids of hidden categories, remembered per browser
const HIDDEN_CATS_KEY = PAGE.hiddenCatsKey || "loa_hidden_categories";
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
    updateSelectShown();
}

// ---------- "All shown" checkbox in the Completed header: acts on the rows the tab / search / filters leave visible ----------
function shownRows() {
    return [...document.querySelectorAll(".ach-table:not(.hidden) tbody tr[data-id]")].filter(r => r.style.display !== "none");
}

function updateSelectShown() {
    const box = document.querySelector(".ach-table:not(.hidden) .select-shown-box");
    if (!box) return;
    const rows = shownRows();
    const done = rows.filter(r => r.dataset.completed === "yes").length;
    box.checked = rows.length > 0 && done === rows.length;
    box.indeterminate = done > 0 && done < rows.length;
    box.disabled = !rows.length;
}

function toggleShown() {
    const rows = shownRows();
    const open = rows.filter(r => r.dataset.completed !== "yes");
    const mark = open.length > 0;               // something still open: mark it; all done: unmark
    const targets = mark ? open : rows;
    const n = `${targets.length.toLocaleString()} achievement${targets.length === 1 ? "" : "s"}`;
    if (targets.length && confirm(mark ? `Mark ${n} shown as completed?` : `Remove the completed mark from ${n} shown?`)) {
        const completed = loadCompleted();
        targets.forEach(r => { if (mark) completed[r.dataset.id] = true; else delete completed[r.dataset.id]; });
        saveCompleted(completed);
        applyCompletedState();
        renderCategorySummary();
        filterTable();
    }
    updateSelectShown();                        // also puts the box back after Cancel
}

// The whole Completed cell is clickable, not only the box
document.addEventListener("click", e => {
    const cell = e.target.closest("td.col-completed");
    if (cell && !e.target.closest("input")) cell.querySelector(".completed-checkbox")?.click();
});

document.addEventListener("change", e => {
    if (e.target.classList.contains("select-shown-box")) { toggleShown(); return; }
    if (!e.target.classList.contains("completed-checkbox")) return;

    const id = e.target.dataset.id;
    const completed = loadCompleted();
    if (e.target.checked) completed[id] = true; else delete completed[id];
    saveCompleted(completed);
    applyCompletedState();
    renderCategorySummary();
    updateSelectShown();
});

// ---------- Progress from the old address (sekwahar.github.io, until 2026-12-26) ----------
// localStorage is per domain, so a page still on the old one (site-index/progress-transfer) reads it and comes back
// here with #old-progress=<id>.<id>... It is added to the progress already saved here, never replaces it.
const TRANSFER_URL = "https://sekwahar.github.io/loa_transfer/";
const TRANSFER_KEY = "loa_old_progress_done";          // localStorage: moved or dismissed, stop asking
const TRANSFER_ASKED = "loa_old_progress_asked";       // sessionStorage: the user pressed the button in this tab

function transferBanner(title, text, buttons, done) {
    document.getElementById("transfer-banner")?.remove();
    const bar = document.createElement("div");
    bar.id = "transfer-banner";
    bar.className = "transfer-banner" + (done ? " done" : "");
    const body = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = title;
    const span = document.createElement("div");
    span.textContent = text;
    body.append(strong, span);
    bar.append(body);
    buttons.forEach(([label, action]) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = action;
        bar.append(b);
    });
    document.querySelector(".header-grid").after(bar);
}

function closeTransfer() {
    localStorage.setItem(TRANSFER_KEY, "1");
    document.getElementById("transfer-banner")?.remove();
}

function askOldSite() {
    sessionStorage.setItem(TRANSFER_ASKED, "1");
    location.href = TRANSFER_URL + (/kr_achievements/.test(location.pathname) ? "?to=kr" : "?to=na");
}

// Always there next to Export / Import, also after the bar was dismissed
function addTransferButton() {
    const b = document.createElement("button");
    b.textContent = "Import from old site";
    b.title = "Adds the progress saved in this browser before the site moved to vairgrys.fyi. Nothing you ticked here is removed.";
    b.onclick = askOldSite;
    document.querySelector(".progress-buttons .import-btn")?.after(b);
}

function initTransfer() {
    addTransferButton();
    const m = location.hash.match(/^#old-progress=([\d.]*)$/);
    if (!m) {
        if (!localStorage.getItem(TRANSFER_KEY)) {
            transferBanner("Used this tracker before? The site moved to vairgrys.fyi",
                "Your old progress is still saved in this browser. Bring it over in one click; you can also do it later with \"Import from old site\" at the top.",
                [["Bring over my progress", askOldSite], ["No thanks", closeTransfer]]);
        }
        return;
    }
    history.replaceState(null, "", location.pathname + location.search);
    const asked = sessionStorage.getItem(TRANSFER_ASKED);
    sessionStorage.removeItem(TRANSFER_ASKED);

    const ids = m[1].split(".").filter(Boolean);
    if (!ids.length) {
        transferBanner("No old progress found in this browser", "If you tracked it in another browser or device, open this page there.",
            [["Try again", askOldSite], ["Close", closeTransfer]]);
        return;
    }
    const completed = loadCompleted();
    const added = ids.filter(id => completed[id] !== true);
    // Reached through a link instead of the button: ask before changing anything
    if (added.length && !asked && !confirm(`Add ${added.length.toLocaleString()} completed achievements from the old site to your progress?`)) return;
    added.forEach(id => { completed[id] = true; });
    saveCompleted(completed);
    localStorage.setItem(TRANSFER_KEY, "1");
    transferBanner(added.length
        ? `Done: ${added.length.toLocaleString()} completed achievements brought over`
        : "Your old progress is already here", "Use \"Export progress\" if you want a backup file.", [["Close", closeTransfer]], true);
}

// Init as soon as the HTML is parsed (this script is "defer"), NOT on window "load": that waits for all
// ~2,500 icons to download, which took seconds on GitHub Pages.
function initPage() {
    initTransfer();
    applyCompletedState();
    renderCategorySummary();
    filterTable();
    updateExportHint();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPage);
else initPage();


function showTab(btn, tab) {
    document.querySelectorAll(".ach-table").forEach(t => t.classList.toggle("hidden", t.id !== `ach-table-${tab}`));

    document.querySelectorAll(".tab-btn").forEach(b => {
        b.classList.remove("active");
    });

    btn.classList.add("active");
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
    // legacy*: Rank XP of Legacy achievements. Old format: only a preview, not in earned/max. Theme format
    // (PAGE.legacyCounts): already earned ones count, unearned ones can no longer be obtained.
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
    // Completing 100% of some themes (Legacy excluded) gives Rank XP too
    const rewards = Object.entries(PAGE.themeRewards || {});
    if (rewards.length) {
        const stats = computeCategoryStats();
        rewards.forEach(([id, r]) => {
            const s = stats[id];
            max += r.xp;
            if (s && s.completed === s.total) earned += r.xp;
        });
    }
    if (PAGE.legacyCounts) { earned += legacyEarned; max += legacyEarned; }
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

    const legacyLine = PAGE.legacyCounts
        ? `<div class="rank-sub legacy-preview" title="Legacy achievements you already completed keep their Rank XP; the others can no longer be earned. Same 20/30/50 per rarity assumed.">
            From Legacy: ${fmt(legacyEarned)} / ${fmt(legacyMax)} XP (included above)</div>`
        : `<div class="rank-sub legacy-preview" title="Legacy achievements are announced to give Rank XP again (not live yet). Same 20/30/50 per rarity assumed.">
            Legacy (upcoming): +${fmt(legacyEarned)} / ${fmt(legacyMax)} XP
            &rarr; ${fmt(earned + legacyEarned)} / ${fmt(max + legacyMax)}</div>`;

    panel.innerHTML = `
        <div class="rank-line"><strong>Rank:</strong> ${rankName}
            <span class="rank-xp">${fmt(earned)} XP</span></div>
        <div class="rank-bar"><div style="width:${pct}%"></div></div>
        <div class="rank-sub">${nextTxt}</div>
        <div class="rank-sub">Theoretical max: ${fmt(max)} XP (${(max ? earned / max * 100 : 0).toFixed(1)}%)</div>
        ${legacyLine}`;
    panel.title = ranks.map(r =>
        `${r.name}: ${fmt(r.req_total)} XP` + (r.reward_title ? ` - title "${r.reward_title}"` : "") +
        (r.reward_item ? ` + ${r.reward_item}` : "")).join("\n");
}

function renderCategorySummary() {
    renderRankPanel();
    const stats = computeCategoryStats();
    const container = document.getElementById("category-summary");
    container.innerHTML = "";
    container.classList.toggle("themes", !!PAGE.categories);     // longer names: wider columns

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
        const reward = (PAGE.themeRewards || {})[catId];
        if (reward) {
            div.title = "100% reward: " + [reward.xp && `${reward.xp} Rank XP`, reward.title && `title "${reward.title}"`,
                reward.item && `item "${reward.item}"`].filter(Boolean).join(", ") + "\n\n" + container.title;
        }
        div.onclick = e => toggleCategory(catId, e.shiftKey || e.ctrlKey || e.metaKey);
        container.appendChild(div);
    });
}


function getCategoryName(catId) {
    if (PAGE.categories) return PAGE.categories[catId] || catId;
    const row = document.querySelector(`tr[data-cat-main="${catId}"]`);
    if (!row) return catId;
    const cell = row.querySelector(".col-cat");
    return cell ? cell.textContent.split(" / ")[0] : catId;
}
