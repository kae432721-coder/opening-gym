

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
