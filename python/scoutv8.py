#!/usr/bin/env python3
"""
CHESS SCOUT 8  -  Opening Lab for Chess.com and Lichess players
==============================================================

What it does (all in plain words):
  * Reads your games from Chess.com or Lichess and shows your profile:
    ratings, activity, results, how your games end, best/worst hours, tilt.
  * Works out your PLAYING STYLE (attacker, solid builder, gambiteer ...).
  * Shows your opening repertoire with scores adjusted for opponent strength.
  * Finds your OPENING LEAKS: positions where your usual move scores worse
    than another popular move at your level (live Lichess data).
  * Recommends the BEST OPENINGS AND GAMBITS FOR YOU at your level, for both
    colours, using millions of real games at your rating.
  * Checks any opening or gambit: "does it work at my rating?"
  * Scouts an opponent: what they play, where they struggle, what to play.
  * TRAINS openings with SPACED REPETITION (like flashcards): build decks
    from an opening, from your leaks, or against a specific opponent.
  * EXPORTS everything to the Opening Gym web app (python scoutv8.py export
    <user>), so you can practise on a clickable board in your browser.

How to run:
  * In Spyder: press F5 (or `%run scoutv8.py`) and use the menu.
  * In a terminal:  python scoutv8.py            (menu)
                    python scoutv8.py --help     (all commands)

Needs only standard Python 3.8+ (no installs). Chess.com's public API needs
no key. Lichess's opening database needs a free personal token (the menu
helps you set it up once).
"""

import argparse
import getpass
import gzip
import hashlib
import json
import math
import os
import random
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

VERSION = "8.0"
APP_DIR = Path.home() / ".chess_scout"
USER_AGENT = "ChessScout/8.0 (personal opening trainer; Python urllib)"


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


# =====================================================================
# SECTION 2: CONSOLE LOOK, STORAGE AND NETWORK
# =====================================================================

class C:
    RST = "\033[0m"; BOLD = "\033[1m"; DIM = "\033[2m"
    WHITE = "\033[97m"; GRAY = "\033[90m"; CYAN = "\033[36m"; BLUE = "\033[38;5;39m"
    YELLOW = "\033[38;5;220m"; GREEN = "\033[38;5;48m"; RED = "\033[38;5;196m"
    MAGENTA = "\033[38;5;207m"; ORANGE = "\033[38;5;208m"
    H0 = "\033[38;5;236m"; H1 = "\033[38;5;28m"; H2 = "\033[38;5;34m"; H3 = "\033[38;5;40m"; H4 = "\033[38;5;46m"
    LIGHT_SQ = "\033[48;5;180m"; DARK_SQ = "\033[48;5;137m"; HL_SQ = "\033[48;5;143m"
    W_PIECE = "\033[1;97m"; B_PIECE = "\033[1;30m"

    @classmethod
    def disable(cls):
        for k in list(vars(cls)):
            if k.isupper():
                setattr(cls, k, "")


def setup_console(no_color=False):
    try:
        sys.stdout.reconfigure(errors="replace")
    except Exception:
        pass
    if no_color or os.environ.get("NO_COLOR"):
        C.disable()
    elif os.name == "nt":
        os.system("")                      # turns on colour codes in the Windows console


def term_width():
    try:
        return max(60, min(100, shutil.get_terminal_size().columns))
    except Exception:
        return 80


def banner(title, subtitle=""):
    w = term_width()
    print(f"\n{C.CYAN}{C.BOLD}+" + "=" * (w - 2) + "+")
    line = f" CHESS SCOUT {VERSION}  |  {title}"
    print("|" + line[: w - 2].ljust(w - 2) + "|")
    if subtitle:
        print("|" + (" " + subtitle)[: w - 2].ljust(w - 2) + "|")
    print("+" + "=" * (w - 2) + "+" + C.RST)


def section(title, hint=""):
    w = term_width()
    head = f"--- {title.upper()} "
    print(f"\n{C.YELLOW}{C.BOLD}{head}{C.GRAY}{'-' * max(2, w - len(head) - 1)}{C.RST}")
    if hint:
        print(f"{C.DIM}{hint}{C.RST}")


def note(text):
    print(f"{C.GRAY}{text}{C.RST}")


def warn(text):
    print(f"{C.ORANGE}! {text}{C.RST}")


def good_bad(value, good=55, bad=45, text=None):
    """Colour a percentage: green if >= good, red if <= bad, yellow otherwise."""
    col = C.GREEN if value >= good else C.RED if value <= bad else C.YELLOW
    return f"{col}{text if text is not None else f'{value:.0f}%'}{C.RST}"


def signed(value, unit="", good_if_positive=True, digits=0):
    if value is None:
        return f"{C.GRAY}-{C.RST}"
    if abs(value) < 0.5 * 10 ** -digits:
        return f"{C.GRAY}0{unit}{C.RST}"
    col = C.GREEN if (value > 0) == good_if_positive and abs(value) >= 0.5 else (
        C.RED if abs(value) >= 0.5 else C.GRAY)
    return f"{col}{value:+.{digits}f}{unit}{C.RST}"


def meter(value, width=20, lo=0, hi=100):
    """A text bar like [#######-------] for 0-100 style scores."""
    frac = 0 if hi == lo else max(0.0, min(1.0, (value - lo) / (hi - lo)))
    n = int(round(frac * width))
    return f"[{C.CYAN}{'#' * n}{C.GRAY}{'-' * (width - n)}{C.RST}]"


def strip_ansi(s):
    return re.sub(r"\033\[[0-9;]*m", "", s)


def table(headers, rows, aligns=None):
    """Prints a simple aligned table. Cells may contain colour codes."""
    aligns = aligns or ["<"] + [">"] * (len(headers) - 1)
    widths = [len(h) for h in headers]
    for r in rows:
        for i, cell in enumerate(r):
            widths[i] = max(widths[i], len(strip_ansi(str(cell))))

    def fmt(cells, color=""):
        out = []
        for i, cell in enumerate(cells):
            text = str(cell)
            pad = widths[i] - len(strip_ansi(text))
            out.append(text + " " * pad if aligns[i] == "<" else " " * pad + text)
        return color + "  ".join(out) + (C.RST if color else "")

    print("  " + fmt(headers, C.GRAY))
    print("  " + C.GRAY + "-" * (sum(widths) + 2 * (len(widths) - 1)) + C.RST)
    for r in rows:
        print("  " + fmt(r))


def ask(prompt, default=None, choices=None):
    tail = f" [{default}]" if default not in (None, "") else ""
    while True:
        try:
            ans = input(f"{C.CYAN}{prompt}{tail}: {C.RST}").strip()
        except EOFError:
            ans = ""
        if not ans and default is not None:
            ans = str(default)
        if choices is None or ans.lower() in choices:
            return ans
        print(f"  Please type one of: {', '.join(choices)}")


def ask_int(prompt, default=None, lo=None, hi=None):
    while True:
        ans = ask(prompt, default)
        try:
            v = int(ans)
            if (lo is None or v >= lo) and (hi is None or v <= hi):
                return v
        except (TypeError, ValueError):
            pass
        print("  Please type a whole number" + (f" between {lo} and {hi}" if lo is not None and hi is not None else "") + ".")


# ------------------------------------------------------------ storage

def app_path(*parts):
    p = APP_DIR.joinpath(*parts)
    p.parent.mkdir(parents=True, exist_ok=True)
    return p


def load_json(path, default):
    try:
        if str(path).endswith(".gz"):
            with gzip.open(path, "rt", encoding="utf-8") as f:
                return json.load(f)
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    if str(path).endswith(".gz"):
        with gzip.open(tmp, "wt", encoding="utf-8") as f:
            json.dump(data, f, separators=(",", ":"))
    else:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=1)
    os.replace(tmp, path)


def settings():
    return load_json(app_path("settings.json"), {})


def save_settings(s):
    save_json(app_path("settings.json"), s)


# ------------------------------------------------------------ network

class NetError(Exception):
    pass


class NotFound(NetError):
    pass


class AuthError(NetError):
    pass


class BadRequest(NetError):
    pass


def http_get(url, headers=None, timeout=40, retries=3, quiet=False):
    """GET with friendly errors and polite waiting when a site says 'slow down'."""
    hdrs = {"User-Agent": USER_AGENT}
    hdrs.update(headers or {})
    req = urllib.request.Request(url, headers=hdrs)
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or e.code == 410:
                raise NotFound(url)
            if e.code == 401 or e.code == 403:
                raise AuthError(url)
            if e.code == 400:
                raise BadRequest(url)
            if e.code == 429:
                if not quiet:
                    print(f"\n{C.ORANGE}The site asked us to slow down - waiting one minute...{C.RST}", flush=True)
                time.sleep(60)
                continue
            if 500 <= e.code < 600 and attempt < retries:
                time.sleep(2 + attempt * 3)
                continue
            raise NetError(f"{url} -> HTTP {e.code}")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if attempt < retries:
                time.sleep(2 + attempt * 2)
                continue
            raise NetError(f"Couldn't reach {urllib.parse.urlparse(url).netloc}: {e}")
    raise NetError(f"{url}: gave up after several tries")


def http_json(url, headers=None, **kw):
    return json.loads(http_get(url, headers, **kw).decode("utf-8"))


def http_ndjson(url, headers=None, timeout=60):
    """Streams newline-delimited JSON (Lichess game exports) one object at a time."""
    hdrs = {"User-Agent": USER_AGENT, "Accept": "application/x-ndjson"}
    hdrs.update(headers or {})
    req = urllib.request.Request(url, headers=hdrs)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                for raw in resp:
                    raw = raw.strip()
                    if raw:
                        yield json.loads(raw.decode("utf-8"))
            return
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise NotFound(url)
            if e.code == 429:
                print(f"\n{C.ORANGE}Lichess asked us to slow down - waiting one minute...{C.RST}", flush=True)
                time.sleep(60)
                continue
            raise NetError(f"{url} -> HTTP {e.code}")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if attempt < 3:
                time.sleep(3)
                continue
            raise NetError(f"Couldn't reach Lichess: {e}")


def cached_json(url, headers=None, max_age_days=7, refresh=False):
    key = hashlib.sha1(url.encode()).hexdigest()
    path = app_path("cache", key[:2], key + ".json")
    if not refresh and path.exists() and time.time() - path.stat().st_mtime < max_age_days * 86400:
        data = load_json(path, None)
        if data is not None:
            return data
    data = http_json(url, headers)
    save_json(path, data)
    return data


# ------------------------------------------------------------ Lichess token

TOKEN_FILES = [APP_DIR / "token.txt", Path.home() / ".opening_coach" / "token.txt"]


def lichess_token(required=False):
    tok = os.environ.get("LICHESS_TOKEN", "").strip()
    if tok:
        return tok
    for f in TOKEN_FILES:
        try:
            tok = f.read_text(encoding="utf-8").strip()
            if tok:
                return tok
        except OSError:
            pass
    if required:
        return setup_token()
    return None


def setup_token():
    section("Lichess token (one-time setup)")
    print("Lichess's opening database (millions of real games by rating) needs a free token.\n"
          "  1. Log in at lichess.org\n"
          "  2. Open  https://lichess.org/account/oauth/token/create\n"
          "  3. Give it any name (e.g. Chess Scout), tick nothing, click Create\n"
          "  4. Copy the token (starts with lip_) and paste it below\n")
    try:
        tok = getpass.getpass("Paste token (hidden; Enter to skip): ").strip()
    except Exception:
        tok = input("Paste token (Enter to skip): ").strip()
    if not tok:
        warn("No token - parts that need Lichess's opening database will be skipped.")
        return None
    path = app_path("token.txt")
    path.write_text(tok, encoding="utf-8")
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    print(f"{C.GREEN}Saved.{C.RST} (stored in {path}; delete the file to remove it)")
    return tok


# =====================================================================
# SECTION 3: OPENING NAMES, LICHESS OPENING DATABASE, GAME DOWNLOADS
# =====================================================================

OPENINGS_URL = "https://raw.githubusercontent.com/lichess-org/chess-openings/master/{}.tsv"

# Small built-in list so names still work offline (the full Lichess list has ~3,500 names).
BUILTIN_OPENINGS = """\
B00	King's Pawn Game	1. e4
A40	Queen's Pawn Game	1. d4
A10	English Opening	1. c4
A04	Zukertort Opening	1. Nf3
A02	Bird Opening	1. f4
C20	King's Pawn Game	1. e4 e5
C44	King's Knight Opening	1. e4 e5 2. Nf3
C44	King's Knight Opening: Normal Variation	1. e4 e5 2. Nf3 Nc6
C50	Italian Game	1. e4 e5 2. Nf3 Nc6 3. Bc4
C53	Italian Game: Classical Variation	1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5
C51	Italian Game: Evans Gambit	1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4
C55	Italian Game: Two Knights Defense	1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6
C57	Italian Game: Two Knights Defense, Fried Liver Attack	1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7
C50	Italian Game: Hungarian Defense	1. e4 e5 2. Nf3 Nc6 3. Bc4 Be7
C50	Italian Game: Blackburne-Kostic Gambit	1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4
C60	Ruy Lopez	1. e4 e5 2. Nf3 Nc6 3. Bb5
C68	Ruy Lopez: Exchange Variation	1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6
C65	Ruy Lopez: Berlin Defense	1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6
C45	Scotch Game	1. e4 e5 2. Nf3 Nc6 3. d4
C44	Scotch Game: Scotch Gambit	1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4
C46	Four Knights Game	1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6
C46	Three Knights Opening	1. e4 e5 2. Nf3 Nc6 3. Nc3
C42	Petrov's Defense	1. e4 e5 2. Nf3 Nf6
C42	Russian Game: Stafford Gambit	1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6
C41	Philidor Defense	1. e4 e5 2. Nf3 d6
C40	Latvian Gambit	1. e4 e5 2. Nf3 f5
C40	Elephant Gambit	1. e4 e5 2. Nf3 d5
C25	Vienna Game	1. e4 e5 2. Nc3
C30	King's Gambit	1. e4 e5 2. f4
C33	King's Gambit Accepted	1. e4 e5 2. f4 exf4
C30	King's Gambit Declined	1. e4 e5 2. f4 Bc5
C23	Bishop's Opening	1. e4 e5 2. Bc4
C21	Center Game	1. e4 e5 2. d4 exd4 3. Qxd4
C21	Danish Gambit	1. e4 e5 2. d4 exd4 3. c3
C20	King's Pawn Game: Wayward Queen Attack	1. e4 e5 2. Qh5
B20	Sicilian Defense	1. e4 c5
B27	Sicilian Defense: Hyperaccelerated Variation	1. e4 c5 2. Nf3 g6
B50	Sicilian Defense: Modern Variations	1. e4 c5 2. Nf3 d6
B90	Sicilian Defense: Najdorf Variation	1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6
B70	Sicilian Defense: Dragon Variation	1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6
B30	Sicilian Defense: Old Sicilian	1. e4 c5 2. Nf3 Nc6
B40	Sicilian Defense: French Variation	1. e4 c5 2. Nf3 e6
B22	Sicilian Defense: Alapin Variation	1. e4 c5 2. c3
B23	Sicilian Defense: Closed	1. e4 c5 2. Nc3
B21	Sicilian Defense: Smith-Morra Gambit	1. e4 c5 2. d4 cxd4 3. c3
B21	Sicilian Defense: Grand Prix Attack	1. e4 c5 2. f4
C00	French Defense	1. e4 e6
C00	French Defense: Normal Variation	1. e4 e6 2. d4 d5
C02	French Defense: Advance Variation	1. e4 e6 2. d4 d5 3. e5
C01	French Defense: Exchange Variation	1. e4 e6 2. d4 d5 3. exd5
C03	French Defense: Tarrasch Variation	1. e4 e6 2. d4 d5 3. Nd2
C10	French Defense: Paulsen Variation	1. e4 e6 2. d4 d5 3. Nc3
B10	Caro-Kann Defense	1. e4 c6
B12	Caro-Kann Defense: Advance Variation	1. e4 c6 2. d4 d5 3. e5
B13	Caro-Kann Defense: Exchange Variation	1. e4 c6 2. d4 d5 3. exd5
B15	Caro-Kann Defense: Main Line	1. e4 c6 2. d4 d5 3. Nc3
B12	Caro-Kann Defense: Maróczy Variation	1. e4 c6 2. d4 d5 3. f3
B01	Scandinavian Defense	1. e4 d5
B01	Scandinavian Defense: Mieses-Kotroc Variation	1. e4 d5 2. exd5 Qxd5
B07	Pirc Defense	1. e4 d6
B06	Modern Defense	1. e4 g6
B02	Alekhine Defense	1. e4 Nf6
B00	Nimzowitsch Defense	1. e4 Nc6
B00	Owen Defense	1. e4 b6
D00	Queen's Pawn Game: Accelerated London System	1. d4 d5 2. Bf4
D02	Queen's Pawn Game: Zukertort Variation	1. d4 d5 2. Nf3
D06	Queen's Gambit	1. d4 d5 2. c4
D30	Queen's Gambit Declined	1. d4 d5 2. c4 e6
D20	Queen's Gambit Accepted	1. d4 d5 2. c4 dxc4
D10	Slav Defense	1. d4 d5 2. c4 c6
D08	Queen's Gambit Declined: Albin Countergambit	1. d4 d5 2. c4 e5
D07	Queen's Gambit Declined: Chigorin Defense	1. d4 d5 2. c4 Nc6
D00	Blackmar-Diemer Gambit	1. d4 d5 2. e4
D00	Queen's Pawn Game: Colle System	1. d4 d5 2. e3
D01	Rapport-Jobava System	1. d4 d5 2. Nc3
A45	Indian Defense	1. d4 Nf6
A46	Indian Defense: London System	1. d4 Nf6 2. Bf4
A45	Trompowsky Attack	1. d4 Nf6 2. Bg5
A50	Indian Defense: Normal Variation	1. d4 Nf6 2. c4
E00	Indian Defense: East Indian Defense	1. d4 Nf6 2. c4 e6
E60	King's Indian Defense	1. d4 Nf6 2. c4 g6
D80	Grünfeld Defense	1. d4 Nf6 2. c4 g6 3. Nc3 d5
E20	Nimzo-Indian Defense	1. d4 Nf6 2. c4 e6 3. Nc3 Bb4
A56	Benoni Defense	1. d4 Nf6 2. c4 c5
A57	Benko Gambit	1. d4 Nf6 2. c4 c5 3. d5 b5
A51	Indian Defense: Budapest Defense	1. d4 Nf6 2. c4 e5
A80	Dutch Defense	1. d4 f5
A40	Englund Gambit	1. d4 e5
A41	Queen's Pawn Game: Modern Defense	1. d4 g6
A40	Horwitz Defense	1. d4 e6
"""


def norm_name(text):
    """'King's Gambit' / 'kings-gambit' / 'Grünfeld' -> comparable plain words."""
    t = (text or "").lower().replace("'", "").replace("\u2019", "").replace("-", " ")
    t = t.replace("\u00fc", "u").replace("\u00e9", "e").replace("\u00f3", "o")
    return re.sub(r"[^a-z0-9 ]", " ", t)


def family(name):
    return (name or "Unknown").split(":")[0].strip()


def variation(name):
    name = name or "Unknown"
    fam, _, rest = name.partition(":")
    if not rest.strip():
        return fam.strip()
    return f"{fam.strip()}: {rest.split(',')[0].strip()}"


def is_gambit_name(name):
    n = (name or "").lower()
    for phrase in ("queen's gambit declined", "queen's gambit accepted", "queen's gambit refused", "queen's gambit"):
        n = n.replace(phrase, "")
    return "gambit" in n


class OpeningBook:
    """Names positions the way Lichess does: the deepest named position reached (handles move-order tricks)."""

    def __init__(self, refresh=False):
        self.lines = []                 # (eco, name, sans)
        self.index = {}                 # epd -> (eco, name, ply)
        self._load(refresh)

    def _load(self, refresh):
        path = app_path("openings.tsv")
        text = None
        fresh = path.exists() and time.time() - path.stat().st_mtime < 60 * 86400
        if fresh and not refresh:
            text = path.read_text(encoding="utf-8")
        else:
            try:
                note("Getting the list of opening names from Lichess (about once every 2 months)...")
                chunks = []
                for vol in "abcde":
                    chunks.append(http_get(OPENINGS_URL.format(vol), timeout=30).decode("utf-8"))
                text = "\n".join(chunks)
                path.write_text(text, encoding="utf-8")
            except NetError:
                text = path.read_text(encoding="utf-8") if path.exists() else None
        if not text:
            text = BUILTIN_OPENINGS
        for line in text.splitlines():
            parts = line.split("\t")
            if len(parts) < 3 or parts[0] == "eco":
                continue
            eco, name, pgn = parts[0], parts[1], parts[2]
            sans = pgn_moves_to_sans(pgn)
            bd = Board()
            try:
                for s in sans:
                    bd.push_san(s)
            except IllegalMove:
                continue
            self.lines.append((eco, name, sans))
            key = bd.epd()
            if key not in self.index or len(sans) < self.index[key][2]:
                self.index[key] = (eco, name, len(sans))

    def find(self, query):
        """Best opening for a typed name: exact match first, else every word present; shortest line wins."""
        q = " ".join(norm_name(query).split())
        words = q.split()

        def norm(n):
            return " ".join(norm_name(n).split())
        exact = [l for l in self.lines if norm(l[1]) == q]
        matches = exact or [l for l in self.lines if all(w in norm(l[1]) for w in words)]
        if not matches:
            return None, []
        matches.sort(key=lambda l: (len(l[2]), l[1]))
        others = []
        for _, name, _ in matches[1:]:
            if name != matches[0][1] and name not in others:
                others.append(name)
        return matches[0], others[:6]


# ------------------------------------------------------------ Lichess opening database (explorer)

EXPLORER_URL = "https://explorer.lichess.ovh/lichess"
LOW = "low"
GROUPS = [LOW, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]
EXPLORER_SPEED = {"bullet": "bullet", "blitz": "blitz", "rapid": "rapid", "classical": "classical",
                  "daily": "correspondence", "ultrabullet": "ultraBullet", "correspondence": "correspondence"}


def group_label(g):
    if g == LOW:
        return "under 1000"
    i = GROUPS.index(g) + 1
    return f"{g}+" if i == len(GROUPS) else f"{g}-{GROUPS[i] - 1}"


def group_for(rating):
    return LOW if rating < 1000 else max(x for x in GROUPS[1:] if x <= rating)


def to_lichess_rating(rating, site, speed):
    """Rough Chess.com -> Lichess conversion (forum/ChessGoals data: gaps of ~100-400 points
    at club level, shrinking to ~0 near 2200). Lichess ratings pass through unchanged."""
    if site == "lichess" or not rating:
        return rating
    if speed == "rapid":
        est = 0.55 * rating + 990
    elif speed == "daily":
        est = 0.60 * rating + 880
    else:
        est = 0.65 * rating + 770
    return int(max(400, round(est)))


class Explorer:
    """Lichess opening database: results of millions of rated games, split by rating group and speed."""

    def __init__(self, token, refresh=False):
        self.token = token
        self.refresh = refresh
        self.low_value = None
        self.calls = 0

    def _fetch(self, params):
        url = EXPLORER_URL + "?" + urllib.parse.urlencode(params, safe=",", quote_via=urllib.parse.quote)
        self.calls += 1
        return cached_json(url, {"Authorization": f"Bearer {self.token}", "Accept": "application/json"},
                           max_age_days=7, refresh=self.refresh)

    def position(self, ucis, speed=None, group=None, moves=12):
        """Stats for the position after the UCI moves. speed/group None = every speed/rating."""
        params = {"variant": "standard", "fen": START_FEN, "moves": moves, "topGames": 0, "recentGames": 0}
        if ucis:
            params["play"] = ",".join(ucis)
        if speed:
            params["speeds"] = EXPLORER_SPEED.get(speed, speed)
        if group is None:
            return self._fetch(params)
        if group != LOW:
            params["ratings"] = str(group)
            return self._fetch(params)
        for value in [self.low_value] if self.low_value else ["0", "400"]:
            try:
                params["ratings"] = value
                data = self._fetch(params)
                self.low_value = value
                return data
            except BadRequest:
                continue
        return {"white": 0, "draws": 0, "black": 0, "moves": []}

    def at_level(self, ucis, speed, group, min_games=300):
        """Stats at the player's rating group; widens to neighbouring groups if the line is rare there."""
        data = self.position(ucis, speed, group)
        n = data.get("white", 0) + data.get("draws", 0) + data.get("black", 0)
        if n >= min_games or group is None:
            return data, [group]
        i = GROUPS.index(group)
        used = [group]
        merged = {"white": data.get("white", 0), "draws": data.get("draws", 0), "black": data.get("black", 0),
                  "moves": [dict(m) for m in data.get("moves", [])], "opening": data.get("opening")}
        for j in (i - 1, i + 1):
            if 0 <= j < len(GROUPS):
                extra = self.position(ucis, speed, GROUPS[j])
                used.append(GROUPS[j])
                for k in ("white", "draws", "black"):
                    merged[k] += extra.get(k, 0)
                by_uci = {m["uci"]: m for m in merged["moves"]}
                for m in extra.get("moves", []):
                    if m["uci"] in by_uci:
                        for k in ("white", "draws", "black"):
                            by_uci[m["uci"]][k] = by_uci[m["uci"]].get(k, 0) + m.get(k, 0)
                    else:
                        merged["moves"].append(dict(m))
        merged["moves"].sort(key=lambda m: -(m.get("white", 0) + m.get("draws", 0) + m.get("black", 0)))
        return merged, used


def wdl(data):
    return data.get("white", 0), data.get("draws", 0), data.get("black", 0)


def score_for(white, draws, black, color_white):
    """-> (games, points per 100 games for the given colour, win%, draw%, loss%)"""
    n = white + draws + black
    if not n:
        return 0, None, None, None, None
    w, l = (white, black) if color_white else (black, white)
    return n, 100.0 * (w + draws / 2) / n, 100.0 * w / n, 100.0 * draws / n, 100.0 * l / n


def luck_margin(n):
    """How much luck alone could move a score (in points per 100 games), roughly 2 standard errors."""
    return 100.0 / math.sqrt(n) if n else 999.0


def verdict(diff, n, min_games=200):
    if n < min_games or diff is None:
        return "Not enough games"
    if abs(diff) < max(1.0, luck_margin(n)):
        return "About average"
    if diff >= 3:
        return "Works well"
    if diff > 0:
        return "Slightly better"
    if diff <= -3:
        return "Struggles"
    return "Slightly worse"


def verdict_color(v):
    return {"Works well": C.GREEN, "Slightly better": C.GREEN, "Struggles": C.RED,
            "Slightly worse": C.ORANGE, "About average": C.YELLOW}.get(v, C.GRAY) + v + C.RST


# ------------------------------------------------------------ game downloads

DRAW_CODES = {"agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"}
HOW_CHESSCOM = {"checkmated": "checkmate", "resigned": "resignation", "timeout": "time",
                "abandoned": "abandoned", "agreed": "agreement", "repetition": "repetition",
                "stalemate": "stalemate", "insufficient": "insufficient material",
                "timevsinsufficient": "insufficient material", "50move": "50-move rule", "lose": "other"}
HOW_LICHESS = {"mate": "checkmate", "resign": "resignation", "outoftime": "time", "timeout": "abandoned",
               "draw": "agreement/repetition", "stalemate": "stalemate", "cheat": "fair-play ban",
               "insufficientMaterialClaim": "insufficient material", "variantEnd": "other"}
CLK_RE = re.compile(r"\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]")


def _time_control(tc):
    tc = tc or ""
    if "/" in tc:
        return 0, 0
    base, _, inc = tc.partition("+")
    try:
        return int(float(base)), int(float(inc or 0))
    except ValueError:
        return 0, 0


def norm_chesscom(g, user):
    if g.get("rules", "chess") != "chess" or not g.get("pgn"):
        return None
    setup = g.get("initial_setup")
    if (setup and not setup.startswith(START_FEN.split(" ")[0])) or '[SetUp "1"]' in g["pgn"]:
        return None                                   # games started from a custom position
    w, b = g.get("white", {}), g.get("black", {})
    if w.get("username", "").lower() == user:
        me, opp, color = w, b, "w"
    elif b.get("username", "").lower() == user:
        me, opp, color = b, w, "b"
    else:
        return None
    code = me.get("result", "")
    if code == "win":
        res, how = "W", HOW_CHESSCOM.get(opp.get("result", ""), "other")
    elif code in DRAW_CODES:
        res, how = "D", HOW_CHESSCOM.get(code, "draw")
    else:
        res, how = "L", HOW_CHESSCOM.get(code, "other")
    pgn = g["pgn"]
    movetext = re.sub(r"^\[.*\]\s*$", "", pgn, flags=re.M)
    sans = pgn_moves_to_sans(movetext)
    clocks = [int(h) * 3600 + int(m) * 60 + float(s) for h, m, s in CLK_RE.findall(movetext)]
    base, inc = _time_control(g.get("time_control"))
    acc = g.get("accuracies") or {}
    return {
        "id": g.get("uuid") or g.get("url"), "site": "chesscom", "url": g.get("url", ""),
        "t": int(g.get("end_time", 0)), "speed": g.get("time_class", "other"), "rated": bool(g.get("rated", True)),
        "color": color, "opp": opp.get("username", "?"), "r": me.get("rating"), "or": opp.get("rating"),
        "res": res, "how": how, "moves": sans,
        "clk": [round(c, 1) for c in clocks[(0 if color == "w" else 1)::2]] if len(clocks) >= len(sans) - 1 else [],
        "base": base, "inc": inc,
        "acc": acc.get("white" if color == "w" else "black"), "oacc": acc.get("black" if color == "w" else "white"),
    }


def norm_lichess(g, user):
    if g.get("variant", "standard") != "standard":
        return None
    status = g.get("status", "")
    if status in ("aborted", "noStart", "created", "started", "unknownFinish"):
        return None
    pw, pb = g.get("players", {}).get("white", {}), g.get("players", {}).get("black", {})
    wname = (pw.get("user") or {}).get("name", "")
    bname = (pb.get("user") or {}).get("name", "")
    if wname.lower() == user:
        me, opp, color, oname = pw, pb, "w", bname
    elif bname.lower() == user:
        me, opp, color, oname = pb, pw, "b", wname
    else:
        return None
    if "aiLevel" in opp:
        return None                                  # skip games against the computer
    winner = g.get("winner")
    if winner:
        res = "W" if winner[0] == color else "L"
    else:
        res = "D"
    how = HOW_LICHESS.get(status, status or "other")
    if res == "D" and status == "outoftime":
        how = "insufficient material"
    sans = (g.get("moves") or "").split()
    clocks = g.get("clocks") or []
    clock = g.get("clock") or {}
    speed = g.get("speed", "other")
    speed = {"ultraBullet": "ultrabullet", "correspondence": "daily"}.get(speed, speed)
    return {
        "id": g.get("id"), "site": "lichess", "url": "https://lichess.org/" + str(g.get("id", "")),
        "t": int((g.get("lastMoveAt") or g.get("createdAt") or 0) / 1000), "speed": speed,
        "rated": bool(g.get("rated", False)), "color": color, "opp": oname or "?",
        "r": me.get("rating"), "or": opp.get("rating"), "res": res, "how": how, "moves": sans,
        "clk": [round(c / 100.0, 1) for c in clocks[(0 if color == "w" else 1)::2]],
        "base": int(clock.get("initial", 0)), "inc": int(clock.get("increment", 0)),
        "acc": (me.get("analysis") or {}).get("accuracy"), "oacc": (opp.get("analysis") or {}).get("accuracy"),
    }


class Player:
    def __init__(self, site, user):
        self.site, self.user = site, user.lower()
        self.name = user
        self.ratings = {}          # speed -> {"rating", "best", "games", "record"}
        self.extra = {}            # title, country, joined, puzzles ...
        self.games = []            # normalized, oldest first

    @property
    def label(self):
        return f"{self.name} ({'Chess.com' if self.site == 'chesscom' else 'Lichess'})"

    def main_speed(self):
        cnt = Counter(g["speed"] for g in self.games if g["speed"] in ("bullet", "blitz", "rapid", "classical", "daily"))
        return cnt.most_common(1)[0][0] if cnt else "blitz"

    def rating_for(self, speed):
        r = (self.ratings.get(speed) or {}).get("rating")
        if r:
            return r
        recent = [g["r"] for g in self.games if g["speed"] == speed and g.get("r")]
        return recent[-1] if recent else 1500


def load_player(site, user, limit=3000, refresh=True):
    user = user.strip()
    if site == "chesscom":
        return _load_chesscom(user, limit, refresh)
    return _load_lichess(user, limit, refresh)


def _load_chesscom(user, limit, refresh):
    u = user.lower()
    base = f"https://api.chess.com/pub/player/{urllib.parse.quote(u)}"
    p = Player("chesscom", user)
    cache_path = app_path("games", f"chesscom_{u}.json.gz")
    cache = load_json(cache_path, {"v": 1, "months": {}, "games": {}, "profile": {}, "stats": {}})
    try:
        profile = http_json(base)
        stats = http_json(base + "/stats")
        archives = http_json(base + "/games/archives").get("archives", [])
        cache["profile"], cache["stats"] = profile, stats
    except NotFound:
        raise SystemExit(f"{C.RED}Chess.com has no player called '{user}'.{C.RST}")
    except NetError as e:
        if not cache["games"]:
            raise SystemExit(f"{C.RED}Couldn't reach Chess.com ({e}).{C.RST}")
        warn("Couldn't reach Chess.com - using the games saved last time.")
        profile, stats, archives, refresh = cache["profile"], cache["stats"], [], False
    p.name = profile.get("username", user)
    p.extra = {"title": profile.get("title"), "joined": profile.get("joined"),
               "country": (profile.get("country") or "").rsplit("/", 1)[-1],
               "followers": profile.get("followers"), "url": profile.get("url")}
    for speed, key in (("bullet", "chess_bullet"), ("blitz", "chess_blitz"), ("rapid", "chess_rapid"),
                       ("daily", "chess_daily")):
        d = stats.get(key)
        if d:
            rec = d.get("record", {})
            p.ratings[speed] = {"rating": (d.get("last") or {}).get("rating"), "best": (d.get("best") or {}).get("rating"),
                                "games": rec.get("win", 0) + rec.get("loss", 0) + rec.get("draw", 0),
                                "record": (rec.get("win", 0), rec.get("loss", 0), rec.get("draw", 0))}
    p.extra["puzzles"] = (stats.get("tactics") or {}).get("highest", {}).get("rating")
    p.extra["puzzle_rush"] = (stats.get("puzzle_rush") or {}).get("best", {}).get("score")

    if refresh and archives:
        now = datetime.now(timezone.utc)
        current = f"{now.year:04d}/{now.month:02d}"
        have, fetched = 0, 0
        for url in reversed(archives):                       # newest month first
            month = "/".join(url.rstrip("/").split("/")[-2:])
            info = cache["months"].get(url)
            if not (info and info.get("complete")):
                print(f"\r{C.GRAY}  Downloading Chess.com games: {month}  (games so far: {have})   {C.RST}",
                      end="", flush=True)
                try:
                    data = http_json(url)
                except NetError:
                    continue
                n = 0
                for g in data.get("games", []):
                    ng = norm_chesscom(g, u)
                    if ng:
                        cache["games"][ng["id"]] = ng
                        n += 1
                info = cache["months"][url] = {"complete": month < current, "n": n}
                fetched += 1
                if fetched % 6 == 0:
                    save_json(cache_path, cache)
            have += info.get("n", 0)
            if have >= limit:
                break
        if fetched:
            print()
        save_json(cache_path, cache)
    games = sorted(cache["games"].values(), key=lambda g: g["t"])
    p.games = games[-limit:] if limit else games
    return p


def _load_lichess(user, limit, refresh):
    u = user.lower()
    p = Player("lichess", user)
    cache_path = app_path("games", f"lichess_{u}.json.gz")
    cache = load_json(cache_path, {"v": 1, "games": {}, "profile": {}, "newest": 0, "oldest": 0, "exhausted": False})
    token = lichess_token()
    auth = {"Authorization": f"Bearer {token}"} if token else {}
    try:
        profile = http_json(f"https://lichess.org/api/user/{urllib.parse.quote(u)}", auth)
        cache["profile"] = profile
    except NotFound:
        raise SystemExit(f"{C.RED}Lichess has no player called '{user}'.{C.RST}")
    except NetError as e:
        if not cache["games"]:
            raise SystemExit(f"{C.RED}Couldn't reach Lichess ({e}).{C.RST}")
        warn("Couldn't reach Lichess - using the games saved last time.")
        profile, refresh = cache["profile"], False
    p.name = profile.get("username", user)
    p.extra = {"title": profile.get("title"), "joined": int(profile.get("createdAt", 0) / 1000) or None,
               "country": (profile.get("profile") or {}).get("flag") or (profile.get("profile") or {}).get("country"),
               "url": profile.get("url")}
    for speed, key in (("bullet", "bullet"), ("blitz", "blitz"), ("rapid", "rapid"), ("classical", "classical"),
                       ("daily", "correspondence"), ("ultrabullet", "ultraBullet")):
        d = (profile.get("perfs") or {}).get(key)
        if d and d.get("games"):
            p.ratings[speed] = {"rating": d.get("rating"), "best": None, "games": d.get("games"),
                                "record": None, "provisional": d.get("prov", False)}
    p.extra["puzzles"] = ((profile.get("perfs") or {}).get("puzzle") or {}).get("rating")

    if refresh:
        params = "moves=true&opening=true&clocks=true&accuracy=true&finished=true&pgnInJson=false"
        base = f"https://lichess.org/api/games/user/{urllib.parse.quote(u)}?{params}"
        jobs = []
        if cache["games"]:
            jobs.append(base + f"&since={cache['newest'] + 1}")
            if len(cache["games"]) < limit and not cache.get("exhausted"):
                jobs.append(base + f"&until={cache['oldest'] - 1}&max={limit - len(cache['games'])}")
        else:
            jobs.append(base + f"&max={limit}")
        for url in jobs:
            got = 0
            older = "until=" in url
            asked = int(re.search(r"max=(\d+)", url).group(1)) if "max=" in url else None
            try:
                for raw in http_ndjson(url, auth):
                    got += 1
                    ts = int(raw.get("createdAt", 0))
                    cache["newest"] = max(cache["newest"], ts)
                    cache["oldest"] = ts if not cache["oldest"] else min(cache["oldest"], ts)
                    ng = norm_lichess(raw, u)
                    if ng:
                        cache["games"][ng["id"]] = ng
                    if got % 50 == 0:
                        print(f"\r{C.GRAY}  Downloading Lichess games: {got}   {C.RST}", end="", flush=True)
            except NetError as e:
                warn(f"Lichess download stopped early ({e}).")
            if got >= 50:
                print()
            if asked is not None and got < asked:
                cache["exhausted"] = True                 # Lichess has no older games to give
        save_json(cache_path, cache)
    games = sorted(cache["games"].values(), key=lambda g: g["t"])
    p.games = games[-limit:] if limit else games
    return p


# ------------------------------------------------------------ per-game features (computed once, cached)

FEATURE_V = 1


def game_features(g, book):
    """Walks the game once: opening name, first moves (UCI), material swings, castling, endgame, clocks."""
    f = g.get("f")
    if f and f.get("v") == FEATURE_V:
        return f
    sans = g["moves"]
    me_white = g["color"] == "w"
    bd = Board()
    f = {"v": FEATURE_V, "op": "Unknown", "eco": "", "op_ply": 0, "uci": [], "md": [], "plies": 0,
         "castle": None, "castle_side": None, "opp_castle_side": None, "queens_off": None, "endgame": None,
         "checks": 0, "caps": 0, "early_queen": False, "gambit": None, "ok": True}
    for i, s in enumerate(sans):
        mine = (i % 2 == 0) == me_white
        try:
            m = bd.push_san(s)
        except IllegalMove:
            f["ok"] = False
            break
        f["plies"] = i + 1
        if i < 24:
            f["uci"].append(uci(m))
        if i < 40:
            hit = book.index.get(bd.epd())
            if hit:
                f["eco"], f["op"], f["op_ply"] = hit[0], hit[1], i + 1
        if i < 30:
            f["md"].append(bd.material(me_white) - bd.material(not me_white))
        if mine:
            if "+" in s or "#" in s:
                f["checks"] += 1
            if "x" in s:
                f["caps"] += 1
            if s.startswith("O-O") and f["castle"] is None:
                f["castle"] = i + 1
                f["castle_side"] = "Q" if s.startswith("O-O-O") else "K"
            if s.startswith("Q") and i < 10:
                f["early_queen"] = True
        elif s.startswith("O-O") and f["opp_castle_side"] is None:
            f["opp_castle_side"] = "Q" if s.startswith("O-O-O") else "K"
        if f["queens_off"] is None and not bd.has_queens():
            f["queens_off"] = i + 1
        if f["endgame"] is None and bd.non_pawn_material() <= 26:
            f["endgame"] = i + 1
    # gambit: an opening with "Gambit" in its name, and someone really was a pawn or more down just after it
    if is_gambit_name(f["op"]) and f["md"]:
        window = f["md"][f["op_ply"]: f["op_ply"] + 6] or f["md"][-3:]
        if any(x <= -1 for x in window):
            f["gambit"] = "me"
        elif any(x >= 1 for x in window):
            f["gambit"] = "opp"
    # clock use
    clk, base = g.get("clk") or [], g.get("base") or 0
    if clk and base:
        first = clk[: min(10, len(clk))]
        used = base + g.get("inc", 0) * len(first) - first[-1] if first else 0
        f["open_time"] = round(max(0.0, used) / base, 3)
        f["low_clock"] = min(clk) < 0.1 * base
    g["f"] = f
    return f


# =====================================================================
# SECTION 4: ANALYSIS HELPERS (scores adjusted for opponent strength)
# =====================================================================

def expected(r, o):
    """Elo expected score (0..1) for a player rated r against o."""
    return 1.0 / (1.0 + 10 ** ((o - r) / 400.0))


class Perf:
    """Running results: points per 100 games, and how that compares with what the ratings predicted."""
    __slots__ = ("n", "w", "d", "l", "pts", "exp")

    def __init__(self):
        self.n = self.w = self.d = self.l = 0
        self.pts = self.exp = 0.0

    def add(self, g):
        self.n += 1
        if g["res"] == "W":
            self.w += 1
            self.pts += 1
        elif g["res"] == "D":
            self.d += 1
            self.pts += 0.5
        else:
            self.l += 1
        if g.get("r") and g.get("or"):
            self.exp += expected(g["r"], g["or"])
        else:
            self.exp += 0.5
        return self

    @property
    def score(self):
        return 100.0 * self.pts / self.n if self.n else None

    @property
    def vs_rating(self):
        """Extra points per 100 games compared with what the two ratings predicted."""
        return 100.0 * (self.pts - self.exp) / self.n if self.n else None

    def pct(self, k):
        return 100.0 * getattr(self, k) / self.n if self.n else 0.0


def perf_of(games):
    p = Perf()
    for g in games:
        p.add(g)
    return p


def personal_verdict(p, min_games=8):
    if p.n < min_games:
        return f"{C.GRAY}few games{C.RST}"
    v = p.vs_rating
    if abs(v) < max(2.0, 0.8 * luck_margin(p.n)):
        return f"{C.YELLOW}normal{C.RST}"
    return f"{C.GREEN}strong{C.RST}" if v > 0 else f"{C.RED}weak spot{C.RST}"


def perf_cells(label, p, show_verdict=True):
    cells = [label, f"{p.n}", f"{p.pct('w'):.0f}%", f"{p.pct('d'):.0f}%", f"{p.pct('l'):.0f}%",
             good_bad(p.score, 55, 45) if p.n else "-", signed(p.vs_rating)]
    if show_verdict:
        cells.append(personal_verdict(p))
    return cells


PERF_HEAD = ["", "Games", "Win", "Draw", "Loss", "Score", "vs rating"]
PERF_LEGEND = ("Score = points per 100 games (win 1, draw 1/2).  vs rating = extra points per 100 games "
               "compared with what your and your opponents' ratings predicted (+ is good).")


def fmt_date(ts):
    try:
        return datetime.fromtimestamp(ts).strftime("%d %b %Y")
    except (OSError, OverflowError, ValueError, TypeError):
        return "?"


def side_games(games, color):
    return [g for g in games if g["color"] == color]


def first_moves(g, k):
    return tuple(clean_san(s) for s in g["moves"][:k])


def line_text(sans):
    return numbered(list(sans)) if sans else "(start position)"


def split_sessions(games, gap=1800):
    sess, cur, last = [], [], None
    for g in games:
        if last is not None and g["t"] - last > gap:
            sess.append(cur)
            cur = []
        cur.append(g)
        last = g["t"]
    if cur:
        sess.append(cur)
    return sess


# =====================================================================
# SECTION 5: PLAYING STYLE
# =====================================================================

ARCHETYPES = {
    "Gambiteer": ("You give material early for speed and attack.",
                  "Opponents who don't know the theory get crushed quickly.",
                  "Calm defenders who simply keep the pawn; endgames a pawn down.",
                  {"gambit", "sharp", "aggressive", "open"}),
    "Attacker": ("You go for the king: checks, sacrifices, opposite-side castling.",
                 "You win fast when the attack lands.",
                 "Over-pressing in balanced positions; leaving your own king loose.",
                 {"aggressive", "sharp", "open", "gambit"}),
    "Solid builder": ("You castle early, keep pawns healthy and avoid wild positions.",
                      "Few quick losses; steady results against weaker players.",
                      "Can drift into passive positions; sometimes too few winning chances.",
                      {"solid", "positional", "low_theory"}),
    "Endgame grinder": ("You do best in long games and simplified positions.",
                        "You squeeze points out of 'equal' endgames.",
                        "Sharp opening theory and early tactics against you.",
                        {"solid", "positional"}),
    "Counter-puncher": ("You let the opponent come forward, then hit back.",
                        "Punishing over-aggressive opponents.",
                        "Getting squeezed slowly by patient players.",
                        {"counterattack", "sharp", "flexible"}),
    "Clock fighter": ("Many of your games are decided by the clock.",
                      "You keep opponents under time pressure.",
                      "Losing good positions on time - your openings should be quick to play.",
                      {"low_theory", "solid", "flexible"}),
    "All-rounder": ("No single habit dominates - you play many kinds of positions.",
                    "Flexible; hard to prepare against.",
                    "Pick a repertoire on purpose so your openings work together.",
                    {"flexible", "solid", "open"}),
}


def clamp(x, lo=0.0, hi=100.0):
    return max(lo, min(hi, x))


def style_profile(games):
    """Turns habits from the games into 0-100 style scores and a plain-language archetype."""
    gs = [g for g in games if g.get("f", {}).get("plies", 0) >= 10]
    n = len(gs)
    if n < 20:
        return None
    fs = [g["f"] for g in gs]
    wins = [g for g in gs if g["res"] == "W"]
    losses = [g for g in gs if g["res"] == "L"]
    ev = {}
    ev["checks"] = sum(f["checks"] for f in fs) / n
    both_castled = [f for f in fs if f["castle_side"] and f["opp_castle_side"]]
    ev["opp_castle"] = 100.0 * sum(1 for f in both_castled if f["castle_side"] != f["opp_castle_side"]) / max(1, len(both_castled))
    ev["gambits"] = 100.0 * sum(1 for f in fs if f["gambit"] == "me") / n
    ev["fast_wins"] = 100.0 * sum(1 for g in wins if g["f"]["plies"] <= 60) / max(1, len(wins))
    ev["castle_early"] = 100.0 * sum(1 for f in fs if f["castle"] and f["castle"] <= 20) / n
    ev["never_castle"] = 100.0 * sum(1 for f in fs if not f["castle"] and f["plies"] >= 40) / n
    ev["queens_early"] = 100.0 * sum(1 for f in fs if f["queens_off"] and f["queens_off"] <= 40) / n
    ev["early_queen"] = 100.0 * sum(1 for f in fs if f["early_queen"]) / n
    ev["draws"] = 100.0 * sum(1 for g in gs if g["res"] == "D") / n
    ev["avg_moves"] = sum(f["plies"] for f in fs) / n / 2
    eg = [g for g in gs if g["f"]["endgame"]]
    ev["endgame_share"] = 100.0 * len(eg) / n
    p_all, p_eg = perf_of(gs), perf_of(eg)
    ev["endgame_vs"] = (p_eg.vs_rating - p_all.vs_rating) if len(eg) >= 15 else None
    ev["time_losses"] = 100.0 * sum(1 for g in losses if g["how"] == "time") / max(1, len(losses))
    ev["time_wins"] = 100.0 * sum(1 for g in wins if g["how"] == "time") / max(1, len(wins))
    lows = [f for f in fs if "low_clock" in f]
    ev["low_clock"] = 100.0 * sum(1 for f in lows if f["low_clock"]) / len(lows) if lows else None
    opens = [f["open_time"] for f in fs if "open_time" in f]
    ev["open_time"] = 100.0 * sum(opens) / len(opens) if opens else None
    ev["mate_wins"] = 100.0 * sum(1 for g in wins if g["how"] == "checkmate") / max(1, len(wins))
    ev["mate_losses"] = 100.0 * sum(1 for g in losses if g["how"] == "checkmate") / max(1, len(losses))
    accs = [g["acc"] for g in gs if g.get("acc")]
    ev["accuracy"] = sum(accs) / len(accs) if accs else None
    ev["acc_games"] = len(accs)

    axes = {}
    axes["Attack"] = clamp(0.30 * clamp((ev["checks"] - 1.5) / 5 * 100) + 0.20 * clamp(ev["opp_castle"] / 30 * 100)
                           + 0.25 * clamp(ev["gambits"] / 12 * 100) + 0.25 * clamp((ev["fast_wins"] - 15) / 45 * 100))
    axes["Solidity"] = clamp(0.40 * clamp((ev["castle_early"] - 25) / 55 * 100) + 0.20 * clamp(ev["draws"] / 12 * 100)
                             + 0.20 * (100 - clamp(ev["early_queen"] / 35 * 100)) + 0.20 * (100 - clamp(ev["never_castle"] / 25 * 100)))
    axes["Gambit appetite"] = clamp(ev["gambits"] / 12 * 100)
    axes["Endgame skill"] = clamp(50 + 4 * ev["endgame_vs"]) if ev["endgame_vs"] is not None else None
    axes["Clock control"] = clamp(100 - ev["time_losses"] * 2.2 - (ev["low_clock"] or 0) * 0.5)
    axes["Tactical finish"] = clamp((ev["mate_wins"] - 5) / 35 * 100)

    if axes["Gambit appetite"] >= 60:
        arch = "Gambiteer"
    elif ev["time_losses"] >= 30:
        arch = "Clock fighter"
    elif axes["Attack"] >= 62:
        arch = "Attacker"
    elif axes["Endgame skill"] is not None and axes["Endgame skill"] >= 68:
        arch = "Endgame grinder"
    elif axes["Solidity"] >= 62 and axes["Attack"] < 50:
        arch = "Solid builder"
    elif ev["mate_losses"] < 20 and axes["Attack"] < 45 and ev["fast_wins"] >= 35:
        arch = "Counter-puncher"
    else:
        arch = "All-rounder"
    return {"axes": axes, "evidence": ev, "archetype": arch, "tags": set(ARCHETYPES[arch][3]), "games": n}


def show_style(st, who="You"):
    section("Playing style", "Worked out from habits in your games - a rough guide, not a verdict.")
    if not st:
        note("Not enough games yet (need about 20+ finished games).")
        return
    arch = st["archetype"]
    desc, strength, watch, _ = ARCHETYPES[arch]
    print(f"  {C.MAGENTA}{C.BOLD}{who}: {arch}{C.RST}  -  {desc}")
    print(f"  {C.GREEN}Strength:{C.RST} {strength}")
    print(f"  {C.ORANGE}Watch out for:{C.RST} {watch}\n")
    for name, val in st["axes"].items():
        if val is None:
            print(f"  {name:<16} {C.GRAY}not enough games{C.RST}")
        else:
            print(f"  {name:<16} {meter(val)} {val:3.0f}")
    ev = st["evidence"]
    print(f"\n  {C.GRAY}Evidence:{C.RST} {ev['checks']:.1f} checks per game | castled by move 10 in {ev['castle_early']:.0f}% | "
          f"opposite-side castling {ev['opp_castle']:.0f}% | gambits {ev['gambits']:.1f}% of games")
    print(f"            wins in under 30 moves {ev['fast_wins']:.0f}% | average game {ev['avg_moves']:.0f} moves | "
          f"draws {ev['draws']:.0f}% | endgames reached {ev['endgame_share']:.0f}%")
    extra = f"            losses on time {ev['time_losses']:.0f}% of losses"
    if ev["low_clock"] is not None:
        extra += f" | under 10% of your clock in {ev['low_clock']:.0f}% of games"
    if ev["open_time"] is not None:
        extra += f" | first 10 moves use {ev['open_time']:.0f}% of your time"
    print(extra)
    if ev["accuracy"] is not None:
        print(f"            average accuracy {ev['accuracy']:.1f}% (from {ev['acc_games']} analysed games)")


# =====================================================================
# SECTION 6: PROFILE REPORT
# =====================================================================

def show_ratings(p):
    section("Ratings")
    rows = []
    for speed in ("bullet", "blitz", "rapid", "classical", "daily", "ultrabullet"):
        d = p.ratings.get(speed)
        if not d:
            continue
        rec = d.get("record")
        rec_txt = f"{C.GREEN}{rec[0]}W{C.RST} {C.RED}{rec[1]}L{C.RST} {C.GRAY}{rec[2]}D{C.RST}" if rec else f"{d.get('games', 0)} games"
        lich = ""
        if p.site == "chesscom" and d.get("rating"):
            lich = f"~{to_lichess_rating(d['rating'], 'chesscom', speed)}"
        rows.append([speed.capitalize(), f"{C.CYAN}{d.get('rating') or '-'}{C.RST}" + ("?" if d.get("provisional") else ""),
                     f"{C.YELLOW}{d.get('best') or '-'}{C.RST}", rec_txt] + ([lich] if p.site == "chesscom" else []))
    head = ["Format", "Now", "Best", "Record"] + (["Lichess equiv."] if p.site == "chesscom" else [])
    if rows:
        table(head, rows)
    if p.extra.get("puzzles"):
        print(f"  Puzzles: {p.extra['puzzles']}" + (f"   Puzzle Rush best: {p.extra['puzzle_rush']}" if p.extra.get("puzzle_rush") else ""))
    if p.site == "chesscom":
        note("  Lichess equiv. is a rough conversion used to pick your level in Lichess's database.")


def show_results(p, games):
    section("Results overview", PERF_LEGEND)
    rows = [perf_cells("All games", perf_of(games)),
            perf_cells("As White", perf_of(side_games(games, "w"))),
            perf_cells("As Black", perf_of(side_games(games, "b")))]
    for speed in ("bullet", "blitz", "rapid", "classical", "daily"):
        sg = [g for g in games if g["speed"] == speed]
        if sg:
            rows.append(perf_cells(speed.capitalize(), perf_of(sg)))
    table(PERF_HEAD + ["Verdict"], rows)


def show_endings(games):
    section("How your games end")
    for res, title, col in (("W", "Your wins", C.GREEN), ("L", "Your losses", C.RED), ("D", "Draws", C.YELLOW)):
        sub = [g for g in games if g["res"] == res]
        if not sub:
            continue
        cnt = Counter(g["how"] for g in sub)
        parts = [f"{how} {100.0 * c / len(sub):.0f}%" for how, c in cnt.most_common(4)]
        print(f"  {col}{title:<12}{C.RST} ({len(sub)}): " + " | ".join(parts))
    losses = [g for g in games if g["res"] == "L"]
    if losses:
        t = 100.0 * sum(1 for g in losses if g["how"] == "time") / len(losses)
        m = 100.0 * sum(1 for g in losses if g["how"] == "checkmate") / len(losses)
        tips = []
        if t >= 25:
            tips.append(f"{t:.0f}% of your losses are on time - play your openings faster or choose a slower format.")
        if m >= 35:
            tips.append(f"{m:.0f}% of your losses end in checkmate - check your king's safety every few moves.")
        if not tips:
            tips.append("Most losses come from being outplayed on the board (resignations), not from the clock.")
        for tip in tips:
            print(f"  {C.CYAN}Tip:{C.RST} {tip}")


def show_heatmap(games):
    section("Activity (last year)")
    daily = Counter(datetime.fromtimestamp(g["t"]).strftime("%Y-%m-%d") for g in games)
    cols = max(20, min(52, term_width() - 10))
    today = datetime.today().date()
    last = datetime.fromtimestamp(games[-1]["t"]).date() if games else today
    if (today - last).days > 30:
        today = last
        print(f"  {C.GRAY}(no recent games - showing the year up to {fmt_date(games[-1]['t'])}){C.RST}")
    start = today - timedelta(days=cols * 7 - 1)
    start -= timedelta(days=(start.weekday() + 1) % 7)            # start on a Sunday
    labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    for row in range(7):
        line = f"  {C.GRAY}{labels[row] if row in (1, 3, 5) else '   '} {C.RST}"
        for col in range(cols + 1):
            d = start + timedelta(days=col * 7 + row)
            if d > today:
                line += " "
                continue
            v = daily.get(d.strftime("%Y-%m-%d"), 0)
            ch = C.H0 if v == 0 else C.H1 if v <= 2 else C.H2 if v <= 5 else C.H3 if v <= 9 else C.H4
            line += f"{ch}#{C.RST}"
        print(line)
    active = sum(1 for k in daily if k >= start.strftime("%Y-%m-%d"))
    print(f"  {C.GRAY}# = a day; brighter = more games (1-2, 3-5, 6-9, 10+). Active on {active} days in this period.{C.RST}")


def show_time_patterns(games):
    section("When you play best", "Only time slots with at least 15 games are judged.")
    slots = defaultdict(Perf)
    days = defaultdict(Perf)
    for g in games:
        dt = datetime.fromtimestamp(g["t"])
        slots[dt.hour // 3].add(g)
        days[dt.strftime("%a")].add(g)
    rows = []
    for k in sorted(slots):
        p = slots[k]
        rows.append([f"{k * 3:02d}:00-{k * 3 + 3:02d}:00", str(p.n), good_bad(p.score) if p.n else "-", signed(p.vs_rating),
                     personal_verdict(p, 15)])
    table(["Time of day", "Games", "Score", "vs rating", ""], rows)
    judged = [(k, p) for k, p in slots.items() if p.n >= 15]
    if len(judged) >= 2:
        best = max(judged, key=lambda kp: kp[1].vs_rating)
        worst = min(judged, key=lambda kp: kp[1].vs_rating)
        if best[1].vs_rating - worst[1].vs_rating >= 4:
            print(f"  {C.GREEN}Best:{C.RST} {best[0] * 3:02d}:00-{best[0] * 3 + 3:02d}:00   "
                  f"{C.RED}Worst:{C.RST} {worst[0] * 3:02d}:00-{worst[0] * 3 + 3:02d}:00  "
                  f"(a {best[1].vs_rating - worst[1].vs_rating:.0f}-point gap per 100 games)")
    dd = [f"{d} {good_bad(days[d].score, text=f'{days[d].score:.0f}')}" for d in
          ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun") if days[d].n >= 10]
    if dd:
        print("  By weekday (score): " + "  ".join(dd))


def show_tilt(games):
    section("Sessions and tilt", "A session = games with less than 30 minutes between them.")
    sess = split_sessions(games)
    by_pos = {"1st game": Perf(), "2nd-3rd": Perf(), "4th-6th": Perf(), "7th+": Perf()}
    after = {"after a win": Perf(), "after a loss": Perf(), "after a draw": Perf()}
    requeue = 0
    streak = {"W": 0, "L": 0}
    best = {"W": 0, "L": 0}
    for s in sess:
        for i, g in enumerate(s):
            key = "1st game" if i == 0 else "2nd-3rd" if i < 3 else "4th-6th" if i < 6 else "7th+"
            by_pos[key].add(g)
            if i > 0:
                prev = s[i - 1]
                after[{"W": "after a win", "L": "after a loss", "D": "after a draw"}[prev["res"]]].add(g)
                if prev["res"] == "L" and g["t"] - prev["t"] <= 120 + (g.get("base") or 0) * 2:
                    requeue += 1
    for g in games:
        for r in ("W", "L"):
            streak[r] = streak[r] + 1 if g["res"] == r else 0
            best[r] = max(best[r], streak[r])
    table(["", "Games", "Score", "vs rating", ""],
          [[k, str(p.n), good_bad(p.score) if p.n else "-", signed(p.vs_rating), personal_verdict(p, 15)]
           for k, p in list(by_pos.items()) + list(after.items()) if p.n])
    lens = [len(s) for s in sess]
    print(f"  Sessions: {len(sess)}  |  average {sum(lens) / max(1, len(lens)):.1f} games  |  "
          f"longest win streak {C.GREEN}{best['W']}{C.RST}  |  longest losing streak {C.RED}{best['L']}{C.RST}  |  "
          f"instant re-queues after a loss: {requeue}")
    al, aw = after["after a loss"], after["after a win"]
    if al.n >= 15 and aw.n >= 15 and aw.vs_rating - al.vs_rating >= 4:
        print(f"  {C.CYAN}Tip:{C.RST} after a loss you score {aw.vs_rating - al.vs_rating:.0f} points per 100 games worse than "
              f"after a win. A short break after losing would likely save rating.")
    late = by_pos["7th+"]
    if late.n >= 15 and late.vs_rating <= by_pos["1st game"].vs_rating - 5:
        print(f"  {C.CYAN}Tip:{C.RST} you play worse after 6+ games in a row - shorter sessions may help.")


def repertoire_table(games, color, depth_label="family", min_games=4, limit=10):
    groups = defaultdict(list)
    for g in games:
        f = g.get("f", {})
        name = family(f.get("op")) if depth_label == "family" else variation(f.get("op"))
        groups[name].append(g)
    rows = []
    for name, gs in sorted(groups.items(), key=lambda kv: -len(kv[1]))[:limit]:
        if len(gs) < min_games:
            continue
        p = perf_of(gs)
        rows.append(perf_cells(name[:48], p))
    return rows


def show_repertoire(p, games):
    section("Your opening repertoire", PERF_LEGEND)
    w = side_games(games, "w")
    b = side_games(games, "b")
    if w:
        fm = defaultdict(list)
        for g in w:
            if g["moves"]:
                fm["1. " + clean_san(g["moves"][0])].append(g)
        print(f"\n  {C.WHITE}{C.BOLD}As White - first move{C.RST}")
        table(PERF_HEAD + ["Verdict"], [perf_cells(k, perf_of(v)) for k, v in sorted(fm.items(), key=lambda kv: -len(kv[1]))[:5]])
        print(f"\n  {C.WHITE}{C.BOLD}As White - openings{C.RST}")
        rows = repertoire_table(w, "w", "variation")
        table(PERF_HEAD + ["Verdict"], rows) if rows else note("  Not enough games per opening yet.")
    for first, title in (("e4", "against 1.e4"), ("d4", "against 1.d4"), (None, "against other first moves")):
        sub = [g for g in b if g["moves"] and ((clean_san(g["moves"][0]) == first) if first else
                                               clean_san(g["moves"][0]) not in ("e4", "d4"))]
        if len(sub) < 4:
            continue
        print(f"\n  {C.WHITE}{C.BOLD}As Black {title}{C.RST} ({len(sub)} games)")
        rows = repertoire_table(sub, "b", "variation")
        table(PERF_HEAD + ["Verdict"], rows) if rows else note("  Not enough games per opening yet.")


def show_best_worst(games):
    groups = defaultdict(list)
    for g in games:
        groups[(g["color"], variation(g.get("f", {}).get("op")))].append(g)
    scored = [(k, perf_of(v)) for k, v in groups.items() if len(v) >= 10]
    if len(scored) < 3:
        return
    scored.sort(key=lambda kp: kp[1].vs_rating)
    section("Best and worst openings for you", "Openings with 10+ games, ranked by score vs rating.")
    for title, items, col in (("Best", scored[::-1][:3], C.GREEN), ("Worst", scored[:3], C.RED)):
        for (color, name), pf in items:
            print(f"  {col}{title:<6}{C.RST} {'White' if color == 'w' else 'Black'}: {name[:48]:<48} "
                  f"{pf.n:>4} games  {signed(pf.vs_rating)} vs rating")


def build_tree(games, max_ply=16):
    """Position tree keyed by move sequence (clean SAN): visits, results and moves played next."""
    tree = defaultdict(lambda: {"n": 0, "perf": Perf(), "next": Counter(), "uci": None})
    for g in games:
        sans = [clean_san(s) for s in g["moves"][:max_ply + 1]]
        ucis = g.get("f", {}).get("uci", [])
        for k in range(min(max_ply, len(sans)) + 1):
            node = tree[tuple(sans[:k])]
            node["n"] += 1
            node["perf"].add(g)
            if node["uci"] is None and len(ucis) >= k:
                node["uci"] = tuple(ucis[:k])
            if k < len(sans):
                node["next"][sans[k]] += 1
    return tree


def show_trouble_replies(games, color, min_games=5):
    """Opponent replies after which you score badly (from your own games, no database needed)."""
    tree = build_tree(side_games(games, color), 12)
    overall = perf_of(side_games(games, color))
    bad = []
    for key, node in tree.items():
        k = len(key)
        opp_moved_last = k > 0 and ((k % 2 == 0) if color == "w" else (k % 2 == 1))
        if not opp_moved_last or node["n"] < min_games:
            continue
        pf = node["perf"]
        if pf.vs_rating <= overall.vs_rating - 12 and pf.score <= 42:
            parent = tree[key[:-1]]
            if node["n"] >= 0.15 * parent["n"] or node["n"] >= 8:
                bad.append((pf.vs_rating - overall.vs_rating, key, pf))
    bad.sort()
    shown, seen = 0, []
    for diff, key, pf in bad:
        if any(key[:len(s)] == s for s in seen):
            continue                                   # skip children of a line already shown
        seen.append(key)
        print(f"  {C.RED}x{C.RST} {line_text(key):<56} {pf.n:>3} games, you score {pf.score:.0f} ({signed(diff)} vs your usual)")
        shown += 1
        if shown >= 6:
            break
    return shown


def show_drift(games):
    if len(games) < 60:
        return
    cut = int(len(games) * 0.75)
    old, new = games[:cut], games[cut:]
    section("Repertoire changes", f"Your latest {len(new)} games compared with the {len(old)} before them.")
    for color, title in (("w", "White"), ("b", "Black")):
        o = Counter(variation(g["f"]["op"]) for g in old if g["color"] == color)
        nw = Counter(variation(g["f"]["op"]) for g in new if g["color"] == color)
        to, tn = sum(o.values()) or 1, sum(nw.values()) or 1
        changes = []
        for name in set(o) | set(nw):
            d = 100.0 * nw[name] / tn - 100.0 * o[name] / to
            if abs(d) >= 5 and (nw[name] >= 3 or o[name] >= 6):
                changes.append((d, name))
        changes.sort(reverse=True)
        if changes:
            ups = [f"{C.GREEN}+{d:.0f}%{C.RST} {nm}" for d, nm in changes if d > 0][:3]
            downs = [f"{C.RED}{d:.0f}%{C.RST} {nm}" for d, nm in changes if d < 0][-3:]
            print(f"  {title}: " + "; ".join(ups + downs))
        else:
            print(f"  {title}: no big changes.")


def report_profile(p, book, opts):
    games = [g for g in p.games if not opts.get("rated_only") or g["rated"]]
    if opts.get("speed"):
        games = [g for g in games if g["speed"] == opts["speed"]]
    for g in games:
        game_features(g, book)
    banner(p.label, f"{len(games)} games from {fmt_date(games[0]['t']) if games else '-'} to "
                    f"{fmt_date(games[-1]['t']) if games else '-'}" + (f"  |  {opts['speed']} only" if opts.get("speed") else ""))
    extra = []
    if p.extra.get("title"):
        extra.append(f"Title: {p.extra['title']}")
    if p.extra.get("country"):
        extra.append(f"Country: {p.extra['country']}")
    if p.extra.get("joined"):
        extra.append(f"Joined: {fmt_date(p.extra['joined'])}")
    if extra:
        print("  " + "   ".join(extra))
    show_ratings(p)
    if not games:
        warn("No finished standard games found.")
        return None
    show_results(p, games)
    show_endings(games)
    show_heatmap(games)
    show_time_patterns(games)
    show_tilt(games)
    st = style_profile(games)
    show_style(st)
    show_repertoire(p, games)
    show_best_worst(games)
    for color, title in (("w", "as White"), ("b", "as Black")):
        section(f"Opponent replies that hurt you {title}", "Positions after the opponent's move where your score drops a lot.")
        if not show_trouble_replies(games, color):
            note("  Nothing stands out - no reply hurts you much more than average.")
    show_drift(games)
    return st


# =====================================================================
# SECTION 7: OPENING LEAKS (your moves vs the best popular move at your level)
# =====================================================================

def player_level(p, speed=None):
    speed = speed or p.main_speed()
    r = p.rating_for(speed)
    lr = to_lichess_rating(r, p.site, speed)
    return speed, r, lr, group_for(lr)


def move_stats(data, color_white):
    """Explorer moves -> list of dicts with games, share and score for the side to move."""
    moves = data.get("moves", [])
    total = sum(m.get("white", 0) + m.get("draws", 0) + m.get("black", 0) for m in moves) or 1
    out = []
    for m in moves:
        n, score, w, d, l = score_for(m.get("white", 0), m.get("draws", 0), m.get("black", 0), color_white)
        if not n:
            continue
        out.append({"san": m.get("san"), "uci": m.get("uci"), "n": n, "share": 100.0 * n / total,
                    "score": score, "win": w, "draw": d, "loss": l,
                    "adj": (score * n + 50.0 * 150) / (n + 150)})      # shrunk toward 50 for small samples
    return out


def best_move(stats, min_share=4.0, min_games=80):
    pool = [m for m in stats if m["share"] >= min_share and m["n"] >= min_games]
    if not pool:
        pool = sorted(stats, key=lambda m: -m["n"])[:1]
    return max(pool, key=lambda m: (m["adj"], m["n"])) if pool else None


def find_leaks(p, book, explorer, speed=None, max_positions=25, min_visits=4, progress=True):
    games = [g for g in p.games]
    for g in games:
        game_features(g, book)
    speed, r, lr, grp = player_level(p, speed)
    leaks, checked = [], 0
    for color in ("w", "b"):
        tree = build_tree(side_games(games, color), 14)
        cands = []
        for key, node in tree.items():
            k = len(key)
            my_turn = (k % 2 == 0) if color == "w" else (k % 2 == 1)
            if my_turn and node["n"] >= min_visits and node["next"] and node["uci"] is not None and len(node["uci"]) == k:
                cands.append((node["n"], key, node))
        cands.sort(key=lambda c: -c[0])
        for visits, key, node in cands[:max_positions]:
            checked += 1
            if progress:
                print(f"\r{C.GRAY}  Checking your positions against Lichess's database: {checked}   {C.RST}", end="", flush=True)
            data, _ = explorer.at_level(list(node["uci"]), speed, grp)
            stats = move_stats(data, color == "w")
            if not stats:
                continue
            mine_san, mine_n = node["next"].most_common(1)[0]
            mine = next((m for m in stats if clean_san(m["san"]) == mine_san), None)
            best = best_move(stats)
            if not best or clean_san(best["san"]) == mine_san:
                continue
            my_games = [g for g in side_games(games, color) if first_moves(g, len(key) + 1) == key + (mine_san,)]
            pf = perf_of(my_games)
            if mine is None or mine["n"] < 50:
                gap = None
                if mine is None or mine["n"] < 20:
                    if pf.n >= 4 and pf.vs_rating < -5:
                        leaks.append({"color": color, "key": key, "uci": node["uci"], "visits": visits, "mine": mine_san,
                                      "mine_stats": mine, "best": best, "gap": None, "perf": pf, "rare": True})
                continue
            gap = best["adj"] - mine["adj"]
            if gap >= 2.5:
                leaks.append({"color": color, "key": key, "uci": node["uci"], "visits": visits, "mine": mine_san,
                              "mine_stats": mine, "best": best, "gap": gap, "perf": pf, "rare": False})
    if progress and checked:
        print()
    leaks.sort(key=lambda L: -((L["gap"] or 4) * L["visits"]))
    return leaks, (speed, r, lr, grp)


def report_leaks(p, book, explorer, speed=None, limit=10):
    banner(p.label, "Opening leaks: where your usual move scores worse than another popular move")
    leaks, (speed, r, lr, grp) = find_leaks(p, book, explorer, speed)
    print(f"  Level used: {speed}, rating {r}" + (f" (~{lr} on Lichess)" if p.site == "chesscom" else "")
          + f"  ->  Lichess games rated {group_label(grp)}")
    section("Your biggest opening leaks", "Ranked by points lost x how often you reach the position.")
    if not leaks:
        print(f"  {C.GREEN}No clear leaks found{C.RST} - your usual moves score as well as the alternatives at your level.")
        return leaks
    for i, L in enumerate(leaks[:limit], 1):
        who = "White" if L["color"] == "w" else "Black"
        mv_num = numbered([L["mine"]], len(L["key"]))
        best_num = numbered([L["best"]["san"]], len(L["key"]))
        print(f"\n  {C.BOLD}{i}. {line_text(L['key'])}{C.RST}  {C.GRAY}(you, {who}, reached this {L['visits']} times){C.RST}")
        if L["rare"]:
            print(f"     You usually play {C.ORANGE}{mv_num}{C.RST} - rarely played at your level, and you score "
                  f"{signed(L['perf'].vs_rating)} vs rating with it ({L['perf'].n} games).")
        else:
            ms = L["mine_stats"]
            print(f"     You usually play {C.ORANGE}{mv_num}{C.RST}: scores {ms['score']:.0f} at your level ({ms['n']:,} games).")
        b = L["best"]
        print(f"     Better: {C.GREEN}{best_num}{C.RST}: scores {b['score']:.0f} ({b['n']:,} games, played {b['share']:.0f}% of the time)"
              + (f"  ->  {C.GREEN}+{L['gap']:.1f}{C.RST} points per 100 games" if L["gap"] else ""))
        if L["perf"].n:
            pf = L["perf"]
            print(f"     Your own results after {mv_num}: {pf.w}W {pf.l}L {pf.d}D ({signed(pf.vs_rating)} vs rating)")
    print(f"\n  {C.CYAN}Next:{C.RST} add these to your training deck so the better move becomes automatic "
          f"(menu: 8 Build a training deck -> 2 Fix my opening leaks).")
    return leaks


# =====================================================================
# SECTION 8: OPENING RECOMMENDATIONS (best openings and gambits for you)
# Each "decision" is a position where you choose; options are compared at
# your rating level against the average result from that same position.
# Tags: aggressive, sharp, gambit, open, solid, positional, flexible,
#       counterattack, low_theory, high_theory
# =====================================================================

DECISIONS = [
    ("w", "Your first move as White", "", [
        ("1.e4 (King's pawn)", "e4", {"open", "aggressive"}),
        ("1.d4 (Queen's pawn)", "d4", {"solid", "positional"}),
        ("1.c4 (English)", "c4", {"positional", "flexible"}),
        ("1.Nf3 (Reti / Zukertort)", "Nf3", {"flexible", "solid"})]),
    ("w", "After 1.e4 e5", "e4 e5", [
        ("2.Nf3 (main line)", "Nf3", {"open", "solid"}),
        ("2.Nc3 Vienna Game", "Nc3", {"flexible", "aggressive", "low_theory"}),
        ("2.f4 King's Gambit", "f4", {"gambit", "sharp", "aggressive"}),
        ("2.Bc4 Bishop's Opening", "Bc4", {"solid", "low_theory"}),
        ("2.d4 exd4 3.c3 Danish Gambit", "d4 exd4 c3", {"gambit", "sharp", "aggressive"})]),
    ("w", "After 1.e4 e5 2.Nf3 Nc6", "e4 e5 Nf3 Nc6", [
        ("3.Bc4 Italian Game", "Bc4", {"open", "aggressive", "low_theory"}),
        ("3.Bb5 Ruy Lopez", "Bb5", {"positional", "high_theory"}),
        ("3.d4 Scotch Game", "d4", {"open", "aggressive"}),
        ("3.Nc3 Three/Four Knights", "Nc3", {"solid", "low_theory"}),
        ("3.d4 exd4 4.Bc4 Scotch Gambit", "d4 exd4 Bc4", {"gambit", "sharp", "aggressive"})]),
    ("w", "Italian: after 3...Bc5", "e4 e5 Nf3 Nc6 Bc4 Bc5", [
        ("4.c3 (classical centre)", "c3", {"positional", "solid"}),
        ("4.d3 (Giuoco Pianissimo)", "d3", {"solid", "low_theory"}),
        ("4.O-O (castle first)", "O-O", {"flexible", "low_theory"}),
        ("4.b4 Evans Gambit", "b4", {"gambit", "sharp", "aggressive"})]),
    ("w", "Italian: after 3...Nf6 (Two Knights)", "e4 e5 Nf3 Nc6 Bc4 Nf6", [
        ("4.Ng5 (attack f7)", "Ng5", {"sharp", "aggressive"}),
        ("4.d3 (quiet)", "d3", {"solid", "low_theory"}),
        ("4.d4 (open it up)", "d4", {"open", "sharp"}),
        ("4.Nc3 (Four Knights style)", "Nc3", {"solid"})]),
    ("w", "Against the Sicilian (1.e4 c5)", "e4 c5", [
        ("2.Nf3 + 3.d4 Open Sicilian", "Nf3", {"sharp", "high_theory", "open"}),
        ("2.Nc3 Closed Sicilian", "Nc3", {"solid", "positional"}),
        ("2.c3 Alapin", "c3", {"solid", "low_theory"}),
        ("2.d4 cxd4 3.c3 Smith-Morra Gambit", "d4 cxd4 c3", {"gambit", "sharp", "aggressive"}),
        ("2.f4 Grand Prix Attack", "f4", {"aggressive", "low_theory"})]),
    ("w", "Against the French (1.e4 e6 2.d4 d5)", "e4 e6 d4 d5", [
        ("3.e5 Advance", "e5", {"aggressive", "low_theory"}),
        ("3.Nc3 main line", "Nc3", {"sharp", "high_theory"}),
        ("3.Nd2 Tarrasch", "Nd2", {"solid", "positional"}),
        ("3.exd5 Exchange", "exd5", {"solid", "low_theory"})]),
    ("w", "Against the Caro-Kann (1.e4 c6 2.d4 d5)", "e4 c6 d4 d5", [
        ("3.e5 Advance", "e5", {"aggressive"}),
        ("3.Nc3 main line", "Nc3", {"solid", "positional"}),
        ("3.exd5 Exchange", "exd5", {"solid", "low_theory"}),
        ("3.f3 Fantasy Variation", "f3", {"sharp", "aggressive"})]),
    ("w", "Against the Scandinavian (1.e4 d5)", "e4 d5", [
        ("2.exd5 (main)", "exd5", {"solid", "open"}),
        ("2.e5 (space)", "e5", {"positional"}),
        ("2.Nc3 (sidestep)", "Nc3", {"flexible"})]),
    ("w", "After 1.d4 d5", "d4 d5", [
        ("2.c4 Queen's Gambit", "c4", {"positional", "solid"}),
        ("2.Bf4 London System", "Bf4", {"solid", "low_theory"}),
        ("2.Nf3 (flexible)", "Nf3", {"flexible"}),
        ("2.e3 Colle System", "e3", {"solid", "low_theory"}),
        ("2.e4 Blackmar-Diemer Gambit", "e4", {"gambit", "sharp", "aggressive"}),
        ("2.Nc3 Jobava / Veresov", "Nc3", {"aggressive", "flexible"})]),
    ("w", "After 1.d4 Nf6", "d4 Nf6", [
        ("2.c4 (main lines)", "c4", {"positional", "high_theory"}),
        ("2.Bf4 London System", "Bf4", {"solid", "low_theory"}),
        ("2.Nf3 (flexible)", "Nf3", {"flexible"}),
        ("2.Bg5 Trompowsky", "Bg5", {"aggressive", "low_theory"}),
        ("2.Nc3 Jobava London", "Nc3", {"aggressive"})]),
    ("b", "Against 1.e4", "e4", [
        ("1...e5 (classical)", "e5", {"open", "solid"}),
        ("1...c5 Sicilian", "c5", {"sharp", "counterattack", "high_theory"}),
        ("1...e6 French", "e6", {"solid", "counterattack"}),
        ("1...c6 Caro-Kann", "c6", {"solid", "positional", "low_theory"}),
        ("1...d5 Scandinavian", "d5", {"open", "low_theory"}),
        ("1...d6 Pirc", "d6", {"counterattack", "flexible"}),
        ("1...Nf6 Alekhine", "Nf6", {"counterattack", "sharp"}),
        ("1...g6 Modern", "g6", {"flexible", "counterattack"})]),
    ("b", "After 1.e4 e5 2.Nf3", "e4 e5 Nf3", [
        ("2...Nc6 (main)", "Nc6", {"solid", "open"}),
        ("2...Nf6 Petrov", "Nf6", {"solid", "low_theory"}),
        ("2...d6 Philidor", "d6", {"solid", "positional"}),
        ("2...f5 Latvian Gambit", "f5", {"gambit", "sharp", "aggressive"}),
        ("2...d5 Elephant Gambit", "d5", {"gambit", "sharp"})]),
    ("b", "After 1.e4 e5 2.Nf3 Nf6 3.Nxe5", "e4 e5 Nf3 Nf6 Nxe5", [
        ("3...d6 (main Petrov)", "d6", {"solid"}),
        ("3...Nc6 Stafford Gambit", "Nc6", {"gambit", "sharp", "aggressive"}),
        ("3...Nxe4 (copycat)", "Nxe4", {"open"})]),
    ("b", "Italian: after 1.e4 e5 2.Nf3 Nc6 3.Bc4", "e4 e5 Nf3 Nc6 Bc4", [
        ("3...Bc5 Giuoco Piano", "Bc5", {"solid", "open"}),
        ("3...Nf6 Two Knights", "Nf6", {"sharp", "counterattack"}),
        ("3...Be7 Hungarian", "Be7", {"solid", "low_theory"}),
        ("3...Nd4 Blackburne-Kostic Gambit", "Nd4", {"gambit", "sharp"})]),
    ("b", "Against 1.d4", "d4", [
        ("1...d5 (classical)", "d5", {"solid", "positional"}),
        ("1...Nf6 (Indian defences)", "Nf6", {"flexible", "counterattack"}),
        ("1...e6 (flexible)", "e6", {"flexible", "solid"}),
        ("1...f5 Dutch", "f5", {"aggressive", "sharp"}),
        ("1...g6 Modern", "g6", {"flexible", "counterattack"}),
        ("1...e5 Englund Gambit", "e5", {"gambit", "sharp"})]),
    ("b", "Against the Queen's Gambit (1.d4 d5 2.c4)", "d4 d5 c4", [
        ("2...e6 Queen's Gambit Declined", "e6", {"solid", "positional"}),
        ("2...c6 Slav", "c6", {"solid", "positional"}),
        ("2...dxc4 Queen's Gambit Accepted", "dxc4", {"open"}),
        ("2...e5 Albin Countergambit", "e5", {"gambit", "sharp", "aggressive"}),
        ("2...Nc6 Chigorin", "Nc6", {"counterattack", "low_theory"})]),
    ("b", "Against 1.d4 Nf6 2.c4", "d4 Nf6 c4", [
        ("2...e6 (Nimzo/QID/QGD)", "e6", {"solid", "positional"}),
        ("2...g6 King's Indian / Grunfeld", "g6", {"sharp", "counterattack", "high_theory"}),
        ("2...c5 Benoni", "c5", {"sharp", "counterattack"}),
        ("2...e5 Budapest Gambit", "e5", {"gambit", "sharp"}),
        ("2...d6 Old Indian", "d6", {"solid", "low_theory"})]),
    ("b", "Benoni structure (1.d4 Nf6 2.c4 c5 3.d5)", "d4 Nf6 c4 c5 d5", [
        ("3...b5 Benko Gambit", "b5", {"gambit", "positional"}),
        ("3...e6 Modern Benoni", "e6", {"sharp", "counterattack"}),
        ("3...e5 Czech Benoni", "e5", {"solid"}),
        ("3...d6 (flexible)", "d6", {"flexible"})]),
    ("b", "Against the London (1.d4 d5 2.Bf4)", "d4 d5 Bf4", [
        ("2...Nf6 (main)", "Nf6", {"solid"}),
        ("2...c5 (hit the centre)", "c5", {"aggressive", "counterattack"}),
        ("2...e6 (solid)", "e6", {"solid"}),
        ("2...Bf5 (mirror)", "Bf5", {"solid", "low_theory"})]),
    ("b", "Against 1.c4 (English)", "c4", [
        ("1...e5 (reversed Sicilian)", "e5", {"open", "counterattack"}),
        ("1...Nf6 (flexible)", "Nf6", {"flexible"}),
        ("1...c5 Symmetrical", "c5", {"solid"}),
        ("1...e6 (towards QGD)", "e6", {"solid"}),
        ("1...c6 (towards Slav)", "c6", {"solid", "low_theory"})]),
]


def player_prefs(style, lichess_rating):
    prefs = set(style["tags"]) if style else {"flexible", "solid", "open"}
    if lichess_rating and lichess_rating < 1500:
        prefs.add("low_theory")
    return prefs


def style_fit(tags, prefs, lichess_rating):
    fit = len(tags & prefs)
    if "high_theory" in tags and (lichess_rating or 1500) < 1600:
        fit -= 1
    return max(-1, min(2, fit))


def decision_relevance(decision, games):
    """How often you met this decision point (with the right colour) in your games."""
    color, _, parent, _ = decision
    pre = tuple(parent.split()) if parent else ()
    mine = side_games(games, color)
    if not pre:
        return len(mine), mine
    hit = [g for g in mine if first_moves(g, len(pre)) == pre]
    return len(hit), hit


def evaluate_decision(decision, explorer, speed, grp, games, prefs, lrating):
    color, title, parent, options = decision
    pre = parent.split() if parent else []
    pre_uci = moves_to_uci(pre)
    base, _ = explorer.at_level(pre_uci, speed, grp)
    bn, bscore, *_ = score_for(*wdl(base), color == "w")
    rows = []
    for label, cont, tags in options:
        line = pre + cont.split()
        try:
            ucis = moves_to_uci(line)
        except IllegalMove:
            continue
        data, used = explorer.at_level(ucis, speed, grp)
        n, score, w, d, l = score_for(*wdl(data), color == "w")
        diff = (score - bscore) if (score is not None and bscore is not None) else None
        mine = [g for g in games if g["color"] == color and first_moves(g, len(line)) == tuple(clean_san(x) for x in line)]
        pf = perf_of(mine)
        fit = style_fit(tags, prefs, lrating)
        personal = 0.0
        if pf.n >= 8:
            personal = max(-3.0, min(3.0, pf.vs_rating / 5.0)) * min(1.0, pf.n / 30.0)
        v = verdict(diff, n, 150)
        rank = (diff if diff is not None else -5) + 1.0 * fit + personal
        if v in ("Struggles", "Slightly worse"):
            rank -= 2.0                      # never put a line that clearly scores worse on top just for style
        if n < 150:
            rank -= 10
        rows.append({"label": label, "line": line, "tags": tags, "n": n, "score": score, "diff": diff, "win": w,
                     "draw": d, "loss": l, "fit": fit, "perf": pf, "rank": rank, "widened": len(used) > 1,
                     "verdict": v})
    rows.sort(key=lambda r: -r["rank"])
    return {"color": color, "title": title, "parent": pre, "base_n": bn, "base_score": bscore, "rows": rows}


def show_decision(res):
    who = "White" if res["color"] == "w" else "Black"
    print(f"\n  {C.WHITE}{C.BOLD}{res['title']}{C.RST} {C.GRAY}(you are {who}; a normal {who} game from here scores "
          f"{res['base_score']:.0f} at your level){C.RST}" if res["base_score"] is not None else
          f"\n  {C.WHITE}{C.BOLD}{res['title']}{C.RST}")
    trows = []
    for i, r in enumerate(res["rows"]):
        star = f"{C.GREEN}* {C.RST}" if i == 0 and r["n"] >= 150 else "  "
        fit = {2: f"{C.GREEN}great{C.RST}", 1: f"{C.GREEN}good{C.RST}", 0: f"{C.GRAY}neutral{C.RST}",
               -1: f"{C.ORANGE}poor{C.RST}"}[r["fit"]]
        mine = f"{r['perf'].n} ({signed(r['perf'].vs_rating)})" if r["perf"].n else "-"
        trows.append([star + r["label"], f"{r['n']:,}", f"{r['score']:.0f}" if r["score"] is not None else "-",
                      signed(r["diff"]), verdict_color(r["verdict"]), fit, mine])
    table(["Option", "Games", "Score", "vs normal", "At your level", "Style fit", "You (vs rating)"], trows)
    top = res["rows"][0] if res["rows"] else None
    if top and top["n"] >= 150:
        why = []
        if top["diff"] is not None and top["diff"] >= 1:
            why.append(f"scores {top['diff']:+.0f} at your level")
        if top["fit"] >= 1:
            why.append("suits your style")
        if top["perf"].n >= 8 and top["perf"].vs_rating > 2:
            why.append("you already do well with it")
        if "low_theory" in top["tags"]:
            why.append("little theory to learn")
        print(f"  {C.GREEN}Best for you:{C.RST} {top['label']}" + (f"  ({', '.join(why)})" if why else ""))


def report_recommend(p, book, explorer, speed=None, show_all=False):
    games = p.games
    for g in games:
        game_features(g, book)
    speed, r, lr, grp = player_level(p, speed)
    st = style_profile(games)
    prefs = player_prefs(st, lr)
    banner(p.label, "Best openings and gambits for you")
    print(f"  Level: {speed}, rating {r}" + (f" (~{lr} on Lichess)" if p.site == "chesscom" else "")
          + f"  ->  comparing millions of Lichess games rated {group_label(grp)}")
    if st:
        print(f"  Style: {C.MAGENTA}{st['archetype']}{C.RST}  ->  favouring: {', '.join(sorted(prefs))}")
    print(f"  {C.GRAY}Score = points per 100 games for your side. vs normal = compared with an average game "
          f"from the same position at your level.{C.RST}")
    chosen = []
    for dec in DECISIONS:
        cnt, _ = decision_relevance(dec, games)
        color_total = len(side_games(games, dec[0])) or 1
        if show_all or not dec[2] or dec[2] in ("e4", "d4") or cnt >= max(5, 0.04 * color_total):
            chosen.append((cnt, dec))
    results = {}
    done = 0
    for cnt, dec in chosen:
        done += 1
        print(f"\r{C.GRAY}  Asking Lichess about the positions you face: {done}/{len(chosen)}   {C.RST}", end="", flush=True)
        results[dec[1]] = (cnt, evaluate_decision(dec, explorer, speed, grp, games, prefs, lr))
    print()
    for color, title in (("w", "AS WHITE"), ("b", "AS BLACK")):
        section(f"Recommendations {title}")
        items = [(cnt, res) for cnt, res in results.values() if res["color"] == color]
        items.sort(key=lambda x: -x[0])
        for cnt, res in items:
            show_decision(res)
            if cnt:
                note(f"    (you reached this decision in {cnt} of your games)")
    # gambits at your level, both colours
    section("Gambits at your level", "Every gambit in the list, ranked by how it scores at your rating (both colours).")
    grows = []
    for dec in DECISIONS:
        for label, cont, tags in dec[3]:
            if "gambit" not in tags:
                continue
            res = results.get(dec[1])
            if res is None:
                res = (0, evaluate_decision(dec, explorer, speed, grp, games, prefs, lr))
                results[dec[1]] = res
            row = next((x for x in res[1]["rows"] if x["label"] == label), None)
            if row:
                grows.append((dec[0], row))
    grows.sort(key=lambda x: -(x[1]["diff"] if x[1]["diff"] is not None else -99))
    table(["Gambit", "For", "Games", "Score", "vs normal", "At your level"],
          [[r["label"], "White" if c == "w" else "Black", f"{r['n']:,}", f"{r['score']:.0f}" if r["score"] is not None else "-",
            signed(r["diff"]), verdict_color(r["verdict"])] for c, r in grows])
    good = [r for c, r in grows if r["verdict"] in ("Works well", "Slightly better")]
    if good:
        print(f"  {C.GREEN}Gambits that pay off at your level:{C.RST} " + ", ".join(r["label"].split(" ", 1)[-1] for r in good[:4]))
    print(f"\n  {C.CYAN}Next:{C.RST} menu 4 (Check an opening) shows any line across every rating level; "
          f"menu 8 -> 1 (Learn an opening) builds a flashcard deck for it.")
    return results


# =====================================================================
# SECTION 9: CHECK ANY OPENING ("does it work at my rating?")
# =====================================================================

def resolve_line(book, text):
    """Opening name or moves -> (title, SAN list)."""
    text = text.strip()
    try:
        sans = pgn_moves_to_sans(text)
        moves_to_uci(sans)
        if sans and all(re.match(r"^[NBRQKOa-h0-9x=+#\-]+$", s) for s in sans):
            hit = None
            bd = Board()
            for s in sans:
                bd.push_san(s)
            hit = book.index.get(bd.epd())
            return (hit[1] if hit else "Your line"), sans
    except IllegalMove:
        pass
    found, others = book.find(text)
    if not found:
        return None, None
    if others:
        note("  Other matches: " + "; ".join(others[:4]))
    return found[1], list(found[2])


def report_check(book, explorer, text, rating, speed="blitz", color=None, player=None):
    title, sans = resolve_line(book, text)
    if not sans:
        warn(f"No opening called '{text}'. Try fewer words, or type the moves (e.g. e4 e5 f4).")
        return
    color = color or ("w" if len(sans) % 2 == 1 else "b")
    who = "White" if color == "w" else "Black"
    ucis = moves_to_uci(sans)
    mine = group_for(rating)
    banner(title, f"{line_text(sans)}  |  you play {who}, {speed}, Lichess rating {rating}")
    rows, at_mine = [], None
    print(f"{C.GRAY}  Asking Lichess about {len(GROUPS)} rating levels...{C.RST}")
    for gr in GROUPS:
        line = explorer.position(ucis, speed, gr)
        usual = explorer.position(ucis[:-1] if ucis else [], speed, gr)
        n, score, w, d, l = score_for(*wdl(line), color == "w")
        un, uscore, *_ = score_for(*wdl(usual), color == "w")
        if not n:
            continue
        diff = score - uscore if uscore is not None else None
        v = verdict(diff, n)
        if gr == mine:
            at_mine = (n, score, w, d, l, uscore, diff, v, line)
        rows.append([group_label(gr) + ("  <- you" if gr == mine else ""), f"{n:,}", f"{w:.0f}%", f"{d:.0f}%", f"{l:.0f}%",
                     f"{score:.0f}", signed(diff), verdict_color(v)])
    if at_mine:
        n, score, w, d, l, uscore, diff, v, raw = at_mine
        section("At your level")
        print(f"  Out of 100 games, {who} wins {w:.0f}, draws {d:.0f} and loses {l:.0f}  ->  {score:.0f} points.")
        if uscore is not None:
            print(f"  From the position one move earlier, {who} normally scores {uscore:.0f}. Verdict: {verdict_color(v)}"
                  + (f" ({diff:+.0f})" if diff is not None else ""))
    section("Across all rating levels", "vs normal = compared with the position one move earlier at the same level.")
    table(["Rating", "Games", "Win", "Draw", "Loss", "Score", "vs normal", "Verdict"], rows)
    if at_mine:
        their_turn = (len(sans) % 2 == 0) != (color == "w")
        section("What your opponent usually plays next" if their_turn else "Your most common next moves",
                "At your level. Results are for YOU.")
        raw_moves = at_mine[8].get("moves", [])
        total = sum(sum(wdl(x)) for x in raw_moves) or 1
        trows = []
        for mv in raw_moves[:6]:
            n_, s_, w_, d_, l_ = score_for(*wdl(mv), color == "w")
            if not n_ or 100.0 * n_ / total < 2:
                continue
            m = {"san": mv.get("san", "?"), "share": 100.0 * n_ / total}
            gap = s_ - at_mine[1]
            tip = (f"{C.GREEN}good for you{C.RST}" if gap >= 5 else
                   (f"{C.RED}tricky - study it{C.RST}" if their_turn else f"{C.RED}avoid{C.RST}") if gap <= -5 else "")
            trows.append([numbered([m["san"]], len(sans)), f"{m['share']:.0f}%", f"{w_:.0f}%", f"{d_:.0f}%", f"{l_:.0f}%", tip])
        table(["Move", "Played", "You win", "Draw", "You lose", ""], trows)
    good = [r[0].replace("  <- you", "") for r in rows if "Works well" in strip_ansi(r[7]) or "Slightly better" in strip_ansi(r[7])]
    bad = [r[0].replace("  <- you", "") for r in rows if "Struggles" in strip_ansi(r[7]) or "Slightly worse" in strip_ansi(r[7])]
    section("Bottom line")
    if good:
        print(f"  {C.GREEN}Better than normal at:{C.RST} {', '.join(good)}")
    if bad:
        print(f"  {C.RED}Worse than normal at:{C.RST} {', '.join(bad)}")
    if not good and not bad:
        print("  Scores about the same as normal at every level with enough games.")
    if player:
        mine_games = [g for g in player.games if g["color"] == color and first_moves(g, len(sans)) == tuple(clean_san(x) for x in sans)]
        if mine_games:
            pf = perf_of(mine_games)
            print(f"  {C.CYAN}Your own games with it:{C.RST} {pf.n} games, {pf.w}W {pf.l}L {pf.d}D "
                  f"({signed(pf.vs_rating)} vs rating)")


# =====================================================================
# SECTION 10: OPENING DOSSIER (one opening across your games)
# =====================================================================

def report_dossier(p, book, query, explorer=None):
    for g in p.games:
        game_features(g, book)
    q = query.strip().lower()
    sans_q = None
    try:
        s = pgn_moves_to_sans(query)
        moves_to_uci(s)
        if s and all(re.match(r"^[NBRQKOa-h0-9x=+#\-]+$", x) for x in s):
            sans_q = tuple(clean_san(x) for x in s)
    except IllegalMove:
        pass
    words = norm_name(q).split()

    def match(g):
        if sans_q:
            return first_moves(g, len(sans_q)) == sans_q
        name = norm_name(g["f"]["op"])
        return all(w in name for w in words)
    games = [g for g in p.games if match(g)]
    banner(p.label, f"Opening dossier: {query}")
    if not games:
        warn("No games found with that opening. Try a shorter name (e.g. 'caro') or moves (e.g. 'e4 c6').")
        return
    print(f"  {len(games)} games found.  " + PERF_LEGEND)
    section("By colour and format")
    rows = [perf_cells("All", perf_of(games))]
    for color, t in (("w", "As White"), ("b", "As Black")):
        sg = side_games(games, color)
        if sg:
            rows.append(perf_cells(t, perf_of(sg)))
    for speed in ("bullet", "blitz", "rapid", "classical", "daily"):
        sg = [g for g in games if g["speed"] == speed]
        if sg:
            rows.append(perf_cells(speed.capitalize(), perf_of(sg)))
    table(PERF_HEAD + ["Verdict"], rows)
    section("Variations")
    by_name = sorted(_group_by(games, lambda g: g["f"]["op"]).items(), key=lambda kv: -len(kv[1]))
    vrows = [perf_cells(name[:46], perf_of(gs)) for name, gs in by_name[:12] if len(gs) >= 2]
    table(PERF_HEAD + ["Verdict"], vrows) if vrows else note("  Each variation has only one game so far.")
    section("How the games end")
    show_endings_short(games)
    section("Most common lines", "The longest move orders that repeat in your games.")
    common = common_lines(games, top=6)
    if not common:
        note("  No line repeats yet.")
    for seq, c in common:
        sub = [g for g in games if first_moves(g, len(seq)) == seq]
        pf = perf_of(sub)
        print(f"  {c:>3}x  {line_text(seq)}  {C.GRAY}->{C.RST} score {good_bad(pf.score)} ({signed(pf.vs_rating)} vs rating)")
    for color in ("w", "b"):
        if len(side_games(games, color)) >= 6:
            section(f"Replies that hurt you here ({'as White' if color == 'w' else 'as Black'})")
            if not show_trouble_replies(games, color, min_games=3):
                note("  Nothing stands out.")
    losses = [g for g in games if g["res"] == "L"]
    if losses:
        section("Shortest losses (worth replaying)")
        for g in sorted(losses, key=lambda g: len(g["moves"]))[:3]:
            print(f"  {len(g['moves']) // 2 + 1:>3} moves vs {g['opp']} ({g['or']}) - {g['how']}  {C.BLUE}{g['url']}{C.RST}")


def _group_by(items, key):
    d = defaultdict(list)
    for it in items:
        d[key(it)].append(it)
    return d


def show_endings_short(games):
    for res, title, col in (("W", "Wins", C.GREEN), ("L", "Losses", C.RED), ("D", "Draws", C.YELLOW)):
        sub = [g for g in games if g["res"] == res]
        if sub:
            cnt = Counter(g["how"] for g in sub)
            print(f"  {col}{title:<7}{C.RST} ({len(sub)}): " + " | ".join(f"{h} {100.0 * c / len(sub):.0f}%" for h, c in cnt.most_common(4)))


# =====================================================================
# SECTION 11: SCOUT AN OPPONENT (what they play, where they struggle)
# =====================================================================

def common_lines(games, top=5, min_count=2):
    """The longest move sequences that repeat across games (tries 14 plies, then shorter)."""
    for depth in (14, 12, 10, 8, 6, 4):
        seqs = Counter(tuple(clean_san(s) for s in g["moves"][:depth]) for g in games if len(g["moves"]) >= depth)
        common = [(seq, c) for seq, c in seqs.most_common(top) if c >= min_count]
        if len(common) >= min(3, top) or depth == 4:
            return common
    return []


def opponent_lines(games, color, depth=None, top=5):
    return common_lines(side_games(games, color), top)


def report_scout(p, book, explorer=None, speed=None):
    games = [g for g in p.games if not speed or g["speed"] == speed]
    for g in games:
        game_features(g, book)
    banner(f"Scouting report: {p.label}", f"{len(games)} games" + (f" ({speed})" if speed else ""))
    if not games:
        warn("No games to analyse.")
        return
    show_ratings(p)
    show_results(p, games)
    st = style_profile(games)
    show_style(st, who="They")
    show_endings(games)
    show_time_patterns(games)
    section("Their repertoire", "Score = their points per 100 games; vs rating = compared with their rating.")
    for color, title in (("w", "When THEY have White (you are Black)"), ("b", "When THEY have Black (you are White)")):
        sg = side_games(games, color)
        if not sg:
            continue
        print(f"\n  {C.WHITE}{C.BOLD}{title}{C.RST}")
        tree = build_tree(sg, 6)
        if color == "w":
            first = tree[()]["next"]
            print("  Their first move: " + ", ".join(f"1.{m} {100.0 * c / len(sg):.0f}%" for m, c in first.most_common(4)))
        else:
            for fm in ("e4", "d4", "c4", "Nf3"):
                node = tree.get((fm,))
                if node and node["n"] >= 3:
                    tot = node["n"]
                    rep = ", ".join(f"1...{m} {100.0 * c / tot:.0f}%" for m, c in node["next"].most_common(3))
                    print(f"  Against 1.{fm}: {rep}")
        rows = repertoire_table(sg, color, "variation", min_games=3, limit=8)
        if rows:
            table(PERF_HEAD + ["Verdict"], rows)
        print(f"  {C.GRAY}Their most common lines:{C.RST}")
        lines = opponent_lines(games, color, top=4)
        if not lines:
            print(f"    {C.GRAY}no line repeats yet{C.RST}")
        for seq, c in lines:
            print(f"    {c:>3}x  {line_text(seq)}")
    section("Game plan against them", "Openings where they score worst compared with their rating (3+ games).")
    for color, you in (("w", "You are Black"), ("b", "You are White")):
        groups = _group_by(side_games(games, color), lambda g: variation(g["f"]["op"]))
        scored = sorted(((k, perf_of(v)) for k, v in groups.items() if len(v) >= 5), key=lambda kp: kp[1].vs_rating)
        if not scored:
            continue
        worst, best = scored[0], scored[-1]
        print(f"\n  {C.CYAN}{C.BOLD}{you}:{C.RST}")
        print(f"    {C.GREEN}Aim for:{C.RST} {worst[0]}  - they score {worst[1].score:.0f} ({signed(worst[1].vs_rating)} vs their rating, "
              f"{worst[1].n} games)")
        if best[0] != worst[0] and best[1].vs_rating > 0:
            print(f"    {C.RED}Steer away from:{C.RST} {best[0]}  - they score {best[1].score:.0f} ({signed(best[1].vs_rating)}, {best[1].n} games)")
        trouble = []
        tree = build_tree(side_games(games, color), 10)
        ovr = perf_of(side_games(games, color))
        for key, node in tree.items():
            k = len(key)
            your_move = (k % 2 == 1) if color == "w" else (k % 2 == 0 and k > 0)
            if k and your_move and node["n"] >= 3 and node["perf"].vs_rating <= ovr.vs_rating - 15:
                trouble.append((node["perf"].vs_rating, key, node))
        trouble.sort()
        for _, key, node in trouble[:3]:
            print(f"    {C.YELLOW}They struggle after:{C.RST} {line_text(key)}  ({node['n']} games, they score {node['perf'].score:.0f})")
    if st:
        tips = {"Gambiteer": "Accept their gambits calmly and give the material back at the right moment; aim for endgames.",
                "Attacker": "Keep your king safe and trade pieces - attackers dislike quiet positions.",
                "Solid builder": "Take them out of book early with something sharp; they prefer slow positions.",
                "Endgame grinder": "Look for early tactics and keep queens on; avoid long equal endgames.",
                "Counter-puncher": "Don't over-press - build slowly and let them run out of useful moves.",
                "Clock fighter": "Play practical, quick moves and keep the position complicated when they are short of time.",
                "All-rounder": "No obvious weakness - use the openings above where they score worst."}
        print(f"\n  {C.CYAN}Style tip:{C.RST} {tips[st['archetype']]}")
    print(f"\n  {C.CYAN}Next:{C.RST} menu 8 -> 4 (Prepare against an opponent) turns their main lines into a flashcard deck.")


# =====================================================================
# SECTION 12: SPACED-REPETITION TRAINER
# Cards = "in this position, what do you play?". Scheduling follows SM-2
# (SuperMemo 2: intervals grow by an 'ease' factor, a miss sends the card
# back to the start) with two Anki-style tweaks: misses are re-asked later
# in the same session, and repeated misses don't sink the ease too far.
# =====================================================================

NEW_PER_DAY = 10


def today_str(offset=0):
    return (date.today() + timedelta(days=offset)).isoformat()


def load_decks():
    data = load_json(app_path("decks.json"), None)
    if not data:
        data = {"cards": {}, "decks": {}, "days": {}}
    return data


def save_decks(data):
    save_json(app_path("decks.json"), data)


def card_id(deck, line, answer):
    return hashlib.sha1(f"{deck}|{' '.join(line)}|{answer}".encode()).hexdigest()[:12]


def add_card(data, deck, color, line, answer, note="", alts=()):
    """Adds a card unless the same position is already in this deck. Returns True if new."""
    line = [clean_san(s) for s in line]
    answer = clean_san(answer)
    for c in data["cards"].values():
        if c["deck"] == deck and c["line"] == line:
            return False
    cid = card_id(deck, line, answer)
    data["cards"][cid] = {"id": cid, "deck": deck, "color": color, "line": line, "answer": answer,
                          "alts": [clean_san(a) for a in alts if clean_san(a) != answer], "note": note,
                          "ef": 2.5, "reps": 0, "interval": 0, "due": today_str(), "new": True,
                          "lapses": 0, "seen": 0, "created": today_str()}
    return True


def register_deck(data, deck, color, source):
    d = data["decks"].setdefault(deck, {"created": today_str(), "color": color, "source": source})
    d["source"] = source
    return d


def schedule(card, quality):
    """SM-2 update. quality: 1 = missed, 3 = hard (needed help), 4 = good, 5 = easy."""
    card["seen"] = card.get("seen", 0) + 1
    card["new"] = False
    if quality < 3:
        card["reps"] = 0
        card["interval"] = 0
        card["lapses"] = card.get("lapses", 0) + 1
        card["ef"] = max(1.3, card["ef"] - 0.15)
        card["due"] = today_str()
        return
    if card["reps"] == 0:
        interval = 1
    elif card["reps"] == 1:
        interval = 3 if quality < 5 else 4
    else:
        interval = card["interval"] * card["ef"]
        if quality == 3:
            interval *= 0.8
        elif quality == 5:
            interval *= 1.2
    card["ef"] = max(1.3, card["ef"] + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    card["interval"] = max(1, int(round(interval)))
    card["reps"] += 1
    card["new"] = False
    card["due"] = today_str(card["interval"])


def card_status(c):
    if c.get("new"):
        return "new"
    if c["due"] <= today_str():
        return "due"
    return "learned" if c["interval"] >= 21 else "learning"


def deck_summary(data):
    out = defaultdict(Counter)
    for c in data["cards"].values():
        out[c["deck"]][card_status(c)] += 1
    return out


def due_count(data=None):
    data = data or load_decks()
    return sum(1 for c in data["cards"].values() if not c.get("new") and c["due"] <= today_str())


# ------------------------------------------------------------ board drawing

UNICODE_PIECES = {"K": "♔", "Q": "♕", "R": "♖", "B": "♗", "N": "♘", "P": "♙",
                  "k": "♚", "q": "♛", "r": "♜", "b": "♝", "n": "♞", "p": "♟"}


def render_board(bd, white_bottom=True, last=None, use_unicode=False):
    ranks = range(7, -1, -1) if white_bottom else range(8)
    files = range(8) if white_bottom else range(7, -1, -1)
    hl = set(last or ())
    colored = bool(C.RST)
    lines = []
    for r in ranks:
        row = f"  {C.GRAY}{r + 1}{C.RST} "
        for f in files:
            sq = r * 8 + f
            p = bd.b[sq]
            ch = (UNICODE_PIECES[p] if use_unicode else p) if p else " "
            if colored:
                bg = C.HL_SQ if sq in hl else (C.LIGHT_SQ if (r + f) % 2 else C.DARK_SQ)
                fg = C.W_PIECE if p and p.isupper() else C.B_PIECE
                row += f"{bg}{fg} {ch} {C.RST}"
            else:
                ch = ch if p else ("." if (r + f) % 2 == 0 else ":")
                row += f" {ch}" + ("*" if sq in hl else " ")
        lines.append(row)
    lines.append("    " + "".join(f" {FILES[f]} " for f in files))
    return "\n".join(lines)


# ------------------------------------------------------------ drills

def _board_after(line):
    bd = Board()
    last = None
    for s in line:
        m = bd.push_san(s)
        last = (m[0], m[1])
    return bd, last


def _hint(bd, move, level):
    piece = bd.b[move[0]].upper()
    names = {"P": "a pawn", "N": "a knight", "B": "a bishop", "R": "a rook", "Q": "the queen", "K": "the king"}
    if level == 1:
        return f"Hint: move {names[piece]}."
    return f"Hint: the piece on {sq_name(move[0])} moves."


def drill_card(card, use_unicode=False, inp=None, out=None):
    """Shows one card and asks for the move. Returns quality (1, 3, 4, 5) or None if the user quits."""
    inp = inp or input
    out = out or print
    bd, last = _board_after(card["line"])
    answer = bd.parse_move(card["answer"])
    alts = []
    for a in card.get("alts", []):
        try:
            alts.append(bd.parse_move(a))
        except IllegalMove:
            pass
    you = "White" if card["color"] == "w" else "Black"
    out("")
    out(f"{C.GRAY}[{card['deck']}]{C.RST}  You are {C.BOLD}{you}{C.RST}"
        + (f"   {C.MAGENTA}NEW CARD{C.RST}" if card.get("new") else ""))
    out(render_board(bd, card["color"] == "w", last, use_unicode))
    out(f"  Moves: {line_text(card['line'])}")
    if card.get("new") and not card.get("_shown"):
        out(f"  {C.CYAN}Learn this:{C.RST} play {C.GREEN}{C.BOLD}{numbered([card['answer']], len(card['line']))}{C.RST}"
            + (f"  {C.GRAY}({card['note']}){C.RST}" if card.get("note") else ""))
        card["_shown"] = True
        while True:
            t = inp(f"  Type it to lock it in (or Enter to continue): ").strip()
            if not t:
                return 0
            if t.lower() in ("q", "quit"):
                return None
            try:
                if bd.parse_move(t) == answer:
                    out(f"  {C.GREEN}Good.{C.RST} It will come back as a quiz at the end of this session.")
                    return 0
            except IllegalMove:
                pass
            out(f"  That's not it - the move is {card['answer']}.")
    tries, hints, start = 0, 0, time.time()
    while True:
        t = inp(f"  Your move ({C.GRAY}? = hint, s = show, q = quit{C.RST}): ").strip()
        if t.lower() in ("q", "quit", "exit"):
            return None
        if t in ("?", "h", "hint"):
            hints += 1
            out("  " + _hint(bd, answer, hints))
            continue
        if t.lower() in ("s", "show"):
            out(f"  The move is {C.GREEN}{numbered([card['answer']], len(card['line']))}{C.RST}"
                + (f"  {C.GRAY}({card['note']}){C.RST}" if card.get("note") else ""))
            return 1
        try:
            m = bd.parse_move(t)
        except IllegalMove as e:
            out(f"  {C.ORANGE}{e}{C.RST} - try again (e.g. Nf3, exd5, O-O or g1f3).")
            continue
        if m == answer:
            secs = time.time() - start
            q = 5 if (tries == 0 and hints == 0 and secs < 8) else 4 if (tries == 0 and hints == 0) else 3
            out(f"  {C.GREEN}Correct!{C.RST}" + (f"  {C.GRAY}{card['note']}{C.RST}" if card.get("note") else ""))
            return q
        if m in alts:
            out(f"  {C.YELLOW}Also playable{C.RST}, but this deck's move is {card['answer']}. Try it.")
            tries += 1
            continue
        tries += 1
        if tries >= 2:
            out(f"  {C.RED}Not quite.{C.RST} The move is {C.GREEN}{numbered([card['answer']], len(card['line']))}{C.RST}"
                + (f"  {C.GRAY}({card['note']}){C.RST}" if card.get("note") else ""))
            return 1
        out(f"  {C.RED}Not that one{C.RST} - one more try.")


def train(deck=None, new_limit=NEW_PER_DAY, use_unicode=False, inp=None, out=None, max_reviews=200):
    inp = inp or input
    out = out or print
    data = load_decks()
    cards = [c for c in data["cards"].values() if deck in (None, "", c["deck"])]
    if not cards:
        out(f"{C.ORANGE}No cards yet.{C.RST} Build a deck first (learn an opening, fix your leaks, or prepare vs an opponent).")
        return
    today = today_str()
    day = data["days"].setdefault(today, {"new": 0, "reviews": 0, "correct": 0})
    due = sorted([c for c in cards if not c.get("new") and c["due"] <= today], key=lambda c: (c["due"], len(c["line"])))
    room = max(0, new_limit - day["new"])
    new = sorted([c for c in cards if c.get("new")], key=lambda c: (c["deck"], len(c["line"]), c["created"]))[:room]
    queue = due[:max_reviews] + new
    section("Training session",
            f"{len(due)} reviews due, {len(new)} new cards. Type moves like Nf3, exd5, O-O (or g1f3). q = stop any time.")
    if not queue:
        nxt = min((c["due"] for c in cards if not c.get("new")), default=None)
        out(f"  {C.GREEN}Nothing due today.{C.RST}" + (f" Next review: {nxt}." if nxt else "")
            + (" New cards for today are used up." if room == 0 and any(c.get("new") for c in cards) else ""))
        return
    done = correct = 0
    retry = []
    i = 0
    while i < len(queue) or retry:
        if i >= len(queue):
            queue.extend(retry)
            retry = []
        card = queue[i]
        i += 1
        q = drill_card(card, use_unicode, inp, out)
        if q is None:
            break
        if q == 0:                                   # new card just shown: quiz it at the end
            day["new"] += 1
            retry.append(card)
            continue
        card.pop("_shown", None)
        done += 1
        day["reviews"] += 1
        if q >= 3:
            correct += 1
            day["correct"] += 1
        if q < 3:
            card["_missed_today"] = True
            card["_tries"] = card.get("_tries", 0) + 1
            if card["_tries"] < 3:
                retry.append(card)                   # ask again later in this session
            schedule(card, q)
        else:
            if card.pop("_missed_today", False):
                q = 3                                # got it after a miss: count as hard
            schedule(card, q)
        save_decks(data)
    for c in data["cards"].values():
        for k in ("_shown", "_missed_today", "_tries"):
            c.pop(k, None)
    save_decks(data)
    section("Session summary")
    out(f"  Answered {done} cards, {correct} correct ({100.0 * correct / max(1, done):.0f}%).")
    upcoming = Counter(c["due"] for c in data["cards"].values() if not c.get("new"))
    tomorrow = sum(v for k, v in upcoming.items() if k <= today_str(1))
    week = sum(v for k, v in upcoming.items() if k <= today_str(7))
    out(f"  Due tomorrow: {tomorrow}   Due within a week: {week}")
    streak = 0
    d = date.today()
    while data["days"].get(d.isoformat(), {}).get("reviews"):
        streak += 1
        d -= timedelta(days=1)
    if streak:
        out(f"  Training streak: {C.GREEN}{streak} day{'s' if streak != 1 else ''}{C.RST}")


def show_decks(out=print):
    data = load_decks()
    summ = deck_summary(data)
    section("Your decks")
    if not summ:
        out("  No decks yet.")
        return data
    rows = []
    for name, cnt in sorted(summ.items()):
        info = data["decks"].get(name, {})
        rows.append([name, "White" if info.get("color") == "w" else "Black" if info.get("color") == "b" else "-",
                     str(sum(cnt.values())), str(cnt["new"]), f"{C.ORANGE}{cnt['due']}{C.RST}" if cnt["due"] else "0",
                     str(cnt["learning"]), f"{C.GREEN}{cnt['learned']}{C.RST}", info.get("source", "")])
    table(["Deck", "Side", "Cards", "New", "Due", "Learning", "Learned", "Made from"], rows)
    out(f"  {C.GRAY}Learned = remembered for 3+ weeks. New cards are introduced {NEW_PER_DAY} per day.{C.RST}")
    return data


def delete_deck(name):
    data = load_decks()
    before = len(data["cards"])
    data["cards"] = {k: c for k, c in data["cards"].items() if c["deck"] != name}
    data["decks"].pop(name, None)
    save_decks(data)
    return before - len(data["cards"])


# ------------------------------------------------------------ deck builders

def build_opening_deck(book, explorer, text, color, rating, speed="blitz", depth=6, branch=3, min_share=12.0,
                       max_cards=40, deck=None, progress=True):
    """Learn an opening: the opening's own moves, then the best move at your level against the
    opponent's most common replies (up to `depth` of your moves deeper)."""
    title, sans = resolve_line(book, text)
    if not sans:
        raise SystemExit(f"No opening called '{text}'.")
    color = color or ("w" if len(sans) % 2 == 1 else "b")
    deck = deck or f"{title} ({'White' if color == 'w' else 'Black'})"
    grp = group_for(rating)
    data = load_decks()
    register_deck(data, deck, color, f"opening, Lichess {group_label(grp)} {speed}")
    added = 0
    my_turn = (lambda k: k % 2 == 0) if color == "w" else (lambda k: k % 2 == 1)
    for k in range(len(sans)):
        if my_turn(k):
            added += add_card(data, deck, color, sans[:k], sans[k], note=f"part of {title}")
    queue = [(list(sans), 0)]
    calls = 0
    while queue and added < max_cards and calls < 120:
        line, mine_added = queue.pop(0)
        calls += 1
        if progress:
            print(f"\r{C.GRAY}  Building deck from Lichess's database: {added} cards   {C.RST}", end="", flush=True)
        data_at, _ = explorer.at_level(moves_to_uci(line), speed, grp, min_games=200)
        n = sum(wdl(data_at))
        if n < 150:
            continue
        k = len(line)
        if my_turn(k):
            stats = move_stats(data_at, color == "w")
            best = best_move(stats)
            if not best:
                continue
            alts = [m["san"] for m in stats if m is not best and m["share"] >= 15 and m["adj"] >= best["adj"] - 1.0]
            note_txt = f"scores {best['score']:.0f} at your level in {best['n']:,} games"
            added += add_card(data, deck, color, line, best["san"], note_txt, alts)
            if mine_added + 1 < depth:
                queue.append((line + [clean_san(best["san"])], mine_added + 1))
        else:
            stats = move_stats(data_at, k % 2 == 0)
            replies = [m for m in sorted(stats, key=lambda m: -m["n"]) if m["share"] >= min_share][:branch]
            for m in replies:
                queue.append((line + [clean_san(m["san"])], mine_added))
    if progress:
        print()
    save_decks(data)
    return deck, added


def build_leak_deck(leaks, deck="Fix my leaks"):
    data = load_decks()
    register_deck(data, deck, "", "your opening leaks")
    added = 0
    for L in leaks:
        b = L["best"]
        mine = L["mine"]
        note_txt = (f"instead of {mine} ({L['mine_stats']['score']:.0f})" if L.get("mine_stats") else f"instead of {mine}") \
            + f" -> {b['san']} scores {b['score']:.0f} at your level"
        added += add_card(data, deck, L["color"], list(L["key"]), b["san"], note_txt)
    save_decks(data)
    return deck, added


def build_repertoire_deck(p, book, leaks=None, deck=None, min_visits=4, max_cards=60):
    """Locks in your own repertoire: the move you usually play in positions you reach often
    (swapped for the better move where a leak was found)."""
    for g in p.games:
        game_features(g, book)
    deck = deck or f"My repertoire ({p.name})"
    fixes = {(L["color"], tuple(L["key"])): L["best"]["san"] for L in (leaks or [])}
    data = load_decks()
    register_deck(data, deck, "", "your own games")
    added = 0
    for color in ("w", "b"):
        tree = build_tree(side_games(p.games, color), 16)
        nodes = []
        for key, node in tree.items():
            k = len(key)
            my_turn = (k % 2 == 0) if color == "w" else (k % 2 == 1)
            if my_turn and node["n"] >= min_visits and node["next"]:
                nodes.append((node["n"], key, node))
        nodes.sort(key=lambda x: (-x[0], len(x[1])))
        for n, key, node in nodes[: max_cards // 2]:
            move, cnt = node["next"].most_common(1)[0]
            fix = fixes.get((color, key))
            if fix:
                note_txt = f"better than your usual {move} (leak fix)"
                move = fix
            else:
                note_txt = f"your usual move here ({cnt} of {node['n']} games)"
            added += add_card(data, deck, color, list(key), move, note_txt)
    save_decks(data)
    return deck, added


def build_prep_deck(opp, book, my_color, explorer=None, my_rating=1500, speed="blitz", depth=7, max_cards=35,
                    deck=None, progress=True):
    """Prepare against one opponent: follow THEIR usual moves, learn a good answer to each."""
    for g in opp.games:
        game_features(g, book)
    their_color = "b" if my_color == "w" else "w"
    games = side_games(opp.games, their_color)
    tree = build_tree(games, depth * 2 + 1)
    deck = deck or f"Prep vs {opp.name} ({'White' if my_color == 'w' else 'Black'})"
    grp = group_for(my_rating)
    data = load_decks()
    register_deck(data, deck, my_color, f"opponent {opp.name}")
    added = 0
    my_turn = (lambda k: k % 2 == 0) if my_color == "w" else (lambda k: k % 2 == 1)
    queue = [()]
    steps = 0
    while queue and added < max_cards and steps < 150:
        key = queue.pop(0)
        steps += 1
        k = len(key)
        if k > depth * 2:
            continue
        if my_turn(k):
            node = tree.get(key)
            choice, note_txt = None, ""
            # prefer replies that real opponents already tried against them, ranked by how badly they did
            cands = []
            for mv in (node["next"] if node else {}):
                sub = tree.get(key + (mv,))
                if sub and sub["n"] >= 2:
                    their = 100.0 * (sub["perf"].pts + 1.5) / (sub["n"] + 3)      # shrunk toward 50
                    cands.append((their, -sub["n"], mv, sub))
            if cands:
                their, negn, choice, sub = min(cands)
                note_txt = f"they score {sub['perf'].score:.0f} against it ({sub['n']} games)"
            elif explorer:
                try:
                    data_at, _ = explorer.at_level(moves_to_uci(list(key)), speed, grp, min_games=150)
                    best = best_move(move_stats(data_at, my_color == "w"))
                    if best:
                        choice = clean_san(best["san"])
                        note_txt = f"scores {best['score']:.0f} at your level"
                except (NetError, IllegalMove):
                    pass
            if not choice:
                continue
            if progress:
                print(f"\r{C.GRAY}  Building prep deck: {added} cards   {C.RST}", end="", flush=True)
            added += add_card(data, deck, my_color, list(key), choice, note_txt)
            queue.append(key + (choice,))
        else:
            node = tree.get(key)
            if not node or node["n"] < 2:
                continue
            for mv, c in node["next"].most_common(3):
                if c >= 2 and c >= 0.2 * node["n"]:
                    queue.append(key + (mv,))
    if progress:
        print()
    save_decks(data)
    return deck, added


# ------------------------------------------------------------ export for the Opening Gym web app

def export_web(p, book, explorer=None, path=None, progress=True):
    """Writes a JSON file the Opening Gym web app can import: profile, style, repertoire, leaks and decks."""
    games = p.games
    for g in games:
        game_features(g, book)
    st = style_profile(games)
    rep = {}
    for color, key in (("w", "white"), ("b", "black")):
        groups = defaultdict(list)
        for g in side_games(games, color):
            groups[variation(g["f"]["op"])].append(g)
        rows = []
        for name, gs in sorted(groups.items(), key=lambda kv: -len(kv[1]))[:15]:
            pf = perf_of(gs)
            rows.append({"name": name, "games": pf.n, "score": round(pf.score, 1), "vs": round(pf.vs_rating, 1)})
        rep[key] = rows
    leaks_out, leak_deck = [], None
    if explorer:
        leaks, _ = find_leaks(p, book, explorer, progress=progress)
        for L in leaks:
            leaks_out.append({"color": L["color"], "line": list(L["key"]), "mine": L["mine"], "better": clean_san(L["best"]["san"]),
                              "gain": round(L["gap"], 1) if L["gap"] else None, "visits": L["visits"]})
        if leaks:
            leak_deck = {"name": f"Fix my leaks ({p.name})", "color": "", "cards": [
                {"line": list(L["key"]), "answer": clean_san(L["best"]["san"]), "color": L["color"],
                 "note": f"instead of {L['mine']}: {clean_san(L['best']['san'])} scores {L['best']['score']:.0f} at your level"} for L in leaks]}
    data = load_decks()
    decks = defaultdict(list)
    for c in data["cards"].values():
        decks[c["deck"]].append({"line": c["line"], "answer": c["answer"], "color": c["color"], "note": c.get("note", "")})
    deck_list = [{"name": name, "color": (data["decks"].get(name) or {}).get("color", ""), "cards": cards}
                 for name, cards in decks.items()]
    if leak_deck and not any(d["name"] == leak_deck["name"] for d in deck_list):
        deck_list.insert(0, leak_deck)
    out = {
        "app": "chess-scout", "version": 1, "exported": datetime.now().isoformat(timespec="seconds"),
        "player": {"site": "Chess.com" if p.site == "chesscom" else "Lichess", "name": p.name, "games": len(games),
                   "ratings": {k: v.get("rating") for k, v in p.ratings.items()},
                   "style": {"archetype": st["archetype"], "axes": {k: (round(v) if v is not None else None) for k, v in st["axes"].items()}} if st else None},
        "repertoire": rep, "leaks": leaks_out, "decks": deck_list,
    }
    path = Path(path) if path else Path.cwd() / f"chess_scout_{p.name}.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
    return path, out


# =====================================================================
# SECTION 13: MENU (for Spyder / double-click) AND COMMAND LINE
# =====================================================================

SITE_NAMES = {"chesscom": "Chess.com", "lichess": "Lichess"}


def parse_site(text):
    t = (text or "").strip().lower().replace(".", "").replace(" ", "")
    if t in ("lichess", "li", "l", "lichessorg"):
        return "lichess"
    if t in ("chesscom", "chess", "cc", "c", "chesscom"):
        return "chesscom"
    return None


def split_user(text, default_site="chesscom"):
    """'lichess:magnus' or 'magnus' -> (site, user)."""
    if ":" in text:
        a, b = text.split(":", 1)
        site = parse_site(a)
        if site:
            return site, b.strip()
    return default_site, text.strip()


class App:
    def __init__(self, args=None, interactive=True):
        self.args = args
        self.interactive = interactive
        s = settings()
        self.s = s
        self.limit = getattr(args, "games", None) or s.get("games", 3000)
        self.unicode = bool(getattr(args, "unicode", False) or s.get("unicode", False))
        self.refresh_db = bool(getattr(args, "refresh", False))
        self.offline = bool(getattr(args, "offline", False))
        self._book = None
        self._players = {}

    @property
    def book(self):
        if self._book is None:
            self._book = OpeningBook()
        return self._book

    def player(self, site, user):
        key = (site, user.lower())
        if key not in self._players:
            note(f"Loading {user} from {SITE_NAMES[site]} (new games are downloaded, older ones come from the cache)...")
            p = load_player(site, user, self.limit, refresh=not self.offline)
            if not p.games:
                warn("No finished standard chess games found for this account.")
            self._players[key] = p
        return self._players[key]

    def explorer(self, interactive=True):
        tok = lichess_token(required=interactive)
        if not tok:
            warn("This part needs a free Lichess token (Settings -> Lichess token, or run: python scoutv8.py token).")
            return None
        return Explorer(tok, refresh=self.refresh_db)

    # ------------------------------------------------------------ menu helpers
    def my_account(self, ask_if_missing=True):
        me = self.s.get("me")
        if me:
            return me["site"], me["user"]
        if not ask_if_missing:
            return None
        print(f"\n{C.CYAN}First, which account is yours?{C.RST}")
        site = None
        while not site:
            site = parse_site(ask("Site (chess.com / lichess)", "chess.com"))
        user = ask("Username")
        while not user:
            user = ask("Username")
        self.s["me"] = {"site": site, "user": user}
        save_settings(self.s)
        print(f"{C.GREEN}Saved.{C.RST} Change it any time in Settings.")
        return site, user

    def ask_other(self, what="Opponent"):
        site = None
        default = SITE_NAMES[self.s.get("me", {}).get("site", "chesscom")]
        while not site:
            site = parse_site(ask(f"{what}'s site (chess.com / lichess)", default))
        user = ask(f"{what}'s username")
        return site, user

    def my_level(self):
        acct = self.my_account()
        p = self.player(*acct)
        speed = p.main_speed()
        r = p.rating_for(speed)
        return p, speed, r, to_lichess_rating(r, p.site, speed)

    # ------------------------------------------------------------ actions
    def do_profile(self, site=None, user=None, speed=None):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        report_profile(p, self.book, {"speed": speed, "rated_only": getattr(self.args, "rated", False)})
        print(f"\n{C.CYAN}Next steps:{C.RST} opening leaks (option 2), best openings for you (option 3), "
              f"then train them (option 7).")

    def do_leaks(self, site=None, user=None, speed=None, make_deck=None):
        if not user:
            site, user = self.my_account()
        ex = self.explorer()
        if not ex:
            return
        p = self.player(site, user)
        leaks = report_leaks(p, self.book, ex, speed)
        if leaks:
            if make_deck is None and self.interactive:
                make_deck = ask("\nAdd these fixes to your training deck? (y/n)", "y", ["y", "n", "yes", "no"]).startswith("y")
            if make_deck:
                deck, n = build_leak_deck(leaks)
                print(f"{C.GREEN}Added {n} new cards to '{deck}'.{C.RST} Train them with option 7.")

    def do_recommend(self, site=None, user=None, speed=None, show_all=False):
        if not user:
            site, user = self.my_account()
        ex = self.explorer()
        if not ex:
            return
        p = self.player(site, user)
        report_recommend(p, self.book, ex, speed, show_all)

    def do_check(self, text=None, rating=None, speed=None, color=None, use_me=True):
        ex = self.explorer()
        if not ex:
            return
        p = None
        if use_me and self.s.get("me") and rating is None:
            p, sp, r, lr = self.my_level()
            speed = speed or sp
            rating = lr
            note(f"Using your level: {sp} {r}" + (f" (~{lr} on Lichess)" if p.site == "chesscom" else ""))
        if text is None:
            text = ask("Opening name or moves (e.g. 'Stafford Gambit' or 'e4 e5 f4')")
        if rating is None:
            rating = ask_int("Your Lichess rating (Chess.com players: add ~150-300)", 1500, 400, 3300)
        report_check(self.book, ex, text, rating, speed or "blitz", color, p)

    def do_dossier(self, site=None, user=None, query=None):
        if not user:
            site, user = self.my_account()
        if not query:
            query = ask("Opening to look up (name like 'caro kann' or moves like 'e4 c6')")
        report_dossier(self.player(site, user), self.book, query)

    def do_scout(self, site=None, user=None, speed=None):
        if not user:
            site, user = self.ask_other()
        report_scout(self.player(site, user), self.book, None, speed)
        if self.interactive:
            if ask("\nBuild a preparation deck against them? (y/n)", "n", ["y", "n", "yes", "no"]).startswith("y"):
                self.do_prep(site, user)

    def do_train(self, deck=None, new=None):
        train(deck, new if new is not None else self.s.get("new_per_day", NEW_PER_DAY), self.unicode)

    def do_learn(self, text=None, color=None, rating=None, speed=None, depth=6):
        ex = self.explorer()
        if not ex:
            return
        if rating is None and self.s.get("me"):
            _, sp, r, lr = self.my_level()
            rating, speed = lr, speed or sp
        if text is None:
            text = ask("Opening to learn (name or moves)")
        if color is None and self.interactive:
            c = ask("Your side: white / black / auto (the side that plays the opening)", "auto",
                    ["white", "black", "auto", "w", "b", "a"])
            color = None if c.startswith("a") else c[0]
        if rating is None:
            rating = ask_int("Your Lichess rating", 1500, 400, 3300)
        deck, n = build_opening_deck(self.book, ex, text, color, rating, speed or "blitz", depth)
        print(f"{C.GREEN}Deck '{deck}': {n} new cards.{C.RST} Start with option 7 (Train).")

    def do_learn_repertoire(self, site=None, user=None):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        leaks = None
        ex = self.explorer(interactive=False)
        if ex:
            leaks, _ = find_leaks(p, self.book, ex)
        deck, n = build_repertoire_deck(p, self.book, leaks)
        print(f"{C.GREEN}Deck '{deck}': {n} new cards{C.RST}" + (" (leaks swapped for better moves)." if leaks else "."))

    def do_prep(self, site=None, user=None, color=None, rating=None, speed=None):
        if not user:
            site, user = self.ask_other()
        opp = self.player(site, user)
        if color is None:
            c = ask(f"Which side will YOU have against {opp.name}? (white/black)", "white", ["white", "black", "w", "b"])
            color = c[0]
        ex = self.explorer(interactive=False)
        if rating is None:
            if self.s.get("me"):
                _, sp, r, lr = self.my_level()
                rating, speed = lr, speed or sp
            else:
                rating = 1500
        deck, n = build_prep_deck(opp, self.book, color, ex, rating, speed or opp.main_speed())
        print(f"{C.GREEN}Deck '{deck}': {n} new cards.{C.RST}" if n else
              f"{C.ORANGE}Not enough repeated lines in their games to build a deck.{C.RST}")

    def do_export(self, site=None, user=None, use_db=True):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        ex = self.explorer(interactive=False) if use_db else None
        if use_db and not ex:
            note("No Lichess token: exporting without opening leaks.")
        path, out = export_web(p, self.book, ex)
        print(f"{C.GREEN}Saved {path}{C.RST}")
        print(f"  {len(out['decks'])} deck(s), {len(out['leaks'])} leak(s), {out['player']['games']} games summarised.")
        print("  Open Opening Gym -> My games and drop this file in to train it in your browser.")

    def settings_menu(self):
        while True:
            me = self.s.get("me")
            section("Settings")
            print(f"  1. My account: {me['user'] + ' on ' + SITE_NAMES[me['site']] if me else 'not set'}")
            print(f"  2. Lichess token: {'set' if lichess_token() else 'not set'}")
            print(f"  3. Games to analyse per player: {self.limit}")
            print(f"  4. New training cards per day: {self.s.get('new_per_day', NEW_PER_DAY)}")
            print(f"  5. Chess piece symbols on boards: {'on' if self.unicode else 'off (letters)'}")
            print(f"  6. Colours: {'off' if self.s.get('no_color') else 'on'} (turn off if you see odd symbols like [38;5;...)")
            print("  7. Export my analysis and decks for the Opening Gym web app")
            print("  0. Back")
            ch = ask("Choose", "0")
            if ch == "1":
                self.s.pop("me", None)
                self.my_account()
            elif ch == "2":
                setup_token()
            elif ch == "3":
                self.limit = ask_int("Games per player (more = slower first download)", self.limit, 50, 20000)
                self.s["games"] = self.limit
            elif ch == "4":
                self.s["new_per_day"] = ask_int("New cards per day", self.s.get("new_per_day", NEW_PER_DAY), 0, 200)
            elif ch == "5":
                self.unicode = not self.unicode
                self.s["unicode"] = self.unicode
            elif ch == "6":
                self.s["no_color"] = not self.s.get("no_color", False)
                print("Saved - restart the program for this to take effect.")
            elif ch == "7":
                self.do_export()
            else:
                save_settings(self.s)
                return
            save_settings(self.s)

    def build_menu(self):
        section("Build a training deck")
        print("  1. Learn an opening (from millions of games at your level)")
        print("  2. Fix my opening leaks")
        print("  3. Lock in my own repertoire (from my games)")
        print("  4. Prepare against an opponent")
        print("  5. Show my decks")
        print("  6. Delete a deck")
        print("  0. Back")
        ch = ask("Choose", "1")
        if ch == "1":
            self.do_learn()
        elif ch == "2":
            self.do_leaks(make_deck=True)
        elif ch == "3":
            self.do_learn_repertoire()
        elif ch == "4":
            self.do_prep()
        elif ch == "5":
            show_decks()
        elif ch == "6":
            data = show_decks()
            name = ask("Deck name to delete (exactly as shown, Enter to cancel)", "")
            if name and name in data["decks"]:
                print(f"Deleted {delete_deck(name)} cards.")

    def menu(self):
        banner("Opening Lab", "Profile, style, leaks, best openings and gambits, opponent scouting, spaced repetition")
        while True:
            me = self.s.get("me")
            due = due_count()
            print(f"\n{C.BOLD}MAIN MENU{C.RST}" + (f"   {C.GRAY}account: {me['user']} ({SITE_NAMES[me['site']]}){C.RST}" if me else ""))
            print("  1. My profile and playing style")
            print("  2. My opening leaks                     (Lichess token)")
            print("  3. Best openings and gambits for me     (Lichess token)")
            print("  4. Check an opening or gambit at my level (Lichess token)")
            print("  5. Dossier: one opening in my games")
            print("  6. Scout an opponent")
            print(f"  7. Train (spaced repetition)" + (f"   {C.ORANGE}{due} due{C.RST}" if due else ""))
            print("  8. Build a training deck")
            print("  9. Settings")
            print("  0. Exit")
            ch = ask("Choose", "7" if due else "1")
            try:
                if ch == "1":
                    self.do_profile()
                elif ch == "2":
                    self.do_leaks()
                elif ch == "3":
                    self.do_recommend()
                elif ch == "4":
                    self.do_check()
                elif ch == "5":
                    self.do_dossier()
                elif ch == "6":
                    self.do_scout()
                elif ch == "7":
                    self.do_train()
                elif ch == "8":
                    self.build_menu()
                elif ch == "9":
                    self.settings_menu()
                elif ch in ("0", "q", "exit", "quit"):
                    print("Good luck in your games!")
                    return
            except SystemExit as e:
                if e.code not in (None, 0):
                    print(e.code if isinstance(e.code, str) else "")
            except NetError as e:
                warn(f"Network problem: {e}. Check your internet connection and try again.")
            except KeyboardInterrupt:
                print("\n(stopped)")


def build_parser():
    ap = argparse.ArgumentParser(
        prog="scoutv8.py", formatter_class=argparse.RawDescriptionHelpFormatter,
        description="Chess Scout 8 - opening lab for Chess.com and Lichess. Run with no command for the menu.",
        epilog="""Examples:
  python scoutv8.py                                   (menu)
  python scoutv8.py profile hikaru                    (Chess.com is the default site)
  python scoutv8.py profile lichess:DrNykterstein --speed blitz
  python scoutv8.py leaks anshulyadav10
  python scoutv8.py recommend anshulyadav10
  python scoutv8.py check "Stafford Gambit" --rating 1350
  python scoutv8.py dossier anshulyadav10 "caro kann"
  python scoutv8.py scout someopponent --speed rapid
  python scoutv8.py learn "Italian Game" --color white --rating 1500
  python scoutv8.py prep someopponent --color black
  python scoutv8.py train
  python scoutv8.py export anshulyadav10            (JSON for the Opening Gym web app)
Usernames can start with 'lichess:' or 'chesscom:' to pick the site (or use --site).""")
    ap.add_argument("--no-color", action="store_true", help="plain text output")
    ap.add_argument("--unicode", action="store_true", help="chess symbols on training boards")
    ap.add_argument("--games", type=int, help="how many recent games to analyse (default 3000)")
    ap.add_argument("--refresh", action="store_true", help="ignore saved Lichess database answers")
    ap.add_argument("--offline", action="store_true", help="use saved games only, don't download")
    sub = ap.add_subparsers(dest="cmd")

    def user_cmd(name, help_text):
        sp = sub.add_parser(name, help=help_text)
        sp.add_argument("user", help="username (prefix lichess: or chesscom: to pick the site)")
        sp.add_argument("--site", choices=["chesscom", "lichess"])
        sp.add_argument("--speed", choices=["bullet", "blitz", "rapid", "classical", "daily"])
        return sp

    sp = user_cmd("profile", "full profile, style and repertoire")
    sp.add_argument("--rated", action="store_true", help="rated games only")
    user_cmd("leaks", "opening leaks vs the best popular move at your level").add_argument(
        "--deck", action="store_true", help="add the fixes to the training deck")
    user_cmd("recommend", "best openings and gambits for you").add_argument(
        "--all", action="store_true", help="show every decision point, not just the ones you meet")
    sp = user_cmd("dossier", "one opening across your games")
    sp.add_argument("query", help="opening name or moves")
    user_cmd("scout", "scouting report on an opponent")
    sp = sub.add_parser("check", help="does an opening/gambit work at a rating?")
    sp.add_argument("opening", help="name or moves")
    sp.add_argument("--rating", type=int, required=True, help="Lichess rating (or use --chesscom)")
    sp.add_argument("--chesscom", action="store_true", help="the rating given is a Chess.com rating")
    sp.add_argument("--speed", default="blitz", choices=["bullet", "blitz", "rapid", "classical", "daily"])
    sp.add_argument("--color", choices=["white", "black"])
    sp = sub.add_parser("learn", help="build a flashcard deck for an opening")
    sp.add_argument("opening")
    sp.add_argument("--color", choices=["white", "black"])
    sp.add_argument("--rating", type=int, default=1500, help="Lichess rating")
    sp.add_argument("--speed", default="blitz", choices=["bullet", "blitz", "rapid", "classical", "daily"])
    sp.add_argument("--depth", type=int, default=6, help="how many of your moves past the opening")
    user_cmd("learn-repertoire", "flashcards from your own most-played lines")
    sp = user_cmd("prep", "flashcards to prepare against an opponent")
    sp.add_argument("--color", choices=["white", "black"], required=True, help="the side YOU will have")
    sp.add_argument("--rating", type=int, help="your Lichess rating (default: from your saved account)")
    sp = sub.add_parser("train", help="spaced-repetition session")
    sp.add_argument("--deck")
    sp.add_argument("--new", type=int, help="max new cards today")
    sp = sub.add_parser("decks", help="list decks")
    sp.add_argument("--delete")
    sp = user_cmd("export", "save profile, leaks and decks as JSON for the Opening Gym web app")
    sp.add_argument("--no-leaks", action="store_true", help="skip the Lichess database check")
    sub.add_parser("token", help="set up the Lichess token")
    sp = sub.add_parser("me", help="save your account for the menu")
    sp.add_argument("user")
    sp.add_argument("--site", choices=["chesscom", "lichess"])
    return ap


def main(argv=None):
    ap = build_parser()
    args = ap.parse_args(argv)
    setup_console(args.no_color or settings().get("no_color", False))
    app = App(args, interactive=not args.cmd)
    if not args.cmd:
        try:
            app.menu()
        except KeyboardInterrupt:
            print("\nBye!")
        return

    def who():
        site, user = split_user(args.user, args.site or "chesscom")
        if args.site:
            site = args.site
        return site, user

    c = args.cmd
    if c == "profile":
        app.do_profile(*who(), speed=args.speed)
    elif c == "leaks":
        app.do_leaks(*who(), speed=args.speed, make_deck=args.deck)
    elif c == "recommend":
        app.do_recommend(*who(), speed=args.speed, show_all=args.all)
    elif c == "dossier":
        app.do_dossier(*who(), query=args.query)
    elif c == "scout":
        app.do_scout(*who(), speed=args.speed)
    elif c == "check":
        rating = to_lichess_rating(args.rating, "chesscom", args.speed) if args.chesscom else args.rating
        app.do_check(args.opening, rating, args.speed, args.color[0] if args.color else None, use_me=False)
    elif c == "learn":
        app.do_learn(args.opening, args.color[0] if args.color else None, args.rating, args.speed, args.depth)
    elif c == "learn-repertoire":
        app.do_learn_repertoire(*who())
    elif c == "prep":
        app.do_prep(*who(), color=args.color[0], rating=args.rating, speed=args.speed)
    elif c == "train":
        app.do_train(args.deck, args.new)
    elif c == "decks":
        if args.delete:
            print(f"Deleted {delete_deck(args.delete)} cards.")
        show_decks()
    elif c == "export":
        app.do_export(*who(), use_db=not args.no_leaks)
    elif c == "token":
        setup_token()
    elif c == "me":
        site, user = split_user(args.user, args.site or "chesscom")
        s = settings()
        s["me"] = {"site": args.site or site, "user": user}
        save_settings(s)
        print(f"Saved: {user} on {SITE_NAMES[s['me']['site']]}")


if __name__ == "__main__":
    main()
