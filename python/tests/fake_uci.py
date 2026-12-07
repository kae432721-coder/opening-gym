#!/usr/bin/env python3
"""A pretend UCI chess engine for tests: talks like Stockfish, always picks the first legal move and scores 0.
Needs CHESS_SCOUT_FILE (path to scoutv8.py) in the environment for the chess rules."""
import importlib.util
import os
import sys
import time

spec = importlib.util.spec_from_file_location("S", os.environ["CHESS_SCOUT_FILE"])
S = importlib.util.module_from_spec(spec)
spec.loader.exec_module(S)
bd = S.Board()
for line in sys.stdin:
    t = line.split()
    if not t:
        continue
    if t[0] == "uci":
        print("id name FakeFish 1\nuciok")
    elif t[0] == "isready":
        print("readyok")
    elif t[0] == "position":
        bd = S.Board()
        if "moves" in t:
            for u in t[t.index("moves") + 1:]:
                bd.push(S.move_from_uci(bd, u))
    elif t[0] == "go":
        legal = bd.legal_moves()
        if "searchmoves" in t:
            want = t[t.index("searchmoves") + 1:]
            legal = [m for m in legal if S.uci(m) in want]
        time.sleep(0.03)
        if legal:
            m = S.uci(legal[0])
            print(f"info depth 5 multipv 1 score cp 0 pv {m}\nbestmove {m}")
        else:
            print("bestmove (none)")
    elif t[0] == "quit":
        break
    sys.stdout.flush()
