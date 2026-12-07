/* Opening Gym chess engine: legal moves, SAN, FEN. Squares a1=0 ... h8=63.
   Same design as the Python engine in scoutv8.py (verified with perft). */
(function (root) {
  "use strict";
  const FILES = "abcdefgh";
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const sqName = (s) => FILES[s & 7] + ((s >> 3) + 1);
  const sqIndex = (n) => FILES.indexOf(n[0]) + 8 * (parseInt(n[1], 10) - 1);
  const isUpper = (p) => p >= "A" && p <= "Z";

  const KN = [], KG = [], RAYS = [];
  const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let s = 0; s < 64; s++) {
    const f = s & 7, r = s >> 3, kn = [], kg = [], rays = [];
    for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]])
      if (f + df >= 0 && f + df < 8 && r + dr >= 0 && r + dr < 8) kn.push((r + dr) * 8 + f + df);
    for (const [df, dr] of DIRS) {
      if (f + df >= 0 && f + df < 8 && r + dr >= 0 && r + dr < 8) kg.push((r + dr) * 8 + f + df);
      const ray = [];
      let ff = f + df, rr = r + dr;
      while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) { ray.push(rr * 8 + ff); ff += df; rr += dr; }
      rays.push(ray);
    }
    KN.push(kn); KG.push(kg); RAYS.push(rays);
  }
  const ROOK_D = [0, 1, 2, 3], BISHOP_D = [4, 5, 6, 7], ALL_D = [0, 1, 2, 3, 4, 5, 6, 7];

  class Board {
    constructor(fen) { this.setFen(fen || START_FEN); }

    setFen(fen) {
      const parts = fen.trim().split(/\s+/);
      this.b = new Array(64).fill("");
      let rank = 7, file = 0;
      for (const ch of parts[0]) {
        if (ch === "/") { rank--; file = 0; }
        else if (ch >= "1" && ch <= "8") file += +ch;
        else { this.b[rank * 8 + file] = ch; file++; }
      }
      this.white = (parts[1] || "w") === "w";
      this.castling = parts[2] && parts[2] !== "-" ? parts[2] : "";
      this.ep = parts[3] && parts[3] !== "-" ? sqIndex(parts[3]) : -1;
      this.halfmove = parts[4] ? +parts[4] : 0;
      this.fullmove = parts[5] ? +parts[5] : 1;
      this.kings = { w: this.b.indexOf("K"), b: this.b.indexOf("k") };
    }

    copy() {
      const n = Object.create(Board.prototype);
      n.b = this.b.slice(); n.white = this.white; n.castling = this.castling; n.ep = this.ep;
      n.halfmove = this.halfmove; n.fullmove = this.fullmove; n.kings = { w: this.kings.w, b: this.kings.b };
      return n;
    }

    attacked(sq, byWhite) {
      const b = this.b, f = sq & 7;
      let n, k, r, bi, q;
      if (byWhite) {
        if (f < 7 && sq >= 7 && b[sq - 7] === "P") return true;
        if (f > 0 && sq >= 9 && b[sq - 9] === "P") return true;
        n = "N"; k = "K"; r = "R"; bi = "B"; q = "Q";
      } else {
        if (f > 0 && sq + 7 < 64 && b[sq + 7] === "p") return true;
        if (f < 7 && sq + 9 < 64 && b[sq + 9] === "p") return true;
        n = "n"; k = "k"; r = "r"; bi = "b"; q = "q";
      }
      for (const s of KN[sq]) if (b[s] === n) return true;
      for (const s of KG[sq]) if (b[s] === k) return true;
      const rays = RAYS[sq];
      for (const d of ROOK_D) for (const s of rays[d]) { const p = b[s]; if (p) { if (p === r || p === q) return true; break; } }
      for (const d of BISHOP_D) for (const s of rays[d]) { const p = b[s]; if (p) { if (p === bi || p === q) return true; break; } }
      return false;
    }

    inCheck(white) {
      const side = white === undefined ? this.white : white;
      const k = this.kings[side ? "w" : "b"];
      return k >= 0 && this.attacked(k, !side);
    }

    pseudo() {
      const b = this.b, white = this.white, out = [];
      for (let sq = 0; sq < 64; sq++) {
        const p = b[sq];
        if (!p || isUpper(p) !== white) continue;
        const t = p.toLowerCase();
        if (t === "p") this._pawn(sq, out);
        else if (t === "n" || t === "k") {
          for (const s of (t === "n" ? KN : KG)[sq]) { const q = b[s]; if (!q || isUpper(q) !== white) out.push([sq, s, ""]); }
          if (t === "k") this._castle(sq, out);
        } else {
          const dirs = t === "r" ? ROOK_D : t === "b" ? BISHOP_D : ALL_D;
          for (const d of dirs) for (const s of RAYS[sq][d]) {
            const q = b[s];
            if (!q) out.push([sq, s, ""]);
            else { if (isUpper(q) !== white) out.push([sq, s, ""]); break; }
          }
        }
      }
      return out;
    }

    _pawn(sq, out) {
      const b = this.b, white = this.white, f = sq & 7, r = sq >> 3;
      const step = white ? 8 : -8, startRank = white ? 1 : 6, lastRank = white ? 7 : 0;
      const one = sq + step;
      if (one >= 0 && one < 64 && !b[one]) {
        this._addPawn(sq, one, lastRank, out);
        const two = one + step;
        if (r === startRank && !b[two]) out.push([sq, two, ""]);
      }
      for (const df of [-1, 1]) {
        if (f + df < 0 || f + df > 7) continue;
        const t = sq + step + df;
        if (t < 0 || t > 63) continue;
        const q = b[t];
        if ((q && isUpper(q) !== white) || t === this.ep) this._addPawn(sq, t, lastRank, out);
      }
    }

    _addPawn(frm, to, lastRank, out) {
      if (to >> 3 === lastRank) for (const pr of "qrbn") out.push([frm, to, pr]);
      else out.push([frm, to, ""]);
    }

    _castle(sq, out) {
      const b = this.b, c = this.castling;
      if (this.white && sq === 4) {
        if (c.includes("K") && b[7] === "R" && !b[5] && !b[6] && !this.attacked(4, false) && !this.attacked(5, false) && !this.attacked(6, false)) out.push([4, 6, ""]);
        if (c.includes("Q") && b[0] === "R" && !b[1] && !b[2] && !b[3] && !this.attacked(4, false) && !this.attacked(3, false) && !this.attacked(2, false)) out.push([4, 2, ""]);
      } else if (!this.white && sq === 60) {
        if (c.includes("k") && b[63] === "r" && !b[61] && !b[62] && !this.attacked(60, true) && !this.attacked(61, true) && !this.attacked(62, true)) out.push([60, 62, ""]);
        if (c.includes("q") && b[56] === "r" && !b[57] && !b[58] && !b[59] && !this.attacked(60, true) && !this.attacked(59, true) && !this.attacked(58, true)) out.push([60, 58, ""]);
      }
    }

    legalPseudo(m) {
      const [frm, to] = m, b = this.b, piece = b[frm], cap = b[to];
      let epSq = -1, epPiece = "";
      if ((piece === "P" || piece === "p") && to === this.ep && !cap) epSq = piece === "P" ? to - 8 : to + 8;
      b[to] = piece; b[frm] = "";
      if (epSq >= 0) { epPiece = b[epSq]; b[epSq] = ""; }
      const k = (piece === "K" || piece === "k") ? to : this.kings[this.white ? "w" : "b"];
      const ok = !this.attacked(k, !this.white);
      b[frm] = piece; b[to] = cap;
      if (epSq >= 0) b[epSq] = epPiece;
      return ok;
    }

    moves() { return this.pseudo().filter((m) => this.legalPseudo(m)); }

    push(m) {
      const [frm, to, promo] = m, b = this.b, piece = b[frm], cap = b[to], white = this.white;
      if (!piece) throw new Error("no piece on " + sqName(frm));
      this.halfmove = (piece === "P" || piece === "p" || cap) ? 0 : this.halfmove + 1;
      if ((piece === "P" || piece === "p") && to === this.ep && !cap) b[white ? to - 8 : to + 8] = "";
      b[to] = piece; b[frm] = "";
      if (promo) b[to] = white ? promo.toUpperCase() : promo.toLowerCase();
      if (piece === "K" || piece === "k") {
        this.kings[white ? "w" : "b"] = to;
        if (to - frm === 2) { b[to - 1] = b[to + 1]; b[to + 1] = ""; }
        else if (frm - to === 2) { b[to + 1] = b[to - 2]; b[to - 2] = ""; }
      }
      let c = this.castling;
      if (c) {
        for (const s of [frm, to]) {
          if (s === 4) c = c.replace("K", "").replace("Q", "");
          else if (s === 60) c = c.replace("k", "").replace("q", "");
          else if (s === 0) c = c.replace("Q", "");
          else if (s === 7) c = c.replace("K", "");
          else if (s === 56) c = c.replace("q", "");
          else if (s === 63) c = c.replace("k", "");
        }
        this.castling = c;
      }
      this.ep = ((piece === "P" || piece === "p") && Math.abs(to - frm) === 16) ? (frm + to) >> 1 : -1;
      if (!white) this.fullmove++;
      this.white = !white;
      return cap;
    }

    san(m) {
      const [frm, to, promo] = m, piece = this.b[frm], t = piece.toLowerCase();
      let s;
      if (t === "k" && Math.abs(to - frm) === 2) s = to > frm ? "O-O" : "O-O-O";
      else {
        const capture = !!this.b[to] || (t === "p" && to === this.ep);
        if (t === "p") {
          s = (capture ? FILES[frm & 7] + "x" : "") + sqName(to);
          if (promo) s += "=" + promo.toUpperCase();
        } else {
          s = piece.toUpperCase();
          const others = this.moves().filter((o) => o[1] === to && o[0] !== frm && this.b[o[0]] === piece);
          if (others.length) {
            if (others.every((o) => (o[0] & 7) !== (frm & 7))) s += FILES[frm & 7];
            else if (others.every((o) => (o[0] >> 3) !== (frm >> 3))) s += (frm >> 3) + 1;
            else s += sqName(frm);
          }
          s += (capture ? "x" : "") + sqName(to);
        }
      }
      const nb = this.copy(); nb.push(m);
      if (nb.inCheck()) s += nb.moves().length ? "+" : "#";
      return s;
    }

    parse(text) {
      let s = String(text).trim().replace(/0/g, "O").replace(/[+#!?]+$/, "").replace(/e\.?p\.?$/, "").trim();
      if (!s) throw new Error("empty move");
      const legal = this.moves();
      const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
      const mu = /^([a-h][1-8])([a-h][1-8])([qrbnQRBN])?$/.exec(s);
      if (mu) {
        const m = [sqIndex(mu[1]), sqIndex(mu[2]), (mu[3] || "").toLowerCase()];
        const hit = legal.find((x) => same(x, m));
        if (hit) return hit;
        if ((this.b[m[0]] === "K" || this.b[m[0]] === "k") && this.b[m[1]] === (this.white ? "R" : "r")) {
          const alt = [m[0], m[1] > m[0] ? m[0] + 2 : m[0] - 2, ""];
          const h2 = legal.find((x) => same(x, alt));
          if (h2) return h2;
        }
        throw new Error(text + " is not legal here");
      }
      if (s === "O-O" || s === "O-O-O") {
        const frm = this.white ? 4 : 60, m = [frm, s === "O-O" ? frm + 2 : frm - 2, ""];
        const hit = legal.find((x) => same(x, m));
        if (hit) return hit;
        throw new Error(text + " is not legal here");
      }
      let mm = /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQnbrq]))?$/.exec(s);
      if (!mm && "nrqk".includes(s[0]) && s.length >= 3) mm = /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQnbrq]))?$/.exec(s[0].toUpperCase() + s.slice(1));
      if (!mm) throw new Error("can't read the move '" + text + "'");
      const [, pl, dfile, drank, , target, pr] = mm;
      const to = sqIndex(target);
      let promo = (pr || "").toLowerCase();
      let cands = legal.filter((x) => x[1] === to);
      if (!pl) {
        cands = cands.filter((x) => this.b[x[0]].toLowerCase() === "p");
        if (dfile) cands = cands.filter((x) => FILES[x[0] & 7] === dfile);
        else cands = cands.filter((x) => (x[0] & 7) === (to & 7));
        if ((to >> 3 === 0 || to >> 3 === 7) && !promo) promo = "q";
        cands = cands.filter((x) => x[2] === promo);
      } else {
        cands = cands.filter((x) => this.b[x[0]].toUpperCase() === pl);
        if (dfile) cands = cands.filter((x) => FILES[x[0] & 7] === dfile);
        if (drank) cands = cands.filter((x) => String((x[0] >> 3) + 1) === drank);
      }
      if (cands.length === 1) return cands[0];
      if (!cands.length) throw new Error(text + " is not legal here");
      throw new Error(text + " is ambiguous here");
    }

    placement() {
      const rows = [];
      for (let r = 7; r >= 0; r--) {
        let row = "", e = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.b[r * 8 + f];
          if (p) { if (e) { row += e; e = 0; } row += p; } else e++;
        }
        if (e) row += e;
        rows.push(row);
      }
      return rows.join("/");
    }

    epd() {
      let ep = "-";
      if (this.ep >= 0) {
        const pawn = this.white ? "P" : "p", f = this.ep & 7, src = this.white ? this.ep - 8 : this.ep + 8;
        for (const df of [-1, 1]) {
          if (f + df >= 0 && f + df < 8 && this.b[src + df] === pawn && this.legalPseudo([src + df, this.ep, ""])) { ep = sqName(this.ep); break; }
        }
      }
      return `${this.placement()} ${this.white ? "w" : "b"} ${this.castling || "-"} ${ep}`;
    }

    fen() { return `${this.epd()} ${this.halfmove} ${this.fullmove}`; }
    material(white) { let t = 0; for (const p of this.b) if (p && isUpper(p) === white) t += VALUE[p.toLowerCase()]; return t; }
  }

  function perft(board, depth) {
    if (depth === 0) return 1;
    let n = 0;
    for (const m of board.moves()) { const c = board.copy(); c.push(m); n += perft(c, depth - 1); }
    return n;
  }

  const uci = (m) => sqName(m[0]) + sqName(m[1]) + (m[2] || "");
  const cleanSan = (s) => String(s).replace(/0/g, "O").replace(/[+#!?]+$/, "");

  function numbered(sans, startPly) {
    startPly = startPly || 0;
    return sans.map((s, i) => {
      const k = i + startPly;
      if (k % 2 === 0) return `${k / 2 + 1}. ${s}`;
      if (i === 0) return `${(k - 1) / 2 + 1}... ${s}`;
      return s;
    }).join(" ");
  }

  /* PGN movetext -> [{san, comment}] ; keeps {comments} attached to the move before them */
  function parseMovetext(text) {
    const out = [];
    let i = 0, depth = 0;
    const s = String(text);
    while (i < s.length) {
      const ch = s[i];
      if (ch === "{") {
        const j = s.indexOf("}", i);
        const c = s.slice(i + 1, j < 0 ? s.length : j).trim();
        if (depth === 0 && out.length && !/^\[%/.test(c)) {
          const clean = c.replace(/\[%[^\]]*\]/g, "").trim();
          if (clean) out[out.length - 1].comment = (out[out.length - 1].comment ? out[out.length - 1].comment + " " : "") + clean;
        }
        if (depth === 0 && out.length) {
          const clk = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(c);
          if (clk) out[out.length - 1].clk = (+clk[1]) * 3600 + (+clk[2]) * 60 + parseFloat(clk[3]);
        }
        i = j < 0 ? s.length : j + 1; continue;
      }
      if (ch === "(") { depth++; i++; continue; }
      if (ch === ")") { depth = Math.max(0, depth - 1); i++; continue; }
      if (ch === ";") { const j = s.indexOf("\n", i); i = j < 0 ? s.length : j + 1; continue; }
      if (/\s/.test(ch)) { i++; continue; }
      let j = i;
      while (j < s.length && !/[\s{}();]/.test(s[j])) j++;
      let tok = s.slice(i, j);
      i = j;
      if (depth > 0) continue;
      if (/^\$\d+$/.test(tok) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) continue;
      tok = tok.replace(/^\d+\.+/, "");
      if (!tok || /^\d+$/.test(tok)) continue;
      out.push({ san: tok });
    }
    return out;
  }

  /* Split a multi-game PGN file into {headers, movetext} records. */
  function splitPgn(text) {
    const games = [];
    let cur = null, inMoves = false;
    for (const raw of String(text).replace(/\r/g, "").split("\n")) {
      const line = raw.trim();
      const h = /^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]$/.exec(line);
      if (h) {
        if (!cur || inMoves) { cur = { headers: {}, movetext: "" }; games.push(cur); inMoves = false; }
        cur.headers[h[1]] = h[2].replace(/\\"/g, '"');
      } else if (line) {
        if (!cur) { cur = { headers: {}, movetext: "" }; games.push(cur); }
        cur.movetext += " " + line;
        inMoves = true;
      }
    }
    return games;
  }

  const api = { Board, perft, uci, cleanSan, numbered, parseMovetext, splitPgn, sqName, sqIndex, START_FEN, FILES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Chess = api;
})(typeof window !== "undefined" ? window : globalThis);
