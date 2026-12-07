import sys, importlib.util, tempfile, pathlib, json, io, contextlib, builtins
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp()); S.TOKEN_FILES = [S.APP_DIR / "token.txt"]
(S.APP_DIR / "token.txt").write_text("lip_fake")
import fixtures as F
F.S = S
web = F.FakeWeb("anshulyadav10", n=400, seed=7); F.install(S, web)
S.OpeningBook._shared = S.OpeningBook()
import os; os.chdir(tempfile.mkdtemp())
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    S.main(["--no-color", "learn", "Italian Game", "--color", "white", "--rating", "1500"])
    S.main(["--no-color", "export", "anshulyadav10"])
print(buf.getvalue()[-400:])
data = json.load(open("chess_scout_anshulyadav10.json"))
print({k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in data.items()})
print("player:", data["player"])
assert data["app"] == "chess-scout" and data["decks"] and data["leaks"] is not None
import shutil, tempfile, os; shutil.copy("chess_scout_anshulyadav10.json", os.path.join(tempfile.gettempdir(), "chess_scout_export.json"))
print("EXPORT TEST PASSED")
