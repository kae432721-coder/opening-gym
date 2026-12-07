# Opening Gym

Learn chess openings with spaced repetition, review your games the way Chess.com does, and train on puzzles made from your own mistakes.

**Live app:** <https://kae432721-coder.github.io/opening-gym/> (GitHub Pages, served from `docs/`)

Two parts:

- **`docs/`** – the Opening Gym web app (plain HTML and JavaScript, no build step). It lives in `docs/` so GitHub Pages can serve it straight from the `main` branch.
- **`python/`** – Chess Scout (`scoutv8.py`), a command-line companion that studies Chess.com and Lichess profiles, checks every move of your games with Stockfish (mistakes, missed tactics, endgames, clock, openings, practice plan, puzzles from your games), and exports decks the web app can import.

## Web app features

**Today** – daily practice queue (reviews due plus new moves), daily goal ring, streak, practice calendar, opening of the day, daily "name that opening" quiz, puzzles due.

**Courses** – 14 built-in courses (110 lines, 627 moves to learn, 208 explanations): Italian, London, Queen's Gambit, Caro-Kann, Sicilian, French, 1...e5, King's Indian and more, plus gambit, trap and gambit-refutation packs. Study a line move by move with comments, drill the whole line against the computer, search and filter, add courses to daily practice.

**Practice** – SM-2 spaced repetition with relearning: new moves are shown with an arrow first, then quizzed; hints, show answer, auto-next, and an AI coach explanation when run inside Claude.

**Getting started** – a four-step checklist on Today (get games, analyse them, pick openings, solve puzzles), keyboard shortcuts on `?`.

**Games**
- Get my games: type a Chess.com or Lichess username and download the last 100, 300 or 1000 games. If the site refuses a direct download, one-click download links appear instead.
- Your opening explorer: every position from your own games, move by move, with how often you reached it and how you scored.
- All your games: search, filter by result, colour and "not analysed yet", and open or review any game.
- Or drop PGN/JSON files, or paste PGN.
- Results by colour and time control, score against rating expectation, style profile (archetype, attack and solidity), your openings as White and as Black against 1.e4 and 1.d4, opponent replies that hurt you, built-in courses that match your games.
- Build a "My repertoire" course from your most-played lines; import Chess Scout decks and opening leaks.

**Review** (Stockfish 10 in the browser, up to three engines at once; Fast, Standard or Deep)
- Every move labelled brilliant, great, best, excellent, good, book, inaccuracy, mistake, miss, blunder or forced, with a plain-English reason (hung piece, allowed mate, what the best move would have won).
- Accuracy per player (Lichess method) and by game phase, evaluation bar, evaluation graph with hover and click, key-moment chips, move list with icons, clock times.
- Best-move arrows, "Show best move", "Retry this move" (the engine judges your try), AI coach, analyse deeper.
- Game report like Chess.com's: coach summary, accuracy per player, move-label table, how each phase went, key moments, then "Start review" to step through the game or jump between key moves.
- Analyse all: one click reviews every imported game in the background while you do something else; progress and time left show in the header on every page and in the tab title, it resumes after a reload, can be paused, and sends a browser notification when done.
- Insights across all reviewed games: accuracy by colour, time control, phase and opening, and what goes wrong most; accuracy-over-time graph; key moments across games; list of reviewed games.

**Puzzles**
- Rated puzzles from the Lichess puzzle database (public domain), fetched live, near your rating and mixed with wins you missed in your own games; puzzle rating with weekly change and history graph.
- Puzzle Rush: 3 minutes, 5 minutes or Survival, three strikes, puzzles getting harder as you go; from all puzzles, your weak themes or one theme; best scores and recent runs.
- Themes: all Lichess themes (fork, pin, skewer, mates, endgames…) with your first-try success for each, practised as rated puzzles or as a rush.

**Puzzles from your own games**
- Blunder check: find a safe move where you blundered (the engine accepts any good move).
- Missed wins: find the win you missed, up to three moves deep with the opponent replying.
- Hall of fame: guess your own brilliant and great moves again, watch the game continue, or replay it in the review.
- Eleven themes (hanging pieces, ignored threats, mate threats, forks, missed mates, free material and more) with first-try success bars, trends and a Train button each.
- Puzzle rating with a history graph, spaced repetition per puzzle, daily sets, hints, solutions; puzzles from Fast scans are double-checked first.

**Analysis** – a free board like Chess.com's: move pieces for either side, step back and branch, take back, flip, opening name, Stockfish evaluation with its two best lines and a best-move arrow, copy PGN or FEN, load a FEN or PGN. **Play the computer** at levels 1–10 as White, Black or random, resign or take back, then review the game in one click.

**Board** – every board is usable: practise and solve on the practice and puzzle boards, play the next move of a course line yourself or wander off and explore, try your own ideas on the review board with the engine's verdict; drag, click or keyboard moves, legal-move dots, a frame on the square you're dragging over, promotion picker, sliding pieces, right-click square marks and arrows, three board themes, optional coordinates, light and dark mode, phone layout.
- Classic SVG pieces (the cburnett set used on Lichess).
- Boards size themselves to the window, so the whole board is always on screen, and every square is the same whole number of pixels.
- Back and forward buttons (and the left/right arrow keys) on puzzle and practice boards: look at the position before your opponent's last move, step through a solved puzzle, or replay the opening line so far. Each puzzle starts by playing in the opponent's last move.
- Wooden move, capture, castling and check sounds and soft chimes for right and wrong answers, all synthesised in the browser (no sound files), with a volume setting.

**Progress and settings** – learned vs in-progress moves, 30-day activity chart, 7-day review forecast, course progress, toughest moves with a practice button; daily goal, new moves per day, auto-next, sounds, board theme, backup and restore, erase.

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

`python/scoutv8.py` is a single file with no dependencies beyond the standard library. It runs in a terminal or in Spyder (press F5 for the menu).

```bash
cd python
python scoutv8.py              # menu
python scoutv8.py profile anshulyadav10 --site chesscom
python scoutv8.py analyse anshulyadav10 --last 100     # Stockfish checks every move
python scoutv8.py puzzles                              # train the puzzles made from your games
python scoutv8.py export yourname   # JSON the web app imports on "My games"
```

### Full game analysis (menu option 2)

Chess Scout asks how many of your recent games to check, and whether to take the last N of any kind, the last N of each time control, or one time control only. Stockfish then checks every move you played. Games analysed before are remembered, so a second run only checks new games, and Ctrl+C stops at any time without losing finished games. The report is printed and saved as an HTML file, split into bullet, blitz, rapid, classical, daily and all games together:

- **Summary:** score, accuracy (Lichess formula), blunders, mistakes and missed wins per game, how many winning positions you won, and the move where your first mistake usually comes.
- **Phases:** accuracy and mistakes per 10 moves in the opening, middlegame and endgame.
- **Tactics you missed:** forks, pins, skewers, discovered attacks, free pieces, removing the defender, quiet moves, back-rank and smothered mates, mates in N. Each idea has a count per time control, examples from your games and the matching Lichess puzzle theme.
- **How your mistakes happen:** hanging pieces, ignored threats, allowed mates, walking into forks or pins, and positional slips. It also shows how many of them came when you were low on time.
- **Endgames:** each kind you reached (pawn, rook, bishop, knight, bishop against knight, rook + minor, queen), with your score, how often you won the winning ones and saved the losing ones, and your mistakes per 10 moves. The weak ones come with study tips and links.
- **Clock:** seconds per move by phase, how often you get low, how much more you blunder when you do, instant blunders, and games lost on time in good positions.
- **Converting and defending:** the share of winning positions you won and losing ones you saved, and the biggest chances that got away.
- **Openings:** your winning chances after the opening, opening accuracy, the openings to study first, and opening mistakes you repeat (same position, same move), with the better move.
- **More patterns:** accuracy by colour and by opponent strength, against Chess.com's own review, by month, and your best games.
- **Practice plan:** a short ordered to-do list built from all of the above.

Every missed tactic and every blunder where a safe move existed becomes a **puzzle from your own games**. Train them with spaced repetition in the terminal (menu option 3, `python scoutv8.py puzzles`), or save them as a PGN file and import it into a Lichess Study, where each puzzle becomes a chapter.

**Stockfish** is free. If it isn't on your computer, Chess Scout offers to download the latest official build from GitHub for you. It picks the fastest version your processor can run, and you can also set the path yourself in Settings. Without Stockfish a small built-in checker is used: it is slow (about 10-20 seconds a game) and only finds short tactics. On a 4-core laptop, Standard depth checks roughly 100 games in 4-6 minutes.

### Lichess token

The Lichess opening explorer needs a personal Lichess token: set the `LICHESS_TOKEN` environment variable or run `python scoutv8.py token`. The token is saved in your home folder (`~/.chess_scout/`), never in this repository.

### Building and testing

`scoutv8.py` is generated from `python/parts/` with `python build.py`. Edit the parts, rebuild, and run the tests from inside `python/`:

```bash
cd python && for t in tests/t_*.py; do python "$t"; done
```

The game-analysis tests use a real Stockfish when they find one (set `STOCKFISH_PATH` to point at it); otherwise they use the built-in checker. `tests/sf_games.json` holds 40 human-like test games (low-skill Stockfish against itself, made with `tests/make_sf_games.py`).

## Tests

```bash
npm install          # only needed for the review test (installs stockfish 10.0.2)
npm test             # course validation + famous-move labels with the real engine
```

## Credits

- [Stockfish](https://github.com/official-stockfish/Stockfish) and [Stockfish.js](https://github.com/nmrugg/stockfish.js): GPLv3, loaded from a CDN at run time.
- Opening names are a subset of the [Lichess chess-openings](https://github.com/lichess-org/chess-openings) list (CC0).
- Accuracy and win% formulas follow [Lichess](https://lichess.org/page/accuracy).
- Chess pieces: the cburnett set by Colin M.L. Burnett, taken from [Lichess chessground](https://github.com/lichess-org/chessground) 10.5.0 (GPL-3.0-or-later), embedded in `docs/index.html`.

## License

GPL-3.0, see [LICENSE](LICENSE). Puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (public domain) through the Lichess API.
