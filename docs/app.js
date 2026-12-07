/* Opening Gym app: spaced-repetition opening trainer. Needs engine.js and courses.js first. */
{
  "use strict";
  const E = window.Chess;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
  /* move sounds, made with Web Audio (no files) */
  const SND = {
    ctx: null,
    init() { if (this.ctx) return; try { const A = window.AudioContext || window.webkitAudioContext; if (A) this.ctx = new A(); } catch (e) { this.ctx = null; } },
    play(kind) {
      if (!state || state.settings.sound === false) return;
      this.init(); const c = this.ctx; if (!c) return;
      if (c.state === "suspended") c.resume().catch(() => {});
      const t = c.currentTime + 0.01;
      const click = (when, vol, freq) => {
        const len = Math.floor(c.sampleRate * 0.05), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
        const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
        bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = 1.4; g.gain.value = vol;
        src.buffer = buf; src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t + when);
      };
      const tone = (when, f, dur, vol, type) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + when); g.gain.exponentialRampToValueAtTime(vol, t + when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + when + dur);
        o.connect(g); g.connect(c.destination); o.start(t + when); o.stop(t + when + dur + 0.05);
      };
      if (kind === "move") click(0, 0.9, 1500);
      else if (kind === "capture") { click(0, 1.1, 1100); click(0.045, 0.7, 1700); }
      else if (kind === "check") { click(0, 0.9, 1500); tone(0.03, 880, 0.18, 0.08); }
      else if (kind === "ok") { tone(0, 660, 0.14, 0.09); tone(0.1, 990, 0.22, 0.09); }
      else if (kind === "bad") tone(0, 180, 0.22, 0.08, "square");
    },
  };
  document.addEventListener("pointerdown", () => SND.init(), { once: true });
  // sound for move m played from board b (before the move)
  function moveSound(b, m) {
    try { const cap = !!b.b[m[1]] || (b.b[m[0]].toLowerCase() === "p" && m[1] === b.ep && (m[0] & 7) !== (m[1] & 7)); const c = b.copy(); c.push(m); SND.play(c.inCheck() ? "check" : cap ? "capture" : "move"); } catch (e) { /* silent */ }
  }
  const ICON = { brilliant: "!!", great: "!", best: "★", excellent: "✓", good: "✓", book: "≡", inaccuracy: "?!", mistake: "?", miss: "✕", blunder: "??", forced: "→" };

  /* ------------------------------------------------------------ dates (local days) */
  const dayNum = (d) => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
  const dayKey = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const TODAY = () => dayNum();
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
  function rebuildCourses() {
    COURSES = (window.COURSES || []).concat(state.custom || []).map(compileCourse);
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
  const DEFAULT = () => ({ v: 1, cards: {}, days: {}, enabled: {}, custom: [], quiz: {}, profile: null,
    settings: { goal: 20, newPerDay: 8, autoNext: true, coords: true, theme: "green", reviewStrength: "standard", sound: true, site: "chesscom", users: {} },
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
      let iv = s.r === 0 ? 1 : s.r === 1 ? (q === 5 ? 4 : 3) : s.i * s.e * (q === 3 ? 0.8 : q === 5 ? 1.2 : 1);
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
  class BoardView {
    constructor(el, onMove) {
      this.el = el; this.onMove = onMove; this.board = new E.Board(); this.orient = "w";
      this.sel = -1; this.marks = {}; this.interactive = false; this.drag = null;
      this.ua = { marks: new Set(), arrows: [] }; this.rfrom = null; this.anim = null;
      el.addEventListener("contextmenu", (e) => e.preventDefault());
      el.addEventListener("pointerdown", (e) => this.down(e));
      window.addEventListener("pointermove", (e) => this.move(e));
      window.addEventListener("pointerup", (e) => this.up(e));
      el.addEventListener("keydown", (e) => this.key(e));
      this.focus = 52;
      this.render();
    }
    set(board, orient, last, opts) {
      this.board = board; this.orient = orient || "w"; this.last = last || null; this.sel = -1;
      this.ua = { marks: new Set(), arrows: [] };
      this.anim = opts && opts.anim && last ? [last[0], last[1]] : null;
      this.marks = (opts && opts.marks) || {}; this.badge = (opts && opts.badge) || null;
      this.arrows = (opts && opts.arrows) || (opts && opts.arrow ? [{ from: opts.arrow[0], to: opts.arrow[1] }] : []);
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
        const piece = p ? `<b class="pc ${p === p.toUpperCase() ? "w" : "b"}">${GLYPH[p.toLowerCase()]}︎</b>` : "";
        const badge = this.badge && this.badge.sq === sq ? `<span class="badge c-${this.badge.cls}" title="${esc(this.badge.label || "")}">${ICON[this.badge.cls] || ""}</span>` : "";
        cells.push(`<div class="${cls.join(" ")}" data-sq="${sq}" aria-label="${E.sqName(sq)}${p ? " " + p : ""}">${piece}${coord}${badge}</div>`);
      }
      this.el.innerHTML = cells.join("") + this.arrowSvg();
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
      if ((!this.arrows || !this.arrows.length) && !this.ua.arrows.length) return "";
      const pos = (sq) => { const f = sq & 7, r = sq >> 3; const x = this.orient === "w" ? f : 7 - f, y = this.orient === "w" ? 7 - r : r; return [x * 12.5 + 6.25, y * 12.5 + 6.25]; };
      const uid = this.el.id || "b";
      const all = this.arrows.concat(this.ua.arrows.map((a) => ({ from: a[0], to: a[1], color: "rgba(244,163,0,.85)" })));
      const parts = all.map((a, i) => {
        const [x1, y1] = pos(a.from), [x2, y2] = pos(a.to);
        const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
        const ex = x2 - ux * 3.2, ey = y2 - uy * 3.2, col = a.color || "rgba(224,85,45,.85)", id = `ah-${uid}-${i}`;
        return `<defs><marker id="${id}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${col}"/></marker></defs><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="2.4" stroke-linecap="round" marker-end="url(#${id})"/>`;
      });
      return `<svg class="arrow" viewBox="0 0 100 100" aria-hidden="true">${parts.join("")}</svg>`;
    }
    own(sq) { const p = this.board.b[sq]; return p && (p === p.toUpperCase()) === this.board.white; }
    sqFromEvent(e) { const t = document.elementFromPoint(e.clientX, e.clientY); const c = t && t.closest && t.closest(".sq"); return c && this.el.contains(c) ? +c.dataset.sq : -1; }
    down(e) {
      const c = e.target.closest(".sq"); if (!c) return;
      if (e.button === 2) { this.rfrom = +c.dataset.sq; return; }
      if (e.button === 0 && (this.ua.marks.size || this.ua.arrows.length)) { this.ua = { marks: new Set(), arrows: [] }; this.render(); }
      if (!this.interactive || e.button !== 0) return;
      const sq = +c.dataset.sq;
      if (this.sel >= 0 && sq !== this.sel && !this.own(sq)) { this.tryMove(this.sel, sq); return; }
      if (this.own(sq)) {
        e.preventDefault();
        this.sel = sq; this.render();
        const pc = this.el.querySelector(`[data-sq="${sq}"] .pc`);
        if (pc) {
          const ghost = pc.cloneNode(true); ghost.classList.add("dragpc");
          const size = this.el.getBoundingClientRect().width / 8;
          ghost.style.width = ghost.style.height = size + "px"; ghost.style.fontSize = (size * 0.78) + "px";
          document.body.appendChild(ghost);
          this.drag = { from: sq, ghost, x: e.clientX, y: e.clientY, moved: false, size };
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
      const d = this.drag; this.drag = null; d.ghost.remove();
      const to = this.sqFromEvent(e);
      if (d.moved && to >= 0 && to !== d.from) { this.dragged = true; this.tryMove(d.from, to); this.dragged = false; }
      else this.render();
    }
    key(e) {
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
      box.innerHTML = "<p>Promote to</p>" + ["q", "r", "b", "n"].map((p) => `<button data-p="${p}" class="pc ${white ? "w" : "b"}">${GLYPH[p]}︎</button>`).join("");
      box.hidden = false;
      box.onclick = (e) => { const bt = e.target.closest("button"); if (!bt) return; box.hidden = true; this.onMove(cands.find((m) => m[2] === bt.dataset.p)); };
    }
    flash(kind) { this.el.classList.remove("ok", "no"); void this.el.offsetWidth; this.el.classList.add(kind); }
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
    if (!due.length && !fresh.length) { toast(enabledCourses().length ? "Nothing due. Come back tomorrow, or learn a new line from Courses." : "Add a course to your daily practice first."); go(enabledCourses().length ? "today" : "courses"); return; }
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
    for (const mv of ci.before) { const m = b.parse(mv.san); last = [m[0], m[1]]; b.push(m); }
    S.board = b;
    S.answer = b.parse(ci.move.san);
    const fresh = !cs(id) && !S.shown.has(id) && !ci.cc.course.quizFirst;
    S.mode = fresh ? "learn" : "quiz";
    BV.interactive = true;
    BV.set(b, ci.side, last, fresh ? { arrow: [S.answer[0], S.answer[1]] } : {});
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
    const b = S.board.copy(); moveSound(b, m); b.push(m);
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
      S.auto = setTimeout(() => { const m = S.board.parse(L.moves[S.ply].san); const fast = S.ply < L.start; if (!fast) moveSound(S.board, m); S.board.push(m); S.ply++; BV.set(S.board, L.side, [m[0], m[1]], { anim: !fast }); lineStep(); }, S.ply < L.start ? 250 : 550);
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
      moveSound(S.board, S.answer); S.board.push(S.answer); S.ply++;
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
  const vsRating = (p) => p.n ? 100 * (p.pts - p.exp) / p.n : 0;

  function analyzeGames(text, wanted, progress) {
    return new Promise((resolve) => {
      const raw = E.splitPgn(text).slice(0, 6000);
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
    const id = "my-" + hash(an.user + an.games.length);
    return {
      id, custom: true, name: `My repertoire (${an.user})`, side: "w", kind: "repertoire", level: "Personal", tags: ["your games"],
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

  function loadReviews() {
    try { const o = JSON.parse(localStorage.getItem(REV_KEY) || "null"); if (o && Array.isArray(o.list)) REV = o; } catch (e) { /* none yet */ }
  }
  function saveReviews() {
    REV.list.sort((a, b) => b.when - a.when);
    REV.list = REV.list.slice(0, 400);
    REV.list.forEach((g, i) => { if (i >= 40) delete g.ev; });
    for (let t = 0; t < 6; t++) {
      try { localStorage.setItem(REV_KEY, JSON.stringify(REV)); break; }
      catch (e) { const withEv = REV.list.filter((g) => g.ev); if (!withEv.length) break; withEv.slice(Math.floor(withEv.length / 2)).forEach((g) => delete g.ev); }
    }
    if (store.revRef) { clearTimeout(store.revTimer); store.revTimer = setTimeout(flushReviews, 2500); }
  }
  const stripEv = (g) => { const c = Object.assign({}, g); delete c.ev; return c; };
  async function flushReviews() {
    if (!store.revRef) return;
    try { await store.revRef.set({ v: 1, list: REV.list.slice(0, 150).map(stripEv) }); } catch (e) { /* stays in this browser */ }
  }
  async function connectReviews(db, uid) {
    try {
      const ref = db.doc("data/users/" + uid + "/reviews");
      const snap = await Promise.race([ref.get(), new Promise((_, rej) => setTimeout(() => rej({ code: "timeout" }), 10000))]);
      store.revRef = ref;
      const remote = snap && snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null;
      let added = 0;
      for (const g of (remote && Array.isArray(remote.list) ? remote.list : [])) if (g && g.id && !REV.list.some((x) => x.id === g.id)) { REV.list.push(g); added++; }
      if (added) { saveReviews(); syncMistakes(); if (route === "review") renderReview(); }
      else if (REV.list.length) flushReviews();
    } catch (e) { store.revRef = null; }
  }

  // Stockfish.js 10 (npm "stockfish") runs in a web worker, loaded from a public CDN; a second CDN is the fallback
  const ENGINE_URLS = ["https://cdn.jsdelivr.net/npm/stockfish@10.0.2/src/stockfish.asm.js", "https://unpkg.com/stockfish@10.0.2/src/stockfish.asm.js"];
  function makeWorker() {
    let w = null, cb = null, ecb = null, queue = [], early = [], heard = false, dead = false, i = -1;
    const fail = () => { if (ecb) ecb(new Error("The analysis engine couldn't load. Check your internet connection and try again.")); };
    const next = () => {
      if (dead) return;
      const old = w; w = null; queue = early.slice();
      try { if (old) old.terminate(); } catch (e) { /* gone */ }
      if (++i >= ENGINE_URLS.length) { fail(); return; }
      let nw;
      try { nw = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(ENGINE_URLS[i])});`], { type: "text/javascript" }))); }
      catch (e) { next(); return; }
      w = nw;
      w.onmessage = (e) => { heard = true; if (cb) cb(e.data); };
      w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (!heard) next(); else fail(); };
      const q = queue; queue = []; q.forEach((c) => w.postMessage(c));
    };
    next();
    return {
      post: (c) => { if (!heard) early.push(c); if (w) w.postMessage(c); else queue.push(c); },
      listen: (f) => { cb = f; },
      onError: (f) => { ecb = f; },
      terminate: () => { dead = true; try { if (w) w.terminate(); } catch (e) { /* gone */ } },
    };
  }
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
      time: g.time, speed: g.speed, opening: g.op, link: g.link, me: g.color, clk: g.clk, tc: g.tc };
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
    if (JOB && JOB.kind === "scan") { cancelJob(); toast("Scan paused - open Review to start it again."); }
    const m = Object.assign({}, saved ? stripEv(saved) : {}, meta, { id });
    if (saved && !meta.me && saved.me) m.me = saved.me;
    RV = { id, meta: m, rp, ev: null, rv: null, desc: [], ply: k != null ? clamp(k + 1, 0, rp.moves.length) : 0, flip: false, view: "move", retry: false };
    if (saved && saved.ev && saved.ev.length === rp.moves.length) { RV.ev = saved.ev; finishReview(RV, false); }
    else startAnalysis(RV);
    go("review");
  }
  async function startAnalysis(R) {
    if (JOB && JOB.kind === "review" && JOB.R === R) return;
    cancelJob();
    const job = JOB = { kind: "review", R };
    R.running = true; R.prog = 0; R.error = null; R.ev = null; R.rv = null; R.desc = [];
    if (RV === R && route === "review") renderReview();
    try {
      const ev = await RVW.analyseGame(R.rp, pool(), strength(), (p) => { R.prog = p; if (RV === R) rvProgress(); });
      if (JOB === job) JOB = null;
      R.running = false;
      if (!ev) { if (RV === R && route === "review") renderReview(); return; }
      R.ev = ev; R.meta.str = strength();
      finishReview(R, true);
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
    const g = { id: R.id, when: old ? old.when : Date.now(), str: m.str, white: m.white, black: m.black, wr: m.wr || 0, br: m.br || 0, result: m.result || "*", date: m.date || "",
      time: m.time || "", speed: m.speed || "", opening: m.opening || "", link: m.link || "", me: m.me || null, tc: m.tc || "", clk: m.clk || null,
      sans: R.rp.moves.map((x) => x.san), acc: { w: R.rv.acc.w == null ? null : Math.round(R.rv.acc.w * 10) / 10, b: R.rv.acc.b == null ? null : Math.round(R.rv.acc.b * 10) / 10 },
      counts: R.rv.counts, moments, ev: R.ev };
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

  async function scanGames(n) {
    if (!lastAnalysis) { toast("Import your games on My games first."); go("games"); return; }
    const todo = recentImported().map(metaFromImport).filter((m) => !findReview(gameId(m))).slice(0, n);
    if (!todo.length) { toast("Your latest games are already reviewed."); return; }
    cancelJob();
    const job = JOB = { kind: "scan", total: todo.length, done: 0, prog: 0 };
    renderRvScan();
    for (const meta of todo) {
      if (JOB !== job) return;
      const R = { id: gameId(meta), meta: Object.assign({}, meta), rp: RVW.replay(meta.sans), desc: [] };
      R.meta.id = R.id;
      let ev;
      try { ev = await RVW.analyseGame(R.rp, pool(), strength(), (p) => { job.prog = p; renderRvScan(); }); }
      catch (e) { if (JOB === job) JOB = null; resetEngines(); toast((e && e.message) || "The engine stopped."); renderRvScan(); return; }
      if (!ev || JOB !== job) return;
      R.ev = ev; R.meta.str = strength();
      finishReview(R, true);
      job.done++; job.prog = 0;
      if (route === "review" && !RV) renderRvHub();
    }
    if (JOB === job) JOB = null;
    toast(`Scanned ${todo.length} game${todo.length === 1 ? "" : "s"}`);
    if (route === "review" && !RV) renderRvHub();
  }

  /* --- review screen */
  function renderReview() {
    $("#rv-hub").hidden = !!RV; $("#rv-game").hidden = !RV;
    if (RV) renderRvGame(); else renderRvHub();
  }
  const icon = (cls) => `<i class="ic c-${cls}" aria-hidden="true">${ICON[cls] || ""}</i>`;
  function rvProgress() {
    const el = $("#rv-prog"); if (!el || !RV) return;
    el.value = RV.prog || 0;
    const t = $("#rv-prog-t"); if (t) t.textContent = RV.prog ? `Analysing with Stockfish... ${Math.round(100 * RV.prog)}%` : "Starting the engine...";
  }
  function renderRvGame() {
    const R = RV, m = R.meta, n = R.rp.moves.length, done = !!R.rv;
    const you = (c) => (m.me === c ? ' <span class="you">you</span>' : "");
    $("#rv-head").innerHTML = `<p class="crumb"><a href="#review" data-act="rv-close">All reviews</a></p>
      <h2 class="rv-title">${esc(m.white)}${m.wr ? ` (${m.wr})` : ""}${you("w")} <span class="vs">vs</span> ${esc(m.black)}${m.br ? ` (${m.br})` : ""}${you("b")}</h2>
      <p class="small">${[m.result && m.result !== "*" ? m.result : "", m.opening, m.date, m.speed ? m.speed[0].toUpperCase() + m.speed.slice(1) : ""].filter(Boolean).map(esc).join(" - ")}${m.link ? ` - <a href="${esc(m.link)}" target="_blank" rel="noopener">original game</a>` : ""}</p>
      ${m.me ? "" : `<p class="small">Which side were you? <button class="btn ghost sm" data-act="rv-me" data-c="w">White</button> <button class="btn ghost sm" data-act="rv-me" data-c="b">Black</button></p>`}`;
    // status
    let st = "";
    if (R.running) st = `<div class="panel rv-run"><p id="rv-prog-t">${R.prog ? `Analysing with Stockfish... ${Math.round(100 * R.prog)}%` : "Starting the engine..."}</p><progress id="rv-prog" max="1" value="${R.prog || 0}"></progress><p class="small">You can step through the moves while it works.</p><button class="btn ghost sm" data-act="rv-stop">Stop</button></div>`;
    else if (R.error) st = `<div class="panel"><p>${esc(R.error)}</p><button class="btn" data-act="rv-again">Try again</button></div>`;
    else if (!done) st = `<div class="panel"><p>Analysis stopped.</p><button class="btn" data-act="rv-again">Analyse this game</button></div>`;
    $("#rv-status").innerHTML = st;
    // accuracy + key moments
    if (done) {
      if (!R.phases) {
        R.phases = { w: {}, b: {} };
        R.rv.recs.forEach((r) => { const ph = RVW.phaseOf(R.rp, r.k), o = R.phases[r.color]; (o[ph] = o[ph] || []).push(r.acc); });
      }
      const phTxt = (c) => ["opening", "middlegame", "endgame"].filter((ph) => R.phases[c][ph] && R.phases[c][ph].length >= 2).map((ph) => { const xs = R.phases[c][ph]; return `${ph[0].toUpperCase() + ph.slice(1)} ${Math.round(xs.reduce((x, y) => x + y, 0) / xs.length)}`; }).join(" - ");
      const a = R.rv.acc, cell = (c) => `<div class="acc ${c}${m.me === c ? " me" : ""}"><span>${esc(c === "w" ? m.white : m.black)}${m.me === c ? " (you)" : ""}</span><b>${a[c] == null ? "-" : a[c].toFixed(1)}</b><small>accuracy</small>${phTxt(c) ? `<small class="ph">${esc(phTxt(c))}</small>` : ""}</div>`;
      const keys = R.rv.recs.filter((r) => NOTABLE.includes(r.cls) && (!m.me || r.color === m.me || r.cls === "blunder" || r.cls === "brilliant"));
      $("#rv-acc").innerHTML = `<div class="accs">${cell("w")}${cell("b")}</div>` + (keys.length ? `<p class="small keys-h">Key moments${m.me ? " (yours, plus big swings)" : ""}:</p><div class="keys">${keys.slice(0, 24).map((r) => `<button class="key" data-act="rv-go" data-p="${r.k + 1}" title="${esc(RVW.LABEL[r.cls])}">${icon(r.cls)}${moveNo(r.k)} ${esc(r.san)}</button>`).join("")}</div>` : "");
    } else $("#rv-acc").innerHTML = "";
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
    const cur = $("#rv-moves .cur"); if (cur) { const box = $("#rv-moves"); const top = cur.offsetTop - box.offsetTop; if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = top - box.clientHeight / 2; }
    // classification counts
    $("#rv-counts").innerHTML = done ? `<details class="panel"><summary><b>Move counts</b></summary><table class="rv-ct"><thead><tr><th></th><th>${esc(m.white)}</th><th>${esc(m.black)}</th></tr></thead><tbody>${["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"].map((c) => `<tr><td>${icon(c)} ${esc(RVW.LABEL[c])}</td><td>${R.rv.counts.w[c]}</td><td>${R.rv.counts.b[c]}</td></tr>`).join("")}</tbody></table><p class="small">Engine: Stockfish 10, ${esc((m.str || strength()))} strength (depth ${RVW.STRENGTH[m.str || strength()].depth}). <button class="btn ghost sm" data-act="rv-deeper">Analyse ${m.str === "deep" ? "again" : "deeper"}</button></p></details>` : "";
    $("#rv-graph").innerHTML = done ? graphSvg(R) : "";
    rvBoard();
  }
  function graphSvg(R) {
    const w = R.rv.wWhite, n = w.length - 1, W = 600, H = 110;
    const x = (j) => (n ? (j / n) * W : 0), y = (v) => H - (v / 100) * H;
    const d = `M0,${H} ` + w.map((v, j) => `L${x(j).toFixed(1)},${y(v).toFixed(1)}`).join(" ") + ` L${W},${H} Z`;
    const marks = R.rv.recs.filter((r) => NOTABLE.includes(r.cls)).map((r) => `<circle cx="${x(r.k + 1).toFixed(1)}" cy="${y(w[r.k + 1]).toFixed(1)}" r="4.5" class="gm c-${r.cls}"><title>${esc(moveNo(r.k) + " " + r.san + ": " + RVW.LABEL[r.cls])}</title></circle>`).join("");
    return `<div class="gwrap"><svg viewBox="0 0 ${W} ${H}" class="rv-svg" role="img" aria-label="Evaluation graph: white area is White's winning chances. Click to jump to a move."><rect width="${W}" height="${H}" class="gb"/><path d="${d}" class="gw"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="gmid"/>${marks}<line x1="${x(R.ply).toFixed(1)}" x2="${x(R.ply).toFixed(1)}" y1="0" y2="${H}" class="gcur"/><line x1="-10" x2="-10" y1="0" y2="${H}" class="ghov"/></svg><div class="gtip" hidden></div></div>`;
  }
  function rvBoard() {
    const R = RV, n = R.rp.moves.length, k = R.ply - 1, done = !!R.rv;
    const orient = R.flip ? (R.meta.me === "b" ? "w" : "b") : (R.meta.me === "b" ? "b" : "w");
    const r = done && k >= 0 ? R.rv.recs[k] : null;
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
      if (r) {
        opts.badge = { sq: R.rp.moves[k].m[1], cls: r.cls, label: RVW.LABEL[r.cls] };
        if (RVW.BAD.has(r.cls)) { const bm = RVW.uciMove(R.rp.pos[k].board, r.top); if (bm) opts.arrows = [{ from: bm[0], to: bm[1], color: "rgba(64,150,80,.85)" }]; }
      }
      RB.interactive = false;
    }
    if (R.anim) { opts.anim = true; R.anim = false; }
    RB.set(board, ori, last, opts);
    // eval bar (White's share)
    const bar = $("#rv-bar");
    if (done) {
      const wv = R.rv.wWhite[R.ply];
      bar.hidden = false; bar.classList.toggle("flip", ori === "b");
      bar.querySelector("i").style.height = wv.toFixed(1) + "%";
      const txt = R.ply === 0 ? RVW.evalText(R.ev[0] ? R.ev[0].s : "0", true) : descOf(R, k).evalAfter;
      const sp = bar.querySelector("span"); sp.textContent = txt; sp.className = wv >= 50 ? "wtop" : "btop";
    } else bar.hidden = true;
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
      <div class="row">${showBest ? `<button class="btn ghost sm" data-act="rv-best" aria-pressed="${R.view === "best"}">${R.view === "best" ? "Back to the game move" : "Show best move"}</button>` : ""}${RVW.BAD.has(r.cls) ? `<button class="btn sm" data-act="rv-retry">Retry this move</button>` : ""}${SAMPLE ? `<button class="btn ghost sm" data-act="rv-coach">Ask the coach</button>` : ""}</div>
      <p id="rv-coach-out" class="coach" hidden></p>`;
  }
  function rvGo(p) {
    if (!RV) return;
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
    let wa;
    if (!b.moves().length) wa = b.inCheck() ? 100 : 50;
    else {
      try { const lim = RVW.STRENGTH[R.meta.str || strength()]; const res = await probe().analyse(P.fen, { depth: lim.depth, movetime: lim.movetime, multipv: 1, searchmoves: u }); wa = RVW.winPct(res.lines[0] || { cp: 0 }); }
      catch (e) { PROBE = null; say("The engine isn't available right now."); return; }
    }
    if (RV !== R || !R.retry) return;
    const loss = Math.max(0, r.wb - wa), best = descOf(R, k).bestSan;
    if (loss < 2) { RB.flash("ok"); say(`Excellent! ${san} works as well as the engine's ${best}.`, "okt"); }
    else if (loss < 5) { RB.flash("ok"); say(`Good: ${san} is fine, though ${best} is a little stronger.`, "okt"); }
    else { RB.flash("no"); say(`Not quite: after ${san} your chances would be ${Math.round(wa)}% instead of ${Math.round(r.wb)}%. Try again.`, "not"); setTimeout(() => { if (RV === R && R.retry) { RB.interactive = true; RB.set(P.board.copy(), RB.orient, RB.last, {}); } }, 1600); }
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
    if (JOB && JOB.kind === "scan") {
      const p = (JOB.done + (JOB.prog || 0)) / JOB.total;
      el.innerHTML = `<p class="small">Reviewing game ${Math.min(JOB.total, JOB.done + 1)} of ${JOB.total}...</p><progress max="1" value="${p.toFixed(3)}"></progress><button class="btn ghost sm" data-act="rv-stop">Stop</button>`;
    } else el.innerHTML = lastAnalysis ? `<p class="small">${recentImported().filter((g) => !findReview(gameId(metaFromImport(g)))).length} of your ${lastAnalysis.an.games.length} imported games not reviewed yet.</p>` : `<p class="small">Import your games on <a href="#games">My games</a> first.</p>`;
  }
  function renderRvHub() {
    $$("#rv-str button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === strength()));
    renderRvScan();
    // recent imported games
    const rec = recentImported().slice(0, 12);
    $("#rv-recent").innerHTML = rec.length ? `<ul class="glist">${rec.map((g) => {
      const meta = metaFromImport(g), rv = findReview(gameId(meta)), opp = g.color === "w" ? g.black : g.white, a = rv && rv.acc ? rv.acc[g.color] : null;
      return `<li><span class="res r-${g.res}">${g.res === "W" ? "Win" : g.res === "L" ? "Loss" : "Draw"}</span><span class="gi"><b>vs ${esc(opp)}${g.or ? ` (${g.or})` : ""}</b><small>${esc([g.date, sideName(g.color), familyOf(g.op)].filter(Boolean).join(" - "))}</small></span><span class="accb" title="${a != null ? "Your accuracy" : ""}">${a != null ? a.toFixed(0) + "%" : ""}</span><button class="btn ${rv ? "ghost" : ""} sm" data-act="rv-open-imp" data-id="${esc(gameId(meta))}">${rv ? "Open" : "Review"}</button></li>`;
    }).join("")}</ul>` : `<p class="empty">No games imported yet. Add your Chess.com or Lichess games on <a href="#games">My games</a>, or paste one game below.</p>`;
    // stats over your reviewed games
    const mine = REV.list.filter((g) => g.me);
    const myMoments = [];
    mine.forEach((g) => (g.moments || []).forEach((mo) => { if (mo.color === g.me) myMoments.push({ g, mo }); }));
    const accs = mine.map((g) => g.acc && g.acc[g.me]).filter((x) => x != null);
    const cnt = (c) => myMoments.filter((x) => x.mo.cls === c).length;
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
    // reviewed games
    $("#rv-list").innerHTML = REV.list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Game</th><th>Date</th><th>Result</th><th>Accuracy (W/B)</th><th>Blunders</th><th>Brilliant</th><th></th></tr></thead><tbody>${REV.list.slice(0, 60).map((g) => `<tr><td><button class="lnk" data-act="rv-open" data-id="${esc(g.id)}">${esc(g.white)} vs ${esc(g.black)}</button></td><td>${esc(g.date || "-")}</td><td>${esc(g.result)}</td><td>${g.acc && g.acc.w != null ? g.acc.w.toFixed(0) : "-"} / ${g.acc && g.acc.b != null ? g.acc.b.toFixed(0) : "-"}</td><td>${g.me ? g.counts[g.me].blunder : g.counts.w.blunder + g.counts.b.blunder}</td><td>${g.me ? g.counts[g.me].brilliant : g.counts.w.brilliant + g.counts.b.brilliant}</td><td><button class="btn ghost sm danger" data-act="rv-del" data-id="${esc(g.id)}" aria-label="Delete review">Delete</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">No reviewed games yet.</p>`;
  }
  function rvOpenStored(id, k) {
    const g = findReview(id); if (!g) return;
    openReview({ id: g.id, sans: g.sans, white: g.white, black: g.black, wr: g.wr, br: g.br, result: g.result, date: g.date, time: g.time, speed: g.speed, opening: g.opening, link: g.link, me: g.me, clk: g.clk, tc: g.tc }, k);
  }
  async function restoreImport() {
    let o = null; try { o = JSON.parse(localStorage.getItem(PGN_KEY) || "null"); } catch (e) { /* none */ }
    if (!o || !o.text || lastAnalysis) return;
    const an = await analyzeGames(o.text, o.user || "");
    if (!an.games.length || lastAnalysis) return;
    lastAnalysis = { an, rep: buildReport(an) };
    if ($("#gm-user") && !$("#gm-user").value) $("#gm-user").value = an.user;
    if (route === "games" || (route === "review" && !RV)) render();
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
  function upgradeReviews() {
    let changed = false;
    for (const g of REV.list) {
      if (!g.ev || !g.me || (g.moments || []).every((m) => m.v === 2)) continue;
      try {
        const rp = RVW.replay(g.sans);
        if (g.ev.length !== rp.moves.length) continue;
        const rv = RVW.classify(rp, g.ev, (epd) => bookSet().has(epd)), cache = [];
        const clk = g.clk;
        g.moments = momentsFor(rp, g.ev, rv, g.me, (k) => cache[k] || (cache[k] = RVW.describe(rp, g.ev, rv, k, g.me)));
        g.moments.forEach((m) => { m.clk = clk ? clk[m.k] : null; });
        changed = true;
      } catch (e) { /* keep the old moments */ }
    }
    if (changed) saveReviews();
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
    const rs = REV.list.filter((g) => g.me).map((g) => (g.me === "w" ? g.wr : g.br)).filter((x) => x > 0);
    return rs.length ? clamp(Math.round(rs.reduce((a, b) => a + b, 0) / rs.length), 400, 2600) : 1200;
  }
  function pzRecord(p, ok) {
    const P = state.puz, t = TODAY();
    const it = P.it[p.id] || { e: 2.5, r: 0, i: 0, d: t, n: 0, ok: 0, last: -1 };
    const rated = it.last !== t && p.kind !== "fame";
    let delta = 0;
    if (rated) {
      if (P.r == null) P.r = pzStartRating();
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
    if (PZ.i >= PZ.q.length) { PZ.cur = null; PZ.finished = true; renderPuzzles(); SND.play("ok"); return; }
    const p = PZ.q[PZ.i], b = pzBoardAt(p);
    if (!b) return nextPuzzle();
    const pm = p.k > 0 ? moveFromSan(pzBoardAt({ g: p.g, k: p.k - 1 }) || new E.Board(), p.g.sans[p.k - 1]) : null;
    PZ.cur = { p, start: b.copy(), board: b, step: 0, failed: false, hints: 0, done: false, msg: null, kindMsg: "", again: PZ.q.indexOf(p) < PZ.i, last: pm ? [pm[0], pm[1]] : null };
    PB.interactive = true;
    PB.set(b, p.side, PZ.cur.last, {});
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
    c.msg = null; PB.interactive = true; renderPzSide();
  }
  function pzSay(text, kind, extra) { if (!PZ || !PZ.cur) return; PZ.cur.msg = { text, kind: kind || "", extra: extra || "" }; renderPzSide(); }
  function pzExpected() { const c = PZ.cur, p = c.p; return p.kind === "win" && p.line ? p.line[c.step * 2] : p.kind === "fame" ? p.mo.uci : p.mo.top; }
  async function engineLoss(board, uci, wb) {
    const lim = RVW.STRENGTH[strength()];
    const res = await probe().analyse(board.fen(), { depth: Math.min(lim.depth, 13), movetime: 3000, multipv: 1, searchmoves: uci });
    const wa = RVW.winPct(res.lines[0] || { cp: 0 });
    return { wa, loss: Math.max(0, wb - wa) };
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
        c.board = after; c.busy = true; PB.flash("ok");
        pzSay(`${san} - yes! Keep going.`, "ok");
        setTimeout(() => {
          if (!PZ || PZ.cur !== c) return;
          const rm = RVW.uciMove(c.board, p.line[c.step * 2 + 1]);
          if (!rm) { c.busy = false; return pzSolved(c, san, "", m); }
          const rsan = c.board.san(rm);
          moveSound(c.board, rm); c.board.push(rm); c.last = [rm[0], rm[1]]; c.step++; c.busy = false;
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
      try { res = await engineLoss(before, u, p.mo.wb); } catch (e) { PROBE = null; }
      c.busy = false;
      if (!PZ || PZ.cur !== c) return;
      if (res) {
        if (p.kind === "check" && res.loss < 5) { c.board = after; return pzSolved(c, san, `${san} is safe: your chances stay at ${Math.round(res.wa)}% (the engine's choice was ${p.mo.best}).`, m); }
        if (p.kind === "win" && res.loss < 3 && res.wa >= 60) { c.board = after; return pzSolved(c, san, `${san} works too: your chances are ${Math.round(res.wa)}%.`, m); }
        PB.flash("no"); SND.play("bad"); c.failed = true;
        pzSay(p.kind === "check" ? `${san} still costs you: your chances would drop from ${p.mo.wb}% to ${Math.round(res.wa)}%. Try again.` : `${san} isn't the win: your chances would be ${Math.round(res.wa)}% instead of ${p.mo.wb}%. Try again.`, "no", "retry");
        return undo(1400);
      }
    }
    PB.flash("no"); SND.play("bad"); c.failed = true;
    pzSay(p.kind === "fame" ? `Not this one. Try again.` : `${san} isn't it. Try again.`, "no", "retry");
    undo(1100);
  }
  function pzSolved(c, san, note, m) {
    const p = c.p; c.done = true; PB.interactive = false; PB.flash("ok"); SND.play("ok");
    const clean = !c.failed && !c.hints;
    const res = c.again ? { delta: 0, rated: false } : pzRecord(p, clean);
    if (clean) PZ.solved++;
    if (!clean && !c.again && p.kind !== "fame") PZ.retry.push(p);
    PZ.results.push({ p, ok: clean, delta: res.delta });
    const head = p.kind === "fame" ? `${san} - you found it again!` : clean ? `${san} - solved!` : `${san} - solved, with help.`;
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
      moveSound(b, m); b.push(m); i++;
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
      const tip = p.kind === "fame" ? `It was a ${RVW.LABEL[p.mo.cls].toLowerCase()} move${p.mo.sac ? `: you gave up your ${RVW.PIECE[p.mo.sac]}` : ""}.` : (RVW.THEMES[p.theme] || {}).tip || "Look at checks, captures and threats.";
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
    const tick = () => {
      if (!PZ || PZ.cur !== c || i >= sans.length) return;
      const m = moveFromSan(b, sans[i]); if (!m) return;
      moveSound(b, m); b.push(m);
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
      h += `<div class="${cls.join(" ")}">${p ? `<b class="pc ${p === p.toUpperCase() ? "w" : "b"}">${GLYPH[p.toLowerCase()]}︎</b>` : ""}${badge && badge.sq === sq ? `<span class="badge c-${badge.cls}">${ICON[badge.cls]}</span>` : ""}</div>`;
    }
    return `<div class="board mini-b" aria-hidden="true">${h}</div>`;
  }
  function renderPuzzles() {
    const playing = !!(PZ && (PZ.cur || PZ.finished));
    $("#pz-hub").hidden = playing; $("#pz-play").hidden = !playing;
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
    const ctx = p.kind === "fame" ? `Your ${RVW.LABEL[p.mo.cls].toLowerCase()} move vs ${p.opp}${g.date ? " (" + g.date + ")" : ""}` : `vs ${p.opp}${g.date ? " (" + g.date + ")" : ""}, move ${moveNo(p.k)}`;
    const task = p.kind === "check" ? `You played ${p.mo.san} here and it was a ${p.mo.cls}. Find a move that keeps your position.` :
      p.kind === "win" ? `Your opponent just slipped and you missed it. Find the ${p.mate ? "mate" : "winning move"}${p.n > 1 ? ` (${Math.ceil(p.n / 2)} moves)` : ""}.` :
      `You found a ${RVW.LABEL[p.mo.cls].toLowerCase()} move here. Can you find it again?`;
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
  function renderPzHub() {
    const all = allPuzzles(), P = state.puz;
    const cnt = (k) => all.filter((p) => p.kind === k).length, due = (k) => all.filter((p) => (!k || p.kind === k) && pzDue(p)).length, fresh = (k) => all.filter((p) => (!k || p.kind === k) && !pzItem(p.id)).length;
    $("#pz-empty").hidden = !!all.length; $("#pz-body").hidden = !all.length;
    if (!all.length) return;
    // rating
    $("#pz-r").textContent = P.r != null ? P.r : "-";
    const wk = P.hist.filter((h) => h[0] >= TODAY() - 7), ch = P.r != null && wk.length ? P.r - (P.hist.filter((h) => h[0] < TODAY() - 7).slice(-1)[0] || P.hist[0])[1] : 0;
    $("#pz-rnote").textContent = P.r == null ? "Solve your first puzzle to get a rating." : `${P.n} puzzles rated${ch ? ` - ${ch > 0 ? "+" : ""}${ch} in the last 7 days` : ""}.`;
    const pts = P.hist.map(([d, r]) => ({ y: r, label: fmtDay(d) }));
    if (pts.length >= 2) { $("#pz-chart").hidden = false; lineChart($("#pz-chart"), pts, { name: "Puzzle rating by day", h: 150 }); $("#pz-table").innerHTML = `<table><thead><tr><th>Day</th><th>Rating</th></tr></thead><tbody>${P.hist.slice(-30).reverse().map(([d, r]) => `<tr><td>${esc(fmtDay(d))}</td><td>${r}</td></tr>`).join("")}</tbody></table>`; $("#pz-tablebox").hidden = false; }
    else { $("#pz-chart").hidden = true; $("#pz-tablebox").hidden = true; }
    // today's set
    $("#pz-today").textContent = `${all.filter((p) => p.kind !== "fame" && pzDue(p)).length} due for review, ${all.filter((p) => p.kind !== "fame" && !pzItem(p.id)).length} new. A set is up to 10 puzzles, mixed from your blunders and misses.`;
    // modes
    $("#pz-modes").innerHTML = ["check", "win", "fame"].map((k) => {
      const ths = Object.values(themeStats()).filter((t) => t.kind === k && t.tries), sc = ths.length ? ths.reduce((a, t) => a + t.score * t.tries, 0) / ths.reduce((a, t) => a + t.tries, 0) : null;
      const fameSolved = all.filter((p) => p.kind === "fame" && P.fame[p.id]).length;
      return `<div class="panel pzm"><h3>${esc(KIND[k].name)}</h3><p class="small">${esc(KIND[k].blurb)}</p><p class="pzn"><b>${cnt(k)}</b> puzzles${k !== "fame" ? ` - ${due(k)} due` : ` - ${fameSolved} found again`}</p>
        ${k !== "fame" ? `<div class="meter"><span class="bar"><i style="width:${sc == null ? 0 : Math.round(sc * 100)}%"></i></span><small>${sc == null ? "not tried yet" : Math.round(sc * 100) + "% solved first try"}</small></div>` : ""}
        <button class="btn ${cnt(k) ? "" : "ghost"}" data-act="pz-kind" data-k="${k}" ${cnt(k) ? "" : "disabled"}>${esc(KIND[k].verb)}</button></div>`;
    }).join("");
    // themes
    const ts = Object.values(themeStats()).sort((a, b) => b.n - a.n);
    $("#pz-themes").innerHTML = ts.length ? ts.map((t) => {
      const T = RVW.THEMES[t.theme] || { name: t.theme, tip: "" };
      return `<li><div><b>${esc(T.name)}</b> <small>${t.n} puzzle${t.n === 1 ? "" : "s"} - ${t.kind === "check" ? "blunders" : "missed wins"}</small><p class="small">${esc(T.tip)}</p></div>
        <div class="meter"><span class="bar"><i style="width:${t.score == null ? 0 : Math.round(t.score * 100)}%"></i></span><small>${t.score == null ? "not tried" : `${Math.round(t.score * 100)}% of last ${t.tries}${t.trend > 0.1 ? " - improving" : t.trend < -0.1 ? " - slipping" : ""}`}</small></div>
        <button class="btn ghost sm" data-act="pz-theme" data-t="${esc(t.theme)}">Train</button></li>`;
    }).join("") : `<li class="empty">No blunders or misses yet.</li>`;
    // hall of fame
    const fame = all.filter((p) => p.kind === "fame").sort((a, b) => (a.mo.cls === "brilliant" ? 0 : 1) - (b.mo.cls === "brilliant" ? 0 : 1) || (b.g.date || "").localeCompare(a.g.date || ""));
    $("#pz-fame").innerHTML = fame.length ? fame.slice(0, 18).map((p) => {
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
      let text = "";
      if (site === "lichess") {
        say(`Downloading your last ${n} games from Lichess...`);
        text = await getText(liGames(u, n));
      } else {
        say("Finding your Chess.com game archive...");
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
      const games = (text.match(/^\[Event /gm) || []).length;
      if (!games) { say(`No games found for "${u}" on ${SITE_NAME[site]}.`); return; }
      say(`Got ${games} games from ${SITE_NAME[site]}. Analysing...`);
      await runImport(text);
      say(`Done: ${games} games from ${SITE_NAME[site]}. They're kept in this browser; press "Get my games" again any time to refresh.`);
    } catch (e) {
      if (e && e.code === 404) st.innerHTML = `<p class="small">${SITE_NAME[site]} has no player called "${esc(u)}". Check the spelling${site === "chesscom" ? " (your Chess.com name, not your email)" : ""}.</p>`;
      else if (e && e.code === 429) st.innerHTML = `<p class="small">${SITE_NAME[site]} says it's busy. Wait a minute and try again.</p>`;
      else st.innerHTML = `<p class="small">This page couldn't download from ${SITE_NAME[site]} directly${window.claude ? " (pages shown inside Claude can't contact other websites)" : ""}. Download your games with ${site === "lichess" ? "this link" : "one click per month"}, then drop the file${site === "lichess" ? "" : "s"} in the box on the right:</p>${fallbackLinks(site, u, n)}`;
    } finally { FETCHING = false; $("#gm-fetch").disabled = false; }
  }
  /* ------------------------------------------------------------ rendering */
  let route = "today", lastAnalysis = null;
  const views = ["today", "courses", "practice", "games", "review", "puzzles", "progress", "prefs", "quiz"];
  function go(r) { if (location.hash !== "#" + r) { location.hash = r; } else render(); }
  function readRoute() { const h = (location.hash || "").slice(1); route = h && (views.includes(h) || h.startsWith("course-")) ? h : "today"; }
  window.addEventListener("hashchange", () => { readRoute(); render(); });

  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 3200); }
  function fbHtml(f) { return `<p>${esc(f.text)}</p>` + (f.comment ? `<p class="why">${esc(f.comment)}</p>` : ""); }
  function feedback(text, kind, comment) {
    if (S) S.fb = { text, kind: kind || "", comment: comment || "" };
    const el = $("#fb"); if (!el) return;
    el.className = "fb " + (kind || "");
    el.innerHTML = fbHtml({ text, comment });
  }

  function render() {
    document.body.dataset.board = state.settings.theme;
    if (route !== "puzzles" && PZ && PZ.finished) PZ = null;
    $$(".nav a").forEach((a) => a.setAttribute("aria-current", (route === a.getAttribute("href").slice(1) || (route.startsWith("course-") && a.getAttribute("href") === "#courses")) ? "page" : "false"));
    $$(".view").forEach((v) => (v.hidden = true));
    const name = route.startsWith("course-") ? "course" : route;
    const v = $("#v-" + name); if (v) v.hidden = false;
    ({ today: renderToday, courses: renderCourses, course: renderCourse, practice: renderPractice, games: renderGames, review: renderReview, puzzles: renderPuzzles, progress: renderProgress, prefs: renderPrefs, quiz: renderQuiz })[name]();
    renderTop();
  }

  function renderTop() {
    const d = dayRec(), goal = state.settings.goal, pct = clamp(d.done / goal, 0, 1);
    $("#ring").style.setProperty("--p", pct);
    $("#ring-n").textContent = `${d.done}/${goal}`;
    $("#streak").textContent = streak();
  }

  function renderToday() {
    const due = dueIds().length, fresh = Math.min(newLeft(), newIds(null, 999).length), d = dayRec();
    const en = enabledCourses();
    $("#t-due").textContent = due; $("#t-new").textContent = fresh; $("#t-streak").textContent = streak();
    $("#t-goal").textContent = `${d.done} of ${state.settings.goal} moves today`;
    const btn = $("#t-start");
    btn.textContent = due + fresh ? `Start practice (${due + fresh})` : en.length ? "All done for today" : "Pick your first course";
    btn.disabled = !!en.length && !(due + fresh);
    $("#t-msg").textContent = !en.length ? "Add one White and one Black course to your daily practice to begin." :
      due + fresh ? (due ? `${due} move${due === 1 ? "" : "s"} to review before ${fresh ? `${fresh} new ones.` : "you're done."}` : `${fresh} new move${fresh === 1 ? "" : "s"} to learn.`) :
        "You've done today's reviews. Drill a full line or try the quiz to keep sharp.";
    // mini board preview: next card or opening of the day
    const ids = dueIds().concat(newIds(null, 1));
    const pv = ids.length ? cardInfo(ids[0]) : null;
    const pb = new E.Board(); let last = null;
    const shown = pv ? pv.before : ootd().L.moves.slice(0, 8);
    shown.forEach((mv) => { const m = pb.parse(mv.san); last = [m[0], m[1]]; pb.push(m); });
    TB.interactive = false; TB.set(pb, pv ? pv.side : ootd().L.side, last, {});
    $("#t-preview").textContent = pv ? `Next up: ${pv.cc.course.name}${pv.cc.course.kind === "pack" ? " - " + pv.L.name : ""}` : `Opening of the day: ${ootd().cc.course.name} - ${ootd().L.name}`;
    // your courses
    $("#t-courses").innerHTML = en.length ? en.map((cc) => { const s = courseStats(cc); return `<li><a href="#course-${esc(cc.course.id)}">${esc(cc.course.name)}</a><span class="bar"><i style="width:${(100 * (s.learned + s.learning * 0.4) / Math.max(1, s.total)).toFixed(1)}%"></i></span><small>${s.learned + s.learning}/${s.total}${s.due ? ` - ${s.due} due` : ""}</small></li>`; }).join("") : `<li class="empty">No courses yet. <a href="#courses">Browse courses</a></li>`;
    const o = ootd();
    $("#t-ootd").innerHTML = `<p class="small">Opening of the day</p><h3>${esc(o.cc.course.name)}: ${esc(o.L.name)}</h3><p class="mv">${esc(E.numbered(o.L.moves.map((m) => m.san)))}</p><p>${esc(o.cc.course.blurb)}</p><button class="btn ghost" data-act="study" data-c="${esc(o.cc.course.id)}" data-l="${o.L.idx}">Study this line</button>`;
    heatmap($("#t-heat"), 18);
    const pzl = allPuzzles(), pzDueN = pzl.filter((p) => pzDue(p)).length, pzNew = pzl.filter((p) => !pzItem(p.id) && p.kind !== "fame").length;
    $("#t-pz").innerHTML = pzl.length ? `<h3>Puzzles from your games</h3><p>${pzDueN} due, ${pzNew} new${state.puz.r != null ? ` - your puzzle rating is <b>${state.puz.r}</b>` : ""}.</p><p class="small">Blunder checks, missed wins and your own best moves.</p><button class="btn ghost" data-act="pz-daily">Solve today's puzzles</button>`
      : `<h3>Puzzles from your games</h3><p>Review your games and every blunder and missed win turns into a puzzle made for you.</p><a class="btn ghost" href="#review">Review my games</a>`;
    const qd = state.quiz[dayKey(TODAY())];
    $("#t-quiz").textContent = qd && qd.done ? `Today's quiz: ${qd.score}/5. New questions tomorrow.` : "Five positions from famous openings. Can you name them?";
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
      html += `<i class="h${lvl}" title="${fmtDay(n)}: ${v} moves"></i>`;
    }
    el.innerHTML = html;
    el.style.setProperty("--weeks", Math.ceil((t - start + 1) / 7));
  }

  let cFilter = "all", cSearch = "";
  function renderCourses() {
    const list = COURSES.filter((cc) => {
      const c = cc.course;
      if (cFilter === "w" && c.side !== "w") return false;
      if (cFilter === "b" && c.side !== "b") return false;
      if (cFilter === "pack" && c.kind !== "pack") return false;
      if (cFilter === "mine" && !c.custom) return false;
      const q = cSearch.toLowerCase();
      return !q || (c.name + " " + c.blurb + " " + c.tags.join(" ") + " " + c.lines.map((l) => l.name).join(" ")).toLowerCase().includes(q);
    });
    $$("#c-filter button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === cFilter));
    $("#c-list").innerHTML = list.map((cc) => {
      const c = cc.course, s = courseStats(cc), on = !!state.enabled[c.id];
      const sideTxt = c.lines.some((l) => (l.side || c.side) !== c.side) ? "Both" : c.side === "w" ? "White" : "Black";
      return `<article class="card ${on ? "on" : ""}">
        <header><span class="side s-${sideTxt.toLowerCase()}">${sideTxt}</span><span class="lvl">${esc(c.level)}</span></header>
        <h3><a href="#course-${esc(c.id)}">${esc(c.name)}</a></h3>
        <p>${esc(c.blurb)}</p>
        <p class="tags">${c.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</p>
        <div class="prog"><span class="bar"><i style="width:${(100 * s.learned / Math.max(1, s.total)).toFixed(1)}%"></i><i class="b2" style="width:${(100 * s.learning / Math.max(1, s.total)).toFixed(1)}%"></i></span><small>${s.learned} learned, ${s.learning} learning, ${s.fresh} new - ${c.lines.length} lines</small></div>
        <footer><button class="btn ${on ? "ghost" : ""}" data-act="toggle" data-c="${esc(c.id)}">${on ? "In daily practice" : "Add to daily practice"}</button><a class="btn ghost" href="#course-${esc(c.id)}">Open</a></footer>
      </article>`;
    }).join("") || `<p class="empty">No course matches. Try another filter.</p>`;
  }

  let studyPos = { c: null, l: 0, ply: 0 }, studyAnim = false;
  function studyStep(L, np) {
    if (np === studyPos.ply + 1) { const b = new E.Board(); for (let i = 0; i < studyPos.ply; i++) b.push(b.parse(L.moves[i].san)); moveSound(b, b.parse(L.moves[studyPos.ply].san)); studyAnim = true; }
    studyPos.ply = np; renderCourse();
  }
  function renderCourse() {
    const id = route.slice(7), cc = byId.get(id);
    $("#co-missing").hidden = !!cc; $("#co-body").hidden = !cc;
    if (!cc) return;
    const c = cc.course, s = courseStats(cc), on = !!state.enabled[c.id];
    if (studyPos.c !== id) studyPos = { c: id, l: 0, ply: Math.min(cc.lines[0].moves.length, cc.lines[0].start || 0) };
    const L = cc.lines[studyPos.l];
    $("#co-head").innerHTML = `<p class="crumb"><a href="#courses">Courses</a></p><h2>${esc(c.name)}</h2><p>${esc(c.blurb)}</p>
      <div class="row"><button class="btn" data-act="course-practice" data-c="${esc(id)}">${s.due ? `Review ${s.due} due` : "Learn new moves"}</button>
      <button class="btn ghost" data-act="toggle" data-c="${esc(id)}">${on ? "Remove from daily practice" : "Add to daily practice"}</button>
      ${c.custom ? `<button class="btn ghost danger" data-act="del-custom" data-c="${esc(id)}">Delete this course</button>` : ""}</div>
      <p class="small">${s.learned} learned, ${s.learning} learning, ${s.fresh} new out of ${s.total} moves to know.</p>`;
    $("#co-lines").innerHTML = cc.lines.map((x, i) => `<li><button class="ln ${i === studyPos.l ? "cur" : ""}" data-act="pick-line" data-l="${i}"><b>${esc(x.name)}</b><small>${x.side === "w" ? "White" : "Black"} - ${Math.ceil(x.moves.length / 2)} moves</small></button></li>`).join("");
    const b = new E.Board(); let last = null;
    for (let i = 0; i < studyPos.ply; i++) { const m = b.parse(L.moves[i].san); last = [m[0], m[1]]; b.push(m); }
    CB.interactive = false; CB.set(b, L.side, last, { anim: studyAnim }); studyAnim = false;
    $("#co-title").textContent = L.name;
    $("#co-moves").innerHTML = L.moves.map((m, i) => `${i % 2 === 0 ? `<span class="num">${i / 2 + 1}.</span>` : ""}<button class="mv ${i === studyPos.ply - 1 ? "cur" : ""} ${(i % 2 === 0) === (L.side === "w") && i >= L.start ? "mine" : ""}" data-act="jump" data-p="${i + 1}">${esc(m.san)}</button>`).join(" ");
    const cm = studyPos.ply > 0 ? L.moves[studyPos.ply - 1].comment : "";
    $("#co-comment").textContent = studyPos.ply === 0 ? (L.start ? `Starts after ${E.numbered(L.moves.slice(0, L.start).map((m) => m.san))}. Use the arrows to step through.` : "Use the arrows (or your arrow keys) to step through the line.") : (cm || "");
    $("#co-step").textContent = `${studyPos.ply}/${L.moves.length}`;
  }

  function renderPractice() {
    const box = $("#p-side");
    if (!S) {
      $("#p-title").textContent = "Practice";
      BV.interactive = false; BV.set(new E.Board(), "w", null, {});
      box.innerHTML = `<p>No session running.</p><button class="btn" data-act="daily">Start today's practice</button>`;
      return;
    }
    $("#p-title").textContent = S.title;
    if (S.finished) {
      const pct = S.done ? Math.round(100 * S.ok / S.done) : 0;
      box.innerHTML = S.kind === "line"
        ? `<h3>Line complete</h3><p class="big">${S.ok}/${S.done}</p><p>${S.mistakes.length ? "To review: " + esc(S.mistakes.join(", ")) : "Perfect run!"}</p><div class="row"><button class="btn" data-act="line-again">Drill again</button><a class="btn ghost" href="#course-${esc(S.cc.course.id)}">Back to course</a></div>`
        : `<h3>Session complete</h3><p class="big">${S.ok}/${S.done}</p><p>${pct}% correct first time or after one slip. ${dueIds().length ? dueIds().length + " still due." : "Nothing else due today."}</p><p class="small">Due tomorrow: ${forecast(1)[1]}</p><div class="row"><button class="btn" data-act="daily">Keep going</button><a class="btn ghost" href="#today">Back to today</a></div>`;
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
    $("#g-courses").innerHTML = COURSES.filter((cc) => cc.order.some((id) => state.cards[id])).map((cc) => { const s = courseStats(cc); return `<li><a href="#course-${esc(cc.course.id)}">${esc(cc.course.name)}</a><span class="bar"><i style="width:${(100 * s.learned / Math.max(1, s.total)).toFixed(1)}%"></i><i class="b2" style="width:${(100 * s.learning / Math.max(1, s.total)).toFixed(1)}%"></i></span><small>${s.learned}/${s.total}</small></li>`; }).join("") || `<li class="empty">Start a course and your progress shows here.</li>`;
    const tough = Object.entries(state.cards).filter(([id, s]) => s.l > 0 && cardInfo(id)).sort((a, b) => b[1].l - a[1].l || a[1].e - b[1].e).slice(0, 8);
    $("#g-tough").innerHTML = tough.length ? tough.map(([id, s]) => { const ci = cardInfo(id); return `<li><b>${esc(E.numbered([ci.move.san], ci.ply))}</b> after ${esc(E.numbered(ci.before.slice(-4).map((m) => m.san), Math.max(0, ci.ply - 4))) || "the start"} <small>${esc(ci.cc.course.name)} - missed ${s.l}x</small></li>`; }).join("") : `<li class="empty">No trouble spots yet.</li>`;
    $("#g-tough-btn").hidden = !tough.length;
    $("#g-total").textContent = `${learned + learning} of ${total} moves across all courses started.`;
  }

  function renderPrefs() {
    const st = state.settings;
    $("#s-goal").value = st.goal; $("#s-new").value = st.newPerDay; $("#s-auto").checked = st.autoNext; $("#s-coords").checked = st.coords; $("#s-sound").checked = st.sound !== false;
    $$("#s-theme button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.t === st.theme));
    $("#s-store").textContent = store.mode === "account" ? "Your progress is saved to your Claude account, so it follows you between devices." : "Your progress is saved in this browser only. Use backups to move it.";
  }

  let quiz = null;
  function renderQuiz() {
    if (!quiz) { quiz = { qs: quizSet(), i: 0, score: 0, answered: false }; }
    const q = quiz.qs[quiz.i];
    if (!q) {
      const k = dayKey(TODAY());
      if (!quiz.saved) { quiz.saved = true; const prev = state.quiz[k]; state.quiz[k] = { done: true, score: Math.max(quiz.score, prev && prev.score || 0) }; touch(); }
      $("#q-area").innerHTML = `<h3>Quiz done</h3><p class="big">${quiz.score}/5</p><p>New positions tomorrow. Study any line you missed from its course.</p><div class="row"><button class="btn" data-act="quiz-again">Try again</button><a class="btn ghost" href="#today">Back to today</a></div>`;
      QB.set(new E.Board(), "w", null, {});
      return;
    }
    const b = new E.Board(); let last = null;
    q.moves.forEach((mv) => { const m = b.parse(mv.san); last = [m[0], m[1]]; b.push(m); });
    QB.interactive = false; QB.set(b, q.side, last, {});
    $("#q-area").innerHTML = `<p class="ctx">Question ${quiz.i + 1} of ${quiz.qs.length} - score ${quiz.score}</p><p class="mv">${esc(E.numbered(q.moves.map((m) => m.san)))}</p><p>Which opening is this?</p>
      <div class="opts">${q.opts.map((o) => `<button class="btn ghost opt" data-act="quiz-pick" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div><p id="q-fb" class="small"></p>`;
  }

  function renderGames() {
    renderGmSite();
    const r = lastAnalysis, out = $("#gm-out");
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
      <section class="panel"><h3>${esc(r.an.user)}: ${r.an.games.length} games analysed</h3>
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
      <section class="panel"><h3>Courses that match your games</h3>
        ${st.matches.length ? `<ul class="plain">${st.matches.slice(0, 5).map((m) => `<li><a href="#course-${esc(m.cc.course.id)}">${esc(m.cc.course.name)}</a> - your games reach its positions in ${m.games} games ${state.enabled[m.cc.course.id] ? "(in your practice)" : `<button class="btn ghost sm" data-act="toggle" data-c="${esc(m.cc.course.id)}">Add</button>`}</li>`).join("")}</ul>` : `<p>None of the built-in courses match your games yet - browse Courses for ideas.</p>`}</section>
      <section class="panel"><h3>Turn your games into training</h3><p>Build a course from your own most-played lines so your usual moves become automatic.</p>
        <button class="btn" data-act="build-mine">Build "My repertoire" course</button></section>
      <section class="panel"><h3>Check your games for blunders and brilliant moves</h3><p>Game review runs Stockfish over every move: accuracy, best moves, blunders and the chances you missed. Your mistakes become practice positions.</p>
        <div class="row"><a class="btn" href="#review">Open game review</a><button class="btn ghost" data-act="rv-scan-go">Scan my latest 10 games</button></div></section>`;
  }

  /* ------------------------------------------------------------ events */
  document.addEventListener("click", (e) => {
    const nav = e.target.closest(".nav a");
    if (nav) {
      const h = nav.getAttribute("href");
      if (h === "#review" && RV && route === "review") { RV = null; render(); }
      if (h === "#puzzles" && PZ && route === "puzzles") { PZ = null; render(); }
    }
    const el = e.target.closest("[data-act]"); if (!el) return;
    const a = el.dataset.act;
    if (a === "daily") startDaily();
    else if (a === "toggle") { const id = el.dataset.c; state.enabled[id] = !state.enabled[id]; touch(); toast(state.enabled[id] ? "Added to daily practice" : "Removed from daily practice"); render(); }
    else if (a === "course-practice") startCourse(el.dataset.c);
    else if (a === "study") { studyPos = { c: el.dataset.c, l: +el.dataset.l, ply: 0 }; go("course-" + el.dataset.c); }
    else if (a === "pick-line") { const cc = byId.get(studyPos.c); studyPos.l = +el.dataset.l; studyPos.ply = cc.lines[studyPos.l].start || 0; renderCourse(); }
    else if (a === "jump") { studyPos.ply = +el.dataset.p; renderCourse(); }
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
    else if (a === "del-custom") { confirmBox("Delete this course and its progress?", () => { const id = el.dataset.c; state.custom = state.custom.filter((x) => x.id !== id); delete state.enabled[id]; for (const k of Object.keys(state.cards)) if (k.startsWith(id + "|")) delete state.cards[k]; touch(); rebuildCourses(); go("courses"); }); }
    else if (a === "theme") { state.settings.theme = el.dataset.t; touch(); render(); }
    else if (a === "gm-site") { state.settings.site = el.dataset.s; touch(); renderGmSite(); const u = (state.settings.users || {})[el.dataset.s]; $("#gm-user").value = u || ""; $("#gm-fetchst").innerHTML = ""; }
    else if (a === "gm-fetch") { if (RUN_IMPORT) fetchMyGames(RUN_IMPORT); }
    else if (a === "rv-go") rvGo(+el.dataset.p);
    else if (a === "rv-step") { if (RV) rvGo(RV.ply + (+el.dataset.d)); }
    else if (a === "rv-flip") { if (RV) { RV.flip = !RV.flip; rvBoard(); } }
    else if (a === "rv-close") { e.preventDefault(); RV = null; go("review"); }
    else if (a === "rv-stop") { cancelJob(); render(); }
    else if (a === "rv-again") { if (RV) startAnalysis(RV); }
    else if (a === "rv-deeper") { if (RV) { if (state.settings.reviewStrength !== "deep") { state.settings.reviewStrength = state.settings.reviewStrength === "fast" ? "standard" : "deep"; touch(); } startAnalysis(RV); } }
    else if (a === "rv-me") { if (RV) { RV.meta.me = el.dataset.c; RV.desc = []; if (RV.rv) storeReview(RV); renderRvGame(); } }
    else if (a === "rv-best") { if (RV) { RV.view = RV.view === "best" ? "move" : "best"; rvBoard(); } }
    else if (a === "rv-retry") { if (RV && RV.rv) { RV.retry = true; RV.retryMsg = ""; RV.view = "move"; rvBoard(); $("#rboard").focus({ preventScroll: true }); } }
    else if (a === "rv-retry-end") { if (RV) { RV.retry = false; RV.retryMsg = ""; rvBoard(); } }
    else if (a === "rv-retry-show") { if (RV) { RV.retry = false; RV.view = "best"; rvBoard(); } }
    else if (a === "rv-coach") rvCoach();
    else if (a === "rv-open") rvOpenStored(el.dataset.id);
    else if (a === "rv-moment") rvOpenStored(el.dataset.id, +el.dataset.k);
    else if (a === "rv-open-imp") { const g = recentImported().find((x) => gameId(metaFromImport(x)) === el.dataset.id); if (g) openReview(metaFromImport(g)); }
    else if (a === "rv-scan") scanGames(+($("#rv-n").value) || 10);
    else if (a === "rv-scan-go") { go("review"); scanGames(10); }
    else if (a === "rv-strength") { state.settings.reviewStrength = el.dataset.s; touch(); renderRvHub(); }
    else if (a === "rv-filter") { rvFilter = el.dataset.f; renderRvHub(); }
    else if (a === "rv-practise") { RV = null; go("puzzles"); }
    else if (a === "pz-daily") startPuzzles({ size: 10 }, "Today's puzzles");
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
    else if (a === "rv-del") confirmBox("Delete this game review?", () => { REV.list = REV.list.filter((g) => g.id !== el.dataset.id); saveReviews(); syncMistakes(); renderRvHub(); });
    else if (a === "export") exportBackup();
    else if (a === "reset") confirmBox("Erase all progress, streaks and imported courses?", () => { const keep = state.settings; state = DEFAULT(); state.settings = keep; touch(); rebuildCourses(); render(); toast("Progress erased"); });
  });
  document.addEventListener("keydown", (e) => {
    if (route.startsWith("course-") && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.activeElement.closest(".board")) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const L = byId.get(studyPos.c).lines[studyPos.l]; studyStep(L, clamp(studyPos.ply + (e.key === "ArrowRight" ? 1 : -1), 0, L.moves.length)); }
    }
    if (route === "practice" && e.key === "Enter" && $("#next") && !$("#next").hidden && document.activeElement !== $("#next")) { e.preventDefault(); $("#next").click(); }
    if (route === "puzzles" && e.key === "Enter" && $("#pz-next") && document.activeElement !== $("#pz-next")) { e.preventDefault(); nextPuzzle(); }
    if (route === "review" && RV && !RV.retry && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      const d = { ArrowRight: 1, ArrowLeft: -1, Home: -9999, End: 9999 }[e.key];
      if (d) { e.preventDefault(); rvGo(RV.ply + d); }
    }
  });

  function confirmBox(text, yes) {
    const d = $("#confirm"); $("#confirm-t").textContent = text; d.hidden = false;
    $("#confirm-yes").onclick = () => { d.hidden = true; yes(); };
    $("#confirm-no").onclick = () => { d.hidden = true; };
  }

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
    $("#c-search").addEventListener("input", (e) => { cSearch = e.target.value; renderCourses(); });
    $("#t-start").addEventListener("click", () => (enabledCourses().length ? startDaily() : go("courses")));
    $("#s-goal").addEventListener("change", (e) => { state.settings.goal = clamp(+e.target.value || 20, 5, 200); touch(); renderTop(); });
    $("#s-new").addEventListener("change", (e) => { state.settings.newPerDay = clamp(+e.target.value || 8, 0, 50); touch(); });
    $("#s-auto").addEventListener("change", (e) => { state.settings.autoNext = e.target.checked; touch(); });
    $("#s-coords").addEventListener("change", (e) => { state.settings.coords = e.target.checked; touch(); });
    $("#s-sound").addEventListener("change", (e) => { state.settings.sound = e.target.checked; touch(); if (e.target.checked) SND.play("move"); });
    $("#s-import").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = normalize(JSON.parse(await f.text()));
        if (!data.cards) throw new Error("not a backup");
        confirmBox("Replace your current progress with this backup?", () => { state = data; touch(); rebuildCourses(); render(); toast("Backup restored"); });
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
      const an = await analyzeGames(trimmed, $("#gm-user").value, (p) => (prog.value = p));
      prog.hidden = true;
      if (!an.games.length) {
        $("#gm-out").innerHTML = `<p class="empty">No finished standard games for "${esc(an.user || "?")}" in that file. ${an.names.length ? "Names found: " + an.names.map(([n, c]) => `${esc(n)} (${c})`).join(", ") + ". Type yours in the username box." : ""}</p>`;
        return;
      }
      $("#gm-user").value = an.user;
      lastAnalysis = { an, rep: buildReport(an) };
      try { if (trimmed.length < 2500000) localStorage.setItem(PGN_KEY, JSON.stringify({ user: an.user, text: trimmed })); } catch (err) { /* too big to keep */ }
      renderGames();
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
  let TB, CB, QB;
  function boot() {
    const local = loadLocal();
    state = normalize(local || DEFAULT());
    rebuildCourses();
    BV = new BoardView($("#board"), onBoardMove);
    TB = new BoardView($("#tboard"), () => {});
    CB = new BoardView($("#cboard"), () => {});
    QB = new BoardView($("#qboard"), () => {});
    RB = new BoardView($("#rboard"), (m) => rvRetryMove(m));
    PB = new BoardView($("#pboard"), (m) => onPuzzleMove(m));
    loadReviews(); upgradeReviews(); syncMistakes();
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
    connectAccount();
    restoreImport();
    const cl = window.claude;
    if (cl && cl.use) {
      cl.use("sample").then((s) => { SAMPLE = s || null; if (SAMPLE && route === "practice") renderPractice(); }).catch(() => {});
      cl.use("downloads").then((d) => { DOWNLOADS = d || null; }).catch(() => {});
    }
    window.__gym = { session: () => S, state: () => state, COURSES: () => COURSES, schedule, cardInfo, dueIds, newIds, analyzeGames, buildReport, repertoireCourse, scoutCourses, startLine, setState: (s) => { state = normalize(s); rebuildCourses(); render(); }, TODAY,
      review: { open: openReview, current: () => RV, saved: () => REV, metasFromPgn, scan: scanGames, job: () => JOB, bookSet },
      puzzles: { all: allPuzzles, start: startPuzzles, session: () => PZ, themeStats } };
  }
  boot();
}
