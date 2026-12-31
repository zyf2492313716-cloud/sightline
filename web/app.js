const $ = (s) => document.querySelector(s);
const pct = (v, d = 0) => (v == null ? "—" : (v * 100).toFixed(d) + "%");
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

const state = { team: "NRG", map: "fracture", side: "attack", layer: "plant" };
let DATA = null;
let BACKTEST = null;
let FINDING = null;
let BRIEFING = null;
let MODAL = null;
let mapImgReady = false;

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

function renderKpis(t, side) {
  const base = baseline(state.team, state.map, side);
  const fb = t.firstBlood;
  const c9line = base == null ? "" : state.team === "Cloud9" ? " · self-scout" : ` · C9 ${pct(base)}`;
  if (side === "attack") {
    const a = t.attack;
    $("#kpis").innerHTML = [
      kpi("Attack win rate", pct(a.winRate), "", `<b>${a.wins}W</b> of <b>${a.rounds}</b>${c9line}`, "hot"),
      kpi("Plant rate", pct(a.plantRate), "", `<b>${a.plants}</b> plants · avg <b>${num(a.avgPlantTime)}s</b>`, "warn"),
      kpi("Post-plant win", pct(a.postPlantRate), "", `<b>${a.postPlantWins ?? Math.round((a.postPlantRate || 0) * a.plants)}W</b> of <b>${a.plants}</b> plants`, "cool"),
      kpi("First-blood rate", pct(fb.gotRate), "", `<b>${pct(fb.winAfterGot)}</b> after FK · <b>${pct(fb.winAfterLost)}</b> after lost`, ""),
    ].join("");
  } else {
    const d = t.defense;
    const fbDef = d.rounds ? d.firstBloods / d.rounds : null;
    $("#kpis").innerHTML = [
      kpi("Defense win rate", pct(d.winRate), "", `<b>${d.wins}W</b> of <b>${d.rounds}</b>${c9line}`, "hot"),
      kpi("Opp. plant rate", pct(d.oppPlantRate), "", `<b>${d.oppPlants}</b> plants in <b>${d.rounds}</b> rounds`, "warn"),
      kpi("Retake rate", pct(d.retakeRate), "", `<b>${d.retakeWins ?? Math.round((d.retakeRate || 0) * d.oppPlants)}W</b> of <b>${d.oppPlants}</b> planted rounds`, "cool"),
      kpi("Def. first bloods", pct(fbDef), "", `<b>${d.firstBloods}</b> first kills · avg <b>${num(fb.avgTime)}s</b>`, ""),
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
  tag.style.color = color;
  tag.style.borderColor = hexA(color, 0.75);
  tag.textContent = `PEAK · ${peak.dir.toUpperCase()} · ${pct(peak.share)}`;

  $("#marks-count").textContent = `${peak.total} marks · ${peak.cells} cells`;
  const label = layerLabel(side, layer).toLowerCase();
  $("#map-foot").innerHTML = `${peak.total} ${label} plotted in ${peak.cells} occupied cells. The hottest cluster sits <b style="color:#e9f1ea">${esc(peak.dir)}</b> and holds <b style="color:#e9f1ea">${pct(peak.share)}</b> of the marks. Bin size: 1/${gridN} of the radar frame.`;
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
    return `<button type="button" class="layer ${l.key === state.layer ? "on" : ""}" data-layer="${l.key}">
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
  const labels = bins.slice(0, -1).map((b, i) => `${b}–${bins[i + 1] === 9999 ? "∞" : bins[i + 1]}`);
  const max = Math.max(1, ...vals);
  $("#timing-title").textContent = side === "attack" ? "Plant timing" : "First-blood timing";
  $("#timing-unit").textContent = "seconds after barrier drop";
  $("#timing-chart").innerHTML = vals.map((v, i) => `<div class="cbar" title="${labels[i]}s: ${v} rounds">
      <span class="n">${v || ""}</span>
      <div class="bar" style="height:${Math.max(2, (v / max) * 82)}%"></div>
      <span class="x">${labels[i].split("–")[0]}</span></div>`).join("");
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
  let cards;
  if (side === "attack") {
    const tempo = a.avgPlantTime == null ? "an unknown tempo" : a.avgPlantTime < 95 ? "a fast tempo" : a.avgPlantTime > 112 ? "a patient, late timing" : "a measured tempo";
    cards = [
      ["PLANT TEMPO", `Plants in <b>${pct(a.plantRate)}</b> of attack rounds, averaging a plant at <b>${num(a.avgPlantTime)}s</b> — ${tempo}.`],
      ["POST-PLANT", `Turns <b>${pct(a.postPlantRate)}</b> of plants into round wins across <b>${a.plants}</b> plants.`],
      ["FIRST BLOOD", `Takes first blood in <b>${pct(fb.gotRate)}</b> of rounds. Wins <b>${pct(fb.winAfterGot)}</b> when they get it, <b>${pct(fb.winAfterLost)}</b> when they lose it.`],
      ["HOT ZONE", hotLine],
    ];
  } else {
    cards = [
      ["PLANT EXPOSURE", `Opponents plant in <b>${pct(d.oppPlantRate)}</b> of defense rounds (<b>${d.oppPlants}</b> plants).`],
      ["RETAKES", `Converts <b>${pct(d.retakeRate)}</b> of opponent plants into round wins.`],
      ["FIRST BLOOD", `Takes the opening duel in <b>${d.firstBloods}</b> defense rounds; overall first-blood rate is <b>${pct(fb.gotRate)}</b>, win rate <b>${pct(fb.winAfterGot)}</b> after it.`],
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
    const pp = ppDelta(a.postPlantRate, ca.postPlantRate);
    if (pp != null && pp <= -5) rows.push(attach({
      tag: "POST-PLANT",
      gap: `Converts ${pct(a.postPlantRate)} vs Cloud9 ${pct(ca.postPlantRate)} (${pp} pts)`,
      action: "Run two post-plant shells from the hottest plant cell: one crossfire default, one late lurk. Stage the first from the plant marker on the map.",
    }, Math.round(a.postPlantRate * a.plants), a.plants, Math.round(ca.postPlantRate * ca.plants), ca.plants));
    const plant = ppDelta(a.plantRate, ca.plantRate);
    if (plant != null && plant <= -5) rows.push(attach({
      tag: "ENTRY / PLANT",
      gap: `Plants ${pct(a.plantRate)} vs Cloud9 ${pct(ca.plantRate)} (${plant} pts)`,
      action: "Rehearse a 30-second default and two mid-round adjustments. The aim is to reach a plant before late defaults force a low-percentage retake.",
    }, a.plants, a.rounds, ca.plants, ca.rounds));
    const lost = ppDelta(fb.winAfterLost, cfb.winAfterLost);
    if (lost != null && lost <= -5) rows.push(attach({
      tag: "AFTER FIRST BLOOD LOST",
      gap: `Wins ${pct(fb.winAfterLost)} vs Cloud9 ${pct(cfb.winAfterLost)} (${lost} pts)`,
      action: "Drill 4v5 discipline: stop solo entries, play for a trade and one timed information play. Re-check the first-blood timing chart to see when the opening duel is lost.",
    }, Math.round(fb.winAfterLost * fb.lost), fb.lost, Math.round(cfb.winAfterLost * cfb.lost), cfb.lost));
    if (a.avgPlantTime != null && ca.avgPlantTime != null && a.avgPlantTime > ca.avgPlantTime + 10) rows.push(attach({
      tag: "TEMPO",
      gap: `Plants at ${num(a.avgPlantTime)}s vs Cloud9 ${num(ca.avgPlantTime)}s`,
      action: "Add one fast split from the less-used attack lane so the defence cannot settle into its default before your first contact.",
    }, a.plants, a.rounds, ca.plants, ca.rounds));
    if (!rows.length) rows.push({
      tag: "HOLD THE STRUCTURE",
      gap: `No gap over 5 points on the main attack splits vs Cloud9`,
      action: "Keep the current default and review the hottest plant cell for the first timeout adjustment.",
    });
    return {
      base: `Compared with Cloud9 on ${DATA.maps[state.map].name}`,
      note: `${a.rounds} attack rounds vs Cloud9 ${ca.rounds}. Gaps over 5 points trigger a review item, not a significance claim.`,
      items: rows.slice(0, 2),
    };
  } else {
    const d = t.defense, cd = c9.defense;
    const retake = ppDelta(d.retakeRate, cd.retakeRate);
    if (retake != null && retake <= -5) rows.push(attach({
      tag: "RETAKE",
      gap: `Converts ${pct(d.retakeRate)} vs Cloud9 ${pct(cd.retakeRate)} (${retake} pts)`,
      action: "Open the Opponent plants layer and trace the hottest cell. Drill one tucked retake angle and one double-swing, then review whether the team enters the site together.",
    }, Math.round(d.retakeRate * d.oppPlants), d.oppPlants, Math.round(cd.retakeRate * cd.oppPlants), cd.oppPlants));
    const oppPlant = ppDelta(d.oppPlantRate, cd.oppPlantRate);
    if (oppPlant != null && oppPlant >= 5) rows.push(attach({
      tag: "STOP THE PLANT",
      gap: `Allows ${pct(d.oppPlantRate)} vs Cloud9 ${pct(cd.oppPlantRate)} (${oppPlant} pts)`,
      action: "Use the opponent plant heatmap to pick the first contested choke. Add one early aggression or one stacked site setup, not both in the same block.",
    }, d.oppPlants, d.rounds, cd.oppPlants, cd.rounds));
    const defFb = (d.firstBloods != null && d.rounds) ? d.firstBloods / d.rounds : null;
    const cDefFb = (cd.firstBloods != null && cd.rounds) ? cd.firstBloods / cd.rounds : null;
    const fbGap = ppDelta(defFb, cDefFb);
    if (fbGap != null && fbGap <= -5) rows.push(attach({
      tag: "OPENING DUEL",
      gap: `Takes first blood in ${pct(defFb)} of defense rounds vs Cloud9 ${pct(cDefFb)} (${fbGap} pts)`,
      action: "Review the first-blood timing chart before changing agents. Practice the first two rotations so the team can trade without giving up the site.",
    }, d.firstBloods, d.rounds, cd.firstBloods, cd.rounds));
    if (!rows.length) rows.push({
      tag: "HOLD THE STRUCTURE",
      gap: `No gap over 5 points on the main defense splits vs Cloud9`,
      action: "Keep the current setup and use the hottest opponent plant cell as the first timeout adjustment.",
    });
    return {
      base: `Compared with Cloud9 on ${DATA.maps[state.map].name}`,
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
    <p class="fine">Gaps in Coach's next move are a soft prior for where to look next, not a match prediction.</p>
  </details>`;
}


function tacticalReview() {
  const rounds = (FINDING?.lotus?.team?.B?.rounds) || [];
  const even = rounds.filter((r) => r.alivePlant != null && r.alivePlant === r.aliveDef);
  const wins = even.filter((r) => r.won).length;
  const losses = even.filter((r) => !r.won).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  return { even, wins, losses, total: even.length };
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
}

function tacticalReviewHtml() {
  const { even, wins, losses } = tacticalReview();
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
    <div class="fr-title"><span>Review queue · even-player B plants</span><span class="unit">${losses.length} lost rounds to watch</span></div>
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
        <p>Replay the <b>${lost} lost B-site post-plants</b>. For each, check whether the first post-plant duel was lost before a teammate could trade, then run B-site post-plant crossfire drills from B Pillars and B Upper.</p>
      </div>
      <div class="confidence">
        <div class="pt">Confidence · exploratory</div>
        <p>${h.planted} B-site plants across ${h.series} series. Rounds within a series are correlated, so the Wilson intervals are descriptive proportion intervals for each rate, not intervals for the gap; the cluster bootstrap above shows the standardised gap is not distinguishable from zero. Economy and utility are not controlled, and alive players are only stratified, not adjusted for economy. This is a review target, not a proven cause.</p>
      </div>
    </div>
    <div class="finding-links">
      <button type="button" data-open-site="B">View all ${h.planted} B-site rounds →</button>
      <button type="button" id="finding-share">Copy link to this finding</button>
      <span class="spacer"></span>
      <a href="https://github.com/zyf2492313716-cloud/sightline/blob/main/docs/validation.md" target="_blank" rel="noopener">Validation &amp; method</a>
    </div>
    <details>
      <summary>Method &amp; limits</summary>
      <p><b>Denominator:</b> Cloud9 attacking rounds with a completed plant at that site in the 19 Cloud9 VCT Americas 2025 series (GRID feed). <b>Numerator:</b> rounds Cloud9 won. Sites are assigned by normalised plant coordinate against Riot's Lotus minimap (A right, B centre, C left). <b>Intervals:</b> Wilson 95% on rounds; rounds in the same series are not independent. <b>Selection:</b> only Cloud9 matches are in the sample, so opponent rates describe opponents in these series only. <b>Round state:</b> alive players are replayed from the event stream (kills, self/team kills, revives, reversals) and snapshotted at the plant, then stratified into man advantage, even and behind and standardised to the pooled mix. <b>Sensitivity:</b> 2,000 series-cluster bootstrap resamples and leave-one-series-out recomputation. <b>Not controlled:</b> economy, utility, post-plant positions and map side interactions. Full radar check, round-state table, bootstrap, sensitivity, backtest and limits: docs/validation.md.</p>
    </details>`;
  el.querySelectorAll("[data-open-site]").forEach((b) => b.addEventListener("click", () => openRounds(b.dataset.openSite, "all")));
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
      <div class="mono">${pct(co.rate, 1)} vs ${pct(cb.rate, 1)}</div>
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
    <p class="finding-deck"><b>${o.converted} of ${o.rounds} (${pct(o.rate, 1)})</b> versus <b>${b.converted} of ${b.rounds} (${pct(b.rate, 1)})</b> for ${esc(f.baselineScope || "other opponents on the same map")} — <b>${gap} points</b>, across ${o.series} series. Wilson 95% CI ${pct(o.wilson[0], 1)}–${pct(o.wilson[1], 1)}; this is a proportion interval for the observed rate, not an interval for the gap.${f.allMapsBaseline ? ` All-map pooled baseline (auxiliary, not used for the gap): ${f.allMapsBaseline.converted}/${f.allMapsBaseline.rounds} (${pct(f.allMapsBaseline.rate, 1)}).` : ""}</p>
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
      <div class="bo-head">Eligible comparison rows · ${BRIEFING.scanned.eligible} of ${BRIEFING.scanned.comparisons} scanned comparisons passed all sample thresholds</div>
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
  $("#modal-tabs").innerHTML = tabs.map(([k, label]) => `<button type="button" data-view="${k}" class="${MODAL.view === k ? "on" : ""}">${esc(label)}</button>`).join("");
  $("#modal-tabs").querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => {
    MODAL.view = btn.dataset.view;
    renderModal();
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
  modal.hidden = false;
}

function renderModal() {
  const modal = $("#rounds-modal");
  if (!modal) return;
  if (!MODAL) { modal.hidden = true; return; }
  if (MODAL.kind === "briefing") { renderBriefingModal(); return; }
  const evEl = $("#modal-evidence");
  if (evEl) { evEl.hidden = true; evEl.innerHTML = ""; }
  if (!FINDING) { modal.hidden = true; return; }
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
  $("#modal-tabs").innerHTML = tabs.map(([k, label]) => `<button type="button" data-view="${k}" class="${MODAL.view === k ? "on" : ""}">${esc(label)}</button>`).join("");
  $("#modal-tabs").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    MODAL.view = b.dataset.view;
    renderModal();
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
  modal.hidden = false;
}

function openRounds(site, view = "all") {
  if (!FINDING) return;
  MODAL = { site, view };
  renderModal();
}

function openBriefing(f) {
  if (!f) return;
  MODAL = { kind: "briefing", finding: f, view: "all" };
  renderModal();
}

function closeRounds() {
  MODAL = null;
  const modal = $("#rounds-modal");
  if (modal) modal.hidden = true;
}

function bindModal() {
  const modal = $("#rounds-modal");
  if (!modal) return;
  $("#modal-close").addEventListener("click", closeRounds);
  modal.querySelector("[data-close]").addEventListener("click", closeRounds);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeRounds(); });
}

function boxScore(v, d = 0) { return v == null ? "n/a" : (v * 100).toFixed(d) + "%"; }

function renderBrief(t, side) {
  const a = t.attack, d = t.defense, fb = t.firstBlood;
  const util = Object.entries(t.util?.[side] || {}).slice(0, 3).map(([k, v]) => `${titleCase(k)} ${v}`).join(", ") || "n/a";
  const pk = peakFor(t, side);
  const lines = [
    `SCOUT CARD — ${teamName(state.team)} on ${DATA.maps[state.map].name} (${side.toUpperCase()})`,
    `Sample: ${t.rounds} rounds across ${t.games} games · 2025 VCT Americas (GRID).`,
    ``,
    `Attack: ${pct(a.winRate)} round win rate · plant ${pct(a.plantRate)} · plant at ${num(a.avgPlantTime)}s · post-plant ${pct(a.postPlantRate)}.`,
    `Defense: ${pct(d.winRate)} round win rate · opp plant ${pct(d.oppPlantRate)} · retake ${pct(d.retakeRate)}.`,
    `First blood: ${pct(fb.gotRate)} of rounds · win ${pct(fb.winAfterGot)} after getting it, ${pct(fb.winAfterLost)} after lost.`,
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
    state.side = "attack";
    state.layer = "plant";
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

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 1800);
}

function syncHash() {
  try {
    const q = new URLSearchParams({ team: state.team, map: state.map, side: state.side, layer: state.layer });
    history.replaceState(null, "", "#" + q.toString());
  } catch {}
}

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("team") && DATA.teams[h.get("team")]) state.team = h.get("team");
  if (h.get("map") && DATA.teams[state.team]?.[h.get("map")]) state.map = h.get("map");
  if (h.get("side") === "defense" || h.get("side") === "attack") state.side = h.get("side");
  if (h.get("layer") && LAYERS[state.side].some((l) => l.key === h.get("layer"))) state.layer = h.get("layer");
}

async function init() {
  try {
    DATA = await (await fetch("data/scout.json")).json();
    BACKTEST = await (await fetch("data/backtest.json")).json().catch(() => null);
    FINDING = await (await fetch("data/site_conversion.json")).json().catch(() => null);
    BRIEFING = await (await fetch("data/findings.json")).json().catch(() => null);
  } catch (e) {
    document.body.insertAdjacentHTML("beforeend", `<div class="toast show">Could not load data/scout.json</div>`);
    return;
  }
  $("#scope-series").textContent = DATA.meta.series;
  $("#scope-maps").textContent = DATA.meta.maps;
  $("#scope-rounds").textContent = DATA.meta.rounds;
  readHash();
  if (!DATA.teams[state.team]) state.team = "NRG";
  populateSelects();
  populateMaps();
  document.querySelectorAll("#side-seg button").forEach((x) => x.classList.toggle("on", x.dataset.side === state.side));
  bindControls();
  bindModal();
  renderFinding();
  renderBriefing();
  render();
  renderBacktest();
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("finding") === "lotus-b") openRounds("B", "all");
  if (h.get("briefing")) { const el = $("#briefing"); if (el && !el.hidden) el.scrollIntoView({ behavior: "smooth", block: "start" }); }
}

init().catch((err) => {
  console.error(err);
  document.body.innerHTML = '<p style="padding:2rem;color:#f5f7f6">Could not load scout data. Run the local server from the repo root.</p>';
});
