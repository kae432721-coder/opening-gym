const C = require(__dirname + "/../../docs/engine.js");
const GAMBITS = require(__dirname + "/../../docs/gambits.js");
// the built-in courses plus one course per gambit, made the same way the app makes them
const COURSES = require(__dirname + "/../../docs/courses.js").concat(GAMBITS.map((g) => ({ id: "gb-" + g.id, name: g.name, side: g.side, kind: "repertoire", lines: g.lines })));
for (const g of GAMBITS) {
  const b = new (require(__dirname + "/../../docs/engine.js").Board)();
  for (const s of g.moves.split(" ")) { try { b.push(b.parse(s)); } catch (e) { console.log("ILLEGAL gambit position", g.id, s); process.exitCode = 1; } }
  if (typeof g.ev !== "number") { console.log("no evaluation for", g.id); process.exitCode = 1; }
}
let errors = 0, cards = 0, lines = 0, comments = 0;
const ids = new Set();
function parseLine(line) {
  const parts = line.pgn.split("|");
  const setup = parts.length > 1 ? C.parseMovetext(parts[0]) : [];
  const rest = C.parseMovetext(parts.length > 1 ? parts[1] : parts[0]);
  return { all: setup.concat(rest), start: setup.length };
}
for (const c of COURSES) {
  if (ids.has(c.id)) { console.log("dup id", c.id); errors++; } ids.add(c.id);
  const answers = new Map();
  for (const line of c.lines) {
    lines++;
    const side = line.side || c.side;
    const { all, start } = parseLine(line);
    const b = new C.Board();
    for (let i = 0; i < all.length; i++) {
      const mv = all[i];
      let m;
      try { m = b.parse(mv.san); } catch (e) { console.log(`ILLEGAL ${c.id} / ${line.name}: ply ${i + 1} ${mv.san}: ${e.message}`); errors++; break; }
      const san = b.san(m);
      if (san !== mv.san) { console.log(`SAN MISMATCH ${c.id} / ${line.name}: wrote ${mv.san}, engine says ${san}`); errors++; }
      if (mv.comment) comments++;
      const mine = (i % 2 === 0) === (side === "w");
      if (mine && i >= start) {
        cards++;
        if (c.kind === "repertoire") {
          const key = b.epd();
          if (answers.has(key) && answers.get(key).san !== san) { console.log(`CONFLICT ${c.id}: ${line.name} plays ${san} but ${answers.get(key).line} plays ${answers.get(key).san} at ${C.numbered(all.slice(0, i).map(x => x.san))}`); errors++; }
          answers.set(key, { san, line: line.name });
        }
      }
      b.push(m);
    }
    if (/mate/i.test(line.pgn) && /#/.test(line.pgn)) {
      if (!b.moves().length && b.inCheck()) {} else { console.log("NOT MATE at end:", line.name); errors++; }
    }
    if (all.length - start < 1) { console.log("no drill moves:", line.name); errors++; }
  }
  if (c.kind === "repertoire") console.log(`${c.id.padEnd(14)} ${String(c.lines.length).padStart(2)} lines, ${answers.size} unique positions to learn`);
  else console.log(`${c.id.padEnd(14)} ${String(c.lines.length).padStart(2)} lines (pack)`);
}
console.log(`\n${COURSES.length} courses, ${lines} lines, ${cards} learner moves, ${comments} explanations, ${errors} problems`);
process.exit(errors ? 1 : 0);
