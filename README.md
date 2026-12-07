# Opening Gym

Learn chess openings with spaced repetition, review your games the way Chess.com does, and train on puzzles made from your own mistakes.

**Live app:** <https://kae432721-coder.github.io/opening-gym/> (GitHub Pages, served from `docs/`)

Two parts:

- **`docs/`** – the Opening Gym web app (plain HTML and JavaScript, no build step). It lives in `docs/` so GitHub Pages can serve it straight from the `main` branch.
- **`python/`** – Chess Scout (`scoutv8.py`), a command-line companion that studies Chess.com and Lichess profiles and exports decks the web app can import.

## Web app features

| Area | What it does |
|---|---|
| Today | Daily practice queue, streak, practice calendar, opening of the day, puzzles due |
| Courses | 14 built-in opening courses (White, Black, gambits, traps) drilled with SM-2 spaced repetition |
| My games | Import Chess.com or Lichess PGN files: results by opening, style profile, opponent replies that hurt you, "My repertoire" course |
| Review | Stockfish review of each game: move labels (brilliant, great, best, excellent, good, book, inaccuracy, mistake, miss, blunder), accuracy by phase, evaluation graph, best-move arrows, retry a move, AI coach explanation, scanning many games at once |
| Puzzles | Blunder checks (find a safe move where you blundered), missed wins (multi-move lines), a hall of fame of your brilliant and great moves, puzzle rating with history graph, mastery by theme (hanging pieces, ignored threats, forks, missed mates…) |
| Board | Drag or click to move, keyboard moves, piece animation, move sounds, right-click square marks and arrows |

Progress is saved in the browser (localStorage). When the page runs as a Claude artifact it also syncs to the viewer's Claude account and offers an AI coach; on GitHub Pages those two are simply hidden, and backups download as a JSON file from Preferences.

### Host it on GitHub Pages

1. Push this repository to GitHub.
2. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch **main**, folder **/docs**, then **Save**.
3. After a minute the app is live at `https://<user>.github.io/<repo>/`.

### Run it locally

```bash
npm run serve        # or: python3 -m http.server 8000 --directory docs
```

Then open <http://localhost:8000>. Use a local server rather than opening `index.html` directly, so the analysis engine's web worker can start.

### How the review works

- **Engine.** [Stockfish.js](https://github.com/nmrugg/stockfish.js) 10 (pure JavaScript build) runs in up to three web workers. It is loaded at run time from jsDelivr, with unpkg as a fallback. It is not bundled in this repository.
- **Scoring each move.** Each position gets a two-line search. The move actually played is scored in the same search, or in a focused search of its own, so the two scores are comparable.
- **Winning chances.** Win% from the side to move uses the Lichess formula $W = 50 + 50\left(\frac{2}{1+e^{-0.00368208\,cp}}-1\right)$.
- **Accuracy.** Per-move accuracy is $103.1668\,e^{-0.04354\,\Delta W} - 3.1669$, where $\Delta W$ is the drop in winning chances. Game accuracy is the Lichess blend of a volatility-weighted mean and a harmonic mean.
- **Labels from the drop in winning chances.** Good below 5, inaccuracy from 5, mistake from 10, blunder from 20.
- **Brilliant.** A sound sacrifice of 2+ pawns' worth of material, made when you were not already winning anyway (mating sacrifices always count).
- **Great.** Every other move would drop your winning chances by 15+.
- **Miss.** The opponent's last move was a mistake and your move gave that chance back.
- Chess.com's exact rules are not public, so labels will sometimes differ from theirs.

Rough speed on a 2-core test machine with one engine (a normal laptop runs up to three engines at once and is faster):

| Game | Fast | Standard | Deep |
|---|---|---|---|
| Opera Game (33 plies) | 7 s | 18 s | 64 s |
| Immortal Game (45 plies) | 7 s | 20 s | 85 s |
| Game of the Century (82 plies) | 10 s | 25 s | 82 s |

## Chess Scout (Python)

`python/scoutv8.py` is a single file with no dependencies beyond the standard library. It runs in a terminal or in Spyder.

```bash
cd python
python scoutv8.py              # menu
python scoutv8.py profile anshulyadav10 --site chesscom
python scoutv8.py export yourname   # JSON the web app imports on "My games"
```

The Lichess opening explorer needs a personal Lichess token: set the `LICHESS_TOKEN` environment variable or run `python scoutv8.py token`. The token is saved in your home folder (`~/.chess_scout/`), never in this repository.

`scoutv8.py` is generated from `python/parts/` with `python build.py`. Edit the parts, rebuild, and run the tests from inside `python/`:

```bash
cd python && for t in tests/t_*.py; do python "$t"; done
```

## Tests

```bash
npm install          # only needed for the review test (installs stockfish 10.0.2)
npm test             # course validation + famous-move labels with the real engine
```

## Credits

- [Stockfish](https://github.com/official-stockfish/Stockfish) and [Stockfish.js](https://github.com/nmrugg/stockfish.js): GPLv3, loaded from a CDN at run time.
- Opening names are a subset of the [Lichess chess-openings](https://github.com/lichess-org/chess-openings) list (CC0).
- Accuracy and win% formulas follow [Lichess](https://lichess.org/page/accuracy).

## License

Not chosen yet. GPL-3.0 is the simplest fit next to Stockfish.
