/* Opening Gym gambits. Each gambit has its key position (moves up to and including the gambit move),
   the idea in a sentence or two, and course lines in PGN movetext; {text} explains the move before it.
   ev: Stockfish 18 evaluation (centipawns, White's view) of the position after the gambit move. */
(function (root) {
  "use strict";
  const GAMBITS = [
    /* ---------------------------------------------------------------- White */
    {
      id: "kings", name: "King's Gambit", side: "w", moves: "e4 e5 f4", level: "Intermediate", family: "1.e4 e5",
      idea: "2.f4 offers the f-pawn to open the f-file and build a big centre with d4. The most romantic gambit of all: Black has to defend accurately from move two.",
      lines: [
        { name: "Kieseritzky: 3...g5 4.h4", pgn: "1. e4 e5 2. f4 {Offer the f-pawn: if Black takes, you get the centre and the f-file.} exf4 3. Nf3 {Stops ...Qh4+ and prepares d4.} g5 {Black tries to keep the extra pawn.} 4. h4 {Hit the g5 pawn before Black's pawns settle.} g4 5. Ne5 {The Kieseritzky: the knight is strong in the centre.} Nf6 6. d4 d6 7. Nd3 Nxe4 8. Bxf4 {The pawn is back, with open lines and quick development.}" },
        { name: "Modern Defence: 3...d5", pgn: "1. e4 e5 2. f4 exf4 3. Nf3 d5 {Black gives the pawn back at once to free the game.} 4. exd5 Nf6 5. c4 {Hold on to the d5 pawn for now.} c6 6. d4 Bb4+ 7. Nc3 cxd5 8. Bxf4 {The f4 pawn falls and you keep a good centre.}" },
        { name: "Fischer Defence: 3...d6", pgn: "1. e4 e5 2. f4 exf4 3. Nf3 d6 {Fischer's choice: it stops Ne5.} 4. d4 g5 5. h4 g4 6. Ng1 {The odd-looking retreat is best: the knight comes back via e2 and f4 falls.}" },
        { name: "Declined: 2...Bc5", pgn: "1. e4 e5 2. f4 Bc5 {Black refuses the pawn and stops you castling short.} 3. Nf3 d6 4. c3 {Prepare d4 to kick the bishop.} Nf6 5. fxe5 dxe5 6. d4 exd4 7. cxd4 Bb4+ 8. Bd2 Bxd2+ 9. Nbxd2 {A big pawn centre for you.}" },
        { name: "Falkbeer: 2...d5", pgn: "1. e4 e5 2. f4 d5 {The Falkbeer Countergambit: Black hits back in the centre.} 3. exd5 exf4 4. Nf3 Nf6 5. c4 {The same position as the Modern Defence.}" }
      ]
    },
    {
      id: "evans", name: "Evans Gambit", side: "w", moves: "e4 e5 Nf3 Nc6 Bc4 Bc5 b4", level: "Intermediate", family: "Italian Game",
      idea: "4.b4 gives a wing pawn to gain time: c3 and d4 follow with tempo on the bishop, and your pieces fly at f7. Kasparov revived it at the top level.",
      lines: [
        { name: "Accepted: 5...Ba5", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 {Give the b-pawn: c3 and d4 then come with tempo.} Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O {Development first; the pawns can wait.} Nge7 8. cxd4 d5 9. exd5 Nxd5 10. Ba3 {The bishop stops Black castling.}" },
        { name: "Accepted: 5...Be7", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Be7 {The solid retreat.} 6. d4 Na5 7. Be2 exd4 8. Qxd4 Nf6 9. e5 Nc6 10. Qh4 Nd5 11. Qg3 {Black's king has no easy home.}" },
        { name: "Accepted: 5...Bc5", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Bc5 6. d4 exd4 7. O-O d6 8. cxd4 Bb6 9. Nc3 {The classic attacking set-up: pieces out, d5 and e5 breaks to come.}" },
        { name: "Greedy: 7...dxc3", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O dxc3 {A second pawn: very risky.} 8. Qb3 {f7 is the target.} Qf6 9. e5 Qg6 10. Nxc3 {Every piece joins in while Black's king is stuck.}" },
        { name: "Declined: 4...Bb6", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bb6 {Black keeps it simple.} 5. a4 {Gain queenside space with tempo.} a6 6. Nc3 Nf6 7. Nd5 {Trade into a comfortable position.}" }
      ]
    },
    {
      id: "danish", name: "Danish Gambit", side: "w", moves: "e4 e5 d4 exd4 c3", level: "Beginner", family: "Centre Game",
      idea: "Two pawns for two raking bishops: after 3.c3 dxc3 4.Bc4 cxb2 5.Bxb2 every white piece aims at Black's king. Deadly at club level, but ...d5 at the right moment defuses it.",
      lines: [
        { name: "Fully accepted: 5...d5", pgn: "1. e4 e5 2. d4 exd4 3. c3 {Offer a second pawn.} dxc3 4. Bc4 cxb2 5. Bxb2 {Two pawns down, but both bishops aim at Black's king.} d5 {Black's best: give a pawn back.} 6. Bxd5 Nf6 7. Bxf7+ Kxf7 8. Qxd8 Bb4+ 9. Qd2 Bxd2+ 10. Nxd2 {An equal endgame: no longer a gambit, but safe.}" },
        { name: "Accepted: 5...Bb4+", pgn: "1. e4 e5 2. d4 exd4 3. c3 dxc3 4. Bc4 cxb2 5. Bxb2 Bb4+ 6. Nc3 Nf6 7. Ne2 {Keep developing: castle next, then e5 or Qb3 against f7.}" },
        { name: "Declined: 3...d5", pgn: "1. e4 e5 2. d4 exd4 3. c3 d5 {The safest answer.} 4. exd5 Qxd5 5. cxd4 Nc6 6. Nf3 Bg4 7. Be2 Bb4+ 8. Nc3 {An isolated d-pawn, but free development.}" },
        { name: "Declined: 3...Nf6", pgn: "1. e4 e5 2. d4 exd4 3. c3 Nf6 4. e5 Nd5 5. cxd4 {A big centre for nothing.}" }
      ]
    },
    {
      id: "scotchg", name: "Scotch Gambit", side: "w", moves: "e4 e5 Nf3 Nc6 d4 exd4 Bc4", level: "Intermediate", family: "Scotch Game",
      idea: "4.Bc4 develops instead of taking back on d4. Black can grab more, but the open e-file and the bishop on c4 make it dangerous; often you just win the pawn back with active pieces.",
      lines: [
        { name: "4...Nf6 5.e5", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4 {Develop instead of taking back.} Nf6 5. e5 {Kick the knight.} d5 6. Bb5 Ne4 7. Nxd4 Bd7 8. Bxc6 bxc6 9. O-O {The pawn is back and you lead in development.}" },
        { name: "4...Bc5 5.c3", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4 Bc5 5. c3 {Now a real gambit.} Nf6 6. e5 d5 7. Bb5 Ne4 8. cxd4 Bb4+ 9. Bd2 Nxd2 10. Nbxd2 O-O 11. O-O {A strong centre and easy play.}" },
        { name: "Trap: 5...dxc3?", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4 Bc5 5. c3 dxc3 {Greedy.} 6. Bxf7+ {The bishop check wins material back with interest.} Kxf7 7. Qd5+ Kf8 8. Qxc5+ d6 9. Qxc3 {Black has lost the right to castle and the extra pawn.}" },
        { name: "4...Be7", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4 Be7 {Passive.} 5. Nxd4 {Just take back: an easy game for you.} Nf6 6. Nc3 O-O 7. O-O" }
      ]
    },
    {
      id: "goring", name: "Göring Gambit", side: "w", moves: "e4 e5 Nf3 Nc6 d4 exd4 c3", level: "Intermediate", family: "Scotch Game",
      idea: "The Scotch with 4.c3: like the Danish, but with Nf3 already out. Taking twice hands you a big lead in development; declining with ...d5 or ...Nf6 is safer.",
      lines: [
        { name: "Accepted: 4...dxc3", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. c3 {Offer the c-pawn.} dxc3 5. Nxc3 Bb4 6. Bc4 d6 7. O-O Bxc3 8. bxc3 {Two bishops and open lines for the pawn.}" },
        { name: "Declined: 4...d5", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. c3 d5 5. exd5 Qxd5 6. cxd4 Bg4 7. Be2 Bb4+ 8. Nc3 {Develop with tempo on the queen.}" },
        { name: "Declined: 4...Nf6", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. c3 Nf6 5. e5 Nd5 6. cxd4 d6 7. Bc4 Nb6 8. Bb5 {A strong centre and pressure on c6.}" }
      ]
    },
    {
      id: "vienna", name: "Vienna Gambit", side: "w", moves: "e4 e5 Nc3 Nf6 f4", level: "Intermediate", family: "Vienna Game",
      idea: "A King's Gambit with Nc3 already out: 3.f4 opens the f-file with the e5 pawn as a battering ram. Sound and easier to play than the King's Gambit.",
      lines: [
        { name: "3...d5 4.fxe5", pgn: "1. e4 e5 2. Nc3 Nf6 3. f4 {Hit e5 and open the f-file.} d5 {Black's best: strike in the centre.} 4. fxe5 Nxe4 5. Nf3 Be7 6. d4 O-O 7. Bd3 f5 8. exf6 Bxf6 9. O-O {Open f-file and a firm centre.}" },
        { name: "3...exf4 4.e5", pgn: "1. e4 e5 2. Nc3 Nf6 3. f4 exf4 4. e5 {Chase the knight home.} Ng8 5. Nf3 d6 6. d4 dxe5 7. Bb5+ {Check first, then the bishop goes to c4.} c6 8. Bc4 exd4 9. O-O {Two pawns for quick development and the f-file aimed at f7.}" },
        { name: "3...d6", pgn: "1. e4 e5 2. Nc3 Nf6 3. f4 d6 {Solid.} 4. Nf3 Nc6 5. Bb5 Bd7 6. d3 {Pressure on e5 and an easy game.}" }
      ]
    },
    {
      id: "morra", name: "Smith-Morra Gambit", side: "w", moves: "e4 c5 d4 cxd4 c3", level: "Intermediate", family: "Sicilian Defence",
      idea: "The anti-Sicilian gambit: one pawn buys a big lead in development and the open c- and d-files. Many Sicilian players don't know it well.",
      lines: [
        { name: "Classical: 4...Nc6 and ...e6", pgn: "1. e4 c5 2. d4 cxd4 3. c3 {Give a pawn for fast development.} dxc3 4. Nxc3 Nc6 5. Nf3 d6 6. Bc4 e6 7. O-O Nf6 8. Qe2 Be7 9. Rd1 {Rooks to the open files.} e5 10. h3 {Stop ...Bg4, which would pin the f3 knight.}" },
        { name: "Trap: 6...Nf6?", pgn: "1. e4 c5 2. d4 cxd4 3. c3 dxc3 4. Nxc3 Nc6 5. Nf3 d6 6. Bc4 Nf6 {Natural, but it loses material.} 7. e5 {Punish the early knight.} dxe5 8. Qxd8+ Nxd8 9. Nb5 {Threat: Nc7+, forking king and rook.}" },
        { name: "4...e6 and ...a6", pgn: "1. e4 c5 2. d4 cxd4 3. c3 dxc3 4. Nxc3 e6 5. Nf3 a6 6. Bc4 b5 7. Bb3 Bb7 8. O-O {Watch for Nd5 and e5 ideas.}" },
        { name: "Declined: 3...Nf6", pgn: "1. e4 c5 2. d4 cxd4 3. c3 Nf6 4. e5 Nd5 5. cxd4 d6 6. Nf3 Nc6 7. Bc4 {A good version of the Alapin.}" },
        { name: "Declined: 3...d5", pgn: "1. e4 c5 2. d4 cxd4 3. c3 d5 4. exd5 Qxd5 5. cxd4 Nc6 6. Nf3 {An isolated d-pawn with free development.}" }
      ]
    },
    {
      id: "bdg", name: "Blackmar-Diemer Gambit", side: "w", moves: "d4 d5 e4", level: "Intermediate", family: "1.d4 d5",
      idea: "1.d4 d5 2.e4 and 4.f3: a pawn for a quick attack on the f-file and against Black's kingside. Club players love it; the theory is mostly about where your pieces go.",
      lines: [
        { name: "Teichmann: 5...Bg4", pgn: "1. d4 d5 2. e4 {Offer the e-pawn.} dxe4 3. Nc3 Nf6 4. f3 exf3 5. Nxf3 {A lead in development and the open f-file.} Bg4 6. h3 Bxf3 7. Qxf3 c6 8. Be3 e6 9. Bd3 Nbd7 10. O-O {Bishops aimed at the kingside.}" },
        { name: "Euwe: 5...e6", pgn: "1. d4 d5 2. e4 dxe4 3. Nc3 Nf6 4. f3 exf3 5. Nxf3 e6 6. Bg5 Be7 7. Bd3 {Queen to e1 and h4 comes next.}" },
        { name: "Bogoljubov: 5...g6", pgn: "1. d4 d5 2. e4 dxe4 3. Nc3 Nf6 4. f3 exf3 5. Nxf3 g6 6. Bc4 Bg7 7. O-O O-O 8. Qe1 {The queen swings to h4.}" },
        { name: "Ziegler: 5...c6", pgn: "1. d4 d5 2. e4 dxe4 3. Nc3 Nf6 4. f3 exf3 5. Nxf3 c6 6. Bc4 Bf5 7. O-O e6 8. Ne5 {Pressure on f7.}" }
      ]
    },
    {
      id: "staunton", name: "Staunton Gambit", side: "w", moves: "d4 f5 e4", level: "Intermediate", family: "Dutch Defence",
      idea: "The punch against the Dutch: 2.e4 opens lines towards Black's weakened kingside. Dutch players often meet it unprepared.",
      lines: [
        { name: "4...e6", pgn: "1. d4 f5 2. e4 {Strike before Black's set-up is ready.} fxe4 3. Nc3 Nf6 4. Bg5 e6 5. Nxe4 Be7 6. Bxf6 Bxf6 7. Nf3 O-O 8. Bd3 {The pawn is back and Black's kingside is loose.}" },
        { name: "4...Nc6", pgn: "1. d4 f5 2. e4 fxe4 3. Nc3 Nf6 4. Bg5 Nc6 5. d5 Ne5 6. Qd4 Nf7 7. Bxf6 exf6 8. Nxe4 {Black's pawns are a mess.}" },
        { name: "4...g6", pgn: "1. d4 f5 2. e4 fxe4 3. Nc3 Nf6 4. Bg5 g6 5. h4 {Open the h-file against the fianchetto.}" },
        { name: "Trap: 3...d5?", pgn: "1. d4 f5 2. e4 fxe4 3. Nc3 d5 {Holding the pawn this way is a mistake.} 4. Qh5+ {The weak e8-h5 diagonal.} g6 5. Qxd5 {The pawn is back and Black is in trouble.}" }
      ]
    },
    {
      id: "halloween", name: "Halloween Gambit", side: "w", moves: "e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5", level: "Beginner", family: "Four Knights",
      idea: "A whole knight for two pawns and a huge centre: 4.Nxe5 and d4 and e5 chase Black's knights back. Objectively unsound, but scary to meet without preparation. Use it as a surprise.",
      lines: [
        { name: "5...Ng6", pgn: "1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Nxe5 {A knight for a pawn: the centre pawns will chase Black's pieces.} Nxe5 5. d4 Ng6 6. e5 Ng8 7. Bc4 {Black's knights are back home.} d5 8. Bxd5 c6 9. Bb3 N8e7 10. h4 {Attack on the kingside.}" },
        { name: "5...Nc6", pgn: "1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Nxe5 Nxe5 5. d4 Nc6 6. d5 Ne5 7. f4 Ng6 8. e5 Ng8 9. d6 {Black is badly cramped.}" }
      ]
    },
    /* ---------------------------------------------------------------- Black */
    {
      id: "stafford", name: "Stafford Gambit", side: "b", moves: "e4 e5 Nf3 Nf6 Nxe5 Nc6", level: "Beginner", family: "Petrov Defence",
      idea: "3...Nc6 gives the e-pawn for fast development and a pile of traps around f2 and e4. A pawn down against best play, but online it scores well because the natural moves lose.",
      lines: [
        { name: "Main line: 5.d3", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 {Give the pawn for development and traps.} 4. Nxc6 dxc6 5. d3 Bc5 6. Be2 h5 {Preparing ...Ng4 tricks against f2.}" },
        { name: "Trap: 6.Bg5??", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. Nxc6 dxc6 5. d3 Bc5 6. Bg5 {Natural, and a blunder.} Nxe4 {Give up the queen!} 7. Bxd8 Bxf2+ 8. Ke2 Bg4# {Checkmate.}" },
        { name: "Trap: 5.e5 and 7.dxe4??", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. Nxc6 dxc6 5. e5 Ne4 {5...Nd5 is objectively better; this sets the trap.} 6. d3 Bc5 {Ignore the attacked knight.} 7. dxe4 {Greedy.} Bxf2+ 8. Ke2 Bg4+ {The queen on d1 falls.}" },
        { name: "5.Nc3", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. Nxc6 dxc6 5. Nc3 Bc5 6. Be2 Qd4 {Hit f2 and e4.} 7. O-O Nxe4 8. Nxe4 Qxe4 {The pawn is back and your pieces are active.}" },
        { name: "4.Nf3: the pawn comes back", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. Nf3 {White declines to take on c6.} Nxe4 {Pawn regained, with a free game.}" }
      ]
    },
    {
      id: "latvian", name: "Latvian Gambit", side: "b", moves: "e4 e5 Nf3 f5", level: "Advanced", family: "1.e4 e5",
      idea: "2...f5, a King's Gambit a tempo down. Wild and objectively dubious, but full of traps; only for players who enjoy chaos.",
      lines: [
        { name: "3.Nxe5 Qf6 4.Nc4", pgn: "1. e4 e5 2. Nf3 f5 {Counterattack at once.} 3. Nxe5 Qf6 4. Nc4 fxe4 5. Nc3 Qf7 6. Ne3 c6 7. d3 exd3 8. Bxd3 d5 {Black has a centre, but must watch the king.}" },
        { name: "3.Nxe5 Qf6 4.d4", pgn: "1. e4 e5 2. Nf3 f5 3. Nxe5 Qf6 4. d4 d6 5. Nc4 fxe4 6. Nc3 Qg6 7. f3 exf3 8. Qxf3 Nc6 {Develop fast; White is ahead in development.}" },
        { name: "3.Bc4", pgn: "1. e4 e5 2. Nf3 f5 3. Bc4 fxe4 4. Nxe5 d5 5. Qh5+ g6 6. Nxg6 Nf6 7. Qe5+ Be7 8. Bb5+ c6 9. Nxe7 Qxe7 10. Qxe7+ Kxe7 11. Be2 {A level-ish endgame: Black has survived the opening.}" },
        { name: "3.exf5", pgn: "1. e4 e5 2. Nf3 f5 3. exf5 e4 4. Ne5 Nf6 5. Be2 d6 6. Bh5+ Ke7 {The king walks; White's pieces are loose.}" }
      ]
    },
    {
      id: "elephant", name: "Elephant Gambit", side: "b", moves: "e4 e5 Nf3 d5", level: "Intermediate", family: "1.e4 e5",
      idea: "2...d5 hits back in the centre at once. Black often gets quick development for the pawn; a good surprise weapon below master level.",
      lines: [
        { name: "3.exd5 e4", pgn: "1. e4 e5 2. Nf3 d5 {Strike in the centre.} 3. exd5 e4 4. Qe2 Nf6 5. d3 Be7 6. dxe4 O-O {Development and the open e-file for the pawn.}" },
        { name: "3.Nxe5", pgn: "1. e4 e5 2. Nf3 d5 3. Nxe5 Bd6 4. d4 dxe4 5. Nc3 Nf6 {The pawn on e4 cramps White.}" }
      ]
    },
    {
      id: "englund", name: "Englund Gambit", side: "b", moves: "d4 e5", level: "Beginner", family: "1.d4",
      idea: "1...e5 against 1.d4: objectively bad, but its traps (above all ...Qb4+ and ...Qxb2) catch many players. Use it as a surprise in fast games.",
      lines: [
        { name: "Trap: 4.Bf4? Qb4+", pgn: "1. d4 e5 {A surprise against 1.d4.} 2. dxe5 Nc6 3. Nf3 Qe7 4. Bf4 {Natural, and walks into the trap.} Qb4+ 5. Bd2 Qxb2 6. Bc3 Bb4 7. Qd2 Bxc3 8. Qxc3 Qc1# {Checkmate.}" },
        { name: "4.Qd5", pgn: "1. d4 e5 2. dxe5 Nc6 3. Nf3 Qe7 4. Qd5 f6 5. exf6 Nxf6 6. Qb3 d5 {Development for the pawn.}" },
        { name: "4.Nc3", pgn: "1. d4 e5 2. dxe5 Nc6 3. Nf3 Qe7 4. Nc3 Nxe5 {The pawn is back; now develop and castle.}" }
      ]
    },
    {
      id: "budapest", name: "Budapest Gambit", side: "b", moves: "d4 Nf6 c4 e5", level: "Intermediate", family: "Indian Defence",
      idea: "2...e5 hits d4 at once; after 3.dxe5 Ng4 Black usually wins the pawn back with active pieces. Slightly worse objectively, practically very playable.",
      lines: [
        { name: "4.Bf4", pgn: "1. d4 Nf6 2. c4 e5 {Hit d4 at once.} 3. dxe5 Ng4 {Win e5 back.} 4. Bf4 Nc6 5. Nf3 Bb4+ 6. Nbd2 Qe7 7. e3 Ngxe5 8. Nxe5 Nxe5 {Pawn back, active pieces.}" },
        { name: "Trap: 7.a3? Ngxe5 8.axb4?? Nd3#", pgn: "1. d4 Nf6 2. c4 e5 3. dxe5 Ng4 4. Bf4 Nc6 5. Nf3 Bb4+ 6. Nbd2 Qe7 7. a3 Ngxe5 8. axb4 {Greedy.} Nd3# {Smothered mate: the e2 pawn is pinned.}" },
        { name: "4.Nf3", pgn: "1. d4 Nf6 2. c4 e5 3. dxe5 Ng4 4. Nf3 Bc5 5. e3 Nc6 6. Be2 O-O 7. O-O Re8 8. Nc3 Ngxe5 {Pawn regained.}" },
        { name: "4.e4", pgn: "1. d4 Nf6 2. c4 e5 3. dxe5 Ng4 4. e4 Nxe5 5. f4 Nec6 {Pressure on the loose white centre comes next.}" }
      ]
    },
    {
      id: "albin", name: "Albin Countergambit", side: "b", moves: "d4 d5 c4 e5", level: "Intermediate", family: "Queen's Gambit",
      idea: "Answer the Queen's Gambit with a gambit: after 3.dxe5 d4 the d4 pawn cramps White, and ...O-O-O with a kingside attack often follows.",
      lines: [
        { name: "4.Nf3 and g3", pgn: "1. d4 d5 2. c4 e5 {Counter-gambit.} 3. dxe5 d4 {The d4 pawn cramps White.} 4. Nf3 Nc6 5. g3 Be6 6. Nbd2 Qd7 7. Bg2 O-O-O 8. O-O Bh3 {Trade White's best defender and attack.}" },
        { name: "Trap: 4.e3? (Lasker)", pgn: "1. d4 d5 2. c4 e5 3. dxe5 d4 4. e3 {A natural mistake.} Bb4+ 5. Bd2 dxe3 6. Bxb4 exf2+ 7. Ke2 fxg1=N+ {Under-promote with check: 8.Rxg1 Bg4+ wins White's queen.}" },
        { name: "4.e4", pgn: "1. d4 d5 2. c4 e5 3. dxe5 d4 4. e4 Nc6 5. f4 g5 {Break up White's centre.}" }
      ]
    },
    {
      id: "benko", name: "Benko Gambit", side: "b", moves: "d4 Nf6 c4 c5 d5 b5", level: "Advanced", family: "Benoni",
      idea: "The sound one: a pawn for lasting pressure down the half-open a- and b-files. Black's play is easy to learn: ...g6, ...Bg7, ...O-O and rooks to a8 and b8.",
      lines: [
        { name: "Accepted: main line", pgn: "1. d4 Nf6 2. c4 c5 3. d5 b5 {Give a pawn for long-term queenside pressure.} 4. cxb5 a6 5. bxa6 g6 6. Nc3 Bxa6 7. e4 Bxf1 8. Kxf1 d6 9. Nf3 Bg7 10. g3 O-O 11. Kg2 Nbd7 {Next ...Qa5, ...Rfb8: the files are yours.}" },
        { name: "5.b6", pgn: "1. d4 Nf6 2. c4 c5 3. d5 b5 4. cxb5 a6 5. b6 {White gives the pawn back to close a file.} Qxb6 6. Nc3 d6 7. e4 g6 8. Nf3 Bg7 {Normal Benko play.}" },
        { name: "Declined: 4.Nf3", pgn: "1. d4 Nf6 2. c4 c5 3. d5 b5 4. Nf3 bxc4 5. Nc3 g6 {Black has won c4 and develops normally.}" }
      ]
    },
    {
      id: "marshall", name: "Marshall Attack", side: "b", moves: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5", level: "Advanced", family: "Ruy Lopez",
      idea: "In the closed Ruy Lopez, 8...d5 gives the e5 pawn for a fierce attack on White's king. So strong that top players avoid it with 8.a4 or 8.h3.",
      lines: [
        { name: "Main line", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. c3 d5 {The Marshall: a pawn for the attack.} 9. exd5 Nxd5 10. Nxe5 Nxe5 11. Rxe5 c6 12. d4 Bd6 13. Re1 Qh4 14. g3 Qh3 15. Be3 Bg4 16. Qd3 Rae8 17. Nd2 Re6 {The rook lift: all pieces join the attack.}" },
        { name: "Anti-Marshall: 8.a4", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. a4 {Avoiding the gambit.} b4 9. d3 d6 10. a5 Be6 {Trade White's good bishop.}" },
        { name: "Anti-Marshall: 8.h3", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. h3 Bb7 9. d3 d6 {A normal Ruy Lopez.}" },
        { name: "Declined: 9.d4", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. c3 d5 9. d4 exd4 10. e5 Ne4 11. cxd4 Bg4 {Active pieces for Black.}" }
      ]
    },
    {
      id: "schliemann", name: "Schliemann Gambit", side: "b", moves: "e4 e5 Nf3 Nc6 Bb5 f5", level: "Advanced", family: "Ruy Lopez",
      idea: "3...f5 against the Ruy Lopez: a King's Gambit with colours reversed. Sharp and forcing; Black gets the f-file and quick play.",
      lines: [
        { name: "4.Nc3 main line", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 f5 {Hit e4 at once.} 4. Nc3 fxe4 5. Nxe4 d5 6. Nxe5 dxe4 7. Nxc6 Qg5 8. Qe2 Nf6 9. f4 Qxf4 10. Ne5+ c6 11. d4 Qh4+ 12. g3 Qh3 13. Bc4 Be6 {Messy, with chances for both.}" },
        { name: "4.d3", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 f5 4. d3 fxe4 5. dxe4 Nf6 6. O-O Bc5 7. Nc3 d6 {Open f-file and active bishops.}" },
        { name: "4.d4", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 f5 4. d4 fxe4 5. Nxe5 Nxe5 6. dxe5 c6 7. Nc3 cxb5 8. Nxe4 d5 {Black gives back the piece for a big centre.}" },
        { name: "4.exf5", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 f5 4. exf5 e4 5. Qe2 Qe7 6. Bxc6 dxc6 7. Nd4 Qe5 {Win f5 back later.}" }
      ]
    },
    {
      id: "traxler", name: "Traxler Counterattack", side: "b", moves: "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5", level: "Advanced", family: "Two Knights",
      idea: "Against the Fried Liver set-up 4.Ng5, Black ignores f7 and counterattacks f2 with 4...Bc5. Razor sharp; it works best on players who only know 4...d5.",
      lines: [
        { name: "5.Bxf7+", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 Bc5 {Counterattack instead of defending f7.} 5. Bxf7+ Ke7 6. Bb3 Rf8 7. O-O d6 {Black's pieces are very active: the f-file is open.}" },
        { name: "5.Nxf7", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 Bc5 5. Nxf7 Bxf2+ {Hit back on f2.} 6. Kf1 Qe7 7. Nxh8 d5 {Black's attack is worth the rook.}" }
      ]
    }
  ];
  // Stockfish 18 (lite NNUE), depth 22, position after the gambit move; centipawns from White's side
  const EV = {kings:  -53,  evans:  -1,  danish:  -58,  scotchg:  1,  goring:  -5,  vienna:  1,  morra:  -15,  bdg:  -48,  staunton:  21,  halloween:  -120,  stafford:  154,  latvian:  130,  elephant:  77,  englund:  114,  budapest:  62,  albin:  58,  benko:  64,  marshall:  59,  schliemann:  58,  traxler:  91};
  GAMBITS.forEach((g) => { g.ev = EV[g.id]; });
  root.GAMBITS = GAMBITS;
  if (typeof module !== "undefined") module.exports = GAMBITS;
})(typeof window !== "undefined" ? window : globalThis);
