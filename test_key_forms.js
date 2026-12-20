// Tests for the key forms of the irregular verbs (verb_key_forms.js): the few
// forms of a verb that have to be memorised, [tense, form, 1 = learn by heart
// (red) | 0 = follows a rule (green)]. They are shown in the helper panel and on
// the learning page fr_irregular_verbs_stems.html.
//
// Run from the project root:  node test_key_forms.js
const fs = require("fs");
const { keyFormsTable, createKeyForms, FULL_CONJUGATION_ROOTS } = require("./verb_key_forms.js");

const verbs = JSON.parse(fs.readFileSync("./src/fr/irregular_verbs.json", "utf8"));
const table = keyFormsTable(verbs);

let failed = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failed++;
    console.log(`FAIL ${name}\n  got      ${a}\n  expected ${e}`);
  }
}

// a verb that follows the rules: everything is derived, the forms are the ones to check
check("tenir", table.tenir, [
  ["présent", "je tiens", 0],
  ["présent", "nous tenons", 0],
  ["présent", "ils tiennent", 0],
  ["futur", "je tiendrai", 0],
  ["participe passé", "tenu", 0],
  ["passé simple", "je tins", 0],
]);
// a verb with a prefix has the forms of its own (j'apprends), and the colours of its family root (prendre)
check("apprendre: own forms, elision", table.apprendre, [
  ["présent", "j’apprends", 0],
  ["présent", "nous apprenons", 0],
  ["présent", "ils apprennent", 0],
  ["participe passé", "appris", 1],
  ["passé simple", "j’appris", 0],
]);
check("prendre: the same colours", table.prendre.map((it) => it[2]), table.apprendre.map((it) => it[2]));
// présent like the 1st group: only "je" (no "nous" either)
check("ouvrir", table.ouvrir, [
  ["présent", "j’ouvre", 0],
  ["participe passé", "ouvert", 0],
]);
// passé simple is shown only when it is NOT nous présent with -ons -> -is
const psOf = (n) => (table[n] || []).find((it) => it[0] === "passé simple");
check("ps hidden: rendre (nous rendons -> je rendis)", psOf("rendre"), undefined);
check("ps hidden: partir", psOf("partir"), undefined);
check("ps shown: prendre (je pris)", psOf("prendre") && psOf("prendre")[1], "je pris");
check("ps shown: mettre (je mis)", psOf("mettre") && psOf("mettre")[1], "je mis");
check("ps shown: dire (je dis)", psOf("dire") && psOf("dire")[1], "je dis");
check("ps shown: voir (je vis)", psOf("voir") && psOf("voir")[1], "je vis");
// a participe passé of a verb that takes être is marked: venir and all reflexive verbs; prévenir takes avoir
check("venir: (être)", table.venir.find((it) => it[0] === "participe passé"), ["participe passé", "venu (être)", 0]);
check("revenir: (être)", table.revenir.find((it) => it[0] === "participe passé")[1], "revenu (être)");
check("prévenir: avoir, no mark", table["prévenir"].find((it) => it[0] === "participe passé")[1], "prévenu");
check("a reflexive verb: (être)", table["se repentir"].find((it) => it[0] === "participe passé")[1], "repenti (être)");
check("a verb with avoir: no mark", table.tenir.find((it) => it[0] === "participe passé")[1], "tenu");
check("a reflexive verb keeps its pronoun",table["se repentir"][0], ["présent", "je me repens", 0]);
// the h of haïr is aspirated: no elision (je hais, not j’hais)
check("haïr: no elision before the aspirated h", table["haïr"].slice(0, 3).map((it) => it[1]), ["je hais", "nous haïssons", "haï"]);
// a defective verb: what it has
check("falloir", table.falloir.map((it) => it[1]), ["il faut", "il faudra", "fallu", "qu’il faille", "il fallut"]);

// the verbs that are learnt whole have no key forms, and neither have their prefixed verbs
for (const root of FULL_CONJUGATION_ROOTS) check(`no key forms: ${root}`, root in table, false);
const kf = createKeyForms(verbs);
const ofFaire = Object.keys(verbs).filter((it) => kf.fam[it] === "faire");
check("no key forms: the prefixed verbs of faire", ofFaire.some((it) => it in table), false);
check("the family of faire is there", ofFaire.includes("satisfaire"), true);

// the shape of the whole table
const entries = Object.entries(table);
check("most of the irregular verbs have key forms", entries.length > 300, true);
check("every entry: tense, form, 0|1",
  entries.every(([, list]) => list.length > 0 && list.every(([tense, form, red]) =>
    typeof tense === "string" && tense && typeof form === "string" && form && (red === 0 || red === 1))),
  true);
check("both colours are used", [entries.some(([, l]) => l.some((it) => it[2] === 1)), entries.some(([, l]) => l.some((it) => it[2] === 0))], [true, true]);

console.log(failed ? `\n${failed} test(s) FAILED` : "all key forms tests passed");
process.exit(failed ? 1 : 0);
