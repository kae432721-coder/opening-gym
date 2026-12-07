// Runs Stockfish 10 over famous games and checks the famous moves get the labels you'd expect
// ("!bad": anything but inaccuracy, mistake, miss or blunder). ONLY=opera runs one game.
// Needs: npm install   (installs the "stockfish" package used only for this test)
const path = require("path");
const E = require(path.join(__dirname, "../../docs/engine.js"));
const R = require(path.join(__dirname, "../../docs/review.js"));
const STOCKFISH = require("stockfish/src/stockfish.asm.js");
const games = {
  opera: ["1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#", { 28: "!bad", 30: "brilliant" }],
  immortal: ["1.e4 e5 2.f4 exf4 3.Bc4 Qh4+ 4.Kf1 b5 5.Bxb5 Nf6 6.Nf3 Qh6 7.d3 Nh5 8.Nh4 Qg5 9.Nf5 c6 10.g4 Nf6 11.Rg1 cxb5 12.h4 Qg6 13.h5 Qg5 14.Qf3 Ng8 15.Bxf4 Qf6 16.Nc3 Bc5 17.Nd5 Qxb2 18.Bd6 Bxg1 19.e5 Qxa1+ 20.Ke2 Na6 21.Nxg7+ Kd8 22.Qf6+ Nxf6 23.Be7#", { 42: "brilliant" }],
  // won position: 21.Qe6+ gives the queen away for a bishop while White stays far ahead; it must still count as a blunder
  wonButHung: ["1. e4 e5 2. Nf3 Nc6 3. d4 f5 4. Nxe5 fxe4 5. Nxc6 dxc6 6. Qh5+ g6 7. Qe5+ Ne7 8. Qxh8 h5 9. Bh6 Kf7 10. Bc4+ Nd5 11. Qh7+ Kf6 12. Qh8+ Ke7 13. Bg5+ Nf6 14. Bxf6+ Ke8 15. Bxd8 Kxd8 16. Qxf8+ Kd7 17. Qf7+ Kd6 18. Qe8 b5 19. Qxg6+ Ke7 20. Qf7+ Kd6 21. Qe6+ Bxe6 22. Bxe6 Kxe6 23. O-O Kd5 24. Rd1 Rd8 25. Nc3+ Ke6 26. Nxe4 b4 27. Ng5+ Kf6 28. Ne4+ Kf5 29. Nc5 h4 30. h3 a5 31. g4+ hxg3 32. fxg3 Kg5 33. Ne6+ Kf6 34. Nxd8 Ke7 35. Nxc6+ Kd6 36. Nxa5 Kd5 37. Rf1 Kxd4 38. Nc6+ Kc4 39. Nxb4 Kxb4 40. Rfe1 c5 41. Rad1 c4 42. Re4 Kc5 43. Rf1 c3 44. Rf5+ Kd6 45. Rd5+ Kxd5 46. bxc3 Kxe4 47. h4 Kf5 48. a4 Kg4 49. a5 Kxg3 50. c4 Kxh4 51. a6 Kg5 52. a7 Kf5 53. c5 Ke6 54. c4 Kd7 55. c6+ Kxc6 56. a8=Q+ Kc5 57. Qf8+ Kxc4 58. Qf4+ Kd3 59. Kf2 Kc3 60. Ke2 Kb3 61. Kd2 Kb2 62. Qc4 Ka3 63. Qb5 Ka2 64. Kc2 Ka3 65. Qb3#", { 40: "blunder" }],
  century: ["1.Nf3 Nf6 2.c4 g6 3.Nc3 Bg7 4.d4 O-O 5.Bf4 d5 6.Qb3 dxc4 7.Qxc4 c6 8.e4 Nbd7 9.Rd1 Nb6 10.Qc5 Bg4 11.Bg5 Na4 12.Qa3 Nxc3 13.bxc3 Nxe4 14.Bxe7 Qb6 15.Bc4 Nxc3 16.Bc5 Rfe8+ 17.Kf1 Be6 18.Bxb6 Bxc4+ 19.Kg1 Ne2+ 20.Kf1 Nxd4+ 21.Kg1 Ne2+ 22.Kf1 Nc3+ 23.Kg1 axb6 24.Qb4 Ra4 25.Qxb6 Nxd1 26.h3 Rxa2 27.Kh2 Nxf2 28.Re1 Rxe1 29.Qd8+ Bf8 30.Nxe1 Bd5 31.Nf3 Ne4 32.Qb8 b5 33.h4 h5 34.Ne5 Kg7 35.Kg1 Bc5+ 36.Kf1 Ng3+ 37.Ke1 Bb4+ 38.Kd1 Bb3+ 39.Kc1 Ne2+ 40.Kb1 Nc3+ 41.Kc1 Rc2#", { 21: "brilliant", 33: "brilliant", 34: "blunder" }],
};
const factory = () => { const sf = STOCKFISH(); let cb = null; sf.onmessage = (l) => cb && cb(l); return { post: (c) => sf.postMessage(c), listen: (f) => (cb = f) }; };
(async () => {
  const pool = new R.Pool(factory, 1);
  let fails = 0;
  for (const [name, [pgn, want]] of Object.entries(games)) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const rp = R.replay(E.parseMovetext(pgn).map((m) => m.san));
    const ev = await R.analyseGame(rp, pool, "standard");
    const rv = R.classify(rp, ev, () => false);
    for (const [k, cls] of Object.entries(want)) {
      const got = rv.recs[k].cls, ok = cls === "!bad" ? !R.BAD.has(got) : got === cls;
      if (!ok) fails++;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${rv.recs[k].san}: expected ${cls}, got ${got}`);
    }
    console.log(`     ${name}: accuracy White ${rv.acc.w.toFixed(1)}, Black ${rv.acc.b.toFixed(1)}`);
  }
  process.exit(fails ? 1 : 0);
})();
