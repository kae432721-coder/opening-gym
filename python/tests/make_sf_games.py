"""Makes human-like test games: Stockfish at low skill levels playing each other from common openings.
Output: normalised games (the format Chess Scout keeps) in a JSON file."""
import json, random, subprocess, sys, time, importlib.util, pathlib
HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("S", HERE.parent / "scoutv8.py"); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
import os
ENGINE = os.environ.get("STOCKFISH_PATH") or S.find_stockfish({}) or str(HERE / "bin" / "stockfish")
OPENINGS = ["e4 e5 Nf3 Nc6 Bc4", "e4 e5 Nf3 Nc6 Bb5", "e4 c5 Nf3 d6 d4", "e4 e6 d4 d5", "e4 c6 d4 d5 e5",
            "d4 d5 c4 e6", "d4 d5 Bf4 Nf6", "d4 Nf6 c4 g6", "e4 e5 f4", "c4 e5", "e4 d5 exd5 Qxd5", "e4 e5 Nf3 Nf6"]

class Eng:
    def __init__(self):
        self.p = subprocess.Popen([ENGINE], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.send("uci"); self.wait("uciok")
    def send(self, c): self.p.stdin.write(c + "\n"); self.p.stdin.flush()
    def wait(self, tok):
        out = []
        while True:
            l = self.p.stdout.readline().strip(); out.append(l)
            if l.startswith(tok): return out
    def move(self, ucis, skill, depth):
        self.send(f"setoption name Skill Level value {skill}")
        self.send("position startpos" + (" moves " + " ".join(ucis) if ucis else ""))
        self.send(f"go depth {depth}")
        lines = self.wait("bestmove")
        score = None
        for l in lines:
            if " score cp " in l: score = int(l.split(" score cp ")[1].split()[0])
            elif " score mate " in l: m = int(l.split(" score mate ")[1].split()[0]); score = 5000 if m > 0 else -5000
        return lines[-1].split()[1], score

def play(eng, rng, me_white, my_skill, opp_skill):
    bd = S.Board(); sans = []; ucis = []
    for s in rng.choice(OPENINGS).split():
        m = bd.push_san(s); ucis.append(S.uci(m)); sans.append(s)
    seen = {}; bad = {True: 0, False: 0}; res = None; how = None
    while len(sans) < 170:
        legal = bd.legal_moves()
        if not legal:
            if bd.in_check(): res, how = ("W" if bd.white != me_white else "L"), "checkmate"
            else: res, how = "D", "stalemate"
            break
        if bd.halfmove >= 100: res, how = "D", "50-move rule"; break
        key = bd.epd(); seen[key] = seen.get(key, 0) + 1
        if seen[key] >= 3: res, how = "D", "repetition"; break
        if all(p in ("", "K", "k") for p in bd.b): res, how = "D", "insufficient material"; break
        mine = bd.white == me_white
        u, score = eng.move(ucis, my_skill if mine else opp_skill, 8)
        if score is not None and score < -700:
            bad[bd.white] += 1
            if bad[bd.white] >= 3 and len(sans) > 30:
                res, how = ("L" if mine else "W"), "resignation"; break
        else: bad[bd.white] = 0
        m = S.move_from_uci(bd, u)
        sans.append(bd.san(m)); bd.push(m); ucis.append(u)
    if res is None: res, how = "D", "agreement"
    return sans, res, how

def clocks(rng, n_mine, base, inc, pressure):
    left, out = float(base), []
    for i in range(n_mine):
        frac = 0.012 if i < 8 else (0.05 if pressure else 0.03)
        spent = max(0.3, rng.expovariate(1 / (base * frac)))
        left = max(0.4, left + (inc if i else 0) - spent)
        out.append(round(left, 1))
    return out

def main(n, path, seed=3):
    rng = random.Random(seed); eng = Eng(); out = []; t0 = 1_760_000_000
    for i in range(n):
        speed = rng.choice(["blitz", "blitz", "rapid", "bullet"])
        base = {"bullet": 60, "blitz": 180, "rapid": 600}[speed]
        me_white = i % 2 == 0
        sans, res, how = play(eng, rng, me_white, rng.choice([1, 2, 3, 4, 5]), rng.choice([2, 3, 4, 6]))
        n_mine = (len(sans) + (1 if me_white else 0)) // 2
        clk = clocks(rng, n_mine, base, 0, rng.random() < 0.3)
        if res == "L" and rng.random() < 0.15 and speed != "rapid": how = "time"
        r = 1200 + rng.randint(-40, 40)
        out.append({"id": f"sf{i:04d}", "site": "chesscom", "url": f"https://www.chess.com/game/live/{9000 + i}", "t": t0 + i * 2000,
                    "speed": speed, "rated": True, "color": "w" if me_white else "b", "opp": f"rival{rng.randint(1, 30)}",
                    "r": r, "or": r + rng.randint(-120, 120), "res": res, "how": how, "moves": sans, "clk": clk,
                    "base": base, "inc": 0, "acc": None, "oacc": None})
        print(i, speed, res, how, len(sans), flush=True)
    json.dump(out, open(path, "w"))

if __name__ == "__main__":
    main(int(sys.argv[1]), sys.argv[2])
