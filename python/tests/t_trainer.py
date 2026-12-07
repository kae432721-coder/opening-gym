import sys, importlib.util, tempfile, pathlib, builtins, json
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp()); S.TOKEN_FILES = [S.APP_DIR / "token.txt"]
(S.APP_DIR / "token.txt").write_text("lip_fake")
import fixtures as F
F.S = S
web = F.FakeWeb("TestUser", n=400, seed=7); F.install(S, web)
S.setup_console(no_color=True)
book = S.OpeningBook(); S.OpeningBook._shared = book
ex = S.Explorer("lip_fake")

# --- SM-2 scheduling sanity
c = {"ef": 2.5, "reps": 0, "interval": 0, "due": S.today_str(), "new": True}
seq = []
for q in (4, 4, 4, 4):
    S.schedule(c, q); seq.append(c["interval"])
print("good x4 intervals:", seq, "ef", round(c["ef"], 2))
assert seq[0] == 1 and seq[1] == 3 and seq[2] >= 7 and seq[3] > seq[2]
S.schedule(c, 1); assert c["interval"] == 0 and c["reps"] == 0 and c["due"] == S.today_str() and c["ef"] >= 1.3
S.schedule(c, 5); assert c["interval"] == 1

# --- opening deck from the (fake) database
deck, n = S.build_opening_deck(book, ex, "Italian Game", "w", 1500, "blitz", depth=4, progress=False)
print("opening deck:", deck, n, "cards")
data = S.load_decks()
cards = [c for c in data["cards"].values() if c["deck"] == deck]
assert cards[0]["line"] == [] and cards[0]["answer"] == "e4"            # starts with the opening's own moves
for c in cards:                                                         # every card must be a legal position + move
    bd, _ = S._board_after(c["line"]); bd.parse_move(c["answer"])
    assert (len(c["line"]) % 2 == 0) == (c["color"] == "w")
print("sample card:", cards[-1]["line"], "->", cards[-1]["answer"], "|", cards[-1]["note"])

# --- board drawing
bd, last = S._board_after(["e4", "e5", "Nf3"])
print(S.render_board(bd, True, last))
print(S.render_board(bd, False, last))

# --- scripted training session
answers = {}
for c in cards:
    answers[" ".join(c["line"])] = c["answer"]
script = []
def fake_input(prompt=""):
    # find which position we're on from the last printed "Moves:" line
    line = fake_input.moves
    ans = answers.get(line, "e4")
    k = fake_input.count = getattr(fake_input, "count", 0) + 1
    if "lock it in" in prompt:
        return ans
    if k % 7 == 0:
        fake_input.wrong += 1
        return "a3" if ans != "a3" else "h3"                   # a wrong (but legal-looking) move
    if k % 11 == 0:
        return "?"
    return ans
fake_input.wrong = 0
fake_input.moves = ""
outlines = []
def fake_out(s=""):
    s = str(s)
    outlines.append(s)
    if s.strip().startswith("Moves:"):
        txt = s.split("Moves:")[1].strip()
        sans = [] if txt == "(start position)" else S.pgn_moves_to_sans(txt)
        fake_input.moves = " ".join(sans)
S.train(new_limit=8, inp=fake_input, out=fake_out)
print("\n".join(outlines[-6:]))
data = S.load_decks()
st = S.deck_summary(data)[deck]
print("after session:", dict(st), "| wrong answers given:", fake_input.wrong)
assert st["new"] == len(cards) - 8 and data["days"][S.today_str()]["new"] == 8
# a second session today: only the leftover misses/limits; new cards for today used up
outlines.clear()
S.train(new_limit=8, inp=fake_input, out=fake_out)
print("second session:", [l for l in outlines if "Nothing due" in l or "Answered" in l])

# quit mid-way works and saves
for c in data["cards"].values():
    c["due"] = S.today_str()
S.save_decks(data)
outlines.clear()
S.train(new_limit=0, inp=lambda p="": "q", out=fake_out)
assert any("Answered 0" in l for l in outlines)

# --- leak, repertoire and prep decks
p = S.load_player("chesscom", "TestUser", limit=400)
leaks, _ = S.find_leaks(p, book, ex, progress=False)
d1, n1 = S.build_leak_deck(leaks)
d2, n2 = S.build_repertoire_deck(p, book, leaks)
q = S.load_player("lichess", "TestUser", limit=400)
d3, n3 = S.build_prep_deck(q, book, "b", None, 1500, progress=False)
d4, n4 = S.build_prep_deck(q, book, "w", ex, 1500, progress=False)
print("leak deck", n1, "| repertoire deck", n2, "| prep (no db)", n3, "| prep (db)", n4)
assert n1 == len(leaks) and n2 > 10 and n3 >= 2 and n4 >= 2
data = S.load_decks()
for c in data["cards"].values():
    bd, _ = S._board_after(c["line"]); bd.parse_move(c["answer"])
S.show_decks()
print("ALL TRAINER TESTS PASSED")
