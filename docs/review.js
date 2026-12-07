/* Opening Gym game review: runs Stockfish over a game, then labels every move
   (brilliant, great, best, excellent, good, book, inaccuracy, mistake, miss, blunder)
   and works out accuracy the way Lichess does. Needs engine.js. Also runs in Node for tests. */
(function (root) {
  "use strict";
  const E = root.Chess || (typeof require === "function" ? require("./engine.js") : null);
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const ORDER = { p: 1, n: 3, b: 3.1, r: 5, q: 9, k: 100 };
  const PIECE = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const isWhitePc = (p) => p >= "A" && p <= "Z";

  /* ------------------------------------------------------------ win chances + accuracy */
  // s = {cp} or {mate}, from the side to move. Lichess formula; mate counts as 100 or 0.
  function winPct(s) {
    if (!s) return 50;
    if (s.mate != null) return s.mate > 0 ? 100 : 0;
    const cp = clamp(s.cp, -1000, 1000);
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }
  // accuracy of one move from the mover's win chances before (best play) and after (move played)
  function moveAccuracy(before, after) {
    if (after >= before) return 100;
    return clamp(103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411 + 1, 0, 100);
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const stdev = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) * (x - m)))); };

  // Lichess game accuracy: volatility-weighted mean and harmonic mean of move accuracies, averaged
  function gameAccuracy(wWhite, recs) {
    const n = recs.length, out = { w: null, b: null };
    if (!n) return out;
    const ws = clamp(Math.floor(n / 10), 2, 8);
    const windows = [];
    for (let i = 0; i < Math.min(ws, wWhite.length) - 2; i++) windows.push(wWhite.slice(0, ws));
    for (let i = 0; i + ws <= wWhite.length; i++) windows.push(wWhite.slice(i, i + ws));
    const weights = recs.map((_, i) => (windows[i] ? clamp(stdev(windows[i]), 0.5, 12) : 1));
    for (const c of ["w", "b"]) {
      const idx = recs.map((r, i) => i).filter((i) => recs[i].color === c);
      if (!idx.length) continue;
      const accs = idx.map((i) => recs[i].acc), ws2 = idx.map((i) => weights[i]);
      const weighted = accs.reduce((a, x, j) => a + x * ws2[j], 0) / ws2.reduce((a, x) => a + x, 0);
      const harmonic = accs.length / accs.reduce((a, x) => a + 1 / Math.max(1, x), 0);
      out[c] = (weighted + harmonic) / 2;
    }
    return out;
  }

  /* ------------------------------------------------------------ UCI engine wrapper */
  function parseInfo(line) {
    if (!line.startsWith("info ") || line.indexOf(" pv ") < 0 || line.indexOf(" score ") < 0) return null;
    const t = line.trim().split(/\s+/), o = { multipv: 1, pv: [] };
    for (let i = 1; i < t.length; i++) {
      const k = t[i];
      if (k === "depth") o.depth = +t[++i];
      else if (k === "multipv") o.multipv = +t[++i];
      else if (k === "score") {
        const ty = t[++i], v = +t[++i];
        if (ty === "cp") o.cp = v; else o.mate = v;
        if (t[i + 1] === "lowerbound" || t[i + 1] === "upperbound") { o.bound = true; i++; }
      } else if (k === "pv") { o.pv = t.slice(i + 1); break; }
      else if (["seldepth", "nodes", "nps", "time", "hashfull", "tbhits", "currmovenumber", "currmove"].includes(k)) i++;
    }
    return o;
  }

  class Engine {
    // adapter: { post(cmd), listen(cb), onError?(cb), terminate?() }
    constructor(adapter) {
      this.a = adapter; this.waiters = []; this.job = null; this.mpv = 1; this.skill = 20; this.busy = Promise.resolve(); this.failed = null;
      adapter.listen((line) => this.onLine(String(line)));
      if (adapter.onError) adapter.onError((e) => this.fail(e));
      this.ready = this.init();
      this.ready.catch(() => {});
    }
    send(c) { this.a.post(c); }
    fail(e) {
      this.failed = e || new Error("engine failed");
      this.waiters.splice(0).forEach((w) => w.rej(this.failed));
      if (this.job) { const j = this.job; this.job = null; j.rej(this.failed); }
    }
    waitFor(prefix, ms) {
      return new Promise((res, rej) => {
        if (this.failed) return rej(this.failed);
        const w = { prefix, res, rej };
        this.waiters.push(w);
        if (ms) setTimeout(() => { const i = this.waiters.indexOf(w); if (i >= 0) { this.waiters.splice(i, 1); rej(new Error("The engine did not start")); } }, ms);
      });
    }
    onLine(line) {
      for (let i = 0; i < this.waiters.length; i++) if (line.startsWith(this.waiters[i].prefix)) { this.waiters.splice(i, 1)[0].res(line); return; }
      const j = this.job; if (!j) return;
      if (line.startsWith("info")) {
        const o = parseInfo(line);
        if (!o) return;
        if (!o.bound || !j.lines[o.multipv - 1]) j.lines[o.multipv - 1] = o;
        if (o.depth) j.depth = Math.max(j.depth, o.depth);
      } else if (line.startsWith("bestmove")) {
        this.job = null;
        j.res({ lines: j.lines.filter(Boolean), depth: j.depth, best: line.split(/\s+/)[1] });
      }
    }
    async init() {
      this.send("uci"); await this.waitFor("uciok", 45000);
      this.send("setoption name Hash value 16");
      this.send("isready"); await this.waitFor("readyok", 45000);
    }
    // o.bg: a background deepening that gives way to any other search
    analyse(fen, o) {
      if (!o.bg) { this.fgWait = (this.fgWait || 0) + 1; if (this.job && this.job.bg) this.send("stop"); }
      const run = async () => {
        if (!o.bg) this.fgWait--;
        else if (this.fgWait > 0) return { lines: [], depth: 0, best: null };
        await this.ready;
        if (this.failed) throw this.failed;
        const mpv = o.multipv || 1;
        if (mpv !== this.mpv) { this.send("setoption name MultiPV value " + mpv); this.mpv = mpv; }
        const sk = o.skill == null ? 20 : o.skill;
        if (sk !== this.skill) { this.send("setoption name Skill Level value " + sk); this.skill = sk; }
        return new Promise((res, rej) => {
          this.job = { lines: [], depth: 0, res, rej, bg: !!o.bg };
          this.send("position fen " + fen);
          this.send(`go depth ${o.depth || 12}` + (o.movetime ? ` movetime ${o.movetime}` : "") + (o.searchmoves ? ` searchmoves ${o.searchmoves}` : ""));
        });
      };
      const p = this.busy.then(run, run);
      this.busy = p.catch(() => {});
      return p;
    }
    stop() { if (this.job) this.send("stop"); }
    quit() { try { this.a.terminate && this.a.terminate(); } catch (e) { /* gone */ } this.fail(new Error("stopped")); }
  }

  class Pool {
    constructor(factory, n) { this.factory = factory; this.n = Math.max(1, n || 1); this.engines = []; this.gen = 0; }
    ensure() { while (this.engines.length < this.n) this.engines.push(new Engine(this.factory())); return this.engines; }
    // tasks: [{fen, depth, movetime, multipv}] -> results in order, or null if cancelled
    run(tasks, onEach) {
      const gen = ++this.gen, eng = this.ensure(), out = new Array(tasks.length);
      let next = 0, done = 0, finished = false;
      return new Promise((resolve, reject) => {
        if (!tasks.length) { resolve(out); return; }
        const loop = async (e) => {
          while (next < tasks.length && !finished) {
            if (gen !== this.gen) { finished = true; resolve(null); return; }
            const i = next++;
            let r;
            try {
              const t = tasks[i];
              r = await e.analyse(t.fen, t);
              if (t.played && gen === this.gen && !r.lines.some((l) => l.pv[0] === t.played))
                r.played = await e.analyse(t.fen, { depth: t.depth, movetime: t.movetime, multipv: 1, searchmoves: t.played });
            }
            catch (err) { if (!finished) { finished = true; gen === this.gen ? reject(err) : resolve(null); } return; }
            if (gen !== this.gen) { if (!finished) { finished = true; resolve(null); } return; }
            out[i] = r; done++;
            if (onEach) onEach(i, r, done);
            if (done === tasks.length) { finished = true; resolve(out); }
          }
        };
        eng.forEach((e) => { e.send("ucinewgame"); loop(e); });
      });
    }
    cancel() { this.gen++; this.engines.forEach((e) => e.stop()); }
    quit() { this.cancel(); this.engines.forEach((e) => e.quit()); this.engines = []; }
  }

  /* ------------------------------------------------------------ board helpers */
  function balance(b, white) { let t = 0; for (const p of b.b) if (p) t += (isWhitePc(p) === white ? 1 : -1) * VAL[p.toLowerCase()]; return t; }
  const capturedOn = (b, m) => b.b[m[1]] || (b.b[m[0]] && b.b[m[0]].toLowerCase() === "p" && m[1] === b.ep && (m[0] & 7) !== (m[1] & 7) ? "p" : "");
  // best material gain for the side to move from capturing on sq (with recaptures; may stop any time)
  function seeGain(b, sq) {
    const tgt = b.b[sq]; if (!tgt) return 0;
    let best = null, bo = 999;
    for (const m of b.moves()) if (m[1] === sq) { const o = ORDER[b.b[m[0]].toLowerCase()]; if (o < bo) { bo = o; best = m; } }
    if (!best) return 0;
    const c = b.copy(); c.push(best);
    return Math.max(0, VAL[tgt.toLowerCase()] + (best[2] ? VAL[best[2]] - 1 : 0) - seeGain(c, sq));
  }
  function captureGain(b, m) {
    const tgt = capturedOn(b, m); if (!tgt) return 0;
    const c = b.copy(); c.push(m);
    return VAL[tgt.toLowerCase()] + (m[2] ? VAL[m[2]] - 1 : 0) - seeGain(c, m[1]);
  }
  // the side to move's best single capture (with exchanges) in position b
  function bestCapture(b) {
    let gain = 0, mv = null;
    for (const r of b.moves()) { if (!capturedOn(b, r)) continue; const g = captureGain(b, r); if (g > gain) { gain = g; mv = r; } }
    return { gain, mv };
  }
  // what the opponent could win right now if it were their move
  function threatGain(b) {
    if (b.inCheck()) return 0;
    const n = b.copy(); n.white = !n.white; n.ep = -1;
    if (n.inCheck()) return 0;
    return bestCapture(n).gain;
  }
  // does move m (from position b) put material en prise on purpose? (net loss of 2+ if taken, and not just an old threat)
  function sacrifice(b, m) {
    if (b.inCheck()) return null;
    const white = b.white, b0 = balance(b, white);
    const b1 = b.copy(); b1.push(m);
    if (!b1.moves().length) return null;
    const { gain, mv } = bestCapture(b1);
    const loss = b0 - (balance(b1, white) - gain);
    if (loss < 2 || !mv) return null;
    const sq = mv[1];
    if (sq !== m[1] && threatGain(b) >= 2) {
      // a piece that was already under attack counts only if saving it would have cost 2+ less
      let save = Infinity;
      for (const m2 of b.moves()) { if (m2[0] !== sq) continue; const c = b.copy(); c.push(m2); save = Math.min(save, b0 - (balance(c, white) - bestCapture(c).gain)); }
      if (!(save + 2 <= loss)) return null;
    }
    return { loss, sq, piece: b1.b[sq].toLowerCase() };
  }
  function uciMove(b, u) { if (!u) return null; for (const m of b.moves()) if (E.uci(m) === u) return m; return null; }
  // play a UCI line from board b; returns {sans, board, moves}
  function playLine(b, ucis, max) {
    const c = b.copy(), sans = [], moves = [];
    for (const u of (ucis || []).slice(0, max || 99)) { const m = uciMove(c, u); if (!m) break; sans.push(c.san(m)); moves.push(m); c.push(m); }
    return { sans, board: c, moves };
  }
  // material for `white` at the end of a line, letting the side to move finish a pending exchange
  function settled(line, white) {
    const end = line.board, last = line.moves[line.moves.length - 1];
    let bal = balance(end, white);
    if (last) { const g = seeGain(end, last[1]); bal += end.white === white ? g : -g; }
    return bal;
  }

  /* ------------------------------------------------------------ the review */
  // sans -> positions + moves
  function replay(sans, fen) {
    const b = new E.Board(fen);
    const pos = [{ board: b.copy(), fen: b.fen(), epd: b.epd(), nLegal: b.moves().length, check: b.inCheck() }];
    const moves = [];
    for (let k = 0; k < sans.length; k++) {
      let m;
      try { m = b.parse(sans[k]); } catch (e) { break; }
      moves.push({ m, san: b.san(m), uci: E.uci(m), cap: capturedOn(b, m) });
      b.push(m);
      pos.push({ board: b.copy(), fen: b.fen(), epd: b.epd(), nLegal: b.moves().length, check: b.inCheck() });
    }
    return { pos, moves };
  }

  const STRENGTH = { fast: { depth: 10, movetime: 1500 }, standard: { depth: 13, movetime: 4000 }, deep: { depth: 16, movetime: 10000 } };

  // Run the engine on every position before a move. The played move is scored in the same
  // search as the best move (or a focused search of its own), so both numbers are comparable.
  // opts.bulk: many games in a row, so the second look only covers the labels people act on
  async function analyseGame(rp, pool, strength, onProgress, opts) {
    const lim = STRENGTH[strength] || STRENGTH.standard;
    const tasks = [], at = [];
    rp.moves.forEach((mv, k) => {
      if (rp.pos[k].nLegal > 1) { at.push(k); tasks.push({ fen: rp.pos[k].fen, depth: lim.depth, movetime: lim.movetime, multipv: 2, played: mv.uci }); }
      else if (rp.pos[k].nLegal === 1) { at.push(k); tasks.push({ fen: rp.pos[k].fen, depth: Math.min(lim.depth, 10), movetime: lim.movetime, multipv: 1 }); }
    });
    const res = await pool.run(tasks, (i, r, done) => onProgress && onProgress(0.8 * done / tasks.length));
    if (!res) return null;
    const ev = rp.moves.map(() => null);
    res.forEach((r, i) => { ev[at[i]] = packEval(r, rp.moves[at[i]].uci); });
    // Second look. A search this shallow can miss a sacrifice that works (or one that fails), and that is
    // exactly where a label matters, so every move the first pass calls bad, brilliant or great, and the
    // reply to it, is searched again deeper. So is a move whose score disagrees with the next position's.
    const v = VERIFY[strength] || VERIFY.standard, n = rp.moves.length, bulk = !!(opts && opts.bulk);
    const first = classify(rp, ev, () => false), score = new Map();
    const want = (k, w) => { if (k < n && rp.pos[k].nLegal > 1 && ev[k]) score.set(k, Math.max(score.get(k) || 0, w)); };
    first.recs.forEach((r) => {
      const w = { blunder: 5, miss: 4, mistake: 4, brilliant: 3, great: 2, inaccuracy: 1 }[r.cls];
      if (w && !(bulk && w < 2)) { want(r.k, w); want(r.k + 1, w - 0.5); }
      const nx = ev[r.k + 1];
      if (!w && !bulk && nx && ev[r.k].ps != null && Math.abs(r.wa - (100 - winPct(parseScore(nx.s)))) >= 15) { want(r.k, 1); want(r.k + 1, 1); }
    });
    const ks = [...score.keys()].sort((a, b) => score.get(b) - score.get(a) || a - b).slice(0, bulk ? Math.ceil(v.max / 2) : v.max).sort((a, b) => a - b);
    if (!ks.length) { if (onProgress) onProgress(1); return ev; }
    const res2 = await pool.run(ks.map((k) => ({ fen: rp.pos[k].fen, depth: v.depth, movetime: v.movetime, multipv: 2, played: rp.moves[k].uci })),
      (i, r, done) => onProgress && onProgress(0.8 + 0.2 * done / ks.length));
    if (!res2) return null;
    res2.forEach((r, i) => { const o = packEval(r, rp.moves[ks[i]].uci); if (o.d >= ev[ks[i]].d) ev[ks[i]] = Object.assign(o, { v: 1 }); });
    return ev;
  }
  const VERIFY = { fast: { depth: 14, movetime: 2500, max: 16 }, standard: { depth: 16, movetime: 5000, max: 30 }, deep: { depth: 22, movetime: 15000, max: 40 } };
  const scoreStr = (l) => (l.mate != null ? "#" + l.mate : String(l.cp));
  const parseScore = (s) => (s == null ? null : s[0] === "#" ? { mate: +s.slice(1) } : { cp: +s });
  const cut = (pv) => (pv || []).filter((u) => u && u !== "(none)").slice(0, 8);
  function packEval(r, played) {
    const l1 = r.lines[0] || { cp: 0, pv: [r.best] }, l2 = r.lines[1];
    const o = { s: scoreStr(l1), pv: cut(l1.pv && l1.pv.length ? l1.pv : [r.best]), d: r.depth };
    if (l2 && l2.pv && l2.pv.length) { o.s2 = scoreStr(l2); o.pv2 = cut(l2.pv); }
    if (played) {
      if (o.pv[0] === played) o.ps = o.s;
      else if (o.pv2 && o.pv2[0] === played) { o.ps = o.s2; o.ppv = o.pv2; }
      else if (r.played && r.played.lines[0]) { o.ps = scoreStr(r.played.lines[0]); o.ppv = cut(r.played.lines[0].pv); }
    } else o.ps = o.s;
    return o;
  }

  const CLASSES = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder", "forced"];
  const LABEL = { brilliant: "Brilliant", great: "Great move", best: "Best", excellent: "Excellent", good: "Good", book: "Book", inaccuracy: "Inaccuracy", mistake: "Mistake", miss: "Miss", blunder: "Blunder", forced: "Forced" };
  const BAD = new Set(["inaccuracy", "mistake", "miss", "blunder"]);

  const RANK = { inaccuracy: 1, miss: 2, mistake: 2, blunder: 3 };
  const cpOf = (s) => (!s ? null : s.mate != null ? (s.mate > 0 ? 5000 : -5000) : Math.max(-5000, Math.min(5000, s.cp)));
  // a piece that an equally good alternative gives up as well was lost anyway, so leaving it is no sacrifice
  function lostAnyway(board, m, sac, alt) {
    if (!alt || !alt.length) return false;
    let cur = sac.sq === m[1] ? m[0] : sac.sq;
    const c = board.copy(), me = board.white;
    for (const u of alt.slice(0, 4)) {
      const x = uciMove(c, u); if (!x) break;
      if (c.white === me && x[0] === cur) cur = x[1];
      else if (c.white !== me && x[1] === cur) return true;
      c.push(x);
    }
    return false;
  }
  // the first piece (3+) of the mover's that the opponent takes in a line
  function victimOf(board, line) {
    const c = board.copy();
    for (const m of line.moves) { const t = c.b[m[1]]; if (t && c.white !== board.white && isWhitePc(t) === board.white && VAL[t.toLowerCase()] >= 3) return { p: t.toLowerCase(), sq: E.sqName(m[1]) }; c.push(m); }
    return null;
  }
  // what the move really costs in material (best line vs the line after the move, exchanges finished), and lost short mates
  function materialVerdict(board, e0, mv) {
    const s0 = parseScore(e0.s), sp = parseScore(e0.ps);
    const cb = cpOf(s0), cpp = cpOf(sp);
    if (cb == null || cpp == null) return null;
    const lostMate = s0.mate != null && s0.mate > 0 && s0.mate <= 4 && !(sp.mate != null && sp.mate > 0);
    if (cb - cpp < 250 && !lostMate) return null;
    const white = board.white;
    const played = playLine(board, e0.ppv || [mv.uci], 8);
    // a short mate ends the best line, so there the material is measured against what is on the board now
    const ref = s0.mate != null && s0.mate > 0 && s0.mate <= 4 ? balance(board, white) : settled(playLine(board, e0.pv, 8), white);
    const matLost = ref - settled(played, white);
    // only where win chances are pinned near 0% or 100% and can't show it; elsewhere the drop in chances already does
    const wa = winPct(sp);
    if (cb - cpp >= 250 && matLost >= 2.5 && (wa >= 85 || wa <= 15)) return { cls: matLost >= 4.5 ? "blunder" : "mistake", info: { matLost, still: wa >= 85, victim: (victimOf(board, played) || {}).p } };
    if (lostMate) return { cls: "miss", info: { lostMate: s0.mate, still: wa >= 85 } };
    return null;
  }
  // Lichess's rule for forced mates. Walking into one is judged on how lost you already were
  // (worse than -10 inaccuracy, worse than -7 mistake, else blunder); letting one go on what is left
  // (above +10 inaccuracy, above +7 mistake, else blunder). Long mates let go with +10 still on the
  // board are left alone: at this depth the engine often just doesn't see the other mates.
  function mateVerdict(e0) {
    const s0 = parseScore(e0.s), sp = parseScore(e0.ps);
    if (!s0 || !sp) return null;
    const cb = cpOf(s0), cpp = cpOf(sp);
    if (sp.mate != null && sp.mate < 0 && !(s0.mate != null && s0.mate < 0))
      return { cls: cb < -999 ? "inaccuracy" : cb < -700 ? "mistake" : "blunder", info: { mateIn: -sp.mate } };
    if (s0.mate != null && s0.mate > 0 && !(sp.mate != null && sp.mate > 0)) {
      if (cpp > 999) return null;
      return { cls: cpp > 700 ? "mistake" : "blunder", info: { lostMate: s0.mate, still: winPct(sp) >= 85 } };
    }
    return null;
  }

  // label every move. ev[k] = analysis of the position before move k. isBook(epdAfter, ply) says if a position is opening theory.
  function classify(rp, ev, isBook) {
    const n = rp.moves.length, recs = [];
    const toWhite = (w, k) => (rp.pos[k].board.white ? w : 100 - w);
    // the played move's score, from the mover's side
    const waOf = (k) => {
      const e = ev[k];
      if (e && e.ps != null) return winPct(parseScore(e.ps));
      const nx = rp.pos[k + 1];
      if (!nx.nLegal) return nx.check ? 100 : 50;
      return ev[k + 1] ? 100 - winPct(parseScore(ev[k + 1].s)) : 50;
    };
    let inBook = true;
    for (let k = 0; k < n; k++) {
      const P = rp.pos[k], mv = rp.moves[k], e0 = ev[k] || { s: "0", pv: [] };
      const color = P.board.white ? "w" : "b";
      const top = e0.pv[0] || null, isTop = top === mv.uci;
      const wb = winPct(parseScore(e0.s));
      const w2 = e0.s2 != null ? winPct(parseScore(e0.s2)) : null;
      const wa = waOf(k);
      const loss = isTop ? 0 : Math.max(0, wb - wa);
      const mates = rp.pos[k + 1].check && !rp.pos[k + 1].nLegal;
      const r = { k, color, san: mv.san, uci: mv.uci, wb, wa, w2, loss, isTop, acc: isTop ? 100 : moveAccuracy(wb, wa), top, b2: e0.pv2 ? e0.pv2[0] : null };
      inBook = inBook && !!isBook && k < 36 && isBook(rp.pos[k + 1].epd, k);
      let cls;
      if (P.nLegal === 1) cls = "forced";
      else if (inBook) cls = "book";
      else if (mates) cls = "best";
      else if (loss >= 20) cls = "blunder";
      else if (loss >= 10) cls = "mistake";
      else if (loss >= 5) cls = "inaccuracy";
      else if (loss >= 2) cls = "good";
      else if (isTop || wa >= wb - 0.3) cls = "best";
      else cls = "excellent";
      // Win chances barely move when one side is far ahead: giving away a queen at +18 still leaves 99%.
      // A move that throws away material the engine confirms is gone, or lets a short forced mate slip,
      // is graded on that instead (the review says you're still winning).
      if (!mates && !isTop && P.nLegal > 1 && !inBook) {
        const up = materialVerdict(P.board, e0, mv);
        if (up && RANK[up.cls] > (RANK[cls] || 0)) { cls = up.cls; Object.assign(r, up.info); r.acc = Math.min(r.acc, up.cls === "blunder" ? 25 : up.cls === "mistake" ? 45 : 60); }
        const mt = mateVerdict(e0);
        if (mt && RANK[mt.cls] > (RANK[cls] || 0)) { cls = mt.cls; Object.assign(r, mt.info); r.acc = Math.min(r.acc, { blunder: 25, mistake: 45, inaccuracy: 75 }[mt.cls]); }
      }
      // brilliant: a sound sacrifice that is best or nearly best, when you weren't already winning anyway
      if ((cls === "best" || cls === "excellent") && !mates) {
        const sac = sacrifice(P.board, mv.m);
        const sp = parseScore(e0.ps), matesBy = sp && sp.mate != null && sp.mate > 0;
        if (sac && wa >= 45 && (matesBy || (isTop ? w2 == null || w2 < 97 : wb < 97)) && !(Math.abs((isTop ? w2 : wb) - wa) < 5 && lostAnyway(P.board, mv.m, sac, isTop ? e0.pv2 : e0.pv))) { cls = "brilliant"; r.sac = sac; }
      }
      // great: the only good move (every other move gives a lot away)
      if (cls === "best" && !mates && w2 != null && wb - w2 >= 15 && w2 < 80 && wa >= 30 && P.nLegal > 2) {
        const prev = k > 0 ? rp.moves[k - 1] : null;
        const recapture = prev && prev.cap && prev.m[1] === mv.m[1];
        if (!recapture && captureGain(P.board, mv.m) < 2) cls = "great";
      }
      // miss: the opponent just erred and this lets the chance slip, without losing more than that
      const walksIntoMate = (() => { const sp = parseScore(e0.ps); return !!(sp && sp.mate != null && sp.mate < 0); })();
      if (BAD.has(cls) && !walksIntoMate && !r.matLost && k > 0 && recs[k - 1].loss >= 10 && wb >= 55 && wb - wa >= 10) {
        const before = 100 - recs[k - 1].wb;          // our chances before their mistake
        if (wa >= before - 5) cls = "miss";
      }
      if (cls === "book" || cls === "forced") r.acc = 100;
      r.cls = cls;
      recs.push(r);
    }
    // smooth eval curve (White's side): average the two searches that see each position
    const wWhite = [toWhite(winPct(parseScore((ev[0] || { s: "0" }).s)), 0)];
    for (let j = 1; j <= n; j++) {
      const a = toWhite(recs[j - 1].wa, j - 1);
      const nx = j < n && ev[j] ? toWhite(winPct(parseScore(ev[j].s)), j) : a;
      wWhite.push((a + nx) / 2);
    }
    const scored = recs.filter((r) => r.cls !== "book" && r.cls !== "forced");
    const acc = gameAccuracy(wWhite, recs.map((r) => (r.cls === "book" || r.cls === "forced" ? { color: "-", acc: 100 } : r)));
    if (!scored.some((r) => r.color === "w")) acc.w = recs.some((r) => r.color === "w") ? 100 : null;
    if (!scored.some((r) => r.color === "b")) acc.b = recs.some((r) => r.color === "b") ? 100 : null;
    const counts = { w: {}, b: {} };
    CLASSES.forEach((c) => { counts.w[c] = 0; counts.b[c] = 0; });
    recs.forEach((r) => counts[r.color][r.cls]++);
    return { recs, wWhite, acc, counts };
  }

  /* ------------------------------------------------------------ words */
  // eval as text, White's side. s from the side to move.
  function evalText(s, whiteToMove) {
    const sc = parseScore(s); if (!sc) return "";
    const sign = whiteToMove ? 1 : -1;
    if (sc.mate != null) { if (sc.mate === 0) return whiteToMove ? "0-1" : "1-0"; const m = sc.mate * sign; return (m > 0 ? "M" : "-M") + Math.abs(m); }
    const v = sc.cp * sign / 100;
    return (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "") + v.toFixed(Math.abs(v) >= 10 ? 0 : 1));
  }
  function lossWords(d) { return d >= 8 ? "the queen" : d >= 5 ? "a rook" : d >= 4 ? "a piece and a pawn" : d >= 2 ? "a piece" : d >= 1 ? "a pawn" : "material"; }
  const cap1 = (s) => s[0].toUpperCase() + s.slice(1);

  // describe move k in words; pov = "w"/"b" to say "you" for that side, or null for colour names
  function describe(rp, ev, rv, k, pov) {
    const r = rv.recs[k], P = rp.pos[k], e0 = ev[k] || { s: "0", pv: [] };
    const you = pov ? r.color === pov : false;
    const side = r.color === "w" ? "White" : "Black", oppSide = r.color === "w" ? "Black" : "White";
    const W = {
      sub: you ? "you" : side, pos: you ? "your" : side + "'s", v: (a, b) => (you ? a : b),
      opp: pov ? (you ? "your opponent" : "you") : oppSide, oppPos: pov ? (you ? "your opponent's" : "your") : oppSide + "'s",
    };
    const best = playLine(P.board, e0.pv, 6);
    const bestSan = best.sans[0] || "";
    const bestLine = best.sans.length ? E.numbered(best.sans, k) : "";
    const s0 = parseScore(e0.s);
    const ppv = e0.ppv || (e0.pv[0] === r.uci ? e0.pv : [r.uci]);
    const played = playLine(P.board, ppv, 6);
    const replyLine = played.sans.length > 1 ? E.numbered(played.sans.slice(1), k + 1) : "";
    const sp = parseScore(e0.ps != null ? e0.ps : null);
    const pct = (x) => Math.round(x) + "%";
    const gainOf = () => {
      if (s0 && s0.mate > 0) return `forced mate in ${s0.mate}`;
      const d = settled(best, P.board.white) - balance(P.board, P.board.white);
      if (d >= 1) return `won ${lossWords(d)}`;
      return `kept ${W.pos} chances at ${pct(r.wb)}`;
    };
    const reasonOf = () => {
      if (sp && sp.mate < 0) return `It allows mate in ${-sp.mate}${replyLine ? ": " + replyLine : ""}.`;
      const d = balance(P.board, P.board.white) - settled(played, P.board.white);
      if (d >= 1) {
        const victim = d >= 2 ? victimOf(P.board, played) : null;
        return `${cap1(W.sub)} ${W.v("lose", "loses")} ${victim ? `the ${PIECE[victim.p]} on ${victim.sq}` : lossWords(d)}${replyLine ? " after " + replyLine : ""}.`;
      }
      return `${cap1(W.pos)} winning chances drop from ${pct(r.wb)} to ${pct(r.wa)}${replyLine ? `; ${W.opp} can answer ${replyLine}` : ""}.`;
    };
    let head, text;
    switch (r.cls) {
      case "book": head = `${r.san} is a book move`; text = "A well-known opening move from theory."; break;
      case "forced": head = `${r.san} is forced`; text = "It was the only legal move."; break;
      case "best": head = `${r.san} is best`; text = rp.pos[k + 1].check && !rp.pos[k + 1].nLegal ? "Checkmate!" : s0 && s0.mate > 0 ? `The quickest way to mate (mate in ${s0.mate}).` : "The engine's top choice."; break;
      case "excellent": head = `${r.san} is excellent`; text = `Almost as good as the top move, ${bestSan}.`; break;
      case "good": head = `${r.san} is good`; text = `A reasonable move, though ${bestSan} was a little stronger.`; break;
      case "brilliant": {
        head = `${r.san} is brilliant`;
        text = `${cap1(W.sub)} ${W.v("offer", "offers")} ${r.sac ? `the ${PIECE[r.sac.piece]} on ${E.sqName(r.sac.sq)}` : "material"}, and the sacrifice works${replyLine ? ` (${replyLine})` : ""}.`;
        break;
      }
      case "great": {
        const alt = r.b2 ? (playLine(P.board, [r.b2], 1).sans[0] || "") : "";
        head = `${r.san} is a great move`;
        text = r.wa >= 55 ? `The only move that keeps ${W.pos} advantage. The next best${alt ? ", " + alt + "," : ""} would drop ${W.pos} chances to ${pct(r.w2)}.`
          : `The only move that holds. The next best${alt ? ", " + alt + "," : ""} would drop ${W.pos} chances to ${pct(r.w2)}.`;
        break;
      }
      case "miss": head = `${r.san} is a miss`;
        text = r.lostMate ? `${bestSan} mates in ${r.lostMate}${bestLine ? ` (${bestLine})` : ""}. ${r.still ? `${cap1(W.sub)} ${W.v("are", "is")} still winning, but always look at your checks first.` : "This lets the chance slip."}`
          : `${cap1(W.oppPos)} last move was a mistake, and ${bestSan} would have ${gainOf()}. This lets the chance slip.`; break;
      case "inaccuracy": head = `${r.san} is an inaccuracy`; text = r.mateIn
        ? `It allows mate in ${r.mateIn}${replyLine ? ": " + replyLine : ""}. ${bestSan} was better, though ${W.sub} ${W.v("were", "was")} already lost.`
        : `${bestSan} was better. ${cap1(W.pos)} winning chances go from ${pct(r.wb)} to ${pct(r.wa)}.`; break;
      case "mistake": head = `${r.san} is a mistake`; text = `${reasonOf()}${r.matLost && r.still ? ` ${cap1(W.sub)} ${W.v("are", "is")} still winning, but giving material away makes it much harder.` : ""} Best was ${bestSan}${s0 && s0.mate > 0 ? `, which mates in ${s0.mate}` : ""}.`; break;
      case "blunder": head = `${r.san} is a blunder`; text = r.matLost && r.still
        ? `${reasonOf()} ${cap1(W.sub)} ${W.v("are", "is")} still winning, but that throws away a big part of ${W.pos} lead. Best was ${bestSan}${s0 && s0.mate > 0 ? `, which mates in ${s0.mate}` : ""}.`
        : `${reasonOf()} Best was ${bestSan}, which ${s0 && s0.mate > 0 ? `mates in ${s0.mate}` : `keeps ${W.pos} chances at ${pct(r.wb)}`}.`; break;
      default: head = r.san; text = "";
    }
    const after = rp.pos[k + 1];
    return { head, text, bestSan, bestLine, replyLine,
      evalBefore: evalText(e0.s, P.board.white),
      evalAfter: after.nLegal ? evalText(e0.ps != null ? e0.ps : "0", P.board.white) : after.check ? (after.board.white ? "0-1" : "1-0") : "½-½" };
  }

  // game phase at move k: opening / middlegame / endgame
  function phaseOf(rp, k) {
    const b = rp.pos[k].board; let np = 0, q = 0;
    for (const p of b.b) if (p) { const t = p.toLowerCase(); if (t !== "p" && t !== "k") np += VAL[t]; if (t === "q") q++; }
    if (np <= 20 || (q === 0 && np <= 26)) return "endgame";
    return k < 24 ? "opening" : "middlegame";
  }


  /* ------------------------------------------------------------ puzzle helpers */
  // pieces worth 3+ (or the king) that the piece on sq attacks, for the side that owns it
  function attackTargets(b, sq) {
    const p = b.b[sq]; if (!p) return [];
    const c = b.copy(); c.white = isWhitePc(p); c.ep = -1;
    const out = [];
    for (const m of c.pseudo()) {
      if (m[0] !== sq) continue;
      const t = c.b[m[1]];
      if (t && isWhitePc(t) !== isWhitePc(p) && (t.toLowerCase() === "k" || VAL[t.toLowerCase()] >= 3) && !out.includes(m[1])) out.push(m[1]);
    }
    return out;
  }
  const isFork = (b, sq) => attackTargets(b, sq).length >= 2;

  // why a move went wrong (for blunders and mistakes)
  function slipTheme(rp, ev, k) {
    const P = rp.pos[k], e0 = ev[k] || { s: "0", pv: [] }, mv = rp.moves[k], white = P.board.white;
    const sp = parseScore(e0.ps != null ? e0.ps : null);
    if (sp && sp.mate != null && sp.mate < 0) return "allowed-mate";
    const b1 = P.board.copy(); b1.push(mv.m);
    const hung = bestCapture(b1);
    if (hung.gain >= 2) {
      const before = P.board.copy(); before.white = !before.white; before.ep = -1;
      const stillThere = !P.board.inCheck() && !before.inCheck() && hung.mv && P.board.b[hung.mv[1]] === b1.b[hung.mv[1]] && hung.mv[1] !== mv.m[1];
      return stillThere && threatGain(P.board) >= 2 ? "ignored-threat" : "hanging-piece";
    }
    const ppv = e0.ppv || (e0.pv[0] === mv.uci ? e0.pv : [mv.uci]);
    const line = playLine(P.board, ppv, 6);
    if (line.moves.length >= 2) {
      const after = P.board.copy(); after.push(line.moves[0]); after.push(line.moves[1]);
      if (isFork(after, line.moves[1][1])) return "fork";
    }
    if (balance(P.board, white) - settled(line, white) >= 2) return "tactic";
    return "positional";
  }
  // what a better move would have achieved (for misses and other chances)
  function chanceTheme(rp, ev, k) {
    const P = rp.pos[k], e0 = ev[k] || { s: "0", pv: [] }, white = P.board.white;
    const s0 = parseScore(e0.s);
    if (s0 && s0.mate != null && s0.mate > 0) return "missed-mate";
    const best = playLine(P.board, e0.pv, 6);
    if (!best.moves.length) return "missed-plan";
    const m0 = best.moves[0];
    if (captureGain(P.board, m0) >= 2) return "free-material";
    const a = P.board.copy(); a.push(m0);
    if (isFork(a, m0[1])) return "missed-fork";
    if (settled(best, white) - balance(P.board, white) >= 2) return "missed-tactic";
    return "missed-plan";
  }
  // the forcing line a puzzle asks for: odd number of plies starting with the solver's move
  function winningLine(rp, ev, k) {
    const P = rp.pos[k], e0 = ev[k] || { s: "0", pv: [] }, white = P.board.white;
    const s0 = parseScore(e0.s), line = playLine(P.board, e0.pv, 9);
    const ucis = line.moves.map((m) => E.uci(m));
    if (!ucis.length) return { ucis: [], n: 0 };
    if (s0 && s0.mate != null && s0.mate > 0 && s0.mate <= 4 && line.moves.length >= 2 * s0.mate - 1) return { ucis: ucis.slice(0, 2 * s0.mate - 1), n: 2 * s0.mate - 1, mate: s0.mate };
    const b0 = balance(P.board, white);
    for (let m = 1; m <= 3; m++) {
      const n = 2 * m - 1; if (line.moves.length < n) break;
      const sub = playLine(P.board, ucis, n);
      if (settled(sub, white) - b0 >= 2) return { ucis: ucis.slice(0, n), n, gain: settled(sub, white) - b0 };
    }
    return { ucis: ucis.slice(0, 1), n: 1 };
  }
  const THEMES = {
    "hanging-piece": { name: "Hanging pieces", tip: "Before you let go of a piece, check: can it be taken for free?" },
    "ignored-threat": { name: "Ignored threats", tip: "Ask what your opponent's last move threatens before making your plan." },
    "allowed-mate": { name: "Mate threats", tip: "Look at every check your opponent could give after your move." },
    fork: { name: "Forks against you", tip: "Watch squares where one enemy piece could hit two of yours." },
    tactic: { name: "Tactics against you", tip: "Look one move deeper: checks, captures and threats your opponent has." },
    positional: { name: "Positional slips", tip: "Compare a few candidate moves instead of the first one you see." },
    "missed-mate": { name: "Missed mates", tip: "Always look at all your checks first." },
    "free-material": { name: "Free material", tip: "When your opponent moves, ask: did they leave something unprotected?" },
    "missed-fork": { name: "Missed forks", tip: "Look for a square where one of your pieces attacks two targets." },
    "missed-tactic": { name: "Missed tactics", tip: "Checks, captures, threats: try the forcing moves first." },
    "missed-plan": { name: "Missed strong moves", tip: "When your opponent slips, slow down and look for the best move." },
  };
  const api = { winPct, moveAccuracy, gameAccuracy, parseInfo, Engine, Pool, replay, analyseGame, classify, describe, evalText, parseScore, phaseOf,
    sacrifice, seeGain, captureGain, balance, playLine, uciMove, STRENGTH, VERIFY, CLASSES, LABEL, BAD, PIECE,
    attackTargets, slipTheme, chanceTheme, winningLine, THEMES, settled };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Review = api;
})(typeof window !== "undefined" ? window : globalThis);
