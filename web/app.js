const $ = (s) => document.querySelector(s);
function roundHalfEven(x, d) {
  const f = 10 ** d, y = x * f, fl = Math.floor(y), diff = y - fl;
  if (Math.abs(diff - 0.5) < 1e-9) return (fl % 2 === 0 ? fl : fl + 1) / f;
  return Math.round(y) / f;
}
const pct = (v, d = 0) => (v == null ? "—" : roundHalfEven(v * 100, d).toFixed(d) + "%");
const num = (v, d = 1) => (v == null ? "—" : Number(v).toFixed(d));
const titleCase = (s) => String(s || "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DISPLAY_TEAM = { "MIBR (1)": "MIBR" };
const teamName = (t) => DISPLAY_TEAM[t] || t;

const LAYERS = {
  attack: [
    { key: "plant", label: "Plants", color: "#ffb454" },
    { key: "firstkill", label: "First bloods", color: "#c9f450" },
    { key: "death", label: "Deaths", color: "#ff6d6d" },
    { key: "util", label: "Utility casts", color: "#55d6ff" },
  ],
  defense: [
    { key: "opp_plant", label: "Opponent plants", color: "#ffb454" },
    { key: "firstkill", label: "First bloods", color: "#c9f450" },
    { key: "death", label: "Deaths", color: "#ff6d6d" },
    { key: "util", label: "Utility casts", color: "#55d6ff" },
  ],
};

const state = { view: "scout", team: "NRG", map: "lotus", side: "attack", layer: "plant" };
const U = { team: "NRG", map: "lotus", side: "attack", agent: "", ability: "", bucket: "all", cell: null };
const W = { team: "Evil Geniuses", map: "icebox", side: "defense", weapon: "operator" };
let DATA = null;
let TACTICS = null;
let BACKTEST = null;
let FINDING = null;
let BRIEFING = null;
let MODAL = null;
let modalReturnFocus = null;
let QUEUE = [];
let mapImgReady = false;
let uImgSlug = null;
let wImgSlug = null;
let LAST_HASH = "";
const QKEY = "sightline-review-queue-v2";
const QUEUE_KINDS = new Set(["utility", "weapon", "self", "scout", "defense"]);
const SHARE_NOTE_DEFAULT = "Copy share link packs the queued rounds into the URL itself. Another analyst can open it in a fresh browser; no account or server is involved.";
const VIEWS = ["scout", "utility", "weapons", "review", "self", "methods"];
const WEAPON_LABEL = { operator: "Operator", odin: "Odin" };
const BUCKET_LABEL = { all: "all times", pre: "pre-barrier", early: "0–30s", mid: "30–60s", late: "60s+" };
const BUCKET_ORDER = ["pre", "early", "mid", "late"];
const GROUP_COLOR = { placeable: "#c9f450", recon: "#55d6ff", smokes: "#b59bff", flashes: "#ffb454", stall: "#ff9a7a", other: "#85938c" };
const mapName = (m) => DATA?.maps?.[m]?.name || titleCase(m);
const sideLabel = (s) => s === "attack" ? "attack" : "defense";
const pct1 = (v) => (v == null ? "—" : roundHalfEven(v * 100, 1).toFixed(1) + "%");
const ratioPct1 = (c, r) => (r ? pct1(c / r) : "—");
const signedPct = (v) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)} pts`;

/* ---------- review queue ---------- */
function loadQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem(QKEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((x) => x && x.id).map((x) => ({ ...x, reasons: Array.isArray(x.reasons) ? x.reasons : [], filters: Array.isArray(x.filters) ? x.filters : [] }));
  } catch { return []; }
}
function saveQueue() {
  try { localStorage.setItem(QKEY, JSON.stringify(QUEUE)); } catch {}
  updateQueueCount();
}
function b64urlEncode(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = ""; bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(text) {
  const pad = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const bin = atob(pad); const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function queueShareUrl() {
  const compact = QUEUE.map((x) => [x.id, x.kind, x.date || "", x.series || "", x.game || "", x.round, x.side || "", x.won === true ? 1 : x.won === false ? 0 : 2, x.team || "", x.map || "", x.title || "", x.reasons || [], x.filters || [], x.seriesId || "", x.gameId || "", x.priority || ""]);
  const url = new URL(location.href);
  url.hash = `view=review&queue=${b64urlEncode(JSON.stringify(compact))}`;
  return url.toString();
}
function updateShareNote() {
  const el = $("#q-share-note");
  if (!el) return;
  const btn = $("#q-share");
  if (!QUEUE.length) {
    el.textContent = SHARE_NOTE_DEFAULT;
    el.classList.remove("warn");
    if (btn) btn.textContent = "Copy share link";
    return;
  }
  const len = queueShareUrl().length;
  const count = `${QUEUE.length} round${QUEUE.length === 1 ? "" : "s"}`;
  if (len > 8000) {
    el.textContent = `Copy share link packs the queue into the URL itself. This ${count} link is ${len.toLocaleString()} characters. Chat apps and form fields often cut links this long; download Markdown instead for large queues.`;
    el.classList.add("warn");
    if (btn) btn.textContent = `Copy long link (${len.toLocaleString()} chars)`;
  } else if (len > 4000) {
    el.textContent = `Copy share link packs the queue into the URL itself. This ${count} link is ${len.toLocaleString()} characters; some chat apps truncate links above 4,000 characters. Download Markdown if the link will not fit.`;
    el.classList.add("warn");
    if (btn) btn.textContent = "Copy share link";
  } else {
    el.textContent = `${SHARE_NOTE_DEFAULT} This ${count} link is ${len.toLocaleString()} characters.`;
    el.classList.remove("warn");
    if (btn) btn.textContent = "Copy share link";
  }
}
function normalizeSharedRow(row) {
  if (!row || typeof row !== "object") return null;
  const src = Array.isArray(row) ? {
    id: row[0], kind: row[1], date: row[2], series: row[3], game: row[4], round: row[5], side: row[6],
    won: row[7] === 1 ? true : row[7] === 0 ? false : null, team: row[8], map: row[9], title: row[10],
    reasons: row[11], filters: row[12], seriesId: row[13], gameId: row[14], priority: row[15],
  } : row;
  const id = typeof src.id === "string" ? src.id.trim() : "";
  const kind = String(src.kind || "");
  const round = Number(src.round);
  if (!id || !QUEUE_KINDS.has(kind) || !Number.isFinite(round)) return null;
  return {
    ...src, id, kind, round,
    date: typeof src.date === "string" ? src.date : "",
    series: typeof src.series === "string" ? src.series : "",
    game: src.game ?? "",
    side: src.side === "attack" || src.side === "defense" ? src.side : "",
    won: src.won === true || src.won === 1 ? true : src.won === false || src.won === 0 ? false : null,
    team: typeof src.team === "string" ? src.team : "",
    map: typeof src.map === "string" ? src.map : "",
    title: typeof src.title === "string" ? src.title : "",
    reasons: Array.isArray(src.reasons) ? src.reasons.filter((r) => typeof r === "string" && r) : [],
    filters: Array.isArray(src.filters) ? src.filters.filter((f) => typeof f === "string" && f) : [],
    seriesId: typeof src.seriesId === "string" ? src.seriesId : "",
    gameId: typeof src.gameId === "string" ? src.gameId : "",
    priority: src.priority ?? null,
    added: src.added || new Date().toISOString(),
  };
}
function hydrateQueueFromHash(h) {
  const raw = h.get("queue");
  if (!raw) return { added: 0, skipped: 0 };
  try {
    const parsed = JSON.parse(b64urlDecode(raw));
    if (!Array.isArray(parsed)) return { added: 0, skipped: 0 };
    let added = 0, skipped = 0;
    for (const row of parsed) {
      const it = normalizeSharedRow(row);
      if (!it) { skipped++; continue; }
      const prev = QUEUE.find((x) => x.id === it.id);
      if (prev) {
        for (const r of it.reasons) if (!prev.reasons.includes(r)) prev.reasons.push(r);
        for (const f of it.filters) if (!prev.filters.includes(f)) prev.filters.push(f);
        if (!prev.title && it.title) prev.title = it.title;
        if (!prev.priority && it.priority) prev.priority = it.priority;
        if (kindRank(it.kind) > kindRank(prev.kind)) prev.kind = it.kind;
      } else {
        QUEUE.push(it);
        added++;
      }
    }
    saveQueue();
    return { added, skipped };
  } catch { return { added: 0, skipped: 0 }; }
}
function sharedQueueToast(result) {
  const parts = [];
  if (result.added) parts.push(`${result.added} shared round${result.added === 1 ? "" : "s"} added to review queue`);
  if (result.skipped) parts.push(`${result.skipped} invalid row${result.skipped === 1 ? "" : "s"} skipped`);
  if (parts.length) toast(parts.join(" · "));
}
function updateQueueCount() {
  const el = $("#nav-queue-count");
  if (!el) return;
  el.textContent = String(QUEUE.length);
  el.classList.toggle("zero", !QUEUE.length);
}
function kindRank(k) { return k === "defense" ? 4 : k === "weapon" ? 2 : k === "self" ? 3 : k === "utility" ? 1 : 0; }
function queueItemTier(it) { return it.kind === "defense" && it.priority ? 0 : 1; }
function compareQueueOrder(a, b) {
  const ta = queueItemTier(a), tb = queueItemTier(b);
  if (ta !== tb) return ta - tb;
  if (ta === 0) return Number(a.priority) - Number(b.priority) || String(a.id).localeCompare(String(b.id));
  return String(b.date + b.id).localeCompare(String(a.date + a.id));
}
function queueAddRound(round, kind, reason, extra = {}) {
  if (!round || !round.id) return false;
  let item = QUEUE.find((x) => x.id === round.id);
  const filterLine = extra.filter || "";
  if (!item) {
    item = {
      id: round.id, kind, date: round.date || "", seriesId: round.seriesId || "", series: round.series || "",
      gameId: round.gameId || "", game: round.game, round: round.round, side: round.side || extra.side || "",
      won: round.won, team: extra.team || state.team, map: extra.map || state.map,
      title: extra.title || round.detail || "", reasons: [], filters: [], priority: extra.priority ?? null, added: new Date().toISOString(),
    };
    QUEUE.push(item);
  } else {
    if (kindRank(kind) > kindRank(item.kind)) item.kind = kind;
    if (!item.title && (extra.title || round.detail)) item.title = extra.title || round.detail;
    if (!item.priority && extra.priority) item.priority = extra.priority;
  }
  if (reason && !item.reasons.includes(reason)) item.reasons.push(reason);
  if (filterLine && !item.filters.includes(filterLine)) item.filters.push(filterLine);
  return true;
}
function addRoundsToQueue(rounds, kind, makeReason, extra = {}) {
  let added = 0;
  for (const r of rounds) if (queueAddRound(r, kind, makeReason(r), extra)) added++;
  saveQueue();
  return added;
}
function queueAddSelfLosses() {
  const { losses } = tacticalReview();
  if (!losses.length) return;
  const before = QUEUE.length;
  const filters = "Self scout · Cloud9 on Lotus · lost even-player B plants";
  addRoundsToQueue(losses, "self", (r) => `Lost even-player Lotus B post-plant (${r.alivePlant}v${r.aliveDef} at plant${r.firstBlood === true ? ", Cloud9 first blood" : r.firstBlood === false ? ", opponent first blood" : ""})`, { team: "Cloud9", map: "lotus", side: "attack", filter: filters });
  const added = QUEUE.length - before;
  toast(added ? `${added} new self-scout round${added === 1 ? "" : "s"} added to review queue` : `All ${losses.length} even-player B rounds are already in the review queue`);
  updateQueueCount();
}
function queueAddLostSiteRounds(rows, site) {
  const before = QUEUE.length;
  const filters = `Self scout · Cloud9 on Lotus · lost ${site}-site plants`;
  addRoundsToQueue(rows, "self", (r) => `Lost Lotus ${site}-site post-plant (${r.alivePlant}v${r.aliveDef} at plant${r.firstBlood === true ? ", Cloud9 first blood" : r.firstBlood === false ? ", opponent first blood" : ""})`, { team: "Cloud9", map: "lotus", side: "attack", filter: filters });
  const added = QUEUE.length - before;
  saveQueue();
  updateQueueCount();
  return added;
}
function queueAddFinding(f) {
  if (!f) return;
  const o = f.observed, b = f.baseline, g = f.gapPp > 0 ? `+${f.gapPp.toFixed(1)}` : f.gapPp.toFixed(1);
  const filters = `Opponent brief · ${f.label} · ${teamName(f.team)} on ${mapName(f.map)} · ${sideLabel(f.side)}`;
  const reason = `Grade ${f.evidence?.grade || "—"} · ${o.converted}/${o.rounds} (${ratioPct1(o.converted, o.rounds)}) vs ${b.converted}/${b.rounds} (${ratioPct1(b.converted, b.rounds)}) · ${g} pts · ${o.series} series`;
  const rows = f.rounds || [];
  const n = addRoundsToQueue(rows, "scout", () => reason, { team: f.team, map: f.map, side: f.side, filter: filters });
  toast(`${n} round${n === 1 ? "" : "s"} in review queue`);
}
function removeQueueItem(id) {
  QUEUE = QUEUE.filter((x) => x.id !== id);
  saveQueue();
  renderQueueView();
}
function queueMarkdown() {
  const byTeam = {};
  for (const it of QUEUE) {
    const k = `${teamName(it.team || "—")} · ${mapName(it.map || "—")} · ${sideLabel(it.side || "attack")}`;
    (byTeam[k] = byTeam[k] || []).push(it);
  }
  const limits = [
    "- Utility marks are the caster's position at activation, not the deployed object's position or landing point.",
    "- Operator and Odin rows are observed kills and damage events only. The feed has no buy-phase inventory, purchases or uneventful holds.",
    "- Self-scout post-plant rows are a review target from an exploratory finding, not a causal claim.",
  ];
  if (QUEUE.some((x) => x.kind === "defense")) {
    limits.push("- Defense-review rows are a worked example from a descriptive record; they set a review target, not a cause.");
  }
  const lines = [
    "# Sightline review queue",
    "",
    `Generated ${todayLocal()} · ${QUEUE.length} round${QUEUE.length === 1 ? "" : "s"} · 2025 VCT Americas GRID sample`,
    "",
    "## Coverage in this queue",
    ...(Object.keys(byTeam).length ? Object.entries(byTeam).map(([k, v]) => {
      const series = new Set(v.map((x) => x.seriesId || x.series).filter(Boolean)).size;
      const dates = v.map((x) => x.date).filter(Boolean).sort();
      const span = dates.length ? ` · ${dates[0]} to ${dates[dates.length - 1]}` : "";
      return `- ${k}: ${v.length} round${v.length === 1 ? "" : "s"} · ${series} series${span}`;
    }) : ["- Empty queue."]),
    "",
    "## Limits carried with every round",
    ...limits,
    "",
    "## Rounds to watch",
    "",
  ];
  if (!QUEUE.length) lines.push("_No rounds queued._");
  [...QUEUE].sort(compareQueueOrder).forEach((it, i) => {
    lines.push(`### ${i + 1}. ${it.date} · ${it.series} · Game ${it.game} Round ${it.round}`);
    lines.push(`- Team: ${teamName(it.team)} · Map: ${mapName(it.map)} · Side: ${it.side} · Result: ${it.won === true ? "won" : it.won === false ? "lost" : "n/a"}`);
    lines.push(`- Round id: ${it.id}`);
    if (it.title) lines.push(`- Detail: ${it.title}`);
    if (it.filters.length) lines.push(`- Filters: ${it.filters.join("; ")}`);
    for (const r of it.reasons) lines.push(`- Why it is here: ${r}`);
    lines.push("");
  });
  return lines.join("\n");
}
function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function roundReviewQuestion(it) {
  const text = `${it.title || ""} ${(it.reasons || []).join(" ")}`.toLowerCase();
  if (text.includes("comparison a") || text.includes("5v4 at plant")) return "From 0:49 to 1:13, what does the VOD show between the 5v4 plant state and Cloud9's first post-plant kill? Name one repeatable action.";
  if (text.includes("comparison b") || text.includes("3v1 at 0:46")) return "What information or utility did Ethan have before the OXY kill at 0:53, and was it traded?";
  if (text.includes("behind-state") || text.includes("4v5 at plant")) return "Between 1:09 and 1:38, which Cloud9 post-plant kill most changed the 4v5, and what setup does the VOD show?";
  if (text.includes("no-plant") || text.includes("no plant")) {
    if (it.won === true) return "By 1:18 Cloud9 has five kills and no plant: where was NRG's last player, and what map control or utility did Cloud9 have?";
    return "At 1:00 NRG has five kills, Cloud9 one, no plant: what was Cloud9's last known position, and what options did NRG have?";
  }
  if (it.kind === "utility") return "Did the recorded cast change the next duel, or did the team win without it?";
  if (it.kind === "weapons") return "Was the engagement set up by utility or a timing read, and could it be repeated?";
  if (it.kind === "scout") return "Which part of this round would you copy, and which part depends on the opponent's mistake?";
  return "What single VOD detail would change how you defend this round next time?";
}

function practiceRunOfShow(n) {
  if (!n) return ["- No rounds queued; nothing to time."];
  let slots;
  if (n >= 3) {
    slots = [
      ["0:00–2:00", "Round 1 — name the first duel or utility exchange"],
      ["2:00–5:00", "Round 2 — the contrast round; spend the extra minute on the turn"],
      ["5:00–7:00", "Round 3 — check whether the same pattern repeats"],
      ["7:00–10:00", "Close — compare notes, name one rehearsal and one owner"],
    ];
  } else if (n === 2) {
    slots = [
      ["0:00–4:00", "Round 1 — watch and mark"],
      ["4:00–7:00", "Round 2 — watch and mark"],
      ["7:00–10:00", "Close — compare notes, name one rehearsal and one owner"],
    ];
  } else {
    slots = [
      ["0:00–7:00", "Round 1 — watch, mark and name the counter"],
      ["7:00–10:00", "Close — name one rehearsal and one owner"],
    ];
  }
  const out = slots.map(([t, label]) => `- ${t} ${label}`);
  if (n > 3) out.push(`- Overflow / cut first if time runs short: rounds 4–${n} (${n - 3} remaining).`);
  return out;
}

function practiceBlockMarkdown() {
  const ordered = [...QUEUE].sort(compareQueueOrder);
  const first = ordered.slice(0, 3);
  const lines = [
    "# Sightline practice block",
    "",
    `Generated ${todayLocal()} · ${ordered.length} round${ordered.length === 1 ? "" : "s"} · 2025 VCT Americas GRID sample`,
    "",
    "This is a review agenda built from GRID round records. It points to round IDs and event lines; it does not contain video clips. Round-clock anchors are not video timestamps.",
    "",
    "## Session frame",
    "- Watch the rounds in this order; the coach fills VOD in/out times and uses the notes to record what the VOD adds.",
    "- Sightline supplies the shortlist and recorded events, not the counter or the coaching call.",
    "- The 10-minute agenda is proposed, not timed with a coach.",
    "",
    "## Start with these three",
    ...(first.length ? first.map((it, i) => `${i + 1}. ${it.date} · ${it.series} · G${it.game} R${it.round} — ${it.title || it.reasons[0] || "queued review round"}`) : ["- No rounds queued."]),
    "",
    "## Proposed 10-minute agenda",
    ...practiceRunOfShow(ordered.length),
    "",
    "## Questions for every round",
    "- At the first recorded anchor, what setup does the VOD show that the event line omits?",
    "- What was the first duel or utility exchange, and was it traded?",
    "- What one adjustment would you rehearse, who owns it, and what is the success check next rep?",
    "",
    "## Round notes",
    "",
  ];
  if (!ordered.length) lines.push("_No rounds queued._", "");
  ordered.forEach((it, i) => {
    lines.push(`### ${i + 1}. ${it.date} · ${it.series} · Game ${it.game} Round ${it.round}`);
    lines.push(`- Round id: ${it.id}`);
    lines.push(`- Team: ${teamName(it.team || "—")} · Map: ${mapName(it.map || "—")} · Side: ${sideLabel(it.side || "attack")} · Result: ${it.won === true ? "won" : it.won === false ? "lost" : "n/a"}`);
    if (it.title) lines.push(`- Detail: ${it.title}`);
    for (const r of it.reasons) lines.push(`- Record: ${r}`);
    lines.push(`- Question for the VOD: ${roundReviewQuestion(it)}`);
    lines.push("- VOD in/out: ____ / ____ (coach-filled; round-clock anchors are not video timestamps).");
    lines.push("- Observation:", "", "- Repeat / change:", "", "- Owner:", "", "- Success check:", "");
  });
  lines.push(
    "## Close the block",
    "- Rehearse:",
    "- Owner:",
    "- Success check:",
    "",
    "## Limits carried with every round",
    "- Utility marks are the caster's position at activation, not the deployed object's position or landing point.",
    "- Operator and Odin rows are observed kills and damage events only. The feed has no buy-phase inventory, purchases or uneventful holds.",
    "- Self-scout and defensive-review rows are review targets from descriptive or exploratory records, not causal claims.",
    "- No human coach has reviewed or timed this block; this is a practice-planning export, not a time-saved estimate.",
    "",
  );
  return lines.join("\n");
}

function downloadText(filename, text, mime = "text/markdown") {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function toast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), String(msg).length > 60 ? 3200 : 1800);
}

function colorOf(layer) {
  const all = [...LAYERS.attack, ...LAYERS.defense];
  return (all.find((l) => l.key === layer) || { color: "#c9f450" }).color;
}

function disp(nx, ny) {
  // Radar coordinates already are 0..1 image fractions from Riot's per-map transform.
  return [nx, ny];
}

function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n, z2 = z * z, d = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / d;
  const h = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

function sampleNote(k, n, ok, on) {
  const a = wilson(k, n), b = wilson(ok, on);
  const small = n < 15 || on < 15;
  const overlap = a && b && a[0] <= b[1] && b[0] <= a[1];
  return {
    sample: `${k}/${n} vs ${ok}/${on}`,
    small,
    caveat: small
      ? "small sample; treat as a prompt, not a finding"
      : overlap ? "95% intervals overlap; directional only" : `95% CI ${pct(a[0])}–${pct(a[1])} vs ${pct(b[0])}–${pct(b[1])}`,
  };
}

function attach(row, k, n, ok, on) {
  return { ...row, ...sampleNote(k, n, ok, on) };
}

function heatEntries(markers) {
  return Object.entries(markers || {})
    .map(([k, v]) => {
      const [ix, iy] = k.split(",").map(Number);
      return { ix, iy, v };
    })
    .filter((d) => Number.isFinite(d.ix) && Number.isFinite(d.iy) && d.v > 0);
}

function peakCluster(grid, gridN) {
  const entries = heatEntries(grid);
  if (!entries.length) return null;
  const total = entries.reduce((s, e) => s + e.v, 0);
  let top = entries[0];
  for (const e of entries) if (e.v > top.v || (e.v === top.v && e.iy < top.iy)) top = e;
  let cluster = 0;
  for (const e of entries) {
    if (Math.max(Math.abs(e.ix - top.ix), Math.abs(e.iy - top.iy)) <= 3) cluster += e.v;
  }
  const nx = (top.ix + 0.5) / gridN;
  const ny = (top.iy + 0.5) / gridN;
  const ns = ny < 0.38 ? "north" : ny > 0.62 ? "south" : "";
  const ew = nx < 0.38 ? "west" : nx > 0.62 ? "east" : "";
  let dir = [ns, ew].filter(Boolean).join("-");
  if (!dir) dir = "the center";
  return { top, total, cluster, share: cluster / total, dir, nx, ny, cells: entries.length };
}

function baseline(team, map, side) {
  const c9 = DATA.teams["Cloud9"]?.[map];
  if (!c9) return null;
  return c9[side]?.winRate ?? null;
}

function kpi(label, value, small, bottom, cls = "") {
  return `<div class="kpi ${cls}"><div class="k">${esc(label)}</div><div class="v">${value}${small ? `<small>${small}</small>` : ""}</div><div class="b">${bottom || ""}</div></div>`;
}

function priorityTitle(f) {
  const o = f.observed, b = f.baseline, mn = mapName(f.map), tn = teamName(f.team);
  if (f.metric === "attack_plant_rate") return `${tn} plant ${mn} in ${o.converted} of ${o.rounds} attack rounds`;
  if (f.metric === "defense_retake_rate") return `${tn} win ${o.converted} of ${o.rounds} ${mn} retakes`;
  if (f.metric === "attack_win_rate") return `${tn} win ${o.converted} of ${o.rounds} ${mn} attack rounds`;
  if (f.metric === "defense_win_rate") return `${tn} win ${o.converted} of ${o.rounds} ${mn} defense rounds`;
  return `${tn} on ${mn}: ${f.label}`;
}

function renderWorkedCase(t, side) {
  const el = $("#worked-case");
  if (!el) return;
  const w = window.SIGHTLINE_WORKED_CASE;
  if (!w || state.team !== "NRG" || state.map !== "lotus" || side !== "attack") {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  el.innerHTML = `<div class="worked-case">
    <div class="wc-copy">
      <span class="wc-kicker">Worked example · prepared from the GRID feed, not an automatic recommendation</span>
      <b>${esc(w.label)}</b>
      <span>${esc(w.note)}</span>
    </div>
    <a class="wc-link" id="worked-case-open" href="${esc(w.href)}">Open the 5-round queue →</a>
  </div>`;
}

function renderPriority() {
  const el = $("#priority");
  if (!el) return;
  if (!BRIEFING) {
    el.innerHTML = `<div class="priority-empty">Scout reads load with the findings data. Open <button type="button" class="link-btn" data-priority-goto="utility">Utility map</button> to inspect cast origins.</div>`;
    el.querySelector("[data-priority-goto]")?.addEventListener("click", () => { syncUtilityFromScout(); setView("utility", { push: true }); window.scrollTo(0, 0); });
    return;
  }
  const rows = [BRIEFING.featured, ...(BRIEFING.top || [])].filter(Boolean);
  const wanted = state.side === "attack" ? ["attack_plant_rate", "attack_win_rate"] : ["defense_retake_rate", "defense_win_rate"];
  let f = null;
  for (const m of wanted) { f = rows.find((x) => x.team === state.team && x.map === state.map && x.metric === m); if (f) break; }
  if (!f) f = rows.find((x) => x.team === state.team && x.map === state.map && x.side === state.side);
  if (!f) {
    el.innerHTML = `<div class="priority-empty">No graded opponent brief for ${esc(teamName(state.team))} on ${esc(mapName(state.map))} ${esc(state.side)} yet. <button type="button" class="link-btn" data-priority-goto="utility">Check utility cast origins →</button></div>`;
    el.querySelector("[data-priority-goto]")?.addEventListener("click", () => { syncUtilityFromScout(); setView("utility", { push: true }); window.scrollTo(0, 0); });
    return;
  }
  const o = f.observed, b = f.baseline, g = f.gapPp > 0 ? `+${f.gapPp.toFixed(1)}` : f.gapPp.toFixed(1);
  const grade = f.evidence?.grade || "—";
  el.innerHTML = `<div class="priority-card">
    <div class="pr-k"><span>PRIORITY REVIEW CANDIDATE · ${esc(f.label)}</span><span class="grade grade-${esc(grade)}">EVIDENCE GRADE ${esc(grade)}</span></div>
    <div class="pr-title">${esc(priorityTitle(f))}</div>
    <div class="pr-meta"><b>${o.converted}/${o.rounds} (${ratioPct1(o.converted, o.rounds)})</b> vs ${b.converted}/${b.rounds} (${ratioPct1(b.converted, b.rounds)}) other opponents on ${esc(mapName(f.map))} ${esc(sideLabel(f.side))} · <b>${g} pts</b> · ${o.series} series · ${f.rounds?.length || o.rounds} rounds listed</div>
    <div class="pr-actions">
      <button type="button" class="mini-btn" id="priority-open">Open ${f.rounds?.length || o.rounds} rounds</button>
      <button type="button" class="mini-btn priority-primary" id="priority-add">Add all ${f.rounds?.length || o.rounds} rounds to review</button>
    </div>
    <div class="pr-note">${esc(f.sampleLabel || "")}${f.evidence?.label ? ` · ${esc(f.evidence.label)}` : ""}. A review target, not a prediction.</div>
  </div>`;
  const open = $("#priority-open");
  if (open) open.addEventListener("click", () => openBriefing(f));
  const add = $("#priority-add");
  if (add) add.addEventListener("click", () => queueAddFinding(f));
}

function sideFirstBlood(t, side) {
  const key = side === "attack" ? "attacker:firstkill" : "defender:firstkill";
  const got = Object.values(t.markers?.[key] || {}).reduce((s, v) => s + Number(v || 0), 0);
  const rounds = side === "attack" ? t.attack.rounds : t.defense.rounds;
  return { got, rounds, rate: rounds ? got / rounds : null };
}
function renderKpis(t, side) {
  const base = baseline(state.team, state.map, side);
  const fb = t.firstBlood;
  const c9line = base == null ? "" : state.team === "Cloud9" ? " · self-scout" : ` · C9 ${pct(base)}`;
  if (side === "attack") {
    const a = t.attack;
    const sfb = sideFirstBlood(t, side);
    $("#kpis").innerHTML = [
      kpi("Attack win rate", pct(a.winRate), "", `<b>${a.wins}W</b> of <b>${a.rounds}</b>${c9line}`, "hot"),
      kpi("Plant rate", pct(a.plantRate), "", `<b>${a.plants}</b> plants · avg <b>${num(a.avgPlantTime)}s</b>`, "warn"),
      kpi("Post-plant win", pct(a.postPlantRate), "", `<b>${a.postPlantWins ?? Math.round((a.postPlantRate || 0) * a.plants)}W</b> of <b>${a.plants}</b> plants`, "cool"),
      kpi("First-blood rate", pct(sfb.rate), "", `<b>${sfb.got}</b> first kills in <b>${sfb.rounds}</b> attack rounds`, ""),
    ].join("");
  } else {
    const d = t.defense;
    const sfb = sideFirstBlood(t, side);
    $("#kpis").innerHTML = [
      kpi("Defense win rate", pct(d.winRate), "", `<b>${d.wins}W</b> of <b>${d.rounds}</b>${c9line}`, "hot"),
      kpi("Opp. plant rate", pct(d.oppPlantRate), "", `<b>${d.oppPlants}</b> plants in <b>${d.rounds}</b> rounds`, "warn"),
      kpi("Retake rate", pct(d.retakeRate), "", `<b>${d.retakeWins ?? Math.round((d.retakeRate || 0) * d.oppPlants)}W</b> of <b>${d.oppPlants}</b> planted rounds`, "cool"),
      kpi("First-blood rate", pct(sfb.rate), "", `<b>${sfb.got}</b> first kills in <b>${sfb.rounds}</b> defense rounds`, ""),
    ].join("");
  }
}

function drawMap(t, side, layer) {
  const canvas = $("#heat");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const mapMeta = DATA.maps[state.map];
  const img = $("#map-img");
  const src = `img/maps/${mapMeta.slug}.png`;
  if (!img.dataset.slug || img.dataset.slug !== mapMeta.slug) {
    img.dataset.slug = mapMeta.slug;
    mapImgReady = false;
    img.onload = () => { mapImgReady = true; drawMap(currentTeamMap(), state.side, state.layer); };
    img.src = src;
  }

  const sk = side === "attack" ? "attacker" : "defender";
  const grid = t.markers?.[`${sk}:${layer}`] || {};
  const gridN = DATA.meta.grid;
  const peak = peakCluster(grid, gridN);
  const color = colorOf(layer);
  const empty = $("#map-empty");
  const tag = $("#hot-tag");
  if (!peak) {
    empty.style.display = "flex";
    tag.style.display = "none";
    $("#marks-count").textContent = "0 marks";
    $("#map-foot").textContent = "No marks for this layer in this sample. Try another layer or map.";
    return;
  }
  empty.style.display = "none";

  // soft heat blobs
  const cell = W / gridN;
  ctx.globalCompositeOperation = "lighter";
  for (const e of heatEntries(grid)) {
    const dp = disp((e.ix + 0.5) / gridN, (e.iy + 0.5) / gridN);
    const cx = dp[0] * W;
    const cy = dp[1] * H;
    const weight = Math.pow(e.v / peak.top.v, 0.62);
    const r = cell * (1.6 + 1.5 * weight);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, hexA(color, 0.42 + 0.4 * weight));
    g.addColorStop(0.45, hexA(color, 0.16 + 0.2 * weight));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";

  // crisp mark counts at cell centers for sparse datasets
  ctx.font = "600 11px ui-monospace,Menlo,monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const e of heatEntries(grid)) {
    if (e.v < Math.max(2, peak.top.v * 0.45)) continue;
    const dp = disp((e.ix + 0.5) / gridN, (e.iy + 0.5) / gridN);
    const cx = dp[0] * W;
    const cy = dp[1] * H;
    ctx.fillStyle = "rgba(9,13,10,.55)";
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#eef5ea";
    ctx.fillText(String(e.v), cx, cy + 0.5);
  }
  // peak ring
  const pdp = disp(peak.nx, peak.ny);
  const px = pdp[0] * W;
  const py = pdp[1] * H;
  ctx.strokeStyle = hexA(color, 0.95);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px - 32, py); ctx.lineTo(px - 16, py); ctx.moveTo(px + 16, py); ctx.lineTo(px + 32, py);
  ctx.moveTo(px, py - 32); ctx.lineTo(px, py - 16); ctx.moveTo(px, py + 16); ctx.lineTo(px, py + 32); ctx.stroke();

  tag.style.display = "block";
  tag.style.left = `${pdp[0] * 100}%`;
  tag.style.top = `${pdp[1] * 100}%`;
  tag.style.transform = peak.nx < 0.18 ? "translate(0,-125%)" : peak.nx > 0.82 ? "translate(-100%,-125%)" : "translate(-50%,-125%)";
  tag.style.color = color;
  tag.style.borderColor = hexA(color, 0.75);
  tag.textContent = `PEAK CLUSTER · ${peak.dir.toUpperCase()} · ${peak.cluster}/${peak.total} MARKS (${pct(peak.share)})`;

  $("#marks-count").textContent = `${peak.total} marks · ${peak.cells} cells`;
  const label = layerLabel(side, layer).toLowerCase();
  $("#map-foot").innerHTML = `${peak.total} ${label} plotted in ${peak.cells} occupied cells. The 7×7 cluster around the top bin sits <b style="color:#e9f1ea">${esc(peak.dir)}</b> and holds <b style="color:#e9f1ea">${peak.cluster} of ${peak.total} marks (${pct(peak.share)})</b>; the top single bin holds ${peak.top.v}. Bin size: 1/${gridN} of the radar frame.`;
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function layerLabel(side, layer) {
  return (LAYERS[side].find((l) => l.key === layer) || { label: titleCase(layer) }).label;
}

function currentTeamMap() {
  return DATA.teams[state.team][state.map];
}

function renderLayers() {
  const t = currentTeamMap();
  $("#layer-list").innerHTML = LAYERS[state.side].map((l) => {
    const sk = state.side === "attack" ? "attacker" : "defender";
    const grid = t.markers?.[`${sk}:${l.key}`] || {};
    const count = Object.values(grid).reduce((s, v) => s + v, 0);
    return `<button type="button" class="layer ${l.key === state.layer ? "on" : ""}" data-layer="${l.key}" aria-pressed="${l.key === state.layer}">
      <span class="dot" style="background:${l.color}"></span>${esc(l.label)}<span class="cnt">${count}</span></button>`;
  }).join("");
  $("#layer-list").querySelectorAll(".layer").forEach((b) => b.addEventListener("click", () => {
    state.layer = b.dataset.layer;
    syncHash();
    render();
  }));
}

function renderTiming(t, side) {
  const bins = side === "attack" ? DATA.meta.binsPlant : DATA.meta.binsFk;
  const vals = side === "attack" ? t.plantTiming : t.fkTiming;
  const labels = bins.slice(0, -1).map((b, i) => bins[i + 1] === 9999 ? `${b}+s` : `${b}–${bins[i + 1] - 1}s`);
  const axis = bins.slice(0, -1).map((b, i) => i === 0 ? `<${bins[1]}` : bins[i + 1] === 9999 ? `${b}+` : String(b));
  const max = Math.max(1, ...vals);
  $("#timing-title").textContent = side === "attack" ? "Plant timing" : "First-blood timing";
  $("#timing-unit").textContent = "seconds after barrier drop";
  $("#timing-chart").innerHTML = vals.map((v, i) => `<div class="cbar" title="${labels[i]}: ${v} round${v === 1 ? "" : "s"}">
      <span class="n">${v || ""}</span>
      <div class="bar" style="height:${Math.max(2, (v / max) * 82)}%"></div>
      <span class="x">${axis[i]}</span></div>`).join("");
  const tn = $("#timing-note");
  if (tn) tn.textContent = side === "attack"
    ? "Bar labels are seconds after barrier drop. The first bar covers 0–44s; each later bar is 15s wide, and 120+ is open-ended."
    : "Bar labels are seconds after barrier drop. Bars are 15s wide to 60s, then 30s wide to 120s; 120+ is open-ended.";
}

function renderUtil(t, side) {
  const util = t.util?.[side] || {};
  const entries = Object.entries(util).slice(0, 6);
  const max = Math.max(1, ...entries.map(([, v]) => Number(v)));
  const sum = entries.reduce((s, [, v]) => s + v, 0);
  $("#util-total").textContent = `top ${entries.length} · ${sum} casts`;
  $("#util-bars").innerHTML = entries.length
    ? entries.map(([k, v]) => `<div class="ubar"><span class="u" title="${esc(k)}">${esc(titleCase(k))}</span><span class="track"><span class="fill" style="width:${(v / max) * 100}%;display:block"></span></span><span class="num">${v}</span></div>`).join("")
    : `<div class="fine">No ability-cast rows joined for this sample.</div>`;
}

function renderPlayers(t) {
  const scope = $("#player-scope");
  if (scope) scope.textContent = `${t.rounds ?? (t.attack.rounds + t.defense.rounds)} map rounds`;
  const rows = t.players.slice(0, 6).map((p) => {
    const agents = Object.entries(p.agents).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([a, n]) => `<span class="agent">${esc(a)}${n > 1 ? " ×" + n : ""}</span>`).join("");
    return `<tr><td class="pname">${esc(p.name)}</td><td><span class="agents">${agents}</span></td><td>${p.kills}</td><td>${p.deaths}</td><td>${p.kd.toFixed(2)}</td><td>${p.firstKills}</td><td>${p.firstDeaths}</td><td>${p.plants}</td></tr>`;
  }).join("");
  $("#player-table").innerHTML = `<thead><tr><th>Player</th><th>Agents</th><th>K</th><th>D</th><th>K/D</th><th>FK</th><th>FD</th><th>Plant</th></tr></thead><tbody>${rows}</tbody>`;
}

function peakFor(t, side) {
  const layer = side === "attack" ? "plant" : "death";
  const sk = side === "attack" ? "attacker" : "defender";
  return peakCluster(t.markers?.[`${sk}:${layer}`] || {}, DATA.meta.grid);
}

function renderInsights(t, side) {
  const a = t.attack, d = t.defense, fb = t.firstBlood;
  const pk = peakFor(t, side);
  const hotLine = pk
    ? `The hottest ${side === "attack" ? "plant" : "death"} cluster sits <b>${esc(pk.dir)}</b> and holds <b>${pct(pk.share)}</b> of the marks.`
    : "No positional cluster in this sample yet.";
  const sfb = sideFirstBlood(t, side);
  let cards;
  if (side === "attack") {
    cards = [
      ["PLANT TIMING", `Plants in <b>${pct(a.plantRate)}</b> of attack rounds; average plant time <b>${num(a.avgPlantTime)}s</b> after barrier drop.`],
      ["POST-PLANT", `Turns <b>${pct(a.postPlantRate)}</b> of plants into round wins across <b>${a.plants}</b> plants.`],
      ["FIRST BLOOD", `Takes first blood in <b>${pct(sfb.rate)}</b> of attack rounds (<b>${sfb.got}</b> of <b>${sfb.rounds}</b>). Across both sides, wins <b>${pct(fb.winAfterGot)}</b> after getting it and <b>${pct(fb.winAfterLost)}</b> after losing it.`],
      ["HOT ZONE", hotLine],
    ];
  } else {
    cards = [
      ["PLANT EXPOSURE", `Opponents plant in <b>${pct(d.oppPlantRate)}</b> of defense rounds (<b>${d.oppPlants}</b> plants).`],
      ["RETAKES", `Converts <b>${pct(d.retakeRate)}</b> of opponent plants into round wins across <b>${d.oppPlants}</b> plants.`],
      ["FIRST BLOOD", `Takes first blood in <b>${pct(sfb.rate)}</b> of defense rounds (<b>${sfb.got}</b> of <b>${sfb.rounds}</b>). Across both sides, wins <b>${pct(fb.winAfterGot)}</b> after getting it.`],
      ["HOT ZONE", hotLine],
    ];
  }
  $("#insights").innerHTML = cards.map(([t1, body]) => `<div class="insight"><div class="t">${esc(t1)}</div><p>${body}</p></div>`).join("");
}


function ppDelta(actual, ref) {
  if (actual == null || ref == null) return null;
  return Math.round((actual - ref) * 100);
}

function coachPlan(t, side) {
  const c9 = DATA.teams["Cloud9"]?.[state.map];
  const isSelf = state.team === "Cloud9";
  const rows = [];
  if (!c9) {
    return { base: "No Cloud9 baseline", note: `${t.rounds} rounds on this map; no Cloud9 sample to compare.`, items: [{ tag: "SAMPLE", gap: `${t.rounds} rounds on this map`, action: "Collect more rounds before treating any split as a stable pattern." }] };
  }
  if (isSelf) {
    const a = t.attack, d = t.defense;
    return {
      base: "Cloud9 self-scout",
      note: `${a.rounds} attack rounds · ${d.rounds} defense rounds. Rates are checkpoints; look for repeats before changing the setup.`,
      items: [
        { tag: "STANDARD", gap: `Attack plant ${pct(a.plantRate)} · post-plant ${pct(a.postPlantRate)}`, action: "Use the hottest plant cell on the map as the default review spot. Check whether the post-plant setup repeats or adapts after the first plant." },
        { tag: "STANDARD", gap: `Defense retake ${pct(d.retakeRate)} · opp plant ${pct(d.oppPlantRate)}`, action: "Review two retake paths from the hottest opponent plant cell before changing the setup. Keep the first-blood numbers as the benchmark for the next block." },
      ],
    };
  }
  if (side === "attack") {
    const a = t.attack, ca = c9.attack, fb = t.firstBlood, cfb = c9.firstBlood;
    const win = ppDelta(a.winRate, ca.winRate);
    if (win != null && win >= 5) rows.push(attach({
      tag: "ATTACK WIN RATE",
      gap: `Wins ${pct(a.winRate)} vs Cloud9 ${pct(ca.winRate)} (+${win} pts)`,
      action: "Review why the opponent converts more attack rounds than Cloud9. Start with the rounds behind the priority card.",
    }, a.wins, a.rounds, ca.wins, ca.rounds));
    const pp = ppDelta(a.postPlantRate, ca.postPlantRate);
    if (pp != null && pp >= 5) rows.push(attach({
      tag: "POST-PLANT",
      gap: `Converts ${pct(a.postPlantRate)} vs Cloud9 ${pct(ca.postPlantRate)} (+${pp} pts)`,
      action: "Run two post-plant shells from the hottest plant cell: one crossfire default, one late lurk. Stage the first from the plant marker on the map.",
    }, Math.round(a.postPlantRate * a.plants), a.plants, Math.round(ca.postPlantRate * ca.plants), ca.plants));
    const plant = ppDelta(a.plantRate, ca.plantRate);
    if (plant != null && plant >= 5) rows.push(attach({
      tag: "ENTRY / PLANT",
      gap: `Plants ${pct(a.plantRate)} vs Cloud9 ${pct(ca.plantRate)} (+${plant} pts)`,
      action: `${teamName(state.team)} plant ${a.plants} of ${a.rounds} attack rounds on ${DATA.maps[state.map].name} (${pct(a.plantRate)}) versus Cloud9 ${pct(ca.plantRate)}${a.avgPlantTime != null ? `; average plant time ${num(a.avgPlantTime)}s` : ""}. Start with the priority card rounds and check which utility or angle created the entry before changing a default.`,
    }, a.plants, a.rounds, ca.plants, ca.rounds));
    const lost = ppDelta(fb.winAfterLost, cfb.winAfterLost);
    if (lost != null && lost >= 5) rows.push(attach({
      tag: "AFTER FIRST BLOOD LOST",
      gap: `Wins ${pct(fb.winAfterLost)} vs Cloud9 ${pct(cfb.winAfterLost)} (+${lost} pts)`,
      action: "Drill 4v5 discipline: stop solo entries, play for a trade and one timed information play. Re-check the first-blood timing chart to see when the opening duel is lost.",
    }, Math.round(fb.winAfterLost * fb.lost), fb.lost, Math.round(cfb.winAfterLost * cfb.lost), cfb.lost));
    if (a.avgPlantTime != null && ca.avgPlantTime != null && a.avgPlantTime < ca.avgPlantTime - 10) rows.push(attach({
      tag: "TEMPO",
      gap: `Plants at ${num(a.avgPlantTime)}s vs Cloud9 ${num(ca.avgPlantTime)}s`,
      action: "Add one fast split from the less-used attack lane so the defence cannot settle into its default before your first contact.",
    }, a.plants, a.rounds, ca.plants, ca.rounds));
    if (!rows.length) rows.push({
      tag: "CLOUD9 SPLIT CHECK",
      gap: `Cloud9 split comparison on attack: no gap over 5 points across win rate, plant rate, post-plant, first-blood recovery or tempo (${a.rounds} vs ${ca.rounds} rounds)`,
      action: "Read the priority review candidate above for the opponent-baseline signal. Use this panel only for the Cloud9 split comparison, not as a verdict on the priority item.",
    });
    return {
      base: `Cloud9 split comparison · ${DATA.maps[state.map].name}`,
      note: `${a.rounds} attack rounds vs Cloud9 ${ca.rounds}. Gaps over 5 points trigger a review item, not a significance claim.`,
      items: rows.slice(0, 2),
    };
  } else {
    const d = t.defense, cd = c9.defense;
    const win = ppDelta(d.winRate, cd.winRate);
    if (win != null && win >= 5) rows.push(attach({
      tag: "DEFENSE WIN RATE",
      gap: `Wins ${pct(d.winRate)} vs Cloud9 ${pct(cd.winRate)} (+${win} pts)`,
      action: "Review the opponent's strongest defensive rounds, then test one setup change in the next block.",
    }, d.wins, d.rounds, cd.wins, cd.rounds));
    const retake = ppDelta(d.retakeRate, cd.retakeRate);
    if (retake != null && retake >= 5) rows.push(attach({
      tag: "RETAKE",
      gap: `Converts ${pct(d.retakeRate)} vs Cloud9 ${pct(cd.retakeRate)} (+${retake} pts)`,
      action: "Open the Opponent plants layer and trace the hottest cell. Drill one tucked retake angle and one double-swing, then review whether the team enters the site together.",
    }, Math.round(d.retakeRate * d.oppPlants), d.oppPlants, Math.round(cd.retakeRate * cd.oppPlants), cd.oppPlants));
    const oppPlant = ppDelta(d.oppPlantRate, cd.oppPlantRate);
    if (oppPlant != null && oppPlant <= -5) rows.push(attach({
      tag: "STOP THE PLANT",
      gap: `Allows ${pct(d.oppPlantRate)} vs Cloud9 ${pct(cd.oppPlantRate)} (${oppPlant} pts)`,
      action: "Use the opponent plant heatmap to pick the first contested choke. Add one early aggression or one stacked site setup, not both in the same block.",
    }, d.oppPlants, d.rounds, cd.oppPlants, cd.rounds));
    const defFb = (d.firstBloods != null && d.rounds) ? d.firstBloods / d.rounds : null;
    const cDefFb = (cd.firstBloods != null && cd.rounds) ? cd.firstBloods / cd.rounds : null;
    const fbGap = ppDelta(defFb, cDefFb);
    if (fbGap != null && fbGap >= 5) rows.push(attach({
      tag: "OPENING DUEL",
      gap: `Takes first blood in ${pct(defFb)} of defense rounds vs Cloud9 ${pct(cDefFb)} (+${fbGap} pts)`,
      action: "Review the first-blood timing chart before changing agents. Practice the first two rotations so the team can trade without giving up the site.",
    }, d.firstBloods, d.rounds, cd.firstBloods, cd.rounds));
    if (!rows.length) rows.push({
      tag: "CLOUD9 SPLIT CHECK",
      gap: `Cloud9 split comparison on defense: no gap over 5 points across win rate, retake, plant suppression or opening duels (${d.rounds} vs ${cd.rounds} rounds)`,
      action: "Read the priority review candidate above for the opponent-baseline signal. Use this panel only for the Cloud9 split comparison, not as a verdict on the priority item.",
    });
    return {
      base: `Cloud9 split comparison · ${DATA.maps[state.map].name}`,
      note: `${d.rounds} defense rounds vs Cloud9 ${cd.rounds}. Gaps over 5 points trigger a review item, not a significance claim.`,
      items: rows.slice(0, 2),
    };
  }
}

function renderCoach(t, side) {
  const plan = coachPlan(t, side);
  $("#coach-base").textContent = plan.base;
  const note = $("#coach-note");
  if (note) note.textContent = plan.note || "";
  $("#coach").innerHTML = plan.items.map((item) => `<div class="coach-item"><div class="tag">${esc(item.tag)}</div><div class="gap">${esc(item.gap)}</div>${item.sample ? `<div class="sample">${esc(item.sample)} · ${esc(item.caveat)}</div>` : ""}<p>${esc(item.action)}</p></div>`).join("");
}

function renderBacktest() {
  const el = $("#backtest-note");
  if (!el) return;
  if (!BACKTEST) {
    el.textContent = "Holdout backtest not loaded.";
    return;
  }
  const plant = BACKTEST.attackPlantRate, atk = BACKTEST.attackRoundWinRate, def = BACKTEST.defenseRoundWinRate;
  const pb = plant.pairedClusterBootstrap, ab = atk.pairedClusterBootstrap, db = def.pairedClusterBootstrap;
  const signed = (v) => `${v > 0 ? "+" : ""}${v}`;
  const examples = (plant.examples || []).slice(-3).map((x) => `<tr><td>${esc(x.team)} · ${esc(x.map)}</td><td>${x.priorRounds}</td><td>${x.modelPct}%</td><td>${x.actualPct}%</td></tr>`).join("");
  el.innerHTML = `<details><summary>Holdout check · team-map predictions</summary>
    <p>Attack plant rate was the one target where the team-map prior beat the league baseline: MAE <b>${plant.modelMaePts}</b> vs <b>${plant.baselineMaePts}</b> points, better on ${esc(plant.beatsBaseline)}. Attack win rate (${atk.improvementPct}%) and defense (${def.improvementPct}%) did not beat baseline.</p>
    <p class="fine">Paired series-cluster bootstrap (${pb.clusters} series clusters, ${pb.resamples.toLocaleString()} resamples, model minus baseline): attack plant rate MAE difference ${signed(pb.maeDiffPts)} points, 95% CI ${signed(pb.ciLowPts)} to ${signed(pb.ciHighPts)}, model better in ${Math.round(pb.probModelBetter * 100)}% of draws; attack win rate ${signed(ab.maeDiffPts)} points, 95% CI ${signed(ab.ciLowPts)} to ${signed(ab.ciHighPts)}, ${Math.round(ab.probModelBetter * 100)}%; defense ${signed(db.maeDiffPts)} points, 95% CI ${signed(db.ciLowPts)} to ${signed(db.ciHighPts)}, ${Math.round(db.probModelBetter * 100)}%.</p>
    <p class="fine">${esc(BACKTEST.method)}</p>
    <table class="mini"><thead><tr><th>Held-out series</th><th>Prior rounds</th><th>Model</th><th>Actual</th></tr></thead><tbody>${examples}</tbody></table>
    <p class="fine">Gaps in review prompts are a soft prior for where to look next, not a match prediction.</p>
  </details>`;
}


function tacticalReview() {
  const rounds = (FINDING?.lotus?.team?.B?.rounds) || [];
  const even = rounds.filter((r) => r.alivePlant != null && r.alivePlant === r.aliveDef);
  const wins = even.filter((r) => r.won).length;
  const losses = even.filter((r) => !r.won).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  return { even, wins, losses, total: even.length, lostAll: rounds.filter((r) => !r.won).length };
}

function tacticalBriefText() {
  const { even, wins, losses } = tacticalReview();
  const st = FINDING.roundState.strata;
  const lines = [
    "# Sightline review sheet · Cloud9 Lotus B post-plants",
    "",
    "## Observed facts",
    `- Cloud9 converted 10 of 24 B-site plants (41.7%) vs 61 of 91 on A+C (67.0%): -25.4 points.`,
    `- With even players alive at plant, B converted ${wins} of ${even.length} (${(wins / even.length * 100).toFixed(1)}%) vs A+C ${st.even.AC.converted} of ${st.even.AC.planted} (${(st.even.AC.rate * 100).toFixed(1)}%).`,
    `- Standardising to the pooled alive-at-plant mix narrows the B vs A+C gap to 12.7 points; the series-cluster bootstrap interval for the standardised gap crosses zero (descriptive sensitivity check, not a significance test).`,
    "",
    "## Testable hypothesis (not a proven cause)",
    "When Cloud9 plants B with even players alive, the first post-plant duel is lost without an immediate trade, or utility forces defenders off the default retake crossfire. Test this on the review queue before changing practice.",
    "",
    "## Questions for each lost even-player B plant",
    "1. Who takes the first post-plant duel, and is a teammate positioned to trade immediately?",
    "2. What utility is available after plant, and does it separate the retake pair or delay the flank?",
    "3. Were defenders already contested on the plant side, or did they concede space and retake together?",
    "4. Does the crossfire hold from B Pillars and B Upper, or does one angle get isolated?",
    "5. What is the next practice rep? Crossfire drill, trade discipline, or post-plant utility sequence.",
    "",
    "## Review queue · lost even-player B plants (newest first)",
    "| Date | Series | Game / Round | Alive at plant | First blood | Plant xy | Round id |",
    "|---|---|---|---|---|---|---|",
    ...losses.map((r) => `| ${r.date} | ${r.series} | G${r.game} R${r.round} | ${r.alivePlant}v${r.aliveDef} | ${r.firstBlood === true ? "Cloud9" : r.firstBlood === false ? "opponent" : "none"} | ${(r.plant || []).map((x) => x.toFixed(3)).join(", ")} | ${r.id} |`),
    "",
    "## Limits",
    "- 24 B-site plants across 13 series; rounds within a series are correlated.",
    "- Economy and utility are not controlled; alive players are stratified, not adjusted for economy.",
    "- This queue prioritises review; it does not establish the cause of the conversion gap.",
    ""
  ];
  return lines.join("\n");
}

function bindTacticalReview() {
  const dl = $("#review-download");
  if (dl) dl.addEventListener("click", () => {
    const blob = new Blob([tacticalBriefText()], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sightline-lotus-b-review-sheet.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Review sheet downloaded");
  });
  const cp = $("#review-copy");
  if (cp) cp.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(tacticalBriefText()); toast("Review sheet copied"); }
    catch { toast("Select the review sheet to copy"); }
  });
  const add = $("#review-add-self");
  if (add) add.addEventListener("click", queueAddSelfLosses);
}

function tacticalReviewHtml() {
  const { even, wins, losses, lostAll } = tacticalReview();
  if (!even.length) return "";
  const rate = (wins / even.length * 100).toFixed(1);
  const st = FINDING.roundState.strata.even;
  const rowHtml = losses.map((r) => `<div class="fr-row">
    <span class="fr-date">${esc(r.date)}</span>
    <b>${esc(r.series)}</b>
    <span>G${r.game} R${r.round} · ${r.alivePlant}v${r.aliveDef}</span>
    <span>FB ${r.firstBlood === true ? "Cloud9" : r.firstBlood === false ? "opponent" : "none"}</span>
    <span class="fr-coord">${(r.plant || []).map((x) => x.toFixed(2)).join(", ")}</span>
  </div>`).join("");
  return `<div class="finding-review">
    <div class="fr-title"><span>Review queue · even-player B plants</span><span class="unit">${losses.length} lost even-player rounds · ${lostAll} lost B plants overall</span></div>
    <div class="fr-stats">
      <div><b>${wins} / ${even.length}</b><span>B converted · ${rate}%</span></div>
      <div><b>${st.AC.converted} / ${st.AC.planted}</b><span>A+C converted · ${(st.AC.rate * 100).toFixed(1)}%</span></div>
      <div><b>${(st.AC.rate * 100 - wins / even.length * 100).toFixed(1)} pts</b><span>gap with even players</span></div>
    </div>
    <p class="fr-hyp"><b>Testable hypothesis, not a proven cause:</b> with even players alive at B plant, the first post-plant duel is lost without an immediate trade, or post-plant utility fails to break the default retake pair. Watch these ${losses.length} lost rounds and check the trade window, utility after plant and whether the B Pillars / B Upper crossfire stays connected.</p>
    <details class="fr-details" open>
      <summary>Open the ${losses.length} lost even-player B rounds</summary>
      <div class="fr-list">${rowHtml}</div>
    </details>
    <div class="fr-actions">
      <button type="button" id="review-download">Download review sheet (.md)</button>
      <button type="button" id="review-copy">Copy review sheet</button>
      <button type="button" id="review-add-self">Add the ${losses.length} even-player B rounds to review queue</button>
      <span>Facts, hypothesis and unanswered questions are kept separate. This is a review target, not a causal claim.</span>
    </div>
  </div>`;
}

function renderFinding() {
  const el = $("#finding");
  if (!el) return;
  if (!FINDING || !FINDING.headline) { el.hidden = true; return; }
  const h = FINDING.headline;
  const team = FINDING.lotus.team;
  const opp = FINDING.lotus.opponents;
  const comp = h.comparison;
  const lost = h.planted - h.converted;
  const evenReview = tacticalReview();
  const oppB = opp.B;
  el.hidden = false;
  const cards = ["A", "B", "C"].map((s) => {
    const v = team[s];
    const bad = s === h.site;
    const ci = `${pct(v.wilson[0], 1)}–${pct(v.wilson[1], 1)}`;
    return `<button type="button" class="fsite ${bad ? "bad" : ""}" data-open-site="${s}" title="Open ${v.planted} ${s}-site rounds">
      <div class="ft"><span>${s} site</span><span>${bad ? "review" : "baseline"}</span></div>
      <div class="fv">${pct(v.rate, 1)}</div>
      <div class="fs">${v.converted} of ${v.planted} converted · ${v.series} series · CI ${ci}</div>
      <div class="fbar"><i style="width:${Math.round(v.rate * 100)}%"></i></div>
    </button>`;
  }).join("");
  const rs = FINDING.roundState;
  const st = rs && rs.strata;
  const std = rs && rs.standardized;
  const boot = rs && rs.clusterBootstrap;
  const loo = rs && rs.leaveOneSeriesOut;
  const audit = rs && rs.replayAudit;
  const pts = (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
  const ci = (a) => `${a[0].toFixed(1)} to ${a[1] > 0 ? "+" : ""}${a[1].toFixed(1)} pts`;
  const bootLine = boot ? `<p class="fs-note"><b>Series-cluster bootstrap:</b> ${boot.reps.toLocaleString()} resamples of the ${boot.units} series give the raw gap a 95% interval of ${ci(boot.rawDifferenceCi95Pp)} (${boot.validRaw.toLocaleString()} valid draws) and the standardised gap ${ci(boot.standardizedDifferenceCi95Pp)} (${boot.validStandardized.toLocaleString()} valid). The standardised interval crosses zero: after clustering rounds by series, the residual gap is uncertain. This is a descriptive sensitivity check, not a significance test.</p>` : "";
  const looLine = loo ? `<p class="fs-note"><b>Leave-one-series-out:</b> dropping each of the ${loo.seriesTested} series in turn keeps both gaps negative — raw ${pts(loo.rawGapRangePp[0])} to ${pts(loo.rawGapRangePp[1])} pts, standardised ${pts(loo.standardizedGapRangePp[0])} to ${pts(loo.standardizedGapRangePp[1])} pts. The largest raw swing comes from dropping ${esc(loo.mostInfluential[0].opponent)} (${esc(loo.mostInfluential[0].date)}): raw ${pts(loo.mostInfluential[0].rawGapPp)}, standardised ${pts(loo.mostInfluential[0].standardizedGapPp)} pts.</p>` : "";
  const auditLine = audit ? `<p class="fs-note"><b>Event replay audit:</b> replaying the round event stream (kills, self/team kills, revives, reversals) matched the legacy 5-minus-kills alive count on all ${audit.plantRounds} Cloud9 Lotus plants (${audit.roundsWhereReplayDiffersFromFiveMinusKills} differences; ${audit.revivesBeforePlant} revives, ${audit.killReversalsBeforePlant} kill reversals and ${audit.abnormalKillsBeforePlant} abnormal kills before plant).</p>` : "";
  const stateBlock = st && std ? `<div class="finding-state">
      <div class="fs-title">Round state at plant · B vs A+C</div>
      <div class="fs-grid">
        <div><b>Man advantage</b><span>B ${st.adv.B.converted}/${st.adv.B.planted} · A+C ${st.adv.AC.converted}/${st.adv.AC.planted}</span></div>
        <div><b>Even players</b><span>B ${st.even.B.converted}/${st.even.B.planted} · A+C ${st.even.AC.converted}/${st.even.AC.planted}</span></div>
        <div><b>Behind</b><span>B ${st.behind.B.converted}/${st.behind.B.planted} · A+C ${st.behind.AC.converted}/${st.behind.AC.planted}</span></div>
      </div>
      <p>B plants reached a man advantage less often (${st.adv.B.planted} of ${h.planted} vs ${st.adv.AC.planted} of ${comp.planted}). Standardising to the pooled alive-at-plant mix gives <b>B ${pct(std.B.rate, 1)} vs A+C ${pct(std.AC.rate, 1)}</b> (${std.differencePp > 0 ? "+" : ""}${std.differencePp.toFixed(1)} pts): round state explains part of the ${Math.abs(h.differencePp).toFixed(1)}-point raw gap, not all of it.</p>
      ${bootLine}${looLine}${auditLine}
    </div>` : "";
  el.innerHTML = `
    <div class="finding-kicker"><span class="pulse"></span>Tactical finding · Cloud9 on Lotus</div>
    <h2>Lotus B-site post-plants convert ${h.converted} of ${h.planted}: a ${Math.abs(h.differencePp).toFixed(0)}-point gap.</h2>
    <p class="finding-deck">Cloud9 converted <button type="button" class="count-btn" data-open-site="B">${h.converted} of ${h.planted} B-site plants (${pct(h.rate, 1)})</button>, Wilson 95% CI ${pct(h.wilson[0], 1)}–${pct(h.wilson[1], 1)}, across ${h.series} series. On A and C combined it converted <button type="button" class="count-btn alt" data-open-site="other">${comp.converted} of ${comp.planted} (${pct(comp.rate, 1)})</button> — <b>${Math.abs(h.differencePp).toFixed(1)} points lower on B</b>. Opponents planted B ${oppB.planted} times in Cloud9's Lotus series and converted ${oppB.converted} (${pct(oppB.rate, 1)}).</p>
    <div class="finding-sites">${cards}</div>
    ${stateBlock}
    ${tacticalReviewHtml()}
    <div class="finding-practice">
      <div>
        <div class="pt">Practice next</div>
        <p>Start with the <b>${evenReview.losses.length} lost even-player B-site post-plants</b> in the review queue. For each, check whether the first post-plant duel was lost before a teammate could trade, then run B-site post-plant crossfire drills from B Pillars and B Upper. After those, sweep the remaining ${lost - evenReview.losses.length} lost B-site post-plants.</p>
      </div>
      <div class="confidence">
        <div class="pt">Confidence · exploratory</div>
        <p>${h.planted} B-site plants across ${h.series} series. Rounds within a series are correlated, so the Wilson intervals are descriptive proportion intervals for each rate, not intervals for the gap; the cluster bootstrap above shows the standardised gap is not distinguishable from zero. Economy and utility are not controlled, and alive players are only stratified, not adjusted for economy. This is a review target, not a proven cause.</p>
      </div>
    </div>
    <div class="finding-links">
      <button type="button" data-open-site="B">View all ${h.planted} B-site rounds →</button>
      <button type="button" data-open-lost="B">Review all ${lost} lost B-site rounds →</button>
      <button type="button" id="finding-share">Copy link to this finding</button>
      <span class="spacer"></span>
      <a href="https://github.com/zyf2492313716-cloud/sightline/blob/main/docs/validation.md" target="_blank" rel="noopener">Validation &amp; method</a>
    </div>
    <details>
      <summary>Method &amp; limits</summary>
      <p><b>Denominator:</b> Cloud9 attacking rounds with a completed plant at that site in the 19 Cloud9 VCT Americas 2025 series (GRID feed). <b>Numerator:</b> rounds Cloud9 won. Sites are assigned by normalised plant coordinate against Riot's Lotus minimap (A right, B centre, C left). <b>Intervals:</b> Wilson 95% on rounds; rounds in the same series are not independent. <b>Selection:</b> only Cloud9 matches are in the sample, so opponent rates describe opponents in these series only. <b>Round state:</b> alive players are replayed from the event stream (kills, self/team kills, revives, reversals) and snapshotted at the plant, then stratified into man advantage, even and behind and standardised to the pooled mix. <b>Sensitivity:</b> 2,000 series-cluster bootstrap resamples and leave-one-series-out recomputation. <b>Not controlled:</b> economy, utility, post-plant positions and map side interactions. Full radar check, round-state table, bootstrap, sensitivity, backtest and limits: docs/validation.md.</p>
    </details>`;
  el.querySelectorAll("[data-open-site]").forEach((b) => b.addEventListener("click", () => openRounds(b.dataset.openSite, "all")));
  el.querySelectorAll("[data-open-lost]").forEach((b) => b.addEventListener("click", () => openRounds(b.dataset.openLost, "lost")));
  bindTacticalReview();
  const share = $("#finding-share");
  if (share) share.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#finding=lotus-b`;
    try { await navigator.clipboard.writeText(url); toast("Finding link copied"); }
    catch { toast("Copy: " + url); }
  });
}


function briefingTitle(f) {
  const mapName = DATA?.maps?.[f.map]?.name || f.map;
  const o = f.observed;
  if (f.metric === "attack_plant_rate") return `${esc(f.team)} plant ${esc(mapName)} in ${o.converted} of ${o.rounds} attack rounds.`;
  if (f.metric === "defense_retake_rate") return `${esc(f.team)} win ${o.converted} of ${o.rounds} ${esc(mapName)} retakes.`;
  if (f.metric === "attack_win_rate") return `${esc(f.team)} win ${o.converted} of ${o.rounds} ${esc(mapName)} attack rounds.`;
  if (f.metric === "defense_win_rate") return `${esc(f.team)} win ${o.converted} of ${o.rounds} ${esc(mapName)} defense rounds.`;
  return `${esc(f.team)} on ${esc(mapName)} · ${esc(f.label)}: ${o.converted} of ${o.rounds}.`;
}

function evidenceLine(ev) {
  if (!ev) return "";
  return `<div class="ev-line ev-${esc(ev.grade)}"><b>Evidence grade ${esc(ev.grade)} — ${esc(ev.label)}</b><span>${esc((ev.reasons || []).join("; "))}</span></div>`;
}

function renderBriefing() {
  const el = $("#briefing");
  if (!el) return;
  if (!BRIEFING || !BRIEFING.featured) { el.hidden = true; return; }
  const f = BRIEFING.featured;
  const o = f.observed, b = f.baseline;
  const mapName = DATA?.maps?.[f.map]?.name || f.map;
  const gap = f.gapPp > 0 ? `+${f.gapPp.toFixed(1)}` : f.gapPp.toFixed(1);
  const others = (BRIEFING.top || []).filter((c) => !(c.team === f.team && c.map === f.map && c.metric === f.metric)).slice(0, 3);
  const rows = others.map((c) => {
    const idx = BRIEFING.top.indexOf(c);
    const co = c.observed, cb = c.baseline, ev = c.evidence;
    return `<div class="bo-row">
      <div><b>${esc(c.team)} · ${esc(c.mapName || DATA?.maps?.[c.map]?.name || c.map)} · ${esc(c.label)}</b><div class="mono">${co.series} series · ${co.games} games · ${esc(c.tier)}${ev ? ` · <span class="grade grade-${esc(ev.grade)}">Grade ${esc(ev.grade)}</span>` : ""}</div></div>
      <div class="mono">${co.converted}/${co.rounds}</div>
      <div class="mono">${ratioPct1(co.converted, co.rounds)} vs ${ratioPct1(cb.converted, cb.rounds)}</div>
      <div class="mono">${c.gapPp > 0 ? "+" : ""}${c.gapPp.toFixed(1)} pts</div>
      <button type="button" data-open-briefing="${idx}">View ${co.rounds} rounds</button>
      <div class="bo-note" style="grid-column:1 / -1">${esc(c.note || "")}${ev ? `<div class="bo-evidence"><b>Grade ${esc(ev.grade)} — ${esc(ev.label)}:</b> ${esc((ev.reasons || []).join("; "))}.</div>` : ""}</div>
    </div>`;
  }).join("");
  const inc = BRIEFING.inconclusive;
  el.hidden = false;
  el.innerHTML = `
    <div class="finding-kicker"><span class="pulse"></span>Opponent brief · ${BRIEFING.scanned.samples} opponent-map samples scanned</div>
    <h2>${briefingTitle(f)}</h2>
    <p class="finding-deck"><b>${o.converted} of ${o.rounds} (${ratioPct1(o.converted, o.rounds)})</b> versus <b>${b.converted} of ${b.rounds} (${ratioPct1(b.converted, b.rounds)})</b> for ${esc(f.baselineScope || "other opponents on the same map")} — <b>${gap} points</b>, across ${o.series} series. Wilson 95% CI ${pct(o.wilson[0], 1)}–${pct(o.wilson[1], 1)}; this is a proportion interval for the observed rate, not an interval for the gap.${f.allMapsBaseline ? ` All-map pooled baseline (auxiliary, not used for the gap): ${f.allMapsBaseline.converted}/${f.allMapsBaseline.rounds} (${ratioPct1(f.allMapsBaseline.converted, f.allMapsBaseline.rounds)}).` : ""}</p>
    ${evidenceLine(f.evidence)}
    <div class="briefing-grid">
      <div>
        <div class="pt">Review &amp; adjustment</div>
        <p>${esc(f.recommendation)}</p>
      </div>
      <div class="limits">
        <div class="pt">Falsify &amp; limits</div>
        <p>${esc(f.limitation)}</p>
      </div>
    </div>
    <div class="finding-links">
      <button type="button" data-open-briefing="featured">View all ${o.rounds} rounds →</button>
      <button type="button" id="briefing-share">Copy link to this brief</button>
      <span class="spacer"></span>
      <a href="https://github.com/zyf2492313716-cloud/sightline/blob/main/pipeline/opponent_findings.py" target="_blank" rel="noopener">Findings engine</a>
    </div>
    <div class="briefing-others">
      <div class="bo-head">Showing ${1 + others.length} of ${BRIEFING.scanned.eligible} eligible comparison rows, including the featured row${inc ? " · 1 monitor-only row below is not counted" : ""} · ${BRIEFING.scanned.comparisons} scanned · full table in <a href="data/findings.json" target="_blank" rel="noopener">findings.json</a></div>
      ${rows}
      ${inc ? `<div class="bo-inconclusive"><b>Monitor only · NOT eligible · Grade ${esc(inc.evidence?.grade || "D")} (${esc(inc.evidence?.label || "Inconclusive")}):</b> ${esc(inc.sampleLabel)} — ${esc(inc.note)}${inc.evidence ? `<div class="bo-evidence">${esc((inc.evidence.reasons || []).join("; "))}.</div>` : ""}</div>` : ""}
    </div>
    <details>
      <summary>How this brief was selected</summary>
      <p>${esc(BRIEFING.method)} A finding is a review target, not a prediction. The featured row is the highest-ranked eligible comparison with at least three series; its ${o.rounds} contributing rounds are listed and filtered in the modal. Thresholds: at least ${BRIEFING.thresholds.minRounds} rounds (or ${BRIEFING.thresholds.minPlants} opponent plants for retake rate) and at least ${BRIEFING.thresholds.minSeries} series. The comparator is map-matched: other opponents on the same map and side/metric, and the comparator itself must clear the same minimum-sample bar. The all-map pooled rate is shown only as an auxiliary column. Grade B needs at least 3 series, 30 denominator rounds, a leave-one-series-out gap that keeps its sign, and a Wilson 95% proportion interval for the observed rate that excludes the map-matched baseline rate (a screening check, not an interval for the gap); Grade C passes thresholds but misses a B check; Grade D is below threshold, monitor only, and never counted in the eligible total. Grade A is reserved for held-out validation and is not awarded here. ${esc(BRIEFING.selection?.multiplicity || "")} Full table and limits: docs/validation.md.</p>
    </details>`;
  el.querySelectorAll("[data-open-briefing]").forEach((btn) => btn.addEventListener("click", () => {
    const key = btn.dataset.openBriefing;
    openBriefing(key === "featured" ? BRIEFING.featured : BRIEFING.top[Number(key)]);
  }));
  const share = $("#briefing-share");
  if (share) share.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#briefing=${encodeURIComponent(f.team.toLowerCase().replace(/\s+/g, "-") + "-" + f.map)}`;
    try { await navigator.clipboard.writeText(url); toast("Brief link copied"); }
    catch { toast("Copy: " + url); }
  });
}

function modalRows() {
  if (!MODAL || !FINDING) return [];
  const L = FINDING.lotus;
  if (MODAL.view === "opp") return L.opponents[MODAL.site]?.rounds || [];
  if (MODAL.site === "other") return [...L.team.A.rounds, ...L.team.C.rounds];
  return L.team[MODAL.site]?.rounds || [];
}


function briefingSubset(f, view) {
  const rows = f.rounds || [];
  if (view === "all") return rows;
  if (f.metric === "attack_plant_rate") {
    if (view === "yes") return rows.filter((r) => r.planted);
    if (view === "no") return rows.filter((r) => !r.planted);
  }
  if (view === "won") return rows.filter((r) => r.won);
  if (view === "lost") return rows.filter((r) => !r.won);
  return rows;
}

function setModalInert(on) {
  document.querySelectorAll(".topbar, main, .foot").forEach((el) => { el.inert = on; });
}
function showModal(modal) {
  if (!modal) return;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  setModalInert(true);
}
function hideModal(modal) {
  if (modal) modal.hidden = true;
  document.body.style.overflow = "";
  setModalInert(false);
}

function renderBriefingModal() {
  const modal = $("#rounds-modal");
  const f = MODAL.finding;
  const o = f.observed, b = f.baseline;
  const mapName = DATA?.maps?.[f.map]?.name || f.map;
  $("#modal-title").textContent = `${f.team} on ${mapName} · ${f.label}`;
  $("#modal-sub").textContent = `${o.converted} of ${o.rounds} (${pct(o.rate, 1)}) · map-matched baseline ${b.converted} of ${b.rounds} (${pct(b.rate, 1)}) · ${o.series} series · sorted newest first.`;
  const evEl = $("#modal-evidence");
  if (evEl) {
    if (f.evidence) { evEl.hidden = false; evEl.className = `modal-evidence ev-${f.evidence.grade}`; evEl.innerHTML = `<b>Evidence grade ${esc(f.evidence.grade)} — ${esc(f.evidence.label)}</b><span>${esc((f.evidence.reasons || []).join("; "))}</span>`; }
    else { evEl.hidden = true; evEl.innerHTML = ""; }
  }
  const tabs = [["all", `All ${f.rounds.length}`]];
  if (f.metric === "attack_plant_rate") tabs.push(["yes", `Planted ${o.converted}`], ["no", `No plant ${o.rounds - o.converted}`]);
  else tabs.push(["won", `Won ${o.converted}`], ["lost", `Lost ${o.rounds - o.converted}`]);
  if (!tabs.some(([k]) => k === MODAL.view)) MODAL.view = "all";
  $("#modal-tabs").innerHTML = tabs.map(([k, label]) => `<button type="button" data-view="${k}" class="${MODAL.view === k ? "on" : ""}" aria-pressed="${MODAL.view === k}">${esc(label)}</button>`).join("");
  $("#modal-tabs").querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => {
    MODAL.view = btn.dataset.view;
    renderModal();
    const activeTab = $("#modal-tabs button.on");
    if (activeTab) activeTab.focus();
  }));
  const rows = briefingSubset(f, MODAL.view);
  $("#rounds-list").innerHTML = rows.length ? rows.map((r) => {
    const line = `Game ${r.game} · Round ${r.round}${r.detail ? " · " + r.detail : ""} · ${r.id}`;
    return `<div class="rrow">
      <div class="rd">${esc(r.date)}</div>
      <div class="rm"><b>${esc(r.series)}</b><span title="${esc(line)}">${esc(line)}</span></div>
      <div class="res ${r.won ? "won" : "lost"}">${r.won ? "WON" : "LOST"}</div>
    </div>`;
  }).join("") : `<p class="modal-sub">No rounds in this slice.</p>`;
  showModal(modal);
}

function renderModal() {
  const modal = $("#rounds-modal");
  if (!modal) return;
  if (!MODAL) { hideModal(modal); return; }
  if (MODAL.kind === "briefing") { renderBriefingModal(); return; }
  const evEl = $("#modal-evidence");
  if (evEl) { evEl.hidden = true; evEl.innerHTML = ""; }
  if (!FINDING) { hideModal(modal); return; }
  const L = FINDING.lotus;
  const site = MODAL.site;
  const comp = L.comparison;
  const teamRows = site === "other" ? [...L.team.A.rounds, ...L.team.C.rounds] : L.team[site].rounds;
  const all = [...teamRows].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  const lost = all.filter((r) => !r.won);
  const won = all.filter((r) => r.won);
  let rows = all, title, sub;
  if (site === "other") {
    title = "Cloud9 on Lotus · A and C sites";
    sub = `${comp.converted} of ${comp.planted} converted (${pct(comp.rate, 1)}) · Wilson 95% CI ${pct(comp.wilson[0], 1)}–${pct(comp.wilson[1], 1)} · ${comp.series} series. Sorted newest first.`;
  } else if (MODAL.view === "opp") {
    const v = L.opponents[site];
    rows = [...v.rounds].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
    title = `Opponents on Lotus · ${site} site`;
    sub = `${v.converted} of ${v.planted} converted (${pct(v.rate, 1)}) · Wilson 95% CI ${pct(v.wilson[0], 1)}–${pct(v.wilson[1], 1)} · ${v.series} series · opponents in Cloud9's Lotus series.`;
  } else {
    const v = L.team[site];
    title = `Cloud9 on Lotus · ${site} site`;
    sub = `${v.converted} of ${v.planted} converted (${pct(v.rate, 1)}) · Wilson 95% CI ${pct(v.wilson[0], 1)}–${pct(v.wilson[1], 1)} · ${v.series} series. Sorted newest first.`;
    if (MODAL.view === "lost") rows = lost;
    if (MODAL.view === "won") rows = won;
  }
  $("#modal-title").textContent = title;
  $("#modal-sub").textContent = sub;
  const tabs = [];
  if (site === "other") {
    tabs.push(["all", `All ${all.length}`]);
  } else {
    tabs.push(["all", `All ${all.length}`], ["lost", `Lost ${lost.length}`], ["won", `Won ${won.length}`]);
    const ov = L.opponents[site];
    if (ov && ov.rounds.length) tabs.push(["opp", `Opponents ${ov.rounds.length}`]);
  }
  if (!tabs.some(([k]) => k === MODAL.view)) MODAL.view = "all";
  $("#modal-tabs").innerHTML = tabs.map(([k, label]) => `<button type="button" data-view="${k}" class="${MODAL.view === k ? "on" : ""}" aria-pressed="${MODAL.view === k}">${esc(label)}</button>`).join("");
  $("#modal-tabs").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    MODAL.view = b.dataset.view;
    renderModal();
    const activeTab = $("#modal-tabs button.on");
    if (activeTab) activeTab.focus();
  }));
  $("#rounds-list").innerHTML = rows.length ? rows.map((r) => {
    const stateShort = r.alivePlant != null ? ` · ${r.alivePlant}v${r.aliveDef}${r.firstBlood === true ? " FB plant" : r.firstBlood === false ? " FB def" : ""}` : "";
    const seriesLine = `${r.series} · Game ${r.game} · Round ${r.round}${stateShort}`;
    return `<div class="rrow ${MODAL.view === "opp" ? "opp" : ""}">
      <div class="rd">${esc(r.date)}</div>
      <div class="rm"><b>${esc(r.series)}</b><span title="${esc(seriesLine)} · round id ${esc(r.id)}">Game ${r.game} · Round ${r.round}${esc(stateShort)} · ${esc(r.id)}</span></div>
      <div class="res ${r.won ? "won" : "lost"}">${r.won ? "WON" : "LOST"}</div>
    </div>`;
  }).join("") : `<p class="modal-sub">No rounds in this slice.</p>`;
  const actions = $("#modal-actions"), addLost = $("#modal-add-lost"), actionNote = $("#modal-actions-note");
  if (actions && addLost && actionNote) {
    if (site !== "other" && MODAL.view === "lost" && rows.length) {
      actions.hidden = false;
      const siteName = site.toUpperCase();
      addLost.textContent = `Add all ${rows.length} lost ${siteName}-site rounds to review`;
      actionNote.textContent = `Includes every lost ${siteName}-site post-plant shown above, not only the even-player subset.`;
      addLost.onclick = () => {
        const added = queueAddLostSiteRounds(rows, siteName);
        actionNote.textContent = added ? `${added} new round${added === 1 ? "" : "s"} added. All ${rows.length} lost ${siteName}-site rounds are now in the review queue.` : `All ${rows.length} lost ${siteName}-site rounds are already in the review queue.`;
      };
    } else {
      actions.hidden = true;
      addLost.onclick = null;
      actionNote.textContent = "";
    }
  }
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  setModalInert(true);
}

function openRounds(site, view = "all") {
  if (!FINDING) return;
  const modal = $("#rounds-modal");
  if (modal && modal.hidden) modalReturnFocus = document.activeElement;
  MODAL = { site, view };
  renderModal();
  const close = $("#modal-close"); if (close) close.focus();
}

function openBriefing(f) {
  if (!f) return;
  const modal = $("#rounds-modal");
  if (modal && modal.hidden) modalReturnFocus = document.activeElement;
  MODAL = { kind: "briefing", finding: f, view: "all" };
  renderModal();
  const close = $("#modal-close"); if (close) close.focus();
}

function closeRounds() {
  MODAL = null;
  const modal = $("#rounds-modal");
  hideModal(modal);
  if (modalReturnFocus && modalReturnFocus.isConnected && typeof modalReturnFocus.focus === "function") modalReturnFocus.focus();
  modalReturnFocus = null;
}

function bindModal() {
  const modal = $("#rounds-modal");
  if (!modal) return;
  $("#modal-close").addEventListener("click", closeRounds);
  const backdrop = modal.querySelector("[data-close]");
  if (backdrop) backdrop.addEventListener("click", closeRounds);
  document.addEventListener("keydown", (e) => {
    if (modal.hidden) return;
    if (e.key === "Escape") { closeRounds(); return; }
    if (e.key !== "Tab") return;
    const focusables = [...modal.querySelectorAll('button:not([disabled]), a[href], select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !modal.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !modal.contains(active))) { e.preventDefault(); first.focus(); }
  });
}

function boxScore(v, d = 0) { return v == null ? "n/a" : (v * 100).toFixed(d) + "%"; }

function renderBrief(t, side) {
  const a = t.attack, d = t.defense, fb = t.firstBlood;
  const sfb = sideFirstBlood(t, side);
  const util = Object.entries(t.util?.[side] || {}).slice(0, 3).map(([k, v]) => `${titleCase(k)} ${v}`).join(", ") || "n/a";
  const pk = peakFor(t, side);
  const lines = [
    `SCOUT CARD — ${teamName(state.team)} on ${DATA.maps[state.map].name} (${side.toUpperCase()})`,
    `Sample: ${t.rounds} rounds across ${t.games} games · 2025 VCT Americas (GRID).`,
    ``,
    `Attack: ${pct(a.winRate)} round win rate · plant ${pct(a.plantRate)} · plant at ${num(a.avgPlantTime)}s · post-plant ${pct(a.postPlantRate)}.`,
    `Defense: ${pct(d.winRate)} round win rate · opp plant ${pct(d.oppPlantRate)} · retake ${pct(d.retakeRate)}.`,
    `First blood (${side}): ${pct(sfb.rate)} of rounds (${sfb.got} of ${sfb.rounds}). Across both sides: win ${pct(fb.winAfterGot)} after getting it, ${pct(fb.winAfterLost)} after losing it.`,
    `Peak ${side === "attack" ? "plant" : "death"} cluster: ${pk ? pk.dir + " (" + boxScore(pk.share) + " of marks)" : "n/a"}.`,
    `Top ${side} utility: ${util}.`,
    ...coachPlan(t, side).items.slice(0, 2).map((item) => `Next practice — ${item.tag}: ${item.gap}. ${item.action}`),
    ``,
    `First-pass read from GRID event data — describes this sample, not a match prediction.`,
  ];
  $("#brief").textContent = lines.join("\n");
}

function renderHeader(t, side) {
  const mapName = DATA.maps[state.map].name;
  document.querySelectorAll("#side-seg button").forEach((b) => {
    const on = b.dataset.side === side;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("#title").innerHTML = `${esc(teamName(state.team))} <span class="on">on</span> ${esc(mapName)}`;
  const sideRounds = side === "attack" ? t.attack.rounds : t.defense.rounds;
  $("#subline").textContent = `${sideRounds} ${side} rounds · ${t.games} games in sample · ${t.rounds} total rounds on this map`;
  $("#side-stamp").textContent = side.toUpperCase();
  $("#sample-note").textContent = `${t.rounds} rounds · ${t.games} games on ${mapName}`;
  $("#layer-title").textContent = layerLabel(side, state.layer);
  $("#legend").innerHTML = `<i style="background:${colorOf(state.layer)}"></i>${esc(layerLabel(side, state.layer))}`;
}

function render() {
  const t = currentTeamMap();
  const side = state.side;
  // guard layer validity
  if (!LAYERS[side].some((l) => l.key === state.layer)) state.layer = side === "attack" ? "plant" : "opp_plant";
  renderHeader(t, side);
  renderPriority();
  renderWorkedCase(t, side);
  renderKpis(t, side);
  renderLayers();
  drawMap(t, side, state.layer);
  renderTiming(t, side);
  renderUtil(t, side);
  renderPlayers(t);
  renderInsights(t, side);
  renderCoach(t, side);
  renderBrief(t, side);
}

function populateSelects() {
  const teamSel = $("#team-sel");
  const teams = Object.keys(DATA.teams).sort((a, b) => {
    if (a === "Cloud9") return 1;
    if (b === "Cloud9") return -1;
    return teamName(a).localeCompare(teamName(b));
  });
  teamSel.innerHTML = teams.map((t) => `<option value="${esc(t)}">${esc(teamName(t))}${t === "Cloud9" ? " (self)" : ""}</option>`).join("");
  if (!DATA.teams[state.team]) state.team = teams[0];
  teamSel.value = state.team;
  teamSel.addEventListener("change", () => {
    state.team = teamSel.value;
    populateMaps();
    syncHash();
    render();
  });
  populateMaps();
}

function populateMaps() {
  const mapSel = $("#map-sel");
  const maps = Object.entries(DATA.teams[state.team]).sort((a, b) => b[1].rounds - a[1].rounds).map(([m]) => m);
  mapSel.innerHTML = maps.map((m) => `<option value="${esc(m)}">${esc(DATA.maps[m].name)} · ${DATA.teams[state.team][m].rounds} rounds</option>`).join("");
  if (!DATA.teams[state.team][state.map]) state.map = maps[0];
  mapSel.value = state.map;
  mapSel.onchange = () => {
    state.map = mapSel.value;
    syncHash();
    render();
  };
}

function bindControls() {
  document.querySelectorAll("#side-seg button").forEach((b) => b.addEventListener("click", () => {
    state.side = b.dataset.side;
    state.layer = state.side === "attack" ? "plant" : "opp_plant";
    document.querySelectorAll("#side-seg button").forEach((x) => x.classList.toggle("on", x === b));
    syncHash();
    render();
  }));
  $("#copy-btn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#brief").textContent);
      toast("Scout brief copied");
    } catch {
      toast("Select the brief text to copy");
    }
  });
}

/* ================= utility map ================= */
const BUCKET_LABEL_SHORT = { pre: "before barrier", early: "0–30s", mid: "30–60s", late: "60s+" };
let LAST_U_GRID = {};
let U_ROUND_MAP = new Map();
let W_ROUND_MAP = new Map();

function abilityMeta(id) {
  return TACTICS?.meta?.abilities?.[id] || TACTICS?.abilities?.[id] || { id, name: titleCase(id), group: "other", slot: "OTHER" };
}
function abilityLabel(id) { return abilityMeta(id).name; }
function utilTeamList() {
  return Object.keys(TACTICS?.utility || {}).sort((a, b) => {
    if (a === "Cloud9") return 1; if (b === "Cloud9") return -1;
    return teamName(a).localeCompare(teamName(b));
  });
}
function utilMapList(team) {
  return Object.keys(TACTICS?.utility?.[team] || {}).sort((a, b) => mapName(a).localeCompare(mapName(b)));
}
function utilSideList(team, map) {
  return Object.keys(TACTICS?.utility?.[team]?.[map] || {});
}
function utilAgents(team, map, side) {
  return Object.keys(TACTICS?.utility?.[team]?.[map]?.[side] || {});
}
function utilAbilities(team, map, side, agent) {
  return Object.keys(TACTICS?.utility?.[team]?.[map]?.[side]?.[agent] || {});
}
function utilSlice(team = U.team, map = U.map, side = U.side, agent = U.agent, ability = U.ability) {
  return TACTICS?.utility?.[team]?.[map]?.[side]?.[agent]?.[ability] || null;
}
function agentCastTotal(team, map, side, agent) {
  return Object.values(TACTICS?.utility?.[team]?.[map]?.[side]?.[agent] || {}).reduce((s, v) => s + (v.casts || 0), 0);
}
function pickAbilityForAgent(team, map, side, agent) {
  const abs = utilAbilities(team, map, side, agent);
  let best = null;
  for (const ab of abs) {
    const s = TACTICS.utility[team][map][side][agent][ab];
    const g = abilityMeta(ab).group;
    const pref = g === "placeable" && s.casts >= 5 ? 2 : 0;
    if (!best || pref > best.pref || (pref === best.pref && s.casts > best.casts)) best = { agent, ability: ab, pref, casts: s.casts };
  }
  return best ? best.ability : "";
}
function defaultUtilityPick(team, map, side) {
  const agents = utilAgents(team, map, side);
  let best = null;
  for (const ag of agents) {
    for (const ab of utilAbilities(team, map, side, ag)) {
      const s = TACTICS.utility[team][map][side][ag][ab];
      const g = abilityMeta(ab).group;
      const pref = g === "placeable" && s.casts >= 5 ? 2 : 0;
      if (!best || pref > best.pref || (pref === best.pref && s.casts > best.casts)) best = { agent: ag, ability: ab, pref, casts: s.casts };
    }
  }
  return best || { agent: agents[0] || "", ability: "" };
}
function ensureUState() {
  if (!TACTICS?.utility) return;
  const teams = utilTeamList();
  if (!teams.length) return;
  if (!teams.includes(U.team)) U.team = teams.includes("NRG") ? "NRG" : teams[0];
  const maps = utilMapList(U.team);
  if (!maps.includes(U.map)) U.map = maps.includes("lotus") ? "lotus" : maps[0];
  const sides = utilSideList(U.team, U.map);
  if (!sides.includes(U.side)) U.side = sides.includes("attack") ? "attack" : sides[0];
  const agents = utilAgents(U.team, U.map, U.side);
  if (!agents.includes(U.agent)) {
    const p = defaultUtilityPick(U.team, U.map, U.side);
    U.agent = p.agent; U.ability = p.ability;
  }
  if (!utilAbilities(U.team, U.map, U.side, U.agent).includes(U.ability)) U.ability = pickAbilityForAgent(U.team, U.map, U.side, U.agent);
}
function syncUtilityFromScout() {
  if (!TACTICS?.utility) return;
  if (TACTICS.utility[state.team]) U.team = state.team;
  if (utilMapList(U.team).includes(state.map)) U.map = state.map;
  if (utilSideList(U.team, U.map).includes(state.side)) U.side = state.side;
  U.cell = null;
  if (!utilAgents(U.team, U.map, U.side).includes(U.agent)) U.agent = "";
  ensureUState();
}
function utilityBucketOf(t) {
  if (t == null) return "unknown";
  if (t <= 0) return "pre";
  if (t <= 30) return "early";
  if (t <= 60) return "mid";
  return "late";
}
function filterUtility(slice, bucket, cell) {
  const out = [];
  let casts = 0;
  const grid = {};
  if (!slice) return { rounds: out, casts: 0, grid };
  for (const r of slice.roundsList || []) {
    const evs = [];
    for (const e of r.events || []) {
      const ck = e[0], t = e[1], player = e[2];
      if (bucket !== "all" && utilityBucketOf(t) !== bucket) continue;
      if (cell && ck !== cell) continue;
      evs.push({ cell: ck, t, player });
    }
    if (evs.length) {
      out.push({ meta: r, events: evs });
      casts += evs.length;
      for (const e of evs) grid[e.cell] = (grid[e.cell] || 0) + 1;
    }
  }
  return { rounds: out, casts, grid };
}
function buildLeaderboard(team, map, side, bucket) {
  const rows = [];
  for (const ag of utilAgents(team, map, side)) {
    for (const ab of utilAbilities(team, map, side, ag)) {
      const s = TACTICS.utility[team][map][side][ag][ab];
      let casts = 0; const rset = new Set(); const sset = new Set();
      for (const r of s.roundsList || []) {
        for (const e of r.events || []) {
          if (bucket === "all" || utilityBucketOf(e[1]) === bucket) { casts++; rset.add(r.id); sset.add(r.seriesId); }
        }
      }
      if (casts > 0) rows.push({ agent: ag, ability: ab, group: abilityMeta(ab).group, casts, rounds: rset.size, eligible: s.eligibleRounds, series: sset.size });
    }
  }
  return rows.sort((a, b) => b.casts - a.casts || a.ability.localeCompare(b.ability));
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
function drawUtilityMap(filtered, grid) {
  const canvas = $("#u-heat");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const meta = DATA.maps[U.map];
  if (!meta) return;
  const img = $("#u-map-img");
  if (uImgSlug !== meta.slug) {
    uImgSlug = meta.slug;
    img.onload = () => drawUtilityMap(filtered, grid);
    img.src = `img/maps/${meta.slug}.png`;
  }
  LAST_U_GRID = grid;
  const entries = Object.entries(grid).map(([k, v]) => { const [ix, iy] = k.split(",").map(Number); return { ix, iy, v, key: k }; }).filter((d) => Number.isFinite(d.ix) && Number.isFinite(d.iy) && d.v > 0);
  const empty = $("#u-empty"), tag = $("#u-hot-tag");
  if (!filtered.casts || !entries.length) {
    if (empty) empty.style.display = "flex";
    if (tag) tag.style.display = "none";
    return;
  }
  if (empty) empty.style.display = "none";
  const gridN = TACTICS.meta.grid;
  const cell = W / gridN;
  const metaAb = abilityMeta(U.ability);
  const color = GROUP_COLOR[metaAb.group] || "#55d6ff";
  entries.sort((a, b) => b.v - a.v);
  const top = entries[0];
  const total = filtered.casts;
  const cluster = entries.filter((e) => Math.max(Math.abs(e.ix - top.ix), Math.abs(e.iy - top.iy)) <= 3).reduce((s, e) => s + e.v, 0);
  // soft density blobs
  ctx.globalCompositeOperation = "lighter";
  for (const e of entries) {
    const cx = ((e.ix + 0.5) / gridN) * W, cy = ((e.iy + 0.5) / gridN) * H;
    const weight = Math.pow(e.v / top.v, 0.62);
    const r = cell * (1.5 + 1.6 * weight);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, hexA(color, 0.40 + 0.38 * weight));
    g.addColorStop(0.45, hexA(color, 0.14 + 0.2 * weight));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  // individual casts, binned to cells and jittered within the cell for visibility
  let idx = 0;
  for (const r of filtered.rounds) {
    for (const e of r.events) {
      const [ix, iy] = e.cell.split(",").map(Number);
      const jx = ((hashStr(`${e.player}|${e.t}|${idx}|x`) % 9) - 4) * cell * 0.055;
      const jy = ((hashStr(`${e.player}|${e.t}|${idx}|y`) % 9) - 4) * cell * 0.055;
      const cx = (ix + 0.5) * cell + jx, cy = (iy + 0.5) * cell + jy;
      ctx.beginPath(); ctx.arc(cx, cy, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = hexA(color, 0.72); ctx.fill();
      idx++;
    }
  }
  // selected cell outline
  if (U.cell && grid[U.cell]) {
    const [ix, iy] = U.cell.split(",").map(Number);
    ctx.strokeStyle = "#ffb454"; ctx.lineWidth = 3;
    ctx.strokeRect(ix * cell, iy * cell, cell, cell);
  }
  // peak ring
  const px = ((top.ix + 0.5) / gridN) * W, py = ((top.iy + 0.5) / gridN) * H;
  ctx.strokeStyle = hexA(color, 0.95); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, 18, 0, Math.PI * 2); ctx.stroke();
  if (tag) {
    tag.style.display = "block";
    tag.style.left = `${((top.ix + 0.5) / gridN) * 100}%`;
    tag.style.top = `${((top.iy + 0.5) / gridN) * 100}%`;
    tag.style.transform = top.ix < 5 ? "translate(0,-125%)" : top.ix > gridN - 6 ? "translate(-100%,-125%)" : "translate(-50%,-125%)";
    tag.style.color = color;
    tag.style.borderColor = hexA(color, 0.75);
    tag.textContent = U.cell && grid[U.cell]
      ? `${grid[U.cell]} CASTS · ${filtered.rounds.length} ROUND${filtered.rounds.length === 1 ? "" : "S"}`
      : `TOP BIN · ${pct(top.v / total)} OF CASTS`;
  }
}
function roundCardHtml(meta, detail, addAttr, addId, extraClass = "") {
  const res = meta.won === true ? "WON" : meta.won === false ? "LOST" : "—";
  return `<div class="round-card ${extraClass}">
    <div class="rc-date">${esc(meta.date || "")}</div>
    <div class="rc-main"><b>${esc(meta.series || "")} · G${esc(meta.game)} R${esc(meta.round)}</b><span>${esc(meta.id)} · ${esc(sideLabel(meta.side))}</span></div>
    <div class="rc-detail">${detail}</div>
    <div class="rc-add"><button type="button" class="mini-btn" ${addAttr}="${esc(addId)}">+ Review</button> <span class="res ${meta.won === true ? "won" : "lost"}">${res}</span></div>
  </div>`;
}
function renderUtility() {
  if (!TACTICS?.utility) return;
  ensureUState();
  const teamSel = $("#u-team"), mapSel = $("#u-map"), agentSel = $("#u-agent"), abSel = $("#u-ability"), bucketSel = $("#u-bucket");
  if (!teamSel) return;
  const teams = utilTeamList();
  setSelect(teamSel, teams.map((t) => [t, teamName(t) + (t === "Cloud9" ? " (self)" : "")]), U.team);
  setSelect(mapSel, utilMapList(U.team).map((m) => [m, `${mapName(m)}`]), U.map);
  const agents = utilAgents(U.team, U.map, U.side).sort((a, b) => agentCastTotal(U.team, U.map, U.side, b) - agentCastTotal(U.team, U.map, U.side, a));
  setSelect(agentSel, agents.map((a) => [a, `${titleCase(a)} · ${agentCastTotal(U.team, U.map, U.side, a)} all-ability casts`]), U.agent);
  const abs = utilAbilities(U.team, U.map, U.side, U.agent).sort((a, b) => (TACTICS.utility[U.team][U.map][U.side][U.agent][b].casts - TACTICS.utility[U.team][U.map][U.side][U.agent][a].casts));
  setSelect(abSel, abs.map((a) => [a, `${abilityLabel(a)} · ${TACTICS.utility[U.team][U.map][U.side][U.agent][a].casts} casts`]), U.ability);
  if (bucketSel) bucketSel.value = U.bucket;
  document.querySelectorAll("#u-side button").forEach((b) => {
    const on = b.dataset.side === U.side;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  const slice = utilSlice();
  if (!slice) return;
  const filtered = filterUtility(slice, U.bucket, U.cell);
  const rounds = filtered.rounds;
  const seriesCount = new Set(rounds.map((r) => r.meta.seriesId)).size;
  const players = {};
  for (const r of rounds) {
    for (const e of r.events) {
      if (!players[e.player]) players[e.player] = { casts: 0, rounds: new Set() };
      players[e.player].casts++;
      players[e.player].rounds.add(r.meta.id);
    }
  }
  const playerRows = Object.entries(players).map(([name, v]) => ({ name, casts: v.casts, rounds: v.rounds.size })).sort((a, b) => b.casts - a.casts || a.name.localeCompare(b.name));
  const mn = mapName(U.map), tn = teamName(U.team), ag = titleCase(U.agent), ab = abilityLabel(U.ability), group = abilityMeta(U.ability).group;
  const filterLine = `Utility map · ${tn} · ${mn} · ${sideLabel(U.side)} · ${ag} · ${ab} · ${BUCKET_LABEL[U.bucket]}${U.cell ? ` · cell ${U.cell}` : ""}`;
  const bucketPhrase = U.bucket === "all" ? "all times" : `time bucket ${BUCKET_LABEL[U.bucket]}`;
  const cellPhrase = U.cell ? ` · cell ${U.cell}` : "";
  const title = `${ag} · ${ab} · ${tn} on ${mn}`;
  $("#u-map-title").textContent = `${ab} · ${ag} · ${tn} on ${mn}`;
  $("#u-legend").innerHTML = `<i style="background:${GROUP_COLOR[group] || "#55d6ff"}"></i>cast origins`;
  // selected cell chip
  const chip = $("#u-cell-chip");
  if (chip) {
    if (U.cell) {
      chip.hidden = false;
      chip.innerHTML = `CELL ${esc(U.cell)} · ${filtered.grid[U.cell] || 0} casts <button type="button" data-u-cell-clear aria-label="Clear cell filter">×</button>`;
    } else { chip.hidden = true; chip.innerHTML = ""; }
  }
  const eligible = slice.eligibleRounds;
  const roundRate = eligible ? rounds.length / eligible : null;
  $("#u-kpis").innerHTML = [
    ukpi("Casts", String(filtered.casts), "", `${slice.casts} in full slice${U.bucket === "all" && !U.cell ? "" : " before filters"}`, "cool"),
    ukpi("Rounds with a cast", String(rounds.length), `/${eligible}`, `${pct1(roundRate)} of eligible ${esc(ag)} ${sideLabel(U.side)} rounds`, "hot"),
    ukpi("Eligible rounds", String(eligible), "", `rounds where ${esc(ag)} was on ${esc(sideLabel(U.side))} for ${esc(tn)}`, ""),
    ukpi("Series", String(seriesCount), "", `${slice.series} series in full slice · ${bucketPhrase}`, "warn"),
  ].join("");
  $("#u-players").innerHTML = playerRows.length
    ? `<thead><tr><th>Player</th><th>Casts</th><th>Rounds</th></tr></thead><tbody>${playerRows.map((p) => `<tr><td class="pname">${esc(p.name)}</td><td>${p.casts}</td><td>${p.rounds}</td></tr>`).join("")}</tbody>`
    : `<tbody><tr><td class="pname">No matching player casts</td><td>0</td><td>0</td></tr></tbody>`;
  $("#u-rule").textContent = `${TACTICS.meta.utilityRule} Eligible rounds above are rounds on this team-map-side where ${ag} appears in the round roster. A round with several casts counts once for round frequency; total casts stay separate.`;
  // leaderboard
  const board = buildLeaderboard(U.team, U.map, U.side, U.bucket);
  $("#u-board-unit").textContent = `${board.length} abilities · ${BUCKET_LABEL[U.bucket]}`;
  $("#u-leaderboard").innerHTML = board.length ? board.slice(0, 24).map((row) => `<button type="button" class="lrow ${row.agent === U.agent && row.ability === U.ability ? "on" : ""}" data-u-agent="${esc(row.agent)}" data-u-ability="${esc(row.ability)}" aria-pressed="${row.agent === U.agent && row.ability === U.ability}">
      <span class="dot" style="background:${GROUP_COLOR[row.group] || "#85938c"}"></span>
      <span class="nm">${esc(abilityLabel(row.ability))}<small>${esc(titleCase(row.agent))} · ${esc(row.group)}</small></span>
      <span class="cv">${row.casts} casts</span>
      <span class="rv">${row.rounds}/${row.eligible} rds</span>
    </button>`).join("") : `<div class="fine">No casts in this time bucket.</div>`;
  $("#u-selection").innerHTML = `<p><b>${esc(ab)}</b> · ${esc(group)} · ${esc(ag)}</p>
    <p>${esc(tn)} on ${esc(mn)} · ${esc(sideLabel(U.side))} · ${esc(bucketPhrase)}${esc(cellPhrase)}</p>
    <p><b>${filtered.casts}</b> casts across <b>${rounds.length}</b> rounds; <b>${eligible}</b> eligible ${esc(ag)} ${esc(sideLabel(U.side))} rounds in this slice; <b>${seriesCount}</b> series present${U.cell ? " after the cell filter" : ""}.</p>
    <p>Cast origin is where the caster stood at activation, not where the object landed. Casting more often is not evidence that an ability worked.</p>`;
  // map & foot
  const topEntry = Object.entries(filtered.grid).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
  const footBin = U.cell && filtered.grid[U.cell]
    ? `Selected bin: <b>${filtered.grid[U.cell]} casts in ${rounds.length} round${rounds.length === 1 ? "" : "s"}</b>.`
    : `Top bin: <b>${entriesTopText(filtered.grid, filtered.casts)}</b>.`;
  const topBtn = !U.cell && topEntry ? ` <button type="button" class="map-top-btn" data-u-top-cell="${esc(topEntry[0])}">Select top bin ${esc(topEntry[0])}</button>` : "";
  $("#u-map-foot").innerHTML = filtered.casts
    ? `<b>${filtered.casts}</b> casts in <b>${rounds.length}</b> rounds plotted as cast origins (36×36 bins, dots jittered inside their bin). ${footBin}${topBtn} Click a bin to narrow the rounds.`
    : `No casts match these filters. Try another ability, agent or time bucket.`;
  drawUtilityMap(filtered, filtered.grid);
  // round cards
  U_ROUND_MAP = new Map();
  const sorted = [...rounds].sort((a, b) => String(b.meta.date + b.meta.id).localeCompare(String(a.meta.date + a.meta.id)));
  $("#u-rounds-title").textContent = `${rounds.length} round${rounds.length === 1 ? "" : "s"} match · newest first`;
  $("#u-rounds-list").innerHTML = sorted.length ? sorted.map(({ meta, events }) => {
    U_ROUND_MAP.set(meta.id, { meta, events });
    const ps = [...new Set(events.map((e) => e.player))].sort();
    const cells = [...new Set(events.map((e) => e.cell))];
    const cellText = cells.length <= 2 ? cells.join(", ") : `${cells.length} bins`;
    return roundCardHtml(meta, `${events.length} cast${events.length === 1 ? "" : "s"} · ${esc(ps.join(", "))} · ${esc(cellText)}`, "data-u-add", meta.id);
  }).join("") : `<div class="fine">No contributing rounds in this selection.</div>`;
  $("#u-queue-all").disabled = !rounds.length;
  $("#u-queue-visible").disabled = !rounds.length;
  $("#u-queue-all").textContent = `Add ${rounds.length} matching round${rounds.length === 1 ? "" : "s"}`;
  $("#u-queue-visible").textContent = `Add shown (${rounds.length})`;
  const uj = $("#u-jump"); if (uj) { uj.textContent = `${rounds.length} round${rounds.length === 1 ? "" : "s"} ↓`; uj.disabled = !rounds.length; }
  const hint = $("#u-map-hint");
  if (hint) hint.hidden = !filtered.casts;
  // bind via delegation; store filter props for add
  window.__uFilterLine = filterLine;
  window.__uReasonBase = `Utility map · ${ab} (${group}) · ${ag} · ${bucketPhrase}${cellPhrase}`;
}
function entriesTopText(grid, total) {
  const entries = Object.entries(grid || {}).map(([k, v]) => { const [ix, iy] = k.split(",").map(Number); return { ix, iy, v, k }; }).filter((e) => Number.isFinite(e.ix) && Number.isFinite(e.iy));
  if (!entries.length) return "none";
  entries.sort((a, b) => b.v - a.v);
  const t = entries[0];
  return `${t.k} at ${pct(t.v / total)} of casts`;
}
function ukpi(label, value, small, bottom, cls = "") {
  return `<div class="ukpi ${cls}"><div class="k">${esc(label)}</div><div class="v">${value}${small ? `<small>${small}</small>` : ""}</div><div class="b">${bottom || ""}</div></div>`;
}
function setSelect(sel, pairs, value) {
  if (!sel) return;
  sel.innerHTML = pairs.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join("");
  if (pairs.some(([v]) => v === value)) sel.value = value;
}
function addCurrentUtilityRounds() {
  if (!TACTICS || !U_ROUND_MAP.size) return;
  const before = QUEUE.length;
  let n = 0;
  for (const { meta, events } of U_ROUND_MAP.values()) {
    const reason = `${window.__uReasonBase} · ${events.length} cast${events.length === 1 ? "" : "s"} in this round`;
    if (queueAddRound(meta, "utility", reason, { team: U.team, map: U.map, side: U.side, filter: window.__uFilterLine })) n++;
  }
  saveQueue();
  const added = QUEUE.length - before;
  toast(added ? `${added} new utility round${added === 1 ? "" : "s"} added · ${QUEUE.length} unique round${QUEUE.length === 1 ? "" : "s"} in queue` : `No new rounds added · all ${n} matching round${n === 1 ? "" : "s"} already in queue`);
}

/* ================= weapons ================= */
function weaponTeamList() {
  return Object.keys(TACTICS?.weapons || {}).sort((a, b) => {
    if (a === "Cloud9") return 1; if (b === "Cloud9") return -1;
    return teamName(a).localeCompare(teamName(b));
  });
}
function weaponMapList(team) { return Object.keys(TACTICS?.weapons?.[team] || {}); }
function weaponSideList(team, map) { return Object.keys(TACTICS?.weapons?.[team]?.[map] || {}); }
function weaponList(team, map, side) { return Object.keys(TACTICS?.weapons?.[team]?.[map]?.[side] || {}); }
function weaponSlice() { return TACTICS?.weapons?.[W.team]?.[W.map]?.[W.side]?.[W.weapon] || null; }
function ensureWState() {
  if (!TACTICS?.weapons) return;
  const teams = weaponTeamList(); if (!teams.length) return;
  if (!teams.includes(W.team)) W.team = teams.includes("NRG") ? "NRG" : teams[0];
  const maps = weaponMapList(W.team); if (!maps.includes(W.map)) W.map = maps.includes("lotus") ? "lotus" : maps[0];
  const sides = weaponSideList(W.team, W.map); if (!sides.includes(W.side)) W.side = sides.includes("attack") ? "attack" : sides[0];
  const ws = weaponList(W.team, W.map, W.side); if (!ws.includes(W.weapon)) W.weapon = ws[0] || "operator";
}
function drawWeaponMap(slice) {
  const canvas = $("#w-heat");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const Wc = canvas.width, Hc = canvas.height;
  ctx.clearRect(0, 0, Wc, Hc);
  const meta = DATA.maps[W.map];
  if (!meta) return;
  const img = $("#w-map-img");
  if (wImgSlug !== meta.slug) { wImgSlug = meta.slug; img.onload = () => drawWeaponMap(weaponSlice()); img.src = `img/maps/${meta.slug}.png`; }
  const empty = $("#w-empty");
  if (!slice || !slice.roundsList?.length) { if (empty) empty.style.display = "flex"; return; }
  if (empty) empty.style.display = "none";
  const gridN = TACTICS.meta.grid, cell = Wc / gridN;
  // draw heat blobs from grid
  const entries = Object.entries(slice.grid || {}).map(([k, v]) => { const [ix, iy] = k.split(",").map(Number); return { ix, iy, v }; }).filter((d) => Number.isFinite(d.ix) && Number.isFinite(d.iy) && d.v > 0);
  const max = Math.max(1, ...entries.map((e) => e.v));
  ctx.globalCompositeOperation = "lighter";
  for (const e of entries) {
    const cx = ((e.ix + 0.5) / gridN) * Wc, cy = ((e.iy + 0.5) / gridN) * Hc;
    const r = cell * (1.5 + 1.5 * Math.pow(e.v / max, 0.62));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, hexA("#ff6d6d", 0.35 * Math.pow(e.v / max, 0.5)));
    g.addColorStop(1, hexA("#ff6d6d", 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  let idx = 0;
  for (const r of slice.roundsList) {
    for (const ev of r.events || []) {
      const [ix, iy] = String(ev.cell || "0,0").split(",").map(Number);
      const jx = ((hashStr(`${ev.player}|${ev.agent}|${ev.time}|${idx}|x`) % 9) - 4) * cell * 0.055;
      const jy = ((hashStr(`${ev.player}|${ev.agent}|${ev.time}|${idx}|y`) % 9) - 4) * cell * 0.055;
      const cx = (ix + 0.5) * cell + jx, cy = (iy + 0.5) * cell + jy;
      const isKill = ev.kind === "kill";
      ctx.beginPath(); ctx.arc(cx, cy, isKill ? 5.2 : 3.1, 0, Math.PI * 2);
      ctx.fillStyle = isKill ? "#ff6d6d" : "#ffb454";
      ctx.globalAlpha = isKill ? 0.95 : 0.8;
      ctx.fill();
      if (isKill) { ctx.strokeStyle = "#0b0e11"; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.globalAlpha = 1;
      idx++;
    }
  }
}
function renderWeapons() {
  if (!TACTICS?.weapons) return;
  ensureWState();
  const teamSel = $("#w-team"), mapSel = $("#w-map");
  if (!teamSel) return;
  setSelect(teamSel, weaponTeamList().map((t) => [t, teamName(t) + (t === "Cloud9" ? " (self)" : "")]), W.team);
  setSelect(mapSel, weaponMapList(W.team).map((m) => [m, mapName(m)]), W.map);
  document.querySelectorAll("#w-side button").forEach((b) => {
    const on = b.dataset.side === W.side;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  document.querySelectorAll("#w-weapon button").forEach((b) => {
    const on = b.dataset.weapon === W.weapon;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  const slice = weaponSlice();
  const mn = mapName(W.map), tn = teamName(W.team), wl = WEAPON_LABEL[W.weapon] || W.weapon;
  const filterLine = `Weapon engagements · ${tn} · ${mn} · ${sideLabel(W.side)} · ${wl}`;
  const wPlayersNote = $("#w-players-note");
  if (wPlayersNote) wPlayersNote.textContent = slice ? `Mean t is the average time after barrier drop of every recorded ${wl} kill and damage event by that player, not first contact.` : "";
  $("#w-honesty").innerHTML = `<b>Kill and damage events only.</b> The feed does not expose buy-phase purchases or weapons held without a recorded fight. Rates divide <b>observed engagement rounds</b> (a recorded ${wl} kill or damage event) by <b>all eligible rounds</b>; “0 observed engagements” does not mean “0 purchases.”`;
  if (!slice) {
    $("#w-kpis").innerHTML = [ukpi("Observed kills", "0", "", "no recorded events", ""), ukpi("Kill rounds", "0", "", "no recorded events", ""), ukpi("Damage rounds", "0", "", "no recorded events", ""), ukpi("Engagement rounds", "0", "", "no recorded events", "hot"), ukpi("Opening kills", "0", "", "no recorded events", ""), ukpi("Series", "0", "", `${esc(tn)} · ${esc(mn)}`, "")].join("");
    $("#w-players").innerHTML = `<tbody><tr><td class="pname">No recorded ${esc(wl)} engagements in this slice</td></tr></tbody>`;
    $("#w-timeline").innerHTML = `<div class="fine">No recorded ${esc(wl)} events.</div>`;
    $("#w-rounds-title").textContent = "0 rounds match";
    $("#w-rounds-list").innerHTML = `<div class="fine">No ${esc(wl)} rounds for ${esc(tn)} on ${esc(mn)} ${esc(sideLabel(W.side))}. Try another weapon, side or map. This empty state does not mean zero purchases.</div>`;
    $("#w-queue-all").disabled = true; $("#w-queue-visible").disabled = true;
    $("#w-map-title").textContent = `${wl} · ${tn} on ${mn}`;
    $("#w-legend").innerHTML = `<span class="legend"><i style="background:#ff6d6d"></i>kill</span> <span class="legend"><i style="background:#ffb454"></i>damage</span>`;
    $("#w-map-foot").textContent = `No recorded ${wl} kills or damage events in this slice. Missing events do not establish zero purchases or holds.`;
    drawWeaponMap(null);
    return;
  }
  const rate = slice.eligibleRounds ? slice.rounds / slice.eligibleRounds : null;
  $("#w-kpis").innerHTML = [
    ukpi("Observed kills", String(slice.kills), "", `${slice.killRounds} kill rounds · ${slice.openingKills} opening kills`, "warn"),
    ukpi("Kill rounds", String(slice.killRounds), `/${slice.eligibleRounds}`, `${pct1(slice.eligibleRounds ? slice.killRounds / slice.eligibleRounds : null)} of eligible rounds`, ""),
    ukpi("Damage rounds", String(slice.damageRounds), `/${slice.eligibleRounds}`, `${slice.damageEvents} damage events · ${slice.damageTotal} damage`, "cool"),
    ukpi("Observed engagement rounds", String(slice.rounds), `/${slice.eligibleRounds}`, `${pct1(rate)} of all ${esc(sideLabel(W.side))} rounds`, "hot"),
    ukpi("Opening kills", String(slice.openingKills), "", "first kill of the round; 0 = none observed", ""),
    ukpi("Series", String(slice.series), "", `${esc(tn)} · ${esc(mn)}`, ""),
  ].join("");
  $("#w-players").innerHTML = slice.players.length
    ? `<thead><tr><th>Player</th><th>Agent</th><th>K</th><th>K rds</th><th>Dmg rds</th><th>Eng rds</th><th>Open</th><th title="Mean time after barrier drop across this player's recorded kill and damage events">Mean t</th></tr></thead><tbody>${slice.players.map((p) => `<tr><td class="pname">${esc(p.player)}</td><td><span class="agent">${esc(p.agent)}</span></td><td>${p.kills}</td><td>${p.killRounds}</td><td>${p.damageRounds}</td><td>${p.rounds}</td><td>${p.openingKills}</td><td>${p.avgTime == null ? "—" : `${p.avgTime}s`}</td></tr>`).join("")}</tbody>`
    : `<tbody><tr><td class="pname">No player events</td></tr></tbody>`;
  const roundsDesc = [...slice.roundsList].sort((a, b) => String(b.date + b.id).localeCompare(String(a.date + a.id)));
  const maxEv = Math.max(1, ...roundsDesc.map((r) => (r.events || []).length));
  $("#w-rounds-unit").textContent = `${roundsDesc.length} rounds · first event from barrier drop`;
  const tlRows = roundsDesc.slice(0, 18).map((r) => {
    const evs = r.events || [];
    const k = evs.filter((e) => e.kind === "kill").length;
    const dmgEvents = evs.filter((e) => e.kind === "damage");
    const dmgSum = dmgEvents.reduce((s, e) => s + (e.damage || 0), 0);
    const times = evs.map((e) => e.time).filter((x) => Number.isFinite(x));
    const t0 = times.length ? Math.min(...times) : null;
    const pos = t0 == null ? 0 : Math.max(0, Math.min(100, (t0 / 120) * 100));
    const label = `${r.date} · ${r.series} G${r.game} R${r.round} · first event ${t0 == null ? "—" : `${t0.toFixed(1)}s`} · ${k} kill${k === 1 ? "" : "s"}${dmgEvents.length ? `, ${dmgEvents.length} damage event${dmgEvents.length === 1 ? "" : "s"} (${dmgSum})` : ""}${r.opening ? " · opening kill" : ""}`;
    return `<div class="tl-row ${k ? "kill" : ""}" title="${esc(label)}">
      <span class="tl-id">G${esc(r.game)} R${esc(r.round)}</span>
      <span class="tl-track"><span class="tl-mark" style="left:${pos}%"></span></span>
      <span class="tl-val">${k}K${t0 == null ? "" : ` · ${t0.toFixed(1)}s`}</span>
    </div>`;
  }).join("");
  $("#w-timeline").innerHTML = tlRows ? `<div class="tl-axis-row"><span></span><span class="tl-axis"><i>0s</i><i>30s</i><i>60s</i><i>90s</i><i>120s</i></span><span></span></div>${tlRows}` : `<div class="fine">No recorded events.</div>`;
  $("#w-map-title").textContent = `${wl} · ${tn} on ${mn}`;
  $("#w-legend").innerHTML = `<span class="legend"><i style="background:#ff6d6d"></i>kill</span> <span class="legend"><i style="background:#ffb454"></i>damage</span>`;
  $("#w-map-foot").innerHTML = `<b>${slice.rounds}</b> observed engagement rounds of <b>${slice.eligibleRounds}</b> eligible ${esc(sideLabel(W.side))} rounds (${pct1(rate)}). <b>${slice.kills}</b> kills in <b>${slice.killRounds}</b> rounds; <b>${slice.damageEvents}</b> damage events in <b>${slice.damageRounds}</b> rounds. Dots are event positions binned to 36×36 (jittered inside bin); kills and damage in the same round count once in engagement rounds.`;
  drawWeaponMap(slice);
  W_ROUND_MAP = new Map();
  $("#w-rounds-title").textContent = `${roundsDesc.length} round${roundsDesc.length === 1 ? "" : "s"} match · newest first`;
  $("#w-rounds-list").innerHTML = roundsDesc.map((r) => {
    W_ROUND_MAP.set(r.id, r);
    const evs = r.events || [];
    const k = evs.filter((e) => e.kind === "kill").length;
    const dmgEvents = evs.filter((e) => e.kind === "damage");
    const dmgSum = dmgEvents.reduce((s, e) => s + (e.damage || 0), 0);
    const times = evs.map((e) => e.time).filter((x) => x != null);
    const t0 = times.length ? `${Math.min(...times).toFixed(1)}s` : "—";
    const players = [...new Set(evs.map((e) => e.player))];
    const detail = `${k} kill${k === 1 ? "" : "s"}${r.opening ? " (opening kill)" : ""} · ${dmgEvents.length} damage event${dmgEvents.length === 1 ? "" : "s"} (${dmgSum}) · ${esc(players.join(", "))} · first ${esc(t0)}`;
    return roundCardHtml(r, detail, "data-w-add", r.id, "wcard");
  }).join("");
  $("#w-queue-all").disabled = !slice.roundsList.length;
  $("#w-queue-visible").disabled = !slice.roundsList.length;
  $("#w-queue-all").textContent = `Add ${roundsDesc.length} matching round${roundsDesc.length === 1 ? "" : "s"}`;
  $("#w-queue-visible").textContent = `Add shown (${roundsDesc.length})`;
  const wj = $("#w-jump"); if (wj) { wj.textContent = `${roundsDesc.length} round${roundsDesc.length === 1 ? "" : "s"} ↓`; wj.disabled = !roundsDesc.length; }
  window.__wFilterLine = filterLine;
  window.__wReasonBase = `Weapon engagements · ${wl} · ${tn} on ${mn} · ${sideLabel(W.side)}`;
}
function addCurrentWeaponRounds() {
  if (!TACTICS || !W_ROUND_MAP.size) return;
  const before = QUEUE.length;
  let n = 0;
  for (const r of W_ROUND_MAP.values()) {
    const evs = r.events || [];
    const k = evs.filter((e) => e.kind === "kill").length;
    const dEvs = evs.filter((e) => e.kind === "damage");
    const dmgSum = dEvs.reduce((s, e) => s + (e.damage || 0), 0);
    const reason = `${window.__wReasonBase} · ${k} kill${k === 1 ? "" : "s"}${r.opening ? " (opening kill)" : ""}, ${dEvs.length} damage event${dEvs.length === 1 ? "" : "s"}${dmgSum ? ` (${dmgSum} dmg)` : ""}`;
    if (queueAddRound(r, "weapon", reason, { team: W.team, map: W.map, side: W.side, filter: window.__wFilterLine })) n++;
  }
  saveQueue();
  const added = QUEUE.length - before;
  toast(added ? `${added} new weapon round${added === 1 ? "" : "s"} added · ${QUEUE.length} unique round${QUEUE.length === 1 ? "" : "s"} in queue` : `No new rounds added · all ${n} matching round${n === 1 ? "" : "s"} already in queue`);
}

/* ================= review queue view ================= */
function renderQueueView() {
  const empty = $("#q-empty"), list = $("#q-list");
  if (!empty || !list) return;
  updateQueueCount();
  updateShareNote();
  const summary = $("#q-summary");
  if (!QUEUE.length) {
    empty.hidden = false; list.innerHTML = "";
    if (summary) summary.textContent = "0 unique rounds in queue";
    return;
  }
  empty.hidden = true;
  const badge = { utility: "Utility map", weapon: "Weapon engagements", self: "Self scout", scout: "Scout brief", defense: "Defense review" };
  const sorted = [...QUEUE].sort(compareQueueOrder);
  const groups = new Map();
  for (const it of sorted) {
    const key = `${teamName(it.team || "—")} · ${mapName(it.map || "—")} · ${sideLabel(it.side || "attack")}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  if (summary) {
    const seriesTotal = new Set(QUEUE.map((x) => x.seriesId || x.series).filter(Boolean)).size;
    const reasonTotal = QUEUE.reduce((n, x) => n + (x.reasons?.length || 0), 0);
    summary.innerHTML = `<b>${QUEUE.length} unique round${QUEUE.length === 1 ? "" : "s"}</b> · ${groups.size} group${groups.size === 1 ? "" : "s"} · ${seriesTotal} series · ${reasonTotal} reasons kept`;
  }
  for (const items of groups.values()) {
    items.sort((a, b) => {
      const ta = queueItemTier(a), tb = queueItemTier(b);
      if (ta !== tb) return ta - tb;
      if (ta === 0) return compareQueueOrder(a, b);
      return (b.reasons?.length || 0) - (a.reasons?.length || 0) || String(b.date + b.id).localeCompare(String(a.date + a.id));
    });
  }
  const groupEntries = [...groups.entries()].sort((a, b) => {
    const ap = Math.min(...a[1].map(queueItemTier));
    const bp = Math.min(...b[1].map(queueItemTier));
    const ar = Math.max(...a[1].map((x) => x.reasons?.length || 0));
    const br = Math.max(...b[1].map((x) => x.reasons?.length || 0));
    return ap - bp || br - ar || b[1].length - a[1].length || a[0].localeCompare(b[0]);
  });
  list.innerHTML = groupEntries.map(([key, items]) => {
    const seriesCount = new Set(items.map((x) => x.seriesId || x.series).filter(Boolean)).size;
    return `<div class="q-group-head"><b>${esc(key)}</b><span>${items.length} round${items.length === 1 ? "" : "s"} · ${seriesCount} series</span></div>` + items.map((it) => `<div class="q-card kind-${esc(it.kind)}">
    <div>
      <div class="qc-top"><span class="q-badge">${esc(badge[it.kind] || it.kind)}</span><span class="qc-title">${esc(teamName(it.team))} · ${esc(mapName(it.map))} · ${esc(sideLabel(it.side))} · G${esc(it.game)} R${esc(it.round)}</span>${it.reasons.length > 1 ? `<span class="q-merged">${it.reasons.length} reasons merged</span>` : ""}</div>
      <div class="qc-meta">${esc(it.date)} · ${esc(it.series)} · ${it.won === true ? "WON" : it.won === false ? "LOST" : "—"} · ${esc(it.id)}</div>
      ${it.title ? `<div class="qc-meta">${esc(it.title)}</div>` : ""}
      <ul class="qc-reasons">${it.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      ${it.filters.length ? `<div class="qc-meta" style="margin-top:5px">Filters: ${esc(it.filters.join(" | "))}</div>` : ""}
    </div>
    <button type="button" class="ghost-btn danger qc-remove" data-q-remove="${esc(it.id)}">Remove</button>
  </div>`).join("");
  }).join("");
}

/* ================= routing, hash, controls ================= */
function setView(view, opts = {}) {
  if (!VIEWS.includes(view)) view = "scout";
  const changed = state.view !== view;
  state.view = view;
  document.querySelectorAll("[data-view-panel]").forEach((el) => { el.hidden = el.dataset.viewPanel !== view; });
  document.querySelectorAll("#mainnav button").forEach((b) => {
    const on = b.dataset.view === view;
    b.classList.toggle("on", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  if (view === "scout") render();
  else if (view === "utility") renderUtility();
  else if (view === "weapons") renderWeapons();
  else if (view === "review") renderQueueView();
  else if (view === "self") renderFinding();
  else if (view === "methods") { renderBriefing(); renderBacktest(); }
  updateQueueCount();
  syncHash(opts.push && changed ? "push" : "replace");
}
function syncHash(mode = "replace") {
  try {
    const q = new URLSearchParams();
    q.set("view", state.view);
    if (state.view === "scout") {
      q.set("team", state.team); q.set("map", state.map); q.set("side", state.side); q.set("layer", state.layer);
    } else if (state.view === "utility") {
      q.set("u_team", U.team); q.set("u_map", U.map); q.set("u_side", U.side); q.set("u_agent", U.agent);
      q.set("u_ability", U.ability); q.set("u_bucket", U.bucket); if (U.cell) q.set("u_cell", U.cell);
    } else if (state.view === "weapons") {
      q.set("w_team", W.team); q.set("w_map", W.map); q.set("w_side", W.side); q.set("w_weapon", W.weapon);
    }
    const nextHash = "#" + q.toString();
    if (mode === "push" && nextHash !== location.hash) history.pushState(null, "", nextHash);
    else if (nextHash !== location.hash) history.replaceState(null, "", nextHash);
    LAST_HASH = location.hash;
  } catch { LAST_HASH = location.hash; }
}
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const v = h.get("view");
  if (v && VIEWS.includes(v)) state.view = v;
  if (h.get("finding") === "lotus-b") state.view = "self";
  if (h.get("briefing")) state.view = "methods";
  if (h.get("team") && DATA.teams[h.get("team")]) state.team = h.get("team");
  if (h.get("map") && DATA.teams[state.team]?.[h.get("map")]) state.map = h.get("map");
  if (h.get("side") === "defense" || h.get("side") === "attack") state.side = h.get("side");
  if (h.get("layer") && LAYERS[state.side].some((l) => l.key === h.get("layer"))) state.layer = h.get("layer");
  if (h.get("u_team")) U.team = h.get("u_team");
  if (h.get("u_map")) U.map = h.get("u_map");
  if (h.get("u_side") === "defense" || h.get("u_side") === "attack") U.side = h.get("u_side");
  if (h.get("u_agent")) U.agent = h.get("u_agent");
  if (h.get("u_ability")) U.ability = h.get("u_ability");
  if (h.get("u_bucket") && ["all", "pre", "early", "mid", "late"].includes(h.get("u_bucket"))) U.bucket = h.get("u_bucket");
  if (h.get("u_cell")) U.cell = h.get("u_cell");
  if (h.get("w_team")) W.team = h.get("w_team");
  if (h.get("w_map")) W.map = h.get("w_map");
  if (h.get("w_side") === "defense" || h.get("w_side") === "attack") W.side = h.get("w_side");
  if (h.get("w_weapon") === "operator" || h.get("w_weapon") === "odin") W.weapon = h.get("w_weapon");
  return h;
}
function bindTacticsControls() {
  // utility selects
  const ut = $("#u-team"), um = $("#u-map"), ub = $("#u-bucket");
  if (ut) ut.addEventListener("change", () => {
    U.team = ut.value;
    const maps = utilMapList(U.team);
    if (!maps.includes(U.map)) U.map = maps.includes("lotus") ? "lotus" : maps[0];
    if (!utilSideList(U.team, U.map).includes(U.side)) U.side = "attack";
    U.agent = ""; U.ability = ""; U.cell = null;
    renderUtility(); syncHash();
  });
  if (um) um.addEventListener("change", () => {
    U.map = um.value;
    if (!utilSideList(U.team, U.map).includes(U.side)) U.side = "attack";
    U.agent = ""; U.ability = ""; U.cell = null;
    renderUtility(); syncHash();
  });
  document.querySelectorAll("#u-side button").forEach((b) => b.addEventListener("click", () => {
    U.side = b.dataset.side; U.agent = ""; U.ability = ""; U.cell = null;
    renderUtility(); syncHash();
  }));
  const ua = $("#u-agent");
  if (ua) ua.addEventListener("change", () => {
    U.agent = ua.value; U.ability = pickAbilityForAgent(U.team, U.map, U.side, U.agent); U.cell = null;
    renderUtility(); syncHash();
  });
  const uab = $("#u-ability");
  if (uab) uab.addEventListener("change", () => { U.ability = uab.value; U.cell = null; renderUtility(); syncHash(); });
  if (ub) ub.addEventListener("change", () => { U.bucket = ub.value; renderUtility(); syncHash(); });
  const uheat = $("#u-heat");
  if (uheat) uheat.addEventListener("click", (ev) => {
    const rect = uheat.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / rect.width, ny = (ev.clientY - rect.top) / rect.height;
    const gridN = TACTICS.meta.grid;
    const ix = Math.floor(nx * gridN), iy = Math.floor(ny * gridN);
    const key = `${ix},${iy}`;
    if (LAST_U_GRID[key]) U.cell = U.cell === key ? null : key;
    else U.cell = null;
    renderUtility(); syncHash();
  });
  if (uheat) uheat.addEventListener("keydown", (ev) => {
    const gridN = TACTICS.meta.grid;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " ", "Escape"];
    if (!keys.includes(ev.key)) return;
    ev.preventDefault();
    if (ev.key === "Escape" || ((ev.key === "Enter" || ev.key === " ") && U.cell)) { U.cell = null; renderUtility(); syncHash(); return; }
    if (ev.key === "Enter" || ev.key === " ") return;
    let cell = U.cell;
    if (!cell) {
      // The first arrow press lands on the busiest populated bin instead of
      // stepping out of it into an empty neighbour.
      const top = Object.entries(LAST_U_GRID || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      if (!top) return;
      U.cell = top[0];
      renderUtility(); syncHash(); return;
    }
    let [ix, iy] = cell.split(",").map(Number);
    if (ev.key === "ArrowLeft") ix = Math.max(0, ix - 1);
    if (ev.key === "ArrowRight") ix = Math.min(gridN - 1, ix + 1);
    if (ev.key === "ArrowUp") iy = Math.max(0, iy - 1);
    if (ev.key === "ArrowDown") iy = Math.min(gridN - 1, iy + 1);
    U.cell = `${ix},${iy}`;
    renderUtility(); syncHash();
  });
  const uview = $("#view-utility");
  if (uview) uview.addEventListener("click", (ev) => {
    const lr = ev.target.closest(".lrow");
    if (lr) {
      U.agent = lr.dataset.uAgent; U.ability = lr.dataset.uAbility; U.cell = null;
      renderUtility(); syncHash(); return;
    }
    const clear = ev.target.closest("[data-u-cell-clear]");
    if (clear) { U.cell = null; renderUtility(); syncHash(); return; }
    const topCell = ev.target.closest("[data-u-top-cell]");
    if (topCell) { U.cell = topCell.dataset.uTopCell; renderUtility(); syncHash(); return; }
    const add = ev.target.closest("[data-u-add]");
    if (add) {
      const r = U_ROUND_MAP.get(add.dataset.uAdd);
      if (!r) return;
      const reason = `${window.__uReasonBase} · ${r.events.length} cast${r.events.length === 1 ? "" : "s"} in this round`;
      queueAddRound(r.meta, "utility", reason, { team: U.team, map: U.map, side: U.side, filter: window.__uFilterLine });
      saveQueue();
      toast(`Round added · ${QUEUE.length} unique round${QUEUE.length === 1 ? "" : "s"} in queue`);
    }
  });
  const uqAll = $("#u-queue-all"), uqVis = $("#u-queue-visible");
  if (uqAll) uqAll.addEventListener("click", addCurrentUtilityRounds);
  if (uqVis) uqVis.addEventListener("click", addCurrentUtilityRounds);
  const uj = $("#u-jump"); if (uj) uj.addEventListener("click", () => $("#u-rounds-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const wj = $("#w-jump"); if (wj) wj.addEventListener("click", () => $("#w-rounds-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  // weapons
  const wt = $("#w-team"), wm = $("#w-map");
  if (wt) wt.addEventListener("change", () => {
    W.team = wt.value;
    const maps = weaponMapList(W.team);
    if (!maps.includes(W.map)) W.map = maps.includes("lotus") ? "lotus" : maps[0];
    if (!weaponSideList(W.team, W.map).includes(W.side)) W.side = "attack";
    const ws = weaponList(W.team, W.map, W.side);
    if (!ws.includes(W.weapon)) W.weapon = ws[0] || "operator";
    renderWeapons(); syncHash();
  });
  if (wm) wm.addEventListener("change", () => {
    W.map = wm.value;
    if (!weaponSideList(W.team, W.map).includes(W.side)) W.side = "attack";
    const ws = weaponList(W.team, W.map, W.side);
    if (!ws.includes(W.weapon)) W.weapon = ws[0] || "operator";
    renderWeapons(); syncHash();
  });
  document.querySelectorAll("#w-side button").forEach((b) => b.addEventListener("click", () => {
    W.side = b.dataset.side;
    const ws = weaponList(W.team, W.map, W.side);
    if (!ws.includes(W.weapon)) W.weapon = ws[0] || "operator";
    renderWeapons(); syncHash();
  }));
  document.querySelectorAll("#w-weapon button").forEach((b) => b.addEventListener("click", () => {
    W.weapon = b.dataset.weapon; renderWeapons(); syncHash();
  }));
  const wview = $("#view-weapons");
  if (wview) wview.addEventListener("click", (ev) => {
    const add = ev.target.closest("[data-w-add]");
    if (!add) return;
    const r = W_ROUND_MAP.get(add.dataset.wAdd);
    if (!r) return;
    const evs = r.events || [];
    const k = evs.filter((e) => e.kind === "kill").length;
    const dEvs = evs.filter((e) => e.kind === "damage");
    const dmgSum = dEvs.reduce((s, e) => s + (e.damage || 0), 0);
    const reason = `${window.__wReasonBase} · ${k} kill${k === 1 ? "" : "s"}${r.opening ? " (opening kill)" : ""}, ${dEvs.length} damage event${dEvs.length === 1 ? "" : "s"}${dmgSum ? ` (${dmgSum} dmg)` : ""}`;
    queueAddRound(r, "weapon", reason, { team: W.team, map: W.map, side: W.side, filter: window.__wFilterLine });
    saveQueue();
    toast("Round added to review queue");
  });
  const wqAll = $("#w-queue-all"), wqVis = $("#w-queue-visible");
  if (wqAll) wqAll.addEventListener("click", addCurrentWeaponRounds);
  if (wqVis) wqVis.addEventListener("click", addCurrentWeaponRounds);
  // queue actions
  const qdl = $("#q-download");
  if (qdl) qdl.addEventListener("click", () => { downloadText("sightline-review-queue.md", queueMarkdown()); toast("Review queue downloaded"); });
  const qpb = $("#q-practice");
  if (qpb) qpb.addEventListener("click", () => { downloadText("sightline-practice-block.md", practiceBlockMarkdown()); toast("Practice block downloaded"); });
  const qcp = $("#q-copy");
  if (qcp) qcp.addEventListener("click", async () => { try { await navigator.clipboard.writeText(queueMarkdown()); toast("Review queue copied"); } catch { toast("Select the page text to copy"); } });
  const qshare = $("#q-share");
  if (qshare) qshare.addEventListener("click", async () => {
    if (!QUEUE.length) { toast("Add rounds before sharing"); return; }
    const url = queueShareUrl();
    const lenNote = url.length > 4000 ? ` · ${url.length.toLocaleString()} chars` : "";
    try { await navigator.clipboard.writeText(url); toast(`Review link copied · ${QUEUE.length} round${QUEUE.length === 1 ? "" : "s"}${lenNote}`); }
    catch { window.prompt("Copy this review link", url); }
  });
  const qcl = $("#q-clear");
  if (qcl) qcl.addEventListener("click", () => { if (!QUEUE.length) return; if (confirm(`Clear all ${QUEUE.length} rounds from the review queue?`)) { QUEUE = []; saveQueue(); renderQueueView(); } });
  const qlist = $("#q-list");
  if (qlist) qlist.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-q-remove]");
    if (btn) removeQueueItem(btn.dataset.qRemove);
  });
  // nav & links
  document.querySelectorAll("#mainnav button").forEach((btn) => btn.addEventListener("click", () => {
    setView(btn.dataset.view, { push: true });
    if (btn.dataset.view !== "scout") window.scrollTo(0, 0);
  }));
  document.addEventListener("click", (ev) => {
    const goto = ev.target.closest("[data-goto]");
    if (goto) { setView(goto.dataset.goto, { push: true }); window.scrollTo(0, 0); }
  });
  const slink = $("#scout-utility-link");
  if (slink) slink.addEventListener("click", () => { syncUtilityFromScout(); setView("utility", { push: true }); window.scrollTo(0, 0); });
  window.addEventListener("hashchange", onLocationChange);
  window.addEventListener("popstate", onLocationChange);
}
function onLocationChange() {
  if (location.hash === LAST_HASH) return;
  LAST_HASH = location.hash;
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("queue")) { sharedQueueToast(hydrateQueueFromHash(h)); renderQueueView(); }
  if (!h.get("view") && h.get("finding") === "lotus-b") { setView("self"); openRounds("B", "all"); keepDeepLink(h); return; }
  if (!h.get("view") && h.get("briefing")) { setView("methods"); keepDeepLink(h); return; }
  readHash();
  const teamSel = $("#team-sel");
  if (teamSel && DATA?.teams?.[state.team]) teamSel.value = state.team;
  populateMaps();
  if (!LAYERS[state.side].some((l) => l.key === state.layer)) state.layer = state.side === "attack" ? "plant" : "opp_plant";
  document.querySelectorAll("#side-seg button").forEach((x) => x.classList.toggle("on", x.dataset.side === state.side));
  setView(state.view);
  if (h.get("finding") === "lotus-b") { openRounds("B", "all"); keepDeepLink(h); }
  if (h.get("briefing")) {
    keepDeepLink(h);
    const el = $("#briefing");
    if (el && !el.hidden) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }
}
function keepDeepLink(h) {
  try {
    const q = new URLSearchParams(location.hash.slice(1));
    let changed = false;
    if (h.get("finding") === "lotus-b") { q.set("finding", "lotus-b"); changed = true; }
    if (h.get("briefing")) { q.set("briefing", h.get("briefing")); changed = true; }
    if (changed) { history.replaceState(null, "", "#" + q.toString()); LAST_HASH = location.hash; }
  } catch {}
}

async function init() {
  try {
    const response = await fetch("data/scout.json");
    if (!response.ok) throw new Error(`scout.json ${response.status}`);
    DATA = await response.json();
  } catch (e) {
    document.body.insertAdjacentHTML("beforeend", `<div class="toast show">Could not load data/scout.json</div>`);
    return;
  }
  // Optional layers degrade independently: a missing or failed file leaves that
  // panel empty instead of blocking the whole app behind the required scout data.
  const optionalData = async (path) => {
    try {
      const response = await fetch(path);
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  };
  BACKTEST = await optionalData("data/backtest.json");
  FINDING = await optionalData("data/site_conversion.json");
  BRIEFING = await optionalData("data/findings.json");
  TACTICS = await optionalData("data/tactics.json");
  QUEUE = loadQueue();
  const hashQueue = new URLSearchParams(location.hash.slice(1));
  if (hashQueue.get("queue")) sharedQueueToast(hydrateQueueFromHash(hashQueue));
  updateQueueCount();
  $("#scope-series").textContent = DATA.meta.series;
  $("#scope-maps").textContent = DATA.meta.maps;
  $("#scope-rounds").textContent = DATA.meta.rounds;
  const h = readHash();
  if (!DATA.teams[state.team]) state.team = "NRG";
  if (!DATA.teams[state.team]?.[state.map]) state.map = Object.keys(DATA.teams[state.team])[0];
  populateSelects();
  populateMaps();
  if (!LAYERS[state.side].some((l) => l.key === state.layer)) state.layer = state.side === "attack" ? "plant" : "opp_plant";
  document.querySelectorAll("#side-seg button").forEach((x) => x.classList.toggle("on", x.dataset.side === state.side));
  bindControls();
  bindModal();
  ensureUState();
  ensureWState();
  bindTacticsControls();
  renderFinding();
  renderBriefing();
  renderBacktest();
  setView(state.view);
  if (h.get("finding") === "lotus-b") { setView("self"); openRounds("B", "all"); keepDeepLink(h); }
  if (h.get("briefing")) { setView("methods"); keepDeepLink(h); const el = $("#briefing"); if (el && !el.hidden) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 100); }
}

init().catch((err) => {
  console.error(err);
  document.body.innerHTML = '<p style="padding:2rem;color:#f5f7f6">Could not load scout data. Run the local server from the repo root.</p>';
});

export { compareQueueOrder };
