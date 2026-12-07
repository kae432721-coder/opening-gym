"""Stockfish download (with a fake GitHub release) and stopping an analysis half-way with Ctrl+C."""
import sys, importlib.util, tempfile, pathlib, io, tarfile, json, threading, _thread, time, os
HERE = pathlib.Path(__file__).resolve().parent
if os.name == "nt":
    print("(these tests use a pretend engine script and run on macOS/Linux only)")
    raise SystemExit(0)
os.environ["CHESS_SCOUT_FILE"] = str(HERE.parent / "scoutv8.py")
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp())
S.setup_console(no_color=True)
WRAPPER = (HERE / "fake_uci.py").read_bytes()

# --- which release file fits this computer
assets = [{"name": n, "browser_download_url": "https://x/" + n, "size": 1} for n in (
    "stockfish-windows-x86-64-avx2.zip", "stockfish-windows-x86-64.zip", "stockfish-ubuntu-x86-64-avx2.tar",
    "stockfish-ubuntu-x86-64.tar", "stockfish-macos-m1-apple-silicon.tar", "stockfish-android-armv8.tar")]
S.platform.system, S.platform.machine = (lambda: "Windows"), (lambda: "AMD64")
assert [a["name"] for a in S._sf_asset_order(assets)][:2] == ["stockfish-windows-x86-64-avx2.zip", "stockfish-windows-x86-64.zip"]
S.platform.system, S.platform.machine = (lambda: "Darwin"), (lambda: "arm64")
assert S._sf_asset_order(assets)[0]["name"] == "stockfish-macos-m1-apple-silicon.tar"
S.platform.system, S.platform.machine = (lambda: "Linux"), (lambda: "x86_64")
order = [a["name"] for a in S._sf_asset_order(assets)]
assert order[:2] == ["stockfish-ubuntu-x86-64-avx2.tar", "stockfish-ubuntu-x86-64.tar"], order
print("asset choice ok")

# --- download: the first build "crashes" on this CPU, the second works
def tar_with(content):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as t:
        info = tarfile.TarInfo("stockfish/stockfish-ubuntu-x86-64-avx2" if content == b"bad" else "stockfish/stockfish-ubuntu-x86-64")
        data = b"#!/bin/sh\nexit 1\n" if content == b"bad" else WRAPPER
        info.size, info.mode = len(data), 0o755
        t.addfile(info, io.BytesIO(data))
        evil = tarfile.TarInfo("../escape.txt"); evil.size = 1
        t.addfile(evil, io.BytesIO(b"x"))
    return buf.getvalue()
release = {"tag_name": "sf_17", "assets": assets}
def fake_get(url, timeout=40, retries=3, quiet=False, headers=None):
    if url == S.SF_RELEASES:
        return json.dumps(release).encode()
    return tar_with(b"bad" if url.endswith("avx2.tar") else b"good")
S.http_get = fake_get
logs = []
path = S.download_stockfish(log=logs.append)
assert path and path.endswith("stockfish-ubuntu-x86-64"), (path, logs)
assert not (S.APP_DIR / "escape.txt").exists() and not (S.APP_DIR / "stockfish" / "escape.txt").exists()
assert any("doesn't run here" in l for l in logs) and any("FakeFish 1 works on this computer" in l for l in logs), logs
S.save_settings({})
assert S.find_stockfish({}) == path                 # found again in Chess Scout's own folder
print("download ok:", pathlib.Path(path).name)

# --- Ctrl+C half-way: finished games are kept, the engines are stopped
games = json.load(open(HERE / "sf_games.json"))[:8]
p = S.Player("chesscom", "TestUser"); p.games = games
book = S.OpeningBook()
threading.Timer(5.0, _thread.interrupt_main).start()
t0 = time.time()
cache = S.run_analysis(p, games, book, path, "standard", workers=1, out=lambda *a, **k: None)
took = time.time() - t0
saved = S.load_analysis(p)
assert 0 < len(saved["games"]) < 8 and took < 30, (len(saved["games"]), took)
print(f"stopped after {took:.0f}s with {len(saved['games'])} games kept")
cache = S.run_analysis(p, games, book, path, "standard", workers=2, out=lambda *a, **k: None)
assert len(cache["games"]) == 8
print("resumed ok")
print("ALL ENGINE I/O TESTS PASSED")
