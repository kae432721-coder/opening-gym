# Opening Gym

Learn chess openings with spaced repetition, review your games the way Chess.com does, and train on puzzles made from your own mistakes.

**Live app:** <https://kae432721-coder.github.io/opening-gym/> (GitHub Pages, served from `docs/`)

Two parts:

- **`docs/`** – the Opening Gym web app (plain HTML and JavaScript, no build step). It lives in `docs/` so GitHub Pages can serve it straight from the `main` branch.
- **`python/`** – Chess Scout (`scoutv8.py`), a command-line companion that studies Chess.com and Lichess profiles, checks every move of your games with Stockfish (mistakes, missed tactics, endgames, clock, openings, practice plan, puzzles from your games), and exports decks the web app can import.

## Web app: six places, nothing hidden

The top bar has six sections and a settings gear. Every feature lives in exactly one of them, and Home lists them all, so you never have to hunt.

| Section | What's there |
|---|---|
| **Home** | A short intro with the one thing to do next, then "How it works": the app in five steps (learn openings, bring your games, train on your mistakes, scout an opponent, explore any position), each ticked off as you do it and hideable. Below: today's to-do list (opening practice, games to analyse, puzzles from your games, a recommended opening, the daily quiz), your progress and practice calendar. |
| **Openings** | Search any opening, your daily practice, courses recommended for you, all courses, opening of the day, "Name that opening" quiz. A second tab, **Gambits**, has its own page (below). |
| **My games** | Get your games by username, analyse them with Stockfish, then six tabs: Overview, Games, Best games, Patterns, Mistakes, Opening tree. |
| **Opponents** | Scout a player before you play them: their openings, habits and mistakes, a plan to beat them, a prep course and a one-page prep sheet. |
| **Puzzles** | Rated Lichess puzzles by theme, Puzzle Rush, puzzles from your own games. |
| **Analysis** | Free board with engine help, play Stockfish at 10 levels, load FEN or PGN. |
| **Settings** (gear) | Colour theme (nine handpicked gradients: Forest, Ocean, Lagoon, Royal, Aurora, Berry, Sunset, Walnut, Graphite), light, dark or match-your-device mode, and a Motion switch; daily goal, board and sound, engine help per board, Lichess connection, backup and restore. |

### Gambits

The Gambits tab (next to Openings) covers 20 gambits: King's, Evans, Danish, Scotch, Göring, Vienna, Smith-Morra, Blackmar-Diemer, Staunton and Halloween for White; Stafford, Latvian, Elephant, Englund, Budapest, Albin, Benko, Marshall, Schliemann and Traxler for Black.

- **How each scores by rating.** A table with a row per gambit and a column per Chess.com rating band (blitz or rapid). Each cell is the gambit side's score in Lichess games at that level, and how many points per 100 games it scores better (blue) or worse (red) than the other moves from the same position. The data comes from the Lichess opening explorer (connect Lichess in Settings; one request per gambit and band, saved for a week). Lichess bands are shown as Chess.com ratings with the same conversion the app uses elsewhere, so the columns are approximate. Your column is marked, and "Best at your rating" lists the three gambits per colour that beat the alternatives by the most there.
- **Soundness.** Each gambit shows Stockfish 18's verdict at depth 22 just after the gambit move, from the gambit side's view: Sound (better than −0.35), Playable (to −0.75), Risky (to −1.25) or Unsound.
- **Courses.** Every gambit is also a course with 2 to 5 lines (the main ways to accept it, decline it and the traps), with short notes, and works like any other course: add it to daily practice and the moves come back just before you'd forget them. Every line was checked for legal moves and one answer per position, and every move of the gambit side was checked with Stockfish 18 (the gambit moves themselves cost something by design, and one Stafford trap line keeps 5...Ne4, noted in the course, because it sets the trap).

### Openings

- **Search builds courses.** Type any opening ("Vienna", "Caro-Kann Advance", "Stafford") or the moves ("e4 e5 f4"). Ready-made courses come first. If there isn't one, one click (or Enter) builds a course from the [Lichess opening database](https://github.com/lichess-org/chess-openings) (CC0, about 3,900 named lines, loaded once from jsDelivr and cached for 45 days): one move for you in every position and the opponent's main replies, as named theory. Named lines often stop before your answer, so each line is then finished in the background for a few more moves: with the move most played on Lichess at club level (1600-2500, blitz to classical) when Lichess is connected, otherwise with Stockfish's choice. A Defence is built for Black, a named gambit or attack for whoever plays it, anything else for the side that makes the opening's last move; a link builds it from the other side ("play against it"). Where a hand-written course covers the same position, its move is used.
- **Recommended for you, built automatically.** After you get your games, courses appear here on their own, at most eight:
  - your own repertoire from your most-played lines;
  - your most common opening as White, as Black against 1.e4 and against 1.d4;
  - openings where you score well below what your rating predicts;
  - the opponent replies that cost you the most points.
  
  Each card says why it's there. A ready-made course is used when one is mostly about that opening; otherwise a database course is built. Recommendations you never add to practice are tidied away when they're refreshed.
- **Rating-based picks.** Connect Lichess in Settings and the app asks the Lichess opening explorer how each choice scores at your rating (the same decision points as Chess Scout's menu 5: your first move, what to play after 1.e4 e5, against the Sicilian, the French, the London and so on). Your level is your latest rating in the time control you play most; Chess.com ratings are converted to Lichess ones ($0.65r + 770$ for blitz, $0.55r + 990$ for rapid, $0.60r + 880$ for daily). For each decision the top option is recommended (up to four) when it scores at least 1 point per 100 games better than an average game from the same position at your level, over 150+ games. A table under the cards shows every option's games, score and verdict. Without games, type your rating instead.
- **Courses and practice.** 14 built-in courses (110 lines, 627 moves to learn, 208 explanations) plus every course built for you. Study a line move by move, play it on the board yourself or wander off and explore, drill a whole line, add courses to daily practice. Practice uses SM-2 spaced repetition: new moves are shown with an arrow first, then quizzed; hints, show answer, auto-next, and an AI coach explanation when run inside Claude.

### My games

- **Get your games**: type a Chess.com or Lichess username and download the last 100, 300 or 1000 games. If the site refuses a direct download, one-click download links appear instead. Other ways (drop PGN or Chess Scout JSON files, paste PGN, review a single game) sit behind one "Other ways" link. New games join the ones already kept for the same username, and a game imported twice is only counted once.
- **One analysis strip**: choose all games or the latest 5 to 50, Fast, Standard or Deep, and press Analyse. It runs in the background on every page, shows progress in the header and the tab title, resumes after a reload, can be paused, and notifies you when done.
- **Overview**: accuracy insights (by colour, time control, phase, opening, what goes wrong most), accuracy over time, results by colour and time control against rating expectation, your style, your openings, opponent replies that hurt you, and a link to the openings built for you.
- **Games**: every game with search and filters; open or review any of them. Reviews of pasted games or analysis-board games are listed too.
- **Best games**: your immortal games. Your analysed wins, ranked by how well you played them: your accuracy (and a little of your opponent's), brilliant and great moves, a game with no mistakes, beating a higher-rated player, coming back from a lost position and finishing with mate, minus points for each blunder, mistake and miss. Each card shows the key moment on a small board, with buttons to replay it, open the review, copy the PGN or open the game on Chess.com or Lichess. Wins under 10 moves need a brilliant move to count, and wins on time from a lost position don't count.
- **Patterns**: when you play best, kept to one screen. Every number says what it is: **score** is points per 100 games (win 1, draw ½, loss 0), **won** is the share of games you won, and "points below your usual" is the gap between two scores (34% against a usual 44% is 10 points below). Each group shows both its score and its win rate. Four tiles (best time of day, best day, your score right after a loss, games per session), up to four findings that clearly stand out from your usual score (15+ games, 6+ points and about two standard errors, so noise stays out), then one chart at a time: by the hour you start (in your own time zone), day of the week, game in a session (a run of games with breaks of 30 minutes or less, measured from when the previous game ended: its end time, or the clock time both players used), after your last game (win, draw, loss, streaks), opponent's rating (with what the ratings predicted), game length, and your rating over time. Each chart names its best and worst group only when they differ by 8+ points; below-usual rows are tinted. Filter by time control; all the numbers, including how your wins and losses end, are in tables underneath.
- **Mistakes**: your key moments across all games (blunders, mistakes, misses, great and brilliant moves), where in the game they happen, time trouble, and a button to practise them as puzzles.
- **Opening tree**: every position from your games, move by move, with how often you got there and how you scored.
- **Game review** (Stockfish 18 in the browser, Stockfish 10 on older browsers, up to three engines at once): every move labelled brilliant, great, best, excellent, good, book, inaccuracy, mistake, miss, blunder or forced, with a plain-English reason; accuracy per player and per phase; evaluation graph; a Chess.com-style report; best-move arrows, "Show best move", "Retry this move", AI coach, analyse deeper.

### Opponents

Type the Chess.com or Lichess username of someone you'll play (a club rival, a friend, your next tournament opponent) and their last 100, 200 or 500 public games are downloaded and studied in your browser. Stockfish then checks their last 20 games in the background; **Go deeper** checks all of them. If the site refuses a direct download, one-click links appear and you choose the file instead. Every scouted player is kept in a list; **Update games** downloads their latest games, and a time-control switch (All, Blitz, Rapid, ...) re-reads everything for that speed.

- **Game plan**: up to six tips in plain words, strongest evidence first, each with the numbers behind it: which first move to play against them as White, how to answer their favourite first move as Black, lines where their score drops (with how often they actually go into them), and tips from their habits (long or short games, endgames, queen trades, the clock, castling, how they do after a loss) and from Stockfish (the part of the game where they play worst, the mistakes they make most, how often they convert a winning position). Tips need enough games behind them; with under 30 games the plan says so. Next to it: what they do well and where they struggle.
- **Openings**: their first moves and openings with each colour (how often, their score, how often they won), what they answer to each first move, the lines that hurt them and their best weapons, and an explorer of every position from their games. "Show on the board" on any tip opens it there.
- **Habits**: score by game length, with queens traded early or kept, with and without an endgame, against stronger and weaker players, short of time or not, how their wins and losses end, castling, the game after a win or a loss, and the time of day (in your time zone).
- **Mistakes** (after Stockfish): accuracy, blunders per game, accuracy by part of the game, the kind of mistakes they make with how to use each one, and their worst moves, each opening on the analysis board.
- **You vs them**: games between you two (with Review), how your usual openings meet theirs, and a side-by-side table (rating, score with each colour, short and long games, losses on time, accuracy) with who has the edge.
- **Prep course**: one per colour, built from the lines they really play. Your moves follow the game plan first, then the moves you already play, then the moves they score worst against; it is trained like any course.
- **Notes and prep sheet**: your own notes, and one printable page with the plan, their openings for each colour, strengths and weak spots (or copy it as text).



Small "Engine" buttons sit beside the analysis board, the game review and the course boards: **Eval bar**, **Best lines** (Stockfish's top three with a green arrow) and **Threats** (what the opponent would play if it were their move again; a real threat gets a red arrow and is named, for example "White wants Qxf7#"). Defaults: on in Analysis (bar and lines), the bar only in game review, off in courses so they don't give the answers away. Settings has the same switches in one table. The engine never shows during practice, unsolved puzzles or a game against the computer.

### Puzzles

- Rated puzzles from the Lichess puzzle database (public domain), near your rating and mixed with wins you missed in your own games; puzzle rating with weekly change and history graph.
- Puzzle Rush: 3 minutes, 5 minutes or Survival; from all puzzles, your weak themes or one theme.
- Themes: all Lichess themes with your first-try success for each.
- From your own games: blunder checks, missed wins (up to three moves deep), and your own brilliant and great moves to find again; spaced repetition per puzzle.

### Analysis

Move pieces for either side, step back and branch, take back, flip, opening name, engine help, copy PGN or FEN, load a FEN or PGN. **Play the computer** at levels 1-10 as White, Black or random, resign or take back, then review the game in one click.

### Look and motion

Calm, document-like pages: Inter type, warm off-white surfaces with 1px hairline borders, 8px buttons and inputs, 12px cards, quiet shadows and tabular numbers. Dark mode has its own warm greys (no pure black, off-white text) rather than an inverted light theme, and every theme tints the neutrals faintly toward its colour; text contrast is checked for each theme in both modes. Motion is subtle: numbers count up when they change, cards glow softly under the mouse, sections fade in when you switch screens, and a correct move sends a small spark from its square. It all switches off with **Settings → Look → Motion**, or automatically when your device asks for reduced motion. The effects follow ideas from React Bits (CountUp, SpotlightCard, AnimatedContent, ClickSpark) and the interface details collected on interfaces.dev, written from scratch in plain CSS and JavaScript.

### Boards

Drag, click or keyboard moves, legal-move dots, promotion picker, sliding pieces, right-click marks and arrows, three board themes, optional coordinates, light and dark mode, phone layout. Classic SVG pieces (the cburnett set used on Lichess). Boards size themselves so the whole board is always on screen with equal squares. Back and forward buttons and arrow keys on every board. Move, capture, castling and check sounds synthesised in the browser, with a volume setting. Keyboard shortcuts on `?`.

### Your data and the Lichess connection

Progress is saved in the browser (localStorage, plus IndexedDB for game reviews, scouted players' games and caches). When the page runs as a Claude artifact it also syncs to the viewer's Claude account and offers an AI coach; on GitHub Pages those are hidden, and backups download as a JSON file from Settings.

The Lichess opening explorer needs a Lichess login. **Connect Lichess** in Settings uses Lichess's OAuth with PKCE (no app registration, no scopes, nothing is posted to your account); you can also paste a personal token made at lichess.org/account/oauth/token with no permissions ticked. The token stays in this browser only and is never part of backups; **Disconnect** deletes it and revokes it at Lichess. Explorer answers are cached for 7 days.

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

- **Engine.** [Stockfish.js](https://github.com/nmrugg/stockfish.js) 18 ("lite" NNUE build, WebAssembly, one thread per worker) runs in up to three web workers; browsers without WebAssembly fall back to Stockfish.js 10 (pure JavaScript). Stockfish 18 is loaded at run time from unpkg (jsDelivr refuses that package because it is over 150 MB), Stockfish 10 from jsDelivr with unpkg as a fallback; neither is bundled in this repository. Each review records which engine checked it.
- **Scoring each move.** Each position gets a two-line search. The move actually played is scored in the same search, or in a focused search of its own, so the two scores are comparable.
- **Second look.** A search at the first-pass depth can miss a sacrifice that works, or one that fails (in the Opera Game, depth 13 misses 16. Qb8+ Nxb8 17. Rd8# and calls 15. Bxd7+ a blunder). So every move the first pass labels inaccuracy or worse, brilliant or great, and the reply to each, is searched again deeper (depth 16 at Standard, 14 at Fast, 22 at Deep), as is any move whose score disagrees with the next position's. When many games are analysed in a row, only the mistakes, misses, blunders and brilliant or great moves get this look. The board's engine help keeps deepening (up to depth 24) while a position stays on screen, and the puzzle and retry judge searches as deep as the second look.
- **Winning chances.** Win% from the side to move uses the Lichess formula $W = 50 + 50\left(\frac{2}{1+e^{-0.00368208\,cp}}-1\right)$.
- **Accuracy.** Per-move accuracy is $103.1668\,e^{-0.04354\,\Delta W} - 3.1669$, where $\Delta W$ is the drop in winning chances. Game accuracy is the Lichess blend of a volatility-weighted mean and a harmonic mean.
- **Labels from the drop in winning chances.** Good below 5, inaccuracy from 5, mistake from 10, blunder from 20.
- **Material still counts when you're far ahead.** Win chances hardly move once a game is won: giving the queen away at +18 still leaves about 99%, so the drop alone would call it "good". A move is therefore also checked against what it really gives away: if the engine scores it 2.5+ pawns worse than the best move and the line after it ends 2.5+ pawns down compared with the best line (exchanges finished), it is a mistake, and a blunder from 4.5 (a rook or the queen). This only applies once the game is decided (winning chances above 85% or below 15%), where the drop in chances can't show it; in balanced positions the chances already do. Letting a forced mate in 4 or fewer slip is a miss. The explanation says you are still winning. Chess Scout uses the same rule.
- **Forced mates (the Lichess rule).** Walking into a forced mate is judged on how lost you already were: an inaccuracy below -10, a mistake below -7, otherwise a blunder. Letting your own forced mate go is a mistake if +7 to +10 is left and a blunder below that; a long mate let go with more than +10 left is not flagged, because at these depths the engine often just doesn't see the other mates.
- **Brilliant.** A sound sacrifice of 2+ pawns' worth of material, made when you were not already winning anyway (mating sacrifices always count). A piece that an equally good alternative loses as well was lost anyway, so leaving it is not a sacrifice.
- **Great.** Every other move would drop your winning chances by 15+.
- **Miss.** The opponent's last move was a mistake and your move gave that chance back.
- Chess.com's exact rules are not public, so labels will sometimes differ from theirs.

Rough speed with Stockfish 10 on a 2-core test machine with one engine, before the second look was added (Stockfish 18 is several times faster; with the second look, a 65-move game takes about 10-20 s at Standard with Stockfish 18, depending on how many key moves it has):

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

- [Stockfish](https://github.com/official-stockfish/Stockfish) and [Stockfish.js](https://github.com/nmrugg/stockfish.js) (versions 18 and 10): GPLv3, loaded from a CDN at run time.
- Opening names and database courses come from the [Lichess chess-openings](https://github.com/lichess-org/chess-openings) list (CC0), loaded from jsDelivr at run time; `docs/names.js` keeps a small subset for offline use.
- Rating-based recommendations use the [Lichess opening explorer](https://lichess.org/api#tag/Opening-Explorer) (needs a Lichess login).
- Accuracy and win% formulas follow [Lichess](https://lichess.org/page/accuracy).
- Chess pieces: the cburnett set by Colin M.L. Burnett, taken from [Lichess chessground](https://github.com/lichess-org/chessground) 10.5.0 (GPL-3.0-or-later), embedded in `docs/index.html`.

## License

GPL-3.0, see [LICENSE](LICENSE). Puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (public domain) through the Lichess API.
