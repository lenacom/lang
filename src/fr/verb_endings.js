// Splits a verb form into the part before the ending and the ending itself, for the
// learning page build_verb_stems_doc.js (the ending is shown in bold).
//   markVerbEnding("je tiens", "p", 0)  ->  ["je tien", "s"]
//   markVerbEnding("pris", "ppa", 0)    ->  ["pr", "is"]
// text may start with pronouns ("qu’il se repent"): only the last word is split.
// k is the tense key of the page ("p", "i", "f", "c", "s", "si", "ps", "im", "ppr",
// "ppa"), idx the position in the array of that tense (for the impératif: tu, nous, vous).
// No ending found (or nothing would be left of the stem): the ending is "".
// The file is also pasted into the page, so it is written in plain ES5.
// For être, avoir, aller, faire and their compounds (s'en aller, refaire; the fourth argument, the infinitive) only the endings of the regular verbs are marked:
// -s/-t, -ons, -ez, -ent in the present, -e/-s/-ons/-ez in the imperative; suis, sommes, êtes, sont, vont, faites… are learnt whole.
function markVerbEnding(text, k, idx, verb) {
  var ENDINGS = {
    p: [/(?:es|e|s|x)$/, /(?:es|s|x)$/, /(?:e|t|d|c|ït)$/, /ons$/, /(?:ez|es)$/, /(?:ent|ont)$/],
    i: [/ais$/, /ais$/, /ait$/, /ions$/, /iez$/, /aient$/],
    c: [/ais$/, /ais$/, /ait$/, /ions$/, /iez$/, /aient$/],
    f: [/ai$/, /as$/, /a$/, /ons$/, /ez$/, /ont$/],
    s: [/e$/, /es$/, /e$/, /ions$/, /iez$/, /ent$/],
    ps: [/(?:ai|[iïuû]s|ins)$/, /(?:as|[iïuû]s|ins)$/, /(?:a|[iïuû]t|int)$/, /(?:[âîïû]mes|înmes)$/, /(?:[âîïû]tes|întes)$/, /(?:èrent|[iï]rent|[uû]rent|inrent)$/],
    si: [/(?:in|[aiïuû])sse$/, /(?:in|[aiïuû])sses$/, /(?:[âîïû]t|[âîû]nt)$/, /(?:in|[aiïuû])ssions$/, /(?:in|[aiïuû])ssiez$/, /(?:in|[aiïuû])ssent$/],
    im: [/(?:es|e|s)$/, /ons$/, /(?:ez|es)$/],
    ppr: [/ant$/],
    ppa: [/(?:ert|int|ous|is|it|us|os|é|û|ï|i|u)$/],
  };
  if (verb && /(?:^|[ ’'])(?:être|avoir|aller)$|faire$/.test(verb)) {
    ENDINGS.p = [/s$/, /(?:es|s)$/, /t$/, /ons$/, /ez$/, /ent$/];
    if (/(?:^|[ ’'])être$/.test(verb)) { ENDINGS.p[0] = ENDINGS.p[2] = /(?!)/; } // je suis, il est: no ending
    if (/(?:^|[ ’'])aller$/.test(verb)) { ENDINGS.p[0] = ENDINGS.p[1] = /(?!)/; } // je vais, tu vas
    if (/(?:^|[ ’'])avoir$/.test(verb)) { ENDINGS.p[1] = /(?!)/; } // tu as
    ENDINGS.s = [/e$/, /es$/, /e$/, /(?:ions|ons)$/, /(?:iez|ez)$/, /ent$/];
    ENDINGS.im = [/(?:es|e|s)$/, /ons$/, /ez$/];
  }
  var m = text.match(/^(.*?)([^ ’]+)$/);
  var rules = ENDINGS[k];
  var re = rules && (rules.length === 1 ? rules[0] : rules[idx]);
  var e = re && m && m[2].match(re);
  if (!e || e.index === 0) return [text, ""];
  return [m[1] + m[2].slice(0, e.index), e[0]];
}
if (typeof module !== "undefined") module.exports = { markVerbEnding };
