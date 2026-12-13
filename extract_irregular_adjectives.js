// Builds src/fr/irregular_adjectives.json: the French adjectives whose feminine
// (or plural) is not the plain "+e" / "+s", for the reference the helper panel
// shows when such an adjective is selected.
//
// Source: Lexique 3.83 (http://www.lexique.org, CC BY-SA 4.0, New, Pallier,
// Brysbaert & Ferrand), the same one that ranks the verbs. The Lexique383.tsv
// is not kept in the repository (25 MB): download Lexique383.zip, unpack it
// somewhere outside the project and run
//
//   node extract_irregular_adjectives.js path/to/Lexique383.tsv [minFrequency]
//
// An adjective is taken when its feminine singular is not the masculine + "e"
// (nouveau -> nouvelle, long -> longue, heureux -> heureuse), or its masculine
// plural is not the masculine + "s" and not the masculine itself (normal ->
// normaux). Only the lemmas of at least `minFrequency` (the mean of the
// frequency per million in films and in books, default 2) are kept, the rest
// are too rare to matter in a text.
//
// Lexique lacks some forms of the "beau" group (no feminine for "nouveau", no
// masculine singular for "vieux"), and has no liaison forms "bel", "nouvel",
// "vieil", "fol", "mol": they are added by hand in MANUAL.
//
// Result: { masculine: { f, mp?, fp?, alt? } } - f the feminine singular,
// mp the masculine plural and fp the feminine plural when they are not the
// plain "+s" / "+s after f" (and not the same as the singular for -s/-x), alt the
// masculine form before a vowel. A form that has two spellings is "a / b".
const fs = require("fs");

const file = process.argv[2];
const minFrequency = parseFloat(process.argv[3] ?? "2");
if (!file) {
  console.error("usage: node extract_irregular_adjectives.js path/to/Lexique383.tsv [minFrequency]");
  process.exit(1);
}

const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
const head = lines[0].split("\t");
const col = Object.fromEntries(head.map((name, i) => [name, i]));

const lemmas = new Map();
for (let i = 1; i < lines.length; i++) {
  if (!lines[i]) continue;
  const row = lines[i].split("\t");
  if (row[col.cgram] !== "ADJ") continue;
  const lemma = row[col.lemme];
  // a lemma written "mou,mol" is two lemmas glued together: done by hand
  if (lemma.includes(",") || lemma.includes(" ")) continue;
  let entry = lemmas.get(lemma);
  if (!entry) {
    entry = {
      frequency: (parseFloat(row[col.freqlemfilms2]) + parseFloat(row[col.freqlemlivres])) / 2,
      f: new Map(),
      mp: new Map(),
      fp: new Map(),
    };
    lemmas.set(lemma, entry);
  }
  const key = `${row[col.genre]}${row[col.nombre]}`;
  const target = { fs: entry.f, mp: entry.mp, fp: entry.fp }[key];
  if (!target) continue;
  const word = row[col.ortho];
  target.set(word, (target.get(word) ?? 0) + parseFloat(row[col.freqfilms2]) + parseFloat(row[col.freqlivres]));
}

// the forms of one kind: the most frequent, plus a second spelling that is
// used about as often
function pick(forms) {
  const sorted = [...forms].sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) return null;
  const top = sorted[0][1];
  return sorted
    .filter(([, count]) => count >= top * 0.2)
    .map(([word]) => word)
    .join(" / ");
}

const regularFeminine = (m) => (m.endsWith("e") ? m : `${m}e`);
const regularPlural = (m) => (/[sxz]$/.test(m) ? m : `${m}s`);
// the plural by the rule, for a lemma whose plural Lexique does not list
const ruleBasedPlural = (m) =>
  m.endsWith("al") ? `${m.slice(0, -2)}aux` : m.endsWith("eau") ? `${m}x` : regularPlural(m);

const result = {};
const ranked = [...lemmas].sort((a, b) => b[1].frequency - a[1].frequency);
for (const [masculine, entry] of ranked) {
  if (entry.frequency < minFrequency) continue;
  const f = pick(entry.f);
  const mp = pick(entry.mp) ?? ruleBasedPlural(masculine);
  const fp = pick(entry.fp);
  const irregularFeminine = f && f !== regularFeminine(masculine);
  const irregularPlural = mp !== regularPlural(masculine);
  if (!irregularFeminine && !irregularPlural) continue;
  const item = { f: f ?? regularFeminine(masculine) };
  if (irregularPlural) item.mp = mp;
  if (fp && fp !== `${item.f}s`) item.fp = fp;
  result[masculine] = item;
}

// what Lexique lacks (see above); "alt" is the form before a vowel
const MANUAL = {
  beau: { f: "belle", mp: "beaux", alt: "bel" },
  nouveau: { f: "nouvelle", mp: "nouveaux", alt: "nouvel" },
  vieux: { f: "vieille", alt: "vieil" },
  fou: { f: "folle", alt: "fol" },
  mou: { f: "molle", alt: "mol" },
};
for (const [masculine, item] of Object.entries(MANUAL)) {
  result[masculine] = { ...result[masculine], ...item };
}
// not a reference worth showing (vulgar / not an adjective of the text)
delete result.con;

fs.writeFileSync("./src/fr/irregular_adjectives.json", JSON.stringify(result));
console.log(`${Object.keys(result).length} adjectives, minimum frequency ${minFrequency}`);
