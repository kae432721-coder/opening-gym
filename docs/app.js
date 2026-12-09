/* Opening Gym app: spaced-repetition opening trainer. Needs engine.js and courses.js first. */
{
  "use strict";
  const E = window.Chess;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /* ---- subtle motion: in the spirit of React Bits (reactbits.dev) CountUp / SpotlightCard / ClickSpark,
     written from scratch for this page. Off with Settings > Look > Motion, or the device's reduce-motion setting. */
  const RM = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const motionOK = () => !RM.matches && document.documentElement.dataset.motion !== "off";
  const CU = new Map();                    // last value shown in each counter, so only changes animate
  const CU_SEL = ".kpi b, .hero .nums b, p.big";
  const cuParse = (t) => { const m = /^([+\-\u2212]?)(\d[\d,]*(?:\.\d+)?)(%?)(\/\d+)?$/.exec((t || "").trim()); return m ? { sign: m[1], n: parseFloat(m[2].replace(/,/g, "")), dec: (m[2].split(".")[1] || "").length, comma: m[2].includes(","), pct: m[3], tail: m[4] || "" } : null; };
  const cuFmt = (v, f) => { let x = v.toFixed(f.dec); if (f.comma) x = Number(x).toLocaleString("en-US", { minimumFractionDigits: f.dec, maximumFractionDigits: f.dec }); return f.sign + x + f.pct + f.tail; };
  function countUps() {
    if (document.documentElement.classList.contains("booting")) return;
    const view = $$(".view").find((v) => !v.hidden); if (!view) return;
    $$(CU_SEL, view).forEach((el, i) => {
      if (el._cu) return;
      const text = el.textContent, host = el.closest("[id]"), key = (host ? host.id : "") + ":" + i + ":" + (el.nextElementSibling ? el.nextElementSibling.textContent : "");
      const prev = CU.get(key); CU.set(key, text);
      if (prev === text) return;
      const to = cuParse(text); if (!to || !motionOK()) return;
      const from = prev != null && cuParse(prev) && cuParse(prev).tail === to.tail ? cuParse(prev).n : 0;
      if (from === to.n) return;
      const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
      const t0 = performance.now(), dur = Math.abs(to.n - from) < 3 ? 380 : 750;
      el._cu = true; el.textContent = cuFmt(from, to);
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), e = k === 1 ? 1 : 1 - Math.pow(2, -10 * k);
        if (!el.isConnected) return;
        el.textContent = k === 1 ? text : cuFmt(from + (to.n - from) * e, to);
        if (k < 1) requestAnimationFrame(step); else el._cu = false;
      };
      requestAnimationFrame(step);
    });
  }
  let cuRaf = 0;
  new MutationObserver(() => { cancelAnimationFrame(cuRaf); cuRaf = requestAnimationFrame(() => { countUps(); syncSteppers(); }); }).observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
  // card glow follows the pointer (CSS draws it; this only reports where the pointer is)
  let spotEl = null, spotRaf = 0, spotXY = null;
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const c = e.target.closest && e.target.closest(".grid>.card, .rec>.card, .gcard, .kpi>div, .steps>li"); if (!c) return;
    spotEl = c; spotXY = [e.clientX, e.clientY];
    if (!spotRaf) spotRaf = requestAnimationFrame(() => { spotRaf = 0; const r = spotEl.getBoundingClientRect(); spotEl.style.setProperty("--mx", (spotXY[0] - r.left).toFixed(0) + "px"); spotEl.style.setProperty("--my", (spotXY[1] - r.top).toFixed(0) + "px"); });
  }, { passive: true });
  // a small burst of sparks on the square a correct move landed on
  function spark(board) {
    if (!motionOK() || !board) return;
    const sqs = $$(".sq.last", board), to = sqs.find((q) => q.querySelector(".pc")) || sqs[0]; if (!to) return;
    const br = board.getBoundingClientRect(), r = to.getBoundingClientRect(), s = r.width;
    const el = document.createElement("span"); el.className = "spark"; el.setAttribute("aria-hidden", "true");
    el.style.cssText = `left:${r.left - br.left}px;top:${r.top - br.top}px;width:${s}px;height:${s}px;--s:${s}px;--w:${Math.max(2, Math.round(s / 18))}px`;
    el.innerHTML = Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45 + 22.5}deg"><b></b></i>`).join("");
    board.appendChild(el); setTimeout(() => el.remove(), 520);
  }
  // piece markup: an SVG piece drawn by CSS class (wK, bQ, ...)
  const pcCls = (p) => (p === p.toUpperCase() ? "w" : "b") + p.toUpperCase();
  const pcHtml = (p) => `<b class="pc ${pcCls(p)}"></b>`;
  /* sounds, synthesised once with Web Audio (no sound files): a wooden "tock" for moves,
     a sharper double knock for captures, soft marimba notes for right and wrong answers */
  const SND = {
    ctx: null, out: null, bufs: null,
    init() {
      if (this.ctx) return;
      try {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        this.ctx = new A();
        const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.1;
        this.out = this.ctx.createGain(); this.out.connect(comp); comp.connect(this.ctx.destination);
        this.bufs = this.build();
      } catch (e) { this.ctx = null; }
    },
    // damped sine modes (frequency, decay time, level) plus a short noise click: how a wooden piece hits a board
    build() {
      const c = this.ctx, sr = c.sampleRate;
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
      const make = (dur, parts) => {
        const n = Math.ceil(dur * sr), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0);
        for (const pt of parts) {
          const i0 = Math.floor(pt.at * sr);
          if (pt.click) { let prev = 0; for (let i = 0; i < sr * 0.006 && i0 + i < n; i++) { const w = rnd(), hp = w - prev * 0.6; prev = w; d[i0 + i] += pt.click * hp * Math.exp(-i / sr / 0.0011); } }
          for (const [f, tau, amp, glide] of pt.modes || []) {
            let ph = 0;
            for (let i = 0; i0 + i < n; i++) {
              const t = i / sr, e = Math.exp(-t / tau); if (e < 2e-4) break;
              const fr = glide ? f * (1 + glide * Math.exp(-t / 0.012)) : f;
              ph += 2 * Math.PI * fr / sr;
              d[i0 + i] += amp * e * Math.sin(ph) * Math.min(1, t / (pt.att || 0.0004));
            }
          }
        }
        let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
        const g = 0.9 / (pk || 1); for (let i = 0; i < n; i++) d[i] *= g;
        return buf;
      };
      const tock = (at, k, v) => ({ at, click: 0.55 * v, modes: [[150 * k, 0.03, 0.9 * v, 0.35], [460 * k, 0.026, 0.55 * v], [1030 * k, 0.018, 0.5 * v], [1720 * k, 0.012, 0.32 * v], [2650 * k, 0.008, 0.2 * v], [3900 * k, 0.005, 0.12 * v]] });
      const note = (at, f, v, tau) => ({ at, att: 0.004, modes: [[f, tau || 0.32, v], [f * 3.98, (tau || 0.32) * 0.28, 0.32 * v], [f * 9.9, (tau || 0.32) * 0.1, 0.08 * v]] });
      const B = {
        move: make(0.16, [tock(0, 1, 1)]),
        capture: make(0.2, [tock(0, 1.18, 0.55), tock(0.034, 0.94, 1)]),
        castle: make(0.26, [tock(0, 1, 0.9), tock(0.11, 1.08, 0.75)]),
        check: make(0.42, [tock(0, 1, 1), note(0.02, 1318.5, 0.38, 0.22)]),
        ok: make(0.7, [note(0, 1046.5, 0.8), note(0.09, 1568, 0.75, 0.45)]),
        bad: make(0.45, [note(0, 392, 0.8, 0.16), note(0.11, 311.1, 0.75, 0.2)]),
        best: make(0.95, [note(0, 1046.5, 0.7), note(0.08, 1318.5, 0.7), note(0.16, 1568, 0.7), note(0.24, 2093, 0.65, 0.5)]),
        end: make(0.5, [note(0, 784, 0.7, 0.3), note(0.12, 523.3, 0.7, 0.35)]),
      };
      return B;
    },
    play(kind) {
      if (!state || state.settings.sound === false) return;
      this.init(); const c = this.ctx; if (!c || !this.bufs) return;
      if (c.state === "suspended") c.resume().catch(() => {});
      const buf = this.bufs[kind] || this.bufs.move, src = c.createBufferSource(), g = c.createGain();
      src.buffer = buf;
      if (/^(move|capture|castle|check)$/.test(kind)) src.playbackRate.value = 0.96 + Math.random() * 0.08;
      const vol = state.settings.vol != null ? state.settings.vol : 0.8;
      g.gain.value = vol * (kind === "capture" ? 1 : kind === "bad" ? 0.7 : 0.85);
      src.connect(g); g.connect(this.out); src.start();
    },
  };
  document.addEventListener("pointerdown", () => SND.init(), { once: true });
  // sound for move m played from board b (before the move)
  function moveSound(b, m) {
    try {
      const pc = b.b[m[0]].toLowerCase(), cap = !!b.b[m[1]] || (pc === "p" && m[1] === b.ep && (m[0] & 7) !== (m[1] & 7));
      const c = b.copy(); c.push(m);
      SND.play(c.inCheck() ? "check" : cap ? "capture" : pc === "k" && Math.abs(m[1] - m[0]) === 2 ? "castle" : "move");
    } catch (e) { /* silent */ }
  }
  const ICON = { brilliant: "!!", great: "!", best: "★", excellent: "✓", good: "✓", book: "≡", inaccuracy: "?!", mistake: "?", miss: "✕", blunder: "??", forced: "→" };

  /* ------------------------------------------------------------ dates (local days) */
  const dayNum = (d) => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
  const dayKey = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const TODAY = () => dayNum();
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const fmtDay = (n) => new Date(n * 86400000).toLocaleDateString(undefined, { timeZone: "UTC", month: "short", day: "numeric" });

  /* ------------------------------------------------------------ courses -> cards */
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }

  function compileCourse(c) {
    const out = { course: c, lines: [], cards: new Map(), order: [] };
    c.lines.forEach((line, li) => {
      const side = line.side || c.side;
      const parts = line.pgn.split("|");
      const setup = parts.length > 1 ? E.parseMovetext(parts[0]) : [];
      const rest = E.parseMovetext(parts.length > 1 ? parts[1] : parts[0]);
      const moves = setup.concat(rest);
      const start = line.start != null ? line.start : setup.length;
      const b = new E.Board();
      const L = { name: line.name, side, moves: [], start, idx: li, alt: line.alt || null };
      for (let i = 0; i < moves.length; i++) {
        let m;
        try { m = b.parse(moves[i].san); } catch (e) { break; }
        const epd = b.epd();
        L.moves.push({ san: b.san(m), comment: moves[i].comment || "", uci: E.uci(m) });
        const mine = (i % 2 === 0) === (side === "w");
        if (mine && i >= start) {
          const id = c.kind === "repertoire" || c.byPos ? `${c.id}|${hash(epd)}` : `${c.id}|${li}|${i}`;
          if (!out.cards.has(id)) {
            out.cards.set(id, { id, courseId: c.id, line: li, ply: i, side });
            out.order.push(id);
          }
        }
        b.push(m);
      }
      out.lines.push(L);
    });
    return out;
  }

  let COURSES = [];            // compiled, built-in + custom
  const byId = new Map();
  // each gambit is also a course (one answer per position), listed in the Gambits section
  const gambitCourses = () => (window.GAMBITS || []).map((g) => ({ id: "gb-" + g.id, name: g.name, side: g.side, kind: "repertoire", level: g.level,
    tags: ["gambit", g.family], blurb: g.idea, lines: g.lines, gambit: g.id }));
  function rebuildCourses() {
    COURSES = (window.COURSES || []).concat(gambitCourses()).concat(state.custom || []).map(compileCourse);
    byId.clear();
    COURSES.forEach((cc) => byId.set(cc.course.id, cc));
  }
  function cardInfo(id) {
    const cc = byId.get(id.split("|")[0]);
    if (!cc) return null;
    const c = cc.cards.get(id);
    if (!c) return null;
    const L = cc.lines[c.line];
    return { ...c, cc, L, before: L.moves.slice(0, c.ply), move: L.moves[c.ply], prev: c.ply > 0 ? L.moves[c.ply - 1] : null };
  }

  /* ------------------------------------------------------------ state + storage */
  const LS_KEY = "opening-gym-v1";
  const DEFAULT = () => ({ v: 1, cards: {}, days: {}, enabled: {}, custom: [], quiz: {}, profile: null, opps: [],
    settings: { goal: 20, newPerDay: 8, autoNext: true, coords: true, theme: "green", ui: "forest", mode: "auto", motion: true, reviewStrength: "standard", sound: true, site: "chesscom", users: {} },
    puz: { r: null, n: 0, hist: [], it: {}, th: {}, fame: {}, vf: {}, x: {} }, updated: 0 });
  let state = DEFAULT();
  let store = { mode: "local", db: null, ref: null, saving: false, again: false, timer: null };

  function loadLocal() { try { const s = localStorage.getItem(LS_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function saveLocal() { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* storage may be off */ } }
  function normalize(s) {
    const d = DEFAULT();
    s = s && typeof s === "object" ? s : {};
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    s.settings = Object.assign(d.settings, s.settings || {});
    s.puz = Object.assign(d.puz, s.puz || {});
    return s;
  }
  function touch() {
    state.updated = Date.now();
    saveLocal();
    if (store.ref) {
      clearTimeout(store.timer);
      store.timer = setTimeout(flush, 1500);
    }
  }
  async function flush() {
    if (!store.ref) return;
    if (store.saving) { store.again = true; return; }
    store.saving = true;
    try {
      await store.ref.set(JSON.parse(JSON.stringify(state)));
      setSync("Saved to your account");
    } catch (e) {
      if (e && (e.code === "invalid_argument" || e.code === "not_granted" || e.code === "revoked")) {
        store.ref = null; store.mode = "local"; setSync("Saved in this browser only");
      } else if (e && e.code === "quota_exceeded") setSync("Account storage full - saved in this browser");
      else setSync("Couldn't reach your account - saved in this browser");
    }
    store.saving = false;
    if (store.again) { store.again = false; flush(); }
  }
  function setSync(t) { const el = $("#sync"); if (el) el.textContent = t; }

  async function connectAccount() {
    const cl = window.claude;
    if (!cl || !cl.use) { setSync("Saved in this browser"); return; }
    try {
      const [db, user] = await Promise.all([cl.use("db"), cl.use("user")]);
      const uid = user ? await user.id() : null;
      if (!db || !uid) { setSync("Saved in this browser"); return; }
      const ref = db.doc("data/users/" + uid + "/gym");
      const snap = await Promise.race([ref.get(), new Promise((_, rej) => setTimeout(() => rej({ code: "timeout" }), 10000))]);
      const remote = snap && snap.exists ? normalize(JSON.parse(JSON.stringify(snap.data()))) : null;
      store.ref = ref; store.mode = "account";
      if (remote && remote.updated > state.updated) { state = remote; saveLocal(); rebuildCourses(); render(); }
      else if (state.updated) flush();
      setSync("Saved to your account");
      connectReviews(db, uid);
    } catch (e) { setSync("Saved in this browser"); }
  }

  /* ------------------------------------------------------------ spaced repetition (SM-2 with relearning) */
  function cs(id) { return state.cards[id] || null; }
  function schedule(id, q) {
    const now = TODAY();
    const s = state.cards[id] || { e: 2.5, r: 0, i: 0, d: now, l: 0, s: 0, f: now };
    s.s++;
    if (q < 3) { s.r = 0; s.i = 0; s.l++; s.e = Math.max(1.3, s.e - 0.15); s.d = now; }
    else {
      let iv = s.r === 0 ? 1 : s.r === 1 ? (q === 5 ? 4 : 3) : (s.i + Math.max(0, now - s.d) / 2) * s.e * (q === 3 ? 0.8 : q === 5 ? 1.2 : 1);
      s.e = Math.max(1.3, s.e + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
      s.i = Math.max(1, Math.round(iv)); s.r++; s.d = now + s.i;
    }
    state.cards[id] = s;
  }
  const isLearned = (s) => s && s.i >= 21;
  function dayRec(n) { const k = dayKey(n == null ? TODAY() : n); return state.days[k] || (state.days[k] = { done: 0, ok: 0, nw: 0 }); }
  function streak() {
    let n = TODAY(), k = 0;
    if (!(state.days[dayKey(n)] || {}).done) n--;
    while ((state.days[dayKey(n)] || {}).done) { k++; n--; }
    return k;
  }
  function enabledCourses() { return COURSES.filter((cc) => state.enabled[cc.course.id]); }
  function dueIds(courses) {
    const t = TODAY(), out = [];
    for (const cc of courses || enabledCourses()) for (const id of cc.order) { const s = cs(id); if (s && s.d <= t) out.push(id); }
    return out.sort((a, b) => cs(a).d - cs(b).d);
  }
  function newIds(courses, limit) {
    const out = [];
    for (const cc of courses || enabledCourses()) for (const id of cc.order) { if (!cs(id)) out.push(id); if (out.length >= limit) return out; }
    return out;
  }
  const newLeft = () => Math.max(0, state.settings.newPerDay - dayRec().nw);
  function courseStats(cc) {
    let learned = 0, learning = 0, due = 0; const t = TODAY();
    for (const id of cc.order) { const s = cs(id); if (!s) continue; if (isLearned(s)) learned++; else learning++; if (s.d <= t) due++; }
    return { total: cc.order.length, learned, learning, due, fresh: cc.order.length - learned - learning };
  }

  /* ------------------------------------------------------------ board view */
  const NAV_KEYS = { ArrowLeft: -1, ArrowRight: 1, Home: -9999, End: 9999 };
  class BoardView {
    constructor(el, onMove, opts) {
      this.el = el; this.onMove = onMove; this.board = new E.Board(); this.orient = "w"; this.onIdle = (opts && opts.onIdle) || null; this.hov = -1;
      this.sel = -1; this.marks = {}; this.interactive = false; this.drag = null;
      this.ua = { marks: new Set(), arrows: [] }; this.rfrom = null; this.anim = null;
      this.hist = []; this.view = -1; this.live = null; this.nav = null; this.kb = false; this.ptr = false;
      el.addEventListener("contextmenu", (e) => e.preventDefault());
      // keyboard mode only when the board was reached with Tab; after a click the arrow keys step through moves
      el.addEventListener("pointerdown", () => { this.ptr = true; this.kb = false; setTimeout(() => (this.ptr = false), 0); }, true);
      el.addEventListener("focus", () => { if (!this.ptr) this.kb = true; });
      el.addEventListener("pointerdown", (e) => this.down(e));
      window.addEventListener("pointermove", (e) => this.move(e));
      window.addEventListener("pointerup", (e) => this.up(e));
      el.addEventListener("keydown", (e) => this.key(e));
      this.focus = 52;
      this.render();
    }
    // while an earlier position is being viewed, interaction is off and new positions wait in this.live
    get interactive() { return !!this._int && this.view < 0; }
    set interactive(v) { this._int = !!v; }
    set(board, orient, last, opts) {
      this.live = [board, orient, last, opts];
      if (this.view >= 0) { this.orient = orient || "w"; this.navUi(); return; }
      this.show(board, orient, last, opts);
    }
    /* move history: runners record each real position; the nav bar and arrow keys step back through them */
    histReset(list) { clearTimeout(this.introT); this.intro = false; this.hist = (list || []).filter((e) => e && e.b).map((e) => ({ b: e.b.copy(), last: e.last || null })); this.view = -1; this.navUi(); }
    rec(b, last) {
      const top = this.hist[this.hist.length - 1];
      if (top && top.b.fen() === b.fen()) return;
      this.hist.push({ b: b.copy(), last: last || null }); if (this.hist.length > 600) this.hist.shift();
      this.navUi();
    }
    // show the position before the latest move, then play that move in (the opponent's last move)
    playIn(ms) {
      if (this.hist.length < 2 || !this.live) return;
      const tok = this.hist; this.view = tok.length - 2; this.intro = true;
      const e = tok[this.view]; this.show(e.b.copy(), this.orient, e.last, {}); this.navUi();
      clearTimeout(this.introT);
      this.introT = setTimeout(() => { if (this.hist === tok && this.intro) this.step(9999, true); }, ms || 450);
    }
    step(d, auto) {
      const n = this.hist.length; if (!n) return false;
      if (!auto && this.onNav) this.onNav();
      const cur = this.view >= 0 ? this.view : n - 1, to = clamp(cur + d, 0, n - 1);
      this.intro = false; clearTimeout(this.introT);
      if (to === cur) { if (this.view >= 0 && to === n - 1) { this.view = -1; this.relive(false); } return false; }
      const fwd = to === cur + 1, e = this.hist[to];
      if (fwd && e.last) { const pb = this.hist[cur].b, m = pb.moves().find((x) => x[0] === e.last[0] && x[1] === e.last[1]); if (m) moveSound(pb, m); }
      if (to === n - 1) { this.view = -1; this.relive(fwd); }
      else { this.view = to; this.show(e.b.copy(), this.orient, e.last, { anim: fwd }); }
      this.navUi(); return true;
    }
    relive(anim) {
      if (!this.live) return;
      const [b, o, l, op] = this.live, opts = Object.assign({}, op || {}); opts.anim = anim;
      this.show(b, o, l, opts); this.navUi();
    }
    attachNav(nav) {
      this.nav = nav;
      const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
      nav.innerHTML = [[-9999, "First position", "M6 5v14M18 5l-9 7 9 7z"], [-1, "Previous move", "M16 5l-9 7 9 7z"]].map(([d, l, path]) => `<button type="button" data-d="${d}" aria-label="${l}" title="${l}">${ic(path)}</button>`).join("") +
        `<span class="bnav-at" aria-live="polite"></span>` +
        [[1, "Next move", "M8 5l9 7-9 7z"], [9999, "Latest position", "M6 5l9 7-9 7zM18 5v14"]].map(([d, l, path]) => `<button type="button" data-d="${d}" aria-label="${l}" title="${l}">${ic(path)}</button>`).join("");
      nav.addEventListener("click", (e) => { const b = e.target.closest("button[data-d]"); if (b) this.step(+b.dataset.d); });
      this.navUi();
    }
    navUi() {
      this.el.classList.toggle("past", this.view >= 0 && !this.intro);
      if (!this.nav) return;
      const n = this.hist.length, cur = this.view >= 0 ? this.view : n - 1;
      this.nav.querySelectorAll("button").forEach((b) => { b.disabled = n < 2 || (+b.dataset.d < 0 ? cur <= 0 : cur >= n - 1); });
      const at = this.nav.querySelector(".bnav-at");
      if (at) at.textContent = this.view >= 0 && !this.intro ? `Earlier position (${cur + 1}/${n})` : "";
    }
    show(board, orient, last, opts) {
      this.board = board; this.orient = orient || "w"; this.last = last || null; this.sel = -1;
      this.ua = { marks: new Set(), arrows: [] };
      this.anim = opts && opts.anim && last ? [last[0], last[1]] : null;
      this.marks = (opts && opts.marks) || {}; this.badge = (opts && opts.badge) || null;
      this.arrows = (opts && opts.arrows) || (opts && opts.arrow ? [{ from: opts.arrow[0], to: opts.arrow[1] }] : []);
      this.eng = [];
      if (this.focus == null || !this.el.contains(document.activeElement)) this.focus = this.orient === "w" ? 12 : 52;
      this.render();
    }
    sqAt(i) { const r = Math.floor(i / 8), f = i % 8; return this.orient === "w" ? (7 - r) * 8 + f : r * 8 + (7 - f); }
    render() {
      const b = this.board, cells = [];
      const legal = this.sel >= 0 ? this.board.moves().filter((m) => m[0] === this.sel).map((m) => m[1]) : [];
      for (let i = 0; i < 64; i++) {
        const sq = this.sqAt(i), f = sq & 7, r = sq >> 3, p = b.b[sq];
        const cls = ["sq", (f + r) % 2 ? "lt" : "dk"];
        if (this.last && (sq === this.last[0] || sq === this.last[1])) cls.push("last");
        if (sq === this.sel) cls.push("sel");
        if (legal.includes(sq)) cls.push(p ? "cap" : "tgt");
        if (this.marks[sq]) cls.push(this.marks[sq]);
        if (this.ua.marks.has(sq)) cls.push("um");
        if (this.interactive && sq === this.focus) cls.push("kb");
        const coord = state.settings.coords ? ((i % 8 === 0 ? `<i class="rk">${r + 1}</i>` : "") + (i >= 56 ? `<i class="fl">${E.FILES[f]}</i>` : "")) : "";
        const piece = p ? pcHtml(p) : "";
        const badge = this.badge && this.badge.sq === sq ? `<span class="badge c-${this.badge.cls}" title="${esc(this.badge.label || "")}">${ICON[this.badge.cls] || ""}</span>` : "";
        cells.push(`<div class="${cls.join(" ")}" data-sq="${sq}" aria-label="${E.sqName(sq)}${p ? " " + p : ""}">${piece}${coord}${badge}</div>`);
      }
      this.el.innerHTML = cells.join("") + this.arrowSvg();
      this.el.classList.toggle("live", !!this.interactive);
      this.el.classList.toggle("idle", !this.interactive && !!this.onIdle);
      if (this.anim) { const [f, t] = this.anim; this.anim = null; this.slide(f, t); }
    }
    // slide the piece that just moved from its old square (and the rook when castling)
    slide(from, to) {
      if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const size = this.el.clientWidth / 8; if (!size) return;
      const xy = (sq) => { const f = sq & 7, r = sq >> 3; return this.orient === "w" ? [f, 7 - r] : [7 - f, r]; };
      const go = (a, b) => {
        const pc = this.el.querySelector(`[data-sq="${b}"] .pc`); if (!pc) return;
        const [x1, y1] = xy(a), [x2, y2] = xy(b);
        pc.style.transition = "none"; pc.style.zIndex = 5; pc.style.transform = `translate(${(x1 - x2) * size}px, ${(y1 - y2) * size}px)`;
        void pc.offsetWidth;
        pc.style.transition = "transform .2s cubic-bezier(.25,.8,.35,1)"; pc.style.transform = "";
        setTimeout(() => { pc.style.zIndex = ""; }, 240);
      };
      go(from, to);
      const p = this.board.b[to];
      if (p && p.toLowerCase() === "k" && Math.abs(to - from) === 2) go(to > from ? to + 1 : to - 2, to > from ? to - 1 : to + 1);
    }
    arrowSvg() {
      if ((!this.arrows || !this.arrows.length) && !(this.eng && this.eng.length) && !this.ua.arrows.length) return "";
      const pos = (sq) => { const f = sq & 7, r = sq >> 3; const x = this.orient === "w" ? f : 7 - f, y = this.orient === "w" ? 7 - r : r; return [x * 12.5 + 6.25, y * 12.5 + 6.25]; };
      const uid = this.el.id || "b";
      const all = this.arrows.concat(this.eng || [], this.ua.arrows.map((a) => ({ from: a[0], to: a[1], color: "rgba(244,163,0,.85)" })));
      const parts = all.map((a, i) => {
        const [x1, y1] = pos(a.from), [x2, y2] = pos(a.to);
        const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
        const ex = x2 - ux * 3.2, ey = y2 - uy * 3.2, col = a.color || "rgba(224,85,45,.85)", id = `ah-${uid}-${i}`;
        return `<defs><marker id="${id}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${col}"/></marker></defs><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="2.4" stroke-linecap="round" marker-end="url(#${id})"/>`;
      });
      return `<svg class="arrow" viewBox="0 0 100 100" aria-hidden="true">${parts.join("")}</svg>`;
    }
    // engine arrows arrive later than the position: redraw only the arrow layer so a drag or selection isn't disturbed
    setEng(arrows) {
      const a = arrows || [], same = JSON.stringify(a) === JSON.stringify(this.eng || []);
      this.eng = a; if (same) return;
      const old = this.el.querySelector("svg.arrow"); if (old) old.remove();
      this.el.insertAdjacentHTML("beforeend", this.arrowSvg());
    }
    own(sq) { const p = this.board.b[sq]; return p && (p === p.toUpperCase()) === this.board.white; }
    sqFromEvent(e) { const t = document.elementFromPoint(e.clientX, e.clientY); const c = t && t.closest && t.closest(".sq"); return c && this.el.contains(c) ? +c.dataset.sq : -1; }
    down(e) {
      const c = e.target.closest(".sq"); if (!c) return;
      if (e.button === 2) { this.rfrom = +c.dataset.sq; return; }
      if (e.button === 0 && (this.ua.marks.size || this.ua.arrows.length)) { this.ua = { marks: new Set(), arrows: [] }; this.render(); }
      if (e.button !== 0) return;
      if (this.view >= 0) { const wasIntro = this.intro; this.step(9999); if (!wasIntro) return; }
      if (!this.interactive) { if (this.onIdle) this.onIdle(); return; }
      const sq = +c.dataset.sq;
      if (this.sel >= 0 && sq !== this.sel && !this.own(sq)) { this.tryMove(this.sel, sq); return; }
      if (this.own(sq)) {
        e.preventDefault();
        this.sel = sq; this.render();
        const pc = this.el.querySelector(`[data-sq="${sq}"] .pc`);
        if (pc) {
          const ghost = pc.cloneNode(true); ghost.classList.add("dragpc");
          const size = this.el.getBoundingClientRect().width / 8;
          ghost.style.width = ghost.style.height = size + "px";
          document.body.appendChild(ghost);
          try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
          this.drag = { from: sq, ghost, x: e.clientX, y: e.clientY, moved: false, size, id: e.pointerId };
          this.placeGhost(e);
        }
      } else if (this.sel >= 0) { this.sel = -1; this.render(); }
    }
    placeGhost(e) { const g = this.drag.ghost; g.style.left = (e.clientX - this.drag.size / 2) + "px"; g.style.top = (e.clientY - this.drag.size / 2) + "px"; }
    move(e) {
      if (!this.drag) return;
      if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 4) {
        this.drag.moved = true;
        const src = this.el.querySelector(`[data-sq="${this.drag.from}"] .pc`); if (src) src.style.opacity = ".25";
      }
      this.placeGhost(e);
      if (this.drag.moved) {
        const sq = this.sqFromEvent(e);
        if (sq !== this.hov) {
          const old = this.el.querySelector(".sq.hov"); if (old) old.classList.remove("hov");
          const c = sq >= 0 ? this.el.querySelector(`[data-sq="${sq}"]`) : null; if (c) c.classList.add("hov");
          this.hov = sq;
        }
      }
    }
    up(e) {
      if (e.button === 2 && this.rfrom != null) {
        const from = this.rfrom, to = this.sqFromEvent(e); this.rfrom = null;
        if (to < 0) return;
        if (to === from) { if (this.ua.marks.has(to)) this.ua.marks.delete(to); else this.ua.marks.add(to); }
        else { const i = this.ua.arrows.findIndex((a) => a[0] === from && a[1] === to); if (i >= 0) this.ua.arrows.splice(i, 1); else this.ua.arrows.push([from, to]); }
        this.render(); return;
      }
      if (!this.drag) return;
      const d = this.drag; this.drag = null; d.ghost.remove(); this.hov = -1;
      try { this.el.releasePointerCapture(d.id); } catch (err) { /* already released */ }
      const to = this.sqFromEvent(e);
      if (d.moved && to >= 0 && to !== d.from) { this.dragged = true; this.tryMove(d.from, to); this.dragged = false; }
      else this.render();
    }
    key(e) {
      if (this.nav && !this.kb) { const d = NAV_KEYS[e.key]; if (d) { e.preventDefault(); this.step(d); return; } }
      if (!this.interactive) return;
      const dir = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (dir) {
        e.preventDefault();
        const s = this.orient === "w" ? 1 : -1;
        const f = clamp((this.focus & 7) + dir[0] * s, 0, 7), r = clamp((this.focus >> 3) + dir[1] * s, 0, 7);
        this.focus = r * 8 + f; this.render();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (this.sel >= 0 && this.focus !== this.sel && !this.own(this.focus)) this.tryMove(this.sel, this.focus);
        else if (this.own(this.focus)) { this.sel = this.focus; this.render(); }
      } else if (e.key === "Escape") { this.sel = -1; this.render(); }
    }
    tryMove(from, to) {
      const cands = this.board.moves().filter((m) => m[0] === from && m[1] === to);
      this.sel = -1;
      if (!cands.length) { this.render(); return; }
      if (cands.length > 1) { this.promo(cands); return; }
      this.onMove(cands[0]);
    }
    promo(cands) {
      const box = $("#promo"); const white = this.board.white;
      box.innerHTML = "<p>Promote to</p>" + ["q", "r", "b", "n"].map((p) => `<button data-p="${p}" aria-label="${RVW.PIECE[p]}">${pcHtml(white ? p.toUpperCase() : p)}</button>`).join("");
      box.hidden = false;
      box.onclick = (e) => { const bt = e.target.closest("button"); if (!bt) return; box.hidden = true; this.onMove(cands.find((m) => m[2] === bt.dataset.p)); };
    }
    flash(kind) { this.el.classList.remove("ok", "no"); void this.el.offsetWidth; this.el.classList.add(kind); if (kind === "ok") requestAnimationFrame(() => spark(this.el)); }
  }

  /* ------------------------------------------------------------ practice sessions */
  let S = null;            // current session
  let BV = null;           // board view on the practice screen

  function startSession(kind, ids, title) {
    S = { kind, queue: ids.slice(), i: 0, retry: [], done: 0, ok: 0, title, shown: new Set(), missed: new Set(), tries: {}, start: 0, hints: 0, wrong: 0, current: null, finished: false };
    go("practice");
    nextCard();
  }
  function startDaily() {
    const due = dueIds(), fresh = newIds(null, newLeft());
    if (!due.length && !fresh.length) { toast(enabledCourses().length ? "Nothing due. Come back tomorrow, or learn a new line from Openings." : "Add a course to your daily practice first."); go(enabledCourses().length ? "today" : "courses"); return; }
    startSession("daily", due.concat(fresh), "Today's practice");
  }
  function startCourse(courseId, onlyNew) {
    const cc = byId.get(courseId);
    if (!state.enabled[courseId]) { state.enabled[courseId] = true; touch(); }
    const due = dueIds([cc]), fresh = newIds([cc], Math.max(onlyNew ? 5 : 0, newLeft()) || 5);
    const ids = onlyNew ? fresh : due.concat(fresh);
    if (!ids.length) { toast("Nothing to practise in this course right now. Try drilling a line."); return; }
    startSession("course", ids, cc.course.name);
  }

  function nextCard() {
    if (S.i >= S.queue.length && S.retry.length) { S.queue.push(...S.retry); S.retry = []; }
    if (S.i >= S.queue.length) return finishSession();
    const id = S.queue[S.i++];
    const ci = cardInfo(id);
    if (!ci) return nextCard();
    S.current = ci; S.hints = 0; S.wrong = 0; S.start = performance.now(); S.fb = null;
    const b = new E.Board();
    let last = null;
    const hist = [{ b: b.copy() }];
    for (const mv of ci.before) { const m = b.parse(mv.san); last = [m[0], m[1]]; b.push(m); hist.push({ b: b.copy(), last }); }
    S.board = b; BV.histReset(hist);
    S.answer = b.parse(ci.move.san);
    const fresh = !cs(id) && !S.shown.has(id) && !ci.cc.course.quizFirst;
    S.mode = fresh ? "learn" : "quiz";
    BV.interactive = true;
    BV.set(b, ci.side, last, fresh ? { arrow: [S.answer[0], S.answer[1]] } : {});
    if (ci.before.length) BV.playIn(380);
    renderPractice();
  }

  function onBoardMove(m) {
    if (!S || S.finished) return;
    if (S.kind === "line") return lineMove(m);
    const ci = S.current, id = ci.id;
    const correct = (m[0] === S.answer[0] && m[1] === S.answer[1] && m[2] === S.answer[2]) ||
      !!(ci.L.alt && ci.ply === ci.L.moves.length - 1 && ci.L.alt.includes(E.uci(m)));
    if (S.mode === "learn") {
      if (!correct) { BV.flash("no"); BV.set(S.board, ci.side, BV.last, { arrow: [S.answer[0], S.answer[1]] }); feedback(`Play the arrow move (${E.numbered([ci.move.san], ci.ply)}) to lock it in.`, "info", ci.move.comment); return; }
      S.shown.add(id); dayRec().nw++; touch();
      S.retry.push(id);
      showMoveMade(m, "ok");
      feedback("Got it. It will come back as a quiz at the end of this session.", "ok", ci.move.comment);
      afterAnswer();
      return;
    }
    if (correct) {
      const secs = (performance.now() - S.start) / 1000;
      let q = S.wrong || S.hints ? 3 : secs < 8 ? 5 : 4;
      if (S.missed.has(id)) q = 3;
      if (!cs(id)) dayRec().nw++;
      schedule(id, q);
      const d = dayRec(); d.done++; d.ok++; S.done++; S.ok++; touch();
      showMoveMade(m, "ok");
      feedback(q === 5 ? "Correct, and quick!" : "Correct!", "ok", ci.move.comment);
      afterAnswer();
    } else {
      S.wrong++;
      BV.flash("no");
      const b2 = S.board.copy(); let san = "";
      try { san = b2.san(m); } catch (e) { /* ignore */ }
      if (S.wrong >= 2) return reveal(`Not quite: you played ${san}.`);
      BV.set(S.board, ci.side, BV.last, {});
      feedback(`${san} isn't the move in this line. One more try.`, "no");
    }
  }
  function reveal(msg) {
    const ci = S.current, id = ci.id;
    schedule(id, 1); S.missed.add(id);
    S.tries[id] = (S.tries[id] || 0) + 1;
    if (S.tries[id] < 3) S.retry.push(id);
    const d = dayRec(); d.done++; S.done++; touch();
    BV.set(S.board, ci.side, BV.last, { arrow: [S.answer[0], S.answer[1]], marks: { [S.answer[0]]: "hint" } });
    BV.interactive = false;
    feedback(`${msg} The move is ${E.numbered([ci.move.san], ci.ply)}. You'll see it again soon.`, "no", ci.move.comment);
    afterAnswer(true);
  }
  function showMoveMade(m, kind) {
    const b = S.board.copy(); moveSound(b, m); b.push(m); BV.rec(b, [m[0], m[1]]);
    BV.interactive = false;
    BV.set(b, S.current.side, [m[0], m[1]], { anim: !BV.dragged });
    BV.flash(kind);
  }
  function afterAnswer(forceButton) {
    renderPractice();
    const nb = $("#next");
    nb.hidden = false; nb.focus({ preventScroll: true });
    if (state.settings.autoNext && !forceButton && S.mode !== "learn") {
      clearTimeout(S.auto); S.auto = setTimeout(() => { if (!nb.hidden) nb.click(); }, 1100);
    }
  }
  function hint() {
    if (!S || !S.current || !BV.interactive) return;
    S.hints++;
    const p = S.board.b[S.answer[0]].toLowerCase();
    const names = { p: "a pawn", n: "a knight", b: "a bishop", r: "a rook", q: "the queen", k: "the king" };
    if (S.hints === 1) feedback(`Hint: move ${names[p]}.`, "info");
    else { BV.set(S.board, S.current.side, BV.last, { marks: { [S.answer[0]]: "hint" } }); feedback(`Hint: the piece on ${E.sqName(S.answer[0])} moves.`, "info"); }
  }
  function finishSession() {
    S.finished = true; BV.interactive = false;
    renderPractice();
  }

  /* line drill: play a whole line, the computer plays the other side */
  function startLine(courseId, li) {
    const cc = byId.get(courseId), L = cc.lines[li];
    S = { kind: "line", cc, L, li, ply: 0, ok: 0, done: 0, wrong: 0, title: `${cc.course.name}: ${L.name}`, finished: false, mistakes: [] };
    S.board = new E.Board();
    go("practice");
    BV.histReset([{ b: S.board }]);
    BV.set(S.board, L.side, null, {});
    lineStep();
  }
  function lineStep() {
    const L = S.L;
    clearTimeout(S.auto);
    if (S.ply >= L.moves.length) { S.finished = true; BV.interactive = false; const d = dayRec(); d.done += S.done; d.ok += S.ok; touch(); renderPractice(); return; }
    const mine = (S.ply % 2 === 0) === (L.side === "w");
    if (!mine || S.ply < L.start) {
      BV.interactive = false; renderPractice();
      S.auto = setTimeout(() => { const m = S.board.parse(L.moves[S.ply].san); const fast = S.ply < L.start; if (!fast) moveSound(S.board, m); S.board.push(m); S.ply++; BV.rec(S.board, [m[0], m[1]]); BV.set(S.board, L.side, [m[0], m[1]], { anim: !fast }); lineStep(); }, S.ply < L.start ? 250 : 550);
      return;
    }
    S.answer = S.board.parse(L.moves[S.ply].san); S.wrong = 0;
    BV.interactive = true; if (S.fb && S.fb.kind !== "ok" && S.fb.kind !== "no") S.fb = null; renderPractice();
  }
  function lineMove(m) {
    const ok = m[0] === S.answer[0] && m[1] === S.answer[1] && m[2] === S.answer[2];
    const mv = S.L.moves[S.ply];
    if (ok || S.wrong >= 1) {
      if (ok && !S.wrong) S.ok++;
      if (!ok) S.mistakes.push(E.numbered([mv.san], S.ply));
      S.done++;
      moveSound(S.board, S.answer); S.board.push(S.answer); S.ply++; BV.rec(S.board, [S.answer[0], S.answer[1]]);
      BV.set(S.board, S.L.side, [S.answer[0], S.answer[1]], ok ? { anim: !BV.dragged } : { arrow: [S.answer[0], S.answer[1]], anim: true });
      BV.flash(ok ? "ok" : "no");
      feedback(ok ? "Correct." : `The line plays ${E.numbered([mv.san], S.ply - 1)}.`, ok ? "ok" : "no", mv.comment);
      BV.interactive = false;
      S.auto = setTimeout(lineStep, ok ? 500 : 1400);
    } else {
      S.wrong++; BV.flash("no"); BV.set(S.board, S.L.side, BV.last, {});
      feedback("Not this one. One more try.", "no");
    }
  }

  /* ------------------------------------------------------------ AI coach (optional) */
  let SAMPLE = null;
  async function explain() {
    if (!SAMPLE || !S || !S.current) return;
    const ci = S.current, out = $("#coach-out");
    const b = new E.Board(); for (const mv of ci.before) b.push(b.parse(mv.san));
    const prompt = `You are a friendly chess coach for club players. Position (FEN): ${b.fen()}. Moves so far: ${E.numbered(ci.before.map((m) => m.san)) || "(start)"}. ` +
      `The opening course "${ci.cc.course.name}" (line "${ci.L.name}") recommends ${ci.move.san} for ${ci.side === "w" ? "White" : "Black"}. ` +
      `In 2-4 short plain-English sentences, explain the idea behind ${ci.move.san} and one thing to watch out for next. Mention at most 3 concrete moves. No headings, no lists.`;
    out.hidden = false; out.textContent = "Thinking...";
    try {
      await SAMPLE(prompt, { modelTier: "quick", onText: (t) => { out.textContent = t.text; } });
    } catch (e) {
      out.textContent = e && e.code === "rate_limited" ? "The coach is busy - try again in a minute." : "The coach isn't available right now.";
      if (e && e.code === "not_granted") { SAMPLE = null; $("#explain").hidden = true; }
    }
  }

  /* ------------------------------------------------------------ name-that-opening quiz */
  function quizSet() {
    const n = TODAY(); let seed = (n * 9301 + 49297) % 233280;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const idx = nameIndex(), pool = [], fams = new Set();
    COURSES.filter((cc) => !cc.course.custom && cc.course.id !== "traps" && cc.course.id !== "refute").forEach((cc) => cc.lines.forEach((L) => {
      const b = new E.Board(); let named = null, at = 0;
      L.moves.forEach((mv, i) => { b.push(b.parse(mv.san)); const hit = idx.get(b.epd()); if (hit && !GENERIC.test(familyOf(hit.name))) { named = hit; at = i + 1; } });
      if (named && L.moves.length >= 6) { const fam = familyOf(named.name); fams.add(fam); pool.push({ L, fam, first: L.moves[0].san, depth: Math.max(at, Math.min(L.moves.length, at + 4)) }); }
    }));
    const famList = Array.from(fams);
    const qs = [], used = new Set();
    let guard = 0;
    while (qs.length < 5 && guard++ < 500 && pool.length) {
      const pick = pool[Math.floor(rnd() * pool.length)];
      if (used.has(pick.fam)) continue;
      used.add(pick.fam);
      const names = new Set([pick.fam]);
      const same = Array.from(new Set(pool.filter((x) => x.first === pick.first && x.fam !== pick.fam).map((x) => x.fam)));
      let g2 = 0;
      while (names.size < Math.min(4, famList.length) && g2++ < 200) {
        const src = same.length && g2 < 60 ? same : famList;
        names.add(src[Math.floor(rnd() * src.length)]);
      }
      qs.push({ moves: pick.L.moves.slice(0, pick.depth), answer: pick.fam, opts: Array.from(names).sort(() => rnd() - 0.5), side: "w" });
    }
    return qs;
  }

  /* ------------------------------------------------------------ PGN import + personal analysis */
  function speedOf(h) {
    const ev = (h.Event || "").toLowerCase();
    for (const s of ["bullet", "blitz", "rapid", "classical", "correspondence", "daily"]) if (ev.includes(s)) return s === "correspondence" ? "daily" : s;
    const tc = h.TimeControl || "";
    if (!tc || tc === "-" || tc.includes("/")) return "daily";
    const [base, inc] = tc.split("+").map(Number);
    const est = (base || 0) + 40 * (inc || 0);
    return est < 180 ? "bullet" : est < 480 ? "blitz" : est < 1500 ? "rapid" : "classical";
  }
  function openingName(h) {
    if (h.Opening && h.Opening !== "?") return h.Opening;
    if (h.ECOUrl) {
      const slug = decodeURIComponent(h.ECOUrl.split("/").pop() || "");
      const words = slug.replace(/-/g, " ").replace(/\s\d.*$/, "").trim();
      if (words) return words.replace(/\bDefense\b/, "Defense").replace(/\s+/g, " ");
    }
    return h.ECO ? `ECO ${h.ECO}` : "Unknown";
  }
  let NAME_INDEX = null;
  function nameIndex() {
    if (NAME_INDEX) return NAME_INDEX;
    NAME_INDEX = new Map();
    for (const [eco, name, pgn] of (window.OPENING_NAMES || [])) {
      try { const b = new E.Board(); const mv = E.parseMovetext(pgn); mv.forEach((m) => b.push(b.parse(m.san))); const k = b.epd(); if (!NAME_INDEX.has(k)) NAME_INDEX.set(k, { eco, name, ply: mv.length }); } catch (e) { /* skip */ }
    }
    return NAME_INDEX;
  }
  const GENERIC = /^(King's Pawn Game|Queen's Pawn Game|Indian Defense|King's Knight Opening)$/;
  function familyOf(name) { return String(name || "Unknown").split(":")[0].trim(); }
  function slugFamily(h) {
    if (!h.ECOUrl) return null;
    const words = decodeURIComponent(h.ECOUrl.split("/").pop() || "").replace(/-/g, " ").replace(/\s\d.*$/, "").trim().split(/\s+/);
    const out = [];
    for (const w of words) { out.push(w); if (/^(Defense|Defence|Game|Opening|Gambit|Attack|System|Countergambit)$/i.test(w)) break; }
    return out.join(" ").replace(/^Caro Kann/, "Caro-Kann").replace(/^Kings /, "King's ").replace(/^Queens /, "Queen's ") || null;
  }
  const expected = (r, o) => 1 / (1 + Math.pow(10, (o - r) / 400));
  function perf() { return { n: 0, w: 0, d: 0, l: 0, pts: 0, exp: 0 }; }
  function addPerf(p, g) {
    p.n++; if (g.res === "W") { p.w++; p.pts++; } else if (g.res === "D") { p.d++; p.pts += 0.5; } else p.l++;
    p.exp += g.r && g.or ? expected(g.r, g.or) : 0.5;
  }
  const score = (p) => p.n ? 100 * p.pts / p.n : 0;
  const winRate = (p) => p.n ? 100 * p.w / p.n : 0;
  const vsRating = (p) => p.n ? 100 * (p.pts - p.exp) / p.n : 0;

  function analyzeGames(text, wanted, progress) {
    return new Promise((resolve) => {
      const seen = new Set();
      const raw = E.splitPgn(text).filter((g) => { const h = g.headers || {}, k = [h.Link || h.Site || "", h.UTCDate || h.Date || "", h.UTCTime || h.EndTime || "", h.White || "", h.Black || "", h.Result || "", (g.movetext || "").replace(/\s+/g, " ").trim().slice(0, 400)].join("|"); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6000);
      const names = new Map();
      for (const g of raw) for (const k of ["White", "Black"]) { const n = (g.headers[k] || "").trim(); if (n) names.set(n.toLowerCase(), (names.get(n.toLowerCase()) || 0) + 1); }
      let user = (wanted || "").trim().toLowerCase();
      if (!user) user = [...names.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
      const games = [];
      let i = 0;
      const step = () => {
        const end = Math.min(raw.length, i + 150);
        for (; i < end; i++) {
          const { headers: h, movetext } = raw[i];
          if ((h.Variant && !/standard/i.test(h.Variant)) || h.SetUp === "1" || h.FEN) continue;
          const color = (h.White || "").toLowerCase() === user ? "w" : (h.Black || "").toLowerCase() === user ? "b" : null;
          if (!color) continue;
          const result = h.Result;
          if (!["1-0", "0-1", "1/2-1/2"].includes(result)) continue;
          const res = result === "1/2-1/2" ? "D" : ((result === "1-0") === (color === "w") ? "W" : "L");
          const sans = [], epds = [], mat = [];
          const b = new E.Board();
          const mt = E.parseMovetext(movetext);
          let checks = 0, castle = 0, caps = 0, ok = true;
          for (let k = 0; k < mt.length; k++) {
            let m;
            const mine = (k % 2 === 0) === (color === "w");
            if (k < 24) {
              try { m = b.parse(mt[k].san); } catch (e) { ok = false; break; }
              const san = b.san(m);
              sans.push(san); b.push(m); epds.push(b.epd());
              mat.push(b.material(color === "w") - b.material(color !== "w"));
            } else sans.push(mt[k].san);
            const s = mt[k].san;
            if (mine) { if (/[+#]/.test(s)) checks++; if (s.includes("x")) caps++; if (/^O-O/.test(s) && !castle) castle = k + 1; }
          }
          if (!ok || sans.length < 2) continue;
          const tag = (h.Termination || "").toLowerCase();
          const how = /time/.test(tag) ? "time" : /mate|checkmate/.test(tag) || /#$/.test(sans[sans.length - 1]) ? "checkmate" : /resign/.test(tag) ? "resignation" : /abandon/.test(tag) ? "abandoned" : res === "D" ? "draw" : "other";
          const idx = nameIndex(); let named = null;
          epds.forEach((k) => { const hit = idx.get(k); if (hit) named = hit; });
          let op = named && !GENERIC.test(familyOf(named.name)) ? named.name : null;
          if (!op) op = h.Opening && h.Opening !== "?" ? h.Opening : (slugFamily(h) || (named ? named.name : openingName(h)));
          const clk = mt.some((x) => x.clk != null) ? mt.map((x) => (x.clk != null ? Math.round(x.clk) : null)) : null;
          games.push({ color, res, how, sans, epds, mat, checks, caps, castle, plies: mt.length, r: +h[color === "w" ? "WhiteElo" : "BlackElo"] || 0,
            or: +h[color === "w" ? "BlackElo" : "WhiteElo"] || 0, op, speed: speedOf(h), date: h.UTCDate || h.Date || "",
            white: h.White || "White", black: h.Black || "Black", result, clk, tc: h.TimeControl || "", time: h.UTCTime || h.EndTime || "",
            link: /^https:\/\//.test(h.Link || "") ? h.Link : /^https:\/\//.test(h.Site || "") ? h.Site : "" });
        }
        if (progress) progress(i / Math.max(1, raw.length));
        if (i < raw.length) setTimeout(step, 0); else resolve({ user, games, total: raw.length, names: [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) });
      };
      step();
    });
  }

  function buildReport(an) {
    const g = an.games;
    const all = perf(), w = perf(), bl = perf(), speeds = {};
    g.forEach((x) => { addPerf(all, x); addPerf(x.color === "w" ? w : bl, x); addPerf(speeds[x.speed] = speeds[x.speed] || perf(), x); });
    const fam = familyOf;
    const groups = { w: new Map(), e4: new Map(), d4: new Map(), other: new Map() };
    g.forEach((x) => {
      const key = x.color === "w" ? "w" : x.sans[0] === "e4" ? "e4" : x.sans[0] === "d4" ? "d4" : "other";
      const m = groups[key]; const nm = fam(x.op);
      if (!m.has(nm)) m.set(nm, perf()); addPerf(m.get(nm), x);
    });
    // trouble replies (opponent's move after which you score badly)
    const trouble = [];
    for (const color of ["w", "b"]) {
      const gs = g.filter((x) => x.color === color), base = perf(); gs.forEach((x) => addPerf(base, x));
      const nodes = new Map();
      gs.forEach((x) => { for (let k = 1; k <= Math.min(12, x.sans.length); k++) { const key = x.sans.slice(0, k).join(" "); if (!nodes.has(key)) nodes.set(key, perf()); addPerf(nodes.get(key), x); } });
      for (const [key, p] of nodes) {
        const k = key.split(" ").length, oppLast = color === "w" ? k % 2 === 0 : k % 2 === 1;
        if (!oppLast || p.n < 5) continue;
        if (vsRating(p) <= vsRating(base) - 12 && score(p) <= 42) trouble.push({ color, key, p, diff: vsRating(p) - vsRating(base) });
      }
    }
    trouble.sort((a, b) => a.diff - b.diff);
    const shown = [];
    for (const t of trouble) { if (shown.some((s) => t.key.startsWith(s.key + " ") && s.color === t.color)) continue; shown.push(t); if (shown.length >= 6) break; }
    // which built-in courses match your games: positions where the course wants YOUR move
    const START_EPD = new E.Board().epd();
    const matches = [];
    for (const cc of COURSES) {
      if (cc.course.custom) continue;
      const keys = new Set();
      cc.lines.forEach((L) => { const bb = new E.Board(); L.moves.forEach((mv, i) => { if ((i % 2 === 0) === (L.side === "w") && i >= L.start) keys.add(L.side + bb.epd()); bb.push(bb.parse(mv.san)); }); });
      let hit = 0;
      g.forEach((x) => {
        for (let k = 0; k < x.epds.length; k++) {
          if ((k % 2 === 0) !== (x.color === "w") || k < 3) continue;
          if (keys.has(x.color + (k === 0 ? START_EPD : x.epds[k - 1]))) { hit++; break; }
        }
      });
      if (hit >= 3) matches.push({ cc, games: hit });
    }
    matches.sort((a, b) => b.games - a.games);
    // style (light version of the Python profile)
    const n = g.length || 1;
    const wins = g.filter((x) => x.res === "W"), losses = g.filter((x) => x.res === "L");
    const gamb = g.filter((x) => /gambit/i.test(x.op.replace(/queen'?s gambit/ig, "")) && x.mat.slice(4, 14).some((v) => v <= -1)).length;
    const st = {
      checks: g.reduce((a, x) => a + x.checks, 0) / n,
      castleEarly: 100 * g.filter((x) => x.castle && x.castle <= 20).length / n,
      gambits: 100 * gamb / n,
      fastWins: 100 * wins.filter((x) => x.plies <= 60).length / Math.max(1, wins.length),
      timeLosses: 100 * losses.filter((x) => x.how === "time").length / Math.max(1, losses.length),
      draws: 100 * g.filter((x) => x.res === "D").length / n,
      avgMoves: g.reduce((a, x) => a + x.plies, 0) / n / 2,
    };
    const attack = clamp(0.35 * clamp((st.checks - 1.5) / 5 * 100, 0, 100) + 0.3 * clamp(st.gambits / 12 * 100, 0, 100) + 0.35 * clamp((st.fastWins - 15) / 45 * 100, 0, 100), 0, 100);
    const solid = clamp(0.6 * clamp((st.castleEarly - 25) / 55 * 100, 0, 100) + 0.4 * clamp(st.draws / 12 * 100, 0, 100), 0, 100);
    const arche = st.gambits >= 7 ? "Gambiteer" : st.timeLosses >= 30 ? "Clock fighter" : attack >= 62 ? "Attacker" : solid >= 62 && attack < 50 ? "Solid builder" : "All-rounder";
    return { all, w, bl, speeds, groups, trouble: shown, matches, st, attack, solid, arche };
  }

  function repertoireCourse(an, minVisits) {
    // walk your own games: your most common move where you've been 3+ times, opponents' replies seen 3+ times
    const color = { w: [], b: [] };
    const tree = { w: new Map(), b: new Map() };
    an.games.forEach((x) => { const t = tree[x.color]; for (let k = 0; k < Math.min(16, x.sans.length); k++) { const key = x.sans.slice(0, k).join(" "); if (!t.has(key)) t.set(key, new Map()); const nx = t.get(key); nx.set(x.sans[k], (nx.get(x.sans[k]) || 0) + 1); } });
    const lines = [];
    for (const side of ["w", "b"]) {
      const t = tree[side];
      const walk = (seq, depth) => {
        const nx = t.get(seq.join(" "));
        if (!nx || depth > 16) { if (seq.length > (side === "w" ? 1 : 2)) lines.push({ side, seq }); return; }
        const total = [...nx.values()].reduce((a, b) => a + b, 0);
        const mine = (seq.length % 2 === 0) === (side === "w");
        if (mine) {
          const [best, cnt] = [...nx.entries()].sort((a, b) => b[1] - a[1])[0];
          if (cnt < minVisits) { if (seq.length > (side === "w" ? 1 : 2)) lines.push({ side, seq }); return; }
          walk(seq.concat(best), depth + 1);
        } else {
          const replies = [...nx.entries()].filter(([, c]) => c >= minVisits && c >= 0.12 * total).sort((a, b) => b[1] - a[1]).slice(0, 3);
          if (!replies.length) { if (seq.length > (side === "w" ? 1 : 2)) lines.push({ side, seq }); return; }
          replies.forEach(([mv]) => walk(seq.concat(mv), depth + 1));
        }
      };
      walk([], 0);
    }
    if (!lines.length) return null;
    const id = "my-" + hash(an.user.toLowerCase());
    return {
      id, custom: true, mine: true, name: `My repertoire (${an.user})`, side: "w", kind: "repertoire", level: "Personal", tags: ["your games"],
      blurb: `Your own most-played lines from ${an.games.length} games, so your usual moves become automatic.`,
      lines: lines.slice(0, 80).map((L, i) => ({ name: `${L.side === "w" ? "White" : "Black"}: ${E.numbered(L.seq.slice(0, 6))}${L.seq.length > 6 ? " ..." : ""}`, side: L.side, pgn: E.numbered(L.seq) }))
    };
  }

  function scoutCourses(data) {
    const out = [];
    (data.decks || []).forEach((d, di) => {
      const lines = (d.cards || []).slice(0, 150).map((c) => {
        const seq = (c.line || []).concat([c.answer]);
        return { name: c.note ? c.note.slice(0, 80) : E.numbered(seq.slice(-3), seq.length - 3), side: c.color || d.color || "w", pgn: E.numbered(seq), start: (c.line || []).length };
      }).filter((L) => { try { const b = new E.Board(); E.parseMovetext(L.pgn).forEach((m) => b.push(b.parse(m.san))); return true; } catch (e) { return false; } });
      if (lines.length) out.push({ id: "scout-" + hash((d.name || "deck") + di + lines.length), custom: true, name: d.name || "Chess Scout deck", side: lines[0].side, kind: "pack", level: "Personal", tags: ["chess scout"], blurb: "Imported from Chess Scout (scoutv8.py).", lines });
    });
    return out;
  }

  /* ------------------------------------------------------------ game review (Stockfish in a web worker) */
  const RVW = window.Review;
  const REV_KEY = "opening-gym-reviews-v1", PGN_KEY = "opening-gym-pgn-v1";
  const NOTABLE = ["brilliant", "great", "miss", "mistake", "blunder"];
  const SHOWN_ICONS = new Set(["brilliant", "great", "book", "inaccuracy", "mistake", "miss", "blunder"]);
  let REV = { v: 1, list: [] };   // reviewed games, newest first
  let RV = null;                 // the game on the review screen
  let JOB = null;                // running engine job
  let POOL = null, PROBE = null, RB = null;
  let rvFilter = "blunder";

  // big data (reviews, imported games) lives in IndexedDB; localStorage only as a fallback
  const IDB = {
    p: null,
    open() {
      if (this.p) return this.p;
      this.p = new Promise((res) => {
        try {
          const r = indexedDB.open("opening-gym", 1);
          r.onupgradeneeded = () => r.result.createObjectStore("kv");
          r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
        } catch (e) { res(null); }
      });
      return this.p;
    },
    async get(k) {
      const db = await this.open();
      if (!db) { try { return JSON.parse(localStorage.getItem("og-" + k) || "null"); } catch (e) { return null; } }
      return new Promise((res) => { try { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result == null ? null : q.result); q.onerror = () => res(null); } catch (e) { res(null); } });
    },
    async del(k) {
      const db = await this.open();
      if (!db) { try { localStorage.removeItem("og-" + k); } catch (e) { /* ok */ } return; }
      try { db.transaction("kv", "readwrite").objectStore("kv").delete(k); } catch (e) { /* ok */ }
    },
    async set(k, v) {
      const db = await this.open();
      if (!db) { try { localStorage.setItem("og-" + k, JSON.stringify(v)); } catch (e) { /* full */ } return false; }
      return new Promise((res) => { try { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (e) { res(false); } });
    },
  };
  let REV_T = null;
  function saveReviews(now) {
    REV.list.sort((a, b) => b.when - a.when);
    REV.list = REV.list.slice(0, 5000);
    REV.list.forEach((g) => { if (g.ev) { IDB.set("ev:" + g.id, g.ev); delete g.ev; g.hasEv = true; } });
    clearTimeout(REV_T);
    if (now) IDB.set("reviews", REV); else REV_T = setTimeout(() => { REV_T = null; IDB.set("reviews", REV); }, 900);
    if (store.revRef) { clearTimeout(store.revTimer); store.revTimer = setTimeout(flushReviews, 2500); }
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && REV_T) saveReviews(true); });
  async function loadReviews() {
    let r = await IDB.get("reviews");
    if (!r) {
      try { r = JSON.parse(localStorage.getItem(REV_KEY) || "null"); } catch (e) { r = null; }
      if (r) { await IDB.set("reviews", r); try { localStorage.removeItem(REV_KEY); } catch (e) { /* ok */ } }
    }
    if (r && Array.isArray(r.list)) { const extra = REV.list.filter((g) => !r.list.some((x) => x.id === g.id)); REV = r; if (extra.length) REV.list.push(...extra); }
  }
  const stripEv = (g) => { const c = Object.assign({}, g); delete c.ev; return c; };
  async function flushReviews() {
    if (!store.revRef) return;
    try { await store.revRef.set({ v: 1, list: REV.list.slice(0, 150).map(stripEv) }); } catch (e) { /* stays in this browser */ }
  }
  async function connectReviews(db, uid) {
    await BIG;
    try {
      const ref = db.doc("data/users/" + uid + "/reviews");
      const snap = await Promise.race([ref.get(), new Promise((_, rej) => setTimeout(() => rej({ code: "timeout" }), 10000))]);
      store.revRef = ref;
      const remote = snap && snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null;
      let added = 0;
      for (const g of (remote && Array.isArray(remote.list) ? remote.list : [])) if (g && g.id && !REV.list.some((x) => x.id === g.id)) { REV.list.push(g); added++; }
      if (added) { saveReviews(); syncMistakes(); if (route === "games") renderGames(); }
      else if (REV.list.length) flushReviews();
    } catch (e) { store.revRef = null; }
  }

  // Stockfish.js 10 (npm "stockfish") runs in a web worker, loaded from a public CDN; a second CDN is the fallback
  // Stockfish 18 (NNUE "lite", WebAssembly, one thread) where the browser can run it; Stockfish 10 (asm.js) otherwise.
  // Workers come from a blob that loads the engine from jsDelivr; the WebAssembly file's address rides in the URL fragment.
  const SF18 = "https://unpkg.com/stockfish@18.0.8/bin/stockfish-18-lite-single";   // jsDelivr refuses this package (over its 150 MB limit)
  const ENGINE_URLS = [
    { js: SF18 + ".js", wasm: SF18 + ".wasm", name: "Stockfish 18", ok: () => typeof WebAssembly === "object" && typeof ReadableStream === "function" && !(state.settings && state.settings.oldEngine) },
    { js: "https://cdn.jsdelivr.net/npm/stockfish@10.0.2/src/stockfish.asm.js", name: "Stockfish 10" },
    { js: "https://unpkg.com/stockfish@10.0.2/src/stockfish.asm.js", name: "Stockfish 10" },
  ];
  let ENGINE_NAME = "Stockfish";
  function makeWorker() {
    let w = null, cb = null, ecb = null, queue = [], early = [], heard = false, dead = false, i = -1, name = "";
    const fail = () => { if (ecb) ecb(new Error("The analysis engine couldn't load. Check your internet connection and try again.")); };
    const next = () => {
      if (dead) return;
      const old = w; w = null; queue = early.slice();
      try { if (old) old.terminate(); } catch (e) { /* gone */ }
      do { i++; } while (i < ENGINE_URLS.length && ENGINE_URLS[i].ok && !ENGINE_URLS[i].ok());
      if (i >= ENGINE_URLS.length) { fail(); return; }
      const src = ENGINE_URLS[i];
      let nw;
      try { nw = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(src.js)});`], { type: "text/javascript" })) + (src.wasm ? "#" + encodeURIComponent(src.wasm) : "")); }
      catch (e) { next(); return; }
      w = nw;
      // a WebAssembly build can fail after its script loads (download or compile): fall back if it never answers
      const guard = src.wasm ? setTimeout(() => { if (!heard && w === nw) next(); }, 40000) : 0;
      w.onmessage = (e) => { if (!heard) { heard = true; clearTimeout(guard); ENGINE_NAME = name = src.name; } if (cb) cb(e.data); };
      w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (!heard) { clearTimeout(guard); next(); } else fail(); };
      const q = queue; queue = []; q.forEach((c) => w.postMessage(c));
    };
    next();
    return {
      post: (c) => { if (!heard) early.push(c); if (w) w.postMessage(c); else queue.push(c); },
      listen: (f) => { cb = f; },
      onError: (f) => { ecb = f; },
      terminate: () => { dead = true; try { if (w) w.terminate(); } catch (e) { /* gone */ } },
      name: () => name,
    };
  }
  // which engine actually checked a game (each worker may have had to fall back on its own)
  const poolEngine = () => { const e = POOL && POOL.engines[0]; return (e && e.a && e.a.name && e.a.name()) || ENGINE_NAME; };
  function pool() { if (!POOL) POOL = new RVW.Pool(makeWorker, clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3)); return POOL; }
  function probe() { if (!PROBE) PROBE = new RVW.Engine(makeWorker()); return PROBE; }
  function resetEngines() { try { if (POOL) POOL.quit(); } catch (e) { /* gone */ } POOL = null; }
  function cancelJob() { if (!JOB) return; JOB = null; if (POOL) POOL.cancel(); if (RV && RV.running) RV.running = false; }
  const strength = () => (RVW.STRENGTH[state.settings.reviewStrength] ? state.settings.reviewStrength : "standard");

  let BOOK = null;
  function bookSet() {
    if (BOOK) return BOOK;
    BOOK = new Set();
    const add = (sans) => { const b = new E.Board(); for (const s of sans) { try { b.push(b.parse(s)); } catch (e) { return; } BOOK.add(b.epd()); } };
    for (const [, , pgn] of (window.OPENING_NAMES || [])) add(E.parseMovetext(pgn).map((m) => m.san));
    for (const c of (window.COURSES || [])) { if (c.id === "traps" || c.id === "refute") continue; for (const L of c.lines) add(E.parseMovetext(L.pgn.replace("|", " ")).map((m) => m.san)); }
    return BOOK;
  }
  function nameOf(rp) { const idx = nameIndex(); let hit = null; rp.pos.forEach((p) => { const h = idx.get(p.epd); if (h) hit = h; }); return hit ? hit.name : ""; }
  const gameId = (m) => "g" + hash([m.white, m.black, m.date, m.time || "", m.sans.join(" ")].join("|"));
  const sideName = (c) => (c === "w" ? "White" : "Black");
  const moveNo = (k) => `${Math.floor(k / 2) + 1}${k % 2 ? "..." : "."}`;
  const fmtClock = (s) => (s == null ? "" : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

  function metaFromImport(g) {
    return { sans: g.sans, white: g.white, black: g.black, wr: g.color === "w" ? g.r : g.or, br: g.color === "w" ? g.or : g.r, result: g.result, date: g.date,
      time: g.time, speed: g.speed, opening: g.op, link: g.link, me: g.color, clk: g.clk, tc: g.tc, how: g.how };
  }
  function metasFromPgn(text, wanted) {
    const want = String(wanted || "").trim().toLowerCase(), out = [];
    for (const { headers: h, movetext } of E.splitPgn(text)) {
      if (h.FEN || h.SetUp === "1" || (h.Variant && !/standard/i.test(h.Variant))) continue;
      const mt = E.parseMovetext(movetext);
      if (mt.length < 2) continue;
      const me = want && (h.White || "").toLowerCase() === want ? "w" : want && (h.Black || "").toLowerCase() === want ? "b" : null;
      out.push({ sans: mt.map((x) => x.san), white: h.White || "White", black: h.Black || "Black", wr: +h.WhiteElo || 0, br: +h.BlackElo || 0,
        result: h.Result || "*", date: h.UTCDate || h.Date || "", time: h.UTCTime || "", speed: h.TimeControl || /bullet|blitz|rapid|classical|correspondence|daily/i.test(h.Event || "") ? speedOf(h) : "",
        opening: h.Opening || "", link: /^https:\/\//.test(h.Link || "") ? h.Link : /^https:\/\//.test(h.Site || "") ? h.Site : "", me,
        clk: mt.some((x) => x.clk != null) ? mt.map((x) => (x.clk != null ? Math.round(x.clk) : null)) : null, tc: h.TimeControl || "" });
    }
    return out;
  }
  function recentImported() {
    if (!lastAnalysis) return [];
    return lastAnalysis.an.games.map((g, i) => ({ g, i })).sort((a, b) => (b.g.date + b.g.time).localeCompare(a.g.date + a.g.time) || b.i - a.i).map((x) => x.g);
  }
  const findReview = (id) => REV.list.find((g) => g.id === id) || null;

  function openReview(meta, k) {
    const id = meta.id || gameId(meta), saved = findReview(id);
    const rp = RVW.replay(meta.sans);
    if (!rp.moves.length) { toast("Couldn't read the moves of that game."); return; }

    const m = Object.assign({}, saved ? stripEv(saved) : {}, meta, { id });
    if (saved && !meta.me && saved.me) m.me = saved.me;
    RV = { id, meta: m, rp, ev: null, rv: null, desc: [], ply: k != null ? clamp(k + 1, 0, rp.moves.length) : 0, flip: false, view: "move", retry: false, tab: k != null ? "moves" : "report" };
    const R = RV;
    if (saved && saved.ev && saved.ev.length === rp.moves.length) { R.ev = saved.ev; finishReview(R, false); }
    else if (saved && saved.hasEv) {
      R.loading = true;
      IDB.get("ev:" + id).then((ev) => {
        R.loading = false;
        if (RV !== R) return;
        if (ev && ev.length === rp.moves.length) { R.ev = ev; finishReview(R, false); } else startAnalysis(R);
        if (route === "review") renderReview();
      });
    }
    else startAnalysis(R);
    go("review");
  }
  async function startAnalysis(R) {
    if (JOB && JOB.kind === "review" && JOB.R === R) return;
    if (JOB && JOB.kind === "all") RESUME_ALL = true;
    if (JOB && JOB.kind === "opp") OPJ_RESUME = { id: JOB.oid, limit: JOB.limit };
    cancelJob();
    const job = JOB = { kind: "review", R };
    R.running = true; R.prog = 0; R.error = null; R.ev = null; R.rv = null; R.desc = [];
    jobUi();
    if (RV === R && route === "review") renderReview();
    try {
      const ev = await RVW.analyseGame(R.rp, pool(), strength(), (p) => { R.prog = p; if (RV === R) rvProgress(); jobUi(); });
      if (JOB === job) JOB = null;
      R.running = false;
      if (!ev) { if (RV === R && route === "review") renderReview(); return; }
      R.ev = ev; R.meta.str = strength(); R.meta.eng = poolEngine(); R.meta.vf = 1;
      finishReview(R, true);
      jobUi();
      if (RESUME_ALL) { RESUME_ALL = false; setTimeout(() => { if (!JOB) analyseAll({ resume: true, quiet: true }); }, 400); }
      else oppResume();
    } catch (e) {
      if (JOB === job) JOB = null;
      R.running = false; R.error = (e && e.message) || "The engine stopped.";
      resetEngines();
      if (RV === R && route === "review") renderReview();
    }
  }
  function finishReview(R, save) {
    R.rv = RVW.classify(R.rp, R.ev, (epd) => bookSet().has(epd));
    R.desc = []; R.phases = null;
    if (!R.meta.opening || /^(Unknown|ECO |\?)/.test(R.meta.opening)) R.meta.opening = nameOf(R.rp) || "";
    if (save) storeReview(R);
    if (RV === R && route === "review") renderReview();
  }
  function descOf(R, k) { return R.desc[k] || (R.desc[k] = RVW.describe(R.rp, R.ev, R.rv, k, R.meta.me || null)); }
  function storeReview(R) {
    const moments = momentsFor(R.rp, R.ev, R.rv, R.meta.me || null, (k) => descOf(R, k));
    moments.forEach((mo) => { mo.clk = R.meta.clk ? R.meta.clk[mo.k] : null; });
    const m = R.meta, old = findReview(R.id);
    const g = { id: R.id, when: old ? old.when : Date.now(), str: m.str, eng: m.eng || "", white: m.white, black: m.black, wr: m.wr || 0, br: m.br || 0, result: m.result || "*", date: m.date || "",
      time: m.time || "", speed: m.speed || "", opening: m.opening || "", link: m.link || "", me: m.me || null, tc: m.tc || "", clk: m.clk || null,
      sans: R.rp.moves.map((x) => x.san), acc: { w: R.rv.acc.w == null ? null : Math.round(R.rv.acc.w * 10) / 10, b: R.rv.acc.b == null ? null : Math.round(R.rv.acc.b * 10) / 10 },
      counts: R.rv.counts, moments, hasEv: true, how: m.how || "", ph: phaseAcc(R), sw: swingOf(R.rv, m.me || null), cv: CLS_V, vf: m.vf || (old && old.vf) || 0 };
    IDB.set("ev:" + R.id, R.ev);
    REV.list = REV.list.filter((x) => x.id !== R.id); REV.list.unshift(g);
    saveReviews(); syncMistakes();
  }

  // older versions kept blunders as a "My mistakes" course; puzzles replace it
  function syncMistakes() {
    PUZ_CACHE = null;
    if (!(state.custom || []).some((c) => c.id === "my-mistakes")) return;
    state.custom = state.custom.filter((c) => c.id !== "my-mistakes");
    for (const k of Object.keys(state.cards)) if (k.startsWith("my-mistakes|")) delete state.cards[k];
    delete state.enabled["my-mistakes"];
    touch(); rebuildCourses();
  }

  // review many games one after another, in the background; survives reloads
  const JOB_KEY = "opening-gym-job-v1";
  let HUB_T = 0, RESUME_ALL = false;
  function jobSaved() { try { return JSON.parse(localStorage.getItem(JOB_KEY) || "null"); } catch (e) { return null; } }
  function jobSave(o) { try { if (o) localStorage.setItem(JOB_KEY, JSON.stringify(o)); else localStorage.removeItem(JOB_KEY); } catch (e) { /* ok */ } }
  const unreviewed = () => recentImported().map(metaFromImport).filter((m) => !findReview(gameId(m)));
  // imported games graded by older rules whose engine numbers weren't kept, so only a new check can re-grade them;
  // with all, also the ones checked before key moves got their deeper second look (vf)
  const staleReviews = (all) => recentImported().map(metaFromImport).filter((m) => { const g = findReview(gameId(m)); return g && ((g.cv !== CLS_V && !g.ev && !g.hasEv) || (all && !g.vf)); });
  function askNotify() { try { if (!window.claude && "Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) { /* no notifications */ } }
  function notifyDone(text) {
    try { if (!window.claude && "Notification" in window && Notification.permission === "granted" && document.hidden) new Notification("Opening Gym", { body: text }); } catch (e) { /* ok */ }
  }
  async function analyseAll(opts) {
    opts = opts || {};
    if (!lastAnalysis) { toast("Get your games on My games first."); go("games"); return; }
    let todo = opts.recheck ? staleReviews(true) : unreviewed();
    if (opts.limit) todo = todo.slice(0, opts.limit);
    if (!todo.length) { if (!opts.recheck) jobSave(null); jobUi(); if (!opts.quiet) toast(opts.recheck ? "Nothing left to check again." : "Every imported game is already analysed."); return; }
    if (JOB && JOB.kind === "opp") OPJ_RESUME = { id: JOB.oid, limit: JOB.limit };
    cancelJob();
    if (!opts.resume) askNotify();
    const job = JOB = { kind: "all", total: todo.length, done: 0, prog: 0, t0: Date.now(), perGame: null, str: opts.str || strength(), mine: { blunder: 0, brilliant: 0, great: 0 } };
    if (!opts.limit && !opts.recheck) jobSave({ kind: "all", str: job.str, paused: false });
    jobUi();
    for (const meta of todo) {
      if (JOB !== job) return;
      if (!opts.recheck && findReview(gameId(meta))) { job.done++; continue; }
      const R = { id: gameId(meta), meta: Object.assign({}, meta), rp: RVW.replay(meta.sans), desc: [] };
      R.meta.id = R.id;
      if (!R.rp.moves.length) { job.done++; continue; }
      const g0 = Date.now();
      let ev;
      try { ev = await RVW.analyseGame(R.rp, pool(), job.str, (p) => { job.prog = p; jobUi(); }, { bulk: true }); }
      catch (e) { if (JOB === job) JOB = null; resetEngines(); toast((e && e.message) || "The engine stopped."); jobUi(); return; }
      if (!ev || JOB !== job) return;
      R.ev = ev; R.meta.str = job.str; R.meta.eng = poolEngine(); R.meta.vf = 1;
      finishReview(R, true);
      const me = R.meta.me; if (me) ["blunder", "brilliant", "great"].forEach((c) => { job.mine[c] += R.rv.counts[me][c]; });
      job.done++; job.prog = 0;
      const took = Date.now() - g0; job.perGame = job.perGame == null ? took : job.perGame * 0.8 + took * 0.2;
      jobUi();
      if (Date.now() - HUB_T > 2500) { HUB_T = Date.now(); if (route === "puzzles" && !PZ && !LP) renderPuzzles(); else if (route === "games") renderGames(); else if (route === "today") renderToday(); }
    }
    if (JOB !== job) return;
    JOB = null; if (!opts.limit && !opts.recheck) jobSave(null);
    const gb = job.mine.brilliant + job.mine.great;
    const msg = `Analysed ${pl(job.total, "game")}: ${gb} great or brilliant move${gb === 1 ? "" : "s"} and ${pl(job.mine.blunder, "blunder")} by you.`;
    jobUi(); toast(msg); notifyDone(msg); saveReviews(true);
    if (route === "games" || route === "today") render(); else if (route === "puzzles") renderPuzzles();
    oppResume();
  }
  const scanGames = (n) => analyseAll({ limit: n });
  function pauseAll() { if (JOB && JOB.kind === "all") { cancelJob(); const s2 = jobSaved(); if (s2) jobSave(Object.assign(s2, { paused: true })); } jobUi(); render(); }
  function resumeJob() { const s2 = jobSaved(); if (s2 && !s2.paused && lastAnalysis && !JOB) analyseAll({ resume: true, str: s2.str, quiet: true }); else jobUi(); }
  function fmtDur(ms) { const m = Math.round(ms / 60000); return m < 1 ? "under a minute" : m < 60 ? `about ${m} min` : `about ${Math.floor(m / 60)} h ${m % 60} min`; }
  function jobText() {
    if (!JOB) return "";
    if (JOB.kind === "review") return `Reviewing a game: ${Math.round(100 * (JOB.R.prog || 0))}%`;
    const left = JOB.perGame != null ? (JOB.total - JOB.done - JOB.prog) * JOB.perGame : null;
    if (JOB.kind === "opp") return `Scouting ${JOB.name}: game ${Math.min(JOB.total, JOB.done + 1)} of ${JOB.total}${left != null ? ` - ${fmtDur(left)} left` : ""}`;
    return `Analysing games ${Math.min(JOB.total, JOB.done + 1)} of ${JOB.total}${left != null ? ` - ${fmtDur(left)} left` : ""}`;
  }
  function jobUi() {
    const pill = $("#job-pill"); if (!pill) return;
    const saved = jobSaved();
    if (JOB) { pill.hidden = false; pill.querySelector("span").textContent = jobText(); pill.classList.remove("paused"); const pct = JOB.kind === "review" ? JOB.R.prog || 0 : (JOB.done + JOB.prog) / JOB.total; pill.style.setProperty("--p", pct.toFixed(3)); }
    else if (saved && saved.paused && lastAnalysis) { const n = unreviewed().length; pill.hidden = !n; pill.querySelector("span").textContent = `Analysis paused - ${pl(n, "game")} left`; pill.classList.add("paused"); pill.style.setProperty("--p", 0); }
    else pill.hidden = true;
    document.title = JOB && (JOB.kind === "all" || JOB.kind === "opp") ? `(${JOB.done}/${JOB.total}) Opening Gym` : "Opening Gym";
    renderRvScan();
  }

  /* --- review screen */
  function renderReview() {
    if (!RV) { if (route === "review") go("games"); return; }
    renderRvGame();
  }
  const icon = (cls) => `<i class="ic c-${cls}" aria-hidden="true">${ICON[cls] || ""}</i>`;
  function rvProgress() {
    const el = $("#rv-prog"); if (!el || !RV) return;
    el.value = RV.prog || 0;
    const t = $("#rv-prog-t"); if (t) t.textContent = RV.prog ? `Analysing with Stockfish... ${Math.round(100 * RV.prog)}%` : "Starting the engine...";
  }
  const gradeOf = (a) => (a == null ? null : a >= 90 ? "best" : a >= 80 ? "excellent" : a >= 70 ? "good" : a >= 60 ? "inaccuracy" : a >= 45 ? "mistake" : "blunder");
  const GRADE_WORD = { best: "Excellent", excellent: "Very good", good: "Good", inaccuracy: "Shaky", mistake: "Poor", blunder: "Very poor" };
  function phaseAcc(R) {
    if (!R.phases) {
      const raw = { w: {}, b: {} };
      R.rv.recs.forEach((r) => { const ph = RVW.phaseOf(R.rp, r.k), o = raw[r.color]; (o[ph] = o[ph] || []).push(r.acc); });
      R.phases = { w: {}, b: {} };
      for (const c of ["w", "b"]) for (const ph in raw[c]) if (raw[c][ph].length >= 2) R.phases[c][ph] = raw[c][ph].reduce((x, y) => x + y, 0) / raw[c][ph].length;
    }
    return R.phases;
  }
  // a short coach-style summary of the game, from your side when we know which side you were
  function coachSummary(R) {
    const m = R.meta, recs = R.rv.recs, me = m.me, side = me || (R.rv.acc.w >= R.rv.acc.b ? "w" : "b");
    const who = me ? "You" : side === "w" ? "White" : "Black", whose = me ? "your" : side === "w" ? "White's" : "Black's";
    const mine = recs.filter((r) => r.color === side), out = [];
    const firstOut = mine.find((r) => r.cls !== "book" && r.cls !== "forced");
    const book = mine.filter((r) => r.cls === "book").length;
    if (book >= 3 && firstOut) out.push(`${who} followed opening theory until move ${Math.floor(firstOut.k / 2) + 1}.`);
    const ph = phaseAcc(R)[side], phs = Object.keys(ph);
    if (phs.length >= 2) {
      const best = phs.reduce((a, b) => (ph[a] >= ph[b] ? a : b)), worst = phs.reduce((a, b) => (ph[a] <= ph[b] ? a : b));
      if (ph[best] - ph[worst] >= 8) out.push(`${me ? "Your" : who + "'s"} ${best} was the strongest part (${Math.round(ph[best])}%), the ${worst} the weakest (${Math.round(ph[worst])}%).`);
      else { const a = Math.round(R.rv.acc[side]); out.push(a >= 85 ? `${who} played well in every phase (around ${a}% accuracy).` : a >= 70 ? `${who} played at a steady level throughout (around ${a}% accuracy).` : `${me ? "Every phase was hard going for you" : "Every phase was hard going for " + who} (around ${a}% accuracy).`); }
    }
    const bl = mine.filter((r) => r.cls === "blunder"), worst = mine.filter((r) => RVW.BAD.has(r.cls)).sort((a, b) => b.loss - a.loss)[0];
    if (worst && worst.loss >= 15) out.push(`The turning point was ${moveNo(worst.k)} ${worst.san}${worst.cls === "blunder" ? "??" : worst.cls === "mistake" ? "?" : ""}: ${whose} winning chances fell from ${Math.round(worst.wb)}% to ${Math.round(worst.wa)}%.`);
    else if (!bl.length) out.push(`No blunders at all${mine.some((r) => r.cls === "mistake") ? ", just a few mistakes" : ""}.`);
    // material thrown away while already winning hardly dents the chances, so say it in plain words
    const gift = mine.filter((r) => r.matLost >= 2.5 && r.still).sort((a, b) => b.matLost - a.matLost)[0];
    if (gift && !(worst && worst.loss >= 15 && worst.k === gift.k)) out.push(`Watch ${moveNo(gift.k)} ${gift.san}${gift.cls === "blunder" ? "??" : "?"}: it gave away ${gift.victim === "q" ? "the queen" : gift.victim === "r" ? "a rook" : gift.matLost >= 8 ? "a queen's worth" : gift.matLost >= 4.5 ? "a rook's worth" : "a piece"} while ${me ? "you were" : who + " was"} winning.`);
    const lostMates = mine.filter((r) => r.lostMate).length;
    if (lostMates) out.push(`${lostMates === 1 ? "One quick mate was" : lostMates + " quick mates were"} missed: always look at your checks first.`);
    const star = mine.filter((r) => r.cls === "brilliant" || r.cls === "great").sort((a, b) => (a.cls === "brilliant" ? 0 : 1) - (b.cls === "brilliant" ? 0 : 1))[0];
    if (star) out.push(`Best moment: ${moveNo(star.k)} ${star.san}${star.cls === "brilliant" ? "!!" : "!"}`);
    const res = m.result, won = res === (side === "w" ? "1-0" : "0-1"), lost = res === (side === "w" ? "0-1" : "1-0");
    const how = m.how && m.how !== "other" ? ` by ${m.how === "time" ? "time" : m.how}` : "";
    if (won || lost || res === "1/2-1/2") out.unshift(`${who} ${won ? "won" : lost ? "lost" : "drew"}${res === "1/2-1/2" ? "" : how}.`);
    return out.join(" ");
  }
  function renderRvGame() {
    const R = RV, m = R.meta, n = R.rp.moves.length, done = !!R.rv;
    const you = (c) => (m.me === c ? ' <span class="you">you</span>' : "");
    $("#rv-head").innerHTML = `<p class="crumb"><a href="#games" data-act="rv-close">My games</a></p>
      <h2 class="rv-title"><span class="pl">${esc(m.white)}${m.wr ? ` (${m.wr})` : ""}${you("w")}</span> <span class="vs">vs</span> <span class="pl">${esc(m.black)}${m.br ? ` (${m.br})` : ""}${you("b")}</span></h2>
      <p class="small">${[m.result && m.result !== "*" ? m.result : "", m.opening, m.date, m.speed ? m.speed[0].toUpperCase() + m.speed.slice(1) : ""].filter(Boolean).map(esc).join(" - ")}${m.link ? ` - <a href="${esc(m.link)}" target="_blank" rel="noopener">original game</a>` : ""}</p>
      ${m.me ? "" : `<p class="small">Which side were you? <button class="btn ghost sm" data-act="rv-me" data-c="w">White</button> <button class="btn ghost sm" data-act="rv-me" data-c="b">Black</button></p>`}`;
    let st = "";
    if (R.running) st = `<div class="panel rv-run"><p id="rv-prog-t">${R.prog ? `Analysing with Stockfish... ${Math.round(100 * R.prog)}%` : "Starting the engine..."}</p><progress id="rv-prog" max="1" value="${R.prog || 0}"></progress><p class="small">You can step through the moves while it works.</p><button class="btn ghost sm" data-act="rv-stop">Stop</button></div>`;
    else if (R.error) st = `<div class="panel"><p>${esc(R.error)}</p><button class="btn" data-act="rv-again">Try again</button></div>`;
    else if (R.loading) st = `<div class="panel"><p class="small">Loading the saved analysis...</p></div>`;
    else if (!done) st = `<div class="panel"><p>Analysis stopped.</p><button class="btn" data-act="rv-again">Analyse this game</button></div>`;
    $("#rv-status").innerHTML = st;
    const tab = done ? R.tab || "report" : "moves";
    $("#rv-tabs").hidden = !done;
    $$("#rv-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === tab));
    $("#rv-report").hidden = tab !== "report"; $("#rv-mv").hidden = tab !== "moves";
    if (done && tab === "report") {
      const a = R.rv.acc, ph = phaseAcc(R);
      const cell = (c) => `<div class="acc ${c}${m.me === c ? " me" : ""}"><span>${esc(c === "w" ? m.white : m.black)}${m.me === c && !/^you$/i.test(c === "w" ? m.white : m.black) ? " (you)" : ""}</span><b>${a[c] == null ? "-" : a[c].toFixed(1)}</b><small>accuracy</small></div>`;
      const rows = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"].map((c) => `<tr class="${R.rv.counts.w[c] + R.rv.counts.b[c] ? "" : "zero"}"><td class="n c-${c}">${R.rv.counts.w[c]}</td><td class="l">${icon(c)} ${esc(RVW.LABEL[c])}</td><td class="n c-${c}">${R.rv.counts.b[c]}</td></tr>`).join("");
      const phRow = (key, label) => { const gw = gradeOf(ph.w[key]), gb = gradeOf(ph.b[key]); return gw || gb ? `<tr><td class="n">${gw ? `${icon(gw)} ${Math.round(ph.w[key])}` : "-"}</td><td class="l">${label}</td><td class="n">${gb ? `${icon(gb)} ${Math.round(ph.b[key])}` : "-"}</td></tr>` : ""; };
      const keys = R.rv.recs.filter((r) => NOTABLE.includes(r.cls) && (!m.me || r.color === m.me || r.cls === "blunder" || r.cls === "brilliant"));
      $("#rv-report").innerHTML = `<div class="rep-coach"><span class="coach-av" aria-hidden="true"><b class="pc wN"></b></span><p>${esc(coachSummary(R))}</p></div>
        <div class="accs">${cell("w")}${cell("b")}</div>
        <table class="rep-ct"><thead><tr><th>${esc(m.white)}</th><th></th><th>${esc(m.black)}</th></tr></thead><tbody>${rows}</tbody></table>
        <table class="rep-ct rep-ph"><thead><tr><th colspan="3">How each phase went</th></tr></thead><tbody>${phRow("opening", "Opening")}${phRow("middlegame", "Middlegame")}${phRow("endgame", "Endgame")}</tbody></table>
        ${keys.length ? `<h4>Key moments</h4><ul class="rep-keys">${keys.slice(0, 12).map((r) => `<li><button data-act="rv-golook" data-p="${r.k + 1}">${icon(r.cls)}<span><b>${esc(moveNo(r.k) + " " + r.san)}</b> ${esc(RVW.LABEL[r.cls])}${r.color !== m.me && m.me ? " (opponent)" : ""}<small>${esc(descOf(R, r.k).text)}</small></span></button></li>`).join("")}</ul>` : ""}
        <div class="row"><button class="btn go" data-act="rv-start">Start review</button><button class="btn ghost" data-act="rv-deeper">Analyse ${m.str === "deep" ? "again" : "deeper"}</button></div>
        <p class="small">Engine: ${esc(m.eng || ENGINE_NAME)} at ${esc(m.str || strength())} strength (depth ${RVW.STRENGTH[m.str || strength()].depth}${R.ev && R.ev.some((e) => e && e.v) ? `, with the key moves and the replies to them checked again at depth ${RVW.VERIFY[m.str || strength()].depth}` : ""}). Accuracy uses the Lichess method; labels follow Chess.com's style but its exact rules aren't public.</p>`;
    }
    // move list
    let h = "";
    for (let k = 0; k < n; k += 2) {
      h += `<span class="num">${k / 2 + 1}.</span>`;
      for (const j of [k, k + 1]) {
        if (j >= n) { h += "<span></span>"; continue; }
        const r = done ? R.rv.recs[j] : null;
        h += `<button class="rmv ${R.ply === j + 1 ? "cur" : ""}" data-act="rv-go" data-p="${j + 1}">${r && SHOWN_ICONS.has(r.cls) ? icon(r.cls) : ""}<span>${esc(R.rp.moves[j].san)}</span></button>`;
      }
    }
    $("#rv-moves").innerHTML = h;
    $("#rv-movenav").innerHTML = done ? `<button class="btn ghost sm" data-act="rv-key" data-d="-1">&#9664; Previous key move</button><button class="btn ghost sm" data-act="rv-key" data-d="1">Next key move &#9654;</button>` : "";
    const cur = $("#rv-moves .cur"); if (cur && !$("#rv-mv").hidden) { const box = $("#rv-moves"); const top = cur.offsetTop - box.offsetTop; if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = top - box.clientHeight / 2; }
    $("#rv-graph").innerHTML = done ? graphSvg(R) : "";
    rvBoard();
  }
  function rvKey(d) {
    const R = RV; if (!R || !R.rv) return;
    const keys = R.rv.recs.filter((r) => NOTABLE.includes(r.cls) && (!R.meta.me || r.color === R.meta.me || r.cls === "blunder" || r.cls === "brilliant")).map((r) => r.k + 1);
    const nx = d > 0 ? keys.find((p) => p > R.ply) : keys.slice().reverse().find((p) => p < R.ply);
    if (nx == null) { toast(d > 0 ? "No more key moments after this move." : "No key moments before this move."); return; }
    R.tab = "moves"; rvGo(nx);
  }
  function graphSvg(R) {
    const w = R.rv.wWhite, n = w.length - 1, W = 600, H = 110;
    const P = 7, x = (j) => (n ? (j / n) * W : 0), y = (v) => P + (H - 2 * P) * (1 - v / 100);
    const d = `M0,${H} ` + w.map((v, j) => `L${x(j).toFixed(1)},${y(v).toFixed(1)}`).join(" ") + ` L${W},${H} Z`;
    const marks = R.rv.recs.filter((r) => NOTABLE.includes(r.cls)).map((r) => `<circle cx="${x(r.k + 1).toFixed(1)}" cy="${y(w[r.k + 1]).toFixed(1)}" r="4.5" class="gm c-${r.cls}"><title>${esc(moveNo(r.k) + " " + r.san + ": " + RVW.LABEL[r.cls])}</title></circle>`).join("");
    return `<div class="gwrap"><svg viewBox="0 0 ${W} ${H}" class="rv-svg" role="img" aria-label="Evaluation graph: white area is White's winning chances. Click to jump to a move."><rect width="${W}" height="${H}" class="gb"/><path d="${d}" class="gw"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="gmid"/>${marks}<line x1="${x(R.ply).toFixed(1)}" x2="${x(R.ply).toFixed(1)}" y1="0" y2="${H}" class="gcur"/><line x1="-10" x2="-10" y1="0" y2="${H}" class="ghov"/></svg><div class="gtip" hidden></div></div>`;
  }
  function rvBoard() {
    const R = RV, n = R.rp.moves.length, k = R.ply - 1, done = !!R.rv;
    const orient = R.flip ? (R.meta.me === "b" ? "w" : "b") : (R.meta.me === "b" ? "b" : "w");
    const r = done && k >= 0 ? R.rv.recs[k] : null;
    if (R.ex && !R.retry) { rvExBoard(R, orient); return; }
    if (R.retry) assistOff("review");
    let board, last = null, opts = {}, ori = orient;
    if (R.retry && done && k >= 0) {
      ori = r.color;
      board = R.rp.pos[k].board.copy(); const pm = k > 0 ? R.rp.moves[k - 1].m : null; last = pm ? [pm[0], pm[1]] : null;
      RB.interactive = true;
    } else if (R.view === "best" && r) {
      board = R.rp.pos[k].board.copy(); const pm = k > 0 ? R.rp.moves[k - 1].m : null; last = pm ? [pm[0], pm[1]] : null;
      const bm = RVW.uciMove(board, r.top), mv = R.rp.moves[k].m;
      opts.arrows = [{ from: mv[0], to: mv[1], color: "rgba(214,64,64,.8)" }].concat(bm ? [{ from: bm[0], to: bm[1], color: "rgba(64,150,80,.9)" }] : []);
      RB.interactive = false;
    } else {
      board = R.rp.pos[R.ply].board.copy();
      if (k >= 0) { const mv = R.rp.moves[k].m; last = [mv[0], mv[1]]; }
      RB.interactive = true;
      if (r) {
        opts.badge = { sq: R.rp.moves[k].m[1], cls: r.cls, label: RVW.LABEL[r.cls] };
        if (RVW.BAD.has(r.cls)) { const bm = RVW.uciMove(R.rp.pos[k].board, r.top); if (bm) opts.arrows = [{ from: bm[0], to: bm[1], color: "rgba(64,150,80,.85)" }]; }
      }
    }
    if (R.anim) { opts.anim = true; R.anim = false; }
    RB.set(board, ori, last, opts);
    if (!R.retry) assist("review", board, { ply: R.view === "best" && r ? k : R.ply, orient: ori, ownBar: done });
    // eval bar (White's share)
    const bar = $("#rv-bar");
    if (done) {
      const wv = R.rv.wWhite[R.ply];
      bar.hidden = false; bar.classList.toggle("flip", ori === "b");
      bar.querySelector("i").style.height = wv.toFixed(1) + "%";
      const txt = R.ply === 0 ? RVW.evalText(R.ev[0] ? R.ev[0].s : "0", true) : descOf(R, k).evalAfter;
      const sp = bar.querySelector("span"); sp.textContent = txt; sp.className = wv >= 50 ? "wtop" : "btop";
    } else if (!engOn("review", "bar")) bar.hidden = true;
    // explanation
    const ex = $("#rv-explain");
    if (!done) { ex.innerHTML = k >= 0 ? `<p class="small">Move ${moveNo(k)} ${esc(R.rp.moves[k].san)}</p>` : ""; return; }
    if (R.retry) {
      ex.className = "rv-explain";
      ex.innerHTML = `<p class="rv-h"><b>Retry: find a better move for ${sideName(r.color)}</b></p><p id="rv-retry-msg">${esc(R.retryMsg || `In the game ${r.san} was played. Make your move on the board.`)}</p><div class="row"><button class="btn ghost sm" data-act="rv-retry-show">Show the answer</button><button class="btn ghost sm" data-act="rv-retry-end">Done</button></div>`;
      return;
    }
    if (k < 0) {
      ex.className = "rv-explain";
      const mine = R.meta.me ? R.rv.recs.filter((x) => x.color === R.meta.me) : [];
      const bad = mine.filter((x) => x.cls === "blunder" || x.cls === "mistake" || x.cls === "miss").length, good = mine.filter((x) => x.cls === "brilliant" || x.cls === "great").length;
      ex.innerHTML = `<p class="rv-h"><b>Start of the game</b></p><p>${R.meta.me ? `You made ${bad ? `${bad} costly move${bad === 1 ? "" : "s"} (blunders, mistakes and misses)` : "no blunders or mistakes"}${good ? ` and ${good} great or brilliant move${good === 1 ? "" : "s"}` : ""}.` : "Step through the moves to see how each one rates."} Use the arrow keys, the buttons, the graph or the move list.</p>`;
      return;
    }
    const d = descOf(R, k), clk = R.meta.clk && R.meta.clk[k] != null ? `<span class="small">Clock: ${fmtClock(R.meta.clk[k])} left</span>` : "";
    const showBest = r.cls !== "best" && r.cls !== "book" && r.cls !== "forced" && r.cls !== "brilliant" && r.cls !== "great" && r.top;
    ex.className = "rv-explain c-" + r.cls;
    ex.innerHTML = `<p class="rv-h">${icon(r.cls)} <b>${esc(moveNo(k) + " " + d.head)}</b><span class="ev">${esc(d.evalAfter)}</span></p>
      <p>${esc(d.text)}</p>
      ${RVW.BAD.has(r.cls) && d.bestLine ? `<p class="small">Best line: ${esc(d.bestLine)}</p>` : ""}${clk}
      <div class="row">${showBest ? `<button class="btn ghost sm" data-act="rv-best" aria-pressed="${R.view === "best"}">${R.view === "best" ? "Back to the game move" : "Show best move"}</button>` : ""}${RVW.BAD.has(r.cls) && (!R.meta.me || r.color === R.meta.me) ? `<button class="btn sm" data-act="rv-retry">Retry this move</button>` : ""}${SAMPLE ? `<button class="btn ghost sm" data-act="rv-coach">Ask the coach</button>` : ""}</div>
      <p id="rv-coach-out" class="coach" hidden></p>`;
  }
  function rvExBoard(R, orient) {
    const ex = R.ex, opts = {};
    if (ex.anim) { opts.anim = true; ex.anim = false; }
    const b = ex.board, end = !b.moves().length;
    RB.interactive = !end; RB.set(b.copy(), orient, ex.last, opts);
    // the engine always judges your own line here; the chips add best lines and threats
    assist("review", b, { ply: ex.base + ex.sans.length, orient, ownBar: true, needEval: true, onPaint: (res) => { if (RV === R && R.ex === ex) rvExPaint(R, orient, res); } });
  }
  function rvExPaint(R, orient, res) {
    const ex = R.ex, b = ex.board, end = !b.moves().length, l0 = res && res.main && res.main.lines[0];
    const bar = $("#rv-bar");
    if (l0 || end) {
      const wv = end ? (b.inCheck() ? (b.white ? 0 : 100) : 50) : (b.white ? RVW.winPct(l0) : 100 - RVW.winPct(l0));
      bar.hidden = false; bar.classList.toggle("flip", orient === "b"); bar.querySelector("i").style.height = wv.toFixed(1) + "%";
      const sp = bar.querySelector("span"); sp.textContent = end ? (b.inCheck() ? (b.white ? "0-1" : "1-0") : "½") : RVW.evalText(l0.mate != null ? "#" + l0.mate : String(l0.cp), b.white); sp.className = wv >= 50 ? "wtop" : "btop";
    }
    const best = l0 ? RVW.playLine(b, l0.pv, 6) : null;
    const ex2 = $("#rv-explain"); ex2.className = "rv-explain";
    ex2.innerHTML = `<p class="rv-h"><b>Your line</b>${l0 ? `<span class="ev">${esc(RVW.evalText(l0.mate != null ? "#" + l0.mate : String(l0.cp), b.white))}</span>` : ""}</p>
      <p class="mv">${esc(E.numbered(ex.sans, ex.base))}</p>
      <p class="small">${end ? (b.inCheck() ? "Checkmate." : "Stalemate.") : best && best.sans.length ? `Engine's best next: ${esc(E.numbered(best.sans, ex.base + ex.sans.length))}` : "Checking with the engine..."}</p>
      <div class="row"><button class="btn sm" data-act="rv-ex-back">Back to the game</button><button class="btn ghost sm" data-act="rv-ex-undo">Undo move</button><button class="btn ghost sm" data-act="rv-analyse">Analysis board</button></div>
      <p class="small">Keep moving pieces to explore, for either side.</p>`;
  }
  function rvGo(p) {
    if (!RV) return;
    if (RV.ex) { RV.ex = null; stopLive(); }
    const np = clamp(p, 0, RV.rp.moves.length), step = np === RV.ply + 1;
    if (step) moveSound(RV.rp.pos[RV.ply].board, RV.rp.moves[RV.ply].m);
    RV.ply = np; RV.view = "move"; RV.retry = false; RV.retryMsg = ""; RV.anim = step; renderRvGame();
  }

  async function rvRetryMove(m) {
    const R = RV; if (!R || !R.retry) return;
    const k = R.ply - 1, r = R.rv.recs[k], P = R.rp.pos[k];
    const u = E.uci(m), san = P.board.san(m), b = P.board.copy(); moveSound(P.board, m); b.push(m);
    RB.interactive = false; RB.set(b, RB.orient, [m[0], m[1]], { anim: !RB.dragged });
    const say = (t, kind) => { R.retryMsg = t; const el = $("#rv-retry-msg"); if (el) { el.textContent = t; el.className = kind || ""; } };
    if (u === r.top) { RB.flash("ok"); say(`Yes! ${san} is the best move.`, "okt"); return; }
    if (u === r.uci) { RB.flash("no"); say(`That's the game move again. Try something else.`, "not"); setTimeout(() => { if (RV === R && R.retry) rvBoard(); }, 900); return; }
    say(`Checking ${san}...`);
    let res = null;
    if (!b.moves().length) res = { wa: b.inCheck() ? 100 : 50, wb: r.wb, loss: b.inCheck() ? 0 : Math.max(0, r.wb - 50), gives: false, mateBest: null, mateMine: b.inCheck() ? 1 : null };
    else {
      try { res = await engineLoss(P.board, u); }
      catch (e) { PROBE = null; say("The engine isn't available right now."); return; }
    }
    if (RV !== R || !R.retry) return;
    const wa = res.wa, best = descOf(R, k).bestSan;
    const back = () => setTimeout(() => { if (RV === R && R.retry) { RB.interactive = true; RB.set(P.board.copy(), RB.orient, RB.last, {}); } }, 1400);
    if (res.mateBest && !res.mateMine && res.mateBest <= 4) { RB.flash("no"); say(`${san} keeps an advantage, but there's a forced mate here. Try again.`, "not"); back(); return; }
    if (res.gives) { RB.flash("no"); say(`${san} keeps the advantage, but it gives away about ${Math.round(res.matLost)} pawns' worth of material compared with ${best}. Try again.`, "not"); back(); return; }
    const loss = res.loss;
    if (loss < 2) { RB.flash("ok"); say(`Excellent! ${san} works as well as the engine's ${best}.`, "okt"); }
    else if (loss < 5) { RB.flash("ok"); say(`Good: ${san} is fine, though ${best} is a little stronger.`, "okt"); }
    else { RB.flash("no"); say(`Not quite: after ${san} the chances would be ${Math.round(wa)}% instead of ${Math.round(res.wb)}%. Try again.`, "not"); setTimeout(() => { if (RV === R && R.retry) { RB.interactive = true; RB.set(P.board.copy(), RB.orient, RB.last, {}); } }, 1600); }
  }
  async function rvCoach() {
    const R = RV, k = R ? R.ply - 1 : -1; if (!SAMPLE || k < 0 || !R.rv) return;
    const r = R.rv.recs[k], d = descOf(R, k), out = $("#rv-coach-out");
    const prompt = `You are a friendly chess coach for club players. Explain one move from a game in 2-4 short plain-English sentences. No headings or lists. Mention at most 3 concrete moves and only use moves from the engine lines given. ` +
      `Position before the move (FEN): ${R.rp.pos[k].fen}. Moves so far: ${E.numbered(R.rp.moves.slice(Math.max(0, k - 6), k).map((x) => x.san), Math.max(0, k - 6)) || "(start)"}. ` +
      `${sideName(r.color)} played ${r.san}; the engine rates it "${RVW.LABEL[r.cls]}". Engine's best move: ${d.bestSan || "-"} (line: ${d.bestLine || "-"}). After ${r.san} the engine expects: ${d.replyLine || "-"}. ` +
      `Evaluation before: ${d.evalBefore}, after: ${d.evalAfter} (from White's side). Explain why ${r.san} earns that rating${d.bestSan && d.bestSan !== r.san ? ` and the idea behind ${d.bestSan}` : ""}.`;
    out.hidden = false; out.textContent = "Thinking...";
    try { await SAMPLE(prompt, { modelTier: "quick", onText: (t) => { out.textContent = t.text; } }); }
    catch (e) { out.textContent = e && e.code === "rate_limited" ? "The coach is busy - try again in a minute." : "The coach isn't available right now."; if (e && e.code === "not_granted") SAMPLE = null; }
  }

  /* --- review hub */
  function renderRvScan() {
    const el = $("#rv-scanst"); if (!el) return;
    const saved = jobSaved(), running = JOB && JOB.kind === "all", left = lastAnalysis ? unreviewed().length : 0;
    if (lastAnalysis) { const n = lastAnalysis.an.games.length; $("#gm-an-n").textContent = `${n} game${n === 1 ? "" : "s"} from ${lastAnalysis.an.user}: ${n - left} analysed${left ? `, ${left} to go` : ""}`; }
    const ctl = $("#rv-all") && $("#rv-all").parentElement;
    if (ctl) ctl.hidden = !lastAnalysis || running || !left;
    $$("#rv-str button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === strength()));
    if (running) {
      const p = (JOB.done + (JOB.prog || 0)) / JOB.total;
      el.innerHTML = `<p class="small">${esc(jobText())}. You can keep using the app or switch tabs; it carries on${window.claude ? "" : ", and picks up again if you close and reopen the page"}.</p><progress max="1" value="${p.toFixed(3)}"></progress><div class="row"><button class="btn ghost sm" data-act="all-pause">Pause</button></div>`;
    } else el.innerHTML = lastAnalysis && left && saved && saved.paused ? `<p class="small">Paused. Press Continue to pick up where it stopped.</p>` : lastAnalysis && !left ? `<p class="small">Every game is analysed. New games you fetch are added here.</p>` : "";
    const ab = $("#rv-all"); if (ab) ab.textContent = saved && saved.paused && left ? "Continue" : "Analyse";
    const stale = lastAnalysis && !running && !UPG ? staleReviews().length : 0;
    const unv = lastAnalysis && !running && !UPG && !stale && !left ? staleReviews(true).length : 0;
    if (stale) el.innerHTML += `<p class="small">${stale} of your analysed games were graded with older rules, which could let a big mistake in a won position pass as "good" (for example giving away the queen while still far ahead). <button class="lnk" data-act="rv-recheck">Check them again</button></p>`;
    else if (unv) el.innerHTML += `<p class="small">${unv} of your analysed games were checked before the engine took a second, deeper look at the key moves (that look catches sacrifices that work, and ones that fail, which a quick search can miss). <button class="lnk" data-act="rv-recheck">Check ${unv === 1 ? "it" : "them"} again</button></p>`;
  }
  function renderInsights() {
    const el = $("#rv-insights"); if (!el) return;
    const mine = REV.list.filter((g) => g.me && g.acc && g.acc[g.me] != null && g.counts);
    el.hidden = mine.length < 3; if (el.hidden) return;
    const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const group = (keyFn) => { const m = new Map(); mine.forEach((g) => { const k = keyFn(g); if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(g); }); return [...m.entries()]; };
    const row = (label, gs) => { const a = avg(gs.map((g) => g.acc[g.me])), bl = gs.reduce((t, g) => t + g.counts[g.me].blunder, 0) / gs.length; return `<li><span class="il">${esc(label)}</span><span class="bar"><i style="width:${a.toFixed(0)}%"></i></span><b>${a.toFixed(0)}%</b><small>${gs.length} game${gs.length === 1 ? "" : "s"}, ${bl.toFixed(1)} blunders each</small></li>`; };
    const block = (title, items) => (items.length ? `<div><h4>${esc(title)}</h4><ul class="ins">${items.join("")}</ul></div>` : "");
    const byColor = group((g) => (g.me === "w" ? "As White" : "As Black")).sort().map(([k, gs]) => row(k, gs));
    const bySpeed = group((g) => (g.speed ? g.speed[0].toUpperCase() + g.speed.slice(1) : null)).sort((a, b) => b[1].length - a[1].length).map(([k, gs]) => row(k, gs));
    const byOpening = group((g) => (g.opening ? familyOf(g.opening) : null)).filter(([, gs]) => gs.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([k, gs]) => row(k, gs));
    const phRows = ["opening", "middlegame", "endgame"].map((ph) => { const xs = mine.map((g) => g.ph && g.ph[g.me] && g.ph[g.me][ph]).filter((x) => x != null); return xs.length ? `<li><span class="il">${ph[0].toUpperCase() + ph.slice(1)}</span><span class="bar"><i style="width:${avg(xs).toFixed(0)}%"></i></span><b>${avg(xs).toFixed(0)}%</b><small>${xs.length} games</small></li>` : ""; }).filter(Boolean);
    const th = new Map(); mine.forEach((g) => (g.moments || []).forEach((mo) => { if (mo.color === g.me && mo.theme && RVW.BAD.has(mo.cls)) th.set(mo.theme, (th.get(mo.theme) || 0) + 1); }));
    const thMax = Math.max(1, ...th.values());
    const thRows = [...th.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `<li><span class="il">${esc((RVW.THEMES[k] || { name: k }).name)}</span><span class="bar"><i style="width:${(100 * v / thMax).toFixed(0)}%"></i></span><b>${v}</b><small>times</small></li>`);
    $("#rv-ins").innerHTML = block("By colour", byColor) + block("By time control", bySpeed) + block("By game phase", phRows) + block("By opening", byOpening) + block("What goes wrong most", thRows);
  }
  function renderRvHub() {
    renderInsights();
    renderRvScan();
    // stats over your reviewed games
    const mine = REV.list.filter((g) => g.me);
    const myMoments = [];
    mine.forEach((g) => (g.moments || []).forEach((mo) => { if (mo.color === g.me) myMoments.push({ g, mo }); }));
    const accs = mine.map((g) => g.acc && g.acc[g.me]).filter((x) => x != null);
    const cnt = (c) => myMoments.filter((x) => x.mo.cls === c).length;
    $("#rv-kpi").hidden = !REV.list.length;
    $("#rv-kpi").innerHTML = `<div><b>${REV.list.length}</b><span>games reviewed</span></div><div><b>${accs.length ? (accs.reduce((a, b) => a + b, 0) / accs.length).toFixed(1) : "-"}</b><span>your average accuracy</span></div><div><b>${mine.length ? (cnt("blunder") / mine.length).toFixed(1) : "-"}</b><span>blunders per game</span></div><div><b>${cnt("brilliant") + cnt("great")}</b><span>brilliant and great moves</span></div>`;
    // key moments list
    $$("#rv-filt button").forEach((b) => { b.setAttribute("aria-pressed", b.dataset.f === rvFilter); const c = b.dataset.f; b.querySelector("small").textContent = cnt(c); });
    const list = myMoments.filter((x) => x.mo.cls === rvFilter).slice(0, 40);
    $("#rv-moments").innerHTML = list.length ? list.map(({ g, mo }) => {
      const opp = g.me === "w" ? g.black : g.white;
      return `<li><button class="mom" data-act="rv-moment" data-id="${esc(g.id)}" data-k="${mo.k}">${icon(mo.cls)}<span><b>${esc(moveNo(mo.k) + " " + mo.san)}</b> <small>vs ${esc(opp)}${g.date ? " - " + esc(g.date) : ""}</small><br><span class="mt">${esc(mo.text)}</span></span></button></li>`;
    }).join("") : `<li class="empty">${mine.length ? `No ${esc(RVW.LABEL[rvFilter].toLowerCase())}s in your reviewed games${rvFilter === "blunder" ? " - nice!" : "."}` : "Review some of your games and your key moments collect here."}</li>`;
    // where it goes wrong
    const bad = myMoments.filter((x) => x.mo.cls === "blunder" || x.mo.cls === "mistake" || x.mo.cls === "miss");
    const ph = { opening: 0, middlegame: 0, endgame: 0 }; bad.forEach((x) => (ph[x.mo.ph] = (ph[x.mo.ph] || 0) + 1));
    const pmax = Math.max(1, ...Object.values(ph));
    const withClk = bad.filter((x) => x.mo.clk != null), low = withClk.filter((x) => x.mo.clk < 30).length;
    $("#rv-phase").innerHTML = bad.length ? `<ul class="fc wide">${[["opening", "Opening (moves 1-12)"], ["middlegame", "Middlegame"], ["endgame", "Endgame"]].map(([k2, lab]) => `<li><span>${lab}</span><span class="bar"><i style="width:${(100 * ph[k2] / pmax).toFixed(1)}%"></i></span><b>${ph[k2]}</b></li>`).join("")}</ul>
      <p class="small">Your blunders, mistakes and misses by game phase.${withClk.length >= 3 ? ` ${low} of ${withClk.length} with a known clock came with under 30 seconds left${low / withClk.length >= 0.35 ? " - time trouble is costing you points" : ""}.` : ""}</p>` : `<p class="empty">Nothing yet. Once you've reviewed a few games you'll see where your mistakes happen.</p>`;
    const pz = allPuzzles();
    const nc = pz.filter((p) => p.kind === "check").length, nw = pz.filter((p) => p.kind === "win").length, nf = pz.filter((p) => p.kind === "fame").length;
    $("#rv-mist").textContent = pz.length ? `Your games gave you ${nc} blunder-check exercise${nc === 1 ? "" : "s"}, ${nw} missed-win puzzle${nw === 1 ? "" : "s"} and ${nf} hall-of-fame move${nf === 1 ? "" : "s"}. They come back until you get them right.` : "Your blunders and misses become puzzles once you've reviewed games where you're one of the players.";
    $("#rv-practise").hidden = !pz.length;
    const ga = REV.list.filter((g) => g.me && g.acc && g.acc[g.me] != null).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")) || a.when - b.when);
    $("#rv-trendbox").hidden = ga.length < 2;
    if (ga.length >= 2) {
      lineChart($("#rv-trend"), ga.map((g) => ({ y: g.acc[g.me], label: g.date || "", note: "vs " + (g.me === "w" ? g.black : g.white) })), { name: "Your accuracy per reviewed game", h: 160, min: 0, max: 100, fmt: (v) => Math.round(v) + "%" });
      $("#rv-trend-t").innerHTML = `<table><thead><tr><th>Game</th><th>Date</th><th>Accuracy</th></tr></thead><tbody>${ga.slice().reverse().slice(0, 40).map((g) => `<tr><td>vs ${esc(g.me === "w" ? g.black : g.white)}</td><td>${esc(g.date || "-")}</td><td>${g.acc[g.me].toFixed(1)}</td></tr>`).join("")}</tbody></table>`;
      const half = Math.floor(ga.length / 2), avg = (xs) => xs.reduce((a, g) => a + g.acc[g.me], 0) / xs.length;
      $("#rv-trend-n").textContent = ga.length >= 6 ? `Your last ${ga.length - half} games average ${avg(ga.slice(half)).toFixed(1)}%, the ${half} before ${avg(ga.slice(0, half)).toFixed(1)}%.` : "";
    }
    // reviews that aren't among your imported games (pasted, or from the analysis board)
    const imp = new Set(lastAnalysis ? recentImported().map((g) => gameId(metaFromImport(g))) : []);
    const others = REV.list.filter((g) => !imp.has(g.id));
    $("#rv-others").hidden = !others.length;
    $("#rv-list").innerHTML = others.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Game</th><th>Date</th><th>Result</th><th>Accuracy (W/B)</th><th>Blunders</th><th>Brilliant</th><th></th></tr></thead><tbody>${others.slice(0, 60).map((g) => `<tr><td><button class="lnk" data-act="rv-open" data-id="${esc(g.id)}">${esc(g.white)} vs ${esc(g.black)}</button></td><td>${esc(g.date || "-")}</td><td>${esc(g.result)}</td><td>${g.acc && g.acc.w != null ? g.acc.w.toFixed(0) : "-"} / ${g.acc && g.acc.b != null ? g.acc.b.toFixed(0) : "-"}</td><td>${g.me ? g.counts[g.me].blunder : g.counts.w.blunder + g.counts.b.blunder}</td><td>${g.me ? g.counts[g.me].brilliant : g.counts.w.brilliant + g.counts.b.brilliant}</td><td><button class="btn ghost sm danger" data-act="rv-del" data-id="${esc(g.id)}" aria-label="Delete review">Delete</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">No reviewed games yet.</p>`;
  }
  // how a game swung for you: your lowest winning chances (and at which move) and where it ended
  function swingOf(rv, me) {
    if (!me || !rv || !rv.recs.length) return null;
    let lo = 101, lk = -1, end = 50;
    rv.recs.forEach((r) => { const w = r.color === me ? r.wa : 100 - r.wa; if (w < lo) { lo = w; lk = r.k; } end = w; });
    return { lo: Math.round(lo), lk, end: Math.round(end) };
  }

  /* ------------------------------------------------------------ patterns: when and how you play best */
  const TZ = (() => { try { return (Intl.DateTimeFormat().resolvedOptions().timeZone || "").replace("Asia/Calcutta", "Asia/Kolkata"); } catch (e) { return ""; } })();
  // a game's start as a local Date (games carry UTC date and time)
  function whenOf(g) {
    const d = /^(\d{4})[.\-/](\d{2})[.\-/](\d{2})/.exec(g.date || ""), t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(g.time || "");
    if (!d || !t) return null;
    const ms = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2], +(t[3] || 0));
    return isNaN(ms) ? null : new Date(ms);
  }
  // how long a game took: clock time both players used (from %clk), else a rough guess from the time control
  function durOf(g) {
    const m = /^(\d+)(?:\+(\d+))?$/.exec(g.tc || ""); if (!m) return 0;
    const base = +m[1], inc = +(m[2] || 0), plies = g.plies || (g.sans ? g.sans.length : 0);
    if (g.clk && g.clk.some((c) => c != null)) {
      let lw = null, lb = null, nw = 0, nb = 0;
      g.clk.forEach((c, i) => { if (i % 2 === 0) { nw++; if (c != null) lw = c; } else { nb++; if (c != null) lb = c; } });
      const uw = lw != null ? Math.max(0, base + inc * nw - lw) : 0, ub = lb != null ? Math.max(0, base + inc * nb - lb) : 0;
      return (uw + ub) * 1000;
    }
    return Math.min(2 * base + inc * plies, plies * 12) * 600;   // about 60% of the clock time a full game could use
  }
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hh = (h) => String(h % 24).padStart(2, "0") + ":00";
  let PT = { speed: "all", view: "hour" };
  function patternsOf(games) {
    // chronological, with sessions: a game starting within 45 minutes of the previous one continues the session
    const live = games.filter((g) => g.speed !== "daily" && g.speed !== "correspondence").map((g) => ({ g, t: whenOf(g) })).filter((x) => x.t).sort((a, b) => a.t - b.t);
    const ctx = new Map();
    let pos = 0, prev = null, runW = 0, runL = 0;
    live.forEach((x) => {
      const same = prev && x.t - (prev.t.getTime() + durOf(prev.g)) <= 30 * 60000;
      pos = same ? pos + 1 : 1;
      if (!same) { runW = 0; runL = 0; }
      ctx.set(x.g, { t: x.t, pos, last: same ? prev.g.res : null, runW, runL });
      if (x.g.res === "W") { runW++; runL = 0; } else if (x.g.res === "L") { runL++; runW = 0; } else { runW = 0; runL = 0; }
      prev = x;
    });
    const sel = games.filter((g) => PT.speed === "all" || g.speed === PT.speed);
    const accOf = new Map();
    REV.list.forEach((r) => { if (r.me && r.acc && r.acc[r.me] != null) accOf.set(r.id, r.acc[r.me]); });
    const acc = (g) => accOf.get(gameId(metaFromImport(g)));
    const all = perf(); sel.forEach((g) => addPerf(all, g));
    const bucket = (labels, keyOf) => {
      const rows = labels.map((label) => ({ label, p: perf(), acc: [] }));
      sel.forEach((g) => { const i = keyOf(g); if (i == null || i < 0) return; addPerf(rows[i].p, g); const a = acc(g); if (a != null) rows[i].acc.push(a); });
      return rows;
    };
    const C = (g) => ctx.get(g);
    const hours = bucket(Array.from({ length: 24 }, (_, h) => `${hh(h)}–${hh(h + 1)}`), (g) => (C(g) ? C(g).t.getHours() : null));
    const blocks = bucket(Array.from({ length: 8 }, (_, i) => `${hh(3 * i)}–${hh(3 * i + 3)}`), (g) => (C(g) ? Math.floor(C(g).t.getHours() / 3) : null));
    const days = bucket(DAYS.slice(1).concat(DAYS[0]), (g) => (C(g) ? (C(g).t.getDay() + 6) % 7 : null));
    const session = bucket(["1st game", "2nd game", "3rd game", "4th or 5th", "6th or later"], (g) => { const c = C(g); return c ? [0, 0, 1, 2, 3, 3][c.pos] ?? 4 : null; });
    const after = bucket(["Session start", "After a win", "After a draw", "After a loss", "After 2+ wins", "After 2+ losses"], (g) => { const c = C(g); if (!c) return null; return c.last == null ? 0 : c.runL >= 2 ? 5 : c.runW >= 2 ? 4 : { W: 1, D: 2, L: 3 }[c.last]; });
    const opp = bucket(["200+ lower", "100 to 200 lower", "Up to 100 lower", "Up to 100 higher", "100 to 200 higher", "200+ higher"], (g) => { if (!g.r || !g.or) return null; const d = g.or - g.r; return d <= -200 ? 0 : d <= -100 ? 1 : d < 0 ? 2 : d < 100 ? 3 : d < 200 ? 4 : 5; });
    const length = bucket(["Under 20 moves", "20 to 29 moves", "30 to 39 moves", "40 to 59 moves", "60 moves or more"], (g) => { const m = Math.ceil((g.plies || g.sans.length) / 2); return m < 20 ? 0 : m < 30 ? 1 : m < 40 ? 2 : m < 60 ? 3 : 4; });
    const color = bucket(["As White", "As Black"], (g) => (g.color === "w" ? 0 : 1));
    const ends = { W: new Map(), L: new Map() };
    sel.forEach((g) => { if (g.res === "D") return; const m = ends[g.res]; m.set(g.how, (m.get(g.how) || 0) + 1); });
    const sessions = []; let cur = 0;
    live.forEach((x) => { if (C(x.g).pos === 1 && cur) { sessions.push(cur); cur = 0; } cur++; }); if (cur) sessions.push(cur);
    return { sel, all, hours, blocks, days, session, after, opp, length, color, ends, sessions, timed: sel.filter((g) => C(g)).length };
  }
  // the clearest differences from your usual score: at least 15 games, 6+ points, and about two standard errors
  function findingsOf(P) {
    const base = score(P.all), out = [];
    const test = (rows, kind, useExp) => rows.forEach((r) => {
      if (r.p.n < 15) return;
      const d = useExp ? vsRating(r.p) - vsRating(P.all) : score(r.p) - base;
      const z = Math.abs(d) / (100 * 0.45 / Math.sqrt(r.p.n));
      if (Math.abs(d) >= 6 && z >= 2) out.push({ kind, r, d, z, s: score(r.p) });
    });
    test(P.blocks, "time"); test(P.days, "day"); test(P.session, "session"); test(P.after.slice(1), "after"); test(P.opp, "opp", true); test(P.length, "length");
    out.sort((a, b) => b.z - a.z);
    const seen = new Set(), pick = [];
    for (const f of out) { const key = f.kind + (f.d > 0 ? "+" : "-"); if (seen.has(key)) continue; seen.add(key); pick.push(f); if (pick.length >= 6) break; }
    const pts = (d) => `${Math.abs(d).toFixed(0)} point${Math.round(Math.abs(d)) === 1 ? "" : "s"} ${d > 0 ? "above" : "below"} your usual ${base.toFixed(0)}%`;
    return pick.map((f) => {
      const n = pl(f.r.p.n, "game"), sc = `${f.s.toFixed(0)}% (won ${f.r.p.w} of ${f.r.p.n})`;
      switch (f.kind) {
        case "time": return { up: f.d > 0, t: `Games you start between ${f.r.label.replace("–", " and ")}: you score ${sc}, ${pts(f.d)}.${f.d < 0 && /^0[0-5]/.test(f.r.label) ? " Late-night games cost you." : ""}` };
        case "day": return { up: f.d > 0, t: `${f.r.label}s: you score ${sc}, ${pts(f.d)}.` };
        case "session": return { up: f.d > 0, t: `${{ "1st game": "The first game of a session", "2nd game": "The second game of a session", "3rd game": "The third game of a session", "4th or 5th": "The 4th or 5th game of a session", "6th or later": "The 6th game of a session and later" }[f.r.label]}: you score ${sc}, ${pts(f.d)}.${f.d < 0 && /later|4th/.test(f.r.label) ? " Long sessions wear you down: stop after a few games." : f.d < 0 && /1st/.test(f.r.label) ? " You start cold: a few puzzles first may help." : ""}` };
        case "after": return { up: f.d > 0, t: `${{ "After 2+ wins": "After two or more wins in a row", "After 2+ losses": "After two or more losses in a row" }[f.r.label] || f.r.label}: you score ${sc}, ${pts(f.d)}.${f.d < 0 && /loss/.test(f.r.label) ? " Take a short break after a loss." : ""}` };
        case "opp": return { up: f.d > 0, t: `Against opponents rated ${f.r.label}: you score ${Math.abs(f.d).toFixed(0)} points per 100 games ${f.d > 0 ? "more" : "less"} than the ratings predict (${n}).` };
        default: return { up: f.d > 0, t: `${f.r.label.replace(/^./, (c) => c.toUpperCase())}: you score ${sc}, ${pts(f.d)}.${f.d < 0 && /60/.test(f.r.label) ? " Endgame practice would pay off." : ""}` };
      }
    });
  }
  // one compact row per group: name, score bar (the tick is your usual score, or what the ratings predicted), score, games
  function ptRows(rows, base, byRating, their) {
    const avg = (xs) => xs.reduce((x, y) => x + y, 0) / xs.length;
    return `<ul class="ptr"><li class="ptr-h" aria-hidden="true"><span></span><span>${byRating ? "Score (tick: what the ratings predicted)" : `Score (tick: ${their ? "their" : "your"} usual)`}</span><b>Score</b><b>Won</b><small>Games</small></li>${rows.filter((r) => r.p.n).map((r) => {
      const sc = score(r.p), few = r.p.n < 5, mark = byRating && r.p.exp ? 100 * r.p.exp / r.p.n : base, vr = vsRating(r.p);
      const tip = `Won ${r.p.w}, drew ${r.p.d}, lost ${r.p.l}${r.p.exp ? `; ${vr >= 0 ? "+" : "−"}${Math.abs(vr).toFixed(0)} vs rating` : ""}${r.acc.length >= 3 ? `; ${avg(r.acc).toFixed(0)}% accuracy` : ""}`;
      return `<li class="${few ? "few" : ""}${sc < mark - 2 ? " below" : ""}" title="${esc(tip)}"><span class="l">${esc(r.label)}</span><span class="bar"><i style="width:${sc.toFixed(0)}%"></i><em style="left:${mark.toFixed(1)}%"></em></span><b>${sc.toFixed(0)}%</b><b class="wr">${winRate(r.p).toFixed(0)}%</b><small>${r.p.n}</small></li>`;
    }).join("")}</ul>`;
  }
  function colChart(el, rows, base) {
    el.innerHTML = `<div class="cc" role="img" aria-label="Score by the hour you start a game"><div class="cc-plot"><i class="cc-base" style="bottom:${base}%"></i>${rows.map((r, h) => {
      const sc = r.p.n ? score(r.p) : 0;
      return `<span class="cc-c${r.p.n && r.p.n < 5 ? " few" : ""}" tabindex="0" data-h="${h}"><i style="height:${r.p.n ? Math.max(2, sc).toFixed(1) : 0}%"></i></span>`;
    }).join("")}<div class="lc-tip" hidden></div></div><div class="cc-x">${rows.map((_, h) => `<span>${h % 3 === 0 ? String(h).padStart(2, "0") : ""}</span>`).join("")}</div></div>`;
    const tip = el.querySelector(".lc-tip"), plot = el.querySelector(".cc-plot");
    const show = (c) => {
      const r = rows[+c.dataset.h];
      tip.textContent = "";
      const b = document.createElement("b"); b.textContent = r.p.n ? `Score ${score(r.p).toFixed(0)}%` : "No games";
      const s1 = document.createElement("span"); s1.textContent = r.label;
      const s2 = document.createElement("span"); s2.textContent = r.p.n ? `won ${winRate(r.p).toFixed(0)}% of ${pl(r.p.n, "game")}${r.p.n < 5 ? ", too few to tell" : ""}` : "";
      tip.append(b, s1, s2); tip.hidden = false;
      const pr = plot.getBoundingClientRect(), cr = c.getBoundingClientRect();
      tip.style.left = clamp(cr.left - pr.left + cr.width / 2 - tip.offsetWidth / 2, 0, Math.max(0, pr.width - tip.offsetWidth)) + "px"; tip.style.top = "-8px"; tip.style.transform = "translateY(-100%)";
    };
    el.querySelectorAll(".cc-c").forEach((c) => { c.addEventListener("pointerenter", () => show(c)); c.addEventListener("focus", () => show(c)); c.addEventListener("pointerleave", () => (tip.hidden = true)); c.addEventListener("blur", () => (tip.hidden = true)); });
  }
  const PT_VIEWS = [["hour", "Hour"], ["day", "Day"], ["session", "Session"], ["after", "After a game"], ["opp", "Opponent"], ["length", "Length"], ["rating", "Rating"]];
  function renderPatterns() {
    const box = $("#pt-box"); if (!box || !lastAnalysis) return;
    const games = lastAnalysis.an.games;
    const speeds = [...new Set(games.map((g) => g.speed).filter(Boolean))].sort((a, b) => games.filter((g) => g.speed === b).length - games.filter((g) => g.speed === a).length);
    if (PT.speed !== "all" && !speeds.includes(PT.speed)) PT.speed = "all";
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    $("#pt-speed").innerHTML = speeds.length > 1 ? ["all"].concat(speeds).map((sp) => `<option value="${esc(sp)}"${PT.speed === sp ? " selected" : ""}>${sp === "all" ? "All time controls" : esc(cap(sp))}</option>`).join("") : "";
    $("#pt-speed").hidden = speeds.length < 2;
    const P = patternsOf(games), base = score(P.all);
    const A = P.all;
    $("#pt-sum").innerHTML = `<b>${pl(P.sel.length, "game")}</b>: you won ${A.w}, drew ${A.d} and lost ${A.l}. <span class="pt-pill">Score ${base.toFixed(0)}%</span> <span class="pt-pill">Won ${winRate(A).toFixed(0)}%</span>${P.timed ? ` Times are in your time zone${TZ ? ", " + esc(TZ) : ""}.` : " These games have no start times, so time of day and sessions can't be shown."}`;
    $("#pt-help").innerHTML = `<b>How to read the numbers.</b> <b>Score</b> is points per 100 games: a win is 1 point, a draw half a point, a loss 0. Your usual score is ${base.toFixed(0)}%, so you collect about ${base.toFixed(0)} points from every 100 games. <b>Won</b> is simply the share of games you won (draws not counted). <b>Points above or below your usual</b> compares two scores: a group scoring ${Math.max(0, base - 10).toFixed(0)}% is 10 points below your usual ${base.toFixed(0)}%.`;
    const tooFew = P.sel.length < 20;
    $("#pt-body").hidden = tooFew; $("#pt-few").hidden = !tooFew;
    if (tooFew) return;
    // headline tiles
    const minN = Math.max(8, Math.round(P.sel.length * 0.03));
    const best = (rows) => rows.filter((r) => r.p.n >= minN).sort((a, b) => score(b.p) - score(a.p))[0];
    const bt = best(P.blocks), bd = best(P.days), aL = P.after[3], avgS = P.sessions.length ? P.sessions.reduce((a, b) => a + b, 0) / P.sessions.length : 0;
    $("#pt-kpi").innerHTML = [
      bt ? `<div><span>Best time</span><b>${esc(bt.label)}</b><small>score ${score(bt.p).toFixed(0)}%, won ${winRate(bt.p).toFixed(0)}% of ${bt.p.n}</small></div>` : "",
      bd ? `<div><span>Best day</span><b>${esc(bd.label)}</b><small>score ${score(bd.p).toFixed(0)}%, won ${winRate(bd.p).toFixed(0)}% of ${bd.p.n}</small></div>` : "",
      aL && aL.p.n >= 5 ? `<div><span>After a loss</span><b>${score(aL.p).toFixed(0)}% score</b><small>usually ${base.toFixed(0)}%; won ${winRate(aL.p).toFixed(0)}% of ${aL.p.n}</small></div>` : "",
      P.timed ? `<div><span>Per session</span><b>${avgS.toFixed(1)} games</b><small>${pl(P.sessions.length, "session")}</small></div>` : ""].join("");
    const F = findingsOf(P).slice(0, 4);
    $("#pt-find").innerHTML = F.length ? F.map((f) => `<li class="${f.up ? "up" : "down"}"><i aria-hidden="true">${f.up ? "▲" : "▼"}</i><span>${esc(f.t)}</span></li>`).join("")
      : `<li class="none"><span>No clear patterns: you score about the same whatever the time, day or situation.</span></li>`;
    // one view at a time
    const views = PT_VIEWS.filter(([k]) => P.timed || !["hour", "day", "session", "after"].includes(k));
    if (!views.some(([k]) => k === PT.view)) PT.view = views[0][0];
    $("#pt-views").innerHTML = views.map(([k, t]) => `<button data-act="pt-view" data-v="${k}" aria-pressed="${PT.view === k}">${t}</button>`).join("");
    const el = $("#pt-chart"), cap2 = $("#pt-cap");
    const extremes = (rows, val, fmt) => {
      const ok = rows.filter((r) => r.p.n >= minN); if (ok.length < 2) return "";
      const sorted = ok.slice().sort((a, b) => val(b) - val(a)), hi = sorted[0], lo = sorted[sorted.length - 1];
      if (val(hi) - val(lo) < 8) return `No real difference: every group is within ${Math.max(1, Math.round(val(hi) - val(lo)))} points of the others.`;
      return `Best: <b>${esc(hi.label)}</b> (${fmt(hi)}). Worst: <b>${esc(lo.label)}</b> (${fmt(lo)}).`;
    };
    const pct = (r) => `score ${score(r.p).toFixed(0)}%, won ${winRate(r.p).toFixed(0)}% of ${pl(r.p.n, "game")}`;
    const note = { day: "", session: "A session is a run of games with breaks of 30 minutes or less.", after: "Your previous game in the same session.", length: "", opp: "Rating gap: your opponent's rating minus yours. The tick on each bar is what the ratings predicted." }[PT.view] || "";
    if (PT.view === "hour") {
      colChart(el, P.hours, base);
      cap2.innerHTML = `Each column is your score for games started in that hour; the line is your usual score (${base.toFixed(0)}%). Pale columns have under 5 games. ${extremes(P.blocks, (r) => score(r.p), pct).replace("Best:", "Best 3 hours:").replace("Worst:", "Worst 3 hours:")}`;
    } else if (PT.view === "rating") {
      const rsp = PT.speed !== "all" ? PT.speed : speeds[0];
      const rg = games.filter((g) => g.speed === rsp && g.r).map((g) => ({ g, t: whenOf(g) })).sort((a, b) => (a.t && b.t ? a.t - b.t : (a.g.date + a.g.time).localeCompare(b.g.date + b.g.time)));
      if (rg.length < 5) { el.innerHTML = `<p class="empty">Not enough rated games to draw a rating line.</p>`; cap2.textContent = ""; }
      else {
        lineChart(el, rg.map((x) => ({ y: x.g.r, label: x.g.date || "", note: `vs ${x.g.color === "w" ? x.g.black : x.g.white} (${x.g.or || "?"}): ${{ W: "won", L: "lost", D: "draw" }[x.g.res]}` })), { name: `${cap(rsp || "")} rating per game`, h: 180 });
        const first = rg[0].g.r, last = rg[rg.length - 1].g.r, hi = Math.max(...rg.map((x) => x.g.r));
        cap2.textContent = `${cap(rsp || "")} rating: ${first} to ${last} over ${pl(rg.length, "game")} (${last - first >= 0 ? "+" : "−"}${Math.abs(last - first)}), highest ${hi}.`;
      }
    } else {
      const rows = P[{ day: "days" }[PT.view] || PT.view], byR = PT.view === "opp";
      el.innerHTML = ptRows(rows, base, byR);
      const ex = byR ? extremes(rows, (r) => vsRating(r.p), (r) => `${vsRating(r.p) >= 0 ? "+" : "−"}${Math.abs(vsRating(r.p)).toFixed(0)} vs the prediction`) : extremes(rows, (r) => score(r.p), pct);
      cap2.innerHTML = `${esc(note)} ${byR ? "" : `The tick on each bar is your usual score (${base.toFixed(0)}%).`} ${ex}`.trim();
    }
    // everything as tables
    const tbl = (title, rows) => rows.some((r) => r.p.n) ? `<h4>${esc(title)}</h4><table><thead><tr><th>Group</th><th>Games</th><th>Won</th><th>Drawn</th><th>Lost</th><th>Won %</th><th>Score</th><th>vs rating</th><th>Accuracy</th></tr></thead><tbody>${rows.filter((r) => r.p.n).map((r) => `<tr><td>${esc(r.label)}</td><td>${r.p.n}</td><td>${r.p.w}</td><td>${r.p.d}</td><td>${r.p.l}</td><td>${winRate(r.p).toFixed(0)}%</td><td>${score(r.p).toFixed(0)}%</td><td>${r.p.exp ? (vsRating(r.p) >= 0 ? "+" : "−") + Math.abs(vsRating(r.p)).toFixed(0) : "-"}</td><td>${r.acc.length ? (r.acc.reduce((a, b) => a + b, 0) / r.acc.length).toFixed(0) + "%" : "-"}</td></tr>`).join("")}</tbody></table>` : "";
    const endT = (m, verb) => { const tot = [...m.values()].reduce((a, b) => a + b, 0); return tot ? `<h4>How your ${verb} end</h4><table><tbody>${[...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc({ checkmate: "Checkmate", resignation: "Resignation", time: "On time", abandoned: "Abandoned", other: "Other" }[k] || cap(k))}</td><td>${v}</td><td>${(100 * v / tot).toFixed(0)}%</td></tr>`).join("")}</tbody></table>` : ""; };
    $("#pt-tables").innerHTML = tbl("Hour of day", P.hours) + tbl("Day of the week", P.days) + tbl("Game in a session", P.session) + tbl("After your last game", P.after) + tbl("Opponent's rating", P.opp) + tbl("Game length", P.length) + tbl("Colour", P.color) + endT(P.ends.W, "wins") + endT(P.ends.L, "losses");
  }

  /* ------------------------------------------------------------ immortal games: your best wins */
  const wonBy = (g) => (g.result === "1-0" && g.me === "w") || (g.result === "0-1" && g.me === "b");
  function immortalOf(g) {
    if (!g.me || !wonBy(g) || !g.acc || g.acc[g.me] == null || !g.counts || !g.counts[g.me]) return null;
    const me = g.me, op = me === "w" ? "b" : "w", c = g.counts[me], n = (g.sans || []).length, sw = g.sw || null;
    const bril = c.brilliant || 0, great = c.great || 0, bl = c.blunder || 0, mi = c.mistake || 0, ms = c.miss || 0;
    if (n < 20 && !bril) return null;                                   // a quick win off an early blunder isn't a masterpiece
    if (sw && sw.end < 30 && (g.how === "time" || g.how === "abandoned")) return null;   // won on the clock from a lost position
    const myR = (me === "w" ? g.wr : g.br) || 0, opR = (me === "w" ? g.br : g.wr) || 0, acc = g.acc[me], oacc = g.acc[op];
    const diff = myR && opR ? opR - myR : 0, back = sw && sw.lo <= 20 && sw.lk > 12 ? 2 : sw && sw.lo <= 35 && sw.lk > 12 ? 1 : 0;
    let s = 0.6 * acc + 0.1 * (oacc == null ? 50 : oacc) + 7 * Math.min(bril, 3) + 3 * Math.min(great, 4)
      - 5 * bl - 2.5 * mi - 2 * ms - 0.5 * (c.inaccuracy || 0) + clamp(diff / 25, -8, 12) + [0, 4, 8][back];
    if (!bl && !mi && !ms) s += 4;
    if (g.how === "checkmate") s += 3;
    if (n < 40 && !bril) s -= 4;
    const tags = [];
    if (bril) tags.push({ cls: "brilliant", t: pl(bril, "brilliant move") });
    if (great) tags.push({ cls: "great", t: pl(great, "great move") });
    if (!bl && !mi && !ms) tags.push({ t: c.inaccuracy ? "No mistakes" : "Not a single inaccuracy" });
    if (diff >= 50) tags.push({ t: `Beat a player ${diff} points higher` });
    if (back) tags.push({ t: `Came back from ${sw.lo}% at move ${moveNo(sw.lk).replace(/\.+$/, "")}` });
    if (g.how === "checkmate") tags.push({ t: "Finished with mate" });
    if (bril && n <= 50) tags.push({ t: `Won in ${Math.ceil(n / 2)} moves` });
    const mine = (g.moments || []).filter((mo) => mo.color === me && (mo.cls === "brilliant" || mo.cls === "great"));
    const sig = mine.find((mo) => mo.cls === "brilliant") || mine[0] || null;
    return { g, s, tags, sig, acc, oacc, diff, opR, n };
  }
  let IM = { speed: "all", show: 10 };
  function immortals() {
    return REV.list.map(immortalOf).filter(Boolean).sort((a, b) => b.s - a.s || (b.g.date || "").localeCompare(a.g.date || ""));
  }
  function imBoard(x) {
    const b = new E.Board(); let last = null, badge = null;
    const upto = x.sig ? x.sig.k + 1 : x.g.sans.length;
    for (let i = 0; i < upto; i++) { const m = moveFromSan(b, x.g.sans[i]); if (!m) break; b.push(m); last = [m[0], m[1]]; }
    if (x.sig && last) badge = { sq: last[1], cls: x.sig.cls };
    return miniBoard(b, x.g.me, last, badge);
  }
  function renderImmortal() {
    const box = $("#im-box"); if (!box) return;
    const all = immortals(), mineN = REV.list.filter((g) => g.me).length;
    const speeds = [...new Set(all.map((x) => x.g.speed).filter(Boolean))];
    if (!speeds.includes(IM.speed)) IM.speed = "all";
    const list = all.filter((x) => IM.speed === "all" || x.g.speed === IM.speed);
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    const how = { checkmate: "by mate", resignation: "by resignation", time: "on time", abandoned: "(opponent left)" };
    $("#im-speed").innerHTML = speeds.length > 1 ? ["all"].concat(speeds).map((sp) => `<button data-act="im-speed" data-v="${esc(sp)}" aria-pressed="${IM.speed === sp}">${sp === "all" ? "All" : esc(cap(sp))}</button>`).join("") : "";
    $("#im-speed").hidden = speeds.length < 2;
    $("#im-list").innerHTML = list.length ? list.slice(0, IM.show).map((x, i) => {
      const g = x.g, opp = g.me === "w" ? g.black : g.white, sig = x.sig;
      return `<article class="imm"><button class="imm-b" data-act="rv-moment" data-id="${esc(g.id)}" data-k="${sig ? sig.k : g.sans.length - 1}" aria-label="Replay ${sig ? "the key moment" : "the final position"}">${imBoard(x)}</button>
        <div class="imm-h"><h4><span class="imm-rank">#${i + 1}</span> vs ${esc(opp)}${x.opR ? ` <small>(${x.opR})</small>` : ""}</h4>
        <small>Won ${how[g.how] || ""} as ${g.me === "w" ? "White" : "Black"}${g.speed ? " - " + esc(cap(g.speed)) : ""}${g.date ? " - " + esc(g.date) : ""}</small>
        ${g.opening ? `<small>${esc(g.opening)}</small>` : ""}
        <p class="imm-acc"><b>${x.acc.toFixed(1)}%</b> accuracy${x.oacc != null ? ` <small>opponent ${x.oacc.toFixed(1)}%</small>` : ""}</p></div>
        <div class="imm-x">${x.tags.length ? `<ul class="imm-tags">${x.tags.map((t) => `<li>${t.cls ? icon(t.cls) : ""}${esc(t.t)}</li>`).join("")}</ul>` : ""}
        ${sig ? `<p class="small">Key moment: <b>${esc(moveNo(sig.k) + " " + sig.san)}</b> (${esc(RVW.LABEL[sig.cls].toLowerCase())})</p>` : ""}
        <div class="row"><button class="btn sm" data-act="rv-open" data-id="${esc(g.id)}">Review</button>${sig ? `<button class="btn ghost sm" data-act="rv-moment" data-id="${esc(g.id)}" data-k="${sig.k}">Key moment</button>` : ""}<button class="btn ghost sm" data-act="im-pgn" data-id="${esc(g.id)}">Copy PGN</button>${g.link ? `<a class="btn ghost sm" href="${esc(g.link)}" target="_blank" rel="noopener">Open on site</a>` : ""}</div></div></article>`;
    }).join("") : `<div class="im-empty"><p class="empty">${!mineN ? "Analyse your games and your best wins show up here." : all.length ? "No wins at this speed yet." : `None of your ${pl(mineN, "analysed game")} is a win that qualifies yet (wins of 10+ moves, or shorter ones with a brilliant move).`}</p>
      ${!mineN ? `<div class="row"><button class="btn" data-act="all-go">Analyse all my games</button></div>` : ""}</div>`;
    $("#im-more").hidden = list.length <= IM.show;
    $("#im-n").textContent = all.length ? `${pl(all.length, "win")} ranked from ${pl(mineN, "analysed game")}` : "";
  }
  function pgnOfReview(g) {
    const h = [["Event", "Opening Gym export"], ["Date", (g.date || "????.??.??").replace(/-/g, ".")], ["White", g.white || "?"], ["Black", g.black || "?"], ["Result", g.result || "*"]];
    if (g.wr) h.push(["WhiteElo", String(g.wr)]); if (g.br) h.push(["BlackElo", String(g.br)]);
    if (g.opening) h.push(["Opening", g.opening]); if (g.link) h.push(["Link", g.link]);
    return h.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join("\n") + "\n\n" + E.numbered(g.sans) + " " + (g.result || "*") + "\n";
  }
  async function copyText(text, what) {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied`); return; } catch (e) { /* fall back below */ }
    const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    t.remove(); toast(ok ? `${what} copied` : `Couldn't copy the ${what} here`);
  }

  function rvOpenStored(id, k) {
    const g = findReview(id); if (!g) return;
    openReview({ id: g.id, sans: g.sans, white: g.white, black: g.black, wr: g.wr, br: g.br, result: g.result, date: g.date, time: g.time, speed: g.speed, opening: g.opening, link: g.link, me: g.me, clk: g.clk, tc: g.tc, how: g.how }, k);
  }
  async function restoreImport() {
    let o = await IDB.get("pgn");
    if (!o) { try { o = JSON.parse(localStorage.getItem(PGN_KEY) || "null"); } catch (e) { o = null; } if (o) { await IDB.set("pgn", o); try { localStorage.removeItem(PGN_KEY); } catch (e) { /* ok */ } } }
    if (!o || !o.text || lastAnalysis) return;
    const an = await analyzeGames(o.text, o.user || "");
    if (!an.games.length || lastAnalysis) return;
    lastAnalysis = { an, rep: buildReport(an) };
    if ($("#gm-user") && !$("#gm-user").value) $("#gm-user").value = an.user;
    if (route === "games" || route === "today" || route === "courses") render();
    refreshRecs({ quiet: true });
  }

  /* ------------------------------------------------------------ puzzles from your own games */
  // kinds: "check" = blunder check (find a safe move where you blundered), "win" = a win you missed, "fame" = guess your own brilliant/great move
  const KIND = {
    check: { name: "Blunder check", verb: "Find a safe move", blurb: "Positions where you blundered. Find a move that keeps your position." },
    win: { name: "Missed wins", verb: "Find the winning move", blurb: "Chances you missed after your opponent slipped. Find the win this time." },
    fame: { name: "Hall of fame", verb: "Guess your move", blurb: "Your brilliant and great moves. Can you find them again?" },
  };
  let PZ = null, PB = null, pzFilterTheme = null;

  function moveFromSan(board, san) { try { return board.parse(san); } catch (e) { return null; } }
  // rebuild a stored review's moments with puzzle details (themes, solution lines) when its analysis is kept
  function momentsFor(rp, ev, rv, me, descOfK) {
    const out = [];
    rv.recs.forEach((r, k) => {
      if (!NOTABLE.includes(r.cls)) return;
      const d = descOfK(k);
      const alt = r.b2 && r.w2 != null && r.wb - r.w2 < 3 ? r.b2 : null;
      const mo = { k, cls: r.cls, color: r.color, san: r.san, uci: r.uci, top: r.top, best: d.bestSan, alt, text: d.text, wb: Math.round(r.wb), wa: Math.round(r.wa), ph: RVW.phaseOf(rp, k), v: 2 };
      if (r.color === me) {
        if (r.cls === "blunder" || r.cls === "mistake") mo.theme = RVW.slipTheme(rp, ev, k);
        else if (r.cls === "miss") mo.theme = RVW.chanceTheme(rp, ev, k);
        if (r.cls === "miss") { const wl = RVW.winningLine(rp, ev, k); mo.line = wl.ucis; mo.mate = wl.mate || null; }
        const top = r.top ? RVW.uciMove(rp.pos[k].board, r.top) : null;
        if (top) { const c = rp.pos[k].board.copy(); const cap = !!c.b[top[1]]; c.push(top); mo.quiet = !cap && !c.inCheck(); }
        if (r.sac) mo.sac = r.sac.piece;
      }
      out.push(mo);
    });
    return out;
  }
  // Reviews keep the engine's numbers, so when the grading rules improve every saved game is graded again
  // (a few games at a time, so the page stays responsive). CLS_V goes up whenever classify() changes.
  const CLS_V = 6;
  let UPG = null;
  function upgradeReviews() {
    if (UPG) return UPG;
    const todo = REV.list.filter((g) => (g.ev || g.hasEv) && g.sans && g.cv !== CLS_V);
    if (!todo.length) return Promise.resolve();
    UPG = new Promise((done) => {
      let i = 0;
      const step = async () => {
        const t0 = performance.now();
        while (i < todo.length && performance.now() - t0 < 30) {
          const g = todo[i++];
          try {
            const ev = g.ev || await IDB.get("ev:" + g.id);
            if (!ev) { g.hasEv = false; continue; }
            if (g.ev) { IDB.set("ev:" + g.id, g.ev); delete g.ev; g.hasEv = true; }
            g.ev = ev;      // just for this pass
            const rp = RVW.replay(g.sans);
            if (g.ev.length !== rp.moves.length) { g.cv = CLS_V; delete g.ev; continue; }
            const rv = RVW.classify(rp, g.ev, (epd) => bookSet().has(epd)), cache = [];
            g.counts = rv.counts;
            g.acc = { w: rv.acc.w == null ? null : Math.round(rv.acc.w * 10) / 10, b: rv.acc.b == null ? null : Math.round(rv.acc.b * 10) / 10 };
            g.ph = phaseAcc({ rp, rv }); g.sw = swingOf(rv, g.me || null);
            g.moments = momentsFor(rp, g.ev, rv, g.me || null, (k) => cache[k] || (cache[k] = RVW.describe(rp, g.ev, rv, k, g.me || null)));
            g.moments.forEach((m) => { m.clk = g.clk ? g.clk[m.k] : null; });
            g.cv = CLS_V; delete g.ev;
          } catch (e) { g.cv = CLS_V; delete g.ev; }
        }
        if (i < todo.length) { setTimeout(step, 0); return; }
        saveReviews(true); syncMistakes(); UPG = null;
        if (route === "games" || route === "puzzles" || route === "today") render();
        done();
      };
      step();
    });
    return UPG;
  }

  function puzzleDiff(p, g) {
    let d = (g.me === "w" ? g.wr : g.br) || state.puz.r || 1200;
    if (p.kind === "check") { d -= 150; if (p.theme === "fork" || p.theme === "tactic") d += 120; if (p.theme === "allowed-mate") d += 60; }
    else if (p.kind === "win") {
      if (p.n >= 3) d += 150; if (p.n >= 5) d += 150;
      if (p.theme === "free-material") d -= 150; if (p.theme === "missed-fork" || p.theme === "missed-tactic") d += 100;
      if (p.mate >= 3) d += 120; if (p.quiet) d += 100;
    }
    return clamp(Math.round(d), 400, 2800);
  }
  let PUZ_CACHE = null;
  function allPuzzles() {
    if (PUZ_CACHE && PUZ_CACHE.rev === REV.list) return PUZ_CACHE.list;
    const list = [];
    const skip = state.puz.x || {};
    for (const g of REV.list) {
      if (!g.me) continue;
      for (const mo of g.moments || []) {
        if (mo.color !== g.me || skip[g.id + ":" + mo.k]) continue;
        const kind = mo.cls === "brilliant" || mo.cls === "great" ? "fame" : mo.cls === "miss" ? "win" : mo.cls === "blunder" || mo.cls === "mistake" ? "check" : null;
        if (!kind) continue;
        const p = { id: g.id + ":" + mo.k, kind, g, mo, k: mo.k, side: g.me, theme: kind === "fame" ? "fame" : mo.theme || (kind === "win" ? "missed-plan" : "positional"),
          line: kind === "win" && mo.line && mo.line.length ? mo.line : null, mate: mo.mate || null, quiet: !!mo.quiet, opp: g.me === "w" ? g.black : g.white };
        p.n = p.line ? p.line.length : 1;
        p.D = puzzleDiff(p, g);
        list.push(p);
      }
    }
    PUZ_CACHE = { rev: REV.list, list };
    return list;
  }
  const pzItem = (id) => state.puz.it[id] || null;
  function pzDue(p) { const it = pzItem(p.id); return !!it && it.d <= TODAY(); }
  function puzzleQueue(f, size) {
    const t = TODAY();
    const pool = allPuzzles().filter((p) => (f.kind ? p.kind === f.kind : f.ids || p.kind !== "fame") && (!f.theme || p.theme === f.theme) && (!f.ids || f.ids.includes(p.id)));
    if (f.ids) return f.ids.map((id) => pool.find((p) => p.id === id)).filter(Boolean);
    const due = pool.filter((p) => pzDue(p)).sort((a, b) => pzItem(a.id).d - pzItem(b.id).d);
    const fresh = pool.filter((p) => !pzItem(p.id));
    // new ones: your weakest themes first, then newest games
    const weak = themeStats();
    fresh.sort((a, b) => ((weak[a.theme] || {}).score ?? 0.5) - ((weak[b.theme] || {}).score ?? 0.5) || b.g.when - a.g.when);
    let out = due.concat(fresh);
    if (f.anyOrder && !out.length) out = pool.filter((p) => pzItem(p.id) && pzItem(p.id).d > t).sort((a, b) => pzItem(a.id).d - pzItem(b.id).d);
    return out.slice(0, size || 10);
  }
  function themeStats() {
    const out = {};
    for (const p of allPuzzles()) { if (p.kind === "fame") continue; const o = out[p.theme] || (out[p.theme] = { n: 0, kind: p.kind, theme: p.theme }); o.n++; }
    for (const th in out) {
      const h = state.puz.th[th] || [];
      out[th].tries = h.length; out[th].score = h.length ? h.reduce((a, b) => a + b, 0) / h.length : null;
      const half = Math.floor(h.length / 2);
      out[th].trend = h.length >= 6 ? (h.slice(half).reduce((a, b) => a + b, 0) / (h.length - half)) - (h.slice(0, half).reduce((a, b) => a + b, 0) / half) : 0;
    }
    return out;
  }
  function pzStartRating() {
    // puzzles are Lichess-rated, so start from your game rating on the Lichess scale (Chess.com ratings converted)
    let lv = null; try { lv = myLevel(); } catch (e) { /* no games yet */ }
    if (lv && lv.lr) return clamp(Math.round(lv.lr), 600, 2600);
    const rs = REV.list.filter((g) => g.me).map((g) => (g.me === "w" ? g.wr : g.br)).filter((x) => x > 0);
    return rs.length ? clamp(toLichess(Math.round(rs.reduce((a, b) => a + b, 0) / rs.length), "chesscom", "blitz"), 600, 2600) : 1500;
  }
  function pzRecord(p, ok) {
    const P = state.puz, t = TODAY();
    const it = P.it[p.id] || { e: 2.5, r: 0, i: 0, d: t, n: 0, ok: 0, last: -1 };
    const rated = it.last !== t && p.kind !== "fame";
    let delta = 0;
    if (rated) {
      if (P.r == null) { P.r = pzStartRating(); if (PZ && PZ.r0 == null) PZ.r0 = P.r; }
      const exp = 1 / (1 + Math.pow(10, (p.D - P.r) / 400)), K = P.n < 20 ? 40 : 24;
      delta = Math.round(K * ((ok ? 1 : 0) - exp));
      P.r = clamp(P.r + delta, 100, 3200); P.n++;
      const last = P.hist[P.hist.length - 1];
      if (last && last[0] === t) last[1] = P.r; else P.hist.push([t, P.r]);
      if (P.hist.length > 400) P.hist.splice(0, P.hist.length - 400);
      const h = P.th[p.theme] || (P.th[p.theme] = []); h.push(ok ? 1 : 0); if (h.length > 20) h.shift();
    }
    it.n++; if (ok) it.ok++;
    if (!ok) { it.r = 0; it.i = 0; it.e = Math.max(1.3, it.e - 0.2); it.d = t + 1; }
    else { it.i = it.r === 0 ? 1 : it.r === 1 ? 3 : Math.round(it.i * it.e); it.r++; it.e = Math.min(3, it.e + 0.05); it.d = t + it.i; }
    it.last = t; P.it[p.id] = it;
    if (p.kind === "fame" && ok) P.fame[p.id] = 1;
    const d = dayRec(); d.done++; if (ok) d.ok++;
    touch();
    return { delta, rated };
  }

  /* --- playing a puzzle */
  function startPuzzles(f, title) {
    const q = puzzleQueue(f, f.size || 10);
    if (!q.length) { toast(allPuzzles().length ? "Nothing due here right now. Come back tomorrow, or train another theme." : "Review some of your games first: your blunders and misses become puzzles."); return; }
    PZ = { f, title, q, i: -1, results: [], r0: state.puz.r, retry: [], solved: 0 };
    go("puzzles");
    nextPuzzle();
  }
  function pzBoardAt(p) { const b = new E.Board(); for (let i = 0; i < p.k; i++) { const m = moveFromSan(b, p.g.sans[i]); if (!m) return null; b.push(m); } return b; }
  function nextPuzzle() {
    if (PZ.i + 1 >= PZ.q.length && PZ.retry.length) { PZ.q.push(...PZ.retry); PZ.retry = []; }
    PZ.i++;
    if (PZ.i >= PZ.q.length) { PZ.cur = null; PZ.finished = true; renderPuzzles(); SND.play("best"); return; }
    const p = PZ.q[PZ.i], b = pzBoardAt(p);
    if (!b) return nextPuzzle();
    const pm = p.k > 0 ? moveFromSan(pzBoardAt({ g: p.g, k: p.k - 1 }) || new E.Board(), p.g.sans[p.k - 1]) : null;
    PZ.cur = { p, start: b.copy(), board: b, step: 0, failed: false, hints: 0, done: false, msg: null, kindMsg: "", again: PZ.q.indexOf(p) < PZ.i, last: pm ? [pm[0], pm[1]] : null };
    PZ.cur.last0 = PZ.cur.last;
    PB.interactive = true;
    const pb = p.k > 0 ? pzBoardAt({ g: p.g, k: p.k - 1 }) : null;
    PB.histReset([pb && pm ? { b: pb } : null, { b, last: PZ.cur.last }]);
    PB.set(b, p.side, PZ.cur.last, {});
    if (pb && pm) PB.playIn(480);
    renderPuzzles();
    if (p.kind !== "fame" && p.g.str === "fast" && !state.puz.vf[p.id]) verifyPuzzle(PZ.cur);
  }
  // games scanned at Fast strength: double-check a puzzle at Standard depth before it counts
  async function verifyPuzzle(c) {
    const p = c.p; c.busy = true; PB.interactive = false;
    pzSay("Double-checking this position with a deeper search...", "info");
    let bad = false;
    try {
      const lim = RVW.STRENGTH.standard;
      const best = await probe().analyse(c.start.fen(), { depth: lim.depth, movetime: lim.movetime, multipv: 1 });
      const top = best.lines[0] || { cp: 0, pv: [] }, wb = RVW.winPct(top);
      let wa = wb;
      if ((top.pv || [])[0] !== p.mo.uci) { const pl = await probe().analyse(c.start.fen(), { depth: lim.depth, movetime: lim.movetime, multipv: 1, searchmoves: p.mo.uci }); wa = RVW.winPct(pl.lines[0] || { cp: 0 }); }
      bad = wb - wa < 8;
    } catch (e) { PROBE = null; }
    if (!PZ || PZ.cur !== c) return;
    c.busy = false;
    if (bad) { state.puz.x[p.id] = 1; PUZ_CACHE = null; touch(); toast("A deeper check found your game move was fine there, so that puzzle was dropped."); nextPuzzle(); return; }
    state.puz.vf[p.id] = 1; touch();
    c.msg = null; PB.interactive = true; PB.render(); renderPzSide();
  }
  function pzSay(text, kind, extra) { if (!PZ || !PZ.cur) return; PZ.cur.msg = { text, kind: kind || "", extra: extra || "" }; renderPzSide(); }
  function pzExpected() { const c = PZ.cur, p = c.p; return p.kind === "win" && p.line ? p.line[c.step * 2] : p.kind === "fame" ? p.mo.uci : p.mo.top; }
  // judge a move the puzzle didn't expect: winning chances AND centipawns, because in a won position
  // win chances barely move even when a queen is given away (or a quick mate is let go)
  async function engineLoss(board, uci) {
    // as deep as the review's second look: a shallow search misses sacrifices that work (and ones that don't)
    const depth = Math.min((RVW.VERIFY[strength()] || RVW.VERIFY.standard).depth, 18), eng = probe();
    const best = await eng.analyse(board.fen(), { depth, movetime: 3000, multipv: 1 });
    const mine = await eng.analyse(board.fen(), { depth, movetime: 3000, multipv: 1, searchmoves: uci });
    const lb = best.lines[0] || { cp: 0 }, lm = mine.lines[0] || { cp: 0 };
    const cp = (l) => (l.mate != null ? (l.mate > 0 ? 5000 : -5000) : clamp(l.cp, -5000, 5000));
    const wb = RVW.winPct(lb), wa = RVW.winPct(lm), white = board.white;
    const matLost = RVW.settled(RVW.playLine(board, lb.pv || [], 8), white) - RVW.settled(RVW.playLine(board, lm.pv && lm.pv.length ? lm.pv : [uci], 8), white);
    const cpLoss = cp(lb) - cp(lm);
    // the same test the review uses: worse by 2.5+ pawns AND material really given up
    return { wb, wa, loss: Math.max(0, wb - wa), cpLoss, matLost, gives: cpLoss >= 250 && matLost >= 2.5, mateBest: lb.mate > 0 ? lb.mate : null, mateMine: lm.mate > 0 ? lm.mate : null };
  }
  async function onPuzzleMove(m) {
    const c = PZ && PZ.cur; if (!c || c.done || c.busy) return;
    const p = c.p, u = E.uci(m), san = c.board.san(m), before = c.board.copy();
    const after = before.copy(); after.push(m);
    const mates = after.inCheck() && !after.moves().length;
    const show = () => { moveSound(before, m); PB.interactive = false; PB.set(after, p.side, [m[0], m[1]], { anim: !PB.dragged }); };
    const undo = (ms) => setTimeout(() => { if (PZ && PZ.cur === c && !c.done) { PB.interactive = true; PB.set(c.board, p.side, c.last, {}); } }, ms || 900);
    const exp = pzExpected();
    let ok = u === exp || (p.kind === "check" && u === p.mo.alt) || (p.kind === "fame" && u === p.mo.top) || (p.kind === "win" && mates);
    if (ok) {
      show();
      const lastStep = p.kind !== "win" || !p.line || c.step * 2 + 1 >= p.line.length || mates;
      if (!lastStep) {
        c.board = after; c.busy = true; PB.flash("ok"); PB.rec(after, [m[0], m[1]]);
        pzSay(`${san} - yes! Keep going.`, "ok");
        setTimeout(() => {
          if (!PZ || PZ.cur !== c) return;
          const rm = RVW.uciMove(c.board, p.line[c.step * 2 + 1]);
          if (!rm) { c.busy = false; return pzSolved(c, san, "", m); }
          const rsan = c.board.san(rm);
          moveSound(c.board, rm); c.board.push(rm); c.last = [rm[0], rm[1]]; c.step++; c.busy = false;
          PB.rec(c.board, c.last);
          PB.interactive = true; PB.set(c.board, p.side, c.last, { anim: true });
          pzSay(`${san} - yes! Your opponent replies ${rsan}. Find the next move.`, "ok");
        }, 600);
        return;
      }
      c.board = after;
      return pzSolved(c, san, mates ? "Checkmate!" : "", m);
    }
    // not the stored answer: the game move, or something the engine has to judge
    show();
    if (u === p.mo.uci && p.kind !== "fame") {
      PB.flash("no"); SND.play("bad"); c.failed = true;
      pzSay(p.kind === "win" ? `${san} is what you played in the game, and it let the chance slip. Try again.` : `${san} is what you played in the game: it was a ${p.mo.cls}. Try again.`, "no", "retry");
      return undo(1800);
    }
    if (mates && p.kind !== "fame") { c.board = after; return pzSolved(c, san, "Checkmate!", m); }
    if (p.kind === "check" || (p.kind === "win" && c.step === 0)) {
      c.busy = true; pzSay(`Checking ${san} with the engine...`, "info");
      let res = null;
      try { res = await engineLoss(before, u); } catch (e) { PROBE = null; }
      c.busy = false;
      if (!PZ || PZ.cur !== c) return;
      if (res) {
        const keepsMate = !res.mateBest || !!res.mateMine;
        if (p.kind === "check" && res.loss < 5 && !res.gives) { c.board = after; return pzSolved(c, san, `${san} is safe: your chances stay at ${Math.round(res.wa)}% (the engine's choice was ${p.mo.best}).`, m); }
        if (p.kind === "win" && keepsMate && res.loss < 3 && res.wa >= 60 && !res.gives) { c.board = after; return pzSolved(c, san, `${san} works too: ${res.mateMine ? `it still mates in ${res.mateMine}` : `your chances are ${Math.round(res.wa)}%`}.`, m); }
        PB.flash("no"); SND.play("bad"); c.failed = true;
        const pawns = Math.round(res.matLost);
        pzSay(p.kind === "check"
          ? (res.loss >= 5 ? `${san} still costs you: your chances would drop from ${Math.round(res.wb)}% to ${Math.round(res.wa)}%. Try again.` : `${san} keeps you winning, but it gives away about ${pawns} pawn${pawns === 1 ? "" : "s"}' worth of material. Find a move that doesn't. Try again.`)
          : (res.mateBest && !res.mateMine ? `${san} doesn't mate: there's a forced mate here. Try again.` : (res.gives ? `${san} isn't the win: the best move gains about ${pawns} more pawn${pawns === 1 ? "" : "s"}' worth. Try again.` : `${san} isn't the win: your chances would be ${Math.round(res.wa)}% instead of ${Math.round(res.wb)}%. Try again.`)), "no", "retry");
        return undo(1400);
      }
    }
    PB.flash("no"); SND.play("bad"); c.failed = true;
    pzSay(p.kind === "fame" ? `Not this one. Try again.` : `${san} isn't it. Try again.`, "no", "retry");
    undo(1100);
  }
  function pzSolved(c, san, note, m) {
    const p = c.p; c.done = true; PB.interactive = false; PB.flash("ok"); SND.play("ok");
    PB.rec(c.board, m ? [m[0], m[1]] : c.last);
    const clean = !c.failed && !c.hints;
    const res = c.again ? { delta: 0, rated: false } : pzRecord(p, clean);
    if (clean) PZ.solved++;
    if (!clean && !c.again && p.kind !== "fame") PZ.retry.push(p);
    PZ.results.push({ p, ok: clean, delta: res.delta });
    const head = p.kind === "fame" ? `${san} - you found it again!` : clean ? `${san} - solved!` : c.hints ? `${san} - solved, with help.` : `${san} - solved on a second try.`;
    c.msg = { text: head, kind: "ok", extra: "done", note: note || "", delta: res.rated ? res.delta : null };
    renderPzSide();
    if (p.kind === "fame" && m) setTimeout(() => { if (PZ && PZ.cur === c) PB.set(c.board, p.side, [m[0], m[1]], { badge: { sq: m[1], cls: p.mo.cls, label: RVW.LABEL[p.mo.cls] } }); }, 260);
  }
  function pzShow() {
    const c = PZ && PZ.cur; if (!c || c.done) return;
    const p = c.p; c.failed = true; c.done = true; PB.interactive = false;
    const ucis = p.kind === "win" && p.line ? p.line.slice(c.step * 2) : [pzExpected()];
    let b = c.board.copy(), i = 0;
    const res = c.again ? { delta: 0, rated: false } : pzRecord(p, false);
    if (!c.again && p.kind !== "fame") PZ.retry.push(p);
    PZ.results.push({ p, ok: false, delta: res.delta });
    const sans = RVW.playLine(c.board, ucis, 9).sans;
    c.msg = { text: `The answer: ${E.numbered(sans, p.k + c.step * 2)}`, kind: "no", extra: "done", delta: res.rated ? res.delta : null };
    renderPzSide();
    const tick = () => {
      if (!PZ || PZ.cur !== c || i >= ucis.length) return;
      const m = RVW.uciMove(b, ucis[i]); if (!m) return;
      if (PB.view < 0) moveSound(b, m); b.push(m); i++;
      PB.rec(b, [m[0], m[1]]);
      PB.set(b.copy(), p.side, [m[0], m[1]], { anim: true, arrows: [] });
      setTimeout(tick, 750);
    };
    setTimeout(tick, 250);
  }
  function pzHint() {
    const c = PZ && PZ.cur; if (!c || c.done) return;
    c.hints++;
    const p = c.p, exp = RVW.uciMove(c.board, pzExpected());
    if (c.hints === 1) {
      const tip = p.kind === "fame" ? `It was a ${RVW.LABEL[p.mo.cls].toLowerCase().replace(/ move$/, "")} move${p.mo.sac ? `: you gave up your ${RVW.PIECE[p.mo.sac]}` : ""}.` : (RVW.THEMES[p.theme] || {}).tip || "Look at checks, captures and threats.";
      pzSay(`Hint: ${tip}`, "info");
    } else if (exp) {
      PB.set(c.board, p.side, c.last, { marks: { [exp[0]]: "hint" } });
      pzSay(`Hint: move the ${RVW.PIECE[c.board.b[exp[0]].toLowerCase()]} on ${E.sqName(exp[0])}.`, "info");
    }
  }
  function pzWatch() {
    const c = PZ && PZ.cur; if (!c) return;
    const p = c.p; let b = c.start.copy(), i = 0;
    const sans = p.g.sans.slice(p.k, p.k + 7);
    PB.histReset([{ b, last: c.last0 }]);
    const tick = () => {
      if (!PZ || PZ.cur !== c || i >= sans.length) return;
      const m = moveFromSan(b, sans[i]); if (!m) return;
      if (PB.view < 0) moveSound(b, m); b.push(m);
      PB.rec(b, [m[0], m[1]]);
      PB.set(b.copy(), p.side, [m[0], m[1]], { anim: true, badge: i === 0 ? { sq: m[1], cls: p.mo.cls } : null });
      i++; setTimeout(tick, 900);
    };
    tick();
  }

  /* --- puzzles screen */
  function lineChart(el, pts, o) {
    // pts: [{y, label}] ; o: {min, max, fmt, name}
    if (el._ro) el._ro.disconnect();
    el.innerHTML = `<div class="lc"><svg aria-hidden="true"></svg><div class="lc-tip" hidden></div></div>`;
    const svg = el.querySelector("svg"), tip = el.querySelector(".lc-tip"), box = el.querySelector(".lc");
    const fmt = o.fmt || ((v) => String(Math.round(v)));
    let geo = null, cur = -1;
    const draw = () => {
      const W = box.clientWidth, H = o.h || 170; if (!W) return;
      const padL = 40, padR = 12, padT = 12, padB = 24;
      const ys = pts.map((p) => p.y), lo = o.min != null ? o.min : Math.min(...ys), hi = o.max != null ? o.max : Math.max(...ys);
      const span = Math.max(1, hi - lo), y0 = lo - span * 0.12, y1 = hi + span * 0.12;
      const X = (i) => padL + (pts.length > 1 ? (i / (pts.length - 1)) * (W - padL - padR) : (W - padL - padR) / 2);
      const Y = (v) => padT + (1 - (v - y0) / (y1 - y0)) * (H - padT - padB);
      const ticks = [lo, (lo + hi) / 2, hi].filter((v, i, a) => a.indexOf(v) === i);
      const path = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
      const lastI = pts.length - 1;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
      svg.innerHTML = ticks.map((v) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="lc-grid"/><text x="${padL - 6}" y="${(Y(v) + 4).toFixed(1)}" class="lc-ax" text-anchor="end">${esc(fmt(v))}</text>`).join("") +
        `<text x="${padL}" y="${H - 6}" class="lc-ax">${esc(pts[0].label)}</text>${lastI > 0 ? `<text x="${W - padR}" y="${H - 6}" class="lc-ax" text-anchor="end">${esc(pts[lastI].label)}</text>` : ""}` +
        `<path d="${path}" class="lc-line"/>${pts.length <= 60 ? pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="4" class="lc-dot"/>`).join("") : `<circle cx="${X(lastI).toFixed(1)}" cy="${Y(pts[lastI].y).toFixed(1)}" r="4" class="lc-dot"/>`}` +
        `<line class="lc-x" y1="${padT}" y2="${H - padB}" x1="-10" x2="-10"/><circle class="lc-h" r="5" cx="-10" cy="-10"/>`;
      geo = { X, Y, W, H, padL, padR };
      if (cur >= 0) show(cur);
    };
    const show = (i) => {
      if (!geo || i < 0) return;
      cur = i; const x = geo.X(i), y = geo.Y(pts[i].y);
      const xl = svg.querySelector(".lc-x"), hc = svg.querySelector(".lc-h");
      xl.setAttribute("x1", x); xl.setAttribute("x2", x); hc.setAttribute("cx", x); hc.setAttribute("cy", y);
      tip.hidden = false; tip.innerHTML = "";
      const b = document.createElement("b"); b.textContent = fmt(pts[i].y); const s = document.createElement("span"); s.textContent = pts[i].label + (pts[i].note ? " - " + pts[i].note : "");
      tip.append(b, s);
      tip.style.left = clamp(x - tip.offsetWidth / 2, 0, geo.W - tip.offsetWidth) + "px"; tip.style.top = Math.max(0, y - tip.offsetHeight - 12) + "px";
    };
    const hide = () => { cur = -1; tip.hidden = true; const xl = svg.querySelector(".lc-x"), hc = svg.querySelector(".lc-h"); if (xl) { xl.setAttribute("x1", -10); xl.setAttribute("x2", -10); } if (hc) hc.setAttribute("cx", -10); };
    box.tabIndex = 0; box.setAttribute("role", "img"); box.setAttribute("aria-label", o.name + ". Use the arrow keys to read values.");
    box.addEventListener("pointermove", (e) => { if (!geo) return; const r = box.getBoundingClientRect(), x = e.clientX - r.left; let bi = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.abs(geo.X(i) - x); if (d < bd) { bd = d; bi = i; } }); show(bi); });
    box.addEventListener("pointerleave", hide); box.addEventListener("blur", hide);
    box.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); show(clamp((cur < 0 ? pts.length - 1 : cur) + (e.key === "ArrowRight" ? 1 : -1), 0, pts.length - 1)); } });
    el._ro = new ResizeObserver(draw); el._ro.observe(box);
    draw();
  }
  function miniBoard(b, orient, last, badge) {
    let h = "";
    for (let i = 0; i < 64; i++) {
      const r = Math.floor(i / 8), f = i % 8, sq = orient === "w" ? (7 - r) * 8 + f : r * 8 + (7 - f), p = b.b[sq];
      const cls = ["sq", (f + r) % 2 ? "dk" : "lt"]; if (last && (sq === last[0] || sq === last[1])) cls.push("last");
      h += `<div class="${cls.join(" ")}">${p ? pcHtml(p) : ""}${badge && badge.sq === sq ? `<span class="badge c-${badge.cls}">${ICON[badge.cls]}</span>` : ""}</div>`;
    }
    return `<div class="board mini-b" aria-hidden="true">${h}</div>`;
  }
  function renderPuzzles() {
    fitBoards();
    const scr = "puzzles:" + !!(LP || (PZ && (PZ.cur || PZ.finished)));
    if (route === "puzzles" && scr !== lastScreen) { lastScreen = scr; window.scrollTo(0, 0); }
    const playing = !!(PZ && (PZ.cur || PZ.finished));
    $("#lp-play").hidden = !LP;
    $("#pz-hub").hidden = playing || !!LP; $("#pz-play").hidden = !playing || !!LP;
    if (LP) { renderLpSide(); return; }
    if (playing) { $("#pz-title").textContent = PZ.title; renderPzSide(); if (PZ.finished) { PB.interactive = false; } return; }
    renderPzHub();
  }
  function renderPzSide() {
    const box = $("#pz-side"); if (!PZ) return;
    if (PZ.finished) {
      const ok = PZ.results.filter((x) => x.ok).length, dr = state.puz.r != null && PZ.r0 != null ? state.puz.r - PZ.r0 : null;
      box.innerHTML = `<h3>Set complete</h3><p class="big">${ok}/${PZ.results.length}</p><p>solved first try${dr != null && dr !== 0 ? ` - puzzle rating ${dr > 0 ? "+" : ""}${dr} (now ${state.puz.r})` : ""}.</p>
        <ul class="plain small">${PZ.results.map((x) => `<li>${x.ok ? "Solved" : "Missed"}: ${esc(KIND[x.p.kind].name)}, ${esc((RVW.THEMES[x.p.theme] || { name: "your best moves" }).name)} - vs ${esc(x.p.opp)}${x.delta ? ` (${x.delta > 0 ? "+" : ""}${x.delta})` : ""}</li>`).join("")}</ul>
        <div class="row"><button class="btn" data-act="pz-more">More puzzles</button><button class="btn ghost" data-act="pz-hub">Back to puzzles</button></div>`;
      return;
    }
    const c = PZ.cur; if (!c) return;
    const p = c.p, th = RVW.THEMES[p.theme], g = p.g;
    const ctx = p.kind === "fame" ? `Your ${RVW.LABEL[p.mo.cls].toLowerCase().replace(/ move$/, "")} move vs ${p.opp}${g.date ? " (" + g.date + ")" : ""}` : `vs ${p.opp}${g.date ? " (" + g.date + ")" : ""}, move ${moveNo(p.k)}`;
    const task = p.kind === "check" ? `You played ${p.mo.san} here and it was a ${p.mo.cls}. Find a move that keeps your position.` :
      p.kind === "win" ? `Your opponent just slipped and you missed it. Find the ${p.mate ? "mate" : "winning move"}${p.n > 1 ? ` (${Math.ceil(p.n / 2)} moves)` : ""}.` :
      `You found a ${RVW.LABEL[p.mo.cls].toLowerCase().replace(/ move$/, "")} move here. Can you find it again?`;
    const m = c.msg;
    box.innerHTML = `<p class="ctx">${esc(KIND[p.kind].name)} - ${esc(p.kind === "fame" ? RVW.LABEL[p.mo.cls] : th ? th.name : "")}${p.kind !== "fame" ? ` - rated ${p.D}` : ""}</p>
      <p class="who">${p.side === "w" ? "White" : "Black"} to play</p>
      <p class="small">${esc(ctx)}</p>
      <div id="pz-fb" class="fb ${m ? esc(m.kind) : ""}">${m ? `<p>${esc(m.text)}${m.delta != null ? ` <b class="dl ${m.delta >= 0 ? "up" : "dn"}">${m.delta >= 0 ? "+" : ""}${m.delta}</b>` : ""}</p>${m.note ? `<p class="why">${esc(m.note)}</p>` : ""}${m.extra === "done" ? `<p class="why">${p.kind === "fame" ? "" : "In your game: "}${esc(p.mo.text)}</p>` : ""}` : `<p>${esc(task)}</p>`}</div>
      <div class="row tools">${m && m.extra === "done" ? `<button class="btn" data-act="pz-next" id="pz-next">Next</button>${p.kind === "fame" ? `<button class="btn ghost" data-act="pz-watch">Watch the game</button>` : ""}<button class="btn ghost" data-act="pz-review">Open in review</button>` :
        `<button class="btn ghost" data-act="pz-hint">Hint</button><button class="btn ghost" data-act="pz-show">Show solution</button>`}</div>
      <p class="small">Puzzle ${PZ.i + 1} of ${PZ.q.length} - ${PZ.solved} solved first try${state.puz.r != null ? ` - rating ${state.puz.r}` : ""}</p>
      <p class="small rc-tip">Tip: right-click squares to mark them, or right-drag to draw arrows.</p>`;
    const nb = $("#pz-next"); if (nb) nb.focus({ preventScroll: true });
  }
  let rushSrc = "mix", rushTheme = "fork";
  function renderPzHub() {
    const all = allPuzzles(), P = state.puz;
    $$("#pz-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === pzTab));
    $$("[data-pt]").forEach((d) => (d.hidden = d.dataset.pt !== pzTab));
    // rating header
    $("#pz-r").textContent = P.r != null ? P.r : "-";
    const wk = P.hist.filter((h) => h[0] >= TODAY() - 7), ch = P.r != null && wk.length ? P.r - (P.hist.filter((h) => h[0] < TODAY() - 7).slice(-1)[0] || P.hist[0])[1] : 0;
    $("#pz-rnote").innerHTML = P.r == null ? "Solve a puzzle to get a rating" : ch ? `<span class="dl ${ch > 0 ? "up" : "dn"}">${ch > 0 ? "+" : ""}${ch}</span> this week` : `${P.n} rated puzzles`;
    if (pzTab === "overview") {
      const pts = P.hist.map(([d, r]) => ({ y: r, label: fmtDay(d) }));
      $("#pz-chartbox").hidden = pts.length < 2;
      if (pts.length >= 2) { lineChart($("#pz-chart"), pts, { name: "Puzzle rating by day", h: 160 }); $("#pz-table").innerHTML = `<table><thead><tr><th>Day</th><th>Rating</th></tr></thead><tbody>${P.hist.slice(-30).reverse().map(([d, r]) => `<tr><td>${esc(fmtDay(d))}</td><td>${r}</td></tr>`).join("")}</tbody></table>`; }
      const ls = P.ls || { n: 0, ok: 0 };
      $("#pz-stats").textContent = ls.n ? `${ls.ok} of ${ls.n} rated puzzles solved first try (${Math.round(100 * ls.ok / ls.n)}%).` : "";
      $("#pz-weak").textContent = `Your weak themes right now: ${weakThemes().map((t) => LI_NAME[t]).join(", ")}.`;
      const rb = P.rush || {};
      $("#pz-rushbest").textContent = `Best scores: 3 min ${rb["3m:mix"] || 0}, 5 min ${rb["5m:mix"] || 0}, survival ${rb["survival:mix"] || 0}.`;
      const due = all.filter((p) => p.kind !== "fame" && pzDue(p)).length, fresh = all.filter((p) => p.kind !== "fame" && !pzItem(p.id)).length;
      $("#pz-ownline").textContent = all.length ? `From your games: ${due} due, ${fresh} new.` : "Review your games and your own blunders and misses become puzzles too.";
    }
    if (pzTab === "rush") {
      $$("#rush-src button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === rushSrc));
      $("#rush-theme").hidden = rushSrc !== "theme"; $("#rush-theme").value = rushTheme;
      const key = (t) => `${t}:${rushSrc === "theme" ? rushTheme : rushSrc}`, rb = P.rush || {};
      $$("[data-rush-best]").forEach((el) => { el.textContent = rb[key(el.dataset.rushBest)] || 0; });
      const hist = (P.rushHist || []).slice(-10).reverse();
      $("#rush-hist").innerHTML = hist.length ? `<ul class="plain small">${hist.map(([d, k, sc]) => { const [t, src] = k.split(":"); return `<li><b>${sc}</b> - ${t === "survival" ? "Survival" : t === "3m" ? "3 min" : "5 min"}, ${esc(src === "mix" ? "mixed" : src === "weak" ? "weak themes" : LI_NAME[src] || src)} - ${esc(fmtDay(d))}</li>`; }).join("")}</ul>` : `<p class="small">No runs yet.</p>`;
    }
    if (pzTab === "themes") {
      const groups = ["Motifs", "Checkmates", "Phases", "Length"];
      $("#pz-themegrid").innerHTML = groups.map((g) => `<h4>${g}</h4><div class="tgrid">${LI_THEMES.filter((t) => t[2] === g).map(([k, name, , desc]) => { const st = themeStat(k); return `<div class="tcard"><b>${esc(name)}</b><small>${esc(desc)}</small><span class="bar"><i style="width:${st.sr == null ? 0 : Math.round(st.sr * 100)}%"></i></span><small>${st.sr == null ? "Not tried yet" : `${Math.round(st.sr * 100)}% of your last ${st.n}`}</small><span class="row"><button class="btn ghost sm" data-act="lp-theme" data-t="${k}">Practise</button><button class="btn ghost sm" data-act="rush-theme" data-t="${k}">Rush</button></span></div>`; }).join("")}</div>`).join("");
    }
    if (pzTab === "mine" || pzTab === "fame") renderPzMine(all, P);
  }
  function renderPzMine(all, P) {
    const cnt = (k) => all.filter((p) => p.kind === k).length, due = (k) => all.filter((p) => (!k || p.kind === k) && pzDue(p)).length;
    $("#pz-empty").hidden = !!all.length; $("#pz-body").hidden = !all.length;
    $("#pz-today").textContent = `${all.filter((p) => p.kind !== "fame" && pzDue(p)).length} due for review, ${all.filter((p) => p.kind !== "fame" && !pzItem(p.id)).length} new. A set is up to 10 puzzles, mixed from your blunders and misses.`;
    $("#pz-modes").innerHTML = ["check", "win", "fame"].map((k) => {
      const ths = Object.values(themeStats()).filter((t) => t.kind === k && t.tries), sc = ths.length ? ths.reduce((a, t) => a + t.score * t.tries, 0) / ths.reduce((a, t) => a + t.tries, 0) : null;
      const fameSolved = all.filter((p) => p.kind === "fame" && P.fame[p.id]).length;
      return `<div class="panel pzm"><h3>${esc(KIND[k].name)}</h3><p class="small">${esc(KIND[k].blurb)}</p><p class="pzn"><b>${cnt(k)}</b> puzzles${k !== "fame" ? ` - ${due(k)} due` : ` - ${fameSolved} found again`}</p>
        ${k !== "fame" ? `<div class="meter"><span class="bar"><i style="width:${sc == null ? 0 : Math.round(sc * 100)}%"></i></span><small>${sc == null ? "not tried yet" : Math.round(sc * 100) + "% solved first try"}</small></div>` : ""}
        <button class="btn ${cnt(k) ? "" : "ghost"}" data-act="pz-kind" data-k="${k}" ${cnt(k) ? "" : "disabled"}>${esc(KIND[k].verb)}</button></div>`;
    }).join("");
    const ts = Object.values(themeStats()).sort((a, b) => b.n - a.n);
    $("#pz-themes").innerHTML = ts.length ? ts.map((t) => {
      const T = RVW.THEMES[t.theme] || { name: t.theme, tip: "" }, li = OWN2LI[t.theme];
      return `<li><div><b>${esc(T.name)}</b> <small>${t.n} puzzle${t.n === 1 ? "" : "s"} - ${t.kind === "check" ? "blunders" : "missed wins"}</small><p class="small">${esc(T.tip)}</p></div>
        <div class="meter"><span class="bar"><i style="width:${t.score == null ? 0 : Math.round(t.score * 100)}%"></i></span><small>${t.score == null ? "not tried" : `${Math.round(t.score * 100)}% of last ${t.tries}${t.trend > 0.1 ? " - improving" : t.trend < -0.1 ? " - slipping" : ""}`}</small></div>
        <span class="row"><button class="btn ghost sm" data-act="pz-theme" data-t="${esc(t.theme)}">Train mine</button>${li ? `<button class="btn ghost sm" data-act="lp-theme" data-t="${li}" title="Lichess puzzles with the same idea">+ Lichess ${esc(LI_NAME[li])}</button>` : ""}</span></li>`;
    }).join("") : `<li class="empty">No blunders or misses yet.</li>`;
    const fame = all.filter((p) => p.kind === "fame").sort((a, b) => (a.mo.cls === "brilliant" ? 0 : 1) - (b.mo.cls === "brilliant" ? 0 : 1) || (b.g.date || "").localeCompare(a.g.date || ""));
    $("#pz-fame").innerHTML = fame.length ? fame.slice(0, 24).map((p) => {
      const b = pzBoardAt(p); if (!b) return "";
      const m = RVW.uciMove(b, p.mo.uci) || moveFromSan(b, p.mo.san); if (!m) return "";
      const a = b.copy(); a.push(m);
      return `<figure class="fame"><button class="fame-b" data-act="pz-fame-one" data-id="${esc(p.id)}" aria-label="Guess this move">${P.fame[p.id] ? miniBoard(a, p.side, [m[0], m[1]], { sq: m[1], cls: p.mo.cls }) : miniBoard(b, p.side, null, null)}</button>
        <figcaption>${icon(p.mo.cls)} <b>${P.fame[p.id] ? esc(moveNo(p.k) + " " + p.mo.san) : esc(moveNo(p.k) + " ?")}</b> <small>vs ${esc(p.opp)}${p.g.date ? " - " + esc(p.g.date) : ""}</small>
        <span class="row"><button class="btn sm" data-act="pz-fame-one" data-id="${esc(p.id)}">${P.fame[p.id] ? "Play again" : "Guess it"}</button><button class="btn ghost sm" data-act="pz-fame-replay" data-id="${esc(p.id)}">Replay</button></span></figcaption></figure>`;
    }).join("") : `<p class="empty">No brilliant or great moves yet. They'll appear here as you review more games.</p>`;
    $("#pz-fame-all").hidden = fame.length < 2;
  }
  function pzById(id) { return allPuzzles().find((p) => p.id === id) || null; }


  /* ------------------------------------------------------------ fetch games by username */
  const SITE_NAME = { chesscom: "Chess.com", lichess: "Lichess" };
  const ccMonthPgn = (u, y, m) => `https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/games/${y}/${String(m).padStart(2, "0")}/pgn`;
  const liGames = (u, n) => `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${n}&clocks=true&opening=true`;
  function gmSite() { return state.settings.site === "lichess" ? "lichess" : "chesscom"; }
  function renderGmSite() {
    $$("#gm-site button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === gmSite()));
    const u = (state.settings.users || {})[gmSite()];
    if (u != null && document.activeElement !== $("#gm-user")) $("#gm-user").value = u;
  }
  async function getText(url) {
    const r = await fetch(url);
    if (r.status === 404) { const e = new Error("not found"); e.code = 404; throw e; }
    if (r.status === 429) { const e = new Error("busy"); e.code = 429; throw e; }
    if (!r.ok) { const e = new Error("HTTP " + r.status); e.code = r.status; throw e; }
    return r.text();
  }
  // links that download the games in a new tab, for when this page may not contact other sites
  function fallbackLinks(site, u, n) {
    if (site === "lichess") return `<div class="dl-links"><a href="${esc(liGames(u, n))}" target="_blank" rel="noopener">Download your last ${n} Lichess games</a></div>`;
    const d = new Date(), out = [];
    for (let i = 0; i < 6; i++) { const y = d.getFullYear(), m = d.getMonth() + 1; out.push(`<a href="${esc(ccMonthPgn(u, y, m))}" target="_blank" rel="noopener">${d.toLocaleDateString(undefined, { month: "short", year: "numeric" })}</a>`); d.setDate(1); d.setMonth(d.getMonth() - 1); }
    return `<div class="dl-links">${out.join("")}</div>`;
  }
  let FETCHING = false, RUN_IMPORT = null;
  async function fetchMyGames(runImport) {
    const site = gmSite(), u = $("#gm-user").value.trim(), n = +$("#gm-n").value || 300, st = $("#gm-fetchst");
    if (!u) { toast(`Type your ${SITE_NAME[site]} username first.`); $("#gm-user").focus(); return; }
    if (!/^[A-Za-z0-9_-]{2,30}$/.test(u)) { st.innerHTML = `<p class="small">That doesn't look like a ${SITE_NAME[site]} username (letters, numbers, - and _ only).</p>`; return; }
    if (FETCHING) return;
    FETCHING = true; $("#gm-fetch").disabled = true;
    state.settings.users = Object.assign({}, state.settings.users, { [site]: u }); touch();
    const say = (t) => { st.innerHTML = `<p class="small">${esc(t)}</p>`; };
    try {
      const text = await downloadPgn(site, u, n, say, "your");
      const games = (text.match(/^\[Event /gm) || []).length;
      if (!games) { say(`No games found for "${u}" on ${SITE_NAME[site]}.`); return; }
      say(`Got ${pl(games, "game")} from ${SITE_NAME[site]}. Analysing...`);
      await runImport(text);
      say(`Done: ${pl(games, "game")} from ${SITE_NAME[site]}. They're kept in this browser; press "Get my games" again any time to refresh.`);
    } catch (e) {
      if (e && e.code === 404) st.innerHTML = `<p class="small">${SITE_NAME[site]} has no player called "${esc(u)}". Check the spelling${site === "chesscom" ? " (your Chess.com name, not your email)" : ""}.</p>`;
      else if (e && e.code === 429) st.innerHTML = `<p class="small">${SITE_NAME[site]} says it's busy. Wait a minute and try again.</p>`;
      else st.innerHTML = `<p class="small">This page couldn't download from ${SITE_NAME[site]} directly${window.claude ? " (pages shown inside Claude can't contact other websites)" : ""}. Download your games with ${site === "lichess" ? "this link" : "one click per month"}, then drop the file${site === "lichess" ? "" : "s"} in the box below:</p>${fallbackLinks(site, u, n)}`, $("#gm-more").open = true;
    } finally { FETCHING = false; $("#gm-fetch").disabled = false; }
  }
  /* ------------------------------------------------------------ analysis board + play the computer */
  let AN = null, AB = null;
  const LIVE = { tok: 0, timer: null };
  function stopLive() { LIVE.tok++; clearTimeout(LIVE.timer); }
  const LEVELS = [
    { depth: 1, mt: 60, skill: 0 }, { depth: 2, mt: 100, skill: 2 }, { depth: 3, mt: 150, skill: 4 }, { depth: 4, mt: 200, skill: 6 }, { depth: 6, mt: 300, skill: 9 },
    { depth: 8, mt: 450, skill: 11 }, { depth: 10, mt: 650, skill: 14 }, { depth: 12, mt: 900, skill: 16 }, { depth: 14, mt: 1300, skill: 18 }, { depth: 18, mt: 2000, skill: 20 },
  ];
  function newAnalysis(o) {
    o = o || {};
    stopLive();
    AN = { start: o.fen || E.START_FEN, moves: [], sans: [], ply: 0, orient: o.orient || "w",
      play: o.play || null, over: null, resigned: null, thinking: false, setup: false, mode: o.play ? "play" : "analyse", note: o.note || "" };
    if (o.sans) {
      const b = new E.Board(AN.start);
      for (const san of o.sans) { const m = moveFromSan(b, san); if (!m) break; AN.sans.push(b.san(m)); AN.moves.push(m); b.push(m); }
      AN.ply = AN.moves.length;
    }
    if (o.play) AN.orient = o.play.side;
    AN.over = gameOver();
  }
  function openAnalysis(o) { newAnalysis(o); if (o && o.ply != null && AN) { AN.ply = clamp(o.ply, 0, AN.moves.length); AN.over = gameOver(); } go("analysis"); anAfter(false); }
  function anBoard(ply) { const b = new E.Board(AN.start), n = ply == null ? AN.ply : ply; for (let i = 0; i < n; i++) b.push(AN.moves[i]); return b; }
  function gameOver() {
    const b = anBoard(), ms = b.moves();
    if (!ms.length) return b.inCheck() ? { res: b.white ? "0-1" : "1-0", why: "checkmate", win: b.white ? "b" : "w" } : { res: "1/2-1/2", why: "stalemate" };
    if (b.halfmove >= 100) return { res: "1/2-1/2", why: "the 50-move rule" };
    const rest = b.b.filter((p) => p && p.toLowerCase() !== "k").map((p) => p.toLowerCase());
    if (!rest.length || (rest.length === 1 && (rest[0] === "n" || rest[0] === "b"))) return { res: "1/2-1/2", why: "not enough material to mate" };
    const c = new E.Board(AN.start), seen = new Map([[c.epd(), 1]]);
    for (let i = 0; i < AN.ply; i++) { c.push(AN.moves[i]); const k = c.epd(); seen.set(k, (seen.get(k) || 0) + 1); }
    if ((seen.get(b.epd()) || 0) >= 3) return { res: "1/2-1/2", why: "repetition" };
    return null;
  }
  const anMyTurn = () => !AN.play || (anBoard().white ? "w" : "b") === AN.play.side;
  function anMove(m) {
    if (!AN) newAnalysis();
    if (AN.play && (AN.over || AN.thinking || AN.ply !== AN.moves.length || !anMyTurn())) return;
    const b = anBoard(); moveSound(b, m);
    const san = b.san(m);
    AN.moves.length = AN.ply; AN.sans.length = AN.ply;
    AN.moves.push(m); AN.sans.push(san); AN.ply++; AN.anim = !AB.dragged;
    anAfter(true);
  }
  function anAfter(moved) {
    AN.over = AN.resigned || gameOver();
    renderAnalysis();
    if (AN.over) { if (moved) SND.play(AN.play ? (AN.over.win === AN.play.side ? "ok" : AN.over.win ? "bad" : "move") : "move"); return; }
    if (AN.play && AN.ply === AN.moves.length && !anMyTurn()) { botMove(); return; }
  }
  async function botMove() {
    const A = AN, at = A.ply, b = anBoard(), lv = LEVELS[clamp(A.play.level, 1, 10) - 1];
    A.thinking = true; renderAnalysis();
    const t0 = performance.now();
    let r = null;
    try { r = await probe().analyse(b.fen(), { depth: lv.depth, movetime: lv.mt, multipv: 1, skill: lv.skill }); }
    catch (e) { PROBE = null; }
    await new Promise((res) => setTimeout(res, Math.max(0, 500 - (performance.now() - t0))));
    if (AN !== A || A.ply !== at) return;
    A.thinking = false;
    if (!r) { toast("The engine couldn't start. Check your connection and press Take back to try again."); renderAnalysis(); return; }
    const m = RVW.uciMove(b, r.best) || b.moves()[0];
    moveSound(b, m); A.sans.push(b.san(m)); A.moves.push(m); A.ply++; A.anim = true;
    anAfter(true);
  }
  function anGo(p) {
    if (!AN) return;
    const np = clamp(p, 0, AN.moves.length);
    if (np === AN.ply + 1) { moveSound(anBoard(), AN.moves[AN.ply]); AN.anim = true; }
    AN.ply = np; anAfter(false);
  }
  function anTakeBack() {
    if (!AN || !AN.moves.length) return;
    let n = AN.play ? (anMyTurn() ? 2 : 1) : 1;
    if (AN.play && AN.over && AN.over.win === AN.play.side) n = 1;
    AN.ply = Math.max(0, AN.moves.length - n);
    AN.moves.length = AN.ply; AN.sans.length = AN.ply; AN.thinking = false; AN.resigned = null;
    anAfter(false);
  }
  function anPgn() {
    const h = AN.play ? `[White "${AN.play.side === "w" ? "You" : "Stockfish level " + AN.play.level}"]\n[Black "${AN.play.side === "b" ? "You" : "Stockfish level " + AN.play.level}"]\n` : "";
    const fen = AN.start !== E.START_FEN ? `[SetUp "1"]\n[FEN "${AN.start}"]\n` : "";
    const res = AN.over ? AN.over.res : "*";
    return `[Event "Opening Gym"]\n[Date "${new Date().toISOString().slice(0, 10).replace(/-/g, ".")}"]\n${h}${fen}[Result "${res}"]\n\n${E.numbered(AN.sans)} ${res}\n`;
  }
  async function anCopy(text, what) {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied`); }
    catch (e) { const t = $("#an-load-t"); t.value = text; $("#an-load").open = true; t.select(); toast(`Copy the ${what} from the box`); }
  }
  function anLoad() {
    const t = $("#an-load-t").value.trim(); if (!t) { toast("Paste a FEN or a PGN first."); return; }
    if (/^([1-8pnbrqkPNBRQK]+\/){7}[1-8pnbrqkPNBRQK]+(\s|$)/.test(t)) {
      try { const b = new E.Board(t); if (b.kings.w < 0 || b.kings.b < 0) throw new Error("kings"); openAnalysis({ fen: b.fen() }); toast("Position loaded"); }
      catch (e) { toast("That FEN doesn't look right."); }
      return;
    }
    if (t.includes("/") && !/\d\.\s*[a-hNBRQKO]/.test(t)) { toast("That FEN doesn't look right."); return; }
    const g = E.splitPgn(t)[0];
    const fen = g && g.headers && g.headers.FEN;
    const sans = E.parseMovetext(g ? g.movetext : t).map((x) => x.san);
    if (!sans.length && !fen) { toast("Couldn't read any moves there. Paste a FEN or a PGN."); return; }
    // check the moves first, so a bad paste doesn't wipe the board
    let b0; try { b0 = new E.Board(fen || E.START_FEN); } catch (e) { toast("The FEN in that PGN doesn't look right."); return; }
    let okN = 0; for (const s2 of sans) { const m = moveFromSan(b0, s2); if (!m) break; b0.push(m); okN++; }
    if (!okN && !fen) { toast("Couldn't read any legal moves there. Paste a FEN or a PGN."); return; }
    openAnalysis({ fen, sans });
    toast(okN < sans.length ? `Loaded ${okN} of ${sans.length} moves (move ${okN + 1}, ${sans[okN]}, isn't legal there).` : `Loaded ${okN} move${okN === 1 ? "" : "s"}`);
  }
  function anReview() {
    if (!AN || !AN.moves.length || AN.start !== E.START_FEN) return;
    const day = new Date(), date = `${day.getFullYear()}.${String(day.getMonth() + 1).padStart(2, "0")}.${String(day.getDate()).padStart(2, "0")}`;
    const bot = AN.play ? `Stockfish level ${AN.play.level}` : "Black";
    openReview({ sans: AN.sans.slice(), white: AN.play ? (AN.play.side === "w" ? "You" : bot) : "White", black: AN.play ? (AN.play.side === "b" ? "You" : bot) : "Black",
      me: AN.play ? AN.play.side : null, result: AN.over ? AN.over.res : "*", date, time: String(Date.now()), opening: "" });
  }
  function renderAnalysis() {
    if (!AN) newAnalysis();
    if (route !== "analysis") return;
    const b = anBoard(), last = AN.ply ? [AN.moves[AN.ply - 1][0], AN.moves[AN.ply - 1][1]] : null;
    const opts = {};
    if (AN.anim) { opts.anim = true; AN.anim = false; }
    const showEng = !AN.play || !!AN.over;
    AB.interactive = !AN.play || (!AN.over && !AN.thinking && AN.ply === AN.moves.length && anMyTurn());
    AB.set(b, AN.orient, last, opts);
    // eval bar: the game result once it's over, the engine's opinion while analysing, nothing during a game
    const bar = $("#an-bar");
    bar.parentElement.classList.toggle("nobar", !showEng || !engOn("analysis", "bar"));
    if (AN.over) {
      const wv = AN.over.win === "w" ? 100 : AN.over.win === "b" ? 0 : 50;
      bar.hidden = false; bar.classList.toggle("flip", AN.orient === "b"); bar.querySelector("i").style.height = wv + "%";
      const sp = bar.querySelector("span"); sp.textContent = AN.over.res.replace("1/2-1/2", "½"); sp.className = wv >= 50 ? "wtop" : "btop";
    } else if (!showEng) bar.hidden = true;
    renderAnSide(b, showEng);
    if (showEng && !AN.over) assist("analysis", b, { ply: AN.ply, orient: AN.orient }); else { assistOff("analysis"); const eo = $("#an-engout"); if (showEng && eo) eo.innerHTML = engChips("analysis"); }
  }
  function renderAnSide(b, showEng) {
    b = b || anBoard();
    const box = $("#an-side"), idx = nameIndex();
    let opening = ""; { const c = new E.Board(AN.start); for (let i = 0; i < AN.ply; i++) { c.push(AN.moves[i]); const h = idx.get(c.epd()); if (h) opening = h.name; } }
    const mode = AN.setup ? "setup" : AN.mode;
    let top = `<div class="seg" role="group" aria-label="Mode"><button data-act="an-mode" data-m="analyse" aria-pressed="${mode === "analyse"}">Analyse</button><button data-act="an-mode" data-m="play" aria-pressed="${mode !== "analyse"}">Play the computer</button></div>`;
    if (mode === "setup") {
      const lv = state.settings.botLevel || 4, sd = state.settings.botSide || "w";
      box.innerHTML = top + `<div class="panel an-setup"><h3>Play Stockfish</h3>
        <p class="small">Your side</p><div class="seg" role="group" aria-label="Your side">${[["w", "White"], ["b", "Black"], ["r", "Random"]].map(([k, t]) => `<button data-act="an-side" data-s="${k}" aria-pressed="${sd === k}">${t}</button>`).join("")}</div>
        <label class="small" for="an-level">Level: <b id="an-level-n">${lv}</b> of 10 (1 is a beginner, 10 is full strength)</label>
        <input type="range" id="an-level" min="1" max="10" step="1" value="${lv}" style="width:100%">
        <div class="row"><button class="btn" data-act="an-start">Start game</button><button class="btn ghost" data-act="an-mode" data-m="analyse">Cancel</button></div></div>`;
      $("#an-level").addEventListener("input", (e) => { $("#an-level-n").textContent = e.target.value; state.settings.botLevel = +e.target.value; touch(); });
      return;
    }
    let status = "";
    if (AN.play) {
      const you = AN.play.side === "w" ? "White" : "Black";
      status = AN.over ? `<p class="an-res ${AN.over.win === AN.play.side ? "win" : AN.over.win ? "loss" : ""}"><b>${AN.over.win === AN.play.side ? "You won" : AN.over.win ? "Stockfish won" : "Draw"}</b> by ${esc(AN.over.why)} (${esc(AN.over.res)}).</p>`
        : `<p class="an-res">${AN.thinking ? "Stockfish is thinking..." : anMyTurn() ? "Your move." : "Stockfish to move."}</p>`;
      status = `<p class="small">You are ${you} against Stockfish level ${AN.play.level}.</p>` + status;
    } else if (AN.over) status = `<p class="an-res"><b>${AN.over.res === "1/2-1/2" ? "Draw" : AN.over.res === "1-0" ? "White wins" : "Black wins"}</b> by ${esc(AN.over.why)}.</p>`;
    else status = `<p class="small">${b.white ? "White" : "Black"} to move. Move pieces for either side, step back to try other ideas.</p>`;
    const eng = showEng ? `<div class="an-eng" id="an-engout"></div>` : "";
    let h = "";
    for (let k = 0; k < AN.sans.length; k += 2) {
      h += `<span class="num">${k / 2 + 1}.</span>`;
      for (const j of [k, k + 1]) h += j < AN.sans.length ? `<button class="rmv ${AN.ply === j + 1 ? "cur" : ""}" data-act="an-go" data-p="${j + 1}">${esc(AN.sans[j])}</button>` : "<span></span>";
    }
    const canReview = AN.moves.length >= 2 && AN.start === E.START_FEN && (!AN.play || AN.over || AN.moves.length >= 10);
    box.innerHTML = top + (opening ? `<p class="ctx">${esc(opening)}</p>` : "") + (AN.note ? `<p class="small">${esc(AN.note)}</p>` : "") + status + eng +
      `<div class="rv-moves an-moves">${h || `<span></span><span class="small" style="grid-column:2/4">No moves yet. Drag a piece to start.</span>`}</div>
      <div class="row">${AN.play && !AN.over ? `<button class="btn ghost sm" data-act="an-back">Take back</button><button class="btn ghost sm danger" data-act="an-resign">Resign</button>` : `<button class="btn ghost sm" data-act="an-back">Take back</button>`}
        ${AN.play ? `<button class="btn ghost sm" data-act="an-mode" data-m="play">New game</button>` : `<button class="btn ghost sm" data-act="an-reset">New board</button>`}
        ${canReview ? `<button class="btn sm" data-act="an-review">Review this game</button>` : ""}</div>
      <div class="row"><button class="btn ghost sm" data-act="an-copy-pgn">Copy PGN</button><button class="btn ghost sm" data-act="an-copy-fen">Copy FEN</button></div>
      <details id="an-load"><summary class="small">Load a position or game (FEN or PGN)</summary><textarea id="an-load-t" aria-label="FEN or PGN" placeholder="Paste a FEN or a PGN here"></textarea><div class="row"><button class="btn sm" data-act="an-load">Load</button></div></details>`;
    const cur = box.querySelector(".an-moves .cur"); if (cur) { const mv = box.querySelector(".an-moves"); mv.scrollTop = cur.offsetTop - mv.offsetTop - mv.clientHeight / 2; }
  }

  /* ------------------------------------------------------------ engine help: evaluation bar, best lines, threats */
  // Off by default where it would spoil the work (courses), on where it's the point (analysis). Never in practice or unsolved puzzles.
  const ENG_DEF = { analysis: { bar: 1, lines: 1, threat: 0 }, review: { bar: 1, lines: 0, threat: 0 }, study: { bar: 0, lines: 0, threat: 0 } };
  const ENG_NAME = { analysis: "Analysis board", review: "Game review", study: "Opening courses" };
  const ENG_KEYS = [["bar", "Eval bar"], ["lines", "Best lines"], ["threat", "Threats"]];
  function engOn(ctx, k) { const e = (state.settings.eng || {})[ctx]; return !!(e && e[k] != null ? e[k] : ENG_DEF[ctx][k]); }
  function engSet(ctx, k, v) { const e = state.settings.eng || (state.settings.eng = {}); e[ctx] = Object.assign({}, ENG_DEF[ctx], e[ctx] || {}); e[ctx][k] = v ? 1 : 0; touch(); }
  const engChips = (ctx) => `<div class="assist" role="group" aria-label="Engine help"><span class="small">Engine:</span>${ENG_KEYS.map(([k, t]) => `<button data-act="eng" data-ctx="${ctx}" data-k="${k}" aria-pressed="${engOn(ctx, k)}">${t}</button>`).join("")}</div>`;
  // the same position with the other side to move: "what would they play if it were their turn?" (impossible while in check)
  function nullFen(b) { if (b.inCheck()) return null; const f = b.fen().split(" "); f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-"; f[4] = "0"; return f.join(" "); }
  const evTxt = (l, white) => RVW.evalText(l.mate != null ? "#" + l.mate : String(l.cp), white);
  function threatOf(b, res) {
    const tl = res && res.threat && res.threat.lines[0]; if (!tl || !tl.pv || !tl.pv[0]) return null;
    const nf = nullFen(b); if (!nf) return null;
    const pl = RVW.playLine(new E.Board(nf), tl.pv, 4); if (!pl.moves.length) return null;
    const opp = RVW.winPct(tl), now = res.main && res.main.lines[0] ? 100 - RVW.winPct(res.main.lines[0]) : null;
    const mate = tl.mate != null && tl.mate > 0 ? tl.mate : null;
    return { m: pl.moves[0], sans: pl.sans, mate, real: !!mate || (now != null ? opp - now >= 8 : opp >= 62) };
  }
  function setBar(bar, b, l0, orient) {
    const wv = b.white ? RVW.winPct(l0) : 100 - RVW.winPct(l0);
    bar.hidden = false; bar.classList.toggle("flip", orient === "b"); bar.querySelector("i").style.height = wv.toFixed(1) + "%";
    const sp = bar.querySelector("span"); sp.textContent = evTxt(l0, b.white); sp.className = wv >= 50 ? "wtop" : "btop";
  }
  const ASSIST = {
    analysis: { bv: () => AB, bar: "#an-bar", out: "#an-engout" },
    review: { bv: () => RB, bar: "#rv-bar", out: "#rv-engout" },
    study: { bv: () => CB, bar: "#co-bar", out: "#co-engout" },
  };
  const ENGC = {};
  // o: { ply (for move numbers), orient, ownBar (the caller draws the bar), needEval (always evaluate) }
  function assist(ctx, b, o) {
    o = o || {};
    const want = { bar: engOn(ctx, "bar") && !o.ownBar, lines: engOn(ctx, "lines"), threat: engOn(ctx, "threat") };
    const run = (want.bar || want.lines || want.threat || o.needEval) && b.moves().length > 0;
    const key = b.fen() + "|" + run + JSON.stringify(want);
    let c = ENGC[ctx];
    if (!c || c.key !== key || (!c.res && c.tok !== LIVE.tok)) {
      c = ENGC[ctx] = { key, b: b.copy(), o, want, res: null, tok: 0 };
      if (run) {
        const fen = b.fen(), nf = nullFen(b), tok = c.tok = ++LIVE.tok, me = c;
        clearTimeout(LIVE.timer);
        LIVE.timer = setTimeout(async () => {
          if (tok !== LIVE.tok) return;
          const eng = probe(); eng.stop();
          const res = { main: null, threat: null, threatDone: !want.threat || !nf };
          try {
            await eng.busy;                                   // let a stopped search finish, then skip if we're stale too
            if (tok !== LIVE.tok || ENGC[ctx] !== me) return;
            res.main = await eng.analyse(fen, { depth: 16, movetime: 2500, multipv: want.lines ? 3 : 1 });
            if (tok !== LIVE.tok || ENGC[ctx] !== me) return;
            me.res = Object.assign({}, res); paintAssist(ctx);
            if (want.threat && nf) {
              res.threat = await eng.analyse(nf, { depth: 13, movetime: 1200, multipv: 1 }); res.threatDone = true;
              if (tok !== LIVE.tok || ENGC[ctx] !== me) return;
              me.res = Object.assign({}, res); paintAssist(ctx);
            }
            // then keep looking deeper while the position stays on screen (any move or click stops it)
            const deep = await eng.analyse(fen, { depth: 24, movetime: 10000, multipv: want.lines ? 3 : 1, bg: true });
            if (tok !== LIVE.tok || ENGC[ctx] !== me) return;
            if (deep && deep.lines.length && deep.depth > res.main.depth) { res.main = deep; me.res = Object.assign({}, res); paintAssist(ctx); }
          } catch (e) { PROBE = null; if (ENGC[ctx] === me) { me.err = true; paintAssist(ctx); } }
        }, 160);
      }
    } else c.o = o;
    paintAssist(ctx);
    return c;
  }
  function assistOff(ctx) {
    const A = ASSIST[ctx]; ENGC[ctx] = null;
    const bv = A.bv(); if (bv) bv.setEng([]);
    const out = $(A.out); if (out) out.innerHTML = "";
  }
  function paintAssist(ctx) {
    const c = ENGC[ctx], A = ASSIST[ctx]; if (!c) return;
    const b = c.b, res = c.res, o = c.o, bv = A.bv();
    const tw = engOn(ctx, "threat") ? threatOf(b, res) : null;
    const arrows = [];
    if (engOn(ctx, "lines") && res && res.main && res.main.lines[0]) { const bm = RVW.uciMove(b, res.main.lines[0].pv[0]); if (bm) arrows.push({ from: bm[0], to: bm[1], color: "rgba(64,150,80,.85)" }); }
    if (tw && tw.real) arrows.push({ from: tw.m[0], to: tw.m[1], color: "rgba(214,64,64,.85)" });
    if (bv) bv.setEng(arrows);
    if (o.onPaint) o.onPaint(res);
    const bar = $(A.bar);
    if (bar) {
      bar.parentElement.classList.toggle("nobar", !engOn(ctx, "bar"));
      if (!o.ownBar && engOn(ctx, "bar") && res && res.main && res.main.lines[0]) setBar(bar, b, res.main.lines[0], o.orient || bv.orient);
    }
    const out = $(A.out); if (!out) return;
    let h = "";
    if (engOn(ctx, "lines")) {
      h += !res || !res.main ? `<p class="small">${c.err ? "The engine isn't available right now." : b.moves().length ? "Engine thinking..." : "No legal moves."}</p>`
        : `<ol class="an-lines">${res.main.lines.slice(0, 3).map((l) => { const pl = RVW.playLine(b, l.pv, 8); return `<li><b>${esc(evTxt(l, b.white))}</b> ${esc(E.numbered(pl.sans, o.ply || 0))}</li>`; }).join("")}</ol>`;
    }
    if (engOn(ctx, "threat")) {
      const them = b.white ? "Black" : "White";
      if (b.inCheck()) h += `<p class="small">${b.white ? "White" : "Black"} is in check: answer that first.</p>`;
      else if (!res || !res.threatDone) h += `<p class="small">${c.err ? "" : "Looking for threats..."}</p>`;
      else if (!tw) h += `<p class="small">No threat found.</p>`;
      else if (tw.real) h += `<p class="threat"><b>Threat:</b> ${esc(them)} wants ${esc(tw.sans[0])}${tw.mate ? ` (mate in ${tw.mate})` : ""}${tw.sans.length > 1 ? ` <span class="small">then ${esc(tw.sans.slice(1).join(" "))}</span>` : ""}</p>`;
      else h += `<p class="small">No direct threat. ${esc(them)}'s best idea would be ${esc(tw.sans[0])}.</p>`;
    }
    const note = engOn(ctx, "lines") || engOn(ctx, "threat") ? `<p class="small eng-note">${ENGINE_NAME}${res && res.main ? `, depth ${res.main.depth}` : ""}.${engOn(ctx, "lines") ? " Green arrow: best move." : ""}${engOn(ctx, "threat") ? " Red arrow: the threat." : ""}</p>` : "";
    out.innerHTML = engChips(ctx) + (h ? `<div class="eng-out">${h}${note}</div>` : "");
  }
  function renderEngPrefs() {
    $("#s-eng").innerHTML = Object.keys(ENG_NAME).map((ctx) => `<tr><td>${ENG_NAME[ctx]}</td>${ENG_KEYS.map(([k, t]) => `<td><input type="checkbox" data-eng-ctx="${ctx}" data-eng-k="${k}" aria-label="${esc(ENG_NAME[ctx] + ": " + t)}" ${engOn(ctx, k) ? "checked" : ""}></td>`).join("")}</tr>`).join("");
  }

  /* --- course boards: play the line yourself, or wander off and explore */
  let studyEx = null;
  function courseBoardAt(L, ply) { const b = new E.Board(); for (let i = 0; i < ply; i++) b.push(b.parse(L.moves[i].san)); return b; }
  function courseMove(m) {
    const cc = byId.get(studyPos.c); if (!cc) return;
    const L = cc.lines[studyPos.l];
    if (!studyEx && studyPos.ply < L.moves.length) {
      const b = courseBoardAt(L, studyPos.ply), exp = b.parse(L.moves[studyPos.ply].san);
      if (m[0] === exp[0] && m[1] === exp[1] && (m[2] || "") === (exp[2] || "")) { const drag = CB.dragged; studyStep(L, studyPos.ply + 1); if (drag) studyAnim = false; CB.flash("ok"); return; }
    }
    if (!studyEx) studyEx = { base: studyPos.ply, board: courseBoardAt(L, studyPos.ply), sans: [], last: null };
    moveSound(studyEx.board, m); studyEx.sans.push(studyEx.board.san(m)); studyEx.board.push(m); studyEx.last = [m[0], m[1]]; studyEx.anim = !CB.dragged;
    renderCourse();
  }

  /* --- review boards: try your own moves, with the engine's opinion */
  function rvExplore(m) {
    const R = RV; if (!R) return;
    if (!R.ex) R.ex = { base: R.ply, board: R.rp.pos[R.ply].board.copy(), sans: [], res: null };
    const ex = R.ex; moveSound(ex.board, m); ex.sans.push(ex.board.san(m)); ex.board.push(m); ex.last = [m[0], m[1]]; ex.anim = !RB.dragged;
    rvBoard();
  }
  function rvExUndo() {
    const R = RV; if (!R || !R.ex) return;
    const ex = R.ex;
    if (ex.sans.length <= 1) { R.ex = null; stopLive(); rvBoard(); return; }
    const b = R.rp.pos[ex.base].board.copy(), sans = ex.sans.slice(0, -1);
    let last = null; for (const s2 of sans) { const m = b.parse(s2); last = [m[0], m[1]]; b.push(m); }
    R.ex = { base: ex.base, board: b, sans, last };
    rvBoard();
  }

  /* ------------------------------------------------------------ Lichess puzzles, rated puzzles and Puzzle Rush */
  // Lichess puzzle themes (public-domain puzzle database); descriptions are our own words
  const LI_THEMES = [
    ["fork", "Fork", "Motifs", "One piece attacks two targets at once."],
    ["pin", "Pin", "Motifs", "A piece can't move without exposing something more valuable."],
    ["skewer", "Skewer", "Motifs", "Hit a valuable piece so the one behind it falls."],
    ["discoveredAttack", "Discovered attack", "Motifs", "Move one piece to unleash another."],
    ["doubleCheck", "Double check", "Motifs", "Check with two pieces at once."],
    ["hangingPiece", "Hanging piece", "Motifs", "Take what isn't protected."],
    ["trappedPiece", "Trapped piece", "Motifs", "Win a piece with nowhere safe to go."],
    ["sacrifice", "Sacrifice", "Motifs", "Give up material for something bigger."],
    ["deflection", "Deflection", "Motifs", "Lure a defender away from its job."],
    ["attraction", "Attraction", "Motifs", "Force a piece onto a fatal square."],
    ["clearance", "Clearance", "Motifs", "Clear a square or line for another piece."],
    ["interference", "Interference", "Motifs", "Cut the line between a piece and what it guards."],
    ["intermezzo", "In-between move", "Motifs", "Slip in a stronger move first."],
    ["quietMove", "Quiet move", "Motifs", "A calm move that sets up a threat."],
    ["xRayAttack", "X-ray attack", "Motifs", "Attack through another piece."],
    ["capturingDefender", "Capture the defender", "Motifs", "Remove the piece that protects the target."],
    ["exposedKing", "Exposed king", "Motifs", "Punish a king with little cover."],
    ["kingsideAttack", "Kingside attack", "Motifs", "Break through to a king castled short."],
    ["queensideAttack", "Queenside attack", "Motifs", "Break through to a king castled long."],
    ["attackingF2F7", "Attack on f2/f7", "Motifs", "Hit the weakest square next to the king."],
    ["advancedPawn", "Advanced pawn", "Motifs", "Use a pawn close to promotion."],
    ["promotion", "Promotion", "Motifs", "Turn a pawn into a new piece."],
    ["defensiveMove", "Defensive move", "Motifs", "Find the move that holds the position."],
    ["zugzwang", "Zugzwang", "Motifs", "Every move your opponent has makes it worse."],
    ["mateIn1", "Mate in 1", "Checkmates", "Deliver mate in one move."],
    ["mateIn2", "Mate in 2", "Checkmates", "Force mate in two moves."],
    ["mateIn3", "Mate in 3", "Checkmates", "Force mate in three moves."],
    ["mateIn4", "Mate in 4", "Checkmates", "Force mate in four moves."],
    ["mateIn5", "Mate in 5+", "Checkmates", "Long forced mates."],
    ["backRankMate", "Back-rank mate", "Checkmates", "Mate a king trapped behind its own pawns."],
    ["smotheredMate", "Smothered mate", "Checkmates", "Knight mate against a king boxed in by its own pieces."],
    ["anastasiaMate", "Anastasia's mate", "Checkmates", "Knight and rook trap the king on the edge."],
    ["arabianMate", "Arabian mate", "Checkmates", "Knight and rook mate in the corner."],
    ["hookMate", "Hook mate", "Checkmates", "Rook, knight and pawn hook around the king."],
    ["bodenMate", "Boden's mate", "Checkmates", "Two bishops on crossing diagonals."],
    ["doubleBishopMate", "Double bishop mate", "Checkmates", "Two bishops mate side by side."],
    ["dovetailMate", "Dovetail mate", "Checkmates", "Queen mate with the king's escape squares blocked."],
    ["opening", "Opening", "Phases", "Tactics in the first moves of the game."],
    ["middlegame", "Middlegame", "Phases", "Tactics with most pieces still on the board."],
    ["endgame", "Endgame", "Phases", "Few pieces left: precision matters."],
    ["rookEndgame", "Rook endgame", "Phases", "Endgames with rooks and pawns."],
    ["pawnEndgame", "Pawn endgame", "Phases", "Only kings and pawns."],
    ["queenEndgame", "Queen endgame", "Phases", "Endgames with queens."],
    ["bishopEndgame", "Bishop endgame", "Phases", "Endgames with bishops."],
    ["knightEndgame", "Knight endgame", "Phases", "Endgames with knights."],
    ["oneMove", "One-move puzzles", "Length", "Find just one move."],
    ["short", "Short puzzles", "Length", "Two moves to find."],
    ["long", "Long puzzles", "Length", "Three moves to find."],
    ["veryLong", "Very long puzzles", "Length", "Four or more moves to find."],
  ];
  const LI_NAME = Object.fromEntries(LI_THEMES.map((t) => [t[0], t[1]]));
  const SKIP_STAT = new Set(["opening", "middlegame", "endgame", "oneMove", "short", "long", "veryLong", "advantage", "crushing", "equality", "mate", "master", "masterVsMaster", "superGM"]);
  // your own mistakes mapped onto Lichess themes, so weak spots can pull matching puzzles
  const OWN2LI = { "hanging-piece": "hangingPiece", "ignored-threat": "defensiveMove", "allowed-mate": "mateIn2", fork: "fork", "missed-mate": "mateIn2", "free-material": "hangingPiece", "missed-fork": "fork", "missed-plan": "quietMove", tactic: "discoveredAttack", "missed-tactic": "sacrifice" };
  const diffFor = (r) => (r < 1050 ? "easiest" : r < 1350 ? "easier" : r < 1650 ? "normal" : r < 1950 ? "harder" : "hardest");
  const RUSH_TIERS = ["easiest", "easiest", "easiest", "easier", "easier", "easier", "easier", "normal", "normal", "normal", "normal", "normal", "harder", "harder", "harder", "harder", "harder", "harder", "hardest"];
  let LP = null, LB = null, LI_OK = null, pzTab = "overview";

  function liToPuzzle(o) {
    try {
      const b = new E.Board(); let last = null, prev = null, prevLast = null;
      for (const san of String(o.game.pgn).split(" ")) { if (!san) continue; const m = moveFromSan(b, san); if (!m) return null; prev = b.copy(); prevLast = last; b.push(m); last = [m[0], m[1]]; }
      const c = b.copy(); for (const u of o.puzzle.solution) { const m = RVW.uciMove(c, u); if (!m) return null; c.push(m); }
      return { id: "li:" + o.puzzle.id, lid: o.puzzle.id, src: "li", start: b, last, prev, prevLast, side: b.white ? "w" : "b", sol: o.puzzle.solution.slice(), rating: o.puzzle.rating, themes: o.puzzle.themes || [] };
    } catch (e) { return null; }
  }
  async function liBatch(angle, difficulty, nb) {
    const r = await fetch(`https://lichess.org/api/puzzle/batch/${encodeURIComponent(angle || "mix")}?nb=${nb || 12}&difficulty=${difficulty || "normal"}`);
    if (!r.ok) throw new Error("Lichess answered " + r.status);
    const j = await r.json(); LI_OK = true;
    return (j.puzzles || []).map(liToPuzzle).filter(Boolean);
  }
  // your own missed wins as exact-solution puzzles
  function ownExact(filter) {
    return allPuzzles().filter((p) => p.kind === "win" && p.line && p.line.length && (!filter || filter(p))).map((p) => {
      const b = pzBoardAt(p); if (!b) return null;
      const pb = p.k > 0 ? pzBoardAt({ g: p.g, k: p.k - 1 }) : null, pm = pb ? moveFromSan(pb, p.g.sans[p.k - 1]) : null;
      return { id: "me:" + p.id, src: "me", ref: p, start: b, last: pm ? [pm[0], pm[1]] : null, prev: pm ? pb : null, side: p.side, sol: p.line.slice(), rating: p.D, themes: [OWN2LI[p.theme] || "middlegame"], opp: p.opp, date: p.g.date };
    }).filter(Boolean);
  }
  function weakThemes() {
    const score = new Map();
    allPuzzles().forEach((p) => { const k = OWN2LI[p.theme]; if (k) score.set(k, (score.get(k) || 0) + 1); });
    for (const [k, arr] of Object.entries(state.puz.lt || {})) if (arr.length >= 5) { const sr = arr.reduce((a, b) => a + b, 0) / arr.length; score.set(k, (score.get(k) || 0) + (1 - sr) * 8); }
    const out = [...score.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((k) => LI_NAME[k]).slice(0, 4);
    return out.length ? out : ["hangingPiece", "fork", "mateIn2", "pin"];
  }
  function themeStat(k) { const a = (state.puz.lt || {})[k] || []; return { n: a.length, sr: a.length ? a.reduce((x, y) => x + y, 0) / a.length : null }; }
  function lpRecordThemes(p, ok) {
    const lt = state.puz.lt || (state.puz.lt = {});
    for (const t of p.themes) { if (SKIP_STAT.has(t) || !LI_NAME[t]) continue; const a = lt[t] || (lt[t] = []); a.push(ok ? 1 : 0); if (a.length > 30) a.shift(); }
  }
  function lpRate(p, ok) {
    const P = state.puz, t = TODAY();
    if (P.r == null) { P.r = pzStartRating(); if (LP && LP.r0 == null) LP.r0 = P.r; }
    const exp = 1 / (1 + Math.pow(10, ((p.rating || P.r) - P.r) / 400)), K = P.n < 30 ? 32 : 16;
    const delta = Math.round(K * ((ok ? 1 : 0) - exp));
    P.r = clamp(P.r + delta, 100, 3300); P.n++;
    const last = P.hist[P.hist.length - 1]; if (last && last[0] === t) last[1] = P.r; else P.hist.push([t, P.r]);
    if (P.hist.length > 400) P.hist.splice(0, P.hist.length - 400);
    P.ls = P.ls || { n: 0, ok: 0 }; P.ls.n++; if (ok) P.ls.ok++;
    if (p.src === "me") { const it = state.puz.it[p.ref.id] || { e: 2.5, r: 0, i: 0, d: t, n: 0, ok: 0, last: -1 }; it.n++; if (ok) { it.ok++; it.i = it.r === 0 ? 1 : it.r === 1 ? 3 : Math.round(it.i * it.e); it.r++; it.d = t + it.i; } else { it.r = 0; it.i = 0; it.d = t + 1; } it.last = t; state.puz.it[p.ref.id] = it; }
    const d = dayRec(); d.done++; if (ok) d.ok++;
    touch();
    return delta;
  }

  /* --- the runner */
  async function lpFill() {
    const L = LP; if (!L || L.loading) return;
    L.loading = true;
    try {
      let batch = [];
      const want = L.mode === "rush" ? RUSH_TIERS[Math.min(RUSH_TIERS.length - 1, L.fetched)] : diffFor(state.puz.r || pzStartRating());
      const angle = L.angle || (L.source === "weak" ? L.weak[L.fetched % L.weak.length] : "mix");
      if (LI_OK !== false && !L.onlyMine) {
        try { batch = await liBatch(angle, want, L.mode === "rush" ? 4 : 10); }
        catch (e) { if (LI_OK == null) LI_OK = false; }
      }
      if (L.source !== "theme" && (!batch.length || L.fetched % 3 === 1)) {
        const mine = ownExact((p) => !L.used.has("me:" + p.id)).sort(() => Math.random() - 0.5).slice(0, batch.length ? 1 : 6);
        batch = batch.concat(mine);
      }
      batch = batch.filter((p) => !L.used.has(p.id));
      if (L.mode === "rush") batch.sort((a, b) => a.rating - b.rating);
      L.queue.push(...batch); L.fetched++;
      if (!batch.length) L.empty = (L.empty || 0) + 1;
    } finally { L.loading = false; }
  }
  async function lpStart(o) {
    stopLive();
    LP = Object.assign({ mode: "rated", queue: [], used: new Set(), fetched: 0, cur: null, results: [], streak: 0, score: 0, strikes: 0, r0: state.puz.r }, o);
    if (LP.source === "weak") LP.weak = weakThemes();
    PZ = null; go("puzzles");
    renderPuzzles();
    await lpFill();
    if (!LP.queue.length) await lpFill();
    if (!LP.queue.length) { LP.cur = null; LP.error = LI_OK === false ? "Couldn't reach Lichess for puzzles" + (window.claude ? " (pages inside Claude can't contact other websites; use your GitHub Pages site)" : "") + ", and there are no puzzles from your own games yet." : "No puzzles found for that choice."; renderPuzzles(); return; }
    if (LP.mode === "rush" && LP.secs) { LP.ends = Date.now() + LP.secs * 1000; LP.timer = setInterval(lpTick, 250); }
    lpNext();
  }
  function lpTick() {
    const L = LP; if (!L || L.over) return;
    const left = Math.max(0, L.ends - Date.now());
    const el = $("#lp-clock"); if (el) { el.textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`; el.classList.toggle("low", left < 20000); }
    if (left <= 0) lpEnd("Time's up");
  }
  function lpEnd(why) {
    const L = LP; if (!L || L.over) return;
    L.over = why; clearInterval(L.timer); LB.interactive = false;
    if (L.mode === "rush") {
      const key = L.rushKey, best = (state.puz.rush || (state.puz.rush = {}))[key] || 0;
      L.newBest = L.score > best;
      if (L.newBest) state.puz.rush[key] = L.score;
      (state.puz.rushHist || (state.puz.rushHist = [])).push([TODAY(), key, L.score]);
      if (state.puz.rushHist.length > 200) state.puz.rushHist.shift();
      touch(); SND.play(L.newBest ? "best" : "end");
    }
    renderLpSide();
  }
  async function lpNext() {
    const L = LP; if (!L || L.over) return;
    if (L.queue.length < 3) lpFill();
    if (!L.queue.length) {
      L.cur = null; renderLpSide();
      await lpFill();
      if (LP !== L) return;
      if (!L.queue.length) { if (L.mode === "rush") lpEnd("No more puzzles"); else { L.error = "No more puzzles right now."; renderPuzzles(); } return; }
    }
    const p = L.queue.shift(); L.used.add(p.id);
    L.cur = { p, board: p.start.copy(), step: 0, failed: false, hints: 0, done: false, last: p.last, msg: null, t0: Date.now() };
    LB.interactive = true;
    LB.histReset([p.prev ? { b: p.prev, last: p.prevLast } : null, { b: p.start, last: p.last }]);
    LB.set(p.start.copy(), p.side, p.last, {});
    if (p.prev) LB.playIn(L.mode === "rush" ? 280 : 480);
    renderLpSide();
  }
  function lpMove(m) {
    const L = LP, c = L && L.cur; if (!c || c.done || c.busy || L.over) return;
    const p = c.p, u = E.uci(m), before = c.board.copy(), after = before.copy(); after.push(m);
    const mates = after.inCheck() && !after.moves().length;
    const lastStep = c.step * 2 + 1 >= p.sol.length;
    const ok = u === p.sol[c.step * 2] || (lastStep && mates);
    moveSound(before, m);
    LB.interactive = false; LB.set(after.copy(), p.side, [m[0], m[1]], { anim: !LB.dragged });
    if (ok) {
      c.board = after; LB.rec(after, [m[0], m[1]]);
      if (lastStep || mates) return lpSolved();
      c.busy = true; c.msg = { kind: "ok", text: "Correct! Keep going." }; renderLpSide();
      setTimeout(() => {
        if (LP !== L || L.cur !== c) return;
        const rm = RVW.uciMove(c.board, p.sol[c.step * 2 + 1]); if (!rm) return lpSolved();
        moveSound(c.board, rm); c.board.push(rm); c.last = [rm[0], rm[1]]; c.step++; c.busy = false;
        LB.rec(c.board, c.last);
        LB.interactive = true; LB.set(c.board.copy(), p.side, c.last, { anim: true });
        renderLpSide();
      }, L.mode === "rush" ? 260 : 420);
      return;
    }
    LB.flash("no"); SND.play("bad");
    if (L.mode === "rush") {
      c.done = true; L.strikes++; L.results.push({ p, ok: false });
      const exp = RVW.uciMove(before, p.sol[c.step * 2]);
      setTimeout(() => { if (LP !== L) return; LB.set(before.copy(), p.side, c.last, exp ? { arrows: [{ from: exp[0], to: exp[1], color: "rgba(64,150,80,.9)" }] } : {}); }, 350);
      renderLpSide();
      setTimeout(() => { if (LP !== L) return; if (L.strikes >= 3) lpEnd("Three strikes"); else lpNext(); }, 1100);
      return;
    }
    if (!c.failed) { c.failed = true; L.streak = 0; c.delta = lpRate(p, false); lpRecordThemes(p, false); L.results.push({ p, ok: false, delta: c.delta }); }
    c.msg = { kind: "no", text: "That's not it. Try again, or see the solution." };
    renderLpSide();
    setTimeout(() => { if (LP === L && L.cur === c && !c.done) { LB.interactive = true; LB.set(c.board.copy(), p.side, c.last, {}); } }, 700);
  }
  function lpSolved() {
    const L = LP, c = L.cur, p = c.p; c.done = true; c.busy = false; LB.interactive = false; LB.flash("ok"); SND.play("ok");
    if (L.mode === "rush") {
      L.score++; L.results.push({ p, ok: true }); renderLpSide();
      setTimeout(() => { if (LP === L && !L.over) lpNext(); }, 380);
      return;
    }
    if (!c.failed && !c.hints) { L.streak++; c.delta = lpRate(p, true); lpRecordThemes(p, true); L.results.push({ p, ok: true, delta: c.delta }); }
    else if (!c.failed) { c.delta = lpRate(p, false); lpRecordThemes(p, false); L.results.push({ p, ok: false, delta: c.delta }); }
    c.msg = { kind: "ok", text: c.hints ? "Solved, with help." : c.failed ? "Solved on a second try." : "Solved!" };
    renderLpSide();
    if (state.settings.autoNext && !c.failed && !c.hints) c.auto = setTimeout(() => { if (LP === L && L.cur === c) lpNext(); }, 1500);
  }
  function lpHint() {
    const L = LP, c = L && L.cur; if (!c || c.done || L.mode === "rush") return;
    c.hints++;
    const exp = RVW.uciMove(c.board, c.p.sol[c.step * 2]);
    if (exp) LB.set(c.board.copy(), c.p.side, c.last, { marks: { [exp[0]]: "hint" } });
    if (!c.failed && c.hints === 1) { c.delta = lpRate(c.p, false); lpRecordThemes(c.p, false); c.failed = true; L.streak = 0; L.results.push({ p: c.p, ok: false, delta: c.delta }); }
    c.msg = { kind: "info", text: `Hint: move the ${RVW.PIECE[c.board.b[exp ? exp[0] : 0].toLowerCase()] || "piece"} on ${exp ? E.sqName(exp[0]) : "?"}.` };
    renderLpSide();
  }
  function lpShow() {
    const L = LP, c = L && L.cur; if (!c || c.done || L.mode === "rush") return;
    if (!c.failed) { c.failed = true; L.streak = 0; c.delta = lpRate(c.p, false); lpRecordThemes(c.p, false); L.results.push({ p: c.p, ok: false, delta: c.delta }); }
    c.done = true; LB.interactive = false;
    const rest = c.p.sol.slice(c.step * 2); let b = c.board.copy(), i = 0;
    c.msg = { kind: "no", text: `Solution: ${E.numbered(RVW.playLine(c.board, rest, 12).sans, (c.board.fullmove - 1) * 2 + (c.board.white ? 0 : 1))}` };
    renderLpSide();
    const tick = () => { if (LP !== L || L.cur !== c || i >= rest.length) return; const m = RVW.uciMove(b, rest[i]); if (!m) return; if (LB.view < 0) moveSound(b, m); b.push(m); i++; LB.rec(b, [m[0], m[1]]); LB.set(b.copy(), c.p.side, [m[0], m[1]], { anim: true }); setTimeout(tick, 700); };
    setTimeout(tick, 300);
  }
  function renderLpSide() {
    const L = LP, box = $("#lp-side"), top = $("#lp-top"); if (!L || !box) return;
    const R = state.puz.r;
    if (L.mode === "rush") {
      const left = L.ends ? Math.max(0, L.ends - Date.now()) : null;
      top.innerHTML = `<div class="rush-top"><div><small>${esc(L.title)}</small><b id="lp-clock" class="${left != null && left < 20000 ? "low" : ""}">${left == null ? "&#8734;" : `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`}</b></div><div><small>Score</small><b>${L.score}</b></div><div><small>Strikes</small><b class="strikes">${[0, 1, 2].map((i) => `<i class="${i < L.strikes ? "on" : ""}">&#10005;</i>`).join("")}</b></div></div>`;
      if (L.over) {
        const best = (state.puz.rush || {})[L.rushKey] || 0;
        box.innerHTML = `<h3>${esc(L.over)}</h3><p class="big">${L.score}</p><p>${L.newBest ? "New personal best!" : `Your best in this mode: ${best}.`}</p>
          <div class="rush-res">${L.results.map((x) => `<span class="${x.ok ? "ok" : "no"}" title="${esc((x.p.rating || "") + " " + (x.p.themes || []).map((t) => LI_NAME[t] || t).join(", "))}">${x.ok ? "&#10003;" : "&#10005;"}</span>`).join("")}</div>
          ${L.results.some((x) => !x.ok) ? `<h4>Missed puzzles</h4><ul class="plain small">${L.results.filter((x) => !x.ok).slice(0, 8).map((x) => `<li>${x.p.rating ? `Rated ${x.p.rating}` : "Your game"}${x.p.themes.length ? " - " + esc(x.p.themes.filter((t) => LI_NAME[t] && !SKIP_STAT.has(t)).map((t) => LI_NAME[t]).join(", ")) : ""} <button class="btn ghost sm" data-act="lp-look" data-id="${esc(x.p.id)}">Look again</button></li>`).join("")}</ul>` : ""}
          <div class="row"><button class="btn" data-act="lp-again">Play again</button><button class="btn ghost" data-act="lp-hub">Back to puzzles</button></div>`;
        return;
      }
      const c = L.cur;
      box.innerHTML = `<p class="who">${c ? (c.p.side === "w" ? "White" : "Black") + " to play" : "Loading puzzles..."}</p>${c ? `<p class="small">Puzzle ${L.results.length + 1}${c.p.rating ? ` - rated ${c.p.rating}` : ""}${c.p.src === "me" ? " - from your game" : ""}</p>` : ""}
        <div class="rush-res">${L.results.map((x) => `<span class="${x.ok ? "ok" : "no"}">${x.ok ? "&#10003;" : "&#10005;"}</span>`).join("")}</div>
        <div class="row"><button class="btn ghost sm" data-act="lp-end">End run</button></div>`;
      return;
    }
    const delta = R != null && L.r0 != null ? R - L.r0 : 0;
    top.innerHTML = `<div class="rush-top rated"><div><small>Puzzle rating</small><b>${R != null ? R : "-"}</b>${L.cur && L.cur.delta != null ? `<span class="dl ${L.cur.delta >= 0 ? "up" : "dn"}">${L.cur.delta >= 0 ? "+" : ""}${L.cur.delta}</span>` : ""}</div><div><small>This session</small><b>${delta >= 0 ? "+" : ""}${delta}</b></div><div><small>Streak</small><b>${L.streak}</b></div></div>`;
    if (L.error) { box.innerHTML = `<p>${esc(L.error)}</p><div class="row"><button class="btn" data-act="lp-again">Try again</button><button class="btn ghost" data-act="lp-hub">Back to puzzles</button></div>`; return; }
    const c = L.cur;
    if (!c) { box.innerHTML = `<p>Loading puzzles...</p>`; return; }
    const p = c.p, th = p.themes.filter((t) => LI_NAME[t] && !SKIP_STAT.has(t));
    box.innerHTML = `<p class="ctx">${esc(L.title)}${p.rating ? ` - puzzle rated ${p.rating}` : ""}</p>
      <p class="who">${p.side === "w" ? "White" : "Black"} to play</p>
      ${p.src === "me" ? `<p class="small">From your game vs ${esc(p.opp || "")}${p.date ? " (" + esc(p.date) + ")" : ""}: the win you missed.</p>` : ""}
      <div class="fb ${c.msg ? esc(c.msg.kind) : ""}"><p>${esc(c.msg ? c.msg.text : "Find the best move.")}${c.done && c.delta != null ? ` <b class="dl ${c.delta >= 0 ? "up" : "dn"}">${c.delta >= 0 ? "+" : ""}${c.delta}</b>` : ""}</p>${c.done && th.length ? `<p class="why">Themes: ${esc(th.map((t) => LI_NAME[t]).join(", "))}</p>` : ""}</div>
      <div class="row tools">${c.done ? `<button class="btn" data-act="lp-next" id="lp-next">Next puzzle</button><button class="btn ghost" data-act="lp-analyse">Analyse</button>${p.lid ? `<a class="btn ghost" href="https://lichess.org/training/${esc(p.lid)}" target="_blank" rel="noopener">On Lichess</a>` : ""}` : `<button class="btn ghost" data-act="lp-hint">Hint</button><button class="btn ghost" data-act="lp-show">Solution</button>`}</div>
      <p class="small">${L.results.filter((x) => x.ok).length} solved of ${L.results.length} this session. A wrong move or a hint costs rating, even if you then solve it.</p>
      <p class="small rc-tip">Right-click squares to mark them, or right-drag to draw arrows.</p>`;
    const nb = $("#lp-next"); if (nb) nb.focus({ preventScroll: true });
  }
  function rushStart(type, source, theme) {
    const secs = type === "3m" ? 180 : type === "5m" ? 300 : 0;
    const srcName = source === "weak" ? "My weak themes" : source === "theme" ? LI_NAME[theme] || theme : "Mixed";
    lpStart({ mode: "rush", secs, source, angle: source === "theme" ? theme : null, rushKey: `${type}:${source === "theme" ? theme : source}`, title: `${type === "survival" ? "Survival" : type === "3m" ? "3 minutes" : "5 minutes"} - ${srcName}` });
  }

  /* ------------------------------------------------------------ getting started, games archive, openings explorer, shortcuts */
  let GL = { q: "", res: "all", col: "all", todo: false, show: 50 };
  function renderGmList() {
    const box = $("#gm-list"); if (!box || !lastAnalysis) return;
    const q = GL.q.toLowerCase();
    const rows = recentImported().filter((g) => (GL.res === "all" || g.res === GL.res) && (GL.col === "all" || g.color === GL.col) &&
      (!q || (`${g.white} ${g.black} ${g.op} ${g.date}`).toLowerCase().includes(q)));
    const withRv = rows.map((g) => { const meta = metaFromImport(g), id = gameId(meta), rv = findReview(id); return { g, id, rv }; }).filter((x) => !GL.todo || !x.rv);
    const shown = withRv.slice(0, GL.show);
    box.querySelector("#gl-body").innerHTML = shown.length ? `<div class="scroll"><table class="stack gl"><thead><tr><th>Opponent</th><th>Date</th><th>Colour</th><th>Result</th><th>Opening</th><th>Accuracy</th><th></th></tr></thead><tbody>${shown.map(({ g, id, rv }) => {
      const opp = g.color === "w" ? g.black : g.white, a = rv && rv.acc ? rv.acc[g.color] : null;
      return `<tr><td>${esc(opp)}${g.or ? ` <small>(${g.or})</small>` : ""}</td><td>${esc(g.date || "-")}</td><td>${g.color === "w" ? "White" : "Black"}</td><td><span class="res r-${g.res}">${g.res === "W" ? "Win" : g.res === "L" ? "Loss" : "Draw"}</span></td><td>${esc(familyOf(g.op))}</td><td${a != null ? "" : ' class="na"'}>${a != null ? a.toFixed(0) + "%" : "-"}</td><td><button class="btn ghost sm" data-act="rv-open-imp" data-id="${esc(id)}">${rv ? "Open" : "Review"}</button></td></tr>`;
    }).join("")}</tbody></table></div>${withRv.length > GL.show ? `<div class="row"><button class="btn ghost sm" data-act="gl-more">Show more (${withRv.length - GL.show} left)</button></div>` : ""}` : `<p class="empty">No games match.</p>`;
    box.querySelector("#gl-count").textContent = `${withRv.length} game${withRv.length === 1 ? "" : "s"}`;
    $$("#gl-res button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === GL.res));
    $$("#gl-col button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === GL.col));
    $("#gl-todo").checked = GL.todo;
  }

  let EXP = { color: "w", path: [] }, XB = null;
  function expNext() {
    const games = lastAnalysis ? lastAnalysis.an.games.filter((g) => g.color === EXP.color) : [], p = EXP.path, n = p.length;
    const here = games.filter((g) => g.sans.length >= n && p.every((s, i) => g.sans[i] === s));
    const nx = new Map();
    here.forEach((g) => { const s2 = g.sans[n]; if (!s2) return; if (!nx.has(s2)) nx.set(s2, perf()); addPerf(nx.get(s2), g); });
    return { here, next: [...nx.entries()].sort((a, b) => b[1].n - a[1].n) };
  }
  function renderExplorer() {
    const box = $("#gm-explore"); if (!box || !lastAnalysis) return;
    const { here, next } = expNext();
    const b = new E.Board(); let last = null;
    for (const s2 of EXP.path) { const m = moveFromSan(b, s2); if (!m) break; last = [m[0], m[1]]; b.push(m); }
    XB.interactive = true; XB.set(b, EXP.color, last, {});
    let opening = ""; { const c = new E.Board(), idx = nameIndex(); for (const s2 of EXP.path) { const m = moveFromSan(c, s2); if (!m) break; c.push(m); const h = idx.get(c.epd()); if (h) opening = h.name; } }
    const tot = perf(); here.forEach((g) => addPerf(tot, g));
    const mine = (EXP.path.length % 2 === 0) === (EXP.color === "w");
    $$("#xp-col button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === EXP.color));
    box.querySelector("#xp-path").innerHTML = EXP.path.length ? `${esc(E.numbered(EXP.path))}${opening ? ` <small>- ${esc(opening)}</small>` : ""}` : "Starting position";
    box.querySelector("#xp-sum").textContent = here.length ? `${here.length} of your games reached this position: you scored ${Math.round(score(tot))}% (${tot.w} won, ${tot.d} drawn, ${tot.l} lost). ${mine ? "Your moves here:" : "Your opponents' replies here:"}` : "None of your games reached this position.";
    box.querySelector("#xp-rows").innerHTML = next.length ? next.slice(0, 14).map(([s2, p]) => {
      const w = 100 * p.w / p.n, d = 100 * p.d / p.n, l = 100 - w - d;
      return `<li><button class="xrow" data-act="xp-go" data-s="${esc(s2)}"><b>${esc(s2)}</b><span class="nm">${p.n}</span><span class="wdl" title="${p.w} won, ${p.d} drawn, ${p.l} lost"><i class="w" style="width:${w.toFixed(1)}%"></i><i class="d" style="width:${d.toFixed(1)}%"></i><i class="l" style="width:${l.toFixed(1)}%"></i></span><span class="sc">${Math.round(score(p))}%</span></button></li>`;
    }).join("") : `<li class="empty">No more moves from your games here.</li>`;
  }
  function expMove(m) {
    const b = XB.board, san = b.san(m), { next } = expNext();
    if (next.some(([s2]) => E.cleanSan(s2) === E.cleanSan(san))) { EXP.path.push(next.find(([s2]) => E.cleanSan(s2) === E.cleanSan(san))[0]); moveSound(b, m); renderExplorer(); }
    else { XB.flash("no"); toast(`You've never had ${san} on the board here. Try one of the listed moves.`); renderExplorer(); }
  }
  function showKeys() { dlgBack = document.activeElement; $("#keys-help").hidden = false; $("#keys-close").focus(); }
  function hideKeys() { $("#keys-help").hidden = true; if (dlgBack && dlgBack.isConnected && dlgBack.focus) dlgBack.focus({ preventScroll: true }); }

  /* ------------------------------------------------------------ OPPONENTS: scout a player before you play them
     Their public games are downloaded and studied here: what they open with, how they score, their habits, and (with
     Stockfish) where they go wrong. Everything is turned into a short plan in plain words. */
  const OPC = new Map();                 // id -> { an, det: Map(game -> details), ev: { gameId: summary }, stats }
  let OPV = { id: null, tab: "plan", speed: null, xp: { color: "w", path: [] }, sheet: false }, OB = null, OP_BUSY = false, OP_T = 0, OPJ_RESUME = null;
  const oppId = (site, user) => (site === "lichess" ? "l-" : "c-") + String(user).toLowerCase();
  const oppOf = (id) => (state.opps || []).find((o) => o.id === id) || null;
  const curOppId = () => (route.startsWith("opp-") ? route.slice(4) : null);
  const oName = (o) => (o && (o.name || o.user)) || "This player";
  const GID = new WeakMap();
  const gidOf = (g) => { if (!GID.has(g)) GID.set(g, gameId(metaFromImport(g))); return GID.get(g); };
  const pctS = (x) => `${Math.round(x)}%`;
  const share = (a, b) => (b ? (100 * a) / b : 0);
  const mvLabel = (sans, k) => `${Math.floor(k / 2) + 1}${k % 2 ? "..." : "."}${sans[k]}`;
  const seqText = (sans) => E.numbered(sans);
  function seqName(sans) {
    const idx = nameIndex(), b = new E.Board(); let hit = null;
    for (const s of sans) { const m = moveFromSan(b, s); if (!m) break; b.push(m); const h = idx.get(b.epd()); if (h) hit = h; }
    return hit ? hit.name : "";
  }
  // shared with My games: download someone's games from Chess.com or Lichess as one PGN text
  async function downloadPgn(site, u, n, say, whose) {
    let text = "";
    if (site === "lichess") {
      say(`Downloading ${whose} last ${n} games from Lichess...`);
      text = await getText(liGames(u, n));
    } else {
      say(`Finding ${whose} Chess.com game archive...`);
      const arch = JSON.parse(await getText(`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/games/archives`));
      const months = (arch.archives || []).slice().reverse();
      let count = 0;
      for (let i = 0; i < months.length && count < n; i++) {
        const mm = months[i].match(/(\d{4})\/(\d{2})$/);
        say(`Downloading ${mm ? new Date(+mm[1], +mm[2] - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "games"}... (${count} games so far)`);
        let t;
        try { t = await getText(months[i] + "/pgn"); } catch (e) { if (count) break; throw e; }
        count += (t.match(/^\[Event /gm) || []).length;
        text = t + "\n\n" + text;
      }
    }
    return text;
  }
  // facts a game's moves give away beyond the result: castling, when queens came off, whether it reached an endgame, the clock
  function gameDetail(g) {
    const b = new E.Board(), VAL = { n: 3, b: 3, r: 5, q: 9 };
    let cs = null, cply = null, qoff = null, eg = null;
    for (let k = 0; k < g.sans.length; k++) {
      const m = moveFromSan(b, g.sans[k]); if (!m) break;
      const mover = k % 2 === 0 ? "w" : "b";
      if (mover === g.color && !cs && /^O-O/.test(g.sans[k])) { cs = g.sans[k].startsWith("O-O-O") ? "long" : "short"; cply = k; }
      b.push(m);
      if (qoff == null || eg == null) {
        let q = 0, np = 0;
        for (const p of b.b) if (p) { const t = p.toLowerCase(); if (t === "q") q++; if (VAL[t]) np += VAL[t]; }
        if (qoff == null && q === 0) qoff = k + 1;
        if (eg == null && (np <= 20 || (q === 0 && np <= 26))) eg = k + 1;
      }
    }
    const tm = /^(\d+)(?:\+(\d+))?$/.exec(g.tc || ""), base = tm ? +tm[1] : null;
    let tt = false, endClk = null;
    if (g.clk && base) {
      const mine = g.clk.filter((c, i) => (i % 2 === 0) === (g.color === "w") && c != null);
      if (mine.length) { endClk = mine[mine.length - 1]; tt = mine.some((c) => c <= Math.max(10, base * 0.1)); }
    }
    return { cs, cply, qoff, eg, tt, endClk, base };
  }
  async function oppLoad(id, an0) {
    if (OPC.has(id)) return OPC.get(id);
    const o = oppOf(id); if (!o) return null;
    let an = an0;
    if (!an) {
      let raw = null; try { raw = await IDB.get("opp:" + id); } catch (e) { raw = null; }
      if (!raw || !raw.text) return null;
      an = await analyzeGames(raw.text, o.user);
    }
    const det = new Map();
    for (let i = 0; i < an.games.length; i++) { det.set(an.games[i], gameDetail(an.games[i])); if (i % 80 === 79) await new Promise((r) => setTimeout(r, 0)); }
    let ev = null; try { ev = await IDB.get("oppev:" + id); } catch (e) { ev = null; }
    const C = { an, det, ev: (ev && ev.g) || {}, stats: null };
    OPC.set(id, C);
    return C;
  }
  function oppSpeeds(C) {
    const m = new Map(); C.an.games.forEach((g) => m.set(g.speed, (m.get(g.speed) || 0) + 1));
    return [...m.entries()].filter(([s]) => s && s !== "daily").sort((a, b) => b[1] - a[1]);
  }
  const oppSpeed = (C) => { const s = oppSpeeds(C); return s.length && s[0][1] >= 10 ? s[0][0] : "all"; };
  const byNewest = (a, b) => ((b.date || "") + " " + (b.time || "")).localeCompare((a.date || "") + " " + (a.time || ""));

  async function oppScout(site, u, n, fileText) {
    const onDetail = !!curOppId(), st = onDetail ? $("#op-engbar") : $("#op-st");
    const say = (t) => { if (st) st.innerHTML = t ? (onDetail ? `<div class="op-eng"><span>${esc(t)}</span></div>` : `<p class="small">${esc(t)}</p>`) : ""; };
    u = (u || "").trim();
    if (!u) { toast("Type their username first."); const inp = $("#op-user"); if (inp) inp.focus(); return; }
    if (!/^[A-Za-z0-9_-]{2,30}$/.test(u)) { say(`That doesn't look like a ${SITE_NAME[site]} username (letters, numbers, - and _ only).`); return; }
    if (OP_BUSY) return;
    OP_BUSY = true; const goBtn = $("#op-go"); if (goBtn) goBtn.disabled = true;
    const id = oppId(site, u);
    try {
      let text = fileText != null ? fileText : await downloadPgn(site, u, n, say, "their");
      // Chess.com sends whole months: keep the newest games asked for (older months come first in the text)
      if (fileText == null && n) { const parts = text.split(/\n(?=\[Event )/).filter((x) => /\[Event /.test(x)); if (parts.length > n) text = parts.slice(-n).join("\n"); }
      const count = (text.match(/^\[Event /gm) || []).length;
      if (!count) { say(fileText != null ? "That file has no games in it." : `No games found for "${u}" on ${SITE_NAME[site]}.`); return; }
      say(`Got ${pl(count, "game")}. Reading them...`);
      // games already scouted stay: a new download adds to them (same games are counted once)
      let old = null; try { old = fileText != null ? await IDB.get("opp:" + id) : null; } catch (e) { old = null; }
      const all = old && old.text ? old.text + "\n\n" + text : text;
      const an = await analyzeGames(all, u);
      if (!an.games.length) { say(`None of these games are by "${u}" (or they're all unfinished or chess variants). Check the username.`); return; }
      await IDB.set("opp:" + id, { text: all, fetched: Date.now() });
      let o = oppOf(id);
      if (!o) { o = { id, site, user: u, added: Date.now(), note: "" }; state.opps = [o].concat(state.opps || []); }
      if (JOB && JOB.kind === "opp" && JOB.oid === id) { cancelJob(); jobUi(); }   // restarted below on the new games
      OPC.delete(id);
      const C = await oppLoad(id, an);
      if (!C || !C.an.games.length) { say(`"${u}" has no finished standard games we can read.`); return; }
      const g0 = C.an.games.slice().sort(byNewest)[0];
      o.name = g0.color === "w" ? g0.white : g0.black; o.user = u; o.fetched = Date.now(); o.n = C.an.games.length; if (n) o.want = n;
      oppCardFacts(o, C); touch();
      say(""); const inp = $("#op-user"); if (inp && !onDetail) inp.value = "";
      if (OPV.id !== id || !onDetail) OPV = { id, tab: "plan", speed: oppSpeed(C), xp: { color: "w", path: [] }, sheet: false };
      else { OPV.speed = null; C.stats = null; }
      go("opp-" + id);
      if (onDetail) toast(`Updated: ${pl(C.an.games.length, "game")} by ${oName(o)}.`);
      setTimeout(() => oppAnalyse(id, { limit: 20, quiet: true }), 400);   // Stockfish on their last 20 games straight away
    } catch (e) {
      if (e && e.code === 404) say(`${SITE_NAME[site]} has no player called "${u}". Check the spelling.`);
      else if (e && e.code === 429) say(`${SITE_NAME[site]} says it's busy. Wait a minute and try again.`);
      else if (st) st.innerHTML = `<div class="op-fail"><p class="small">This page couldn't download from ${SITE_NAME[site]} directly${window.claude ? " (pages shown inside Claude can't contact other websites)" : ""}. Download their games with ${site === "lichess" ? "this link" : "one click per month"}, then choose the file${site === "lichess" ? "" : "s"} here:</p>${fallbackLinks(site, u, n || 200).replace(/your last/g, "their last")}<label class="btn ghost sm op-pick">Choose the file${site === "lichess" ? "" : "s"}<input type="file" data-op-file data-site="${esc(site)}" data-u="${esc(u)}" accept=".pgn,.txt" multiple hidden></label></div>`;
    } finally { OP_BUSY = false; if (goBtn) goBtn.disabled = false; }
  }
  // what the cards on the list show, kept in your saved progress so the list draws instantly
  function oppCardFacts(o, C) {
    const sp = oppSpeed(C), games = C.an.games.filter((g) => sp === "all" || g.speed === sp).sort(byNewest);
    const p = perf(); games.forEach((g) => addPerf(p, g));
    o.speed = sp; o.rating = games.length ? games[0].r : 0; o.score = Math.round(score(p));
    try { o.arche = buildReport({ games }).arche; } catch (e) { /* not needed */ }
  }

  /* --- the numbers behind the plan */
  function oppStats(C, speed) {
    if (C.stats && C.stats.speed === speed) return C.stats.S;
    const games = C.an.games.filter((g) => speed === "all" || g.speed === speed).sort(byNewest);
    const S = { speed, games, n: games.length, all: perf(), w: perf(), b: perf() };
    games.forEach((g) => { addPerf(S.all, g); addPerf(g.color === "w" ? S.w : S.b, g); });
    S.rating = games.length ? games[0].r : 0;
    const d0 = games.length ? whenOf(games[0]) : null;
    const old = d0 ? games.find((g) => { const t = whenOf(g); return t && d0 - t >= 30 * 86400000; }) : null;
    S.ratingOld = old ? old.r : 0;
    S.from = games.length ? games[games.length - 1].date : ""; S.to = games.length ? games[0].date : "";
    S.rep = games.length ? buildReport({ games }) : null;
    const cnt = (arr, key) => { const m = new Map(); arr.forEach((g) => { const k = key(g); if (!k) return; if (!m.has(k)) m.set(k, perf()); addPerf(m.get(k), g); }); return [...m.entries()].sort((a, b) => b[1].n - a[1].n); };
    const W = games.filter((g) => g.color === "w"), B = games.filter((g) => g.color === "b");
    S.W = W; S.B = B;
    S.first = cnt(W, (g) => g.sans[0]);                  // their first move as White
    S.faced = cnt(B, (g) => g.sans[0]);                  // the first moves they face as Black
    S.replies = {}; S.faced.slice(0, 4).forEach(([m]) => { S.replies[m] = cnt(B.filter((g) => g.sans[0] === m), (g) => g.sans[1]); });
    S.answers = {}; S.first.slice(0, 3).forEach(([m]) => { S.answers[m] = cnt(W.filter((g) => g.sans[0] === m), (g) => g.sans[1]); });
    S.famW = cnt(W, (g) => familyOf(g.op)); S.famB = cnt(B, (g) => familyOf(g.op));
    // lines: after a move by their opponent (something you can choose) where they score badly, and after their own move where they do well
    const lines = (arr, color, theirs) => {
      const base = perf(); arr.forEach((g) => addPerf(base, g));
      const nodes = new Map(), cnt = new Map();
      arr.forEach((g) => { for (let k = 1; k <= Math.min(14, g.sans.length); k++) { const key = g.sans.slice(0, k).join(" "); cnt.set(key, (cnt.get(key) || 0) + 1); if (k < 2) continue; const byThem = ((k - 1) % 2 === 0) === (color === "w"); if (byThem !== theirs) continue; if (!nodes.has(key)) nodes.set(key, perf()); addPerf(nodes.get(key), g); } });
      // how often they go into a line when their opponent plays its moves: their own choices along the way, multiplied
      const reachOf = (sans) => { let r = 1; for (let i = 0; i < sans.length; i++) { if ((i % 2 === 0) !== (color === "w")) continue; const a = cnt.get(sans.slice(0, i + 1).join(" ")) || 0, b = i ? cnt.get(sans.slice(0, i).join(" ")) || 0 : arr.length; r *= b ? a / b : 0; } return r; };
      const out = [];
      for (const [key, p] of nodes) {
        if (p.n < 5 || p.n < arr.length * 0.04) continue;
        const d = score(p) - score(base), sans = key.split(" "), reach = reachOf(sans);
        if (theirs ? d >= 12 && score(p) >= 60 : d <= -12 && score(p) <= 45 && reach >= 0.12) out.push({ color, sans, p, d, reach });
      }
      // their best weapons: biggest and best-supported gains; weak spots: also how likely you are to get there
      const key = (x) => x.d * Math.sqrt(x.p.n) * (theirs ? 1 : Math.sqrt(x.reach));
      out.sort((a, b) => (theirs ? key(b) - key(a) : key(a) - key(b)));
      const keep = [];
      for (const x of out) { const k = x.sans.join(" "); if (keep.some((y) => { const j = y.sans.join(" "); return k.startsWith(j + " ") || j.startsWith(k + " "); })) continue; keep.push(x); if (keep.length >= 4) break; }
      return keep;
    };
    S.weakLines = lines(W, "w", false).concat(lines(B, "b", false));
    S.strongLines = lines(W, "w", true).concat(lines(B, "b", true));
    // how games go
    S.len = [["Under 25 moves", (g) => g.plies < 50], ["25 to 40 moves", (g) => g.plies >= 50 && g.plies <= 80], ["Over 40 moves", (g) => g.plies > 80]]
      .map(([label, f]) => { const p = perf(); games.filter(f).forEach((g) => addPerf(p, g)); return { label, p }; });
    S.howW = cnt(games.filter((g) => g.res === "W"), (g) => g.how); S.howL = cnt(games.filter((g) => g.res === "L"), (g) => g.how);
    const D = (g) => C.det.get(g) || {};
    const clk = games.filter((g) => D(g).base && g.clk);
    S.clk = { n: clk.length, tt: clk.filter((g) => D(g).tt).length, ttP: perf(), okP: perf() };
    clk.forEach((g) => addPerf(D(g).tt ? S.clk.ttP : S.clk.okP, g));
    const lossN = games.filter((g) => g.res === "L").length, winN = games.filter((g) => g.res === "W").length;
    S.timeLoss = share(games.filter((g) => g.res === "L" && g.how === "time").length, lossN);
    S.timeWin = share(games.filter((g) => g.res === "W" && g.how === "time").length, winN);
    S.resign = share(games.filter((g) => g.res === "L" && g.how === "resignation").length, lossN);
    S.lossN = lossN; S.winN = winN;
    const longG = games.filter((g) => g.plies >= 30);
    S.castle = { n: longG.length, short: 0, long: 0, none: 0, late: 0 };
    longG.forEach((g) => { const d = D(g); if (!d.cs) S.castle.none++; else { S.castle[d.cs]++; if (d.cply >= 30) S.castle.late++; } });
    S.qEarly = perf(); S.qKept = perf(); S.eg = perf(); S.noEg = perf();
    games.forEach((g) => { const d = D(g); addPerf(d.qoff != null && d.qoff <= 40 ? S.qEarly : S.qKept, g); addPerf(d.eg != null ? S.eg : S.noEg, g); });
    S.str = perf(); S.weak = perf(); S.even = perf();
    games.forEach((g) => { if (!g.r || !g.or) return; const d = g.or - g.r; addPerf(d >= 100 ? S.str : d <= -100 ? S.weak : S.even, g); });
    const keep = PT.speed; PT.speed = "all";
    try { S.P = games.length >= 20 ? patternsOf(games) : null; } catch (e) { S.P = null; } finally { PT.speed = keep; }
    S.eng = oppEngine(C, games);
    C.stats = { speed, S };
    return S;
  }
  // Stockfish findings over the games it has checked
  function oppEngine(C, games) {
    const xs = games.map((g) => ({ g, s: C.ev[gidOf(g)] })).filter((x) => x.s);
    const E2 = { n: xs.length };
    if (!xs.length) return E2;
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    E2.acc = avg(xs.map((x) => x.s.acc).filter((v) => v != null));
    E2.ph = {}; for (const [k, nm] of [["o", "opening"], ["m", "middlegame"], ["e", "endgame"]]) { const v = xs.map((x) => x.s.ph && x.s.ph[k]).filter((v2) => v2 != null); if (v.length >= 3) E2.ph[nm] = { acc: avg(v), n: v.length }; }
    const sum = (f) => xs.reduce((a, x) => a + (f(x.s) || 0), 0);
    E2.blunders = sum((s) => s.cnt.blunder) / xs.length; E2.mistakes = sum((s) => s.cnt.mistake) / xs.length; E2.misses = sum((s) => s.cnt.miss) / xs.length;
    E2.withBlunder = share(xs.filter((x) => x.s.cnt.blunder).length, xs.length);
    E2.th = {}; xs.forEach((x) => { for (const t in x.s.th) E2.th[t] = (E2.th[t] || 0) + x.s.th[t]; });
    E2.bad = sum((s) => s.nb); E2.tp = sum((s) => s.tp); E2.tpKnown = xs.filter((x) => x.s.clk).length;
    const ob = xs.map((x) => x.s.ob).filter((v) => v != null); E2.book = ob.length ? avg(ob) : null;
    const fe = xs.map((x) => x.s.fe).filter((v) => v != null); E2.firstErr = fe.length ? avg(fe) : null;
    const won = xs.filter((x) => x.s.peak >= 80), lost = xs.filter((x) => x.s.low <= 20);
    E2.conv = { n: won.length, w: won.filter((x) => x.g.res === "W").length };
    E2.save = { n: lost.length, s: lost.filter((x) => x.g.res !== "L").length };
    E2.worst = [];
    xs.forEach((x) => (x.s.worst || []).forEach((w) => E2.worst.push(Object.assign({ g: x.g }, w))));
    E2.worst.sort((a, b) => b.loss - a.loss); E2.worst = E2.worst.slice(0, 6);
    return E2;
  }
  // one checked game, from the scouted player's side
  function oppSum(rp, ev, rv, g) {
    const c = g.color, mine = rv.recs.filter((r) => r.color === c);
    const ph = {}; mine.forEach((r) => { const p = RVW.phaseOf(rp, r.k)[0]; (ph[p] = ph[p] || []).push(r.acc); });
    const pha = {}; for (const p in ph) if (ph[p].length >= 3) pha[p] = Math.round(10 * ph[p].reduce((x, y) => x + y, 0) / ph[p].length) / 10;
    const cnt = { blunder: 0, mistake: 0, inaccuracy: 0, miss: 0, brilliant: 0, great: 0 }; mine.forEach((r) => { if (cnt[r.cls] != null) cnt[r.cls]++; });
    const bad = mine.filter((r) => r.cls === "blunder" || r.cls === "mistake" || r.cls === "miss");
    const th = {}, themeOf = (r) => { try { return r.cls === "miss" ? RVW.chanceTheme(rp, ev, r.k) : RVW.slipTheme(rp, ev, r.k); } catch (e) { return null; } };
    const d = gameDetail(g); let tp = 0;
    const tags = new Map();
    bad.forEach((r) => { const t = themeOf(r); tags.set(r, t); if (t) th[t] = (th[t] || 0) + 1; const ck = g.clk ? g.clk[r.k] : null; if (ck != null && d.base && ck <= Math.max(20, d.base * 0.1)) tp++; });
    let peak = 0, low = 100;
    rv.recs.forEach((r) => { if (r.k < 8) return; const w = r.color === c ? r.wa : 100 - r.wa; peak = Math.max(peak, w); low = Math.min(low, w); });
    const ob = mine.find((r) => r.cls !== "book" && r.cls !== "forced"), fe = mine.find((r) => ["inaccuracy", "mistake", "blunder", "miss"].includes(r.cls));
    const worst = bad.slice().sort((a, b) => b.loss - a.loss).slice(0, 2).map((r) => {
      const B0 = rp.pos[r.k].board, bm = r.top ? RVW.uciMove(B0, r.top) : null;
      return { k: r.k, san: r.san, best: bm ? B0.san(bm) : null, cls: r.cls, loss: Math.round(r.loss), th: tags.get(r) || null, phase: RVW.phaseOf(rp, r.k), clk: g.clk ? g.clk[r.k] : null };
    });
    return { v: 1, acc: rv.acc[c] == null ? null : Math.round(rv.acc[c] * 10) / 10, ph: pha, cnt, nb: bad.length, th, tp, clk: !!(g.clk && d.base), peak: Math.round(peak), low: Math.round(low),
      ob: ob ? Math.floor(ob.k / 2) + 1 : null, fe: fe ? Math.floor(fe.k / 2) + 1 : null, worst };
  }

  /* --- background Stockfish over their games (shares the engine with My games) */
  async function oppAnalyse(id, opts) {
    opts = opts || {};
    const C = await oppLoad(id), o = oppOf(id); if (!C || !o) return;
    const sp = (OPV.id === id && OPV.speed) || oppSpeed(C);
    let todo = C.an.games.filter((g) => sp === "all" || g.speed === sp).sort(byNewest);
    if (opts.limit) todo = todo.slice(0, opts.limit);
    todo = todo.filter((g) => !C.ev[gidOf(g)]);
    if (!todo.length) { if (!opts.quiet) toast("Stockfish has already checked these games."); oppEngBar(); return; }
    if (JOB && JOB.kind === "review") { if (!opts.quiet) toast("Stockfish is busy with a game review. Try again when it's done."); OPJ_RESUME = { id, limit: opts.limit }; return; }
    if (JOB && JOB.kind === "opp" && JOB.oid === id) return;
    cancelJob();
    const job = JOB = { kind: "opp", oid: id, name: oName(o), total: todo.length, done: 0, prog: 0, perGame: null, limit: opts.limit || 0 };
    jobUi(); oppEngBar();
    for (const g of todo) {
      if (JOB !== job) return;
      const rp = RVW.replay(g.sans);
      if (!rp.moves.length) { job.done++; continue; }
      const g0 = Date.now();
      let ev;
      try { ev = await RVW.analyseGame(rp, pool(), "fast", (p) => { job.prog = p; jobUi(); oppEngBar(); }, { bulk: true }); }
      catch (e) { if (JOB === job) JOB = null; resetEngines(); toast((e && e.message) || "The engine stopped."); jobUi(); oppEngBar(); return; }
      if (!ev || JOB !== job) return;
      const rv = RVW.classify(rp, ev, (epd) => bookSet().has(epd));
      C.ev[gidOf(g)] = oppSum(rp, ev, rv, g);
      IDB.set("oppev:" + id, { v: 1, g: C.ev });
      C.stats = null;
      job.done++; job.prog = 0;
      const took = Date.now() - g0; job.perGame = job.perGame == null ? took : job.perGame * 0.8 + took * 0.2;
      jobUi();
      if (curOppId() === id && Date.now() - OP_T > 4000) { OP_T = Date.now(); renderOpponents(); } else oppEngBar();
    }
    if (JOB !== job) return;
    JOB = null; jobUi();
    toast(`Stockfish checked ${pl(job.total, "game")} by ${job.name}.`); notifyDone(`Scouting ${job.name}: Stockfish checked ${pl(job.total, "game")}.`);
    if (curOppId() === id) renderOpponents();
    resumeJob();
  }
  function oppEngBar() {
    const el = $("#op-engbar"), id = curOppId(); if (!el || !id) return;
    const C = OPC.get(id); if (!C) { el.innerHTML = ""; return; }
    const sp = OPV.speed || oppSpeed(C), games = C.an.games.filter((g) => sp === "all" || g.speed === sp);
    const done = games.filter((g) => C.ev[gidOf(g)]).length, spName = sp === "all" ? "" : sp + " ";
    if (JOB && JOB.kind === "opp" && JOB.oid === id) {
      const left = JOB.perGame != null ? (JOB.total - JOB.done - JOB.prog) * JOB.perGame : null;
      el.innerHTML = `<div class="op-eng"><span>Stockfish is checking their games: ${Math.min(JOB.total, JOB.done + 1)} of ${JOB.total}${left != null ? ` (${fmtDur(left)} left)` : ""}. The plan fills in as it goes.</span><progress max="1" value="${((JOB.done + JOB.prog) / JOB.total).toFixed(3)}"></progress><button class="btn ghost sm" data-act="op-stop">Pause</button></div>`;
    } else if (JOB && JOB.kind === "opp" && !done) el.innerHTML = `<div class="op-eng"><span>Stockfish is busy checking ${esc(JOB.name)}'s games. You can switch it to this player.</span><button class="btn sm" data-act="op-eng" data-n="20">Check their last ${Math.min(20, games.length)} games instead</button></div>`;
    else if (!done) el.innerHTML = `<div class="op-eng"><span>Stockfish hasn't checked their games yet. It finds where they make mistakes.</span><button class="btn sm" data-act="op-eng" data-n="20">Check their last ${Math.min(20, games.length)} games</button></div>`;
    else if (done < games.length) el.innerHTML = `<div class="op-eng"><span>Stockfish checked ${done} of their ${games.length} ${spName}games.</span>${done < Math.min(20, games.length) ? `<button class="btn sm" data-act="op-eng" data-n="20">Finish the last 20</button>` : ""}<button class="btn ghost sm" data-act="op-eng" data-n="0">Go deeper: check all ${games.length}</button></div>`;
    else el.innerHTML = `<div class="op-eng"><span>Stockfish checked all ${games.length} of their ${spName}games.</span></div>`;
  }

  // a scouting run that a game review or "analyse all my games" interrupted carries on afterwards
  function oppResume() { if (!OPJ_RESUME) return; const r = OPJ_RESUME; OPJ_RESUME = null; setTimeout(() => { if (!JOB && oppOf(r.id)) oppAnalyse(r.id, { limit: r.limit, quiet: true }); else if (JOB) OPJ_RESUME = r; }, 400); }

  /* --- turning numbers into advice. Each tip needs enough games behind it; the strongest evidence comes first. */
  const THEME_USE = {
    "hanging-piece": ["They leave pieces unprotected", "After each of their moves, check: can something be taken for free?"],
    "ignored-threat": ["They miss your threats", "Make simple threats. They often don't see what your last move attacks."],
    "allowed-mate": ["They miss mating ideas", "Bring pieces toward their king; checks and mate threats work against them."],
    fork: ["They walk into forks", "Look for knight and queen moves that hit two things at once."],
    tactic: ["They lose material to short tactics", "Every move, look at checks, captures and threats: there is often something there."],
    positional: ["They drift in quiet positions", "Keep it calm and slowly improve your pieces; they tend to go wrong without a clear plan."],
    "missed-mate": ["They miss mates", "When you get in trouble near your king, they may not find the finish."],
    "free-material": ["They miss free material", "A loose piece of yours is less likely to be punished than usual, but don't count on it."],
    "missed-fork": ["They miss forks", "They don't always see forks against you; still, keep your pieces protected."],
    "missed-tactic": ["They miss tactics", "When you slip, they often don't punish it straight away."],
    "missed-plan": ["They miss strong moves", "After your mistakes they often play a normal move instead of the best one."],
  };
  function oppAdvice(S, o) {
    const plan = [], strong = [], weak = [], nm = oName(o), base = score(S.all);
    const pt = (x) => `${Math.round(x)}%`;
    const myGames = lastAnalysis ? lastAnalysis.an.games : [];
    // your most common move after a sequence, from your own games (null without enough of them)
    const myMove = (color, sans) => { const m = new Map(); myGames.forEach((g) => { if (g.color === color && g.sans.length > sans.length && sans.every((s, i) => g.sans[i] === s)) m.set(g.sans[sans.length], (m.get(g.sans[sans.length]) || 0) + 1); }); const t = [...m.entries()].sort((a, b) => b[1] - a[1])[0]; return t && t[1] >= 3 ? t[0] : null; };
    const already = (color, sans) => (myMove(color, sans.slice(0, -1)) === sans[sans.length - 1] ? " You already play it." : "");
    const reachTxt = (r) => (r >= 0.6 ? " They usually go into it." : ` They go into it about ${Math.round(100 * r)}% of the time.`);
    const used = new Set();
    const famOf = (arr) => { const m = new Map(); arr.forEach((g) => { const f = familyOf(g.op); m.set(f, (m.get(f) || 0) + 1); }); const t = [...m.entries()].sort((a, b) => b[1] - a[1])[0]; return t ? t[0] : ""; };
    // 1. you have White: which first move troubles them, and what they answer
    if (S.B.length >= 8) {
      const baseB = score(S.b), opts = S.faced.filter(([, p]) => p.n >= 5);
      const best = opts.slice().sort((a, b) => score(a[1]) - score(b[1]))[0];
      const main = S.faced[0];
      if (best && score(best[1]) <= baseB - 8) {
        const rep = (S.replies[best[0]] || [])[0], repFam = rep ? famOf(S.B.filter((g) => g.sans[0] === best[0] && g.sans[1] === rep[0])) : "";
        plan.push({ w: 3 + (baseB - score(best[1])) / 10, side: "w", t: `When you have White, open with 1.${best[0]}.`, why: `They score only ${pt(score(best[1]))} against it (${pl(best[1].n, "game")}), against ${pt(baseB)} as Black overall.${rep ? ` Expect 1...${rep[0]}${repFam ? ` (${repFam})` : ""}, their usual answer.` : ""}${already("w", [best[0]])}`, line: [best[0]], color: "b" });
        used.add(best[0]);
      } else if (main) {
        const rep = (S.replies[main[0]] || [])[0], repFam = rep ? famOf(S.B.filter((g) => g.sans[0] === main[0] && g.sans[1] === rep[0])) : "";
        if (rep) plan.push({ w: 2, side: "w", t: `When you have White, expect ${repFam || "1..." + rep[0]} against 1.${main[0]}.`, why: `They answer 1.${main[0]} with 1...${rep[0]} in ${pt(share(rep[1].n, main[1].n))} of games and score ${pt(score(rep[1]))} with it. Know your line there.` });
      }
      const wl = S.weakLines.find((x) => x.color === "b" && !used.has(x.sans.join(" ")));
      if (wl) { used.add(wl.sans.join(" ")); plan.push({ w: (2.5 + Math.abs(wl.d) / 15) * (wl.reach >= 0.3 ? 1 : 0.7), side: "w", t: `When you have White, steer for ${seqText(wl.sans)}${seqName(wl.sans) ? ` (${seqName(wl.sans)})` : ""}.`, why: `Their score drops to ${pt(score(wl.p))} there (${pl(wl.p.n, "game")}).${reachTxt(wl.reach)}`, line: wl.sans, color: "b" }); }
    }
    // 2. you have Black: what they open with and which answer troubles them
    if (S.W.length >= 8) {
      const f0 = S.first[0];
      const ans = (S.answers[f0[0]] || []).filter(([, p]) => p.n >= 5);
      const best = ans.slice().sort((a, b) => score(a[1]) - score(b[1]))[0], baseM = score(f0[1]);
      if (best && score(best[1]) <= baseM - 8) { used.add(f0[0] + " " + best[0]); plan.push({ w: 3 + (baseM - score(best[1])) / 10, side: "b", t: `When you have Black, answer 1.${f0[0]} with 1...${best[0]}.`, why: `They open 1.${f0[0]} in ${pt(share(f0[1].n, S.W.length))} of their White games and score just ${pt(score(best[1]))} against 1...${best[0]} (${pl(best[1].n, "game")}).${already("b", [f0[0], best[0]])}`, line: [f0[0], best[0]], color: "w" }); }
      else plan.push({ w: 1.8, side: "b", t: `When you have Black, expect 1.${f0[0]}${famOf(S.W.filter((g) => g.sans[0] === f0[0])) ? `, usually the ${famOf(S.W.filter((g) => g.sans[0] === f0[0]))}` : ""}.`, why: `They play it in ${pt(share(f0[1].n, S.W.length))} of their White games and score ${pt(score(f0[1]))}.` });
      const wl = S.weakLines.find((x) => x.color === "w" && !used.has(x.sans.join(" ")));
      if (wl) {
        used.add(wl.sans.join(" "));
        const two = wl.sans.length === 2, nm2 = seqName(wl.sans);
        plan.push({ w: (2.4 + Math.abs(wl.d) / 15) * (wl.reach >= 0.3 ? 1 : 0.7), side: "b", t: two ? `When you have Black and they open 1.${wl.sans[0]}, answer 1...${wl.sans[1]}.` : `When you have Black, aim for ${seqText(wl.sans)}${nm2 ? ` (${nm2})` : ""}.`,
          why: `As White they score only ${pt(score(wl.p))} there${two && nm2 ? `, in the ${nm2}` : ""} (${pl(wl.p.n, "game")}).${two ? ` They open 1.${wl.sans[0]} in ${pt(100 * wl.reach)} of their White games.` : reachTxt(wl.reach)}${already("b", wl.sans)}`, line: wl.sans, color: "w" });
      }
    }
    // their weapons
    S.strongLines.slice(0, 3).forEach((x) => strong.push({ t: `Strong in ${seqName(x.sans) || seqText(x.sans)} as ${x.color === "w" ? "White" : "Black"}`, why: `${seqText(x.sans)}: ${pt(score(x.p))} in ${pl(x.p.n, "game")}.`, line: x.sans, color: x.color }));
    S.weakLines.slice(0, 3).forEach((x) => weak.push({ t: `Weak in ${seqName(x.sans) || seqText(x.sans)} as ${x.color === "w" ? "White" : "Black"}`, why: `${seqText(x.sans)}: ${pt(score(x.p))} in ${pl(x.p.n, "game")}.`, line: x.sans, color: x.color }));
    // 3. colours
    if (S.w.n >= 10 && S.b.n >= 10) {
      const d = score(S.w) - score(S.b);
      if (d >= 12) { strong.push({ t: "Much stronger with White", why: `${pt(score(S.w))} with White, ${pt(score(S.b))} with Black.` }); weak.push({ t: "Weaker with Black", why: `${pt(score(S.b))} with Black.` }); }
      else if (d <= -12) { strong.push({ t: "Much stronger with Black", why: `${pt(score(S.b))} with Black, ${pt(score(S.w))} with White.` }); weak.push({ t: "Weaker with White", why: `${pt(score(S.w))} with White.` }); }
    }
    const other = [];
    // 4. game length
    const [sh, md, lg] = S.len;
    if (sh.p.n >= 8 && lg.p.n >= 8) {
      const d = score(lg.p) - score(sh.p);
      if (d <= -15) { other.push({ w: Math.abs(d) / 10, t: "Make it a long game.", why: `They score ${pt(score(sh.p))} in games under 25 moves but only ${pt(score(lg.p))} once a game goes past 40. Avoid wild early fights and keep playing.` }); weak.push({ t: "Long games", why: `${pt(score(lg.p))} in games over 40 moves.` }); strong.push({ t: "Quick, sharp games", why: `${pt(score(sh.p))} in games under 25 moves.` }); }
      else if (d >= 15) { other.push({ w: d / 10, t: "Look for an early knockout.", why: `They score only ${pt(score(sh.p))} in games under 25 moves but ${pt(score(lg.p))} in long ones. Sharp openings and early attacks suit you.` }); weak.push({ t: "Short, sharp games", why: `${pt(score(sh.p))} in games under 25 moves.` }); strong.push({ t: "Long grinding games", why: `${pt(score(lg.p))} in games over 40 moves.` }); }
    }
    // 5. endgames and queen trades
    if (S.eg.n >= 8 && S.noEg.n >= 8) {
      const d = score(S.eg) - score(S.noEg);
      if (d <= -10) { other.push({ w: Math.abs(d) / 9, t: "Trade pieces and go for an endgame.", why: `They score ${pt(score(S.eg))} in games that reach an endgame, against ${pt(score(S.noEg))} in the rest.` }); weak.push({ t: "Endgames", why: `${pt(score(S.eg))} when the game reaches an endgame.` }); }
      else if (d >= 12) { other.push({ w: d / 10, t: "Keep pieces on the board.", why: `They're good in endgames (${pt(score(S.eg))}), so avoid early trades and look for chances in the middlegame.` }); strong.push({ t: "Endgames", why: `${pt(score(S.eg))} when the game reaches an endgame.` }); }
    }
    if (S.qEarly.n >= 8 && S.qKept.n >= 8) {
      const d = score(S.qEarly) - score(S.qKept);
      if (d <= -12) { other.push({ w: Math.abs(d) / 11, t: "Offer an early queen trade.", why: `With queens off by move 20 they score ${pt(score(S.qEarly))} (${pl(S.qEarly.n, "game")}), against ${pt(score(S.qKept))} otherwise.` }); weak.push({ t: "Early queen trades", why: `${pt(score(S.qEarly))} when queens come off by move 20.` }); }
      else if (d >= 12) { strong.push({ t: "Queenless positions", why: `${pt(score(S.qEarly))} when queens come off by move 20.` }); }
    }
    // 6. the clock
    if (S.clk.n >= 10) {
      const t = share(S.clk.tt, S.clk.n);
      if (t >= 30 || S.timeLoss >= 25) {
        other.push({ w: Math.max(t / 12, S.timeLoss / 10), t: t >= 30 ? "Use the clock: they run short of time." : "Use the clock: they lose a lot of games on time.", why: `${t >= 30 ? `They got down to their last 10% of the clock in ${pt(t)} of games${S.lossN >= 5 ? `, and ${pt(S.timeLoss)} of their losses were on time` : ""}.` : `${pt(S.timeLoss)} of their losses were on time.`} Keep the position complicated, play your own moves at a steady pace, and don't give up when you're behind.` });
        weak.push(t >= 30 ? { t: "Time trouble", why: `Short of time in ${pt(t)} of games.` } : { t: "Losing on time", why: `${pt(S.timeLoss)} of their losses were on time.` });
      } else if (t <= 8 && S.timeWin >= 20) strong.push({ t: "Good with the clock", why: `Rarely short of time, and ${pt(S.timeWin)} of their wins are on time. Don't fall behind on the clock.` });
    }
    // 7. castling
    if (S.castle.n >= 10) {
      const lo = share(S.castle.long, S.castle.n), no = share(S.castle.none + S.castle.late, S.castle.n);
      if (lo >= 25) other.push({ w: lo / 20, t: "Be ready for opposite-side castling.", why: `They castle queenside in ${pt(lo)} of games. Then it's a race: push the pawns in front of their king fast.` });
      if (no >= 35) { other.push({ w: no / 22, t: "Attack their king before it's safe.", why: `In ${pt(no)} of games they hadn't castled by move 15. Open lines in the centre early.` }); weak.push({ t: "King left in the centre", why: `Not castled by move 15 in ${pt(no)} of games.` }); }
    }
    // 8. stronger and weaker opponents
    if (S.str.n >= 8) { const v = vsRating(S.str); if (v >= 8) strong.push({ t: "Dangerous against stronger players", why: `They score ${Math.round(v)} points per 100 games more than their rating predicts against higher-rated opponents.` }); else if (v <= -8) weak.push({ t: "Struggles against stronger players", why: `${Math.round(-v)} points per 100 games below what their rating predicts.` }); }
    if (S.weak.n >= 8) { const v = vsRating(S.weak); if (v <= -8) weak.push({ t: "Drops points against lower-rated players", why: `${Math.round(-v)} points per 100 games below the prediction: they can play carelessly against weaker opponents.` }); }
    // 9. after a loss
    if (S.P && S.P.after) { const aL = S.P.after.find((r) => /^After a loss/.test(r.label)); if (aL && aL.p.n >= 8 && score(aL.p) <= base - 10) { other.push({ w: (base - score(aL.p)) / 12, t: "Play them right after they lose.", why: `In the next game after a loss they score ${pt(score(aL.p))}, against ${pt(base)} usually. In an arena or match, that game is your best chance.` }); weak.push({ t: "Tilts after a loss", why: `${pt(score(aL.p))} in the game after a loss.` }); } }
    // 10. Stockfish findings
    const E2 = S.eng;
    if (E2.n >= 5) {
      const ph = Object.entries(E2.ph);
      if (ph.length >= 2) {
        const lo = ph.slice().sort((a, b) => a[1].acc - b[1].acc)[0], hi = ph.slice().sort((a, b) => b[1].acc - a[1].acc)[0];
        if (hi[1].acc - lo[1].acc >= 6) {
          const tip = { opening: ["Surprise them early.", `Their play is weakest in the opening (${pt(lo[1].acc)} accuracy against ${pt(hi[1].acc)} in the ${hi[0]}). A sideline they don't know can pay off.`],
            middlegame: ["Make the middlegame complicated.", `Their accuracy falls in the middlegame (${pt(lo[1].acc)} against ${pt(hi[1].acc)} in the ${hi[0]}). Keep pieces on and create problems.`],
            endgame: ["Head for an endgame.", `Their accuracy falls in endgames (${pt(lo[1].acc)} against ${pt(hi[1].acc)} in the ${hi[0]}). Simplify when it's safe.`] }[lo[0]];
          other.push({ w: (hi[1].acc - lo[1].acc) / 4, t: tip[0], why: tip[1] });
          weak.push({ t: `The ${lo[0]}`, why: `${pt(lo[1].acc)} accuracy (Stockfish, ${pl(lo[1].n, "game")}).` });
          strong.push({ t: `The ${hi[0]}`, why: `${pt(hi[1].acc)} accuracy (Stockfish).` });
        }
      }
      const th = Object.entries(E2.th).filter(([t]) => THEME_USE[t] && !/^missed|^free/.test(t)).sort((a, b) => b[1] - a[1])[0];
      if (th && th[1] >= 3) { const u = THEME_USE[th[0]]; other.push({ w: 1 + th[1] / 3, t: u[1], why: `${u[0]}: it happened ${pl(th[1], "time")} in ${pl(E2.n, "checked game")}.` }); weak.push({ t: u[0], why: `${pl(th[1], "time")} in ${pl(E2.n, "game")} Stockfish checked.` }); }
      if (E2.bad >= 6 && E2.tpKnown >= 5 && share(E2.tp, E2.bad) >= 40) other.push({ w: share(E2.tp, E2.bad) / 20, t: "Their mistakes come when the clock runs low.", why: `${pt(share(E2.tp, E2.bad))} of their big mistakes were made with little time left. A long, tense game plays into that.` });
      if (E2.conv.n >= 4 && share(E2.conv.w, E2.conv.n) <= 60) { other.push({ w: (60 - share(E2.conv.w, E2.conv.n)) / 12 + 1, t: "Never give up against them.", why: `Even after getting a winning position, they only won ${E2.conv.w} of ${E2.conv.n} of those games.` }); weak.push({ t: "Converting wins", why: `Won ${E2.conv.w} of ${E2.conv.n} games where they were clearly winning.` }); }
      if (E2.save.n >= 4 && share(E2.save.s, E2.save.n) >= 35) { other.push({ w: share(E2.save.s, E2.save.n) / 18, t: "Stay careful when you're winning.", why: `They saved ${E2.save.s} of ${E2.save.n} lost positions: they keep fighting and set traps.` }); strong.push({ t: "Fighting back", why: `Saved ${E2.save.s} of ${E2.save.n} lost positions.` }); }
      if (E2.acc != null) (E2.acc >= 82 ? strong : E2.acc < 70 ? weak : []).push({ t: E2.acc >= 82 ? "Accurate play" : "Inaccurate play", why: `${pt(E2.acc)} average accuracy in ${pl(E2.n, "checked game")}; ${E2.blunders.toFixed(1)} blunders a game.` });
    }
    other.sort((a, b) => b.w - a.w);
    // the best opening tip for each colour first, then the next strongest
    plan.sort((a, b) => b.w - a.w);
    const openTips = ["w", "b"].map((c) => plan.find((p) => p.side === c)).filter(Boolean);
    plan.forEach((p) => { if (openTips.length < 3 && !openTips.includes(p)) openTips.push(p); });
    openTips.sort((a, b) => (a.side === b.side ? b.w - a.w : a.side === "w" ? -1 : 1));
    return { plan: openTips.concat(other.slice(0, Math.max(3, 6 - openTips.length))), strong: strong.slice(0, 6), weak: weak.slice(0, 6) };
  }

  /* --- screens */
  const SITE_URL = (o) => (o.site === "lichess" ? `https://lichess.org/@/${encodeURIComponent(o.user)}` : `https://www.chess.com/member/${encodeURIComponent(o.user)}`);
  const HOW_WORD = { checkmate: "Checkmate", resignation: "Resigned", time: "On time", abandoned: "Left the game", draw: "Draw", other: "Other" };
  const ARCHE_WORD = { Gambiteer: "likes gambits", "Clock fighter": "often plays down to the clock", Attacker: "likes to attack", "Solid builder": "plays solid, quiet chess", "All-rounder": "no single style" };
  const PH_WORD = { opening: "Opening", middlegame: "Middlegame", endgame: "Endgame" };
  let OP_SITE = null, OP_NOTE_T = 0;
  const agoTxt = (t) => { if (!t) return ""; const d = Math.floor((Date.now() - t) / 86400000); return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };
  const initialOf = (o) => (oName(o).match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase();
  const sideWord = (c) => (c === "w" ? "White" : "Black");
  const fmtDate = (d) => { const m = /^(\d{4})[.\-/](\d{2})[.\-/](\d{2})/.exec(d || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : d || ""; };

  function renderOpponents() {
    const id = curOppId();
    $("#op-list").hidden = !!id; $("#op-detail").hidden = !id;
    if (!id) { renderOppList(); return; }
    const o = oppOf(id);
    if (!o) { route = "opponents"; try { history.replaceState(null, "", "#opponents"); } catch (e) { /* sandboxed */ } $("#op-list").hidden = false; $("#op-detail").hidden = true; renderOppList(); return; }
    if (OPV.id !== id) OPV = { id, tab: "plan", speed: null, xp: { color: "w", path: [] }, sheet: false };
    renderOppDetail(o);
  }
  function renderOppList() {
    const site = OP_SITE || gmSite();
    $$("#op-site button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === site));
    const inp = $("#op-user"); if (inp) inp.placeholder = `Their ${SITE_NAME[site]} username`;
    const list = state.opps || [];
    $("#op-cards").innerHTML = list.length ? list.map((o) => {
      const facts = [o.rating ? `Rated ${o.rating}${o.speed && o.speed !== "all" ? ` in ${o.speed}` : ""}` : "", o.n ? pl(o.n, "game") : ""].filter(Boolean).join(" · ");
      return `<div class="op-card"><h3><span class="op-av" aria-hidden="true">${esc(initialOf(o))}</span><a href="#opp-${esc(o.id)}">${esc(oName(o))}</a><span class="op-site">${esc(SITE_NAME[o.site] || "")}</span></h3>
        ${facts ? `<p>${esc(facts)}</p>` : ""}<p>${o.score != null ? `Scores ${o.score}%` : ""}${o.arche ? ` · ${esc(ARCHE_WORD[o.arche] ? o.arche + ": " + ARCHE_WORD[o.arche] : o.arche)}` : ""}</p><p>Games updated ${esc(agoTxt(o.fetched))}</p>
        <div class="row"><a class="btn sm" href="#opp-${esc(o.id)}">Open</a><button class="btn ghost sm" data-act="op-del" data-id="${esc(o.id)}">Remove</button></div></div>`;
    }).join("") : `<p class="op-empty">No players yet. Type the username of someone you'll play soon: a club rival, a friend, or your next tournament opponent.</p>`;
  }
  function oppHead(o, C, S) {
    const sp = C ? oppSpeeds(C).filter(([, n]) => n >= 5) : [];
    const seg = sp.length > 1 ? `<span class="seg" role="group" aria-label="Time control">${[["all", "All"]].concat(sp.slice(0, 4).map(([s]) => [s, s[0].toUpperCase() + s.slice(1)])).map(([v, l]) => `<button data-act="op-speed" data-v="${esc(v)}" aria-pressed="${OPV.speed === v}">${esc(l)}</button>`).join("")}</span>` : "";
    let sub = null;
    if (S && S.n) {
      const tr = S.ratingOld && S.rating ? S.rating - S.ratingOld : 0;
      sub = [[S.rating ? `Rated ${S.rating}${OPV.speed !== "all" ? ` in ${OPV.speed}` : ""}${Math.abs(tr) >= 15 ? ` (${tr > 0 ? "up" : "down"} ${Math.abs(tr)} in a month)` : ""}` : "", S.rep && S.rep.arche ? `Style: ${S.rep.arche}${ARCHE_WORD[S.rep.arche] ? ` (${ARCHE_WORD[S.rep.arche]})` : ""}` : ""],
        [`${pl(S.n, "game")} from ${fmtDate(S.from)} to ${fmtDate(S.to)}`]];
    } else if (!C) sub = [["Reading their games..."]];
    const subH = (sub || []).map((ln) => ln.filter(Boolean)).filter((ln) => ln.length).map((ln) => `<p>${ln.map((x) => `<span>${esc(x)}</span>`).join("")}</p>`).join("");
    return `<span class="op-av big" aria-hidden="true">${esc(initialOf(o))}</span><div class="who"><h2>${esc(oName(o))} <span class="op-site">${esc(SITE_NAME[o.site] || "")}</span></h2>${subH}</div>
      <div class="acts">${seg}<a class="btn ghost sm" href="${esc(SITE_URL(o))}" target="_blank" rel="noopener">Profile</a><button class="btn ghost sm" data-act="op-refresh">Update games</button><button class="btn ghost sm" data-act="op-del" data-id="${esc(o.id)}">Remove</button></div>`;
  }
  function renderOppDetail(o) {
    const id = o.id, C = OPC.get(id), panes = $$("#op-detail .op-pane"), wrap = $("#op-sheet-wrap");
    if (!C) {
      $("#op-head").hidden = false; $("#op-head").innerHTML = oppHead(o, null, null);
      $("#op-engbar").innerHTML = ""; $("#op-tabs").hidden = true; wrap.hidden = true;
      panes.forEach((p) => (p.hidden = p.dataset.p !== "plan"));
      $("#op-plan").innerHTML = `<p class="small">Reading their games...</p>`;
      oppLoad(id).then((C2) => {
        if (curOppId() !== id) return;
        if (C2) { renderOpponents(); return; }
        $("#op-plan").innerHTML = `<section class="panel"><h3>Their games aren't in this browser</h3><p>The downloaded games are kept only in the browser that scouted them (and are lost if its storage is cleared). Download them again to see the plan.</p><div class="row"><button class="btn" data-act="op-refresh">Download their games</button></div></section>`;
      });
      return;
    }
    if (!OPV.speed) OPV.speed = oppSpeed(C);
    let S = oppStats(C, OPV.speed);
    if (!S.n && OPV.speed !== "all") { OPV.speed = "all"; S = oppStats(C, "all"); }
    $("#op-head").innerHTML = oppHead(o, C, S);
    $("#op-head").hidden = OPV.sheet; $("#op-tabs").hidden = OPV.sheet; $("#op-engbar").hidden = OPV.sheet; wrap.hidden = !OPV.sheet;
    if (OPV.sheet) { panes.forEach((p) => (p.hidden = true)); wrap.innerHTML = opSheetHtml(o, S); return; }
    $$("#op-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === OPV.tab));
    panes.forEach((p) => (p.hidden = p.dataset.p !== OPV.tab));
    oppEngBar();
    if (OPV.tab === "plan") $("#op-plan").innerHTML = opPlanHtml(S, o);
    else if (OPV.tab === "openings") { $("#op-open").innerHTML = opOpenHtml(S, o); opXpRender(); }
    else if (OPV.tab === "habits") $("#op-habits").innerHTML = opHabitsHtml(S, o);
    else if (OPV.tab === "mistakes") $("#op-mist").innerHTML = opMistHtml(S, o);
    else if (OPV.tab === "vs") $("#op-vs").innerHTML = opVsHtml(S, o, C);
    else if (OPV.tab === "notes") { const t = $("#op-note"); if (t && document.activeElement !== t) t.value = o.note || ""; }
  }
  const factList = (arr, up) => (arr.length ? `<ul class="op-facts ${up ? "up" : "down"}">${arr.map((f) => `<li><i aria-hidden="true">${up ? "▲" : "▼"}</i><span>${esc(f.t)}<small>${esc(f.why)}</small></span></li>`).join("")}</ul>` : `<p class="small">Nothing stands out yet.</p>`);
  function opPrepHtml(S, o) {
    const btn = (side) => {
      const c = (state.custom || []).find((x) => x.id === prepId(o, side)), games = side === "w" ? S.B : S.W;
      if (c) return `<a class="btn" href="#course-${esc(c.id)}">Practise: me as ${sideWord(side)}</a><button class="btn ghost sm" data-act="op-prep" data-side="${side}">Rebuild</button>`;
      return `<button class="btn${side === "b" ? " ghost" : ""}" data-act="op-prep" data-side="${side}"${games.length < 5 ? ` disabled title="Not enough of their games with ${sideWord(side === "w" ? "b" : "w")}"` : ""}>Build: me as ${sideWord(side)}</button>`;
    };
    return `<section class="panel"><h3>Practise for the game</h3><p>A prep course with the lines you're most likely to meet against ${esc(oName(o))}${lastAnalysis ? ", using the moves you already play where you have them" : ""}. You train it like any other course.</p><div class="row">${btn("w")}${btn("b")}</div></section>`;
  }
  function opPlanHtml(S, o) {
    const adv = oppAdvice(S, o), E2 = S.eng, nm = oName(o);
    const kpi = `<div class="kpi"><div><b>${Math.round(score(S.all))}%</b><span>their score (won ${Math.round(winRate(S.all))}%)</span></div><div><b>${S.w.n ? Math.round(score(S.w)) + "%" : "-"}</b><span>with White (${pl(S.w.n, "game")})</span></div><div><b>${S.b.n ? Math.round(score(S.b)) + "%" : "-"}</b><span>with Black (${pl(S.b.n, "game")})</span></div><div><b>${E2.n && E2.acc != null ? Math.round(E2.acc) + "%" : "-"}</b><span>${E2.n ? `accuracy (${pl(E2.n, "game")} checked)` : "accuracy: not checked yet"}</span></div></div>
      <p class="small">Score = points per 100 games: a win is 1 point, a draw half a point. "Won" is the share of games they won.</p>`;
    const few = S.n < 30 ? `<p class="op-note-few small">Only ${pl(S.n, "game")} to go on, so treat these as hints rather than facts.</p>` : "";
    const plan = adv.plan.length ? `<ol class="op-plan">${adv.plan.map((p) => `<li><b>${esc(p.t)}</b><small>${esc(p.why)}${p.line ? ` <button class="lnk" data-act="op-line" data-c="${p.color}" data-s="${esc(p.line.join(" "))}">Show on the board</button>` : ""}</small></li>`).join("")}</ol>` : `<p>Not enough games to build a plan yet. Try downloading more of their games.</p>`;
    return `${kpi}<section class="panel"><h3>How to beat ${esc(nm)}</h3>${few}${plan}${!E2.n ? `<p class="small">Stockfish adds their typical mistakes to this plan once it has checked some of their games.</p>` : ""}</section>
      <div class="op-two"><section class="panel"><h3>What they do well</h3>${factList(adv.strong, true)}</section><section class="panel"><h3>Where they struggle</h3>${factList(adv.weak, false)}</section></div>${opPrepHtml(S, o)}`;
  }
  // a small table: move or opening, how often, their score, how often they won, games
  function opTable(head, rows, tot) {
    rows = rows.filter(([, p]) => p.n);
    if (!rows.length) return `<p class="small">No games.</p>`;
    return `<div class="scroll"><table class="op-t"><thead><tr><th>${esc(head)}</th><th><span class="lg">How often</span><span class="sm">Often</span></th><th><span class="lg">Their score</span><span class="sm">Score</span></th><th><span class="lg">They won</span><span class="sm">Won</span></th><th>Games</th></tr></thead><tbody>${rows.map(([k, p]) =>
      `<tr><td>${esc(k)}</td><td>${Math.round(share(p.n, tot))}%</td><td>${Math.round(score(p))}%</td><td>${Math.round(winRate(p))}%</td><td>${p.n}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function opSplit(rows, tot, pre) {
    const top = rows.slice(0, 4).filter(([, p]) => share(p.n, tot) >= 3), rest = 100 - top.reduce((t, [, p]) => t + share(p.n, tot), 0);
    const parts = top.map(([m, p]) => [`${pre}${m}`, share(p.n, tot), score(p)]).concat(rest >= 3 ? [["Other", rest, null]] : []);
    return `<div class="op-split" role="img" aria-label="${esc(parts.map(([l, s]) => `${l} ${Math.round(s)}%`).join(", "))}">${parts.map(([l, s, sc]) => `<span style="flex:${s.toFixed(1)}" title="${esc(`${l}: ${Math.round(s)}% of games${sc != null ? `, their score ${Math.round(sc)}%` : ""}`)}">${s >= 12 ? `${esc(l)} ${Math.round(s)}%` : ""}</span>`).join("")}</div>`;
  }
  function opLineRows(arr, good) {
    if (!arr.length) return `<p class="small">${good ? "No line stands out as their best." : "No line stands out as a weak spot."}</p>`;
    return arr.map((x) => `<div class="op-ex"><p><b>${esc(seqText(x.sans))}</b>${seqName(x.sans) ? ` <small>${esc(seqName(x.sans))}</small>` : ""}<br><small>They have ${sideWord(x.color)} · their score ${Math.round(score(x.p))}% in ${pl(x.p.n, "game")} (${x.d > 0 ? "+" : "−"}${Math.abs(Math.round(x.d))} on their usual)</small></p><button class="btn ghost sm" data-act="op-line" data-c="${x.color}" data-s="${esc(x.sans.join(" "))}">Show</button></div>`).join("");
  }
  function opOpenHtml(S, o) {
    const W = S.W.length, B = S.B.length;
    const facedRows = S.faced.slice(0, 4).filter(([, p]) => p.n >= 3).map(([m, p]) => {
      const rs = (S.replies[m] || []).slice(0, 3);
      return `<li><b>Against 1.${esc(m)}</b> <small>(${pl(p.n, "game")}, their score ${Math.round(score(p))}%)</small><br>${rs.map(([r, q]) => `1...${esc(r)} ${Math.round(share(q.n, p.n))}% <small>(score ${Math.round(score(q))}%)</small>`).join(" · ")}</li>`;
    }).join("");
    return `<section class="panel"><h3>When they have White</h3>${W ? `${opSplit(S.first, W, "1.")}<p class="small">Their first move in ${pl(W, "game")} with White.</p>${opTable("First move", S.first.slice(0, 5).map(([m, p]) => ["1." + m, p]), W)}<h4>Their White openings</h4>${opTable("Opening", S.famW.slice(0, 8), W)}` : `<p class="small">No games with White.</p>`}</section>
      <section class="panel"><h3>When they have Black</h3>${B ? `<p class="small">What they answer to each first move (${pl(B, "game")} with Black).</p><ul class="plain op-ans">${facedRows || "<li>Too few games to tell.</li>"}</ul><h4>Their Black openings</h4>${opTable("Opening", S.famB.slice(0, 8), B)}` : `<p class="small">No games with Black.</p>`}</section>
      <div class="op-two"><section class="panel"><h3>Lines that hurt them</h3><p class="small">Where their score drops well below their usual. Aim for these.</p>${opLineRows(S.weakLines.slice(0, 5), false)}</section><section class="panel"><h3>Their best weapons</h3><p class="small">Lines where they score well above their usual. Be ready, or avoid them.</p>${opLineRows(S.strongLines.slice(0, 5), true)}</section></div>`;
  }
  // the explorer: every position from their games with the selected colour
  function opXpNext() {
    const C = OPC.get(OPV.id); if (!C) return { here: [], next: [] };
    const S = oppStats(C, OPV.speed), games = OPV.xp.color === "w" ? S.W : S.B, p = OPV.xp.path, n = p.length;
    const here = games.filter((g) => g.sans.length >= n && p.every((s, i) => g.sans[i] === s));
    const nx = new Map();
    here.forEach((g) => { const s2 = g.sans[n]; if (!s2) return; if (!nx.has(s2)) nx.set(s2, perf()); addPerf(nx.get(s2), g); });
    return { here, next: [...nx.entries()].sort((a, b) => b[1].n - a[1].n) };
  }
  function opXpRender() {
    if (!OB || OPV.tab !== "openings") return;
    const { here, next } = opXpNext(), X = OPV.xp;
    const b = new E.Board(); let last = null;
    for (const s2 of X.path) { const m = moveFromSan(b, s2); if (!m) break; last = [m[0], m[1]]; b.push(m); }
    OB.interactive = true; OB.set(b, X.color === "w" ? "b" : "w", last, {});
    const name = seqName(X.path), tot = perf(); here.forEach((g) => addPerf(tot, g));
    const theirs = (X.path.length % 2 === 0) === (X.color === "w");
    $$("#op-xp-col button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === X.color));
    $("#op-xp-path").innerHTML = X.path.length ? `${esc(seqText(X.path))}${name ? ` <small>- ${esc(name)}</small>` : ""}` : "Starting position";
    $("#op-xp-sum").textContent = here.length ? `${pl(here.length, "game")} reached this position: their score ${Math.round(score(tot))}% (won ${tot.w}, drew ${tot.d}, lost ${tot.l}). ${theirs ? "Their moves here:" : "What their opponents played here:"}` : "None of their games reached this position.";
    $("#op-xp-rows").innerHTML = next.length ? next.slice(0, 14).map(([s2, p]) => {
      const w = 100 * p.w / p.n, d = 100 * p.d / p.n, l = 100 - w - d;
      return `<li><button class="xrow" data-act="op-xp-go" data-s="${esc(s2)}"><b>${esc(s2)}</b><span class="nm">${p.n}</span><span class="wdl" title="They won ${p.w}, drew ${p.d}, lost ${p.l}"><i class="w" style="width:${w.toFixed(1)}%"></i><i class="d" style="width:${d.toFixed(1)}%"></i><i class="l" style="width:${l.toFixed(1)}%"></i></span><span class="sc">${Math.round(score(p))}%</span></button></li>`;
    }).join("") : `<li class="empty">No more moves from their games here.</li>`;
  }
  function opXpMove(m) {
    const b = OB.board, san = b.san(m), { next } = opXpNext();
    const hit = next.find(([s2]) => E.cleanSan(s2) === E.cleanSan(san));
    if (hit) { OPV.xp.path.push(hit[0]); moveSound(b, m); }
    else { OB.flash("no"); toast(`${san} never came up in their games here. Try one of the listed moves.`); }
    opXpRender();
  }
  function opHabitsHtml(S, o) {
    const base = score(S.all), R = (label, p) => ({ label, p, acc: [] }), rows = (arr, byR) => ptRows(arr.filter((r) => r.p.n), base, byR, true);
    const part = (h, intro, body) => `<section class="panel"><h3>${h}</h3>${intro ? `<p class="small">${intro}</p>` : ""}${body}</section>`;
    const ends = (list, tot) => (tot ? `<ul class="plain">${list.slice(0, 4).map(([k, p]) => `<li>${esc(HOW_WORD[k] || k)}: <b>${Math.round(share(p.n, tot))}%</b></li>`).join("")}</ul>` : `<p class="small">None.</p>`);
    const ck = S.clk, cs = S.castle, out = [];
    out.push(part("How long their games last", "The tick on each bar is their usual score; a red bar is below it.", rows(S.len.map((x) => R(x.label, x.p)))));
    out.push(part("Endgames and queen trades", "", rows([R("Queens off by move 20", S.qEarly), R("Queens stay on", S.qKept), R("Reached an endgame", S.eg), R("No endgame", S.noEg)])));
    out.push(part("Against stronger and weaker players", "Opponent's rating compared with theirs. The tick is what the ratings predicted.", S.P ? rows(S.P.opp, true) : rows([R("Rated 100+ higher", S.str), R("Within 100", S.even), R("Rated 100+ lower", S.weak)], true)));
    out.push(part("The clock", ck.n >= 5 ? `They got down to the last 10% of their clock in <b>${Math.round(share(ck.tt, ck.n))}%</b> of games.${S.lossN ? ` ${Math.round(S.timeLoss)}% of their losses and ${Math.round(S.timeWin)}% of their wins were on time.` : ""}` : "These games don't carry clock times.", ck.n >= 5 ? rows([R("Got short of time", ck.ttP), R("Kept enough time", ck.okP)]) : ""));
    out.push(`<div class="op-two">${part("How they win", "", ends(S.howW, S.winN))}${part("How they lose", "", ends(S.howL, S.lossN))}</div>`);
    if (cs.n >= 5) out.push(part("Castling", `In ${pl(cs.n, "game")} of 15 moves or more:`, `<ul class="plain"><li>Castle kingside: <b>${Math.round(share(cs.short, cs.n))}%</b></li><li>Castle queenside: <b>${Math.round(share(cs.long, cs.n))}%</b></li><li>Not castled by move 15: <b>${Math.round(share(cs.none + cs.late, cs.n))}%</b></li></ul>`));
    if (S.P) {
      out.push(part("Mood", "How they do depending on the game before (games less than half an hour apart count as one sitting).", rows(S.P.after)));
      out.push(part("Time of day", "When they start a game, in your time zone. Useful for arenas and online events.", rows(S.P.blocks)));
    }
    return out.join("");
  }
  function opMistHtml(S, o) {
    const E2 = S.eng, nm = oName(o);
    if (!E2.n) return `<section class="panel"><h3>Where they go wrong</h3><p>Stockfish hasn't checked any of their games yet. It goes through every move and marks the mistakes, so you can see what kind of errors they make, and when.</p><div class="row"><button class="btn" data-act="op-eng" data-n="20">Check their last ${Math.min(20, S.n)} games</button></div></section>`;
    const r1 = (x) => (x == null ? "-" : x.toFixed(1));
    const kpi = `<div class="kpi"><div><b>${E2.acc != null ? Math.round(E2.acc) + "%" : "-"}</b><span>average accuracy</span></div><div><b>${r1(E2.blunders)}</b><span>blunders per game</span></div><div><b>${Math.round(E2.withBlunder)}%</b><span>of games with a blunder</span></div><div><b>${E2.firstErr != null ? Math.round(E2.firstErr) : "-"}</b><span>move of their first slip, on average</span></div></div>`;
    const few = E2.n < 8 ? `<p class="small">Based on ${pl(E2.n, "game")} so far: check more of their games for a clearer picture.</p>` : "";
    const ph = ["opening", "middlegame", "endgame"].filter((p) => E2.ph[p]);
    const phases = ph.length ? `<ul class="ptr op-acc"><li class="ptr-h" aria-hidden="true"><span></span><span>Accuracy</span><b>Acc.</b><b></b><small>Games</small></li>${ph.map((p) => `<li><span class="l">${PH_WORD[p]}</span><span class="bar"><i style="width:${E2.ph[p].acc.toFixed(0)}%"></i></span><b>${Math.round(E2.ph[p].acc)}%</b><b></b><small>${E2.ph[p].n}</small></li>`).join("")}</ul>` : `<p class="small">Not enough moves in each part of the game yet.</p>`;
    const th = Object.entries(E2.th).filter(([t]) => THEME_USE[t]).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const themes = th.length ? `<ul class="op-facts down">${th.map(([t, n]) => `<li><i aria-hidden="true">▼</i><span>${esc(THEME_USE[t][0])} <b>(${pl(n, "time")})</b><small>${esc(THEME_USE[t][1])}</small></span></li>`).join("")}</ul>` : `<p class="small">No big mistakes found in these games.</p>`;
    const more = [];
    if (E2.conv.n) more.push(`Got a winning position in ${pl(E2.conv.n, "game")} and won ${E2.conv.w} of them.`);
    if (E2.save.n) more.push(`Were lost in ${pl(E2.save.n, "game")} and still saved ${E2.save.s}.`);
    if (E2.bad && E2.tpKnown) more.push(E2.tp ? `${E2.tp} of their ${pl(E2.bad, "big mistake")} came with little time left on the clock.` : `None of their ${pl(E2.bad, "big mistake")} came with little time left: the clock isn't what makes them slip.`);
    if (E2.book != null) more.push(`They leave known opening theory around move ${Math.round(E2.book)}.`);
    const worst = E2.worst.length ? E2.worst.map((w) => {
      const g = w.g, opp = g.color === "w" ? g.black : g.white;
      return `<div class="op-ex"><p><b>${esc(mvLabel(g.sans, w.k))}</b> <span class="res r-L">${esc(RVW.LABEL[w.cls] || w.cls)}</span>${w.best ? ` <small>better was ${esc(w.best)}</small>` : ""}<br><small>${esc(PH_WORD[w.phase] || "")} · against ${esc(opp)}${g.date ? ", " + esc(fmtDate(g.date)) : ""}${w.th && THEME_USE[w.th] ? " · " + esc(THEME_USE[w.th][0].replace(/^They /, "").replace(/^./, (c) => c.toUpperCase())) : ""}</small></p><button class="btn ghost sm" data-act="op-game" data-g="${esc(gidOf(g))}" data-k="${w.k}">Show</button></div>`;
    }).join("") : `<p class="small">No big mistakes found.</p>`;
    return `${kpi}${few}<div class="op-two"><section class="panel"><h3>Accuracy by part of the game</h3>${phases}</section><section class="panel"><h3>The mistakes they make</h3>${themes}</section></div>
      ${more.length ? `<section class="panel"><h3>More from Stockfish</h3><ul class="plain">${more.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>` : ""}
      <section class="panel"><h3>Their worst moves</h3><p class="small">Open one to see the position before ${esc(nm)}'s move.</p>${worst}</section>`;
  }
  // you against them: games you've played each other, how your openings meet theirs, and a side-by-side comparison
  function opVsHtml(S, o, C) {
    const meU = String((state.settings.users || {})[o.site] || (lastAnalysis ? lastAnalysis.an.user : "") || "").toLowerCase(), nm = oName(o);
    const seen = new Set(), h2h = [];
    const add = (g, mine) => { const k = [g.date, g.time, g.plies].join("|"); if (seen.has(k)) return; seen.add(k); h2h.push({ g, myColor: mine ? g.color : g.color === "w" ? "b" : "w", myRes: mine ? g.res : g.res === "W" ? "L" : g.res === "L" ? "W" : "D" }); };
    if (meU) C.an.games.forEach((g) => { if ((g.color === "w" ? g.black : g.white).toLowerCase() === meU) add(g, false); });
    if (lastAnalysis) lastAnalysis.an.games.forEach((g) => { if ((g.color === "w" ? g.black : g.white).toLowerCase() === o.user.toLowerCase()) add(g, true); });
    h2h.sort((a, b) => byNewest(a.g, b.g));
    const out = [];
    if (h2h.length) {
      const w = h2h.filter((x) => x.myRes === "W").length, d = h2h.filter((x) => x.myRes === "D").length, l = h2h.length - w - d;
      out.push(`<section class="panel"><h3>Your games against ${esc(nm)}</h3><p>You've played ${pl(h2h.length, "game")}: <b>won ${w}, drew ${d}, lost ${l}</b>.</p><div class="scroll"><table class="stack op-t"><thead><tr><th>Date</th><th>You had</th><th>Result</th><th>Opening</th><th></th></tr></thead><tbody>${h2h.slice(0, 10).map((x) =>
        `<tr><td>${esc(fmtDate(x.g.date) || "-")}</td><td>${sideWord(x.myColor)}</td><td><span class="res r-${x.myRes}">${x.myRes === "W" ? "Win" : x.myRes === "L" ? "Loss" : "Draw"}</span></td><td>${esc(familyOf(x.g.op))}</td><td><button class="btn ghost sm" data-act="op-h2h" data-g="${esc(gidOf(x.g))}" data-me="${x.myColor}">Review</button></td></tr>`).join("")}</tbody></table></div></section>`);
    } else out.push(`<section class="panel"><h3>Your games against ${esc(nm)}</h3><p>${meU ? `None of these games are between you and ${esc(nm)}.` : "Get your own games on My games, then games between you two show up here."}</p></section>`);
    if (!lastAnalysis) {
      out.push(`<section class="panel"><h3>Your openings against theirs</h3><p>Get your own games on My games to see how your openings meet theirs, and who's stronger where.</p><div class="row"><a class="btn" href="#games">Get my games</a></div></section>`);
      return out.join("") + opPrepHtml(S, o);
    }
    const mineAll = lastAnalysis.an.games, sameSp = OPV.speed !== "all" ? mineAll.filter((g) => g.speed === OPV.speed) : mineAll, mine = sameSp.length >= 20 ? sameSp : mineAll;
    const top = (arr, f) => { const m = new Map(); arr.forEach((g) => { const k = f(g); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1])[0] || null; };
    const pf = (arr) => { const p = perf(); arr.forEach((g) => addPerf(p, g)); return p; };
    const meet = [];
    const myW = mine.filter((g) => g.color === "w"), myFirst = top(myW, (g) => g.sans[0]);
    if (myFirst) {
      const m1 = myFirst[0], vs = S.B.filter((g) => g.sans[0] === m1), rep = top(vs, (g) => g.sans[1]);
      if (vs.length >= 3 && rep) {
        const theirP = pf(vs.filter((g) => g.sans[1] === rep[0])), myP = pf(myW.filter((g) => g.sans[0] === m1 && g.sans[1] === rep[0]));
        meet.push(`<li><b>You have White:</b> you usually open 1.${esc(m1)} (${Math.round(share(myFirst[1], myW.length))}% of your White games). They answer 1...${esc(rep[0])} in ${Math.round(share(rep[1], vs.length))}% of games and score ${Math.round(score(theirP))}% with it.${myP.n >= 3 ? ` You score ${Math.round(score(myP))}% when opponents play 1...${esc(rep[0])} (${pl(myP.n, "game")}).` : ` You've rarely faced 1...${esc(rep[0])} yourself: worth a look before the game.`}</li>`);
      } else meet.push(`<li><b>You have White:</b> you usually open 1.${esc(m1)}, which they've rarely faced in these games. That alone can take them out of their comfort zone.</li>`);
    }
    const myB = mine.filter((g) => g.color === "b"), f0 = S.first[0];
    if (f0) {
      const myVs = myB.filter((g) => g.sans[0] === f0[0]), myRep = top(myVs, (g) => g.sans[1]);
      if (myRep) {
        const theirP = pf(S.W.filter((g) => g.sans[0] === f0[0] && g.sans[1] === myRep[0])), myP = pf(myVs.filter((g) => g.sans[1] === myRep[0]));
        meet.push(`<li><b>You have Black:</b> they open 1.${esc(f0[0])} in ${Math.round(share(f0[1].n, S.W.length))}% of their White games. You usually answer 1...${esc(myRep[0])}${myP.n >= 3 ? ` and score ${Math.round(score(myP))}% with it` : ""}.${theirP.n >= 3 ? ` They score ${Math.round(score(theirP))}% against 1...${esc(myRep[0])} (${pl(theirP.n, "game")}).` : ` They've rarely met 1...${esc(myRep[0])}.`}</li>`);
      } else meet.push(`<li><b>You have Black:</b> they open 1.${esc(f0[0])} in ${Math.round(share(f0[1].n, S.W.length))}% of their White games, and you have few games against it. Their Openings tab shows what works against them.</li>`);
    }
    out.push(`<section class="panel"><h3>Your openings against theirs</h3>${meet.length ? `<ul class="plain op-meet">${meet.join("")}</ul>` : `<p class="small">Not enough games to compare.</p>`}</section>`);
    // side by side
    const T = (arr) => {
      const p = pf(arr), w = pf(arr.filter((g) => g.color === "w")), b = pf(arr.filter((g) => g.color === "b"));
      const sh = pf(arr.filter((g) => g.plies < 50)), lg = pf(arr.filter((g) => g.plies > 80));
      const losses = arr.filter((g) => g.res === "L"), r = arr.slice().sort(byNewest)[0];
      return { rating: r ? r.r : 0, p, w, b, sh, lg, tl: losses.length >= 5 ? share(losses.filter((g) => g.how === "time").length, losses.length) : null };
    };
    const me = T(mine), them = T(S.games);
    const accs = REV.list.filter((r) => r.me && r.acc && r.acc[r.me] != null).slice(0, 60).map((r) => r.acc[r.me]);
    const myAcc = accs.length >= 5 ? accs.reduce((a, b) => a + b, 0) / accs.length : null, thAcc = S.eng.n >= 5 ? S.eng.acc : null;
    const sc = (p) => (p.n >= 5 ? score(p) : null);
    const rowsT = [["Rating", me.rating || null, them.rating || null, 25, false, (v) => v], ["Score", sc(me.p), sc(them.p), 4, false], ["With White", sc(me.w), sc(them.w), 4, false], ["With Black", sc(me.b), sc(them.b), 4, false],
      ["Games under 25 moves", sc(me.sh), sc(them.sh), 5, false], ["Games over 40 moves", sc(me.lg), sc(them.lg), 5, false], ["Losses on time", me.tl, them.tl, 8, true], ["Accuracy (Stockfish)", myAcc, thAcc, 3, false]];
    const fmt = (v, f) => (v == null ? "-" : f ? String(Math.round(f(v))) : Math.round(v) + "%");
    const edge = (a, b, gap, lowGood) => (a == null || b == null ? "" : Math.abs(a - b) < gap ? "Even" : (a > b) !== lowGood ? "You" : "Them");
    out.push(`<section class="panel"><h3>Side by side</h3><p class="small">Your games ${mine === sameSp && OPV.speed !== "all" ? `in ${esc(OPV.speed)} ` : ""}against theirs. Scores are points per 100 games; "Edge" shows who's clearly ahead.</p><div class="scroll"><table class="op-t op-cmp"><thead><tr><th>What</th><th>You</th><th>${esc(nm)}</th><th>Edge</th></tr></thead><tbody>${rowsT.map(([l, a, b, gap, low, f]) =>
      `<tr><td>${esc(l)}</td><td>${fmt(a, f)}</td><td>${fmt(b, f)}</td><td>${edge(a, b, gap, low)}</td></tr>`).join("")}</tbody></table></div>${S.eng.n < 5 || !myAcc ? `<p class="small">Accuracy needs Stockfish to check at least 5 games of each of you.</p>` : ""}</section>`);
    return out.join("") + opPrepHtml(S, o);
  }

  /* --- prep course: the lines they actually play, with your moves where you have them */
  const prepId = (o, side) => "prep-" + side + "-" + hash(o.id);
  function oppPrep(id, side) {
    const o = oppOf(id), C = OPC.get(id); if (!o || !C) return;
    const S = oppStats(C, OPV.speed || oppSpeed(C)), games = side === "w" ? S.B : S.W, nm = oName(o);
    if (games.length < 5) { toast(`Not enough of their games with ${sideWord(side === "w" ? "b" : "w")} for a course.`); return; }
    const myGames = lastAnalysis ? lastAnalysis.an.games.filter((g) => g.color === side) : [];
    // the game plan's lines for this colour lead; elsewhere your usual moves, else the moves they score worst against
    const planPaths = oppAdvice(S, o).plan.filter((p) => p.side === side && p.line).map((p) => p.line);
    const at = (arr, path) => arr.filter((g) => g.sans.length > path.length && path.every((s, i) => g.sans[i] === s));
    const nextOf = (path) => { const m = new Map(); at(games, path).forEach((g) => { const s = g.sans[path.length]; if (!m.has(s)) m.set(s, perf()); addPerf(m.get(s), g); }); return [...m.entries()].sort((a, b) => b[1].n - a[1].n); };
    let usedMine = 0, usedWeak = 0, usedPlan = 0;
    const myMove = (path, nx) => {
      const pp = planPaths.find((l) => l.length > path.length && path.every((s, i) => l[i] === s));
      if (pp && nx.some(([s]) => s === pp[path.length])) { usedPlan++; return pp[path.length]; }
      const m = new Map(); at(myGames, path).forEach((g) => { const s = g.sans[path.length]; m.set(s, (m.get(s) || 0) + 1); });
      const t = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
      if (t && t[1] >= 2 && nx.some(([s, p]) => s === t[0] && p.n >= 2)) { usedMine++; return t[0]; }
      const bad = nx.filter(([, p]) => p.n >= 3 && score(p) <= 50).sort((a, b) => score(a[1]) - score(b[1]))[0];
      if (bad) { usedWeak++; return bad[0]; }
      return t && t[1] >= 2 ? t[0] : nx[0][0];
    };
    const lines = [];
    const walk = (path, budget) => {
      if (path.length >= 14 || lines.length >= 12) { lines.push(path); return; }
      const nx = nextOf(path), tot = nx.reduce((t, [, p]) => t + p.n, 0);
      if (!nx.length || tot < 3) { lines.push(path); return; }
      if ((path.length % 2 === 0) === (side === "w")) { walk(path.concat(myMove(path, nx)), budget); return; }
      const ch = nx.filter(([, p]) => p.n >= 3 && p.n / tot >= 0.15).slice(0, Math.max(1, Math.min(3, budget)));
      if (!ch.length) { lines.push(path); return; }
      let left = budget;
      ch.forEach(([mv, p], i) => { const bb = i === ch.length - 1 ? left : Math.max(1, Math.round(budget * p.n / tot)); left = Math.max(1, left - bb); walk(path.concat(mv), Math.max(1, bb)); });
    };
    walk([], 8);
    const out = [];
    for (const sq of lines) { const t = sq.slice(); while (t.length > 1 && (t.length % 2 === 1) !== (side === "w")) t.pop(); if (t.length && !out.some((x) => x.join(" ") === t.join(" "))) out.push(t); }
    for (let i = out.length - 1; i >= 0; i--) { const k = out[i].join(" ") + " "; if (out.some((x, j) => j !== i && x.join(" ").startsWith(k))) out.splice(i, 1); }
    if (!out.length) { toast("Their games are too varied to build a course from."); return; }
    const cid = prepId(o, side), name = `vs ${nm} (as ${sideWord(side)})`;
    const c = { id: cid, custom: true, db: true, prep: o.id, name, side, kind: "repertoire", level: "Opponent prep", tags: ["prep"], fam: name, raw: lines.map((x) => x.join(" ")),
      pblurb: `Built from ${nm}'s games: the lines they play most when they have ${sideWord(side === "w" ? "b" : "w")}, with ${[usedPlan ? "the moves from your game plan" : "", usedMine ? "your usual moves where you have them" : "", "the moves they score worst against"].filter(Boolean).join(", then ")}.` };
    dbLines(c, out, false);
    const had = (state.custom || []).some((x) => x.id === cid);
    state.custom = (state.custom || []).filter((x) => x.id !== cid);
    saveCustom(c, true); touch(); rebuildCourses(); finishCourse(c.id);
    toast(`${had ? "Rebuilt" : "Built"} "${name}": ${pl(c.lines.length, "line")}${usedPlan ? ", following your game plan" : usedWeak ? `, ${pl(usedWeak, "move")} picked where they score worst` : ""}.`);
    go("course-" + c.id);
  }

  /* --- one-page prep sheet */
  function opSheetParts(S, o) {
    const adv = oppAdvice(S, o), nm = oName(o), W = S.W.length, B = S.B.length;
    const fams = (rows, tot) => rows.slice(0, 3).filter(([, p]) => p.n >= 2).map(([f, p]) => `${f} ${Math.round(share(p.n, tot))}% (score ${Math.round(score(p))}%)`);
    const whiteYou = [], blackYou = [];
    S.faced.slice(0, 2).filter(([, p]) => p.n >= 3).forEach(([m, p]) => { const rs = (S.replies[m] || []).slice(0, 2); if (rs.length) whiteYou.push(`Against 1.${m}: ${rs.map(([r, q]) => `1...${r} ${Math.round(share(q.n, p.n))}%`).join(", ")}`); });
    if (fams(S.famB, B).length) whiteYou.push(`Their Black openings: ${fams(S.famB, B).join("; ")}`);
    S.weakLines.filter((x) => x.color === "b").slice(0, 1).forEach((x) => whiteYou.push(`Aim for ${seqText(x.sans)}: they score ${Math.round(score(x.p))}%`));
    if (W) blackYou.push(`They open ${S.first.slice(0, 3).map(([m, p]) => `1.${m} ${Math.round(share(p.n, W))}%`).join(", ")}`);
    if (fams(S.famW, W).length) blackYou.push(`Their White openings: ${fams(S.famW, W).join("; ")}`);
    S.weakLines.filter((x) => x.color === "w").slice(0, 1).forEach((x) => blackYou.push(`Aim for ${seqText(x.sans)}: they score ${Math.round(score(x.p))}%`));
    const meta = [SITE_NAME[o.site], S.rating ? `rated ${S.rating}${OPV.speed !== "all" ? ` (${OPV.speed})` : ""}` : "", `${pl(S.n, "game")} from ${fmtDate(S.from)} to ${fmtDate(S.to)}`, S.eng.n ? `Stockfish checked ${S.eng.n}` : ""].filter(Boolean).join(" · ");
    return { adv, nm, whiteYou, blackYou, meta };
  }
  function opSheetHtml(o, S) {
    const P = opSheetParts(S, o), li = (arr) => (arr.length ? `<ul>${arr.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="meta">Too few games.</p>`);
    const fl = (arr) => (arr.length ? `<ul>${arr.map((f) => `<li><b>${esc(f.t)}</b>: ${esc(f.why)}</li>`).join("")}</ul>` : `<p class="meta">Nothing stands out.</p>`);
    return `<div class="row"><button class="btn ghost sm" data-act="op-sheet-close">&larr; Back</button><button class="btn sm" data-act="op-print">Print</button><button class="btn ghost sm" data-act="op-copy">Copy as text</button></div>
      <article class="op-sheet" id="op-sheet"><h2>${esc(P.nm)}</h2><p class="meta">${esc(P.meta)}</p>
      <h3>Game plan</h3>${P.adv.plan.length ? `<ol>${P.adv.plan.map((p) => `<li><b>${esc(p.t)}</b> ${esc(p.why)}</li>`).join("")}</ol>` : `<p class="meta">Too few games for a plan.</p>`}
      <div class="cols"><div><h3>When you have White</h3>${li(P.whiteYou)}</div><div><h3>When you have Black</h3>${li(P.blackYou)}</div></div>
      <div class="cols"><div><h3>Their strengths</h3>${fl(P.adv.strong)}</div><div><h3>Their weak spots</h3>${fl(P.adv.weak)}</div></div>
      ${o.note ? `<h3>Your notes</h3><p>${esc(o.note).replace(/\n/g, "<br>")}</p>` : ""}<p class="meta" style="margin-top:14px">Opening Gym prep sheet, ${esc(new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }))}</p></article>`;
  }
  function opSheetText(o, S) {
    const P = opSheetParts(S, o), L = [];
    L.push(`${P.nm} - prep sheet`, P.meta, "", "GAME PLAN");
    P.adv.plan.forEach((p, i) => L.push(`${i + 1}. ${p.t} ${p.why}`));
    L.push("", "WHEN YOU HAVE WHITE"); P.whiteYou.forEach((t) => L.push(`- ${t}`));
    L.push("", "WHEN YOU HAVE BLACK"); P.blackYou.forEach((t) => L.push(`- ${t}`));
    L.push("", "THEIR STRENGTHS"); P.adv.strong.forEach((f) => L.push(`- ${f.t}: ${f.why}`));
    L.push("", "THEIR WEAK SPOTS"); P.adv.weak.forEach((f) => L.push(`- ${f.t}: ${f.why}`));
    if (o.note) L.push("", "YOUR NOTES", o.note);
    return L.join("\n");
  }
  function opPrint() {
    const h = document.documentElement, off = () => { h.classList.remove("op-printing"); window.removeEventListener("afterprint", off); };
    h.classList.add("op-printing"); window.addEventListener("afterprint", off);
    try { window.print(); } catch (e) { off(); toast("Printing isn't available here. Use Copy as text instead."); }
  }
  async function oppFromFiles(inp) {
    const files = Array.from(inp.files || []); if (!files.length) return;
    const site = inp.dataset.site || OP_SITE || gmSite(), u = (inp.dataset.u || ($("#op-user") ? $("#op-user").value : "") || "").trim();
    if (!u) { inp.value = ""; toast("Type their username first, so we know which player in the file is them."); const f = $("#op-user"); if (f) f.focus(); return; }
    const text = (await Promise.all(files.map((f) => f.text()))).join("\n\n");
    inp.value = "";
    oppScout(site, u, 0, text);
  }

  function opAction(a, el) {
    const id = curOppId(), o = id ? oppOf(id) : null, C = id ? OPC.get(id) : null;
    if (a === "op-site") { OP_SITE = el.dataset.v; renderOppList(); }
    else if (a === "op-go") oppScout(OP_SITE || gmSite(), $("#op-user").value, +$("#op-n").value || 200);
    else if (a === "op-del") {
      const x = oppOf(el.dataset.id); if (!x) return;
      confirmBox(`Remove ${oName(x)}? Their downloaded games and Stockfish results are deleted from this browser. Prep courses you built stay in Openings.`, () => {
        if (JOB && JOB.kind === "opp" && JOB.oid === x.id) { cancelJob(); jobUi(); }
        IDB.del("opp:" + x.id); IDB.del("oppev:" + x.id); OPC.delete(x.id);
        state.opps = (state.opps || []).filter((y) => y.id !== x.id); touch();
        toast(`Removed ${oName(x)}.`);
        if (route === "opponents") renderOpponents(); else go("opponents");
      }, "Remove");
    }
    else if (a === "op-refresh" && o) oppScout(o.site, o.user, o.want || 200);
    else if (a === "op-tab") { OPV.tab = el.dataset.t; renderOpponents(); fitBoards(); }
    else if (a === "op-speed") { OPV.speed = el.dataset.v; OPV.xp.path = []; renderOpponents(); }
    else if (a === "op-eng" && id) oppAnalyse(id, { limit: +el.dataset.n || 0 });
    else if (a === "op-stop") { if (JOB && JOB.kind === "opp") { cancelJob(); jobUi(); } oppEngBar(); toast("Paused. Press the button again to carry on."); resumeJob(); }
    else if (a === "op-line") { OPV.tab = "openings"; OPV.xp = { color: el.dataset.c === "b" ? "b" : "w", path: el.dataset.s.split(" ") }; renderOpponents(); fitBoards(); requestAnimationFrame(() => { const b = $("#oboard"); if (b) b.closest(".panel").scrollIntoView({ block: "start", behavior: motionOK() ? "smooth" : "auto" }); }); }
    else if (a === "op-xp-col") { OPV.xp = { color: el.dataset.v, path: [] }; opXpRender(); }
    else if (a === "op-xp-go") { OPV.xp.path.push(el.dataset.s); opXpRender(); }
    else if (a === "op-xp-back") { OPV.xp.path.pop(); opXpRender(); }
    else if (a === "op-xp-reset") { OPV.xp.path = []; opXpRender(); }
    else if (a === "op-xp-analyse") openAnalysis({ sans: OPV.xp.path.slice(), ply: OPV.xp.path.length, orient: OPV.xp.color === "w" ? "b" : "w" });
    else if (a === "op-game" && C) {
      const g = C.an.games.find((x) => gidOf(x) === el.dataset.g); if (!g) return;
      const k = +el.dataset.k, s = C.ev[gidOf(g)], w = s && (s.worst || []).find((x) => x.k === k);
      openAnalysis({ sans: g.sans, ply: k, orient: g.color === "w" ? "b" : "w", note: `${oName(o)} against ${g.color === "w" ? g.black : g.white}: they played ${mvLabel(g.sans, k)} here${w ? `, a ${(RVW.LABEL[w.cls] || w.cls).toLowerCase()}${w.best ? `; ${w.best} was better` : ""}` : ""}.` });
    }
    else if (a === "op-h2h" && C) {
      const pool2 = C.an.games.concat(lastAnalysis ? lastAnalysis.an.games : []), g = pool2.find((x) => gidOf(x) === el.dataset.g); if (!g) return;
      const meta = metaFromImport(g); meta.me = el.dataset.me === "b" ? "b" : "w"; openReview(meta);
    }
    else if (a === "op-prep" && id) oppPrep(id, el.dataset.side === "b" ? "b" : "w");
    else if (a === "op-sheet") { OPV.sheet = true; renderOpponents(); window.scrollTo(0, 0); }
    else if (a === "op-sheet-close") { OPV.sheet = false; document.documentElement.classList.remove("op-printing"); renderOpponents(); }
    else if (a === "op-print") opPrint();
    else if (a === "op-copy" && o && C) copyText(opSheetText(o, oppStats(C, OPV.speed || oppSpeed(C))), "Prep sheet");
    else return false;
    return true;
  }

  /* ------------------------------------------------------------ rendering */
  let route = "today", lastAnalysis = null, lastScreen = "";
  const views = ["today", "courses", "gambits", "practice", "games", "review", "opponents", "puzzles", "analysis", "progress", "prefs", "quiz"];
  function go(r) { if (location.hash !== "#" + r) { location.hash = r; } else render(); }
  // the nav has five places; every screen belongs to one of them
  const SECTION = { today: "today", courses: "courses", gambits: "courses", course: "courses", quiz: "courses", practice: "courses", games: "games", review: "games", opponents: "opponents", puzzles: "puzzles", analysis: "analysis", prefs: "prefs" };
  let jumpTo = null;
  function readRoute() {
    let h = (location.hash || "").slice(1);
    if (h === "progress") { h = "today"; jumpTo = "#progress"; }           // old links
    if (h === "review" && !RV) h = "games";                                  // the review list now lives in My games
    route = h && (views.includes(h) || h.startsWith("course-") || h.startsWith("opp-")) ? h : "today";
    if ("#" + route !== location.hash && location.hash) { try { history.replaceState(null, "", "#" + route); } catch (e) { /* sandboxed */ } }
  }
  window.addEventListener("hashchange", () => { readRoute(); render(); });

  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 3200); }
  function fbHtml(f) { return `<p>${esc(f.text)}</p>` + (f.comment ? `<p class="why">${esc(f.comment)}</p>` : ""); }
  function feedback(text, kind, comment) {
    if (S) S.fb = { text, kind: kind || "", comment: comment || "" };
    const el = $("#fb"); if (!el) return;
    el.className = "fb " + (kind || "");
    el.innerHTML = fbHtml({ text, comment });
  }

  // colour theme and light/dark mode; remembered in this browser too so the next load starts in the right colours
  function applyLook() {
    const st = state.settings, root = document.documentElement, ui = st.ui || "forest", mode = st.mode || "auto";
    const look = ui + "/" + mode;
    if (applyLook.last && applyLook.last !== look) { root.classList.add("ds-notr"); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("ds-notr"))); }
    applyLook.last = look;
    if (root.dataset.ui !== ui) root.dataset.ui = ui;
    if (mode === "light" || mode === "dark") root.dataset.theme = mode; else delete root.dataset.theme;
    root.dataset.motion = st.motion === false ? "off" : "on";
    try { localStorage.setItem("og-look", JSON.stringify({ ui, mode, motion: st.motion !== false })); } catch (e) { /* private mode */ }
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = getComputedStyle(root).getPropertyValue("--g2").trim() || "#2d5c46";
  }
  function render() {
    document.body.dataset.board = state.settings.theme;
    applyLook();
    if (route !== "puzzles" && PZ && PZ.finished) PZ = null;
    if (route !== "puzzles" && LP) { if (LP.mode === "rush" && !LP.over) lpEnd("Run ended"); clearInterval(LP.timer); LP = null; }
    const name = route.startsWith("course-") ? "course" : route.startsWith("opp-") ? "opponents" : route;
    const sec = SECTION[name] || "today";
    $$(".nav a").forEach((a) => a.setAttribute("aria-current", a.getAttribute("href") === "#" + sec ? "page" : "false"));
    $$(".view").forEach((v) => (v.hidden = true));
    const screen = name === "review" ? "review:" + !!RV : name === "puzzles" ? "puzzles:" + !!(LP || (PZ && (PZ.cur || PZ.finished))) : route;
    const entering = screen !== lastScreen && lastScreen !== "";
    if (screen !== lastScreen) { lastScreen = screen; window.scrollTo(0, 0); }
    const v = $("#v-" + name); if (v) v.hidden = false;
    if (v && entering && motionOK()) { v.classList.remove("ds-enter"); void v.offsetWidth; v.classList.add("ds-enter"); clearTimeout(v._ds); v._ds = setTimeout(() => v.classList.remove("ds-enter"), 700); }
    ({ today: renderToday, courses: renderCourses, gambits: renderGambits, course: renderCourse, practice: renderPractice, games: renderGames, review: renderReview, opponents: renderOpponents, puzzles: renderPuzzles, analysis: renderAnalysis, progress: renderProgress, prefs: renderPrefs, quiz: renderQuiz })[name]();
    renderTop();
    fitBoards();
    if (jumpTo) { const el = $(jumpTo); jumpTo = null; if (el) requestAnimationFrame(() => el.scrollIntoView({ block: "start" })); }
  }
  /* board size: as wide as its column allows, but never taller than the room left in the window,
     and a whole number of pixels per square so every square is the same size */
  let fitRaf = 0, fitN = 0, fitT = 0;
  function fitBoards() {
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => {
      const v = $$(".view").find((x) => !x.hidden); if (!v) return;
      const b = $$(".board", v).find((x) => !x.classList.contains("mini-b") && x.offsetParent && !x.closest("[data-nofit]"));
      const r = b ? b.getBoundingClientRect() : null, top = r ? r.top + scrollY : 0;
      // a board far down a scrolling page (phones, long pages) just takes the column width
      if (!b || top > innerHeight * 0.5) { v.style.removeProperty("--fit"); return; }
      const col = b.closest(".play > *, .rvw > *, .study > *, .hero > *") || b;
      const below = col === b ? 0 : clamp(col.getBoundingClientRect().bottom - r.bottom, 0, 150);
      const room = innerHeight - top - below - 16;
      const fit = Math.floor(clamp(room, Math.min(320, innerWidth - 28), 760) / 8) * 8;
      const old = parseFloat(v.style.getPropertyValue("--fit")) || 0;
      if (old && Math.abs(old - fit) < 8) return;
      const now = Date.now(); if (now - fitT > 800) fitN = 0; fitT = now;
      if (++fitN > 6) return; // never chase a layout that keeps changing
      v.style.setProperty("--fit", fit + "px");
    });
  }

  function renderTop() {
    const d = dayRec(), goal = state.settings.goal, pct = clamp(d.done / goal, 0, 1);
    $("#ring").style.setProperty("--p", pct);
    $("#ring-n").textContent = `${d.done}/${goal}`;
    $("#streak").textContent = streak();
  }

  /* ---- Home intro: one clear next step, then the app in four steps */
  let introPlayed = false, tourSeen = false, tourIO = null;
  function renderIntro(todo, nCourses) {
    const box = $("#t-intro"); if (!box) return;
    const h = $("#t-h1");
    if (h && !h.dataset.split) {   // split the headline into words once, for the blur-in
      const words = h.textContent.trim().split(/\s+/);
      h.innerHTML = words.map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>${/[.!?]$/.test(w) && i < words.length - 1 ? "<br>" : ""}`).join(" ");
      h.dataset.split = "1"; box.style.setProperty("--n", words.length);
    }
    const booting = document.documentElement.classList.contains("booting");
    if (!introPlayed && motionOK() && !booting) { introPlayed = true; box.classList.add("play"); setTimeout(() => box.classList.remove("play"), 2600); }
    else if (!booting) introPlayed = true;
    // the one thing to do next
    const left = lastAnalysis ? unreviewed().length : 0;
    const main = !nCourses ? `<a class="btn" href="#courses">Choose your openings</a>`
      : todo ? `<button class="btn" data-act="daily">Practise ${pl(todo, "move")}</button>`
      : !lastAnalysis ? `<a class="btn" href="#games">Bring your games</a>`
      : left ? `<button class="btn" data-act="all-go">Analyse ${pl(left, "game")}</button>`
      : `<a class="btn" href="#puzzles">Solve puzzles</a>`;
    const second = state.settings.tour !== false ? `<a class="btn ghost" href="#today" data-act="tour-go">How it works</a>` : `<a class="btn ghost" href="#analysis">Analysis board</a>`;
    $("#t-cta").innerHTML = main + second;
    renderTour();
  }
  const TOUR = [
    { tint: "t-mint", t: "Learn your openings", d: "Pick a course for White and one for Black, or search any opening and a course is built from the Lichess database. Each move comes back just before you'd forget it.", href: "#courses", go: "Browse openings", done: () => enabledCourses().length > 0 },
    { tint: "t-sky", t: "Bring your games", d: "Type your Chess.com or Lichess username. Stockfish checks every move (accuracy, blunders, brilliant moves) and shows when and how you play best.", href: "#games", go: "Get my games", done: () => !!lastAnalysis },
    { tint: "t-peach", t: "Train on your mistakes", d: "Your blunders and missed wins come back as puzzles, next to rated Lichess puzzles, themes and Puzzle Rush.", href: "#puzzles", go: "Solve puzzles", done: () => (state.puz.n || 0) > 0 || allPuzzles().some((x) => (state.puz.it[x.id] || {}).n) },
    { tint: "t-lemon", t: "Scout an opponent", d: "Type the username of someone you'll play. You get their favourite openings, habits and typical mistakes, a simple plan to beat them, and a prep course to practise.", href: "#opponents", go: "Scout a player", done: () => (state.opps || []).length > 0 },
    { tint: "t-lav", t: "Explore any position", d: "An analysis board with Stockfish lines and threats. Paste a FEN or PGN, or play the computer at ten levels and review the game.", href: "#analysis", go: "Open the board", done: () => false },
  ];
  function renderTour() {
    const on = state.settings.tour !== false, sec = $("#t-tour"), show = $("#t-tour-show");
    if (!sec) return;
    sec.hidden = !on; if (show) show.hidden = on;
    if (!on) return;
    const st = TOUR.map((x) => x.done()), next = st.findIndex((d, i) => !d && i < 3);
    $("#t-tour-n").textContent = st.slice(0, 3).every(Boolean) ? "You've done the first three. Nice." : `${st.filter(Boolean).length} of 3 done`;
    const list = $("#t-steps"), anim = motionOK() && !tourSeen && !document.documentElement.classList.contains("booting");
    list.classList.toggle("rv", anim);
    list.innerHTML = TOUR.map((x, i) => `<li class="${x.tint}${st[i] ? " done" : ""}${!anim ? " in" : ""}" style="--i:${i}"><div class="st-top"><span class="st-n" aria-hidden="true">${st[i] ? "&#10003;" : i + 1}</span><h3>${esc(x.t)}</h3></div><p>${esc(x.d)}</p><div class="row">${st[i] ? `<span class="st-done">Done</span><a class="btn ghost sm" href="${x.href}">Open</a>` : `<a class="btn ${i === next ? "" : "ghost "}sm" href="${x.href}">${esc(x.go)}</a>`}</div></li>`).join("");
    if (!anim) return;
    if (!("IntersectionObserver" in window)) { tourSeen = true; $$("li", list).forEach((li) => li.classList.add("in")); return; }
    if (tourIO) tourIO.disconnect();
    tourIO = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      tourSeen = true; tourIO.disconnect();
      $$("#t-steps li").forEach((li) => li.classList.add("in"));
    }, { threshold: 0.15 });
    tourIO.observe(list);
  }
  function renderToday() {
    const due = dueIds().length, fresh = Math.min(newLeft(), newIds(null, 999).length), d = dayRec(), en = enabledCourses();
    const hr = new Date().getHours();
    const fresh0 = !en.length && !lastAnalysis && !(state.puz.n > 0);
    $("#t-hello").textContent = fresh0 ? "Welcome to Opening Gym" : (hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening") + (lastAnalysis ? ", " + lastAnalysis.an.user : "");
    $("#t-sub").textContent = fresh0 ? "free, no sign-up" : `${streak()} day streak · ${d.done}/${state.settings.goal} moves today`;
    renderIntro(due + fresh, en.length);
    const row = (pc, title, text, act, done) => `<li class="${done ? "done" : ""}"><span class="ti" aria-hidden="true">${pcHtml(pc)}</span><div><b>${title}</b><small>${text}</small></div>${act}</li>`;
    const items = [];
    // 1. opening practice
    if (!en.length) items.push(row("N", "Choose your openings", "Pick a course for White and one for Black, or search any opening and a course is built for you.", `<a class="btn sm" href="#courses">Choose</a>`));
    else if (due + fresh) items.push(row("N", `Opening practice: ${due + fresh} move${due + fresh === 1 ? "" : "s"}`, `${due ? `${due} to review` : ""}${due && fresh ? ", " : ""}${fresh ? `${fresh} new` : ""} from ${en.length} course${en.length === 1 ? "" : "s"}.`, `<button class="btn sm" id="t-start" data-act="daily">Start</button>`));
    else items.push(row("N", "Opening practice done for today", "New reviews come back tomorrow. Drill a whole line or try the quiz to stay sharp.", `<a class="btn ghost sm" href="#courses">Openings</a>`, true));
    // 2. your games
    const job = JOB && JOB.kind === "all", left = lastAnalysis ? unreviewed().length : 0;
    if (!lastAnalysis) items.push(row("Q", "Get your games", "Type your Chess.com or Lichess username. You'll see your results, style and the openings that suit you.", `<a class="btn sm" href="#games">Get games</a>`));
    else if (job) items.push(row("Q", "Analysing your games", `${esc(jobText())}. It keeps going while you use the app.`, `<a class="btn ghost sm" href="#games">View</a>`));
    else if (left) items.push(row("Q", `${left} game${left === 1 ? "" : "s"} not analysed yet`, "Stockfish finds your blunders, missed wins and brilliant moves, and turns your mistakes into puzzles.", `<button class="btn sm" data-act="all-go">Analyse</button>`));
    else items.push(row("Q", "Your games are analysed", `${pl(lastAnalysis.an.games.length, "game")} from ${esc(lastAnalysis.an.user)}. See your mistakes and opening tree.`, `<a class="btn ghost sm" href="#games">My games</a>`, true));
    // 3. puzzles
    const pzl = allPuzzles(), pzDueN = pzl.filter((p) => pzDue(p)).length;
    if (pzDueN) items.push(row("R", `${pzDueN} puzzle${pzDueN === 1 ? "" : "s"} from your own games`, "Positions where you blundered or missed a win. They come back until you solve them.", `<button class="btn sm" data-act="pz-daily">Solve</button>`));
    else items.push(row("R", "Rated puzzles", state.puz.r != null ? `Your puzzle rating is ${state.puz.r}. Puzzles are sorted by theme so you can work on weak spots.` : "Lichess puzzles at your level; your rating moves as you solve.", `<button class="btn ${state.puz.n ? "ghost " : ""}sm" data-act="lp-rated">Solve</button>`));
    // 4. a recommended opening you haven't started
    const rec = recItems().find((x) => !state.enabled[x.id] && byId.get(x.id));
    if (rec) items.push(row("B", `Recommended: ${esc(byId.get(rec.id).course.name)}`, esc(rec.why), `<a class="btn ghost sm" href="#course-${esc(rec.id)}">Open</a>`));
    // 5. quiz
    const qd = state.quiz[dayKey(TODAY())];
    items.push(row("P", "Name that opening", qd && qd.done ? `Today's score: ${qd.score}/5. New positions tomorrow.` : "Five positions from famous openings. Can you name them?", `<a class="btn ghost sm" href="#quiz">Play</a>`, qd && qd.done));
    $("#t-todo").innerHTML = items.join("");
    heatmap($("#t-heat"), 18);
    renderProgress();
  }
  function ootd() {
    const pool = []; COURSES.filter((cc) => !cc.course.custom).forEach((cc) => cc.lines.forEach((L) => pool.push({ cc, L })));
    return pool[(TODAY() * 7919) % pool.length];
  }
  function heatmap(el, weeks) {
    const t = TODAY();
    let start = t - (weeks * 7 - 1);
    start -= new Date(start * 86400000).getUTCDay();
    let html = "";
    for (let n = start; n <= t; n++) {
      const d = state.days[dayKey(n)], v = d ? d.done : 0;
      const lvl = v === 0 ? 0 : v < 5 ? 1 : v < 15 ? 2 : v < 30 ? 3 : 4;
      html += `<i class="h${lvl}${n === t ? " today" : ""}" title="${fmtDay(n)}${n === t ? " (today)" : ""}: ${v} moves"></i>`;
    }
    el.innerHTML = ["", "Mon", "", "Wed", "", "Fri", ""].map((d) => `<b aria-hidden="true">${d}</b>`).join("") + html;
    el.style.setProperty("--weeks", Math.ceil((t - start + 1) / 7));
  }

  /* ------------------------------------------------------------ opening database: courses for any opening */
  // Lichess chess-openings (CC0): every named opening with its moves. Loaded once from jsDelivr, cached for 45 days;
  // the small built-in names.js list is the fallback when the network is blocked.
  const ODB_URL = (v) => `https://cdn.jsdelivr.net/gh/lichess-org/chess-openings@master/${v}.tsv`;
  const ODB = { list: null, full: false, promise: null, failAt: 0, byKey: new Map() };
  const normName = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\bdefence\b/g, "defense").trim();
  const pgnSans = (pgn) => String(pgn || "").replace(/\d+\.(\.\.)?/g, " ").trim().split(/\s+/).filter(Boolean);
  function parseOdb(text) {
    const out = [];
    for (const line of text.split("\n")) {
      const [eco, name, pgn] = line.split("\t");
      if (!pgn || eco === "eco" || !/^[A-E]\d\d$/.test(eco)) continue;
      out.push({ eco, name: name.trim(), sans: pgnSans(pgn) });
    }
    return out;
  }
  function finishOdb(list, full) {
    list.forEach((o) => { o.key = o.sans.join(" "); o.n = normName(o.name); });
    ODB.list = list; ODB.full = full; ODB.byKey = new Map(list.map((o) => [o.key, o]));
    return list;
  }
  function loadOdb() {
    if (ODB.list && (ODB.full || Date.now() - ODB.failAt < 120000)) return Promise.resolve(ODB.list);
    if (ODB.promise) return ODB.promise;
    ODB.promise = (async () => {
      try {
        const c = await IDB.get("odb");
        if (c && c.list && c.list.length > 500 && Date.now() - c.at < 45 * 86400000) return finishOdb(c.list.map(([eco, name, k]) => ({ eco, name, sans: k.split(" ") })), true);
      } catch (e) { /* no cache */ }
      try {
        const texts = await Promise.all(["a", "b", "c", "d", "e"].map((v) => fetch(ODB_URL(v)).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })));
        const list = parseOdb(texts.join("\n"));
        if (list.length > 500) { IDB.set("odb", { at: Date.now(), list: list.map((o) => [o.eco, o.name, o.sans.join(" ")]) }); return finishOdb(list, true); }
      } catch (e) { /* offline or blocked: fall back */ }
      ODB.failAt = Date.now();
      return finishOdb((window.OPENING_NAMES || []).map(([eco, name, pgn]) => ({ eco, name, sans: pgnSans(pgn) })), false);
    })().finally(() => { ODB.promise = null; });
    return ODB.promise;
  }
  // a typed move list ("e4 e5 f4", "1.d4 Nf6 2.c4") -> legal SAN moves, or null
  function movesQuery(q) {
    if (!/\b([a-h][1-8]|[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|O-O)/.test(q) || /[a-z]{5,}/i.test(q.replace(/O-O(-O)?/g, ""))) return null;
    try {
      const b = new E.Board(), sans = [];
      for (const m of E.parseMovetext(q)) { const mv = b.parse(m.san); sans.push(b.san(mv)); b.push(mv); }
      return sans.length ? sans : null;
    } catch (e) { return null; }
  }
  // the deepest named position along a move list
  function odbNameOf(sans) {
    let hit = null;
    for (let k = sans.length; k > 0 && !hit; k--) hit = ODB.byKey.get(sans.slice(0, k).join(" "));
    if (!hit) { const idx = nameIndex(), b = new E.Board(); sans.forEach((s) => { try { b.push(b.parse(s)); const h = idx.get(b.epd()); if (h) hit = { name: h.name, eco: h.eco || "" }; } catch (e) { /* stop */ } }); }
    return hit;
  }
  function odbSearch(q, max) {
    if (!ODB.list) return [];
    const sans = movesQuery(q);
    if (sans) { const hit = odbNameOf(sans); return [{ eco: hit ? hit.eco : "", name: hit ? hit.name : "Your line", sans, key: sans.join(" "), typed: true }]; }
    const n = normName(q); if (!n) return [];
    const words = n.split(" ");
    const byName = new Map();
    for (const o of ODB.list) {
      if (!words.every((w) => o.n.includes(w))) continue;
      const cur = byName.get(o.name); if (!cur || o.sans.length < cur.sans.length) byName.set(o.name, o);
    }
    const rank = (o) => (o.n === n ? 0 : o.n.startsWith(n) ? 1 : (" " + o.n).includes(" " + n) ? 2 : 3) * 1000 + o.name.split(/[:,]/).length * 100 + o.sans.length;
    return [...byName.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, max || 8);
  }
  const parityOf = (sans) => (sans.length % 2 === 1 ? "w" : "b");
  // which side a named opening is "for": a Defence is Black's, a named Gambit or Attack belongs to whoever plays its last move,
  // anything else to the side that makes the opening's last move
  function sideOf(name, sans) {
    const parts = String(name || "").split(/[:,]\s*/), last = parts[parts.length - 1], fam = parts[0];
    if (/Gambit (Accepted|Declined)/.test(name) || (parts.length > 1 && /\b(Gambit|Attack)\b/.test(last))) return parityOf(sans);
    if (/Defen[cs]e|Countergambit/.test(last) || /Defen[cs]e|Countergambit/.test(fam)) return "b";
    return parityOf(sans);
  }
  // a rough sense of how "normal" a move is, to break ties between equally named moves
  function moveKind(san) {
    if (/^O-O/.test(san)) return 3;
    if (/^[NB]/.test(san)) return 3;
    if (/x/.test(san)) return 2;
    if (/^[cde]/.test(san)) return 2;
    if (/^f/.test(san)) return 1.2;
    if (/^[abgh]/.test(san)) return 0.8;
    return 0.5;
  }
  const dbIdFor = (hit, side) => "db-" + side + hash(hit.typed ? hit.key : "n:" + normName(hit.name));
  // moves the hand-written courses play, so database courses follow the same mainstream choices where they overlap
  let CURATED = null;
  function curated() {
    if (CURATED) return CURATED;
    CURATED = new Map();
    COURSES.filter((cc) => !cc.course.custom).forEach((cc) => cc.lines.forEach((L) => L.moves.forEach((m, i) => {
      if ((i % 2 === 0) !== (L.side === "w")) return;
      const k = L.side + "|" + L.moves.slice(0, i).map((x) => x.san).join(" ");
      if (!CURATED.has(k)) CURATED.set(k, m.san);
    })));
    return CURATED;
  }
  // Build a repertoire from the database: one move for you in every position, the main replies for the opponent.
  // o.pool: the named lines to use (default: every line that continues `root`)
  function buildDbCourse(root, o) {
    o = o || {};
    if (!ODB.list) return null;
    const rk = root.join(" ");
    const pool = o.pool || ODB.list.filter((x) => x.key === rk || x.key.startsWith(rk + " "));
    const head = odbNameOf(root), fam = o.name || (head ? head.name : "Opening");
    const ex = pool.find((x) => x.name === fam), path = o.path || (ex ? ex.sans : root);
    const natural = o.natural || sideOf(fam, ex ? ex.sans : root), side = o.side || natural;
    const pathKey = path.join(" ");
    const maxLen = Math.max(root.length + 14, 16), gambitCourse = /gambit/i.test(fam), anchor = o.anchor != null ? o.anchor : root.length;
    // tree of named continuations; weight = how many named lines go through a move (a fair proxy for how main it is)
    const tree = new Map();
    for (const x of pool) for (let k = root.length; k < Math.min(x.sans.length, maxLen); k++) {
      const key = x.sans.slice(0, k).join(" "), mv = x.sans[k];
      if (!tree.has(key)) tree.set(key, new Map());
      const m = tree.get(key), e = m.get(mv) || { w: 0, g: 0 };
      e.w++; if (/gambit/i.test(x.name)) e.g++; m.set(mv, e);
    }
    const cur = curated(), lines = [];
    const walk = (seq, depth, budget) => {
      const nx = tree.get(seq.join(" "));
      if (!nx || !nx.size || seq.length >= maxLen) { lines.push(seq); return; }
      const opts = [...nx.entries()].map(([mv, e]) => ({ mv, w: e.w, gs: e.g / e.w, r: moveKind(mv) }));
      const past = seq.length - anchor;   // plies played past the opening you asked for
      const sk = seq.join(" "), onPath = seq.length < path.length && (pathKey + " ").startsWith(sk ? sk + " " : "");
      // on the way to the opening you asked for, its own moves come first
      if (onPath && (seq.length % 2 === 0) === (side === "w")) { walk(seq.concat(path[seq.length]), depth + 1, budget); return; }
      if ((seq.length % 2 === 0) === (side === "w")) {
        // your move: the hand-written courses' choice if it's here, else the main named line. A lone named example,
        // or a romantic gambit in a course that isn't about one, isn't evidence of a main line: the finishing step decides those
        const want = cur.get(side + "|" + seq.join(" "));
        const pick = want ? opts.find((x) => x.mv === want) || { mv: want, w: 0, gs: 0 } : opts.sort((a, b) => b.w - a.w || b.r - a.r || a.mv.localeCompare(b.mv))[0];
        if (!want && (past > 0 || !(pathKey + " ").startsWith(sk + " ")) && (pick.w === 1 || (!gambitCourse && pick.gs > 0.6))) { lines.push(seq); return; }
        walk(seq.concat(pick.mv), depth + 1, budget);
      } else {
        // their move: the main replies (what the hand-written courses meet first, then the most named lines, then
        // ordinary developing moves before flank pawns), fewer the deeper you go, sharing out a budget of lines
        const theirs = cur.get((side === "w" ? "b" : "w") + "|" + seq.join(" "));
        const next = onPath ? path[seq.length] : null;
        opts.sort((a, b) => (b.mv === next) - (a.mv === next) || (b.mv === theirs) - (a.mv === theirs) || b.w - a.w || b.r - a.r || a.mv.localeCompare(b.mv));
        const ch = opts.slice(0, Math.max(1, Math.min(budget, past < 4 ? 5 : past < 10 ? 3 : 2)));
        const tot = ch.reduce((t, x) => t + x.w, 0); let left = budget;
        ch.forEach((x, i) => { const bb = i === ch.length - 1 ? left : Math.max(1, Math.round(budget * x.w / tot)); left = Math.max(0, left - bb); walk(seq.concat(x.mv), depth + 1, Math.max(1, bb)); });
      }
    };
    walk(root.slice(), 0, 14);
    const raw = [];
    for (const sq of lines) if (!raw.some((x) => x.join(" ") === sq.join(" "))) raw.push(sq);
    for (let i = raw.length - 1; i >= 0; i--) { const k = raw[i].join(" ") + " "; if (raw.some((x, j) => j !== i && x.join(" ").startsWith(k))) raw.splice(i, 1); }
    // a line that stops on the opponent's move ends with your answer missing: trim it back to your last move
    const out = [];
    for (let seq of lines) {
      while (seq.length > 1 && (seq.length % 2 === 1) !== (side === "w")) seq = seq.slice(0, -1);
      if (!seq.length || out.some((x) => x.join(" ") === seq.join(" ") || x.join(" ").startsWith(seq.join(" ") + " "))) continue;
      out.push(seq);
    }
    for (let i = out.length - 1; i >= 0; i--) { const k = out[i].join(" ") + " "; if (out.some((x, j) => j !== i && x.join(" ").startsWith(k))) out.splice(i, 1); }
    if (!out.length) out.push(root.slice());
    const name = fam + (side !== natural ? ` (as ${side === "w" ? "White" : "Black"})` : "");
    const c = {
      id: "db-" + side + hash(o.pool ? "n:" + normName(fam) : rk), custom: true, db: true, rec: !!o.rec, name, side, kind: "repertoire", level: "Lichess database",
      tags: [head && head.eco ? head.eco : "", "database"].filter(Boolean).concat(o.tags || []), fam, raw: raw.map((x) => x.join(" ")),
    };
    dbLines(c, out, false);
    if (o.blurb) c.blurb = o.blurb;
    return c;
  }
  // Two named lines can reach the same position by different move orders and then disagree about your move.
  // Practice can only ask one answer per position, so a line that disagrees stops just before that point.
  function oneMovePerPosition(seqs, side) {
    const mine = new Map(), out = [];
    for (const sq of seqs) {
      const b = new E.Board(); let cut = sq.length;
      for (let i = 0; i < sq.length; i++) {
        if ((i % 2 === 0) === (side === "w")) {
          const k = b.epd(), have = mine.get(k);
          if (have && have !== sq[i]) { cut = i; break; }
          if (!have) mine.set(k, sq[i]);
        }
        try { b.push(b.parse(sq[i])); } catch (e) { cut = i; break; }
      }
      const t = sq.slice(0, cut);
      while (t.length > 1 && (t.length % 2 === 1) !== (side === "w")) t.pop();
      if (t.length) out.push(t);
    }
    return out.filter((t, i) => !out.some((x, j) => j !== i && (x.join(" ").startsWith(t.join(" ") + " ") || (j < i && x.join(" ") === t.join(" ")))));
  }
  // name each line after the deepest named position it reaches, and say where the moves came from
  function dbLines(c, seqs, done, how) {
    const fam = c.fam || c.name, f0 = fam.split(":")[0], side = c.side;
    seqs = oneMovePerPosition(seqs, side);
    const short = (nm) => {
      if (!nm || nm === fam) return "Main line";
      if (nm.startsWith(fam)) return nm.slice(fam.length).replace(/^[\s:,]+/, "") || "Main line";
      if (nm.startsWith(f0 + ":")) return nm.slice(f0.length + 1).trim();
      return nm;
    };
    const named = seqs.map((sq) => { const hit = odbNameOf(sq); return { sq, nm: short(hit ? hit.name : "") }; });
    const cnt = new Map(); named.forEach((x) => cnt.set(x.nm, (cnt.get(x.nm) || 0) + 1));
    named.forEach((x) => { if (cnt.get(x.nm) > 1) x.nm = `${x.nm} (${E.numbered(x.sq.slice(-2), x.sq.length - 2)})`; });
    const mineN = new Set(); seqs.forEach((sq) => sq.forEach((_, i) => { if ((i % 2 === 0) === (side === "w")) mineN.add(sq.slice(0, i).join(" ")); }));
    c.lines = named.map((x) => ({ name: x.nm, side, pgn: E.numbered(x.sq) }));
    c.blurb = `Built from the Lichess opening database: ${seqs.length} line${seqs.length === 1 ? "" : "s"} with one move for you in every position (${mineN.size} to learn) and the opponent's main replies. ` +
      (done ? `Named theory, continued with ${how || "Stockfish's choices"} so every line ends on your move.` : "Your answers past the named theory are being filled in.");
    if (c.pblurb) c.blurb = `${c.pblurb} ${seqs.length} line${seqs.length === 1 ? "" : "s"}, ${mineN.size} moves to learn. ` + (done ? `Each line is continued with ${how || "Stockfish's choices"} so it ends on your move.` : "Your answers past their games are being filled in.");
  }

  /* ------------------------------------------------------------ finishing database courses */
  // Named lines stop where the name is defined, often before your answer. Each line is continued for a few moves:
  // with the move most played on Lichess at club level when Lichess is connected, otherwise with Stockfish's choice.
  let FIN = null, FINQ = Promise.resolve();
  const FIN_ST = {};
  function finEngine() { if (!FIN) FIN = new RVW.Engine(makeWorker()); return FIN; }
  async function popularMove(b) {
    const p = new URLSearchParams({ variant: "standard", fen: b.fen(), moves: "4", topGames: "0", recentGames: "0", speeds: "blitz,rapid,classical", ratings: "1600,1800,2000,2200,2500" });
    const url = "https://explorer.lichess.ovh/lichess?" + p.toString(), key = "lxm:" + url;
    let d = await IDB.get(key);
    if (!d || Date.now() - d.at > 30 * 86400000) {
      const r = await fetch(url, { headers: { Authorization: "Bearer " + liToken(), Accept: "application/json" } });
      if (!r.ok) throw new Error("explorer " + r.status);
      const j = await r.json(); d = { at: Date.now(), moves: (j.moves || []).map((m) => [m.uci, (m.white || 0) + (m.draws || 0) + (m.black || 0)]) };
      IDB.set(key, d);
    }
    const top = d.moves.slice().sort((x, y) => y[1] - x[1])[0];
    return top && top[1] >= 200 ? top[0] : null;
  }
  function finishCourse(id) { FINQ = FINQ.then(() => runFinish(id)).catch(() => {}); return FINQ; }
  async function runFinish(id) {
    const c = (state.custom || []).find((x) => x.id === id); if (!c || !c.raw) return;
    const side = c.side, memo = new Map(), mineLast = (n) => (n % 2 === 1) === (side === "w");
    let useLi = !!liToken(), usedLi = 0, usedSf = 0;
    const best = async (b) => {
      const f = b.fen(); if (memo.has(f)) return memo.get(f);
      let u = null;
      if (useLi) { try { u = await popularMove(b); if (u) usedLi++; } catch (e) { useLi = false; } }
      if (!u) { const r = await finEngine().analyse(f, { depth: 12, movetime: 500, multipv: 1 }); u = r && r.best; if (u) usedSf++; }
      memo.set(f, u); return u;
    };
    FIN_ST[id] = 0; paintFin(id);
    const out = [];
    try {
      for (let i = 0; i < c.raw.length; i++) {
        const seq = c.raw[i].split(" "), b = new E.Board(); seq.forEach((x) => b.push(b.parse(x)));
        const start = seq.length, target = Math.min(start + 6, Math.max(start + 1, 12));
        while ((seq.length < target || !mineLast(seq.length)) && seq.length < start + 8 && b.moves().length) {
          // the hand-written courses' move first (yours or the reply they prepare for), then Lichess games or Stockfish
          const mine = (seq.length % 2 === 0) === (side === "w"), cm = curated().get((mine ? side : side === "w" ? "b" : "w") + "|" + seq.join(" "));
          let m = null; if (cm) { try { m = b.parse(cm); } catch (e) { m = null; } }
          if (!m) m = RVW.uciMove(b, await best(b));
          if (!m) break;
          seq.push(b.san(m)); b.push(m);
        }
        while (seq.length > 1 && !mineLast(seq.length)) seq.pop();
        out.push(seq);
        FIN_ST[id] = (i + 1) / c.raw.length; paintFin(id);
      }
    } catch (e) { FIN_ST[id] = null; paintFin(id); return; }
    for (let i = out.length - 1; i >= 0; i--) { const k = out[i].join(" ") + " "; if (out.some((x, j) => j !== i && (x.join(" ").startsWith(k) || (j < i && x.join(" ") === out[i].join(" "))))) out.splice(i, 1); }
    const c2 = (state.custom || []).find((x) => x.id === id); if (!c2 || !c2.raw) return;
    dbLines(c2, out, true, usedLi && usedSf ? "the moves most played on Lichess and Stockfish's choices" : usedLi ? "the moves most played on Lichess at club level" : "Stockfish's choices");
    delete c2.raw; FIN_ST[id] = null;
    touch(); rebuildCourses();
    if (route === "course-" + id) renderCourse(); else if (route === "courses") renderCourses();
  }
  function paintFin(id) {
    const el = $("#co-fin"); if (!el || route !== "course-" + id) return;
    const p = FIN_STATE(id);
    el.hidden = p == null; if (p != null) el.textContent = `Filling in your answers past the named theory${liToken() ? " with Lichess games" : " with Stockfish"}: ${Math.round(100 * p)}%`;
  }
  const FIN_STATE = (id) => (FIN_ST[id] != null ? FIN_ST[id] : null);
  // every named line whose name contains this one, played from the moves they all share
  function poolFor(name) {
    const n = normName(name), pool = ODB.list.filter((x) => x.n === n || x.n.startsWith(n + " ") || x.n.includes(" " + n + " ") || x.n.endsWith(" " + n));
    if (!pool.length) return null;
    let root = pool[0].sans;
    for (const x of pool) { let i = 0; while (i < root.length && i < x.sans.length && root[i] === x.sans[i]) i++; root = root.slice(0, i); }
    return { pool, root };
  }
  function saveCustom(c, enable) {
    if (!c) return null;
    if (!c.custom) return c;
    const i = (state.custom || []).findIndex((x) => x.id === c.id);
    if (i >= 0) { if (c.rec || c.mine) { c.rec = state.custom[i].rec && c.rec; state.custom[i] = c; } }
    else state.custom = (state.custom || []).concat([c]);
    if (enable) state.enabled[c.id] = true;
    return c;
  }
  // a ready-made course for an opening name, if one fits; else one from the database
  function courseForFamily(fam, color, o) {
    const n = normName(fam);
    const built = COURSES.find((cc) => !cc.course.custom && cc.course.side === color && (normName(cc.course.name).includes(n) || n.includes(normName(cc.course.name))));
    if (built) return built.course;
    if (!ODB.list) return null;
    const pf = poolFor(fam); if (!pf) return null;
    const exact = ODB.list.find((x) => x.n === n);
    return buildDbCourse(pf.root, Object.assign({ side: color, rec: true, pool: pf.pool, name: exact ? exact.name : fam, anchor: exact ? exact.sans.length : pf.root.length, path: exact ? exact.sans : pf.root }, o));
  }
  function courseForLine(sans, color, o) {
    // a ready-made course counts only if it's mostly about this line (an Italian course isn't "the 1.e4 course")
    const key = sans.join(" ");
    const fit = (cc) => { const ls = cc.lines.filter((L) => L.side === color); return ls.length ? ls.filter((L) => L.moves.length > sans.length && L.moves.slice(0, sans.length).map((m) => m.san).join(" ") === key).length / ls.length : 0; };
    const built = COURSES.filter((cc) => !cc.course.custom && cc.course.side === color).map((cc) => ({ cc, f: fit(cc) })).filter((x) => x.f >= 0.5).sort((a, b) => b.f - a.f || b.cc.lines.length - a.cc.lines.length)[0];
    if (built) return built.cc.course;
    return buildDbCourse(sans, Object.assign({ side: color, rec: true }, o));
  }
  function buildFromSearch(hit, side) {
    if (!hit) return;
    const pf = hit.typed ? null : poolFor(hit.name);
    const c = pf ? buildDbCourse(pf.root, { side: side || sideOf(hit.name, hit.sans), pool: pf.pool, name: hit.name, anchor: hit.sans.length, path: hit.sans, natural: sideOf(hit.name, hit.sans) }) : buildDbCourse(hit.sans, { side: side || parityOf(hit.sans) });
    if (!c) { toast("The opening database isn't loaded yet."); return; }
    saveCustom(c); touch(); rebuildCourses(); finishCourse(c.id);
    cSearch = ""; const inp = $("#c-search"); if (inp) inp.value = "";
    toast(`Built "${c.name}": ${c.lines.length} line${c.lines.length === 1 ? "" : "s"} from the Lichess opening database`);
    go("course-" + c.id);
  }

  /* ------------------------------------------------------------ Lichess account (for the opening explorer) */
  const LI_KEY = "opening-gym-li", LI_CLIENT = "opening-gym";
  function liGet() { try { return JSON.parse(localStorage.getItem(LI_KEY) || "null"); } catch (e) { return null; } }
  function liSet(o) { try { if (o) localStorage.setItem(LI_KEY, JSON.stringify(o)); else localStorage.removeItem(LI_KEY); } catch (e) { /* storage off */ } }
  const liToken = () => (liGet() || {}).token || "";
  // OAuth needs a normal page we can come back to; inside an embedded preview only the token box works
  const canOauth = () => /^https?:$/.test(location.protocol) && !window.claude && window.top === window && !!(window.crypto && crypto.subtle);
  const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  async function liConnect() {
    const ver = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const chal = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ver))));
    const st = b64url(crypto.getRandomValues(new Uint8Array(12)));
    try { sessionStorage.setItem("og-li-pkce", JSON.stringify({ ver, st, back: location.hash || "#prefs" })); } catch (e) { toast("This browser blocks the storage the Lichess login needs. Paste a token instead."); return; }
    location.href = "https://lichess.org/oauth?" + new URLSearchParams({ response_type: "code", client_id: LI_CLIENT, redirect_uri: location.origin + location.pathname, code_challenge_method: "S256", code_challenge: chal, state: st });
  }
  async function liAccount(token) {
    try { const r = await fetch("https://lichess.org/api/account", { headers: { Authorization: "Bearer " + token } }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; }
  }
  async function liFinish() {
    const q = new URLSearchParams(location.search), code = q.get("code"), stt = q.get("state");
    if (!code && !q.get("error")) return;
    let saved = null; try { saved = JSON.parse(sessionStorage.getItem("og-li-pkce") || "null"); sessionStorage.removeItem("og-li-pkce"); } catch (e) { /* none */ }
    try { history.replaceState(null, "", location.pathname + ((saved && saved.back) || "#prefs")); } catch (e) { /* ok */ }
    readRoute(); render();
    if (!code || !saved || saved.st !== stt) { toast("Lichess wasn't connected."); return; }
    try {
      const r = await fetch("https://lichess.org/api/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: saved.ver, redirect_uri: location.origin + location.pathname, client_id: LI_CLIENT }) });
      const j = await r.json();
      if (!j.access_token) throw new Error(j.error_description || "no token");
      const acc = await liAccount(j.access_token);
      liSet({ token: j.access_token, user: acc ? acc.username : "", at: Date.now() });
      toast(`Lichess connected${acc ? " as " + acc.username : ""}`);
      render(); refreshRecs({ quiet: true });
    } catch (e) { toast("Couldn't finish connecting Lichess: " + ((e && e.message) || "error")); }
  }
  async function liDisconnect() {
    const t = liToken(); liSet(null); render();
    if (t) { try { await fetch("https://lichess.org/api/token", { method: "DELETE", headers: { Authorization: "Bearer " + t } }); } catch (e) { /* revoked locally anyway */ } }
    toast("Lichess disconnected");
  }
  function renderLiPrefs() {
    const li = liGet();
    $("#s-li").textContent = li && li.token ? `Connected${li.user ? " as " + li.user : ""}. Rating-based recommendations are on.` : "Not connected.";
    $("#s-li-btns").innerHTML = li && li.token ? `<button class="btn ghost" data-act="li-off">Disconnect</button>` : canOauth() ? `<button class="btn" data-act="li-on">Connect Lichess</button>` : `<span class="small">Inside this preview, use the token box below.</span>`;
  }

  /* ------------------------------------------------------------ rating-based picks (Lichess opening explorer) */
  // decision points from Chess Scout: [colour, title, moves before, [[label, moves, tags]]]
  const DECISIONS = [
    ["w", "Your first move as White", "", [["1.e4", "e4"], ["1.d4", "d4"], ["1.c4 English", "c4"], ["1.Nf3 Reti", "Nf3"]]],
    ["w", "After 1.e4 e5", "e4 e5", [["2.Nf3", "Nf3"], ["2.Nc3 Vienna Game", "Nc3"], ["2.f4 King's Gambit", "f4"], ["2.Bc4 Bishop's Opening", "Bc4"], ["Danish Gambit", "d4 exd4 c3"]]],
    ["w", "After 1.e4 e5 2.Nf3 Nc6", "e4 e5 Nf3 Nc6", [["3.Bc4 Italian Game", "Bc4"], ["3.Bb5 Ruy Lopez", "Bb5"], ["3.d4 Scotch Game", "d4"], ["3.Nc3 Four Knights", "Nc3"], ["Scotch Gambit", "d4 exd4 Bc4"]]],
    ["w", "Italian: after 3...Bc5", "e4 e5 Nf3 Nc6 Bc4 Bc5", [["4.c3", "c3"], ["4.d3 Giuoco Pianissimo", "d3"], ["4.O-O", "O-O"], ["4.b4 Evans Gambit", "b4"]]],
    ["w", "Italian: after 3...Nf6", "e4 e5 Nf3 Nc6 Bc4 Nf6", [["4.Ng5", "Ng5"], ["4.d3", "d3"], ["4.d4", "d4"], ["4.Nc3", "Nc3"]]],
    ["w", "Against the Sicilian", "e4 c5", [["Open Sicilian (2.Nf3)", "Nf3"], ["2.Nc3 Closed Sicilian", "Nc3"], ["2.c3 Alapin", "c3"], ["Smith-Morra Gambit", "d4 cxd4 c3"], ["2.f4 Grand Prix Attack", "f4"]]],
    ["w", "Against the French", "e4 e6 d4 d5", [["3.e5 Advance", "e5"], ["3.Nc3", "Nc3"], ["3.Nd2 Tarrasch", "Nd2"], ["3.exd5 Exchange", "exd5"]]],
    ["w", "Against the Caro-Kann", "e4 c6 d4 d5", [["3.e5 Advance", "e5"], ["3.Nc3", "Nc3"], ["3.exd5 Exchange", "exd5"], ["3.f3 Fantasy", "f3"]]],
    ["w", "Against the Scandinavian", "e4 d5", [["2.exd5", "exd5"], ["2.e5", "e5"], ["2.Nc3", "Nc3"]]],
    ["w", "After 1.d4 d5", "d4 d5", [["2.c4 Queen's Gambit", "c4"], ["2.Bf4 London System", "Bf4"], ["2.Nf3", "Nf3"], ["2.e3 Colle", "e3"], ["2.e4 Blackmar-Diemer Gambit", "e4"], ["2.Nc3 Jobava / Veresov", "Nc3"]]],
    ["w", "After 1.d4 Nf6", "d4 Nf6", [["2.c4", "c4"], ["2.Bf4 London System", "Bf4"], ["2.Nf3", "Nf3"], ["2.Bg5 Trompowsky", "Bg5"], ["2.Nc3 Jobava London", "Nc3"]]],
    ["b", "Against 1.e4", "e4", [["1...e5", "e5"], ["1...c5 Sicilian", "c5"], ["1...e6 French", "e6"], ["1...c6 Caro-Kann", "c6"], ["1...d5 Scandinavian", "d5"], ["1...d6 Pirc", "d6"], ["1...Nf6 Alekhine", "Nf6"], ["1...g6 Modern", "g6"]]],
    ["b", "After 1.e4 e5 2.Nf3", "e4 e5 Nf3", [["2...Nc6", "Nc6"], ["2...Nf6 Petrov", "Nf6"], ["2...d6 Philidor", "d6"], ["2...f5 Latvian Gambit", "f5"], ["2...d5 Elephant Gambit", "d5"]]],
    ["b", "Petrov: after 3.Nxe5", "e4 e5 Nf3 Nf6 Nxe5", [["3...d6", "d6"], ["3...Nc6 Stafford Gambit", "Nc6"], ["3...Nxe4", "Nxe4"]]],
    ["b", "Against the Italian", "e4 e5 Nf3 Nc6 Bc4", [["3...Bc5 Giuoco Piano", "Bc5"], ["3...Nf6 Two Knights", "Nf6"], ["3...Be7 Hungarian", "Be7"], ["3...Nd4 Blackburne-Kostic", "Nd4"]]],
    ["b", "Against 1.d4", "d4", [["1...d5", "d5"], ["1...Nf6", "Nf6"], ["1...e6", "e6"], ["1...f5 Dutch", "f5"], ["1...g6 Modern", "g6"], ["1...e5 Englund Gambit", "e5"]]],
    ["b", "Against the Queen's Gambit", "d4 d5 c4", [["2...e6 QGD", "e6"], ["2...c6 Slav", "c6"], ["2...dxc4 QGA", "dxc4"], ["2...e5 Albin Countergambit", "e5"], ["2...Nc6 Chigorin", "Nc6"]]],
    ["b", "Against 1.d4 Nf6 2.c4", "d4 Nf6 c4", [["2...e6", "e6"], ["2...g6 King's Indian / Grunfeld", "g6"], ["2...c5 Benoni", "c5"], ["2...e5 Budapest Gambit", "e5"], ["2...d6 Old Indian", "d6"]]],
    ["b", "Benoni structure", "d4 Nf6 c4 c5 d5", [["3...b5 Benko Gambit", "b5"], ["3...e6 Modern Benoni", "e6"], ["3...e5 Czech Benoni", "e5"], ["3...d6", "d6"]]],
    ["b", "Against the London", "d4 d5 Bf4", [["2...Nf6", "Nf6"], ["2...c5", "c5"], ["2...e6", "e6"], ["2...Bf5", "Bf5"]]],
    ["b", "Against 1.c4", "c4", [["1...e5", "e5"], ["1...Nf6", "Nf6"], ["1...c5 Symmetrical", "c5"], ["1...e6", "e6"], ["1...c6", "c6"]]],
  ];
  const LI_GROUPS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500];
  const groupFor = (r) => (r < 1000 ? 0 : Math.max(...LI_GROUPS.filter((g) => g && g <= r)));
  const groupLabel = (g) => { const i = LI_GROUPS.indexOf(g); return g === 0 ? "under 1000" : i === LI_GROUPS.length - 1 ? g + "+" : `${g}-${LI_GROUPS[i + 1] - 1}`; };
  function toLichess(r, site, speed) {
    if (site === "lichess" || !r) return r;
    return Math.max(400, Math.round(speed === "rapid" ? 0.55 * r + 990 : speed === "daily" ? 0.6 * r + 880 : 0.65 * r + 770));
  }
  // your level: the speed you play most and your latest rating in it (Chess.com ratings converted to Lichess)
  function myLevel() {
    const man = state.settings.myRating;
    if (lastAnalysis && lastAnalysis.an.games.length) {
      const gs = lastAnalysis.an.games.filter((g) => g.r > 0);
      const cnt = {}; gs.forEach((g) => (cnt[g.speed] = (cnt[g.speed] || 0) + 1));
      // the speed you play most; bullet only if that's nearly all you play (openings matter less there)
      const speed = Object.keys(cnt).sort((a, b) => (cnt[b] - (b === "bullet" ? 9 : 0)) - (cnt[a] - (a === "bullet" ? 9 : 0)))[0];
      if (speed) {
        const latest = gs.filter((g) => g.speed === speed).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
        const site = /lichess\.org/.test(latest.link) ? "lichess" : /chess\.com/.test(latest.link) ? "chesscom" : gmSite();
        const lr = toLichess(latest.r, site, speed);
        return { speed, r: latest.r, site, lr, grp: groupFor(lr) };
      }
    }
    if (man && man.r) { const lr = toLichess(+man.r, man.site || "lichess", man.speed || "blitz"); return { speed: man.speed || "blitz", r: +man.r, site: man.site || "lichess", lr, grp: groupFor(lr) }; }
    return null;
  }
  const LI_SPEED = { bullet: "bullet", blitz: "blitz", rapid: "rapid", classical: "classical", daily: "correspondence" };
  const toUcis = (sans) => { const b = new E.Board(); return sans.map((s) => { const m = b.parse(s); b.push(m); return E.uci(m); }); };
  async function explorerAt(sans, speed, grp) {
    const p = new URLSearchParams({ variant: "standard", fen: E.START_FEN, moves: "12", topGames: "0", recentGames: "0", speeds: LI_SPEED[speed] || "blitz", ratings: String(grp) });
    if (sans.length) p.set("play", toUcis(sans).join(","));
    const url = "https://explorer.lichess.ovh/lichess?" + p.toString(), key = "lix:" + url;
    const c = await IDB.get(key); if (c && Date.now() - c.at < 7 * 86400000) return c.d;
    let r;
    try { r = await fetch(url, { headers: { Authorization: "Bearer " + liToken(), Accept: "application/json" } }); }
    catch (e) { const e2 = new Error("Couldn't reach the Lichess opening explorer from this page."); e2.net = true; throw e2; }
    if (r.status === 401) { const e = new Error("Lichess says the token is no longer valid. Connect again in Settings."); e.auth = true; throw e; }
    if (r.status === 429) { const e = new Error("Lichess asks us to slow down; try again in a minute."); e.rate = true; throw e; }
    if (r.status === 400 && grp === 0) return explorerAt(sans, speed, 400);   // older name for the lowest rating band
    if (!r.ok) throw new Error("Lichess explorer: HTTP " + r.status);
    const j = await r.json(), d = { white: j.white || 0, draws: j.draws || 0, black: j.black || 0 };
    IDB.set(key, { at: Date.now(), d });
    return d;
  }
  const scoreFor = (d, white) => { const n = d.white + d.draws + d.black; return n ? { n, s: 100 * ((white ? d.white : d.black) + d.draws / 2) / n } : { n: 0, s: null }; };
  function verdictOf(diff, n) {
    if (n < 150 || diff == null) return "Not enough games";
    if (Math.abs(diff) < Math.max(1, 100 / Math.sqrt(n))) return "About average";
    return diff >= 3 ? "Works well" : diff > 0 ? "Slightly better" : diff <= -3 ? "Struggles" : "Slightly worse";
  }
  let ELO = { running: false, msg: "", at: null };
  async function eloRecs(lvl, progress) {
    const games = lastAnalysis ? lastAnalysis.an.games : [];
    const colorN = { w: games.filter((g) => g.color === "w").length, b: games.filter((g) => g.color === "b").length };
    const reach = (color, pre) => games.filter((g) => g.color === color && g.sans.slice(0, pre.length).join(" ") === pre.join(" ")).length;
    const always = games.length ? ["", "e4", "d4"] : ["", "e4", "d4", "e4 e5", "d4 d5"];
    const chosen = DECISIONS.map((d) => ({ d, pre: d[2] ? d[2].split(" ") : [], cnt: reach(d[0], d[2] ? d[2].split(" ") : []) }))
      .filter((x) => always.includes(x.d[2]) || x.cnt >= Math.max(5, 0.04 * (colorN[x.d[0]] || 1)))
      .sort((a, b) => b.cnt - a.cnt).slice(0, 9);
    const out = [];
    let done = 0;
    for (const x of chosen) {
      const [color, title, , options] = x.d, white = color === "w";
      const base = scoreFor(await explorerAt(x.pre, lvl.speed, lvl.grp), white);
      const rows = [];
      for (const [label, cont] of options) {
        const line = x.pre.concat(cont.split(" "));
        let d; try { d = await explorerAt(line, lvl.speed, lvl.grp); } catch (e) { if (e.auth || e.rate || e.net) throw e; continue; }
        const sc = scoreFor(d, white), diff = sc.s != null && base.s != null ? sc.s - base.s : null;
        const mine = games.filter((g) => g.color === color && g.sans.slice(0, line.length).join(" ") === line.join(" "));
        const pf = perf(); mine.forEach((g) => addPerf(pf, g));
        const personal = pf.n >= 8 ? clamp(vsRating(pf) / 5, -3, 3) * Math.min(1, pf.n / 30) : 0;
        const v = verdictOf(diff, sc.n);
        rows.push({ label, line, n: sc.n, s: sc.s, diff, v, rank: (diff == null ? -5 : diff) + personal - (v === "Struggles" || v === "Slightly worse" ? 2 : 0) - (sc.n < 150 ? 10 : 0), mineN: pf.n });
      }
      rows.sort((a, b) => b.rank - a.rank);
      const top = rows[0];
      if (top && top.n >= 150 && top.diff != null && top.diff >= 1) out.push({ color, title, top, rows, cnt: x.cnt, base });
      done++; if (progress) progress(done / chosen.length);
    }
    return out;
  }

  /* ------------------------------------------------------------ recommendations: built straight into Openings */
  const recItems = () => ((state.recs && state.recs.items) || []).filter((x) => byId.get(x.id));
  let RECS_BUSY = false;
  async function refreshRecs(o) {
    o = o || {};
    if (RECS_BUSY) return;
    const lvl = myLevel(), useElo = !!liToken() && !!lvl;
    if (!lastAnalysis && !useElo) { if (!o.quiet) toast("Get your games on My games first, or connect Lichess and enter your rating."); return; }
    if (o.quiet && state.recs && state.recs.sig === recSig() && !o.force) return;
    RECS_BUSY = true; ELO.msg = "Looking at your games..."; renderRecsBusy();
    try {
      await loadOdb();
      const items = [], add = (c, why, src, color, pri) => { if (!c || items.some((x) => x.id === c.id)) return; items.push({ id: c.id, why, src, color: color || c.side, pri: pri || 0, c }); };
      if (lastAnalysis) {
        const { an, rep } = lastAnalysis;
        const mine = repertoireCourse(an, 3);
        if (mine) { mine.rec = true; add(mine, `Your own most-played lines from ${pl(an.games.length, "game")}, so your usual moves become automatic.`, "mine"); }
        for (const [key, color, label] of [["w", "w", "as White"], ["e4", "b", "as Black against 1.e4"], ["d4", "b", "as Black against 1.d4"]]) {
          const top = [...rep.groups[key].entries()].filter(([nm, p]) => p.n >= 5 && !GENERIC.test(nm) && nm !== "Unknown").sort((a, b) => b[1].n - a[1].n)[0];
          if (top) add(courseForFamily(top[0], color), `${top[0]} is your most common opening ${label}: ${top[1].n} games, you score ${Math.round(score(top[1]))}%.`, "games", color, 1);
        }
        const weak = [];
        for (const key of ["w", "e4", "d4"]) for (const [nm, p] of rep.groups[key]) if (p.n >= 8 && vsRating(p) <= -5 && !GENERIC.test(nm) && nm !== "Unknown") weak.push({ nm, p, color: key === "w" ? "w" : "b" });
        weak.sort((a, b) => vsRating(a.p) - vsRating(b.p)).slice(0, 2).forEach((x) => add(courseForFamily(x.nm, x.color), `A weak spot: in ${x.p.n} games of the ${x.nm} you score ${Math.abs(vsRating(x.p)).toFixed(0)} points per 100 games below what your rating predicts.`, "games", x.color, 3));
        const covers = (c, key) => { const cc = byId.get(c.id), ls = cc ? cc.lines.map((L) => L.moves.map((m) => m.san).join(" ")) : (c.raw || []); return ls.some((l) => l === key || l.startsWith(key + " ")); };
        rep.trouble.slice(0, 2).forEach((t) => {
          const sans = t.key.split(" "), hit = odbNameOf(sans);
          if (items.some((x) => x.color === t.color && covers(x.c, t.key))) return;   // already in a picked course
          add(courseForLine(sans, t.color, { name: hit ? hit.name : "Opponent's line" }), `Opponents' ${E.numbered(sans.slice(-1), sans.length - 1)} hurts you: ${Math.round(score(t.p))}% in ${t.p.n} games. This course has the answers.`, "games", t.color, 4);
        });
      }
      ELO.err = ""; let elo = (state.recs && state.recs.elo) || null;
      if (useElo) {
        ELO.msg = `Asking the Lichess opening database how openings score at ${groupLabel(lvl.grp)} (${lvl.speed})...`; renderRecsBusy();
        try {
          const res = await eloRecs(lvl, (p) => { ELO.msg = `Asking the Lichess opening database: ${Math.round(100 * p)}%`; renderRecsBusy(); });
          elo = { lvl, rows: res.map((x) => ({ color: x.color, title: x.title, base: x.base.s, rows: x.rows.map((r) => ({ label: r.label, n: r.n, s: r.s, diff: r.diff, v: r.v })) })) };
          // the clearest wins first, and no more than four: a short list you'll act on beats a long one
          res.slice().sort((a, b) => b.top.diff - a.top.diff).slice(0, 4).forEach((x) => {
            const t = x.top, c = courseForLine(t.line, x.color);
            add(c, `${x.title}: at ${groupLabel(lvl.grp)} on Lichess (${lvl.speed}), ${t.label} scores ${t.s.toFixed(1)}% for ${x.color === "w" ? "White" : "Black"}, ${t.diff >= 0 ? "+" : ""}${t.diff.toFixed(1)} above an average game from that position (${t.n.toLocaleString()} games).`, "rating", x.color, 2);
          });
        } catch (e) { ELO.err = (e && e.message) || "Lichess didn't answer."; }
      }
      // a short list you'll act on: your repertoire, your main openings, then rating picks, weak spots and problem replies
      items.sort((a, b) => a.pri - b.pri); items.length = Math.min(items.length, 8);
      items.forEach((x) => { saveCustom(x.c); if (x.c.raw) finishCourse(x.c.id); delete x.c; delete x.pri; });
      // drop old auto-built courses that never made it into your practice
      const keep = new Set(items.map((x) => x.id));
      state.custom = (state.custom || []).filter((c) => !c.rec || keep.has(c.id) || state.enabled[c.id] || Object.keys(state.cards).some((k) => k.startsWith(c.id + "|")));
      state.recs = { at: Date.now(), items, sig: recSig(), elo: useElo ? elo : null };
      touch(); rebuildCourses();
      if (!o.quiet) toast(items.length ? `${items.length} recommended course${items.length === 1 ? "" : "s"} ready in Openings` : "No recommendations yet: play a few more games.");
    } finally {
      RECS_BUSY = false; ELO.msg = "";
      if (route === "courses" || route === "today") render();
    }
  }
  const recSig = () => (lastAnalysis ? lastAnalysis.an.user + ":" + lastAnalysis.an.games.length : "") + "|" + (liToken() ? "li" : "") + "|" + JSON.stringify(state.settings.myRating || null);
  function renderRecsBusy() { const el = $("#c-recs-st"); if (el) el.textContent = ELO.msg || ""; }

  function courseCard(cc, extra) {
    const c = cc.course, s = courseStats(cc), on = !!state.enabled[c.id];
    const sideTxt = c.lines.some((l) => (l.side || c.side) !== c.side) ? "Both" : c.side === "w" ? "White" : "Black";
    return `<article class="card ${on ? "on" : ""}">
        <header><span class="side s-${sideTxt.toLowerCase()}">${sideTxt}</span><span class="lvl">${esc(c.level)}</span></header>
        <h3><a href="#course-${esc(c.id)}">${esc(c.name)}</a></h3>
        ${extra || `<p>${esc(c.blurb)}</p>`}
        <div class="prog"><span class="bar"><i style="width:${(100 * s.learned / Math.max(1, s.total)).toFixed(1)}%"></i><i class="b2" style="width:${(100 * s.learning / Math.max(1, s.total)).toFixed(1)}%"></i></span><small>${s.learned} learned, ${s.learning} learning, ${s.fresh} new - ${c.lines.length} line${c.lines.length === 1 ? "" : "s"}</small></div>
        <footer><button class="btn ${on ? "ghost" : ""} sm" data-act="toggle" data-c="${esc(c.id)}">${on ? "In daily practice" : "Add to daily practice"}</button><a class="btn ghost sm" href="#course-${esc(c.id)}">Open</a></footer>
      </article>`;
  }
  const SRC_LABEL = { mine: "Your repertoire", games: "From your games", rating: "At your rating" };
  let SEARCH_HITS = [];
  function renderSearch() {
    const box = $("#c-results"), q = cSearch.trim();
    box.hidden = !q; $("#c-home").hidden = !!q;
    if (!q) return;
    const n = normName(q), words = n.split(" ");
    // every word must appear somewhere; a match in the course name counts most, then line names, tags, the blurb
    const built = COURSES.map((cc, i) => {
      const c = cc.course, nm = normName(c.name), ln = normName(c.lines.map((l) => l.name).join(" ")), tg = normName(c.tags.join(" ")), bl = normName(c.blurb || "");
      if (!words.every((w) => (nm + " " + ln + " " + tg + " " + bl).includes(w))) return null;
      const sc = words.reduce((a, w) => a + (nm.includes(w) ? 4 : ln.includes(w) ? 2 : tg.includes(w) ? 1.5 : 1), 0) + (nm.startsWith(words[0]) ? 1 : 0);
      return { cc, sc, i };
    }).filter(Boolean).sort((a, b) => b.sc - a.sc || a.i - b.i).slice(0, 6).map((x) => x.cc);
    SEARCH_HITS = ODB.list ? odbSearch(q, 8) : [];
    const rowDb = (h, i) => {
      const side = h.typed ? parityOf(h.sans) : sideOf(h.name, h.sans), id = dbIdFor(h, side), have = byId.get(id), other = side === "w" ? "b" : "w";
      return `<li><div><b>${esc(h.name)}</b>${h.eco ? ` <small style="display:inline">${esc(h.eco)}</small>` : ""}<small>${esc(E.numbered(h.sans.slice(0, 12)))}${h.sans.length > 12 ? " ..." : ""}</small></div>
        <div class="row" style="margin:0;justify-content:flex-end">${have ? `<a class="btn ghost sm" href="#course-${esc(id)}">Open course</a>` : `<button class="btn ${i === 0 && !built.length ? "" : "ghost "}sm" data-act="db-build" data-i="${i}">Build for ${side === "w" ? "White" : "Black"}</button>`}<button class="lnk small" data-act="db-build" data-i="${i}" data-s="${other}">or ${other === "w" ? "White" : "Black"}: play against it</button></div></li>`;
    };
    box.innerHTML = `${built.length ? `<h3>Ready-made courses</h3><ul class="res-list">${built.map((cc) => `<li><div><a href="#course-${esc(cc.course.id)}"><b>${esc(cc.course.name)}</b></a><small>${esc(cc.course.side === "w" ? "White" : "Black")} - ${cc.lines.length} lines - ${esc(cc.course.blurb.slice(0, 110))}${cc.course.blurb.length > 110 ? "..." : ""}</small></div><a class="btn ghost sm" href="#course-${esc(cc.course.id)}">Open</a></li>`).join("")}</ul>` : ""}
      <h3 style="margin-top:${built.length ? 18 : 0}px">${built.length ? "Or build one from" : "Build a course from"} the Lichess opening database</h3>
      ${!ODB.list ? `<p class="small">Loading the opening database...</p>` : SEARCH_HITS.length ? `<p class="small">One click builds a full course: one move for you in every position and the opponent's main replies, as named theory. ${ODB.full ? `${ODB.list.length.toLocaleString()} named openings.` : "Only the small built-in list is available here (the full database couldn't be reached)."} Press Enter to build the top match.</p><ul class="res-list">${SEARCH_HITS.map(rowDb).join("")}</ul>` : `<p class="empty">No opening called "${esc(q)}". Try fewer words, another spelling, or type the moves (for example <b>e4 e5 f4</b>).</p>`}`;
  }

  let cFilter = "all", cSearch = "";
  /* ------------------------------------------------------------ gambits: how each scores at each rating, and a course for each */
  // Lichess explorer answers for the position before the gambit move, with the moves list (the gambit move is one of them)
  async function explorerMoves(sans, speed, grp) {
    const p = new URLSearchParams({ variant: "standard", fen: E.START_FEN, moves: "40", topGames: "0", recentGames: "0", speeds: LI_SPEED[speed] || "blitz", ratings: String(grp) });
    if (sans.length) p.set("play", toUcis(sans).join(","));
    const url = "https://explorer.lichess.ovh/lichess?" + p.toString(), key = "lixm:" + url;
    const c = await IDB.get(key); if (c && Date.now() - c.at < 7 * 86400000) return c.d;
    let r;
    try { r = await fetch(url, { headers: { Authorization: "Bearer " + liToken(), Accept: "application/json" } }); }
    catch (e) { const e2 = new Error("Couldn't reach the Lichess opening explorer from this page."); e2.net = true; throw e2; }
    if (r.status === 401) { const e = new Error("Lichess says the token is no longer valid. Connect again in Settings."); e.auth = true; throw e; }
    if (r.status === 429) { const e = new Error("Lichess asks us to slow down."); e.rate = true; throw e; }
    if (!r.ok) throw new Error("Lichess explorer: HTTP " + r.status);
    const j = await r.json();
    const d = { white: j.white || 0, draws: j.draws || 0, black: j.black || 0, moves: (j.moves || []).map((m) => ({ san: m.san, white: m.white || 0, draws: m.draws || 0, black: m.black || 0 })) };
    IDB.set(key, { at: Date.now(), d });
    return d;
  }
  const GB_GROUPS = [1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500];
  // a Lichess rating band as Chess.com ratings for this speed (the app's usual conversion, run backwards)
  function gbBandLabel(grp, speed) {
    const back = (L) => Math.round((speed === "rapid" ? (L - 990) / 0.55 : (L - 770) / 0.65) / 50) * 50;
    const i = GB_GROUPS.indexOf(grp), lo = back(grp), hi = i < GB_GROUPS.length - 1 ? back(GB_GROUPS[i + 1]) : null;
    return i === 0 ? `under ${hi}` : hi == null ? `${lo}+` : `${lo}-${hi}`;
  }
  const gbSound = (g) => { const v = (g.side === "w" ? 1 : -1) * (g.ev || 0) / 100; return { v, t: v > -0.35 ? "Sound" : v > -0.75 ? "Playable" : v > -1.25 ? "Risky" : "Unsound" }; };
  let GB = { side: "all", speed: null, data: {}, busy: false, err: "", prog: 0, wait: false };
  const gbCell = (g, speed, grp) => ((GB.data[speed] || {})[g.id] || {})[grp] || null;
  // fill the table: one explorer call per gambit and rating band (cached for a week)
  async function gbLoad(speed) {
    if (GB.busy || !liToken()) return;
    GB.busy = true; GB.err = ""; GB.prog = 0;
    const todo = [];
    (window.GAMBITS || []).forEach((g) => GB_GROUPS.forEach((grp) => { if (!gbCell(g, speed, grp)) todo.push([g, grp]); }));
    let done = 0;
    for (const [g, grp] of todo) {
      if (route !== "gambits" || GB.speed !== speed) break;            // carries on when you come back
      const key = g.moves.split(" "), before = key.slice(0, -1), last = key[key.length - 1].replace(/[+#]/g, "");
      let d = null;
      for (let tries = 0; tries < 4 && !d; tries++) {
        try { d = await explorerMoves(before, speed, grp); }
        catch (e) {
          if (e.rate) { GB.wait = true; renderGambits(); await new Promise((r) => setTimeout(r, 61000)); GB.wait = false; continue; }
          GB.err = e.message; GB.busy = false; renderGambits(); return;
        }
      }
      if (d) {
        const mv = d.moves.find((m) => m.san.replace(/[+#]/g, "") === last) || { white: 0, draws: 0, black: 0 };
        const white = g.side === "w", n = mv.white + mv.draws + mv.black;
        const rest = { white: d.white - mv.white, draws: d.draws - mv.draws, black: d.black - mv.black }, nb = rest.white + rest.draws + rest.black;
        const sc = (x, k) => (k ? 100 * ((white ? x.white : x.black) + x.draws / 2) / k : null);
        const cell = { n, s: sc(mv, n), base: sc(rest, nb), nb };
        cell.diff = cell.s != null && cell.base != null ? cell.s - cell.base : null;
        const sp = GB.data[speed] || (GB.data[speed] = {}); (sp[g.id] || (sp[g.id] = {}))[grp] = cell;
      }
      done++; GB.prog = done / todo.length;
      if (done % 4 === 0 || done === todo.length) renderGambits();
    }
    GB.busy = false; renderGambits();
  }
  // a cell's colour: how much better (blue) or worse (red) the gambit scores than the other moves from the same position
  function gbTint(c) {
    if (!c || c.n < 100 || c.diff == null || Math.abs(c.diff) < 1) return "";
    const d = clamp(c.diff, -12, 12), a = Math.round(Math.min(72, 10 + Math.abs(d) * 5.2));
    return `background:color-mix(in srgb,${d > 0 ? "var(--div-pos)" : "var(--div-neg)"} ${a}%,var(--panel))`;
  }
  const gbSigned = (x, dp) => { const r = Math.abs(x).toFixed(dp || 0); return +r === 0 ? "0" : `${x > 0 ? "+" : "−"}${r}`; };
  function renderGambits() {
    if (route !== "gambits") return;
    const ALL = window.GAMBITS || [], G = ALL.filter((g) => GB.side === "all" || g.side === GB.side);
    const lvl = myLevel(), li = liToken();
    const speed = GB.speed || (lvl && lvl.speed === "rapid" ? "rapid" : "blitz");
    GB.speed = speed;
    const youGrp = lvl && lvl.lr ? Math.max(...GB_GROUPS.filter((g) => g <= lvl.lr).concat([1000])) : null;
    $$("#gb-side button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === GB.side));
    $("#gb-speed").value = speed;
    const asCc = lvl ? (lvl.site === "chesscom" && lvl.speed === speed ? lvl.r : Math.round((speed === "rapid" ? (lvl.lr - 990) / 0.55 : (lvl.lr - 770) / 0.65) / 10) * 10) : null;
    $("#gb-you").innerHTML = lvl ? `Your level: about Chess.com ${asCc} in ${esc(speed)}${lvl.site === "chesscom" && lvl.speed === speed ? "" : ` (from your ${lvl.site === "chesscom" ? "Chess.com" : "Lichess"} ${esc(lvl.speed)} rating ${lvl.r})`}. Your column is marked.`
      : `<label for="gb-rating">Your Chess.com rating</label> <input type="number" id="gb-rating" min="100" max="3200" step="10" style="width:6.5em"> <button class="btn ghost sm" data-act="gb-rating">Save</button> <span class="small">to mark your column and pick gambits for your level.</span>`;
    // the table
    const box = $("#gb-table");
    if (!li) box.innerHTML = `<p class="small">How each gambit scores at each rating comes from the Lichess opening database. <a href="#prefs">Connect Lichess in Settings</a> (free, nothing is posted) and the table fills in here. The courses below work without it.</p>`;
    else {
      if (!GB.busy && !GB.err && ALL.some((g) => GB_GROUPS.some((grp) => !gbCell(g, speed, grp)))) setTimeout(() => gbLoad(speed), 0);
      const k = youGrp || 1400;
      const rank = (g) => { const c = gbCell(g, speed, k); return c && c.n >= 100 && c.diff != null ? c.diff : -99; };
      const rows = G.slice().sort((a, b) => (a.side !== b.side ? (a.side === "w" ? -1 : 1) : rank(b) - rank(a)));
      const any = rows.some((g) => GB_GROUPS.some((grp) => gbCell(g, speed, grp)));
      const head = `<tr><th scope="col">Gambit</th>${GB_GROUPS.map((grp) => `<th scope="col"${grp === youGrp ? ` class="gb-you"` : ""}>${gbBandLabel(grp, speed)}${grp === youGrp ? "<small>you</small>" : ""}</th>`).join("")}</tr>`;
      const body = rows.map((g) => `<tr><th scope="row"><a href="#course-gb-${esc(g.id)}">${esc(g.name)}</a><small>${g.side === "w" ? "White" : "Black"}</small></th>${GB_GROUPS.map((grp) => {
        const c = gbCell(g, speed, grp), you = grp === youGrp ? "gb-you" : "";
        if (!c) return `<td class="na ${you}"></td>`;
        if (c.n < 100) return `<td class="na ${you}" title="${esc(`${g.name}: only ${c.n} games at Chess.com ${gbBandLabel(grp, speed)}`)}">·</td>`;
        const t = `${g.name}, Chess.com ${gbBandLabel(grp, speed)} ${speed}: ${g.side === "w" ? "White" : "Black"} scores ${c.s.toFixed(0)}% in ${c.n.toLocaleString()} games. The other moves from the same position score ${c.base == null ? "?" : c.base.toFixed(0) + "%"} (${gbSigned(c.diff, 1)}).`;
        return `<td class="${you}" style="${gbTint(c)}" title="${esc(t)}"><b>${c.s.toFixed(0)}</b><small>${gbSigned(c.diff)}</small></td>`;
      }).join("")}</tr>`).join("");
      box.innerHTML = (GB.busy ? `<p class="small">${GB.wait ? "Lichess asked us to slow down; carrying on in a minute." : `Loading from the Lichess opening database: ${Math.round(GB.prog * 100)}%. It's saved for a week after this.`}</p><progress max="1" value="${GB.prog.toFixed(3)}"></progress>` : "")
        + (GB.err ? `<p class="small" style="color:var(--no)">${esc(GB.err)} <button class="btn ghost sm" data-act="gb-retry">Try again</button></p>` : "")
        + (any ? `<div class="gb-wrap"><table class="gb-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>
          <p class="small">Columns are Chess.com ${esc(speed)} ratings (converted from the Lichess bands the games come from). Big number: the gambit side's score in %. Small number and colour: how many points per 100 games the gambit scores better (blue) or worse (red) than the other moves from the same position. A dot means under 100 games.</p>` : "");
    }
    // the best picks for you
    const pick = (side) => (youGrp && li ? ALL.filter((g) => g.side === side).map((g) => ({ g, c: gbCell(g, speed, youGrp) })).filter((x) => x.c && x.c.n >= 200 && x.c.diff != null && x.c.diff > 0).sort((a, b) => b.c.diff - a.c.diff).slice(0, 3) : []);
    const pw = pick("w"), pb = pick("b");
    $("#gb-best").hidden = !(pw.length || pb.length);
    if (pw.length || pb.length) {
      const item = (x) => `<li><a href="#course-gb-${esc(x.g.id)}">${esc(x.g.name)}</a> <span class="small">${x.c.s.toFixed(0)}%, ${gbSigned(x.c.diff, 1)} vs other moves, ${x.c.n.toLocaleString()} games</span></li>`;
      $("#gb-best").innerHTML = `<h3>Best at your rating</h3><p class="small">Chess.com ${esc(gbBandLabel(youGrp, speed))}, ${esc(speed)}: the gambits that beat the alternatives by the most.</p><div class="cols">${pw.length ? `<div><h4>As White</h4><ol class="gb-pick">${pw.map(item).join("")}</ol></div>` : ""}${pb.length ? `<div><h4>As Black</h4><ol class="gb-pick">${pb.map(item).join("")}</ol></div>` : ""}</div>`;
    }
    // a course for every gambit, like the Openings section
    $("#gb-list").innerHTML = G.map((g) => {
      const cc = byId.get("gb-" + g.id); if (!cc) return "";
      const sd = gbSound(g);
      const best = GB_GROUPS.map((grp) => ({ grp, c: gbCell(g, speed, grp) })).filter((x) => x.c && x.c.n >= 200 && x.c.diff != null).sort((a, b) => b.c.diff - a.c.diff)[0];
      const extra = `<p class="mv">${esc(E.numbered(g.moves.split(" ")))}</p><p>${esc(g.idea)}</p>
        <p class="gb-tags"><span class="gb-snd s-${sd.t.toLowerCase()}" title="Stockfish 18 at depth 22, just after the gambit move, from the gambit side's point of view">Stockfish: ${sd.t} (${gbSigned(sd.v, 1)})</span>${best ? `<span class="badge">Best at Chess.com ${esc(gbBandLabel(best.grp, speed))}</span>` : ""}</p>`;
      return courseCard(cc, extra);
    }).join("");
  }

  function renderCourses() {
    if (!ODB.list || !ODB.full) loadOdb().then(() => { if (route === "courses" && cSearch.trim()) renderSearch(); });
    renderSearch();
    if (cSearch.trim()) return;
    // your daily practice
    const en = enabledCourses(), due = dueIds().length, fresh = Math.min(newLeft(), newIds(null, 999).length);
    $("#c-mine").innerHTML = `<div class="head-row"><h3 style="margin:0">Your daily practice</h3>${en.length ? `<button class="btn sm" data-act="daily" ${due + fresh ? "" : "disabled"}>${due + fresh ? `Practise now (${due + fresh})` : "All done today"}</button>` : ""}</div>` +
      (en.length ? `<ul class="mine-list">${en.map((cc) => { const s = courseStats(cc); return `<li><a href="#course-${esc(cc.course.id)}">${esc(cc.course.name)}</a><span class="bar"><i style="width:${(100 * (s.learned + s.learning * 0.4) / Math.max(1, s.total)).toFixed(1)}%"></i></span><small>${s.learned + s.learning}/${s.total}${s.due ? ` - ${s.due} due` : ""}</small></li>`; }).join("")}</ul><p class="small">Moves come back just before you'd forget them. Remove a course from its page.</p>`
        : `<p class="small" style="margin-bottom:0">Nothing yet. Add a course below (one for White and one for Black is a good start), or search any opening above and a course is built for you.</p>`);
    // recommended
    const recs = recItems(), lvl = myLevel(), li = liToken();
    let rh = `<div class="head-row"><h3 style="margin:0">Recommended for you</h3>${lastAnalysis || (li && lvl) ? `<button class="btn ghost sm" data-act="recs-refresh" ${RECS_BUSY ? "disabled" : ""}>${recs.length ? "Refresh" : "Find openings for me"}</button>` : ""}</div><p class="small" id="c-recs-st" aria-live="polite">${esc(ELO.msg || "")}</p>`;
    if (recs.length) rh += `<div class="rec">${recs.map((x) => courseCard(byId.get(x.id), `<p><span class="badge">${esc(SRC_LABEL[x.src] || "For you")}</span></p><p class="why">${esc(x.why)}</p>`)).join("")}</div>`;
    else if (!lastAnalysis) rh += `<p class="small">Get your games on <a href="#games">My games</a> and courses that fit them are built here automatically: your own repertoire, your most-played openings and the lines that cost you points.</p>`;
    else if (!RECS_BUSY) rh += `<p class="small">Press "Find openings for me" to build courses from your games.</p>`;
    if (ELO.err) rh += `<p class="small" style="color:var(--no)">${esc(ELO.err)}</p>`;
    if (!li) rh += `<p class="small">For picks based on how each opening scores at your rating, <a href="#prefs">connect Lichess in Settings</a> (free, nothing is posted).</p>`;
    else if (!lvl) rh += `<div class="row" style="align-items:center"><label class="small" for="c-rating">Your rating</label><input type="number" id="c-rating" min="400" max="3200" step="10" style="width:7em" value="${esc((state.settings.myRating || {}).r || "")}"><select id="c-rspeed">${["blitz", "rapid", "classical", "bullet", "daily"].map((s) => `<option ${((state.settings.myRating || {}).speed || "blitz") === s ? "selected" : ""}>${s}</option>`).join("")}</select><select id="c-rsite"><option value="lichess">on Lichess</option><option value="chesscom" ${(state.settings.myRating || {}).site === "chesscom" ? "selected" : ""}>on Chess.com</option></select><button class="btn sm" data-act="rating-go">Recommend</button></div>`;
    const elo = state.recs && state.recs.elo;
    if (li && lvl && elo && elo.rows.length) rh += `<details><summary class="small">How each choice scores at your level (Lichess ${esc(groupLabel(elo.lvl.grp))}, ${esc(elo.lvl.speed)}${elo.lvl.site === "chesscom" ? `; your Chess.com ${elo.lvl.r} is about ${elo.lvl.lr} on Lichess` : ""})</summary>${elo.rows.map((x) => `<h4>${esc(x.title)} <small class="small">(you are ${x.color === "w" ? "White" : "Black"}; an average game from here scores ${x.base != null ? x.base.toFixed(1) : "-"}%)</small></h4><div class="scroll"><table class="stack"><thead><tr><th>Move</th><th>Games</th><th>Score</th><th>vs average</th><th>Verdict</th></tr></thead><tbody>${x.rows.map((r, i) => `<tr><td>${i === 0 ? "<b>" : ""}${esc(r.label)}${i === 0 ? "</b>" : ""}</td><td>${r.n.toLocaleString()}</td><td>${r.s != null ? r.s.toFixed(1) : "-"}</td><td class="${r.diff > 0.9 ? "pos" : r.diff < -0.9 ? "neg" : ""}">${r.diff != null ? (r.diff >= 0 ? "+" : "") + r.diff.toFixed(1) : "-"}</td><td>${esc(r.v)}</td></tr>`).join("")}</tbody></table></div>`).join("")}</details>`;
    $("#c-recs").innerHTML = rh;
    // all courses
    const list = COURSES.filter((cc) => {
      const c = cc.course;
      if (cFilter === "w") return c.side === "w";
      if (cFilter === "b") return c.side === "b";
      if (cFilter === "pack") return c.kind === "pack" && !c.custom;
      if (cFilter === "mine") return !!c.custom;
      if (c.gambit) return false;
      return !c.rec || state.enabled[c.id];
    });
    $$("#c-filter button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === cFilter));
    $("#c-list").innerHTML = list.map((cc) => courseCard(cc)).join("") || `<p class="empty">${cFilter === "mine" ? "Courses you build or that are built for you show up here." : "No course matches."}</p>`;
    const o = ootd();
    $("#t-ootd").innerHTML = `<h3>Opening of the day</h3><p><b>${esc(o.cc.course.name)}: ${esc(o.L.name)}</b></p><p class="mv">${esc(E.numbered(o.L.moves.map((m) => m.san)))}</p><button class="btn ghost" data-act="study" data-c="${esc(o.cc.course.id)}" data-l="${o.L.idx}">Study this line</button>`;
    const qd = state.quiz[dayKey(TODAY())];
    $("#t-quiz").textContent = qd && qd.done ? `Today's quiz: ${qd.score}/5. New questions tomorrow.` : "Five positions from famous openings. Can you name them?";
  }

  let studyPos = { c: null, l: 0, ply: 0 }, studyAnim = false;
  function studyStep(L, np) {
    studyEx = null;
    if (np === studyPos.ply + 1) { const b = new E.Board(); for (let i = 0; i < studyPos.ply; i++) b.push(b.parse(L.moves[i].san)); moveSound(b, b.parse(L.moves[studyPos.ply].san)); studyAnim = true; }
    studyPos.ply = np; renderCourse();
  }
  function renderCourse() {
    const id = route.slice(7), cc = byId.get(id);
    $("#co-missing").hidden = !!cc; $("#co-body").hidden = !cc;
    if (!cc) return;
    const c = cc.course, s = courseStats(cc), on = !!state.enabled[c.id];
    if (studyPos.c !== id) studyPos = { c: id, l: 0, ply: Math.min(cc.lines[0].moves.length, cc.lines[0].start || 0) };
    // a database course can be re-finished while it's open: keep the place valid
    if (studyPos.l >= cc.lines.length) { studyPos.l = 0; studyEx = null; }
    const L = cc.lines[studyPos.l];
    if (studyPos.ply > L.moves.length) studyPos.ply = L.moves.length;
    $("#co-head").innerHTML = `<p class="crumb">${c.gambit ? `<a href="#gambits">Gambits</a>` : `<a href="#courses">Openings</a>`}</p><h2>${esc(c.name)}</h2><p>${esc(c.blurb)}</p>
      <div class="row"><button class="btn" data-act="course-practice" data-c="${esc(id)}">${s.due ? `Review ${s.due} due` : "Learn new moves"}</button>
      <button class="btn ghost" data-act="toggle" data-c="${esc(id)}">${on ? "Remove from daily practice" : "Add to daily practice"}</button>
      ${c.custom ? `<button class="btn ghost danger" data-act="del-custom" data-c="${esc(id)}">Delete this course</button>` : ""}</div>
      <p class="small">${s.learned} learned, ${s.learning} learning, ${s.fresh} new out of ${s.total} moves to know.</p><p class="small" id="co-fin" aria-live="polite" hidden></p>`;
    paintFin(id);
    $("#co-lines").innerHTML = cc.lines.map((x, i) => `<li><button class="ln ${i === studyPos.l ? "cur" : ""}" data-act="pick-line" data-l="${i}"><b>${esc(x.name)}</b><small>${x.side === "w" ? "White" : "Black"} - ${Math.ceil(x.moves.length / 2)} moves</small></button></li>`).join("");
    const b = new E.Board(); let last = null;
    for (let i = 0; i < studyPos.ply; i++) { const m = b.parse(L.moves[i].san); last = [m[0], m[1]]; b.push(m); }
    CB.interactive = true;
    if (studyEx) { CB.set(studyEx.board.copy(), L.side, studyEx.last, { anim: studyEx.anim }); studyEx.anim = false; }
    else CB.set(b, L.side, last, { anim: studyAnim });
    studyAnim = false;
    assist("study", studyEx ? studyEx.board : b, { ply: studyEx ? studyEx.base + studyEx.sans.length : studyPos.ply, orient: L.side });
    $("#co-title").textContent = L.name;
    $("#co-moves").innerHTML = L.moves.map((m, i) => `${i % 2 === 0 ? `<span class="mvp"><span class="num">${i / 2 + 1}.</span>` : ""}<button class="mv ${i === studyPos.ply - 1 ? "cur" : ""} ${(i % 2 === 0) === (L.side === "w") && i >= L.start ? "mine" : ""}" data-act="jump" data-p="${i + 1}">${esc(m.san)}</button>${i % 2 === 0 ? "</span>" : ""}`).join(" ");
    const cm = studyPos.ply > 0 ? L.moves[studyPos.ply - 1].comment : "";
    $("#co-comment").textContent = studyPos.ply === 0 ? (L.start ? `Starts after ${E.numbered(L.moves.slice(0, L.start).map((m) => m.san))}. Use the arrows to step through.` : "Use the arrows (or your arrow keys) to step through the line.") : (cm || "");
    $("#co-step").textContent = `${studyPos.ply}/${L.moves.length}`;
    if (studyEx) {
      const nextMv = studyEx.base < L.moves.length ? L.moves[studyEx.base].san : "";
      $("#co-comment").innerHTML = `<b>Your own line:</b> ${esc(E.numbered(studyEx.sans, studyEx.base))}${nextMv ? `. The course plays <b>${esc(E.numbered([nextMv], studyEx.base))}</b> here.` : "."}
        <span class="row"><button class="btn sm" data-act="co-ex-back">Back to the line</button><button class="btn ghost sm" data-act="co-ex-analyse">Check it on the analysis board</button></span>`;
    }
  }

  function renderPractice() {
    const box = $("#p-side");
    if (!S) {
      $("#p-title").textContent = "Practice";
      BV.interactive = false; BV.set(new E.Board(), "w", null, {});
      box.innerHTML = `<h3>No practice running</h3><p>Start today's practice to drill your courses, or open the analysis board to move pieces freely and play the computer.</p><div class="row"><button class="btn" data-act="daily">Start today's practice</button><a class="btn ghost" href="#analysis">Analysis board and play</a></div>`;
      return;
    }
    $("#p-title").textContent = S.title;
    if (S.finished) {
      const pct = S.done ? Math.round(100 * S.ok / S.done) : 0;
      box.innerHTML = S.kind === "line"
        ? `<h3>Line complete</h3><p class="big">${S.ok}/${S.done}</p><p>${S.mistakes.length ? "To review: " + esc(S.mistakes.join(", ")) : "Perfect run!"}</p><div class="row"><button class="btn" data-act="line-again">Drill again</button><a class="btn ghost" href="#course-${esc(S.cc.course.id)}">Back to course</a></div>`
        : `<h3>Session complete</h3><p class="big">${S.ok}/${S.done}</p><p>${pct}% correct first time or after one slip. ${dueIds().length ? dueIds().length + " still due." : "Nothing else due today."}</p><p class="small">Due tomorrow: ${forecast(1)[1]}</p><div class="row">${dueIds().length || newIds(null, newLeft()).length ? `<button class="btn" data-act="daily">Keep going</button>` : newIds(null, 5).length ? `<button class="btn" data-act="more-new">Learn 5 more new moves</button>` : ""}<a class="btn ghost" href="#today">Back to Home</a></div>`;
      renderTop();
      return;
    }
    if (S.kind === "line") {
      const L = S.L, moveTxt = E.numbered(L.moves.slice(0, S.ply).map((m) => m.san));
      box.innerHTML = `<p class="ctx">${L.side === "w" ? "You are White" : "You are Black"} - move ${Math.floor(S.ply / 2) + 1}</p>
        <p class="mv">${esc(moveTxt) || "Starting position"}</p><div id="fb" class="fb ${S.fb ? esc(S.fb.kind) : ""}">${S.fb ? fbHtml(S.fb) : `<p>${BV.interactive ? "Your move." : "Watch the opponent's move..."}</p>`}</div>
        <div class="row"><button class="btn ghost" data-act="line-show">Show move</button><a class="btn ghost" href="#course-${esc(S.cc.course.id)}">Stop</a></div>`;
      return;
    }
    const ci = S.current;
    const ctx = `${ci.cc.course.name}${ci.cc.course.kind === "pack" ? " - " + ci.L.name : ""}`;
    const remaining = S.queue.length - S.i + S.retry.length;
    box.innerHTML = `<p class="ctx">${esc(ctx)}</p>
      <p class="who">${ci.side === "w" ? "White" : "Black"} to play${S.mode === "learn" ? ` <span class="tag-new">new move</span>` : ""}</p>
      <p class="mv">${ci.before.length > 16 ? "... " + esc(E.numbered(ci.before.slice(-8).map((m) => m.san), ci.before.length - 8)) : esc(E.numbered(ci.before.map((m) => m.san))) || "Starting position"}</p>
      ${ci.prev && ci.prev.comment ? `<p class="prevc">${esc(ci.prev.comment)}</p>` : ""}
      <div id="fb" class="fb ${S.fb ? esc(S.fb.kind) : ""}">${S.fb ? fbHtml(S.fb) : `<p>${S.mode === "learn" ? "New move: play the arrow to learn it." : ci.cc.course.quizFirst ? "Find the best move. You missed it in your game." : "Find the move from your repertoire."}</p>${S.mode === "learn" && ci.move.comment ? `<p class="why">${esc(ci.move.comment)}</p>` : ""}`}</div>
      <div class="row tools"><button class="btn ghost" data-act="hint" ${S.mode === "learn" ? "hidden" : ""}>Hint</button><button class="btn ghost" data-act="show" ${S.mode === "learn" ? "hidden" : ""}>Show answer</button>
      <button class="btn ghost" id="explain" data-act="explain" ${SAMPLE ? "" : "hidden"}>Explain this move</button><button class="btn" id="next" data-act="next" hidden>Next</button></div>
      <p id="coach-out" class="coach" hidden></p>
      <p class="small">${S.done} answered - ${remaining} to go - ${dayRec().done}/${state.settings.goal} today</p>`;
  }

  function forecast(days) { const t = TODAY(), out = new Array(days + 1).fill(0); for (const id in state.cards) { const d = state.cards[id].d - t; if (d >= 0 && d <= days) out[d]++; else if (d < 0) out[0]++; } return out; }

  function renderProgress() {
    let learned = 0, learning = 0;
    for (const id in state.cards) { if (!byId.get(id.split("|")[0])) continue; if (isLearned(state.cards[id])) learned++; else learning++; }
    const total = COURSES.reduce((a, cc) => a + cc.order.length, 0);
    const last30 = []; const t = TODAY();
    for (let n = t - 29; n <= t; n++) last30.push({ n, ...(state.days[dayKey(n)] || { done: 0, ok: 0 }) });
    const week = last30.slice(-7), wd = week.reduce((a, d) => a + d.done, 0), wo = week.reduce((a, d) => a + d.ok, 0);
    $("#g-kpi").innerHTML = `<div><b>${learned}</b><span>moves learned (remembered 3+ weeks)</span></div><div><b>${learning}</b><span>in progress</span></div><div><b>${streak()}</b><span>day streak</span></div><div><b>${wd ? Math.round(100 * wo / wd) : 0}%</b><span>accuracy, last 7 days</span></div>`;
    const max = Math.max(5, ...last30.map((d) => d.done));
    $("#g-bars").innerHTML = last30.map((d) => `<span title="${fmtDay(d.n)}: ${d.done} moves, ${d.ok} correct"><i style="height:${(100 * d.done / max).toFixed(1)}%"><i class="ok" style="height:${d.done ? (100 * d.ok / d.done).toFixed(1) : 0}%"></i></i></span>`).join("");
    $("#g-bars-cap").textContent = `Moves practised per day, last 30 days (darker part = correct). Busiest day: ${max} moves.`;
    const fc = forecast(7), fmax = Math.max(1, ...fc);
    $("#g-fc").innerHTML = fc.map((v, i) => `<li><span>${i === 0 ? "Today" : i === 1 ? "Tomorrow" : fmtDay(t + i)}</span><span class="bar"><i style="width:${(100 * v / fmax).toFixed(1)}%"></i></span><b>${v}</b></li>`).join("");
    $("#g-courses").innerHTML = COURSES.filter((cc) => cc.order.some((id) => state.cards[id])).map((cc) => { const s = courseStats(cc); return `<li><a href="#course-${esc(cc.course.id)}">${esc(cc.course.name)}</a><span class="bar"><i style="width:${(100 * s.learned / Math.max(1, s.total)).toFixed(1)}%"></i><i class="b2" style="width:${(100 * s.learning / Math.max(1, s.total)).toFixed(1)}%"></i></span><small title="${s.total} moves in this course">${s.learned} learned, ${s.learning} learning</small></li>`; }).join("") || `<li class="empty">Start a course and your progress shows here.</li>`;
    const tough = Object.entries(state.cards).filter(([id, s]) => s.l > 0 && cardInfo(id)).sort((a, b) => b[1].l - a[1].l || a[1].e - b[1].e).slice(0, 8);
    $("#g-tough").innerHTML = tough.length ? tough.map(([id, s]) => { const ci = cardInfo(id); return `<li><b>${esc(E.numbered([ci.move.san], ci.ply))}</b> after ${esc(E.numbered(ci.before.slice(-4).map((m) => m.san), Math.max(0, ci.ply - 4))) || "the start"} <small>${esc(ci.cc.course.name)} - missed ${s.l}x</small></li>`; }).join("") : `<li class="empty">No trouble spots yet.</li>`;
    $("#g-tough-btn").hidden = !tough.length;
    $("#g-total").textContent = `${learned + learning} of ${total} moves across all courses started.`;
  }

  function renderPrefs() {
    const st = state.settings;
    $("#s-goal").value = st.goal; $("#s-new").value = st.newPerDay; $("#s-auto").checked = st.autoNext; $("#s-coords").checked = st.coords; $("#s-sound").checked = st.sound !== false; $("#s-motion").checked = st.motion !== false; $("#s-vol").value = st.vol != null ? st.vol : 0.8; $("#s-vol").disabled = st.sound === false;
    $$("#s-theme button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.t === st.theme));
    $$("#s-ui button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.t === (st.ui || "forest")));
    $$("#s-mode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === (st.mode || "auto")));
    renderEngPrefs(); renderLiPrefs();
    $("#s-store").textContent = store.mode === "account" ? "Your progress is saved to your Claude account, so it follows you between devices." : "Your progress is saved in this browser only. Use backups to move it.";
  }

  let quiz = null;
  function renderQuiz() {
    if (!quiz) { quiz = { qs: quizSet(), i: 0, score: 0, answered: false }; }
    const q = quiz.qs[quiz.i];
    if (!q) {
      const k = dayKey(TODAY());
      if (!quiz.saved) { quiz.saved = true; const prev = state.quiz[k]; state.quiz[k] = { done: true, score: Math.max(quiz.score, prev && prev.score || 0) }; touch(); }
      $("#q-area").innerHTML = `<h3>Quiz done</h3><p class="big">${quiz.score}/5</p><p>New positions tomorrow. Study any line you missed from its course.</p><div class="row"><button class="btn" data-act="quiz-again">Try again</button><a class="btn ghost" href="#today">Back to Home</a></div>`;
      QB.set(new E.Board(), "w", null, {});
      return;
    }
    const b = new E.Board(); let last = null;
    q.moves.forEach((mv) => { const m = b.parse(mv.san); last = [m[0], m[1]]; b.push(m); });
    QB.interactive = false; QB.set(b, q.side, last, {});
    $("#q-area").innerHTML = `<p class="ctx">Question ${quiz.i + 1} of ${quiz.qs.length} - score ${quiz.score}</p><p class="mv">${esc(E.numbered(q.moves.map((m) => m.san)))}</p><p>Which opening is this?</p>
      <div class="opts">${q.opts.map((o) => `<button class="btn ghost opt" data-act="quiz-pick" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div><p id="q-fb" class="small"></p>`;
  }

  let GT = "overview";
  function renderGames() {
    renderGmSite();
    const r = lastAnalysis, has = !!r || REV.list.length > 0 || !!state.profile;
    $("#gm-an").hidden = !r;
    $("#gm-tabs").hidden = !has;
    const mineRev = REV.list.some((g) => g.me);
    if (!r && (GT === "tree" || GT === "patterns" || (GT === "games" && !REV.list.length) || (GT === "best" && !mineRev))) GT = "overview";
    $$("#gm-tabs button").forEach((b) => { b.setAttribute("aria-selected", b.dataset.t === GT); b.hidden = ((b.dataset.t === "tree" || b.dataset.t === "patterns") && !r) || (b.dataset.t === "games" && !r && !REV.list.length) || (b.dataset.t === "best" && !r && !mineRev);  });
    $$("#v-games [data-gt]").forEach((el) => (el.hidden = !has || el.dataset.gt !== GT));
    $("#gm-explore").hidden = !r; $("#gm-list").hidden = !r;
    if (r && GT === "tree") renderExplorer();
    if (r && GT === "games") renderGmList();
    if (GT === "best") renderImmortal();
    if (r && GT === "patterns") renderPatterns();
    renderRvHub();
    const out = $("#gm-out");
    if (state.profile && !r) {
      const p = state.profile;
      out.innerHTML = `<section class="panel"><h3>${esc(p.player.name)} (${esc(p.player.site)}) - from Chess Scout</h3>
        <p>${esc(p.player.games)} games analysed. Style: <b>${esc((p.player.style || {}).archetype || "-")}</b>.</p>
        ${(p.leaks || []).length ? `<h4>Opening leaks</h4><ul class="plain">${p.leaks.slice(0, 8).map((L) => `<li>${esc(E.numbered(L.line || []))}: you play <b>${esc(L.mine)}</b>, better is <b>${esc(L.better)}</b>${L.gain ? ` (+${esc(Number(L.gain).toFixed(1))} per 100 games)` : ""}</li>`).join("")}</ul>` : ""}</section>`;
    }
    if (!r) return;
    const row = (label, p) => `<tr><td>${esc(label)}</td><td>${p.n}</td><td>${Math.round(100 * p.w / Math.max(1, p.n))}%</td><td>${Math.round(100 * p.d / Math.max(1, p.n))}%</td><td>${Math.round(100 * p.l / Math.max(1, p.n))}%</td><td class="${score(p) >= 55 ? "pos" : score(p) <= 45 ? "neg" : ""}">${Math.round(score(p))}</td><td class="${vsRating(p) > 2 ? "pos" : vsRating(p) < -2 ? "neg" : ""}">${vsRating(p) >= 0 ? "+" : ""}${vsRating(p).toFixed(0)}</td></tr>`;
    const tbl = (rows) => `<div class="scroll"><table class="stack"><thead><tr><th>Group</th><th>Games</th><th>Win</th><th>Draw</th><th>Loss</th><th>Score</th><th>vs rating</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    const grp = (m, min) => [...m.entries()].filter(([, p]) => p.n >= min).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([k, p]) => row(k, p)).join("");
    const st = r.rep;
    out.innerHTML = `
      <section class="panel"><h3>${esc(r.an.user)}: results from ${pl(r.an.games.length, "game")}</h3>
        <p class="small">Score = points per 100 games (win 1, draw half). vs rating = extra points per 100 games compared with what the ratings predicted.</p>
        ${tbl(row("All games", st.all) + row("As White", st.w) + row("As Black", st.bl) + Object.entries(st.speeds).sort((a, b) => b[1].n - a[1].n).map(([k, p]) => row(k[0].toUpperCase() + k.slice(1), p)).join(""))}</section>
      <section class="panel"><h3>Your style: ${esc(st.arche)}</h3>
        <div class="meters"><label>Attack<span class="bar"><i style="width:${st.attack.toFixed(0)}%"></i></span><b>${st.attack.toFixed(0)}</b></label><label>Solidity<span class="bar"><i style="width:${st.solid.toFixed(0)}%"></i></span><b>${st.solid.toFixed(0)}</b></label></div>
        <p class="small">${st.st.checks.toFixed(1)} checks per game - castled by move 10 in ${st.st.castleEarly.toFixed(0)}% - gambits in ${st.st.gambits.toFixed(1)}% - ${st.st.fastWins.toFixed(0)}% of wins under 30 moves - ${st.st.timeLosses.toFixed(0)}% of losses on time - average game ${st.st.avgMoves.toFixed(0)} moves.</p></section>
      <section class="panel"><h3>Your openings</h3>
        <h4>As White</h4>${tbl(grp(st.groups.w, 3)) }
        <h4>As Black against 1.e4</h4>${tbl(grp(st.groups.e4, 3))}
        <h4>As Black against 1.d4</h4>${tbl(grp(st.groups.d4, 3))}</section>
      <section class="panel"><h3>Opponent replies that hurt you</h3>
        ${st.trouble.length ? `<ul class="plain">${st.trouble.map((t) => `<li><b>${esc(E.numbered(t.key.split(" ")))}</b> - ${t.p.n} games, you score ${Math.round(score(t.p))} (${t.diff.toFixed(0)} vs your usual) as ${t.color === "w" ? "White" : "Black"}</li>`).join("")}</ul>` : `<p>Nothing stands out: no reply hurts you much more than average.</p>`}</section>
      <section class="panel"><h3>Openings for you</h3>${(() => { const recs = recItems(); return recs.length
        ? `<p>${recs.length} course${recs.length === 1 ? " is" : "s are"} built from these games and waiting in Openings: ${recs.slice(0, 4).map((x) => `<a href="#course-${esc(x.id)}">${esc(byId.get(x.id).course.name)}</a>`).join(", ")}${recs.length > 4 ? " and more" : ""}.</p><a class="btn ghost" href="#courses">See them in Openings</a>`
        : RECS_BUSY ? `<p class="small">Building courses from your games...</p>` : `<p class="small">Courses that fit these games are built in Openings.</p><button class="btn ghost" data-act="recs-refresh">Build them now</button>`; })()}</section>`;
  }

  /* ------------------------------------------------------------ events */
  document.addEventListener("click", (e) => {
    const nav = e.target.closest(".nav a");
    if (nav) {
      const h = nav.getAttribute("href");
      if (h === "#games" && route === "review") RV = null;
      if (h === "#puzzles" && (PZ || LP) && route === "puzzles") { PZ = null; if (LP) clearInterval(LP.timer); LP = null; render(); }
    }
    const el = e.target.closest("[data-act]"); if (!el) return;
    const a = el.dataset.act;
    if (a.startsWith("op-") && opAction(a, el)) return;
    if (a === "daily") startDaily();
    else if (a === "more-new") { const ids = newIds(null, 5); if (ids.length) startSession("daily", ids, "Extra new moves"); }
    else if (a === "skip") { const m = $("main"); m.tabIndex = -1; m.focus(); }
    else if (a === "tour-hide") { state.settings.tour = false; touch(); renderToday(); }
    else if (a === "tour-show") { state.settings.tour = true; touch(); renderToday(); $("#t-tour").scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" }); }
    else if (a === "tour-go") { e.preventDefault(); $("#t-tour").scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" }); }
    else if (a === "toggle") { const id = el.dataset.c; state.enabled[id] = !state.enabled[id]; touch(); toast(state.enabled[id] ? "Added to daily practice" : "Removed from daily practice"); render(); }
    else if (a === "course-practice") startCourse(el.dataset.c);
    else if (a === "study") { studyPos = { c: el.dataset.c, l: +el.dataset.l, ply: 0 }; go("course-" + el.dataset.c); }
    else if (a === "pick-line") { const cc = byId.get(studyPos.c); studyPos.l = +el.dataset.l; studyPos.ply = cc.lines[studyPos.l].start || 0; studyEx = null; renderCourse(); }
    else if (a === "jump") { studyPos.ply = +el.dataset.p; studyEx = null; renderCourse(); }
    else if (a === "co-ex-back") { studyEx = null; renderCourse(); }
    else if (a === "co-ex-analyse") { const L = byId.get(studyPos.c).lines[studyPos.l]; const sans = L.moves.slice(0, studyEx ? studyEx.base : studyPos.ply).map((m) => m.san).concat(studyEx ? studyEx.sans : []); openAnalysis({ sans, orient: L.side, note: `From the course line "${L.name}".` }); }
    else if (a === "gb-side") { GB.side = el.dataset.s; renderGambits(); }
    else if (a === "gb-retry") { GB.err = ""; gbLoad(GB.speed); }
    else if (a === "gb-rating") { const v = +($("#gb-rating") || {}).value; if (v >= 100 && v <= 3200) { state.settings.myRating = { r: v, site: "chesscom", speed: GB.speed || "blitz" }; touch(); renderGambits(); } else toast("Type your Chess.com rating, for example 1200."); }
    else if (a === "an-go") anGo(+el.dataset.p);
    else if (a === "an-step") anGo((AN ? AN.ply : 0) + (+el.dataset.d));
    else if (a === "an-flip") { if (AN) { AN.orient = AN.orient === "w" ? "b" : "w"; renderAnalysis(); } }
    else if (a === "an-back") anTakeBack();
    else if (a === "an-reset") openAnalysis({});
    else if (a === "an-mode") {
      if (!AN) newAnalysis();
      if (el.dataset.m === "play") { AN.setup = true; stopLive(); renderAnalysis(); }
      else { if (AN.setup) AN.setup = false; else if (AN.play) { AN.play = null; AN.mode = "analyse"; AN.resigned = null; } anAfter(false); }
    }
    else if (a === "an-side") { state.settings.botSide = el.dataset.s; touch(); renderAnalysis(); }
    else if (a === "an-start") { const sd = state.settings.botSide || "w", side = sd === "r" ? (Math.random() < 0.5 ? "w" : "b") : sd; openAnalysis({ play: { side, level: clamp(+state.settings.botLevel || 4, 1, 10) } }); }
    else if (a === "an-resign") { if (AN && AN.play && !AN.over) { const win = AN.play.side === "w" ? "b" : "w"; AN.resigned = { res: win === "w" ? "1-0" : "0-1", why: "resignation", win }; anAfter(true); } }
    else if (a === "an-copy-pgn") { if (AN) anCopy(anPgn(), "PGN"); }
    else if (a === "an-copy-fen") { if (AN) anCopy(anBoard().fen(), "FEN"); }
    else if (a === "an-load") anLoad();
    else if (a === "an-review") anReview();
    else if (a === "rv-ex-back") { if (RV) { RV.ex = null; stopLive(); rvBoard(); } }
    else if (a === "rv-ex-undo") rvExUndo();
    else if (a === "rv-analyse") { if (RV) { const sans = RV.rp.moves.slice(0, RV.ex ? RV.ex.base : RV.ply).map((x) => x.san).concat(RV.ex ? RV.ex.sans : []); openAnalysis({ sans, orient: RB.orient, note: `From ${RV.meta.white} vs ${RV.meta.black}.` }); } }
    else if (a === "step") { const L = byId.get(studyPos.c).lines[studyPos.l]; const np = clamp(studyPos.ply + (+el.dataset.d), 0, L.moves.length); studyStep(L, np); }
    else if (a === "drill") startLine(studyPos.c, studyPos.l);
    else if (a === "line-again") startLine(S.cc.course.id, S.li);
    else if (a === "line-show") { if (S && S.kind === "line" && BV.interactive) { S.wrong = 1; lineMove([-1, -1, ""]); } }
    else if (a === "hint") hint();
    else if (a === "show") { if (S && S.current && BV.interactive) reveal("No problem."); }
    else if (a === "next") { clearTimeout(S && S.auto); $("#coach-out") && ($("#coach-out").hidden = true); nextCard(); }
    else if (a === "explain") explain();
    else if (a === "quiz-pick") {
      if (quiz.answered) return;
      const q = quiz.qs[quiz.i]; quiz.answered = true;
      const ok = el.dataset.o === q.answer; if (ok) quiz.score++;
      $$(".opt").forEach((b) => { if (b.dataset.o === q.answer) b.classList.add("right"); else if (b === el) b.classList.add("wrong"); });
      $("#q-fb").textContent = ok ? "Correct!" : `It's the ${q.answer}.`;
      const d = dayRec(); d.done++; if (ok) d.ok++; touch(); renderTop();
      setTimeout(() => { quiz.i++; quiz.answered = false; renderQuiz(); }, 1300);
    }
    else if (a === "quiz-again") { quiz = null; renderQuiz(); }
    else if (a === "tough") { const ids = Object.entries(state.cards).filter(([id, s]) => s.l > 0 && cardInfo(id)).sort((x, y) => y[1].l - x[1].l).slice(0, 15).map(([id]) => id); startSession("tough", ids, "Your toughest moves"); }
    else if (a === "build-mine") {
      if (!lastAnalysis) return;
      const c = repertoireCourse(lastAnalysis.an, 3);
      if (!c) { toast("Not enough repeated lines yet (need positions you've reached 3+ times)."); return; }
      state.custom = (state.custom || []).filter((x) => x.id !== c.id).concat([c]); state.enabled[c.id] = true; touch(); rebuildCourses();
      toast(`Built "${c.name}" with ${c.lines.length} lines`); go("course-" + c.id);
    }
    else if (a === "del-custom") { confirmBox("Delete this course and its progress?", () => { const id = el.dataset.c; state.custom = state.custom.filter((x) => x.id !== id); delete state.enabled[id]; for (const k of Object.keys(state.cards)) if (k.startsWith(id + "|")) delete state.cards[k]; touch(); rebuildCourses(); go("courses"); }, "Delete the course"); }
    else if (a === "theme") { state.settings.theme = el.dataset.t; touch(); render(); }
    else if (a === "ui") { state.settings.ui = el.dataset.t; touch(); render(); }
    else if (a === "mode") { state.settings.mode = el.dataset.m; touch(); render(); }
    else if (a === "gm-site") { state.settings.site = el.dataset.s; touch(); renderGmSite(); const u = (state.settings.users || {})[el.dataset.s]; $("#gm-user").value = u || ""; $("#gm-fetchst").innerHTML = ""; }
    else if (a === "gm-fetch") { if (RUN_IMPORT) fetchMyGames(RUN_IMPORT); }
    else if (a === "gl-res") { GL.res = el.dataset.v; GL.show = 50; renderGmList(); }
    else if (a === "gl-col") { GL.col = el.dataset.v; GL.show = 50; renderGmList(); }
    else if (a === "gl-more") { GL.show += 100; renderGmList(); }
    else if (a === "xp-go") { EXP.path.push(el.dataset.s); renderExplorer(); }
    else if (a === "xp-col") { EXP.color = el.dataset.v; EXP.path = []; renderExplorer(); }
    else if (a === "xp-back") { EXP.path.pop(); renderExplorer(); }
    else if (a === "xp-reset") { EXP.path = []; renderExplorer(); }
    else if (a === "xp-analyse") openAnalysis({ sans: EXP.path.slice(), orient: EXP.color, note: "From your opening explorer." });
    else if (a === "keys") showKeys();
    else if (a === "keys-close") hideKeys();
    else if (a === "rv-go") rvGo(+el.dataset.p);
    else if (a === "rv-golook") { if (RV) { RV.tab = "moves"; rvGo(+el.dataset.p); } }
    else if (a === "rv-tab") { if (RV) { RV.tab = el.dataset.t; renderRvGame(); } }
    else if (a === "rv-start") { if (RV) { RV.tab = "moves"; rvGo(0); } }
    else if (a === "rv-key") rvKey(+el.dataset.d);
    else if (a === "rv-step") { if (RV) rvGo(RV.ply + (+el.dataset.d)); }
    else if (a === "rv-flip") { if (RV) { RV.flip = !RV.flip; rvBoard(); } }
    else if (a === "rv-close") { e.preventDefault(); RV = null; stopLive(); go("games"); }
    else if (a === "rv-stop") { cancelJob(); render(); }
    else if (a === "rv-again") { if (RV) startAnalysis(RV); }
    else if (a === "rv-deeper") { if (RV) { if (state.settings.reviewStrength !== "deep") { state.settings.reviewStrength = state.settings.reviewStrength === "fast" ? "standard" : "deep"; touch(); } startAnalysis(RV); } }
    else if (a === "rv-me") { if (RV) { RV.meta.me = el.dataset.c; RV.desc = []; if (RV.rv) storeReview(RV); renderRvGame(); } }
    else if (a === "rv-best") { if (RV) { RV.view = RV.view === "best" ? "move" : "best"; rvBoard(); } }
    else if (a === "rv-retry") { if (RV && RV.rv) { RV.ex = null; RV.retry = true; RV.retryMsg = ""; RV.view = "move"; rvBoard(); $("#rboard").focus({ preventScroll: true }); } }
    else if (a === "rv-retry-end") { if (RV) { RV.retry = false; RV.retryMsg = ""; rvBoard(); } }
    else if (a === "rv-retry-show") { if (RV) { RV.retry = false; RV.view = "best"; rvBoard(); } }
    else if (a === "rv-coach") rvCoach();
    else if (a === "rv-open") rvOpenStored(el.dataset.id);
    else if (a === "rv-moment") rvOpenStored(el.dataset.id, +el.dataset.k);
    else if (a === "pt-view") { PT.view = el.dataset.v; renderPatterns(); }
    else if (a === "im-speed") { IM.speed = el.dataset.v; IM.show = 10; renderImmortal(); }
    else if (a === "im-more") { IM.show += 10; renderImmortal(); }
    else if (a === "im-pgn") { const g = findReview(el.dataset.id); if (g) copyText(pgnOfReview(g), "PGN"); }
    else if (a === "rv-open-imp") { const g = recentImported().find((x) => gameId(metaFromImport(x)) === el.dataset.id); if (g) openReview(metaFromImport(g)); }
    else if (a === "rv-scan") { const v = $("#rv-n").value; if (v === "all") analyseAll(); else scanGames(+v || 10); }
    else if (a === "all-go") { if (RV) RV = null; go("games"); analyseAll(); }
    else if (a === "gm-tab") { GT = el.dataset.t; renderGames(); fitBoards(); }
    else if (a === "all-pause") pauseAll();
    else if (a === "rv-recheck") analyseAll({ recheck: true });
    else if (a === "job-pill" && JOB && JOB.kind === "opp") go("opp-" + JOB.oid);
    else if (a === "job-pill") { const sv = jobSaved(); if (!JOB && sv && sv.paused) { analyseAll({ resume: true }); } RV = null; go("games"); }
    else if (a === "rv-strength") { state.settings.reviewStrength = el.dataset.s; touch(); renderRvScan(); }
    else if (a === "rv-filter") { rvFilter = el.dataset.f; renderRvHub(); }
    else if (a === "rv-practise") { RV = null; go("puzzles"); }
    else if (a === "db-build") { buildFromSearch(SEARCH_HITS[+el.dataset.i], el.dataset.s || null); }
    else if (a === "recs-refresh") refreshRecs({ force: true });
    else if (a === "rating-go") {
      const r = +$("#c-rating").value; if (!(r >= 400 && r <= 3200)) { toast("Type your rating (400 to 3200)."); return; }
      state.settings.myRating = { r, speed: $("#c-rspeed").value, site: $("#c-rsite").value }; touch(); refreshRecs({ force: true });
    }
    else if (a === "li-on") liConnect();
    else if (a === "li-off") liDisconnect();
    else if (a === "li-save") {
      const t = $("#s-li-tok").value.trim(); if (!t) { toast("Paste a Lichess token first."); return; }
      $("#s-li-tok").value = "";
      liAccount(t).then((acc) => { if (!acc) { toast("Lichess didn't accept that token."); return; } liSet({ token: t, user: acc.username, at: Date.now() }); toast("Lichess connected as " + acc.username); renderLiPrefs(); refreshRecs({ quiet: true, force: true }); });
    }
    else if (a === "eng") { const ctx = el.dataset.ctx, k = el.dataset.k; engSet(ctx, k, !engOn(ctx, k)); render(); }
    else if (a === "pz-daily") startPuzzles({ size: 10 }, "Today's puzzles");
    else if (a === "pz-tab") { pzTab = el.dataset.t; renderPzHub(); }
    else if (a === "lp-rated") lpStart({ mode: "rated", title: "Rated puzzles" });
    else if (a === "lp-weak") lpStart({ mode: "rated", source: "weak", title: "My weak themes" });
    else if (a === "lp-theme") lpStart({ mode: "rated", source: "theme", angle: el.dataset.t, title: LI_NAME[el.dataset.t] || "Theme" });
    else if (a === "rush-go") rushStart(el.dataset.t, rushSrc, rushTheme);
    else if (a === "rush-theme") rushStart("3m", "theme", el.dataset.t);
    else if (a === "rush-src") { rushSrc = el.dataset.s; renderPzHub(); }
    else if (a === "lp-next") { if (LP && LP.cur) clearTimeout(LP.cur.auto); lpNext(); }
    else if (a === "lp-hint") lpHint();
    else if (a === "lp-show") lpShow();
    else if (a === "lp-end") lpEnd("Run ended");
    else if (a === "lp-again") { if (LP) { const o = { mode: LP.mode, secs: LP.secs, source: LP.source, angle: LP.angle, rushKey: LP.rushKey, title: LP.title }; lpStart(o); } }
    else if (a === "lp-hub") { e.preventDefault(); if (LP) clearInterval(LP.timer); LP = null; renderPuzzles(); }
    else if (a === "lp-analyse") { if (LP && LP.cur) { const p = LP.cur.p; openAnalysis({ fen: p.start.fen(), sans: RVW.playLine(p.start, p.sol, 12).sans, ply: 0, orient: p.side, note: `Puzzle position${p.rating ? " (rated " + p.rating + ")" : ""}. Solution: ${E.numbered(RVW.playLine(p.start, p.sol, 12).sans, (p.start.fullmove - 1) * 2 + (p.start.white ? 0 : 1))}` }); } }
    else if (a === "lp-look") { if (LP) { const x = LP.results.find((r) => r.p.id === el.dataset.id); if (x) { const p = x.p; openAnalysis({ fen: p.start.fen(), sans: RVW.playLine(p.start, p.sol, 12).sans, ply: 0, orient: p.side, note: `Rush puzzle. Solution: ${E.numbered(RVW.playLine(p.start, p.sol, 12).sans, (p.start.fullmove - 1) * 2 + (p.start.white ? 0 : 1))}` }); } } }
    else if (a === "pz-kind") startPuzzles({ kind: el.dataset.k, anyOrder: el.dataset.k === "fame", size: el.dataset.k === "fame" ? 20 : 10 }, KIND[el.dataset.k].name);
    else if (a === "pz-theme") startPuzzles({ theme: el.dataset.t, anyOrder: true }, (RVW.THEMES[el.dataset.t] || { name: "Puzzles" }).name);
    else if (a === "pz-fame-one") startPuzzles({ ids: [el.dataset.id] }, "Hall of fame");
    else if (a === "pz-fame-all") startPuzzles({ kind: "fame", anyOrder: true, size: 20 }, "Hall of fame");
    else if (a === "pz-fame-replay") { const p = pzById(el.dataset.id); if (p) rvOpenStored(p.g.id, p.k); }
    else if (a === "pz-next") nextPuzzle();
    else if (a === "pz-hint") pzHint();
    else if (a === "pz-show") pzShow();
    else if (a === "pz-watch") pzWatch();
    else if (a === "pz-review") { if (PZ && PZ.cur) rvOpenStored(PZ.cur.p.g.id, PZ.cur.p.k); }
    else if (a === "pz-more") startPuzzles(Object.assign({}, PZ.f, { ids: null }), PZ.title);
    else if (a === "pz-hub") { PZ = null; renderPuzzles(); }
    else if (a === "rv-paste") {
      const t = $("#rv-paste").value.trim(); if (!t) { toast("Paste the PGN of a game first."); return; }
      const ms = metasFromPgn(t, ($("#gm-user").value || (lastAnalysis && lastAnalysis.an.user) || ""));
      if (!ms.length) { toast("Couldn't find a standard chess game in that text."); return; }
      openReview(ms[0]);
    }
    else if (a === "rv-del") confirmBox("Delete this game review?", () => { REV.list = REV.list.filter((g) => g.id !== el.dataset.id); IDB.del && IDB.del("ev:" + el.dataset.id); saveReviews(); syncMistakes(); renderRvHub(); }, "Delete the review");
    else if (a === "export") exportBackup();
    else if (a === "reset") confirmBox("Erase all progress, streaks and imported courses?", () => { const keep = state.settings; state = DEFAULT(); state.settings = keep; touch(); rebuildCourses(); render(); toast("Progress erased"); }, "Erase everything");
  });
  document.addEventListener("keydown", (e) => {
    const dlg = openDialog();
    if (dlg && e.key === "Escape") { e.preventDefault(); if (dlg.id === "confirm") $("#confirm-no").click(); else hideKeys(); return; }
    if (dlg && e.key === "Tab") {
      const f = $$("button, a[href], input, select, textarea, [tabindex='0']", dlg).filter((x) => !x.disabled && x.offsetParent);
      if (f.length) { const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
      return;
    }
    if (dlg) return;
    if (e.key === "?" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); showKeys(); return; }
    if (route.startsWith("course-") && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.activeElement.closest(".board")) {
      const d = NAV_KEYS[e.key];
      if (d) { e.preventDefault(); const L = byId.get(studyPos.c).lines[studyPos.l]; studyStep(L, clamp(studyPos.ply + d, 0, L.moves.length)); }
    }
    if (route === "practice" && e.key === "Enter" && $("#next") && !$("#next").hidden && document.activeElement !== $("#next")) { e.preventDefault(); $("#next").click(); }
    if (route === "puzzles" && e.key === "Enter" && $("#pz-next") && !$("#pz-play").hidden && document.activeElement !== $("#pz-next")) { e.preventDefault(); nextPuzzle(); }
    if (route === "puzzles" && e.key === "Enter" && LP && $("#lp-next") && document.activeElement !== $("#lp-next")) { e.preventDefault(); clearTimeout(LP.cur && LP.cur.auto); lpNext(); }
    if ((route === "puzzles" || route === "practice") && !e.defaultPrevented && NAV_KEYS[e.key] && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.closest(".board")) {
      const bv = route === "practice" ? BV : LP ? LB : PZ ? PB : null;
      if (bv && bv.hist.length > 1) { e.preventDefault(); bv.step(NAV_KEYS[e.key]); }
    }
    if (route === "review" && RV && !RV.retry && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      const d = { ArrowRight: 1, ArrowLeft: -1, Home: -9999, End: 9999 }[e.key];
      if (d && RV.ex) { e.preventDefault(); if (d < 0) rvExUndo(); }
      else if (d) { e.preventDefault(); if (RV.rv) RV.tab = "moves"; rvGo(RV.ply + d); }
    }
    if (route === "analysis" && AN && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      const d = { ArrowRight: 1, ArrowLeft: -1, Home: -9999, End: 9999 }[e.key];
      if (d && !(AN.play && !AN.over)) { e.preventDefault(); anGo(AN.ply + d); }
    }
  });

  let dlgBack = null;
  // back/forward buttons go grey at the ends of the line, like the board's own arrows
  function syncSteppers() {
    const set = (sel, at, max) => $$(sel).forEach((b) => { const d = +b.dataset.d, off = d < 0 ? at <= 0 : at >= max; if (b.disabled !== off) b.disabled = off; });
    try {
      if (route.startsWith("course-") && studyPos && byId.get(studyPos.c)) { const L = byId.get(studyPos.c).lines[studyPos.l]; if (L) set('[data-act="step"]', studyPos.ply, L.moves.length); }
      if (route === "review" && RV && RV.rp && !RV.ex) set('[data-act="rv-step"]', RV.ply, RV.rp.moves.length);
      if (route === "analysis" && AN && !AN.setup) set('[data-act="an-step"]', AN.ply, AN.moves.length);
    } catch (e) { /* not ready yet */ }
  }
  function confirmBox(text, yes, label) {
    const d = $("#confirm"); $("#confirm-t").textContent = text; $("#confirm-yes").textContent = label || "Yes, go ahead"; dlgBack = document.activeElement; d.hidden = false;
    const close = () => { d.hidden = true; if (dlgBack && dlgBack.isConnected && dlgBack.focus) dlgBack.focus({ preventScroll: true }); };
    $("#confirm-yes").onclick = () => { close(); yes(); };
    $("#confirm-no").onclick = close;
    $("#confirm-no").focus();
  }
  const openDialog = () => ["#confirm", "#keys-help"].map((q) => $(q)).find((x) => x && !x.hidden);

  let DOWNLOADS = null;
  async function exportBackup() {
    const data = JSON.stringify(state);
    const filename = `opening-gym-backup-${dayKey(TODAY())}.json`;
    if (DOWNLOADS) {
      try { await DOWNLOADS.save({ filename, data }); toast("Backup saved"); return; } catch (e) { /* fall through to copy */ }
    }
    if (!window.claude) {
      // a normal web page (for example GitHub Pages): an ordinary file download works
      try {
        const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
        const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000); toast("Backup downloaded"); return;
      } catch (e) { /* fall through to copy */ }
    }
    try { await navigator.clipboard.writeText(data); toast("Backup copied - paste it into a text file to keep it"); }
    catch (e) { $("#s-backup").value = data; $("#s-backup").hidden = false; toast("Copy the backup text below"); }
  }

  function wire() {
    $("#c-filter").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { cFilter = b.dataset.f; renderCourses(); } });
    $("#c-search").addEventListener("input", (e) => { const was = cSearch.trim(); cSearch = e.target.value; if (was && !cSearch.trim()) renderCourses(); else renderSearch(); if (!ODB.list || !ODB.full) loadOdb().then(() => { if (route === "courses") renderSearch(); }); });
    $("#c-search").addEventListener("keydown", async (e) => {
      if (e.key === "Escape") { e.target.value = ""; cSearch = ""; renderCourses(); return; }
      if (e.key !== "Enter") return;
      e.preventDefault();
      const q = cSearch.trim(); if (!q) return;
      const n = normName(q);
      const exact = COURSES.find((cc) => normName(cc.course.name) === n || normName(cc.course.name).startsWith(n + " "));
      if (exact) { go("course-" + exact.course.id); return; }
      await loadOdb(); renderSearch();
      if (SEARCH_HITS.length) { const h = SEARCH_HITS[0], id = dbIdFor(h, h.typed ? parityOf(h.sans) : sideOf(h.name, h.sans)); if (byId.get(id)) go("course-" + id); else buildFromSearch(h); }
      else toast("No opening by that name. Try fewer words or type the moves.");
    });
    $("#s-eng").addEventListener("change", (e) => { const t = e.target; if (!t.dataset.engCtx) return; engSet(t.dataset.engCtx, t.dataset.engK, t.checked); });
    $("#s-goal").addEventListener("change", (e) => { state.settings.goal = clamp(+e.target.value || 20, 5, 200); touch(); renderTop(); });
    $("#s-new").addEventListener("change", (e) => { state.settings.newPerDay = clamp(+e.target.value || 8, 0, 50); touch(); });
    $("#s-auto").addEventListener("change", (e) => { state.settings.autoNext = e.target.checked; touch(); });
    $("#s-coords").addEventListener("change", (e) => { state.settings.coords = e.target.checked; touch(); });
    $("#gl-q").addEventListener("input", (e) => { GL.q = e.target.value; GL.show = 50; renderGmList(); });
    $("#gb-speed").addEventListener("change", (e) => { GB.speed = e.target.value; GB.err = ""; renderGambits(); });
    $("#pt-speed").addEventListener("change", (e) => { PT.speed = e.target.value; renderPatterns(); });
    $("#gl-todo").addEventListener("change", (e) => { GL.todo = e.target.checked; renderGmList(); });
    $("#rush-theme").addEventListener("change", (e) => { rushTheme = e.target.value; renderPzHub(); });
    $("#s-sound").addEventListener("change", (e) => { state.settings.sound = e.target.checked; $("#s-vol").disabled = !e.target.checked; touch(); if (e.target.checked) SND.play("move"); });
    $("#s-vol").addEventListener("input", (e) => { state.settings.vol = +e.target.value; });
    $("#s-motion").addEventListener("change", (e) => { state.settings.motion = e.target.checked; touch(); applyLook(); });
    $("#s-vol").addEventListener("change", () => { touch(); SND.play("capture"); });
    $("#s-import").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const raw = JSON.parse(await f.text());
        if (!raw || typeof raw !== "object" || Array.isArray(raw) || !(raw.cards && typeof raw.cards === "object") || !(raw.settings || raw.days || raw.enabled)) throw new Error("not a backup");
        const data = normalize(raw), nc = Object.keys(data.cards).length, ne = Object.values(data.enabled || {}).filter(Boolean).length, np = (data.puz && data.puz.n) || 0;
        confirmBox(`Replace your current progress with this backup? It has ${pl(nc, "move")} in practice, ${pl(ne, "course")} in daily practice and ${pl(np, "rated puzzle")}.`, () => { state = data; touch(); rebuildCourses(); render(); toast("Backup restored"); }, "Replace my progress");
      } catch (err) { toast("That file isn't an Opening Gym backup."); }
      e.target.value = "";
    });
    const runImport = async (text) => {
      const trimmed = text.trim();
      if (trimmed.startsWith("{")) {
        try {
          const data = JSON.parse(trimmed);
          if (data.app !== "chess-scout") throw new Error("x");
          const cs2 = scoutCourses(data);
          state.profile = { player: data.player || {}, leaks: data.leaks || [] };
          state.custom = (state.custom || []).filter((c) => !c.id.startsWith("scout-")).concat(cs2);
          cs2.forEach((c) => (state.enabled[c.id] = true));
          touch(); rebuildCourses(); lastAnalysis = null; renderGames();
          toast(`Imported ${cs2.length} deck${cs2.length === 1 ? "" : "s"} from Chess Scout`);
        } catch (err) { toast("That JSON isn't a Chess Scout export."); }
        return;
      }
      const prog = $("#gm-prog"); prog.hidden = false; prog.value = 0;
      // new games join the ones already kept for the same username (duplicates are dropped)
      const who = ($("#gm-user").value || "").trim().toLowerCase();
      let prev = null; try { prev = await IDB.get("pgn"); } catch (e) { /* none kept */ }
      const before = lastAnalysis && lastAnalysis.an.user === who ? lastAnalysis.an.games.length : 0;
      const merged = who && prev && prev.text && (prev.user || "").toLowerCase() === who && prev.text !== trimmed ? trimmed + "\n\n" + prev.text : trimmed;
      const an = await analyzeGames(merged, $("#gm-user").value, (p) => (prog.value = p));
      prog.hidden = true;
      if (!an.games.length) {
        $("#gm-out").innerHTML = `<p class="empty">No finished standard games for "${esc(an.user || "?")}" in that file. ${an.names.length ? "Names found: " + an.names.map(([n, c]) => `${esc(n)} (${c})`).join(", ") + ". Type yours in the username box." : ""}</p>`;
        return;
      }
      $("#gm-user").value = an.user;
      lastAnalysis = { an, rep: buildReport(an) };
      if (merged.length < 30000000) IDB.set("pgn", { user: an.user, text: merged });
      if (before && an.games.length >= before) toast(an.games.length > before ? `Added ${pl(an.games.length - before, "game")}: ${an.games.length} in all.` : `No new games: all ${an.games.length} were already here.`);
      const more = $("#gm-more"); if (more) more.open = false;
      if ($("#gm-paste").value.trim() === trimmed) $("#gm-paste").value = "";
      renderGames();
      refreshRecs({ quiet: true });
    };
    RUN_IMPORT = runImport;
    $("#gm-user").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); fetchMyGames(runImport); } });
    $("#gm-file").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []); if (!files.length) return;
      const texts = await Promise.all(files.map((f) => f.text()));
      await runImport(texts.join("\n\n"));
      e.target.value = "";
    });
    $("#gm-go").addEventListener("click", () => { const t = $("#gm-paste").value; if (t.trim()) runImport(t); else toast("Paste PGN text or choose a file first."); });
    const drop = $("#gm-drop");
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", async (e) => { e.preventDefault(); drop.classList.remove("over"); const files = Array.from(e.dataTransfer.files || []); if (files.length) runImport((await Promise.all(files.map((f) => f.text()))).join("\n\n")); });
  }

  /* ------------------------------------------------------------ boot */
  let CB, QB, BIG = Promise.resolve();
  function boot() {
    const local = loadLocal();
    state = normalize(local || DEFAULT());
    rebuildCourses();
    BV = new BoardView($("#board"), onBoardMove, { onIdle: () => { if (!S) go("analysis"); } });
    CB = new BoardView($("#cboard"), (m) => courseMove(m));
    QB = new BoardView($("#qboard"), () => {});
    RB = new BoardView($("#rboard"), (m) => (RV && RV.retry ? rvRetryMove(m) : rvExplore(m)));
    AB = new BoardView($("#aboard"), (m) => anMove(m));
    PB = new BoardView($("#pboard"), (m) => onPuzzleMove(m));
    LB = new BoardView($("#lboard"), (m) => lpMove(m));
    XB = new BoardView($("#xboard"), (m) => expMove(m));
    OB = new BoardView($("#oboard"), (m) => opXpMove(m));
    $("#op-user").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); opAction("op-go", e.target); } });
    $("#op-note").addEventListener("input", (e) => { const o = oppOf(curOppId()); if (!o) return; o.note = e.target.value.slice(0, 4000); clearTimeout(OP_NOTE_T); OP_NOTE_T = setTimeout(touch, 600); });
    document.addEventListener("change", (e) => { if (e.target.matches && e.target.matches("input[data-op-file]")) oppFromFiles(e.target); });
    BV.attachNav($("#p-nav")); PB.attachNav($("#pz-nav")); LB.attachNav($("#lp-nav"));
    // looking back through the moves holds off the automatic jump to the next card or puzzle
    BV.onNav = () => { if (S && S.kind !== "line") clearTimeout(S.auto); };
    LB.onNav = () => { if (LP && LP.cur) clearTimeout(LP.cur.auto); };
    window.addEventListener("resize", fitBoards);
    if (window.ResizeObserver) new ResizeObserver(fitBoards).observe($("main"));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBoards);
    let bootDone; const contentReady = new Promise((r) => (bootDone = r));
    BIG = (async () => { try { await loadReviews(); upgradeReviews(); syncMistakes(); await restoreImport(); } finally { bootDone(); } render(); resumeJob();
      // database courses whose answers weren't filled in before the page closed
      const todo = (state.custom || []).filter((c) => c.raw).map((c) => c.id);
      if (todo.length) { await loadOdb(); todo.forEach(finishCourse); }
    })();
    const gEl = $("#rv-graph");
    gEl.addEventListener("pointermove", (e) => {
      if (!RV || !RV.rv) return; const svg = gEl.querySelector("svg"), tip = gEl.querySelector(".gtip"); if (!svg || !tip) return;
      const r = svg.getBoundingClientRect(), n = RV.rp.moves.length, j = clamp(Math.round(((e.clientX - r.left) / r.width) * n), 0, n), k = j - 1;
      const hl = svg.querySelector(".ghov"), x = (j / n) * 600; hl.setAttribute("x1", x); hl.setAttribute("x2", x);
      tip.hidden = false; tip.textContent = "";
      const b = document.createElement("b"); b.textContent = j === 0 ? RVW.evalText(RV.ev[0] ? RV.ev[0].s : "0", true) : descOf(RV, k).evalAfter;
      const sp = document.createElement("span"); sp.textContent = j === 0 ? "Start" : `${moveNo(k)} ${RV.rv.recs[k].san} - ${RVW.LABEL[RV.rv.recs[k].cls]}`;
      tip.append(b, sp); tip.style.left = clamp((j / n) * r.width - tip.offsetWidth / 2, 0, r.width - tip.offsetWidth) + "px";
    });
    gEl.addEventListener("pointerleave", () => { const tip = gEl.querySelector(".gtip"), hl = gEl.querySelector(".ghov"); if (tip) tip.hidden = true; if (hl) { hl.setAttribute("x1", -10); hl.setAttribute("x2", -10); } });
    $("#rv-graph").addEventListener("click", (e) => { if (!RV || !RV.rv) return; const r = e.currentTarget.getBoundingClientRect(); rvGo(Math.round(((e.clientX - r.left) / r.width) * RV.rp.moves.length)); });
    wire();
    readRoute();
    render();
    liFinish();
    connectAccount();
    // show the page once your saved games and the fonts are in (at most 1.5 s), then play the intro
    const fontsReady = document.fonts && document.fonts.load ? Promise.all(["400 16px Inter", "600 16px Inter", "700 48px Inter"].map((f) => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready) : Promise.resolve();
    Promise.race([Promise.all([contentReady, fontsReady]), new Promise((r) => setTimeout(r, 1500))]).then(() => {
      render();
      requestAnimationFrame(() => { document.documentElement.classList.remove("booting"); if (route === "today") { introPlayed = false; tourSeen = false; renderIntro(dueIds().length + Math.min(newLeft(), newIds(null, 999).length), enabledCourses().length); } fitBoards(); });
    });
    const cl = window.claude;
    if (cl && cl.use) {
      cl.use("sample").then((s) => { SAMPLE = s || null; if (SAMPLE && route === "practice") renderPractice(); }).catch(() => {});
      cl.use("downloads").then((d) => { DOWNLOADS = d || null; }).catch(() => {});
    }
    window.__gym = { analysis: { state: () => AN, open: openAnalysis, levels: LEVELS }, session: () => S, state: () => state, COURSES: () => COURSES, schedule, cardInfo, dueIds, newIds, analyzeGames, buildReport, repertoireCourse, scoutCourses, startLine, setState: (s) => { state = normalize(s); rebuildCourses(); render(); }, TODAY,
      review: { open: openReview, current: () => RV, saved: () => REV, metasFromPgn, scan: scanGames, job: () => JOB, bookSet },
      puzzles: { all: allPuzzles, start: startPuzzles, session: () => PZ, themeStats, lp: () => LP, lpStart, rushStart, weakThemes, liToPuzzle },
      boards: () => ({ BV, PB, LB, AB, RB, CB }), sound: SND,
      openings: { load: loadOdb, odb: () => ODB, search: odbSearch, build: buildDbCourse, recs: refreshRecs, recItems, level: myLevel, eloRecs, explorerAt, groupFor, toLichess },
      engine: { on: engOn, set: engSet, cache: () => ENGC },
      opp: { view: () => OPV, cache: () => OPC, stats: oppStats, advice: oppAdvice, load: oppLoad, analyse: oppAnalyse, prep: oppPrep } };
  }
  boot();
}
