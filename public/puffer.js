// Live updates. Uses server-sent events, but falls back to polling when no event arrives (some tunnels/proxies, e.g.
// Cloudflare quick tunnels, don't pass SSE through). onState(state) fires only when the game state actually changed.
function subscribe(code, onState) {
  let es = null, poll = null, got = false, lastVer = -1;
  const handle = st => {
    skew = st.now - Date.now(); // keep the clock offset fresh even when nothing changed
    if (st.ver === lastVer) return;
    lastVer = st.ver; onState(st);
  };
  const startPoll = () => {
    if (poll) return;
    if (es) { es.close(); es = null; }
    const tick = () => fetch("/api/state?code=" + encodeURIComponent(code), { cache: "no-store" }).then(r => r.json()).then(st => { if (!st.error) handle(st); }).catch(() => {});
    tick(); poll = setInterval(tick, 700);
  };
  try {
    es = new EventSource("/api/events?code=" + encodeURIComponent(code));
    es.onmessage = e => { got = true; handle(JSON.parse(e.data)); };
    es.onerror = () => { if (!got) startPoll(); };
  } catch { startPoll(); }
  setTimeout(() => { if (!got) startPoll(); }, 1500);
  return () => { if (es) es.close(); clearInterval(poll); poll = null; es = null; got = true; };
}

// Shared pufferfish mascot. Inflates as the timer runs down (hot-potato style), pops at zero.
const PUFFER_COLORS = ["#ffb020", "#ff7a59", "#44e3cf", "#59b0ee", "#ab87f0", "#ff6fa8", "#b6e34a", "#f0e04c"];
function puffer(color = "#ffb020", cls = "") {
  let spikes = "";
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, x1 = 100 + Math.cos(a) * 66, y1 = 100 + Math.sin(a) * 66, x2 = 100 + Math.cos(a) * 80, y2 = 100 + Math.sin(a) * 80;
    spikes += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }
  return `<svg class="puffer ${cls}" viewBox="0 0 200 200" aria-hidden="true">
    <g class="spikes" stroke="${color}" stroke-width="6" stroke-linecap="round">${spikes}</g>
    <path d="M30 100 L6 78 L10 122 Z" fill="${color}"/>
    <circle cx="100" cy="100" r="66" fill="${color}"/>
    <ellipse cx="108" cy="124" rx="44" ry="30" fill="#fff6d8" opacity=".85"/>
    <path d="M138 96 q14 -6 24 6 q-12 12 -24 -6z" fill="#03121c" opacity=".18"/>
    <circle cx="132" cy="84" r="13" fill="#fff"/><circle cx="135" cy="85" r="6.5" fill="#03121c"/><circle cx="137" cy="83" r="2" fill="#fff"/>
    <ellipse cx="158" cy="112" rx="6" ry="8" fill="#03121c"/>
  </svg>`;
}
const teamColor = (s, id) => PUFFER_COLORS[[...s.teams].findIndex(t => t.id === id) % PUFFER_COLORS.length] || PUFFER_COLORS[0];
// Drives the center puffer from the turn countdown: grows, shakes and reddens near zero. Resets every turn.
// ---- celebrations: a burst for a "One in a Krillion" answer, a smaller one for an earned extra life ----
let _celebrated = 0;
function celebrate(s, skew) {
  const l = s.last;
  if (!l || l.kind !== "hit" || l.n === _celebrated) return;
  _celebrated = l.n;
  if (Date.now() + skew - l.at > 2500) return; // an old event (page just loaded or reconnected): don't replay it
  const big = l.tier === "krillion" || /krillion/i.test(l.label || "");
  if (!big && !l.bonus) return;
  const el = document.createElement("div");
  el.className = "burst " + (big ? "gold" : "life");
  const sparks = Array.from({ length: big ? 34 : 14 }, () => `<i class="spk" style="--x:${Math.random() * 100}%;--d:${(1.6 + Math.random() * 1.4).toFixed(2)}s;--w:${(Math.random() * 0.9).toFixed(2)}s;--z:${(0.6 + Math.random() * 1.1).toFixed(2)}"></i>`).join("");
  const who = `${esc(l.name)}${l.points != null ? " · +" + l.points : ""}`;
  el.innerHTML = (big ? '<div class="rays"></div>' : "") + sparks + (big
    ? `<div class="bcard"><small>ONE IN A KRILLION!</small><b>${esc(l.text)}</b><span>${who}</span>${l.bonus ? '<em>+1 extra life ♥</em>' : ""}</div>`
    : `<div class="bcard"><small>EXTRA LIFE</small><b>♥</b><span>${esc(l.name)} hit the score bonus!</span></div>`);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

let _fs = -1;
function tickPuffer(state, skew) {
  if (!state) return;
  celebrate(state, skew);
  const el = document.getElementById("hot"), t = document.getElementById("t");
  const left = Math.max(0, state.endsAt - (Date.now() + skew));
  if (state.phase === "final") { // drives the suspense reveal: re-render whenever the step changes
    const st = finalInfo(state, skew).step;
    if (st !== _fs) { _fs = st; render(); }
    return;
  }
  if (state.phase === "reveal") { if (t) t.textContent = Math.ceil(left / 1000); return; } // break countdown
  if (state.phase !== "question") return;
  const p = 1 - left / state.turnMs;
  if (t) t.textContent = Math.ceil(left / 1000);
  if (el) {
    el.style.setProperty("--p", p.toFixed(3));
    el.classList.toggle("panic", left < 5000);
  }
}
const breakLine = s => `<div class="turnline mine">${s.q + 1 >= s.total ? "Final scores" : "Next question"} in <span id="t">${s.breakMs / 1000}</span> seconds${s.q + 1 >= s.total ? "" : ". Get ready!"}</div>${s.q + 1 < s.total && s.nextTurnSecs !== s.turnSecs ? `<p class="turnline">Hurry up: the timer drops to ${s.nextTurnSecs} seconds per turn!</p>` : ""}`;

// ---- shared turn-based helpers ----
const hearts = (n, max) => Array.from({ length: max }, (_, i) => i < n ? "♥" : "<i>♥</i>").join("");
const teamName = (s, id) => (s.teams.find(t => t.id === id) || {}).name || "";
const pts = (p, plus = true) => p == null ? "" : `<b>${plus ? "+" : ""}${p}</b>`;
const hiddenNote = s => s.scoresHidden ? '<p class="mute">Final question: scores are hidden until the end!</p>' : "";
// one line describing what just happened
function ticker(s) {
  const l = s.last; if (!l) return "";
  return l.kind === "hit"
    ? `<p class="tick"><b>${esc(l.name)}</b> said <b>${esc(l.text)}</b> <span class="badge t-${l.tier}">${esc(l.label)}</span> ${pts(l.points)}${l.bonus ? ' <span class="badge life">+1 life ♥</span>' : ""}</p>`
    : l.kind === "removed" ? `<p class="tick bad"><b>${esc(l.name)}</b> was removed by the host and can rejoin with the same name.</p>`
    : `<p class="tick bad"><b>${esc(l.name)}</b> ran out of time and lost a life${l.label === "Eliminated" ? " — eliminated!" : "."}</p>`;
}
// answers claimed so far on this question
function usedList(s) {
  const rows = s.used.map(u => `<div class="row"><span><b>${esc(u.text)}</b> <span class="mute">· ${esc(u.by)}</span></span>
    <span><span class="badge t-${u.tier}">${esc(u.label)}</span> ${pts(u.points)}</span></div>`).join("");
  return `<div class="card"><p class="mute">${s.left} answer${s.left === 1 ? "" : "s"} left to find</p>${rows}</div>`;
}
const endNote = s => s.endReason === "all" ? "Every answer found! Lives are safe." : s.endReason === "strikes" ? "Two lives were lost, so the question ends here." : s.endReason === "half" ? "More than half the answers were found, so the question ends here." : "Question skipped.";
// full answer list once a question is over (unclaimed ones too)
function revealList(s) {
  return `<div class="card">${s.results.map(r => `<div class="row"><span><b>${esc(r.text)}</b> <span class="mute">· ${r.by ? esc(teamName(s, r.by)) : "nobody got it"}</span></span>
    <span><span class="badge t-${r.tier}">${esc(r.label)}</span> ${pts(r.points, !!r.by)}</span></div>`).join("")}</div>`;
}
// final placing: highest score first. Ties: most One in a Krillion answers, then Deep Cut, then Rare, then total correct answers
// (then, as a last resort, more hearts left, then going out later).
const tieCriteria = s => [
  ...(s.tieTiers || []).map(id => ({ get: t => (t.tc || {})[id] || 0, label: ((s.tiers[id] || {}).label || id) + " answers" })),
  { get: t => t.correct || 0, label: "total correct answers" },
];
const ranking = s => {
  const cr = tieCriteria(s);
  return [...s.teams].sort((x, y) => {
    if (y.score !== x.score) return y.score - x.score;
    for (const c of cr) if (c.get(y) !== c.get(x)) return c.get(y) - c.get(x);
    return y.lives - x.lives || y.out - x.out;
  });
};
// why `a` is placed above `b` when they have the same score ("" if the scores differ)
function tieNote(s, a, b) {
  if (!b || a.score !== b.score) return "";
  for (const c of tieCriteria(s)) if (c.get(a) !== c.get(b)) return `Tied on ${a.score}. ${esc(a.name)} wins the tie-breaker on ${c.label} (${c.get(a)} vs ${c.get(b)}).`;
  return a.lives !== b.lives ? `Tied on everything, so ${esc(a.name)} is placed higher for hearts left.` : "";
}

// ---- suspenseful final reveal: places 4+ together, then 3rd, 2nd, 1st, FINAL_STEP_MS apart (synced to the server clock) ----
const FINAL_STEP_MS = 4000;
function finalInfo(s, skew) {
  const top = ranking(s), n = top.length, groups = [];
  if (n > 3) groups.push(Array.from({ length: n - 3 }, (_, i) => i + 3));
  for (let i = Math.min(n, 3) - 1; i >= 0; i--) groups.push([i]);
  const step = Math.min(groups.length, Math.max(0, Math.floor((Date.now() + skew - s.finalAt) / FINAL_STEP_MS)));
  const shown = new Set(groups.slice(0, step).flat()), fresh = new Set(step ? groups[step - 1] : []);
  const masked = { ...s, teams: s.teams.map(t => shown.has(top.indexOf(t)) ? t : { ...t, score: null }) };
  return { top, step, shown, fresh, done: shown.size === n, masked };
}
function finalTitle(s, f, meId) {
  if (!f.done) return "Drumroll…";
  const w = f.top[0]; return w.id === meId ? "You win!" : esc(w.name) + " wins!";
}
function finalBoard(s, f, meId) {
  return f.top.map((t, i) => f.shown.has(i)
    ? `<div class="row${f.fresh.has(i) ? " new" : ""}${i === 0 ? " first" : ""}"><span>${i + 1}. ${t.id === meId ? "<b>" + esc(t.name) + "</b>" : esc(t.name)} <span class="lv">${hearts(t.lives, s.maxLives)}</span></span><b>${t.score}</b></div>${tieNote(s, t, f.top[i + 1]) ? `<div class="tiebreak">${tieNote(s, t, f.top[i + 1])}</div>` : ""}`
    : `<div class="row mute"><span>${i + 1}. ???</span><b>?</b></div>`).join("");
}

// ---- Arena: every team is a shrimp on a rock seat around the puffer (8 seats) ----
// a krill-style shrimp in side view: curved segmented body, big eye, antennae, legs, tail fan and glowing belly spots
function shrimp(color) {
  return `<svg class="shrimp" viewBox="0 0 76 50" aria-hidden="true">
  <g stroke="${color}" stroke-width="1.7" fill="none" stroke-linecap="round">
    <path d="M60 15Q68 5 75 8"/><path d="M60 17Q70 13 75 19"/>
    <path d="M47 28l-2 7M42 29l-3 7M37 28l-3 7M32 27l-3 7"/>
  </g>
  <path d="M11 34L1 32Q1 40 8 44ZM13 36L6 46Q13 48 17 41ZM16 37L17 47Q22 45 21 38Z" fill="${color}"/>
  <path d="M11 34L1 32Q1 40 8 44ZM13 36L6 46Q13 48 17 41ZM16 37L17 47Q22 45 21 38Z" fill="#000" opacity=".18"/>
  <path d="M62 17C62 9 52 6 44 8C34 6 22 11 16 22C14 26 13 30 11 34L17 38C19 32 22 28 28 26C35 28 44 30 51 27C58 25 62 21 62 17Z" fill="${color}"/>
  <path d="M62 17C62 9 52 6 44 8C34 6 22 11 16 22L28 26C35 28 44 30 51 27C58 25 62 21 62 17Z" fill="#fff" opacity=".12"/>
  <g stroke="#000" stroke-opacity=".28" stroke-width="1.3" fill="none" stroke-linecap="round">
    <path d="M37 8Q35 17 38 27"/><path d="M30 9Q28 18 31 26"/><path d="M23 12Q22 19 25 25"/><path d="M18 18Q18 25 21 30"/><path d="M45 9Q44 18 47 28"/>
  </g>
  <path d="M62 15L71 15L62 19Z" fill="${color}"/>
  <circle cx="54" cy="15.5" r="4.6" fill="#06121c"/><circle cx="55.4" cy="14" r="1.5" fill="#fff"/>
  <g fill="#fff" opacity=".9"><circle cx="47" cy="26" r="1.2"/><circle cx="40" cy="27" r="1.2"/><circle cx="33" cy="25" r="1.2"/></g>
</svg>`;
}
function arena(s, meId) {
  const N = 8, ph = s.phase; let seats = "";
  for (let i = 0; i < N; i++) {
    const a = (-90 + i * 360 / N) * Math.PI / 180, x = 50 + 37 * Math.cos(a), y = 47 + 35 * Math.sin(a), t = s.teams[i];
    let inner = '<div class="rock empty"></div><div class="nm">open</div>', cls = "";
    if (t) {
      const turn = ph === "question" && s.turn === t.id, dead = ph !== "lobby" && t.lives <= 0;
      cls = (turn ? " turn" : "") + (dead ? " dead" : "") + (t.removed ? " away" : "");
      const bub = turn ? `<span class="bub ok">${t.id === meId ? "▶ YOUR TURN" : "▶ turn"}</span>` : "";
      inner = `${bub}<div class="shr">${shrimp(teamColor(s, t.id))}</div><div class="rock"></div>
        <div class="nm ${t.id === meId ? "me" : ""}">${esc(t.name)}</div><div class="lv">${hearts(t.lives, s.maxLives)}</div><div class="sc">${t.score === null ? "?" : t.score}</div>`;
    }
    seats += `<div class="seat${cls}" style="left:${x}%;top:${y}%">${inner}</div>`;
  }
  const mid = ph === "question" ? `<div class="hot" id="hot">${puffer("#ffb020")}</div>` : `<div class="hot idle">${puffer("#ffb020")}</div>`;
  return `<div class="arena">${seats}<div class="mid">${mid}</div></div>`;
}
