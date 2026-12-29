// Adds the regular verbs of Lexique 3 (src/fr/frequent_verbs_lexique.txt) that are not yet in
// src/fr/regular_verbs1.txt (-er) / regular_verbs2.txt (-ir) or in irregular_verbs.json.
// Those two lists were collected from the 50 000 most frequent WORDS (extract_fr_regular_verbs.js),
// so a verb none of whose forms is frequent - "ruisseler", "agenouiller" - was missing, and the
// helper could not conjugate it or tell which verb a form belongs to.
//
// Whether a verb is really regular comes from the Lefff conjugation class (column 2 of v.ilex):
//   -er: "v-er:*" (std, dbl: appeler-type) and v9 / v10 (-ayer / -oyer-type: "essayer", "octroyer"),
//   -ir: "v-ir2" (finir-type, -issons).
// Verbs of the third group are NOT added: they need a table in irregular_verbs.json.
//
// Usage:  node extend_regular_verbs.js <folder with Lefff v.ilex>        (idempotent)

const fs = require("fs");
const path = require("path");

const lefffDir = process.argv[2];
if (!lefffDir) {
  console.error("usage: node extend_regular_verbs.js <folder with Lefff v.ilex>");
  process.exit(1);
}

const fr = path.join(__dirname, "src/fr");
const readLines = (file) => fs.readFileSync(path.join(fr, file), "utf8").split(/\r?\n/).filter((l) => l.trim());
const irregular = JSON.parse(fs.readFileSync(path.join(fr, "irregular_verbs.json"), "utf8"));
const list1 = readLines("regular_verbs1.txt").map((l) => l.trim());
const list2 = readLines("regular_verbs2.txt").map((l) => l.trim());
const known = new Set([...list1, ...list2, ...Object.keys(irregular)]);

const classes = new Map(); // lemma -> Set of conjugation classes
for (const file of ["v.ilex", "v_new.ilex", "v-phd.ilex", "vC1pC2.ilex", "vC1pN2.ilex"]) {
  const full = path.join(lefffDir, file);
  if (!fs.existsSync(full)) continue;
  for (const line of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
    const cols = line.split("\t");
    if (line.startsWith("#") || cols.length < 3) continue;
    if (!classes.has(cols[0])) classes.set(cols[0], new Set());
    classes.get(cols[0]).add(cols[1]);
  }
}

const isRegularEr = (verb) => [...(classes.get(verb) || [])].every((c) => /^(v-er|v9$|v10$)/.test(c));
const isRegularIr = (verb) => [...(classes.get(verb) || [])].every((c) => c === "v-ir2");

const add1 = [];
const add2 = [];
for (const line of readLines("frequent_verbs_lexique.txt")) {
  if (line.startsWith("#")) continue;
  const verb = line.trim().split(/\s+/)[1];
  if (!verb || known.has(verb) || !classes.has(verb)) continue;
  if (/er$/.test(verb) && isRegularEr(verb)) add1.push(verb);
  else if (/ir$/.test(verb) && isRegularIr(verb)) add2.push(verb);
}

// CRLF between lines and no empty last line: build_fr_verbs.js reads every line as a verb
const write = (file, existing, added) =>
  fs.writeFileSync(path.join(fr, file), existing.concat(added).join("\r\n"));
write("regular_verbs1.txt", list1, add1);
write("regular_verbs2.txt", list2, add2);
console.log(`added ${add1.length} verbs in -er and ${add2.length} in -ir`);
