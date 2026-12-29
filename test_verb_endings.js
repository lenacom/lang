// Tests of src/fr/verb_endings.js: the bold ending of a verb form.
const { markVerbEnding } = require("./src/fr/verb_endings.js");
let fail = 0;
function eq(args, want) {
  const got = markVerbEnding(...args).join("|");
  if (got !== want) { fail++; console.log("FAIL", JSON.stringify(args), "->", got, "expected", want); }
}
// regular and irregular verbs
eq(["je tiens", "p", 0], "je tien|s");
eq(["pris", "ppa", 0], "pr|is");
eq(["nous rendons", "p", 3], "nous rend|ons");
// être, avoir, aller, faire: only the endings of regular verbs (-ons, -ez, -s, -t, -ent), the rest is learnt whole
eq(["nous avons", "p", 3, "avoir"], "nous av|ons");
eq(["vous avez", "p", 4, "avoir"], "vous av|ez");
eq(["ils ont", "p", 5, "avoir"], "ils ont|");
eq(["tu as", "p", 1, "avoir"], "tu as|");
eq(["je vais", "p", 0, "aller"], "je vais|");
eq(["tu vas", "p", 1, "aller"], "tu vas|");
eq(["je suis", "p", 0, "être"], "je suis|");
eq(["il est", "p", 2, "être"], "il est|");
eq(["tu es", "p", 1, "être"], "tu es|");
eq(["nous sommes", "p", 3, "être"], "nous sommes|");
eq(["vous êtes", "p", 4, "être"], "vous êtes|");
eq(["ils sont", "p", 5, "être"], "ils sont|");
eq(["vous faites", "p", 4, "faire"], "vous faites|");
eq(["nous faisons", "p", 3, "faire"], "nous fais|ons");
eq(["ils font", "p", 5, "faire"], "ils font|");
eq(["nous allons", "p", 3, "aller"], "nous all|ons");
eq(["ils vont", "p", 5, "aller"], "ils vont|");
eq(["que nous ayons", "s", 3, "avoir"], "que nous ay|ons");
eq(["que vous soyez", "s", 4, "être"], "que vous soy|ez");
eq(["faites", "im", 2, "faire"], "faites|");
eq(["allez", "im", 2, "aller"], "all|ez");
eq(["vous refaites", "p", 4, "refaire"], "vous refaites|");
// savoir ends with "avoir" but is not avoir
eq(["vous savez", "p", 4, "savoir"], "vous sav|ez");
eq(["ils savent", "p", 5, "savoir"], "ils sav|ent");
console.log(fail ? fail + " failed" : "all verb endings tests passed");
process.exit(fail ? 1 : 0);
