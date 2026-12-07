import sys, pathlib, time, random
sys.path.insert(0, "parts")
exec(open("parts/p0_header.py").read())
exec(open("parts/p1_engine.py").read())

cases = [
    (START_FEN, [20, 400, 8902]),
    ("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862]),
    ("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238]),
    ("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]),
    ("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]),
]
t = time.time()
for fen, expect in cases:
    for d, e in enumerate(expect, 1):
        got = perft(Board(fen), d)
        assert got == e, (fen, d, got, e)
print(f"perft OK in {time.time()-t:.1f}s")

# SAN round trip over random games
random.seed(1)
n_checked = 0
for g in range(300):
    bd = Board()
    for ply in range(120):
        moves = bd.legal_moves()
        if not moves: break
        for m in moves:
            s = bd.san(m)
            assert bd.parse_move(s) == m, (bd.fen(), s, m)
            assert bd.parse_move(uci(m)) == m
            n_checked += 1
        bd.push(random.choice(moves))
print("SAN round-trip OK on", n_checked, "moves")

# notation tolerance
bd = Board()
for s in ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "0-0", "nf6", "d3", "O-O"]:
    bd.push_san(s)
print(bd.fen())
assert bd.fen().startswith("r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - -")
# castling given as e1h1
bd = Board("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1")
assert bd.parse_move("e1h1") == (4, 6, "") and bd.parse_move("e1a1") == (4, 2, "")
# ep in epd only when capturable
bd = Board(); [bd.push_san(s) for s in ["e4"]]
assert bd.epd().endswith(" -"), bd.epd()
bd = Board(); [bd.push_san(s) for s in ["e4", "a6", "e5", "d5"]]
assert bd.epd().endswith(" d6"), bd.epd()
assert bd.san(bd.parse_move("exd6")) == "exd6"
# PGN parsing like chess.com
pgn = '1. e4 {[%clk 0:02:59.9]} 1... e5 {[%clk 0:02:58]} 2. Nf3 $1 (2. f4 exf4) 2... Nc6 3. Bb5 a6 1-0'
assert pgn_moves_to_sans(pgn) == ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"], pgn_moves_to_sans(pgn)
assert numbered(["e4", "e5", "Nf3"]) == "1. e4 e5 2. Nf3" and numbered(["Nc6"], 3) == "2... Nc6"
# mate SAN
bd = Board(); [bd.push_san(s) for s in ["f3", "e5", "g4"]]
assert bd.san(bd.parse_move("Qh4")) == "Qh4#"
# speed of parsing SAN
games = []
random.seed(3)
for g in range(200):
    bd = Board(); sans = []
    for ply in range(80):
        ms = bd.legal_moves()
        if not ms: break
        m = random.choice(ms); sans.append(bd.san(m)); bd.push(m)
    games.append(sans)
t = time.time(); plies = 0
for sans in games:
    bd = Board()
    for s in sans:
        bd.push_san(s); plies += 1
dt = time.time() - t
print(f"push_san speed: {plies/dt:,.0f} plies/s")
t = time.time()
for sans in games:
    bd = Board()
    for s in sans[:30]:
        bd.push_san(s); bd.epd()
print(f"push_san+epd: {sum(min(30,len(s)) for s in games)/(time.time()-t):,.0f} plies/s")
print("ALL ENGINE TESTS PASSED")
