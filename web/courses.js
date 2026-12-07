/* Opening Gym courses. Each line is PGN movetext; {text} explains the move before it.
   A "|" marks where drilling starts in pack lines (earlier moves just set the scene).
   kind "repertoire": one answer per position across the course.
   kind "pack": every line stands alone (shown with its name), side may differ per line. */
(function (root) {
  "use strict";
  const COURSES = [
    {
      id: "italian-w", name: "Italian Game", side: "w", kind: "repertoire", level: "Beginner",
      tags: ["open", "classical", "low theory"],
      blurb: "1.e4 e5 2.Nf3 Nc6 3.Bc4: quick development, a bishop aimed at f7, and calm plans that work at every level.",
      lines: [
        { name: "Giuoco Pianissimo", pgn: "1. e4 {Grab the centre and open lines for your queen and bishop.} e5 2. Nf3 {Develops with an attack on e5.} Nc6 3. Bc4 {The Italian bishop aims at f7, the weakest square near Black's king.} Bc5 4. c3 {Prepares d4 and gives the bishop a retreat on c2/b3 later.} Nf6 5. d3 {The modern, solid choice: e4 is protected and nothing hangs.} d6 6. O-O O-O 7. Re1 {Supports e4 and frees f1 for the knight's trip Nbd2-f1-g3.} a6 8. Bb3 {Steps away before ...b5 or ...Na5 can chase it.} Ba7 9. h3 {Takes g4 away from Black's bishop and knight.}" },
        { name: "Two Knights, quiet 4.d3", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 {Protects e4 calmly. 4.Ng5 is sharper but needs lots of theory.} Bc5 5. c3 {Same plan as the Giuoco: the position transposes.} d6 6. O-O O-O 7. Re1 a6 8. Bb3 Ba7 9. h3" },
        { name: "Hungarian Defence 3...Be7", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Be7 {Black plays safe.} 4. d4 {Against passive set-ups, open the centre at once.} exd4 5. Nxd4 Nf6 6. Nc3 {Develop everything; you have more space and freer pieces.} O-O 7. O-O" },
        { name: "Blackburne Shilling 3...Nd4", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 {A trap: 4.Nxe5? Qg5! hits the knight and g2 at once.} 4. Nxd4 {Take the cheeky knight first.} exd4 5. O-O {Castle and play c3 or d3 next; Black has wasted time.}" },
        { name: "Giuoco Piano 4...d6", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 d6 {Black delays ...Nf6.} 5. d3 Nf6 6. O-O O-O 7. Re1" }
      ]
    },
    {
      id: "london-w", name: "London System", side: "w", kind: "repertoire", level: "Beginner",
      tags: ["solid", "system", "low theory"],
      blurb: "1.d4 and 2.Bf4 with the same set-up against almost everything: e3, Nf3, c3, Nbd2, Bd3. Little theory, safe king, clear plans.",
      lines: [
        { name: "Main set-up vs ...d5 & ...c5", pgn: "1. d4 d5 2. Bf4 {Develop the dark bishop before e3 locks it in.} Nf6 3. e3 e6 4. Nf3 c5 5. c3 {Builds a pyramid: d4 is rock solid.} Nc6 6. Nbd2 Bd6 7. Bg3 {Keeps the bishop; if ...Bxg3, hxg3 opens the h-file for your rook.} O-O 8. Bd3 {The classic London set-up is complete.}" },
        { name: "Early ...c5 and ...Qb6", pgn: "1. d4 d5 2. Bf4 c5 3. e3 Nc6 4. c3 Qb6 {Hits b2.} 5. Qb3 {Offer the queen trade; it would straighten your pawns.} c4 6. Qc2 {Step back. Your plan is e4 later to break the centre.}" },
        { name: "Against the King's Indian set-up", pgn: "1. d4 Nf6 2. Bf4 g6 3. e3 Bg7 4. Nf3 O-O 5. Be2 d6 6. h3 {Gives the bishop a home on h2 if Black plays ...Nh5.}" },
        { name: "Against the mirror ...Bf5", pgn: "1. d4 d5 2. Bf4 Bf5 3. e3 e6 4. c4 {Black's light bishop has left b7 undefended: c4 and Qb3 hit it.}" },
        { name: "Against ...Bd6 trades", pgn: "1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 Bd6 5. Bg3 {Meet the challenge; after ...Bxg3 hxg3 your rook gets the h-file.}" }
      ]
    },
    {
      id: "qg-w", name: "Queen's Gambit", side: "w", kind: "repertoire", level: "Intermediate",
      tags: ["positional", "classical"],
      blurb: "1.d4 d5 2.c4: challenge Black's centre with a pawn. Main lines against the QGD, the Slav, the QGA and the Albin.",
      lines: [
        { name: "QGD Orthodox", pgn: "1. d4 d5 2. c4 {Not a real gambit: if Black takes, you usually win c4 back.} e6 3. Nc3 Nf6 4. Bg5 {Pins the knight and pressures d5.} Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 {The rook belongs on the c-file, where it will open.} c6 8. Bd3 dxc4 9. Bxc4 {Develop with tempo; you have more space.}" },
        { name: "QGA with 3.e3", pgn: "1. d4 d5 2. c4 dxc4 3. e3 {Simple: you will take back on c4 with the bishop.} Nf6 4. Bxc4 e6 5. Nf3 c5 6. O-O a6" },
        { name: "QGA trap 3...b5?", pgn: "1. d4 d5 2. c4 dxc4 3. e3 b5 {Black tries to keep the pawn.} 4. a4 {Undermine the b5 pawn.} c6 5. axb5 cxb5 6. Qf3 {The long diagonal is open: the rook on a8 falls.}" },
        { name: "Slav main line", pgn: "1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 dxc4 5. a4 {Stops ...b5, which would keep the extra pawn.} Bf5 6. e3 e6 7. Bxc4 Bb4 8. O-O" },
        { name: "Albin Countergambit", pgn: "1. d4 d5 2. c4 e5 3. dxe5 d4 4. Nf3 {Not 4.e3? Bb4+ 5.Bd2 dxe3!, the famous Lasker trap.} Nc6 5. g3 {Fianchetto; the d4 pawn will become a target.}" }
      ]
    },
    {
      id: "e4-answers-w", name: "1.e4: answers to every defence", side: "w", kind: "repertoire", level: "Intermediate",
      tags: ["open", "practical"],
      blurb: "What to play after 1.e4 when Black avoids 1...e5: Alapin vs the Sicilian, Advance vs French and Caro-Kann, and clear plans vs the rest.",
      lines: [
        { name: "Alapin vs 2...Nf6", pgn: "1. e4 c5 2. c3 {Prepares d4 so you can recapture with a pawn.} Nf6 3. e5 Nd5 4. d4 cxd4 5. Nf3 Nc6 6. cxd4 d6 7. Bc4 {Hit the d5 knight and develop.}" },
        { name: "Alapin vs 2...d5", pgn: "1. e4 c5 2. c3 d5 3. exd5 Qxd5 4. d4 Nf6 5. Nf3 Bg4 6. Be2 e6 7. O-O Nc6 8. h3 {Ask the bishop a question before anything else.}" },
        { name: "Alapin vs 2...e6", pgn: "1. e4 c5 2. c3 e6 3. d4 d5 4. e5 {An Advance French where Black's c-pawn is already committed.}" },
        { name: "Alapin vs 2...Nc6", pgn: "1. e4 c5 2. c3 Nc6 3. d4 cxd4 4. cxd4 d5 5. exd5 Qxd5 6. Nf3" },
        { name: "Advance vs the French", pgn: "1. e4 e6 2. d4 d5 3. e5 {Gain space and cramp the light bishop on c8.} c5 4. c3 Nc6 5. Nf3 Qb6 6. a3 {Prepares b4 to grab space on the queenside.}" },
        { name: "Advance vs the Caro-Kann", pgn: "1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 {The quiet Short system: castle, then c3 and a solid centre.}" },
        { name: "Scandinavian 2...Qxd5", pgn: "1. e4 d5 2. exd5 Qxd5 3. Nc3 {Develop while hitting the queen.} Qa5 4. d4 Nf6 5. Nf3 c6 6. Bc4" },
        { name: "Scandinavian 3...Qd6", pgn: "1. e4 d5 2. exd5 Qxd5 3. Nc3 Qd6 4. d4 Nf6 5. Nf3 a6 6. g3 {The bishop will go to g2 or f4 and pressure the queen.}" },
        { name: "Scandinavian 2...Nf6", pgn: "1. e4 d5 2. exd5 Nf6 3. d4 Nxd5 4. Nf3 {Simple development with a strong centre.}" },
        { name: "Pirc: the 150 Attack", pgn: "1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 {Plan: Bh6 to trade Black's best bishop, then h4-h5.}" },
        { name: "Modern Defence", pgn: "1. e4 g6 2. d4 Bg7 3. Nc3 d6 4. Be3 {Same plan as against the Pirc: Qd2 and Bh6.}" },
        { name: "Alekhine Defence", pgn: "1. e4 Nf6 2. e5 Nd5 3. d4 d6 4. Nf3 Bg4 5. Be2 e6 6. O-O Be7 7. h3 {Modern main line: space with little risk.}" }
      ]
    },
    {
      id: "caro-b", name: "Caro-Kann Defence", side: "b", kind: "repertoire", level: "Beginner",
      tags: ["solid", "positional"],
      blurb: "1.e4 c6 and 2...d5: a healthy pawn structure and a light bishop that gets out before ...e6.",
      lines: [
        { name: "Classical 4...Bf5", pgn: "1. e4 c6 {Prepares ...d5 with pawn support.} 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 {Develop the light bishop BEFORE ...e6 shuts it in.} 5. Ng3 Bg6 6. h4 h6 {Keep the bishop: if h5, it can go to h7.} 7. Nf3 Nd7 {Stops Ne5 and prepares ...Ngf6.} 8. h5 Bh7 9. Bd3 Bxd3 10. Qxd3 e6 {A solid position with no weaknesses.}" },
        { name: "Advance 3.e5", pgn: "1. e4 c6 2. d4 d5 3. e5 Bf5 {Again the bishop comes out first.} 4. Nf3 e6 5. Be2 c5 {Strike at the base of White's pawn chain.} 6. O-O Nc6" },
        { name: "Advance 4.Nc3 & 5.g4", pgn: "1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nc3 e6 5. g4 {White chases the bishop.} Bg6 6. Nge2 c5 {Counter-attack the centre while White's kingside is loose.}" },
        { name: "Exchange 3.exd5", pgn: "1. e4 c6 2. d4 d5 3. exd5 cxd5 4. Bd3 Nc6 5. c3 Nf6 6. Bf4 Bg4 {Develop the problem bishop actively.} 7. Qb3 Qd7 {Covers b7; the position is equal.}" },
        { name: "Panov 4.c4", pgn: "1. e4 c6 2. d4 d5 3. exd5 cxd5 4. c4 {White gets an isolated d-pawn.} Nf6 5. Nc3 e6 6. Nf3 Be7 {Blockade d5 and target the isolated pawn later.}" },
        { name: "Two Knights 2.Nc3", pgn: "1. e4 c6 2. Nc3 d5 3. Nf3 Bg4 4. h3 Bxf3 5. Qxf3 e6 {You gave the bishop pair for a rock-solid centre.}" },
        { name: "Fantasy 3.f3", pgn: "1. e4 c6 2. d4 d5 3. f3 e6 {Solid: hold d5 and develop.} 4. Nc3 Bb4 {Pin the knight and pressure e4.}" }
      ]
    },
    {
      id: "sicilian-b", name: "Sicilian Defence (Najdorf set-up)", side: "b", kind: "repertoire", level: "Advanced",
      tags: ["sharp", "counterattack", "high theory"],
      blurb: "1.e4 c5: unbalanced fights where Black plays for a win. Najdorf ideas against the Open Sicilian plus answers to the anti-Sicilians.",
      lines: [
        { name: "English Attack 6.Be3", pgn: "1. e4 c5 {Fight for d4 with a side pawn; the position becomes unbalanced.} 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 {The Najdorf: controls b5 and prepares ...e5 or ...b5.} 6. Be3 e5 {Kick the knight and grab space.} 7. Nb3 Be6" },
        { name: "6.Bg5", pgn: "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6 {Blunts the bishop's pin and keeps a compact centre.}" },
        { name: "6.Be2", pgn: "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be2 e5 7. Nb3 Be7 {Calm development; castle next.}" },
        { name: "6.Bc4", pgn: "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bc4 e6 {Shut the bishop out.} 7. Bb3 b5 {Gain space and threaten ...b4.}" },
        { name: "Moscow 3.Bb5+", pgn: "1. e4 c5 2. Nf3 d6 3. Bb5+ Bd7 4. Bxd7+ Qxd7 5. O-O Nc6 {Equal and comfortable.}" },
        { name: "Alapin 2.c3", pgn: "1. e4 c5 2. c3 Nf6 {Attack e4 straight away.} 3. e5 Nd5 4. d4 cxd4 5. Nf3 Nc6 6. cxd4 d6 {Break up White's centre.}" },
        { name: "Grand Prix 2.Nc3", pgn: "1. e4 c5 2. Nc3 d6 3. f4 Nc6 4. Nf3 g6 {Fianchetto: the bishop will bite on d4 and b2.}" },
        { name: "Smith-Morra accepted", pgn: "1. e4 c5 2. d4 cxd4 3. c3 dxc3 {Take it: with careful play the pawn is yours.} 4. Nxc3 Nc6 5. Nf3 d6 6. Bc4 e6 {Shut the c4 bishop out.} 7. O-O Nf6 8. Qe2 Be7 {Castle next; don't grab more pawns.}" }
      ]
    },
    {
      id: "french-b", name: "French Defence", side: "b", kind: "repertoire", level: "Intermediate",
      tags: ["solid", "counterattack"],
      blurb: "1.e4 e6 and 2...d5: a sturdy centre and counterplay with ...c5 against White's pawn chain.",
      lines: [
        { name: "Advance 3.e5", pgn: "1. e4 e6 2. d4 d5 3. e5 c5 {Always hit the base of the chain.} 4. c3 Nc6 5. Nf3 Qb6 {Triple pressure on d4.} 6. a3 c4 {Lock the queenside and stop b4.}" },
        { name: "Exchange 3.exd5", pgn: "1. e4 e6 2. d4 d5 3. exd5 exd5 4. Nf3 Nf6 5. Bd3 Bd6 6. O-O O-O {Symmetrical and equal; your light bishop is free.}" },
        { name: "Tarrasch 3.Nd2", pgn: "1. e4 e6 2. d4 d5 3. Nd2 Nf6 4. e5 Nfd7 5. Bd3 c5 6. c3 Nc6 7. Ne2 cxd4 8. cxd4 f6 {Attack the chain from the other side.}" },
        { name: "Winawer 3.Nc3 Bb4", pgn: "1. e4 e6 2. d4 d5 3. Nc3 Bb4 {Pin the knight and pressure e4.} 4. e5 c5 5. a3 Bxc3+ 6. bxc3 Ne7 {White has doubled c-pawns; you have counterplay.}" },
        { name: "King's Indian Attack", pgn: "1. e4 e6 2. d3 d5 3. Nd2 Nf6 4. Ngf3 c5 5. g3 Nc6 6. Bg2 Be7 7. O-O O-O {Then ...b5: race on the queenside.}" }
      ]
    },
    {
      id: "e5-b", name: "1...e5 against everything", side: "b", kind: "repertoire", level: "Intermediate",
      tags: ["open", "classical"],
      blurb: "Meet 1.e4 with 1...e5 and know what to do against the Italian, Ruy Lopez, Scotch, Four Knights, Vienna, King's Gambit and Bishop's Opening.",
      lines: [
        { name: "Italian: Giuoco Piano", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 {Mirror White's active bishop.} 4. c3 Nf6 {Hit e4 before White plays d4.} 5. d3 d6 6. O-O O-O" },
        { name: "Italian: 4.d3", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3 Nf6 5. c3 d6 6. O-O O-O" },
        { name: "Italian: 4.O-O", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6" },
        { name: "Evans Gambit 4.b4", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 {Accept the pawn.} 5. c3 Be7 {The safest retreat: no pins, no tricks on the long diagonal.}" },
        { name: "Ruy Lopez: Closed", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 {Ask the bishop at once.} 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3" },
        { name: "Ruy Lopez: Exchange", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 {Take back with the d-pawn: it opens lines for your bishop and queen.} 5. O-O f6 {Solidly protect e5.}" },
        { name: "Scotch Game", pgn: "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nf6 {Hit e4 and develop.} 5. Nxc6 bxc6 6. e5 Qe7 7. Qe2 Nd5 8. c4 Ba6 {Pin the c-pawn and fight back.}" },
        { name: "Scotch Four Knights", pgn: "1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. d4 exd4 5. Nxd4 Bb4 {Pin and pressure e4.} 6. Nxc6 bxc6 7. Bd3 d5 {Strike in the centre.}" },
        { name: "Spanish Four Knights", pgn: "1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Bb5 Bb4 5. O-O O-O 6. d3 d6 {Symmetrical and safe.}" },
        { name: "Vienna Gambit", pgn: "1. e4 e5 2. Nc3 Nf6 3. f4 d5 {Counter in the centre: the best answer to a wing attack.} 4. fxe5 Nxe4 5. Nf3 Be7 {Then ...O-O and ...f6 or ...c5.}" },
        { name: "Vienna 3.Bc4", pgn: "1. e4 e5 2. Nc3 Nf6 3. Bc4 Bc5 4. d3 d6 {Quiet and equal.}" },
        { name: "King's Gambit", pgn: "1. e4 e5 2. f4 exf4 {Take it.} 3. Nf3 d5 {Give the pawn back to free your pieces.} 4. exd5 Nf6 {Develop and win back d5 later.}" },
        { name: "Bishop's Opening", pgn: "1. e4 e5 2. Bc4 Nf6 3. d3 c6 {Prepare ...d5 to take the centre.} 4. Nf3 d5" }
      ]
    },
    {
      id: "d4-b", name: "Queen's Gambit Declined & d4 systems", side: "b", kind: "repertoire", level: "Intermediate",
      tags: ["solid", "positional"],
      blurb: "1.d4 d5 with ...e6 and ...Nf6: the most trusted answer to 1.d4, plus clear set-ups against the London, Colle, Catalan and Blackmar-Diemer.",
      lines: [
        { name: "QGD Tartakower", pgn: "1. d4 d5 2. c4 e6 {Hold the centre; your king will be safe.} 3. Nc3 Nf6 4. Bg5 Be7 {Unpin by putting the bishop in between. 4...Nbd7 is also good and sets the Elephant trap.} 5. e3 O-O 6. Nf3 h6 7. Bh4 b6 {The light bishop will come to b7.}" },
        { name: "QGD Exchange", pgn: "1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5 5. Bg5 Be7 6. e3 c6 7. Bd3 Nbd7 {Then ...O-O, ...Re8 and ...Nf8: a solid Carlsbad set-up.}" },
        { name: "Catalan", pgn: "1. d4 d5 2. c4 e6 3. Nf3 Nf6 4. g3 Be7 5. Bg2 O-O 6. O-O dxc4 {Take the pawn and hold it with ...a6 and ...b5.} 7. Qc2 a6" },
        { name: "London System", pgn: "1. d4 d5 2. Bf4 Nf6 3. e3 c5 {Challenge the centre early.} 4. c3 Nc6 5. Nd2 e6 6. Ngf3 Bd6 {Offer to trade White's good bishop.} 7. Bg3 O-O" },
        { name: "Colle System", pgn: "1. d4 d5 2. Nf3 Nf6 3. e3 e6 4. Bd3 c5 5. c3 Nc6 6. Nbd2 Bd6 7. O-O O-O" },
        { name: "2.Nf3 then c4", pgn: "1. d4 d5 2. Nf3 Nf6 3. c4 e6 4. Nc3 Be7 {Back into the Queen's Gambit Declined.}" },
        { name: "Blackmar-Diemer Gambit", pgn: "1. d4 d5 2. e4 dxe4 3. Nc3 Nf6 4. f3 exf3 5. Nxf3 Bg4 {The Teichmann: pin the knight and keep the pawn.}" }
      ]
    },
    {
      id: "kid-b", name: "King's Indian Defence", side: "b", kind: "repertoire", level: "Advanced",
      tags: ["sharp", "counterattack", "high theory"],
      blurb: "1.d4 Nf6 2.c4 g6: let White build a big centre, then hit it with ...e5 or ...c5 and attack on the kingside.",
      lines: [
        { name: "Classical", pgn: "1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O 6. Be2 e5 {The key break.} 7. O-O Nc6 8. d5 Ne7 {Next ...Nd7 and ...f5: attack on the kingside.}" },
        { name: "Samisch 5.f3", pgn: "1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. f3 O-O 6. Be3 e5 {Same idea: challenge the centre at once.}" },
        { name: "Four Pawns Attack", pgn: "1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. f4 O-O 6. Nf3 c5 {Strike before White's centre rolls forward.} 7. d5 e6" },
        { name: "Fianchetto", pgn: "1. d4 Nf6 2. c4 g6 3. Nf3 Bg7 4. g3 O-O 5. Bg2 d6 6. O-O Nbd7 7. Nc3 e5" },
        { name: "Against the London", pgn: "1. d4 Nf6 2. Bf4 g6 3. e3 Bg7 4. Nf3 O-O 5. Be2 d6 6. O-O c5 {Pressure d4 along the long diagonal.}" }
      ]
    },
    {
      id: "gambits-w", name: "Gambits for White", side: "w", kind: "pack", level: "Intermediate",
      tags: ["gambit", "aggressive"],
      blurb: "Sacrifice a pawn for speed and attack: King's Gambit, Evans, Danish, Smith-Morra, Scotch Gambit, Vienna Gambit and Blackmar-Diemer.",
      lines: [
        { name: "King's Gambit: Kieseritzky", pgn: "1. e4 e5 2. | f4 {Offer the f-pawn to open the f-file and take the centre.} exf4 3. Nf3 {Stops ...Qh4+.} g5 4. h4 {Break up Black's pawn chain at once.} g4 5. Ne5 {The knight is strong in the centre; Black's kingside is loose.}" },
        { name: "King's Gambit: 3...d5", pgn: "1. e4 e5 2. | f4 exf4 3. Nf3 d5 4. exd5 Nf6 5. Bb5+ c6 6. dxc6 bxc6 7. Bc4 {Fast development; you'll win back f4.}" },
        { name: "King's Gambit Declined", pgn: "1. e4 e5 2. | f4 Bc5 {Stops you castling short for now.} 3. Nf3 d6 4. c3 {Prepare d4 to kick the bishop.}" },
        { name: "Evans Gambit accepted", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. | b4 {Give a pawn to gain time for c3 and d4.} Bxb4 5. c3 Ba5 6. d4 {A huge centre and open lines towards f7.} exd4 7. O-O" },
        { name: "Evans Gambit declined", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. | b4 Bb6 5. a4 {Gain queenside space with tempo.} a6 6. Nc3" },
        { name: "Danish Gambit", pgn: "1. e4 e5 2. | d4 exd4 3. c3 {Offer a second pawn.} dxc3 4. Bc4 cxb2 5. Bxb2 {Two pawns down, but both bishops rake Black's kingside. Black's best defence is ...d5!}" },
        { name: "Smith-Morra accepted", pgn: "1. e4 c5 2. | d4 cxd4 3. c3 dxc3 4. Nxc3 {Lead in development and open c- and d-files.} Nc6 5. Nf3 d6 6. Bc4 e6 7. O-O Nf6 8. Qe2 Be7 9. Rd1 {Rooks to d1 and c1; watch for e5 breaks.}" },
        { name: "Smith-Morra declined", pgn: "1. e4 c5 2. | d4 cxd4 3. c3 Nf6 4. e5 Nd5 5. cxd4 {An Alapin-type position with a strong centre.}" },
        { name: "Scotch Gambit", pgn: "1. e4 e5 2. Nf3 Nc6 3. | d4 exd4 4. Bc4 {Develop instead of taking back.} Nf6 5. e5 d5 6. Bb5 Ne4 7. Nxd4 {You win the pawn back with active pieces.}" },
        { name: "Vienna Gambit", pgn: "1. e4 e5 2. Nc3 Nf6 3. | f4 d5 4. fxe5 Nxe4 5. Nf3 Be7 6. d4 O-O 7. Bd3 {Big centre, open f-file; aim at Black's king.}" },
        { name: "Blackmar-Diemer Gambit", pgn: "1. d4 d5 2. | e4 dxe4 3. Nc3 Nf6 4. f3 exf3 5. Nxf3 Bg4 6. h3 Bxf3 7. Qxf3 c6 8. Be3 {Lead in development and the f-file for the attack.}" }
      ]
    },
    {
      id: "gambits-b", name: "Gambits for Black", side: "b", kind: "pack", level: "Intermediate",
      tags: ["gambit", "aggressive"],
      blurb: "Counter-gambits that score well at club level: Stafford, Budapest, Albin, Benko and the Englund. Each line notes how sound it really is.",
      lines: [
        { name: "Stafford Gambit: main line", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 | Nc6 {Give a pawn for fast development and traps.} 4. Nxc6 dxc6 5. d3 Bc5 6. Be2 h5 {Threatening ...Ng4 tricks. Against best play you're a pawn down; it works because of traps.}" },
        { name: "Stafford Gambit: 6.Bg5?? trap", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 | Nc6 4. Nxc6 dxc6 5. d3 Bc5 6. Bg5 {A natural move, and a blunder.} Nxe4 {Give up the queen!} 7. Bxd8 Bxf2+ 8. Ke2 Bg4# {Checkmate.}" },
        { name: "Budapest Gambit", pgn: "1. d4 Nf6 2. c4 | e5 {Hit d4 at once.} 3. dxe5 Ng4 {Win e5 back.} 4. Bf4 Nc6 5. Nf3 Bb4+ 6. Nbd2 Qe7 7. e3 Ngxe5 8. Nxe5 Nxe5 {Pawn regained, active pieces. Objectively a little worse, practically fine.}" },
        { name: "Budapest: Kieninger trap", pgn: "1. d4 Nf6 2. c4 | e5 3. dxe5 Ng4 4. Bf4 Nc6 5. Nf3 Bb4+ 6. Nbd2 Qe7 7. a3 Ngxe5 8. axb4 {Greedy.} Nd3# {Smothered mate: the e2 pawn is pinned by your queen.}" },
        { name: "Albin Countergambit", pgn: "1. d4 d5 2. c4 | e5 {Counter-gambit: the d4 pawn will cramp White.} 3. dxe5 d4 4. Nf3 Nc6 5. g3 Be6 6. Nbd2 Qd7 {Then ...O-O-O and attack.}" },
        { name: "Albin: Lasker trap", pgn: "1. d4 d5 2. c4 | e5 3. dxe5 d4 4. e3 {A natural move, and a mistake.} Bb4+ 5. Bd2 dxe3 6. Bxb4 exf2+ 7. Ke2 fxg1=N+ {Under-promote with check: 8.Rxg1 Bg4+ wins White's queen.}" },
        { name: "Benko Gambit", pgn: "1. d4 Nf6 2. c4 c5 3. d5 | b5 {Give a pawn for long-term pressure on the a- and b-files.} 4. cxb5 a6 5. bxa6 g6 6. Nc3 Bxa6 7. e4 Bxf1 8. Kxf1 d6 {Then ...Bg7, ...O-O, ...Nbd7 and rooks to a8 and b8. Fully sound.}" },
        { name: "Englund Gambit trap", pgn: "1. d4 | e5 {Objectively bad: use it only as a surprise.} 2. dxe5 Nc6 3. Nf3 Qe7 4. Bf4 {Natural, and walks into the trap.} Qb4+ 5. Bd2 Qxb2 6. Bc3 Bb4 7. Qd2 Bxc3 8. Qxc3 Qc1# {Checkmate.}" }
      ]
    },
    {
      id: "traps", name: "Opening traps (both colours)", side: "w", kind: "pack", level: "Beginner",
      tags: ["traps", "tactics"],
      blurb: "Famous traps every club player meets: set them, and spot them before they catch you. Each line says which side you play.",
      lines: [
        { name: "Fried Liver Attack (White)", side: "w", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. | Ng5 {Attack f7 twice.} d5 5. exd5 Nxd5 {Natural, but bad. 5...Na5 is correct.} 6. Nxf7 {The sacrifice.} Kxf7 7. Qf3+ Ke6 8. Nc3 {Pile up on the pinned d5 knight; Black's king is stuck in the centre.}" },
        { name: "Legal's Mate (White)", side: "w", pgn: "1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. | Nxe5 {Offer the queen!} Bxd1 6. Bxf7+ Ke7 7. Nd5# {Checkmate with three minor pieces.}" },
        { name: "QGA: winning the rook (White)", side: "w", pgn: "1. d4 d5 2. c4 dxc4 3. e3 b5 4. | a4 c6 5. axb5 cxb5 6. Qf3 {The long diagonal: the a8 rook is lost.}" },
        { name: "Blackburne Shilling trap (Black)", side: "b", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 | Nd4 {Leave e5 hanging on purpose.} 4. Nxe5 {Greedy.} Qg5 {Hit the knight and g2.} 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# {Smothered mate.}" },
        { name: "Elephant trap (Black)", side: "b", pgn: "1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 | Nbd7 {Looks like it drops d5.} 5. cxd5 exd5 6. Nxd5 {Greedy.} Nxd5 {Give the queen!} 7. Bxd8 Bb4+ {Check first.} 8. Qd2 Bxd2+ 9. Kxd2 Kxd8 {You won a piece.}" },
        { name: "Noah's Ark trap (Black)", side: "b", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 d6 5. d4 | b5 6. Bb3 Nxd4 7. Nxd4 exd4 8. Qxd4 {Taking back is a mistake.} c5 {Hit the queen.} 9. Qd5 Be6 10. Qc6+ Bd7 11. Qd5 c4 {The b3 bishop is trapped by the pawn ark.}" },
        { name: "Mortimer trap (Black)", side: "b", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. d3 | Ne7 {Looks clumsy, sets a trap.} 5. Nxe5 c6 6. Ba4 Qa5+ {Check and attack the e5 knight: a piece wins.}" },
        { name: "Siberian trap (Black, vs Smith-Morra)", side: "b", pgn: "1. e4 c5 2. d4 cxd4 3. c3 dxc3 4. Nxc3 Nc6 5. Nf3 e6 6. Bc4 | Qc7 7. O-O Nf6 8. Qe2 Ng4 {Eyes h2 with knight and queen.} 9. h3 {Natural, and loses.} Nd4 {Deflect the f3 knight.} 10. Nxd4 Qh2# {Checkmate.}" },
        { name: "Stop the Scholar's Mate (Black)", side: "b", pgn: "1. e4 e5 2. Qh5 {Threatens Qxe5+ and, after Bc4, Qxf7#.} | Nc6 {Protect e5.} 3. Bc4 g6 {Block the queen; never ...Nf6?? here.} 4. Qf3 Nf6 {Now f7 is covered and you develop with tempo.} 5. Qb3 Qe7 {Guards f7 again. You're ahead in development.}" },
        { name: "Fishing Pole trap (Black)", side: "b", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O | Ng4 {Bait on the hook.} 5. h3 h5 {Leave the knight: taking it opens the h-file.} 6. hxg4 hxg4 7. Ne1 Qh4 {Threatening ...Qh1 mate: White is in big trouble.}" }
      ]
    },
    {
      id: "refute", name: "Beat the cheap tricks", side: "w", kind: "pack", level: "Beginner",
      tags: ["defence", "practical"],
      blurb: "Simple, safe answers to the gambits and traps you meet online: Stafford, Englund, Latvian, Elephant, Budapest, Fried Liver and more.",
      lines: [
        { name: "vs Stafford Gambit (White)", side: "w", pgn: "1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. | Nxc6 dxc6 5. d3 {Protect e4 calmly. Avoid Bg5?? and early Nc3: both run into ...Bc5 tricks. Develop Be2, castle when safe: you're simply a pawn up.}" },
        { name: "vs Englund Gambit (White)", side: "w", pgn: "1. d4 e5 2. | dxe5 Nc6 3. Nf3 Qe7 4. Nc3 {Not 4.Bf4? Qb4+! Develop and Black's queen looks silly.} Nxe5 5. e4 {Free development and a big centre.}" },
        { name: "vs Latvian Gambit (White)", side: "w", pgn: "1. e4 e5 2. Nf3 f5 3. | Nxe5 {Take the centre pawn.} Qf6 4. d4 d6 5. Nc4 fxe4 6. Nc3 {Develop and attack e4; Black's king is weak.}" },
        { name: "vs Elephant Gambit (White)", side: "w", pgn: "1. e4 e5 2. Nf3 d5 3. | exd5 {Take and keep it simple.} e4 4. Qe2 Nf6 5. d3 {Break up Black's pawn and develop.}" },
        { name: "vs Budapest Gambit (White)", side: "w", pgn: "1. d4 Nf6 2. c4 e5 3. | dxe5 Ng4 4. Bf4 Nc6 5. Nf3 Bb4+ 6. Nbd2 Qe7 7. e3 {Not 7.a3?, which runs into the Kieninger trap.} Ngxe5 8. Nxe5 Nxe5 9. Be2 {Castle next: you keep a small edge.}" },
        { name: "vs Blackburne Shilling (White)", side: "w", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. | Nxd4 {Not 4.Nxe5? Qg5!} exd4 5. c3 {Open the c-file and build the centre.}" },
        { name: "vs Fried Liver (Black)", side: "b", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 | Na5 {Hit the bishop instead of 5...Nxd5?} 6. Bb5+ c6 7. dxc6 bxc6 8. Be2 h6 9. Nf3 e4 10. Ne5 {You're a pawn down but White's pieces are pushed back: easy play.}" },
        { name: "vs Wayward Queen 2.Qh5 (Black)", side: "b", pgn: "1. e4 e5 2. Qh5 | Nc6 3. Bc4 g6 4. Qf3 Nf6 5. Qb3 Qe7 {f7 is covered twice; next ...Nd4 hits the queen.}" },
        { name: "vs Scholar's set-up Bc4 & Qf3 (Black)", side: "b", pgn: "1. e4 e5 2. Bc4 Nf6 3. Qf3 | Nc6 {The f6 knight blocks the queen's path to f7. Develop and threaten ...Nd4.} 4. Ne2 Bc5 5. c3 d6" }
      ]
    }
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = COURSES;
  else root.COURSES = COURSES;
})(typeof window !== "undefined" ? window : globalThis);
