import glob, pathlib
parts = sorted(glob.glob("parts/p*.py"))
src = "".join(pathlib.Path(p).read_text() for p in parts)
pathlib.Path("scoutv8.py").write_text(src)
print("built scoutv8.py from", [p.split('/')[-1] for p in parts], "-", src.count("\n"), "lines")
