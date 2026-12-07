

# =====================================================================
# SECTION 1: CHESS ENGINE CORE (board, legal moves, SAN, FEN)
# Pure Python so it runs anywhere without installing anything.
# Squares: a1 = 0, b1 = 1, ... h8 = 63.
# =====================================================================

FILES = "abcdefgh"
START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
PIECE_VALUE = {"p": 1, "n": 3, "b": 3, "r": 5, "q": 9, "k": 0}


def sq_name(sq):
    return FILES[sq & 7] + str((sq >> 3) + 1)


def sq_index(name):
    return FILES.index(name[0]) + 8 * (int(name[1]) - 1)


def _build_tables():
    knight, king = [], []
    rays = []                                    # rays[sq][d] -> list of squares
    dirs = [(0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, 1), (1, -1), (-1, -1)]
    for sq in range(64):
        f, r = sq & 7, sq >> 3
        kn, kg = [], []
        for df, dr in [(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)]:
            if 0 <= f + df < 8 and 0 <= r + dr < 8:
                kn.append((r + dr) * 8 + f + df)
        for df, dr in dirs:
            if 0 <= f + df < 8 and 0 <= r + dr < 8:
                kg.append((r + dr) * 8 + f + df)
        knight.append(kn)
        king.append(kg)
        sq_rays = []
        for df, dr in dirs:
            ray, ff, rr = [], f + df, r + dr
            while 0 <= ff < 8 and 0 <= rr < 8:
                ray.append(rr * 8 + ff)
                ff += df
                rr += dr
            sq_rays.append(ray)
        rays.append(sq_rays)
    return knight, king, rays


KNIGHT_TARGETS, KING_TARGETS, RAYS = _build_tables()
ROOK_DIRS = (0, 1, 2, 3)
BISHOP_DIRS = (4, 5, 6, 7)


class IllegalMove(ValueError):
    pass


class Board:
    """A chess position. Moves are tuples (from_sq, to_sq, promo) with promo in '', 'q', 'r', 'b', 'n'."""

    __slots__ = ("b", "white", "castling", "ep", "halfmove", "fullmove", "kings")

    def __init__(self, fen=START_FEN):
        self.set_fen(fen)

    # ------------------------------------------------------------ setup
    def set_fen(self, fen):
        parts = fen.split()
        placement = parts[0]
        self.b = [""] * 64
        rank, file = 7, 0
        for ch in placement:
            if ch == "/":
                rank -= 1
                file = 0
            elif ch.isdigit():
                file += int(ch)
            else:
                self.b[rank * 8 + file] = ch
                file += 1
        self.white = (parts[1] if len(parts) > 1 else "w") == "w"
        self.castling = parts[2] if len(parts) > 2 and parts[2] != "-" else ""
        ep = parts[3] if len(parts) > 3 else "-"
        self.ep = sq_index(ep) if ep != "-" else -1
        self.halfmove = int(parts[4]) if len(parts) > 4 else 0
        self.fullmove = int(parts[5]) if len(parts) > 5 else 1
        self.kings = {True: self.b.index("K") if "K" in self.b else -1,
                      False: self.b.index("k") if "k" in self.b else -1}

    def copy(self):
        nb = Board.__new__(Board)
        nb.b = self.b[:]
        nb.white = self.white
        nb.castling = self.castling
        nb.ep = self.ep
        nb.halfmove = self.halfmove
        nb.fullmove = self.fullmove
        nb.kings = dict(self.kings)
        return nb

    # ------------------------------------------------------------ attacks
    def attacked(self, sq, by_white):
        b = self.b
        f = sq & 7
        if by_white:
            if f < 7 and sq >= 7 and b[sq - 7] == "P":
                return True
            if f > 0 and sq >= 9 and b[sq - 9] == "P":
                return True
            n, k, r, bi, q = "N", "K", "R", "B", "Q"
        else:
            if f > 0 and sq + 7 < 64 and b[sq + 7] == "p":
                return True
            if f < 7 and sq + 9 < 64 and b[sq + 9] == "p":
                return True
            n, k, r, bi, q = "n", "k", "r", "b", "q"
        for s in KNIGHT_TARGETS[sq]:
            if b[s] == n:
                return True
        for s in KING_TARGETS[sq]:
            if b[s] == k:
                return True
        rays = RAYS[sq]
        for d in ROOK_DIRS:
            for s in rays[d]:
                p = b[s]
                if p:
                    if p == r or p == q:
                        return True
                    break
        for d in BISHOP_DIRS:
            for s in rays[d]:
                p = b[s]
                if p:
                    if p == bi or p == q:
                        return True
                    break
        return False

    def in_check(self, white=None):
        side = self.white if white is None else white
        ksq = self.kings[side]
        return ksq >= 0 and self.attacked(ksq, not side)

    # ------------------------------------------------------------ move generation
    def _own(self, p):
        return p != "" and (p.isupper() == self.white)

    def pseudo_moves(self):
        b, white, out = self.b, self.white, []
        for sq in range(64):
            p = b[sq]
            if not p or p.isupper() != white:
                continue
            t = p.lower()
            if t == "p":
                self._pawn_moves(sq, out)
            elif t == "n":
                for s in KNIGHT_TARGETS[sq]:
                    q = b[s]
                    if not q or q.isupper() != white:
                        out.append((sq, s, ""))
            elif t == "k":
                for s in KING_TARGETS[sq]:
                    q = b[s]
                    if not q or q.isupper() != white:
                        out.append((sq, s, ""))
                self._castle_moves(sq, out)
            else:
                dirs = ROOK_DIRS if t == "r" else BISHOP_DIRS if t == "b" else range(8)
                rays = RAYS[sq]
                for d in dirs:
                    for s in rays[d]:
                        q = b[s]
                        if not q:
                            out.append((sq, s, ""))
                        else:
                            if q.isupper() != white:
                                out.append((sq, s, ""))
                            break
        return out

    def _pawn_moves(self, sq, out):
        b, white = self.b, self.white
        f, r = sq & 7, sq >> 3
        step, start_rank, last_rank = (8, 1, 7) if white else (-8, 6, 0)
        one = sq + step
        if 0 <= one < 64 and not b[one]:
            self._add_pawn(sq, one, last_rank, out)
            two = one + step
            if r == start_rank and not b[two]:
                out.append((sq, two, ""))
        for df in (-1, 1):
            if 0 <= f + df < 8:
                t = sq + step + df
                if 0 <= t < 64:
                    q = b[t]
                    if (q and q.isupper() != white) or t == self.ep:
                        self._add_pawn(sq, t, last_rank, out)

    @staticmethod
    def _add_pawn(frm, to, last_rank, out):
        if to >> 3 == last_rank:
            for pr in "qrbn":
                out.append((frm, to, pr))
        else:
            out.append((frm, to, ""))

    def _castle_moves(self, sq, out):
        b, white, c = self.b, self.white, self.castling
        if white and sq == 4:
            if "K" in c and b[7] == "R" and not b[5] and not b[6]:
                if not self.attacked(4, False) and not self.attacked(5, False) and not self.attacked(6, False):
                    out.append((4, 6, ""))
            if "Q" in c and b[0] == "R" and not b[1] and not b[2] and not b[3]:
                if not self.attacked(4, False) and not self.attacked(3, False) and not self.attacked(2, False):
                    out.append((4, 2, ""))
        elif not white and sq == 60:
            if "k" in c and b[63] == "r" and not b[61] and not b[62]:
                if not self.attacked(60, True) and not self.attacked(61, True) and not self.attacked(62, True):
                    out.append((60, 62, ""))
            if "q" in c and b[56] == "r" and not b[57] and not b[58] and not b[59]:
                if not self.attacked(60, True) and not self.attacked(59, True) and not self.attacked(58, True):
                    out.append((60, 58, ""))

    def is_legal_pseudo(self, m):
        """True if the pseudo-legal move m does not leave our own king in check."""
        frm, to, _ = m
        b = self.b
        piece, captured = b[frm], b[to]
        ep_sq = -1
        if piece in "Pp" and to == self.ep and not captured:
            ep_sq = to - 8 if piece == "P" else to + 8
        b[to], b[frm] = piece, ""
        ep_piece = ""
        if ep_sq >= 0:
            ep_piece, b[ep_sq] = b[ep_sq], ""
        ksq = to if piece in "Kk" else self.kings[self.white]
        ok = not self.attacked(ksq, not self.white)
        b[frm], b[to] = piece, captured
        if ep_sq >= 0:
            b[ep_sq] = ep_piece
        return ok

    def legal_moves(self):
        return [m for m in self.pseudo_moves() if self.is_legal_pseudo(m)]

    # ------------------------------------------------------------ making moves
    def push(self, m):
        frm, to, promo = m
        b = self.b
        piece, captured = b[frm], b[to]
        white = self.white
        if not piece:
            raise IllegalMove(f"no piece on {sq_name(frm)}")
        self.halfmove = 0 if (piece in "Pp" or captured) else self.halfmove + 1
        # en passant capture
        if piece in "Pp" and to == self.ep and not captured:
            b[to - 8 if white else to + 8] = ""
        b[to], b[frm] = piece, ""
        if promo:
            b[to] = promo.upper() if white else promo.lower()
        # castling: move the rook
        if piece in "Kk":
            self.kings[white] = to
            if to - frm == 2:
                b[to - 1], b[to + 1] = b[to + 1], ""
            elif frm - to == 2:
                b[to + 1], b[to - 2] = b[to - 2], ""
        # castling rights
        c = self.castling
        if c:
            for s in (frm, to):
                if s == 4:
                    c = c.replace("K", "").replace("Q", "")
                elif s == 60:
                    c = c.replace("k", "").replace("q", "")
                elif s == 0:
                    c = c.replace("Q", "")
                elif s == 7:
                    c = c.replace("K", "")
                elif s == 56:
                    c = c.replace("q", "")
                elif s == 63:
                    c = c.replace("k", "")
            self.castling = c
        # en passant square
        self.ep = (frm + to) // 2 if piece in "Pp" and abs(to - frm) == 16 else -1
        if not white:
            self.fullmove += 1
        self.white = not white
        return captured

    # ------------------------------------------------------------ SAN
    def san(self, m):
        frm, to, promo = m
        piece = self.b[frm]
        t = piece.lower()
        if t == "k" and abs(to - frm) == 2:
            s = "O-O" if to > frm else "O-O-O"
        else:
            capture = bool(self.b[to]) or (t == "p" and to == self.ep)
            if t == "p":
                s = (FILES[frm & 7] + "x" if capture else "") + sq_name(to)
                if promo:
                    s += "=" + promo.upper()
            else:
                s = piece.upper()
                others = [o for o in self.legal_moves()
                          if o[1] == to and o[0] != frm and self.b[o[0]] == piece]
                if others:
                    if all((o[0] & 7) != (frm & 7) for o in others):
                        s += FILES[frm & 7]
                    elif all((o[0] >> 3) != (frm >> 3) for o in others):
                        s += str((frm >> 3) + 1)
                    else:
                        s += sq_name(frm)
                s += ("x" if capture else "") + sq_name(to)
        nb = self.copy()
        nb.push(m)
        if nb.in_check():
            s += "#" if not nb.legal_moves() else "+"
        return s

    _SAN_RE = re.compile(r"^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQnbrq]))?$")
    _UCI_RE = re.compile(r"^([a-h][1-8])([a-h][1-8])([qrbnQRBN])?$")

    def parse_move(self, text):
        """Accepts SAN ('Nf3', 'exd5', 'O-O', 'e8=Q+') or UCI ('g1f3'). Returns a legal move tuple."""
        s = text.strip().replace("0", "O").rstrip("+#!?").replace("ep", "").strip()
        if not s:
            raise IllegalMove("empty move")
        mu = self._UCI_RE.match(s)
        if mu and len(s) in (4, 5):
            m = (sq_index(mu.group(1)), sq_index(mu.group(2)), (mu.group(3) or "").lower())
            legal = self.legal_moves()
            if m in legal:
                return m
            # castling given as king-takes-rook (e1h1) as some databases do
            if self.b[m[0]] in "Kk" and self.b[m[1]] in ("R" if self.white else "r"):
                alt = (m[0], m[0] + 2 if m[1] > m[0] else m[0] - 2, "")
                if alt in legal:
                    return alt
            raise IllegalMove(f"{text} is not legal here")
        if s in ("O-O", "O-O-O"):
            frm = 4 if self.white else 60
            m = (frm, frm + 2 if s == "O-O" else frm - 2, "")
            if m in self.legal_moves():
                return m
            raise IllegalMove(f"{text} is not legal here")
        mm = self._SAN_RE.match(s)
        if not mm and s[0] in "nrqk" and len(s) >= 3:          # tolerate lowercase piece letters
            mm = self._SAN_RE.match(s[0].upper() + s[1:])
        if not mm:
            raise IllegalMove(f"can't read the move '{text}'")
        pl, dfile, drank, _cap, target, promo = mm.groups()
        to = sq_index(target)
        promo = (promo or "").lower()
        white = self.white
        b = self.b
        cands = []
        if pl is None:                                        # pawn move
            pawn = "P" if white else "p"
            step = 8 if white else -8
            if dfile and FILES.index(dfile) != (to & 7):      # capture
                frm = to - step + (FILES.index(dfile) - (to & 7))
                if 0 <= frm < 64 and b[frm] == pawn:
                    cands.append(frm)
            else:
                frm = to - step
                if 0 <= frm < 64 and b[frm] == pawn:
                    cands.append(frm)
                elif 0 <= frm < 64 and not b[frm]:
                    frm2 = frm - step
                    if 0 <= frm2 < 64 and b[frm2] == pawn and (frm2 >> 3) == (1 if white else 6):
                        cands.append(frm2)
            if (to >> 3) in (0, 7) and not promo:
                promo = "q"
        else:
            piece = pl if white else pl.lower()
            t = pl.lower()
            if t == "n":
                cands = [s2 for s2 in KNIGHT_TARGETS[to] if b[s2] == piece]
            elif t == "k":
                cands = [s2 for s2 in KING_TARGETS[to] if b[s2] == piece]
            else:
                dirs = ROOK_DIRS if t == "r" else BISHOP_DIRS if t == "b" else range(8)
                for d in dirs:
                    for s2 in RAYS[to][d]:
                        if b[s2]:
                            if b[s2] == piece:
                                cands.append(s2)
                            break
        if dfile:
            cands = [c for c in cands if FILES[c & 7] == dfile]
        if drank:
            cands = [c for c in cands if str((c >> 3) + 1) == drank]
        legal = [(c, to, promo) for c in cands]
        legal = [m for m in legal if self._pseudo_ok(m) and self.is_legal_pseudo(m)]
        if len(legal) == 1:
            return legal[0]
        if not legal:
            raise IllegalMove(f"{text} is not legal here")
        raise IllegalMove(f"{text} is ambiguous here")

    def _pseudo_ok(self, m):
        """Basic sanity for parsed moves (target not own piece, pawn capture/push rules)."""
        frm, to, _ = m
        tgt = self.b[to]
        if tgt and tgt.isupper() == self.white:
            return False
        if self.b[frm] in "Pp":
            if (frm & 7) != (to & 7):
                return bool(tgt) or to == self.ep
            return not tgt
        return True

    def push_san(self, text):
        m = self.parse_move(text)
        self.push(m)
        return m

    # ------------------------------------------------------------ output
    def placement(self):
        rows = []
        for r in range(7, -1, -1):
            row, empty = "", 0
            for f in range(8):
                p = self.b[r * 8 + f]
                if p:
                    if empty:
                        row += str(empty)
                        empty = 0
                    row += p
                else:
                    empty += 1
            if empty:
                row += str(empty)
            rows.append(row)
        return "/".join(rows)

    def epd(self):
        """Position key: placement, side, castling, and en-passant only if a capture is really possible."""
        ep = "-"
        if self.ep >= 0:
            pawn = "P" if self.white else "p"
            f = self.ep & 7
            src_rank_sq = self.ep - 8 if self.white else self.ep + 8
            for df in (-1, 1):
                if 0 <= f + df < 8 and self.b[src_rank_sq + df] == pawn:
                    m = (src_rank_sq + df, self.ep, "")
                    if self.is_legal_pseudo(m):
                        ep = sq_name(self.ep)
                        break
        return f"{self.placement()} {'w' if self.white else 'b'} {self.castling or '-'} {ep}"

    def fen(self):
        return f"{self.epd()} {self.halfmove} {self.fullmove}"

    def material(self, white):
        total = 0
        for p in self.b:
            if p and p.isupper() == white:
                total += PIECE_VALUE[p.lower()]
        return total

    def non_pawn_material(self):
        return sum(PIECE_VALUE[p.lower()] for p in self.b if p and p not in "PpKk")

    def has_queens(self):
        return "Q" in self.b or "q" in self.b


def perft(board, depth):
    if depth == 0:
        return 1
    total = 0
    for m in board.legal_moves():
        nb = board.copy()
        nb.push(m)
        total += perft(nb, depth - 1)
    return total


def moves_to_uci(sans, board=None):
    """['e4','e5','Nf3'] -> ['e2e4','e7e5','g1f3']; raises IllegalMove with the bad move index."""
    board = board or Board()
    out = []
    for i, s in enumerate(sans):
        try:
            m = board.push_san(s)
        except IllegalMove as e:
            raise IllegalMove(f"move {i + 1} ('{s}'): {e}")
        out.append(uci(m))
    return out


def uci(m):
    return sq_name(m[0]) + sq_name(m[1]) + (m[2] or "")


def clean_san(s):
    return s.replace("0", "O").rstrip("+#!?")


def numbered(sans, start_ply=0):
    """['e4','e5','Nf3'] -> '1. e4 e5 2. Nf3' (start_ply lets you continue mid-game)."""
    out = []
    for i, s in enumerate(sans, start=start_ply):
        if i % 2 == 0:
            out.append(f"{i // 2 + 1}. {s}")
        elif i == start_ply:
            out.append(f"{i // 2 + 1}... {s}")
        else:
            out.append(s)
    return " ".join(out)


def pgn_moves_to_sans(text):
    """Strip move numbers, comments {..}, variations (..), NAGs and results from PGN movetext."""
    text = re.sub(r"\{[^}]*\}", " ", text)
    while "(" in text:
        new = re.sub(r"\([^()]*\)", " ", text)
        if new == text:
            break
        text = new
    text = re.sub(r"\$\d+", " ", text)
    out = []
    for tok in text.split():
        if re.match(r"^\d+\.+$", tok) or tok in ("1-0", "0-1", "1/2-1/2", "*"):
            continue
        tok = re.sub(r"^\d+\.+", "", tok)
        if tok:
            out.append(tok)
    return out
