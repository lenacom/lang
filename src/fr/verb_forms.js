// ONE place that answers "which verbs can this word form belong to?" - used by the helper in
// the browser (verbs_code.js, getConjugation) and by the noun highlighter at build time
// (gender_highlight.js). It is a plain script: in the browser it is put in front of
// verbs_code.js (build_fr_verbs.js), in Node it is require()d.
//
//   const finder = createVerbFormFinder({ irregularVerbs, regularVerbs, regularVerbBases1, regularVerbBases2 });
//   finder.infinitivesOfForm("dormait")  ->  ["dormir"]
//   finder.infinitivesOfForm("vit")      ->  ["vivre", "voir"]
//   finder.infinitivesOfForm("table")    ->  undefined   (not a verb form)
//   finder.isIrregularInfinitive("aller") ->  true
//
// irregularVerbs: { infinitive: { tense: [forms] | form } } (irregular_verbs.json)
// regularVerbs:   { "1" | "2": { tense: [endings] | ending } } (regular_verbs.json)
// regularVerbBases1/2: Sets of the verb stems without "er"/"ir" (from regular_verbs1.txt/2.txt)

function createVerbFormFinder({ irregularVerbs, regularVerbs, regularVerbBases1, regularVerbBases2 }) {
  const infinitives = [];
  const formToInfinitives = {};
  const endingToVerbType = {};

  function getId(array, item) {
    const id = array.indexOf(item);
    if (id >= 0) {
      return id;
    }
    array.push(item);
    return array.length - 1;
  }

  function addMultipleValue(map, key, value) {
    if (!map[key]) {
      map[key] = [];
    }
    if (!map[key].includes(value)) {
      map[key].push(value);
    }
  }

  for (const [infinitive, data] of Object.entries(irregularVerbs)) {
    for (const [tense, forms] of Object.entries(data)) {
      const infinitiveId = getId(infinitives, infinitive);
      for (const form of Array.isArray(forms) ? forms : [forms]) {
        addMultipleValue(formToInfinitives, form, infinitiveId);
      }
    }
  }

  for (const [verbType, data] of Object.entries(regularVerbs)) {
    for (const [tense, endings] of Object.entries(data)) {
      for (const ending of Array.isArray(endings) ? endings : [endings]) {
        endingToVerbType[ending] = verbType;
      }
      if (["participe présent", "participe passé"].includes(tense)) {
        for (const agreement of ["e", "s", "es"]) {
          endingToVerbType[endings + agreement] = verbType;
        }
      }
    }
  }

  function replaceLastOccurance(text, char, replacement) {
    const index = text.lastIndexOf(char);
    return text.substring(0, index) + replacement + text.substring(index + 1);
  }

  // the infinitives of the verbs the form can belong to, or undefined
  function infinitivesOfForm(form) {
    const infinitiveIds = formToInfinitives[form];
    if (infinitiveIds !== undefined) {
      return infinitiveIds.map((id) => infinitives[id]);
    }
    for (let i = 1; i <= 8; i++) {
      const baseLength = form.length - i;
      if (baseLength >= 2) {
        const base = form.slice(0, baseLength);
        const ending = form.slice(baseLength);
        const verbType = endingToVerbType[ending];
        if (verbType) {
          const verbs = verbType === "1" ? regularVerbBases1 : regularVerbBases2;
          const bases = [base];
          if (verbType === "1") {
            if (/ell$|ett$|ge$/i.test(base)) {
              bases[1] = base.slice(0, -1);
            } else if (/èt$|èl$|èc$|èm$|èp$|èr$|ès$|èv$|èvr$/i.test(base)) {
              bases[1] = replaceLastOccurance(base, "è", "e");
            } else if (
              /èbr$|èc$|èch$|ècr$|èd$|ègl$|ègn$|ègr$|ègu$|èl$|èm$|èn$|èqu$|èr$|ès$|èt$|ètr$|èvr$|èy$/i.test(
                base,
              )
            ) {
              bases[1] = replaceLastOccurance(base, "è", "é");
            } else if (/ç$/i.test(base)) {
              bases[1] = replaceLastOccurance(base, "ç", "c");
            } else if (/ai$|oi$|ui$/i.test(base)) {
              bases[1] = replaceLastOccurance(base, "i", "y");
            }
          }
          const result = bases
            .filter((it) => verbs.has(it))
            .map((it) => it + (verbType === "1" ? "er" : "ir"));
          if (result.length) {
            return result;
          }
        }
      }
    }
    return undefined;
  }

  function isIrregularInfinitive(text) {
    return infinitives.includes(text);
  }

  return { infinitivesOfForm, isIrregularInfinitive };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { createVerbFormFinder };
}
