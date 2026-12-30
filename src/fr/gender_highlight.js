const fs = require("fs");
const path = require("path");

const GENDER_ARTICLES = new Set([
  "un", "une", "le", "la", "du", "au", "son", "sa", "ce", "cet", "cette",
  "aucun", "aucune", "ma", "ta", "mon", "ton", "tout", "toute", "tous", "toutes",
  "quel", "quelle", "quels", "quelles",
]);
// numbers above "un"/"une" don't inflect for gender in French
const FRENCH_NUMBER_WORDS = [
  "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "dix-sept", "dix-huit", "dix-neuf",
  "vingt", "vingt-et-un", "vingt-deux", "vingt-trois", "vingt-quatre",
  "vingt-cinq", "vingt-six", "vingt-sept", "vingt-huit", "vingt-neuf",
  "trente", "trente-et-un", "trente-deux", "trente-trois", "trente-quatre",
  "trente-cinq", "trente-six", "trente-sept", "trente-huit", "trente-neuf",
  "quarante", "quarante-et-un", "quarante-deux", "quarante-trois",
  "quarante-quatre", "quarante-cinq", "quarante-six", "quarante-sept",
  "quarante-huit", "quarante-neuf",
  "cinquante", "cinquante-et-un", "cinquante-deux", "cinquante-trois",
  "cinquante-quatre", "cinquante-cinq", "cinquante-six", "cinquante-sept",
  "cinquante-huit", "cinquante-neuf",
  "soixante", "soixante-et-un", "soixante-deux", "soixante-trois",
  "soixante-quatre", "soixante-cinq", "soixante-six", "soixante-sept",
  "soixante-huit", "soixante-neuf",
  "soixante-dix", "soixante-et-onze", "soixante-douze", "soixante-treize",
  "soixante-quatorze", "soixante-quinze", "soixante-seize",
  "soixante-dix-sept", "soixante-dix-huit", "soixante-dix-neuf",
  "quatre-vingts", "quatre-vingt", "quatre-vingt-un", "quatre-vingt-deux",
  "quatre-vingt-trois", "quatre-vingt-quatre", "quatre-vingt-cinq",
  "quatre-vingt-six", "quatre-vingt-sept", "quatre-vingt-huit",
  "quatre-vingt-neuf",
  "quatre-vingt-dix", "quatre-vingt-onze", "quatre-vingt-douze",
  "quatre-vingt-treize", "quatre-vingt-quatorze", "quatre-vingt-quinze",
  "quatre-vingt-seize", "quatre-vingt-dix-sept", "quatre-vingt-dix-huit",
  "quatre-vingt-dix-neuf",
  "cent",
];
// Yandex tags these purely as nouns ("nn"), with no "adj" entry at all,
// even though "troisième jour" uses "troisième" adjectivally (modifying
// "jour") just as much as "grand" modifies a noun elsewhere - without this,
// the ordinal gets treated as an unambiguous direct match and the search
// stops before ever reaching the real noun that follows it. "premier" is
// the one ordinal Yandex does tag "adj" for, so it already works without
// being listed here. "tel"/"telle" are the same case ("de tels miracles",
// "un tel homme") - kept as a fallback rather than excluded outright, since
// they are also a real noun in "chez un tel" (so-and-so). Plurals are listed
// explicitly because this is checked against the word as written, before
// the singular lookup.
// Also listed: the common adjectives that stand BEFORE their noun ("sa
// propre salive", "une belle journée"). The dictionary often lists them as
// nouns too ("propre", "grand"), which makes them look the same as a real
// noun that happens to double as an adjective ("maître") - but unlike
// those, they are the modifier whenever a word follows them in the phrase,
// so a verb-ambiguous noun right after one ("salive", "pouvoir") is the
// head noun (see fallbackUntagged in highlightNounGender)
// Very rough lemma guesses for an inflected adjective ("prochaine" -> "prochain").
// Only used where anything adjective-like is good enough (last-resort branch).
function adjectiveLemmaCandidates(word) {
  const out = [];
  const add = (w) => { if (w.length > 2 && w !== word) out.push(w); };
  if (word.endsWith("es")) add(word.slice(0, -2));
  if (/[sex]$/u.test(word)) add(word.slice(0, -1));
  if (word.endsWith("ne")) add(word.slice(0, -2) + "n");
  if (word.endsWith("nne")) add(word.slice(0, -3) + "n");
  if (word.endsWith("lle")) add(word.slice(0, -3) + "l");
  if (word.endsWith("tte")) add(word.slice(0, -3) + "t");
  if (word.endsWith("ère")) add(word.slice(0, -3) + "er");
  if (word.endsWith("euse")) add(word.slice(0, -4) + "eux");
  if (word.endsWith("ive")) add(word.slice(0, -3) + "if");
  if (/ales?$/u.test(word)) add(word.replace(/ales?$/u, "al"));
  return out;
}

const UNTAGGED_ADJECTIVE_WORDS = new Set([
  "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième",
  "huitième", "neuvième", "dixième", "onzième", "douzième",
  "tel", "telle", "tels", "telles",
  "haut", "haute", "hauts", "hautes",
  "propre", "propres",
  "beau", "bel", "belle", "beaux", "belles",
  "grand", "grande", "grands", "grandes",
  "petit", "petite", "petits", "petites",
  "bon", "bonne", "bons", "bonnes",
  "meilleur", "meilleure", "meilleurs", "meilleures",
  "mauvais", "mauvaise", "mauvaises",
  "vieux", "vieil", "vieille", "vieilles",
  "jeune", "jeunes",
  "autre", "autres",
  "même", "mêmes",
  "seul", "seule", "seuls", "seules",
  "pauvre", "pauvres",
  "saint", "sainte", "saints", "saintes",
  "nouveau", "nouvel", "nouvelle", "nouveaux", "nouvelles",
  "premier", "première", "premiers", "premières",
  "dernier", "dernière", "derniers", "dernières",
]);
// the adjectives of the list above in forms that are feminine and nothing else
// ("bonne", "belles"): right in front of a noun they give its gender when no
// article does ("de bonnes nouvelles")
const FEMININE_ADJECTIVE_FORMS = new Set([
  "haute", "hautes", "telle", "telles", "belle", "belles", "grande", "grandes",
  "petite", "petites", "bonne", "bonnes", "meilleure", "meilleures",
  "mauvaise", "mauvaises", "vieille", "vieilles", "seule", "seules",
  "sainte", "saintes", "nouvelle", "nouvelles",
  "première", "premières", "dernière", "dernières",
]);
// gender-neutral - trigger a noun search, but never reveal m/f themselves
const PLURAL_ARTICLES = new Set([
  "les", "des", "ses", "ces", "mes", "tes", "votre", "notre", "vos", "nos",
  "leur", "leurs", "aux", "quelques", "plusieurs",
  "certains", "certaines", "divers", "diverses",
  ...FRENCH_NUMBER_WORDS,
]);
const ARTICLE_GENDER = {
  un: "m", une: "f", le: "m", la: "f", du: "m", au: "m", son: "m", sa: "f",
  ce: "m", cet: "m", cette: "f", aucun: "m", aucune: "f",
  ma: "f", ta: "f", mon: "m", ton: "m",
  tout: "m", toute: "f", tous: "m", toutes: "f",
  quel: "m", quelle: "f", quels: "m", quelles: "f",
};
// "mon"/"ton"/"son" also stand in for "ma"/"ta"/"sa" right before a
// vowel/mute-h-initial feminine noun (euphony, e.g. "mon amie") - see the
// VOWEL_START_RE check below
const POSSESSIVE_VOWEL_EXCEPTION = new Set(["son", "mon", "ton"]);
// a possessive/demonstrative determiner can never sit in front of a verb, so
// the word after it is guaranteed to be a noun phrase - even a verb-ambiguous
// candidate ("sa salive", "ses larmes", "ces œuvres") should be trusted
// rather than discarded (see the mustBeNoun fallback tier below). "leur" is
// left out on purpose: it is also an invariable indirect-object pronoun ("il
// leur parle"), which can sit right in front of a verb - "leurs" is safe,
// since the pronoun never takes an "s" (the possessive pronoun "les leurs"
// is followed by a pure verb at worst, which already ends the search). "ce"
// is handled separately (see CE_PRONOUN_VERBS): unlike "cet"/"cette"/"ces"
// it is also a pronoun
const NOUN_GUARANTEEING_DETERMINERS = new Set([
  "sa", "son", "ses", "ma", "mon", "mes", "ta", "ton", "tes",
  "notre", "nos", "votre", "vos", "leurs",
  "cet", "cette", "ces",
  // "des" is "de" + "les" or the indefinite plural article, "aux" is "à" +
  // "les" - when "les" is a pronoun ("de les voir") it does not contract, so
  // neither can ever stand in front of a verb; "quelques" is a determiner only
  "des", "aux", "quelques",
  // always a determiner ("chaque nuit", "diverses tâches")
  "chaque", "divers", "diverses",
]);
// "plusieurs"/"certains"/"certaines" are determiners ("plusieurs tâches") but
// also pronouns ("plusieurs sont venus", "certains disent"). A pronoun is
// followed by a verb, which ends in -nt, never in -s/-x, so a word in -s/-x
// right after them is the noun even when it is also a verb form ("tâches")
const QUANTIFIER_PRONOUN_FORMS = new Set(["plusieurs", "certains", "certaines"]);
const FRENCH_NUMBER_WORD_SET = new Set(FRENCH_NUMBER_WORDS);
// prepositions that are not triggers of their own but behind which a number is
// a determiner
const NUMBER_PREPOSITIONS = new Set(["dans", "sous", "vers", "chez", "parmi", "depuis"]);
// "quel"/"quelle"/"quels"/"quelles" are determiners ("de quelle mort") but,
// like "ce", can be followed by être ("quel est ton nom") - handled together
// with "ce" below
const QUEL_FORMS = new Set(["quel", "quelle", "quels", "quelles"]);
// "tout"/"toute"/"tous"/"toutes" give the gender of a following noun ("toute
// personne", "toutes choses"), but are just as often a floating quantifier
// ("vous n’êtes pas tous purs") - the word after them is then a predicate
// adjective, never the noun. So only a word that is a noun for sure counts
// after them: no adjective fallback, and no adjective used as a noun
const TOUT_FORMS = new Set(["tout", "toute", "tous", "toutes"]);
// finite forms of être/avoir/aller - the dictionary also lists some of them as
// nouns ("est" = east, "a" = the letter), but right after a noun phrase they
// are the verb ("le maître est ici"), so beyond the first word after the
// article they must never be picked as the verb-ambiguous last-resort noun
const AUXILIARY_VERB_FORMS = new Set([
  "est", "es", "suis", "sommes", "êtes", "sont", "étais", "était", "étions",
  "étiez", "étaient", "fut", "fus", "furent", "sera", "serai", "seras",
  "serons", "serez", "seront", "serait", "seraient", "soit", "soient", "sois",
  "soyons", "soyez", "ai", "as", "a", "avons", "avez", "ont", "avais",
  "avait", "avions", "aviez", "avaient", "aura", "aurai", "auras", "aurons",
  "aurez", "auront", "aurait", "auraient", "va", "vas", "vont",
]);
// "ce" is a determiner ("ce miracle") but also the pronoun of "ce sont", "ce
// fut", "ce n’est pas" - in those the next word is a form of être/pouvoir/
// devoir/sembler, which for words like "est" (the noun "east") would
// otherwise pass as a verb-ambiguous noun
const CE_PRONOUN_VERBS = new Set([
  "est", "sont", "sera", "serait", "seront", "seraient", "fut", "furent",
  "était", "étaient", "soit", "soient", "peut", "pouvait", "doit", "devait",
  "semble", "semblait",
]);
// closed-class words that can never themselves be the noun - without this,
// a lookahead landing on one of them can pick up a bogus noun sense Yandex
// returns for an accent-insensitive homograph (e.g. "de" matched as "dé")
const STOPWORDS = new Set([
  "et", "y", "se", "ne", "pas", "que", "qui", "dont", "où",
  "lui",
  "nous", "vous", "il", "elle", "ils", "elles", "on", "je", "tu", "moi",
  "toi", "car", "donc", "mais", "ou", "si", "comme",
  "sous", "dans", "chez", "vers",
  "après", "avant", "pendant", "depuis",
]);
// these don't reveal gender, but the word right after them is worth
// checking too - unlike articles, only the immediate next word counts
// (no 3-word adjective lookahead), since there's no agreement to confirm
const PREPOSITION_TRIGGERS = new Set([
  "à", "de", "entre", "sans", "par", "sur", "avec", "en", "chaque", "pour",
  "quelque", "contre", "ni",
]);
// the dictionary lists a noun like "crainte" as a verb too, only because it is
// the feminine past participle of "craindre". Right behind an object pronoun
// ("la", "le", "les") a participle can never stand (it comes after the
// auxiliary: "je l’ai crainte"), so there the word is a noun. A participle
// spelled like a finite form of a verb ("mise": miser, "eus": avoir) is no
// such proof and is left out. Built from the conjugation tables of the irregular
// verbs; the regular -er participles are the -é family (PAST_PARTICIPLE_ENDING_RE)
const IRREGULAR_VERBS = JSON.parse(
  fs.readFileSync(path.join(__dirname, "irregular_verbs.json"), "utf8"),
);
// "which verbs can this form belong to?" - the same code as the helper in the browser
// (verb_forms.js). With the verbs that never take a direct object (intransitive_verbs.txt,
// built from Lefff) it tells that "le/la/les" in front of such a form is an article
const { createVerbFormFinder } = require("./verb_forms.js");
const readVerbLines = (file) =>
  fs
    .readFileSync(path.join(__dirname, file), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith("#"));
const VERB_FORM_FINDER = createVerbFormFinder({
  irregularVerbs: IRREGULAR_VERBS,
  regularVerbs: JSON.parse(fs.readFileSync(path.join(__dirname, "regular_verbs.json"), "utf8")),
  regularVerbBases1: new Set(readVerbLines("regular_verbs1.txt").map((it) => it.trim().slice(0, -2))),
  regularVerbBases2: new Set(readVerbLines("regular_verbs2.txt").map((it) => it.trim().slice(0, -2))),
});
// every verb lemma of Lexique 3 ("rank lemma frequency" lines)
const LEXIQUE_VERB_LEMMAS = new Set(readVerbLines("frequent_verbs_lexique.txt").map((it) => it.split(/\s+/)[1]));
const INTRANSITIVE_VERBS = new Set(readVerbLines("intransitive_verbs.txt").map((it) => it.split(" ")[0]));
// every verb the form can belong to takes no direct object ("dort", "rire", "dîner"; but
// not "vit": vivre, and also voir)
const PLAIN_ARTICLE_RE = /^[^\p{L}’']*(le|la|les|l[’'])(?![\p{L}])/iu;
function isIntransitiveOnlyForm(word) {
  // the finder knows conjugated forms only, the infinitive itself is looked up directly
  const infinitives = [
    ...(VERB_FORM_FINDER.infinitivesOfForm(word) ?? []),
    ...(INTRANSITIVE_VERBS.has(word) ? [word] : []),
  ];
  return infinitives.length > 0 && infinitives.every((infinitive) => INTRANSITIVE_VERBS.has(infinitive));
}
// AGREEING_PARTICIPLE_ONLY_FORMS are the same without the bare masculine
// participle ("craint", "fait"): "il a fait" is the verb, whereas "il a crainte"
// is the noun - a participle takes an agreement ending only when its object
// stands in front of the auxiliary ("la peur qu’il a crainte"), which is rare
const { PARTICIPLE_ONLY_FORMS, AGREEING_PARTICIPLE_ONLY_FORMS, ALL_PARTICIPLE_FORMS } = (() => {
  const participles = new Set();
  const agreeing = new Set();
  const finite = new Set();
  for (const tenses of Object.values(IRREGULAR_VERBS)) {
    for (const [tense, forms] of Object.entries(tenses)) {
      for (const form of Array.isArray(forms) ? forms : [forms]) {
        if (tense === "participe passé") {
          participles.add(form);
          for (const ending of ["e", "s", "es"]) {
            participles.add(form + ending);
            agreeing.add(form + ending);
          }
        } else if (tense !== "participe présent") {
          finite.add(form);
        }
      }
    }
  }
  const withoutFinite = (set) => new Set([...set].filter((form) => !finite.has(form)));
  return {
    PARTICIPLE_ONLY_FORMS: withoutFinite(participles),
    AGREEING_PARTICIPLE_ONLY_FORMS: withoutFinite(agreeing),
    // every participle, also the ones spelled like a finite form ("pris", "dit",
    // "mis"): right behind a form of avoir/être that is what they are
    ALL_PARTICIPLE_FORMS: participles,
  };
})();

// a form of avoir ("il a soif", "j’ai faim", "ils ont peur", "n’ayez pas peur",
// "elle aura honte", "sans avoir peur") is a trigger of its own kind: only the
// FIRST word after it is checked, and only when it is an unambiguous noun - a
// word that is also an adjective or a verb form ("il a chaud", "il a fait",
// "il a été") is left alone, since the word after "a" is far more often a
// participle or an adverb than a noun.
const AVOIR_FORMS = new Set([
  "ai", "as", "a", "avons", "avez", "ont",
  "avais", "avait", "avions", "aviez", "avaient",
  "eus", "eut", "eûmes", "eûtes", "eurent",
  "aurai", "auras", "aura", "aurons", "aurez", "auront",
  "aurais", "aurait", "aurions", "auriez", "auraient",
  "aie", "aies", "ait", "ayons", "ayez", "aient",
  "eusse", "eusses", "eût", "eussions", "eussiez", "eussent",
  "avoir", "ayant", "eu", "eue", "eues",
]);
// a form of être works the same way for the noun of a status or a profession that
// stands without an article ("il était prophète", "elle était veuve", "ils sont
// frères"): only the first word after it, and only an unambiguous noun. Not "été"
// and "étant" (the noun "été" = summer follows "a" as in "il a été")
const ETRE_FORMS = new Set([
  "suis", "es", "est", "sommes", "êtes", "sont",
  "étais", "était", "étions", "étiez", "étaient",
  "fus", "fut", "fûmes", "fûtes", "furent",
  "serai", "seras", "sera", "serons", "serez", "seront",
  "serais", "serait", "serions", "seriez", "seraient",
  "sois", "soit", "soyons", "soyez", "soient",
  "fusse", "fusses", "fût", "fussions", "fussiez", "fussent",
  "être",
]);
// faire builds the same kind of bare-noun phrase as avoir ("il fera honneur à sa
// famille", "ça fait peur", "faire attention", "il fait nuit", "cela fait plaisir"),
// so its forms are handled exactly like the forms of avoir: only the first word
// after it, only an unambiguous noun ("il fait chaud", "ça fait venir" stay alone)
const FAIRE_FORMS = new Set([
  "fais", "fait", "faisons", "faites", "font",
  "faisais", "faisait", "faisions", "faisiez", "faisaient",
  "fis", "fit", "fîmes", "fîtes", "firent",
  "ferai", "feras", "fera", "ferons", "ferez", "feront",
  "ferais", "ferait", "ferions", "feriez", "feraient",
  "fasse", "fasses", "fassions", "fassiez", "fassent",
  "fisse", "fisses", "fît", "fissions", "fissiez", "fissent",
  "faire", "faisant",
]);
const FAIRE_INFINITIVE_RE = /(?:er|ir|re|oir)$/u;
// a short form is also another word when written with a capital: a capital
// "A" opening a sentence is the preposition "à", so only the lowercase
// spelling counts ("Est" = the east, "Es" ...)
const AVOIR_LOWERCASE_ONLY = new Set(["a", "as", "ai", "eu", "es", "est"]);
// "j’ai" and "n’ai" carry the pronoun/negation fused to the verb ("n’ayez")
const AVOIR_ELISION_RE = /^[jn]['’]/iu;
const AVOIR_INVERSION_RE = /-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles)$/iu;
// the particle of a negation that follows avoir: "n’ayez PAS peur", "il n’a
// JAMAIS honte", "je n’ai PLUS faim"
const NEGATION_ADVERBS = new Set(["pas", "plus", "jamais", "point", "guère"]);

// null when the token is not a form of avoir that can introduce a bare noun,
// otherwise { negated } - in a negated clause the noun comes after the
// negation particle ("n’a pas peur"); without one the word right after avoir
// is a pronoun ("je n’ai personne", "il n’y a personne") and nothing counts
function isAvoirTrigger(tokens, i) {
  const bare = tokens[i].replace(CLEAN_RE, "");
  // "aurais-je crainte ?", "avez-vous peur ?", "a-t-il honte ?": the subject
  // pronoun fused behind the verb
  const form = bare.replace(AVOIR_ELISION_RE, "").replace(AVOIR_INVERSION_RE, "");
  const lower = form.toLowerCase();
  if (!AVOIR_FORMS.has(lower) && !ETRE_FORMS.has(lower) && !FAIRE_FORMS.has(lower)) {
    return null;
  }
  if (AVOIR_LOWERCASE_ONLY.has(lower) && form !== lower) return null;
  let negated = /^n['’]/iu.test(bare);
  // a negation that is already closed in front of avoir belongs to another
  // verb ("tu ne dois PAS avoir peur"): avoir itself is not negated then
  let particleSeen = false;
  let seen = 0;
  for (let k = i - 1; k >= 0 && seen < 3; k--) {
    if (/^\s+$/.test(tokens[k])) continue;
    seen++;
    if (NEGATION_ADVERBS.has(cleanWord(tokens[k]))) particleSeen = true;
    if (/^(?:ne|n['’]\p{L}*)$/iu.test(tokens[k].replace(/[^\p{L}'’]/gu, ""))) {
      if (!particleSeen) negated = true;
    }
    if (endsGroup(tokens[k])) break;
  }
  if (negated) {
    let next = i + 1;
    while (next < tokens.length && /^\s+$/.test(tokens[next])) next++;
    if (next >= tokens.length || !NEGATION_ADVERBS.has(cleanWord(tokens[next]))) {
      return null;
    }
  }
  return { negated, etre: ETRE_FORMS.has(lower), faire: FAIRE_FORMS.has(lower) };
}
// "de"/"à" get the same 3-word adjective lookahead as articles (e.g. "de
// haute naissance", "à haute voix") - the other prepositions stay at 1
// word, since they were not reported to need it and a wider window raises
// false-positive risk
const NARROW_PREPOSITIONS = new Set([
  "entre", "sans", "par", "sur", "avec", "chaque", "pour", "quelque",
  "contre", "ni",
]);
// a preposition can never be followed by nothing - whatever comes after it
// (directly, or via an intervening "le"/"la"/"les" that turns out to govern
// a verb/noun homograph like "voie"/"paille"/"assemblée"/"courant") is
// guaranteed to be a noun phrase, so even a verb-ambiguous candidate should
// be trusted here rather than discarded (see the mustBeNoun fallback tier
// below). "comme" and "dans" are included here even though they are not
// full PREPOSITION_TRIGGERS entries (they are STOPWORDS instead, since they
// are essentially never followed by a bare noun with no article) - they
// still guarantee a noun once an article intervenes ("dans l'assemblée").
// Left out on purpose: "pour"/"sans"/"après"/"avant" - they take an
// infinitive or a pronoun + infinitive ("pour porter", "sans les voir",
// "après les avoir vus"), so what follows can be a verb and "les" a pronoun
// ...but after those four, "le"/"la"/"les"/"l’" is still an article whenever
// the next word does NOT look like an infinitive or a participle: the
// pronoun can only be followed by one of those ("pour le voir"), never by a
// conjugated verb or a noun ("pour le peuple", "sans la voie")
const INFINITIVE_TAKING_PREPOSITIONS = new Set(["pour", "sans", "après", "avant"]);
// prepositions after which only an infinitive can be a verb (whether a word
// IS an infinitive comes from the dictionary - see isInfinitiveLike)
const INFINITIVE_AFTER_PREPOSITIONS = new Set(["pour", "sans", "à", "de", "par"]);
const PAST_PARTICIPLE_ENDING_RE = /(é|ée|és|ées)$/u;
const NOUN_GUARANTEED_PREPOSITIONS = new Set([
  "à", "de", "sur", "en", "comme", "par", "avec", "dans", "depuis",
  "entre", "contre", "chez", "vers", "sous", "pendant", "parmi", "selon",
  "dès", "durant", "envers", "hors", "sauf",
  "malgré", "devant", "derrière",
]);
// most noun/verb and noun/adjective ambiguity (e.g. "grand", "porter") is
// detected from Yandex's own part-of-speech data instead (see
// fetchGenderFromYandex) - these are left here only because the metadata
// doesn't (yet) catch them: "combien"/"ensemble"/"devant" are
// adverb-dominant, not adjective-dominant, so the fallback-chain doesn't
// apply to them. ("haut"/"haute" used to be here too - a genuine Yandex data
// gap, querying "haute" alone doesn't surface the "haut" adjective sense -
// but excluding them outright meant "vers le haut" never got highlighted;
// they are now in UNTAGGED_ADJECTIVE_WORDS instead, which keeps looking for
// a later noun ("de haute naissance") yet still falls back to "haut" itself)
// "grand" is an adjective in practically every use ("une grande maison", "le
// plus grand"); as a noun ("les grands", the nobles) it is rare enough that
// never highlighting it is the better trade - and "plus" is practically never
// a noun either ("le plus" is the adverb of a superlative)
// "long" is the same ("au long cours": "long" is the adjective, "cours" the
// noun; the noun "le long de" is a preposition-like phrase worth no colour)
const ALMOST_ALWAYS_ADJECTIVES = [
  "grand", "grande", "grands", "grandes",
  "long", "longue", "longs", "longues",
];
const EXCLUDED_NOUNS = new Set([
  "combien", "ensemble", "devant", "peu", "plusieurs",
  "plus",
  ...ALMOST_ALWAYS_ADJECTIVES,
]);
// "le/la/les plus ...", "du/des/au/aux plus ..." (= de/à + le/les): a
// superlative. What follows "plus" is an adjective ("la plus grande qui est
// venue", "le plus beau de tous"), and a noun does not have to come after it
// at all - so only a word that is certainly a noun counts there, never an
// adjective standing in as the fallback noun
const SUPERLATIVE_DETERMINERS = new Set([
  "le", "la", "les", "du", "des", "au", "aux",
]);
const SUPERLATIVE_MARKERS = new Set(["plus", "moins", "mieux"]);
// degree adverbs that modify the adjective after them ("la plus belle chose",
// "un très grand homme", "de moins bonnes raisons"). The dictionary lists some
// of them as nouns too ("le plus", "le bien", "le mieux"), but with a word
// following inside the same phrase they are the adverb of "adverb + adjective
// + noun": the noun is further on. Only when nothing follows them in the
// phrase ("un plus.") may they still be the noun
const DEGREE_ADVERBS = new Set([
  "plus", "moins", "mieux", "bien", "très", "trop", "si", "aussi", "tant",
  "autant", "assez", "tellement",
]);
// case-insensitive: "L’heure" at the start of a sentence is the same
// elided article as "l’heure" mid-sentence
const ELISION_RE = /^(l['’])(\p{L}.*)$/iu;
// "de" elides onto a directly-following vowel-initial word with no space
// (e.g. "d’épines") - same role as the PREPOSITION_TRIGGERS "de", but
// fused into one token, so it needs its own pattern
const DE_ELISION_RE = /^(d['’])(\p{L}.*)$/iu;
// "jusque" elides onto a following vowel-initial word with no space
// ("jusqu’au", "jusqu’à", "jusqu’aux", "jusqu’alors") - unlike "de"/"à"
// eliding directly onto the noun, the remainder here is itself another
// article/preposition ("au" = "à"+"le") that still needs its own forward
// search, so this is classified by re-checking the remainder rather than
// treated as a noun candidate the way DE_ELISION_RE's remainder is
const JUSQUE_ELISION_RE = /^(jusqu['’])(\p{L}.*)$/iu;
// a preceding word elided onto "un"/"une" with nothing after (e.g. "d’une", "qu’un") -
// the elided part (e.g. "d’") is not itself an article and is never highlighted
const TRAILING_ARTICLE_RE = /^(\p{L}+['’])(une?)$/iu;
// matches a raw occurrence that is itself capitalized (allowing for a
// leading elided prefix, e.g. "Qu'Esprit" hypothetically) - used only to
// tell whether THIS occurrence could be the dictionary's capitalized/name
// sense, not to exclude candidates outright
const CAPITALIZED_WORD_RE = /^[^\p{L}]*\p{Lu}/u;
const CLEAN_RE = /^[^\p{L}]+|[^\p{L}]+$/gu;
const VOWEL_START_RE = /^[aeiouyâàéèêëîïôöûüùœæh]/iu;
// strips a fused elided article/pronoun (l', d', qu', n', s', j', m', t',
// c') from the front of a word - needed because a word like "l'autorité"
// can show up as a lookahead CANDIDATE (not just as the primary trigger,
// which ELISION_RE/DE_ELISION_RE already handle), and the dictionary only
// has "autorité", not "l'autorité"
const LEADING_ELISION_RE = /^(?:l|d|qu|n|s|j|m|t|c)['’]/iu;
// strips the demonstrative reinforcement suffix from words like "ce
// monde-ci"/"cet homme-là" - the dictionary only has "monde"/"homme"
const TRAILING_CI_LA_RE = /-(ci|là)$/iu;
// a comma/semicolon/colon/sentence-ender right after a lookahead token
// means the noun phrase is over (e.g. "un conseiller, nommé Joseph" - the
// article's reach stops at "conseiller", so "nommé" must never be scanned
// as a candidate)
const CLAUSE_BREAK_RE = /[,;:.!?…—–»”"]$/u;
// a dash is its own token: a dialogue dash is often glued to the word before
// it ("dans cette fente.—Si je te délivre"), and "fente.—Si" is no word the
// dictionary knows. It also ends the noun phrase (CLAUSE_BREAK_RE above)
const TOKEN_SPLIT_RE = /(\s+|[—–])/u;
// brackets end the noun phrase too: a closing one right after a lookahead
// token ("de Siloé)" - the token itself is still a candidate, same as with a
// comma), and an opening one right before it ("de Siloé _(nom_ qui signifie
// envoyé)" - the parenthetical is an aside, so the word inside it must never
// be scanned as a candidate; checked BEFORE the token is pushed). Trailing
// "_" italic markers are allowed after the closing bracket; the bracket
// characters themselves stay outside any highlight span, since
// extractHighlightSpan() already peels every non-letter off the noun
const CLOSING_BRACKET_RE = /[)\]}][^\p{L}]*$/u;
const OPENING_BRACKET_RE = /^[^\p{L}]*[(\[{«“"]/u;

// THE one place that says where a lexical group (noun phrase) is cut by
// punctuation: a token that ENDS with a comma/period/colon/dash/closing
// bracket/quote closes the group, a token that STARTS with an opening
// bracket/quote opens a new one. Everything that scans along a phrase (the
// candidate search, the "is this the last word of the phrase" check, the verbs
// next to a doubtful noun) asks these two instead of testing the regexps
const endsGroup = (token) => CLAUSE_BREAK_RE.test(token) || CLOSING_BRACKET_RE.test(token);
const startsGroup = (token) => OPENING_BRACKET_RE.test(token);
// a conjunction (or relative pronoun) starts a new clause, so a noun phrase
// can never reach past it ("vers le haut et dit" - "dit" is the next
// clause's verb, not part of "le haut"). The elided "qu’"/"lorsqu’"/
// "puisqu’" + vowel is the same word fused with what follows, so it is
// matched on the raw token. "si" is deliberately NOT here: besides the
// conjunction "if" it is the adverb in "une si grande tempête", right inside
// the noun phrase
const CLAUSE_BREAKING_CONJUNCTIONS = new Set([
  "et", "ou", "mais", "car", "donc", "que", "qui", "dont", "où",
  "comme", "quand", "lorsque", "puisque", "quoique",
]);
const ELIDED_CONJUNCTION_RE = /^(?:qu|lorsqu|puisqu|quoiqu)['’]/iu;
// nouns that are only trustworthy when found as the direct "l'" elision
// remainder (tokenIndex === i) - found at a distance they are almost
// always something else. "été" is usually the past participle of "être"
// ("a été" = "has been"), not the noun "l'été" (summer); Yandex doesn't
// even give it a gender as a noun, so the normal dictionary can't help
const ELISION_ONLY_NOUNS = { été: "m" };
// same idea, but only when a noun is guaranteed right there (a preposition
// before "l’", or the start of a sentence): "à l’est de la ville" is the noun
// "east" (Yandex gives it no gender), while "il ne l’est qu’un seul trait" is
// pronoun + verb and must stay unhighlighted
const ELISION_NOUNS_AFTER_PREPOSITION = { est: "m" };

// a capitalized occurrence, also when the name is fused to an elided "d’"/"l’"
// ("d’Israël" - the apostrophe prefix is lowercase but the name is not)
function isCapitalizedOccurrence(word) {
  return CAPITALIZED_WORD_RE.test(word.replace(/^[^\p{L}]*(?:l|d|qu|n|s|j|m|t|c)['’]/iu, ""));
}

function cleanWord(token) {
  return token
    .toLowerCase()
    .replace(CLEAN_RE, "")
    .replace(LEADING_ELISION_RE, "")
    .replace(TRAILING_CI_LA_RE, "");
}

// like cleanWord, but also unwraps "jusqu’au"/"jusqu’à"/"jusqu’aux" to the
// article/preposition they're fused with ("au"/"à"/"aux") - used wherever a
// classification decision needs the word a token actually behaves as,
// including when looking back at a *previous* token (e.g. "la" right after
// "jusqu’à" still needs the same mustBeNoun guarantee as plain "à la")
function effectiveWord(token) {
  const jusqueMatch = token.match(JUSQUE_ELISION_RE);
  return cleanWord(jusqueMatch ? jusqueMatch[2] : token);
}

const LEADING_ELISION_CAPTURE_RE = /^((?:l|d|qu|n|s|j|m|t|c)['’])/iu;

// splits a raw token into { prefix, core, suffix } so only the noun
// itself (`core`) ends up inside the highlight span - without this, a
// token like "l’angoisse" or "jours-là!" would have its fused elided
// article or demonstrative suffix wrapped in the span too. When there's
// no elision/suffix to peel off, `core` is just the original token
// (including any trailing punctuation), matching prior behavior exactly.
// Leading non-letters (an italic "_" marker, a quote) stay outside the span
// too, like the trailing ones
// TODO: this table is DUPLICATED in three places - markEnding in
// training/fr/fr_noun_gen.html, NOUN_ENDING_RULES (+ nounEndingRange) in
// src/fr/verbs_code.js, and NOUN_ENDING_RULES (+ withBoldEnding) here. Change
// all three together until it is moved into one shared file.
//
// The probable gender of a noun from its ending - the same table as
// markEnding in training/fr/fr_noun_gen.html and NOUN_ENDING_RULES in
// verbs_code.js: the first rule that matches decides, the 2nd group is the
// ending. The ending is shown in bold; when it points to the real gender of the
// noun it keeps the colour of the word, otherwise (an exception: "hauteur" f,
// "avion" m) it is coloured by the gender the ending points to, so the
// exception is visible
const NOUN_ENDING_RULES = [
  // -aison is always feminine (maison, raison, saison, liaison, livraison...):
  // a longer ending than "ison" below, and it needs a stem of 1 letter ("m" in
  // "maison"), which the {2,} of the rule after it would not allow
  [/^(.{1,}?)(aison)$/, "f"],
  // -ête is always feminine (tête, fête, bête, tempête, requête, conquête); a
  // one-letter stem again ("t" in "tête"). (-ète is not: poète, prophète m)
  [/^(.{1,}?)(ête)$/, "f"],
  // -ée is feminine (durée, année, idée, pensée, épée, armée, fée: 52 of 57 words
  // in our book texts; the exceptions musée, lycée, trophée, rez-de-chaussée, and
  // "fée" has a one-letter stem)
  [/^(.{1,}?)(ée)$/, "f"],
  // an ending that starts with two vowels is long enough to be recognised behind a
  // 1-letter stem ("haine", "veuse"): same table as the rules with {2,} below
  [/^(.{1,}?)(aise|aine|aille|eille|euse|ière)$/, "f"],
  [/^(.{2,}?)(aise|ion|esse|aine|ance|ence|té|ade|aison|ance|esse|ine|ison|tude|ose|sion|tion|aille|eille|elle|enne|ère|ette|euse|ie|ille|ise|ière|onne|trice)$/, "f"],
  [/^(.{1,}?[^àâaéèêëeîïiôoùûü])(ure)$/, "f"],
  // before the rule below: its "ent" would otherwise take the end of "-ment"
  [/^(.{2,}?)(ment)$/, "m"],
  // -aut / -out are always masculine (saut, défaut, atout, égout): a longer ending than "ut" below
  [/^(.{1,}?)(aut|out)$/, "m"],
  // -ien / -iel are masculine (chien, bien, ciel, miel): longer endings than "en" / "el" below
  [/^(.{1,}?)(ien|iel)$/, "m"],
  // -teur / -seur are masculine (acteur, docteur, professeur, danseur: 96%, agent nouns with a
  // feminine in -trice / -euse); the exceptions: hauteur, lenteur, senteur, épaisseur, grosseur
  [/^(.{1,}?)(teur|seur)$/, "m"],
  // two-vowel endings behind a 1-letter stem: "veau" -> v + eau, not ve + au
  [/^(.{1,}?)(eau|aire|ail|eil|ait|ain|oir|oin|ier)$/, "m"],
  [/^(.{2,}?)(age|ard|aire|eau|ème|isme|ot|ail|al|an|eil|el|en|ien|er|ier|et|il|ait|ain|ier|oir|ing|ent|oin|ain|eu|at|ut|au|ou|o|ir)$/, "m"],
  [/^(.{1,}?[^i])(on)$/, "m"],
  [/^(.{1,}?[^àâaéèêëeîïiôoùûü])(i|u|é|in|is|it)$/, "m"],
];

// frère, père (and beau-père, grand-père...): the masculine is obvious, there is
// nothing to memorise, so their feminine-looking ending (-ère) is not shown.
// The same list is in src/fr/verbs_code.js
// (and, in compounds, "belle-mère", "belle-fille", "grand-mère", "petite-fille":
// the gender stands in the word itself)
const NO_ENDING_WORDS_RE = /(^|-)(frère|père|mère|fille|sœur)s?$/;

// the highlighted noun with its ending in <b> (<b class="m|f"> in the colour of
// the ending's gender when that differs from the noun's); a plural
// ("actions", "châteaux") is read by its singular, the final s/x stays outside
// the bold ending, a word that is only itself ending in -s ("souris") is read
// as it is
function withBoldEnding(noun, gender) {
  const word = noun.toLowerCase();
  if (NO_ENDING_WORDS_RE.test(word)) return noun;
  const find = (w) => {
    for (const [regexp, endingGender] of NOUN_ENDING_RULES) {
      const match = regexp.exec(w);
      if (match) return { endingGender, length: match[2].length };
    }
    return null;
  };
  let singular = word.length > 3 && /[sx]$/.test(word) ? find(word.slice(0, -1)) : null;
  const asIs = find(word);
  // "parvis", "tapis", "souris": the -s belongs to the word, not to a plural of
  // "parvi" - when the word as it is has an ending, it is read as it is (a
  // plural "amis" then has its -s inside the bold -is, which is harmless)
  if (asIs) singular = null;
  const found = singular ?? asIs;
  if (!found) return noun;
  const end = noun.length - (singular ? 1 : 0);
  const open = found.endingGender === gender ? "<b>" : `<b class="${found.endingGender}">`;
  return `${noun.slice(0, end - found.length)}${open}${noun.slice(end - found.length, end)}</b>${noun.slice(end)}`;
}

function extractHighlightSpan(rawToken) {
  const leadingPunct = rawToken.match(/^[^\p{L}]*/u)[0];
  let prefix = leadingPunct;
  let rest = rawToken.slice(leadingPunct.length);
  const leadMatch = rest.match(LEADING_ELISION_CAPTURE_RE);
  if (leadMatch) {
    prefix += leadMatch[1];
    rest = rest.slice(leadMatch[1].length);
  }
  const trailingPunctMatch = rest.match(/[^\p{L}]*$/u);
  const trailingPunct = trailingPunctMatch ? trailingPunctMatch[0] : "";
  const withoutPunct = trailingPunct ? rest.slice(0, rest.length - trailingPunct.length) : rest;
  const ciLaMatch = withoutPunct.match(TRAILING_CI_LA_RE);
  if (ciLaMatch) {
    const core = withoutPunct.slice(0, withoutPunct.length - ciLaMatch[0].length);
    return { prefix, core, suffix: ciLaMatch[0] + trailingPunct };
  }
  return { prefix, core: withoutPunct, suffix: trailingPunct };
}

// the singular form(s) a French plural could have come from: most take
// "-s", but "-eau"/"-eu"/"-ou" words take "-x" (genou -> genoux) and
// "-al" words become "-aux" (cheval -> chevaux). Both "-aux" readings are
// returned, since "château -> châteaux" also ends that way - whichever
// form the dictionary actually knows wins
function singularForms(word) {
  const forms = [];
  if (word.length < 2) return forms;
  if (word.endsWith("s") || word.endsWith("x")) {
    forms.push(word.slice(0, -1));
  }
  if (word.endsWith("aux")) {
    forms.push(`${word.slice(0, -3)}al`);
    // travaux -> travail, vitraux -> vitrail, coraux -> corail
    forms.push(`${word.slice(0, -3)}ail`);
  }
  if (word in IRREGULAR_PLURALS) forms.push(IRREGULAR_PLURALS[word]);
  return forms;
}

// plurals that are not made by any of the endings above: the singular is not
// found by cutting letters off ("cieux" in the dictionary is only "ciel")
const IRREGULAR_PLURALS = { cieux: "ciel", yeux: "œil", aïeux: "aïeul" };

// true when `wordCleaned` is grammatically filler right after `prevCleaned`
// rather than a noun, even if it has some rare noun sense in the dictionary
function isFillerAfter(prevCleaned, wordCleaned, cache) {
  // "de"/"à" + infinitive (e.g. "d’aller", "à porter") is handled at the
  // source: fetchGenderFromYandex() never returns a gender for a word that
  // also has a verb sense, so such words simply aren't in the gender map
  if (prevCleaned === "en" && wordCleaned.endsWith("ant")) return true; // gerund: "en descendant"
  // object pronoun + gerund ("en les tirant" = "drawing them") - the pronoun
  // itself is already excluded as a candidate elsewhere, but without this
  // the gerund right after it can still be picked up by a search that
  // started further back (e.g. "en" looking past "les" for a noun).
  // "le"/"la" followed by a noun that merely ends in "-ant" ("le néant") is
  // an article, though - when the cache knows the word as a noun, it is not
  // filler (the gender check still rejects "la" + a masculine noun). "les"
  // has no gender to check, so it keeps the cautious reading
  if (prevCleaned === "les" && wordCleaned.endsWith("ant")) {
    return true;
  }
  if (
    (prevCleaned === "le" || prevCleaned === "la") &&
    wordCleaned.endsWith("ant") &&
    !isKnownNoun(wordCleaned, cache)
  ) {
    return true;
  }
  return false;
}

// a trigger word reached mid-search means a fresh noun phrase is starting
// right there - the search that led up to it has no business reaching past
// it (e.g. "en" scanning for a noun must not continue through "au" to reach
// "sort"; "au" starts its own proper search instead)
function isTriggerWord(cleaned) {
  return (
    GENDER_ARTICLES.has(cleaned) ||
    PLURAL_ARTICLES.has(cleaned) ||
    PREPOSITION_TRIGGERS.has(cleaned)
  );
}

// Words that are ALSO adjectives/adverbs in the dictionary, like "chaud" or "froid" (so a bare
// one after avoir/être/faire is skipped: "il a chaud", "il fait froid"), but that are the noun
// there: "avoir mal", "faire mal". Not an adverb: "pas mal de gens", "ai mal parlé", "mal reçu",
// "mal faire" (a verb form or "de" right behind it)
const BARE_NOUN_AFTER_AVOIR_FAIRE = new Set(["mal"]);
function isBareNounException(tokens, candidate, cleaned, cache) {
  if (!BARE_NOUN_AFTER_AVOIR_FAIRE.has(cleaned)) return false;
  let n = candidate.tokenIndex + 1;
  while (n < tokens.length && /^\s+$/.test(tokens[n])) n++;
  if (n >= tokens.length) return true;
  if (/^d(e\b|['’])/iu.test(tokens[n])) return false;
  const next = cleanWord(tokens[n]);
  return !(
    next &&
    (LEXIQUE_VERB_LEMMAS.has(next) ||
      !!VERB_FORM_FINDER.infinitivesOfForm(next) ||
      isPureVerb(next, cache))
  );
}

// Possessive pronouns and "seul": they stand for a noun without being one ("la sienne",
// "une seule"), so the adjective-as-noun last resort leaves them alone
const PRONOUN_LIKE_FORMS = new Set([
  "mien", "mienne", "miens", "miennes", "tien", "tienne", "tiens", "tiennes",
  "sien", "sienne", "siens", "siennes", "nôtre", "nôtres", "vôtre", "vôtres", "leur", "leurs",
  "seul", "seule", "seuls", "seules",
]);

// the word can be an adjective: tagged as one, a Lexique adjective form, an untagged
// adjective, or an inflected form of a tagged one ("prochaine" - "prochain")
function isPossibleAdjective(cleaned, cache) {
  const cached = cleaned in cache ? normalizeCacheEntry(cache[cleaned]) : null;
  return (
    !!cached &&
    (cached.isAdjectiveOnly ||
      cached.isAdjective ||
      ADJECTIVE_FORMS.has(cleaned) ||
      UNTAGGED_ADJECTIVE_WORDS.has(cleaned) ||
      adjectiveLemmaCandidates(cleaned).some((lemma) => {
        const l = lemma in cache ? normalizeCacheEntry(cache[lemma]) : null;
        return l && (l.isAdjective || l.isAdjectiveOnly);
      }))
  );
}

// only possible adjectives (and closed-class words) stand between the article and the
// candidate: "la large pédale", but not "un âge très avancé" (the adverb "très" breaks it)
function onlyPossibleAdjectivesBefore(candidates, candidate, cache) {
  return candidates
    .slice(0, candidates.indexOf(candidate))
    .filter((before) => !isExcludedCandidate(cleanWord(before.word)))
    .every((before) => isPossibleAdjective(cleanWord(before.word), cache));
}

// a word the dictionary has nothing about: no noun/verb/adjective entry, not a verb
// form, not a closed-class word, not an adverb in -ment ("toutepuissance")
function isUnknownWord(cleaned, cache) {
  if (!cleaned || cleaned.length < 3 || isExcludedCandidate(cleaned) || DEGREE_ADVERBS.has(cleaned)) {
    return false;
  }
  if (cleaned.endsWith("ment") || /\d/.test(cleaned)) return false;
  if (!(cleaned in cache) || isStaleCacheEntry(cache[cleaned])) return false;
  const entry = normalizeCacheEntry(cache[cleaned]);
  if (entry.gender || entry.isNoun || entry.isVerb || entry.isAdjective || entry.isAdjectiveOnly) {
    return false;
  }
  return !isPossibleAdjective(cleaned, cache) && !VERB_FORM_FINDER.infinitivesOfForm(cleaned);
}

// capitalization is no longer a blanket exclusion: a proper noun ("Pierre")
// usually has no dictionary entry at all and is simply never matched, while
// a common noun that happens to be capitalized (mid-line sentence start
// after a colon/period, not just the first word of the line) should still
// be found via its lowercased dictionary entry. The one accepted tradeoff:
// a name that coincides with a real common noun (e.g. "Pierre"/"pierre")
// will get highlighted as that noun
function isExcludedCandidate(cleaned) {
  if (
    GENDER_ARTICLES.has(cleaned) ||
    PLURAL_ARTICLES.has(cleaned) ||
    STOPWORDS.has(cleaned) ||
    PREPOSITION_TRIGGERS.has(cleaned) ||
    EXCLUDED_NOUNS.has(cleaned)
  ) {
    return true;
  }
  return singularForms(cleaned).some((form) => EXCLUDED_NOUNS.has(form));
}

// returns { gender: "m"|"f", isAdjective } or undefined if `word` isn't
// known as a noun at all; `isAdjective` means it ALSO has an adjective
// sense, so it's a fallback candidate rather than an immediate match
function lookupGender(word, nounGender) {
  const found = lookupRawGender(word, nounGender);
  if (found && !found.gender) {
    const base = [word, ...singularForms(word)].find((form) => MASCULINE_AGENT_NOUNS.has(form));
    if (base) return { ...found, gender: "m" };
  }
  return found;
}

// the dictionary gives these no gender at all (it lists both the masculine
// and the feminine form under one entry), and after "des"/"les" nothing else
// says which it is - so the plural stayed uncolored ("des enchanteurs"). The
// plain -eur form is the masculine one (the feminine is -euse/-eresse, a
// separate word), so such a word is masculine by default
const MASCULINE_AGENT_NOUNS = new Set(["enchanteur", "moqueur", "trompeur"]);

// nouns that are used in both genders with different meanings (le tour = turn,
// la tour = tower). The dictionary lists one gender only, so with an article of
// the other gender the word was skipped and the highlight went to a neighbour
// ("une tour forte" coloured "forte"). The article's gender wins here; with no
// article gender (plural, elided) the dictionary's gender stays as before
const DUAL_GENDER_NOUNS = new Set([
  "tour", "livre", "mode", "poste", "garde", "page", "somme", "voile", "manche",
  "moule", "vase", "mémoire", "poêle", "pendule", "solde", "mousse", "foudre",
]);

function lookupRawGender(word, nounGender) {
  const direct = nounGender.get(word);
  if (direct) return direct;
  // the dictionary mostly stores singular forms - fall back to whichever
  // singular this plural could have come from, when the plural itself
  // isn't listed
  for (const form of singularForms(word)) {
    const entry = nounGender.get(form);
    if (entry) return entry;
  }
  return undefined;
}

// THE lookup of a word as a noun, used by every search (after an article, after
// a preposition, bare in front of a preposition, and the queue of words still to
// look up). Beyond lookupGender it applies what the dictionary data itself gets
// wrong, so the same word is read the same way everywhere:
// - the word's OWN entry says it is a verb form and nothing else ("sois"): it is
//   not in the noun map, and lookupGender would fall through to its singular
//   ("soi", a noun) and take the verb for a plural noun
// - Yandex tags some adjectives as plain nouns (UNTAGGED_ADJECTIVE_WORDS: "tel",
//   "grand"...), and knows only the noun reading of an adjective form such as
//   "blanche" (ADJECTIVE_FORMS) - they are treated as ambiguous, never as the
//   noun (and never as a verb either, even when the dictionary also lists them
//   as one: "jeune" = jeûner)
// `cache` may be left out (then the first check is skipped)
function lookupNounEntry(word, nounGender, cache) {
  if (cache && word in cache && isPureVerb(word, cache)) return undefined;
  const found = lookupGender(word, nounGender);
  if (!found) return undefined;
  // a noun of both genders (le tour / la tour): the dictionary keeps only one,
  // so after an article the article decides (see effectiveEntry)
  if (DUAL_GENDER_NOUNS.has(word) || singularForms(word).some((f) => DUAL_GENDER_NOUNS.has(f))) {
    return { ...found, dualGender: true };
  }
  if (UNTAGGED_ADJECTIVE_WORDS.has(word)) return { ...found, isAdjective: true, isVerb: false };
  if (ADJECTIVE_FORMS.has(word) && !found.isAdjective) return { ...found, isAdjective: true };
  return found;
}

// the noun reading is certain: not also an adjective or a verb form. Only such a
// word is the noun on the spot - an ambiguous one is a fallback (see the tiers in
// highlightNounGender)
function isUnambiguousNoun(entry) {
  return !entry.isAdjective && !entry.isVerb;
}

// a candidate further along (within the first three words after the trigger)
// that is a plain noun with a gender of its own
function hasLaterUnambiguousNoun(candidates, candidate, nounGender, cache) {
  return candidates.slice(candidates.indexOf(candidate) + 1, 3).some((later) => {
    const entry = lookupNounEntry(cleanWord(later.word), nounGender, cache);
    return entry && entry.gender && isUnambiguousNoun(entry);
  });
}

// the candidate is an adjective for all practical purposes: the one the search
// already remembered as an untagged adjective ("bonne", a noun entry with no
// gender), or a word of the adjective lists ("grande", "petite", "meilleure")
function isAdjectiveLikeCandidate(candidate, untaggedFallback) {
  if (candidate === untaggedFallback) return true;
  const cleaned = cleanWord(candidate.word);
  return (
    UNTAGGED_ADJECTIVE_WORDS.has(cleaned) ||
    ADJECTIVE_FORMS.has(cleaned) ||
    ALMOST_ALWAYS_ADJECTIVES.includes(cleaned)
  );
}

// the cleaned word that follows the article at tokens[i] - for an elided
// "l’" that is the fused remainder of the same token
function followingWordOf(tokens, i, elisionMatch) {
  if (elisionMatch) return cleanWord(elisionMatch[2]);
  let nextIdx = i + 1;
  while (nextIdx < tokens.length && /^\s+$/.test(tokens[nextIdx])) nextIdx++;
  return nextIdx < tokens.length ? cleanWord(tokens[nextIdx]) : "";
}

// a capitalized token that opens a sentence: first word of the line (verse
// numbers like "25" in front of it don't count), or right after a
// sentence-ender / colon (direct speech: "dirent: Les ...")
function isSentenceStart(tokens, i) {
  if (!CAPITALIZED_WORD_RE.test(tokens[i])) return false;
  let prevIdx = i - 1;
  while (prevIdx >= 0 && (/^\s+$/.test(tokens[prevIdx]) || /^\d+$/.test(tokens[prevIdx]))) {
    prevIdx--;
  }
  return prevIdx < 0 || /[.!?…:»"]$/u.test(tokens[prevIdx]);
}

function findArticleInfo(tokens, i, cache) {
  const token = tokens[i];
  const elisionMatch = token.match(ELISION_RE);
  const trailingMatch = !elisionMatch && token.match(TRAILING_ARTICLE_RE);
  const deElisionMatchRaw =
    !elisionMatch && !trailingMatch && token.match(DE_ELISION_RE);
  // "d'aucun"/"d'aucune" - the elided "de" lands on ANOTHER determiner, not
  // directly on a noun ("d'épines" is "de" + noun, but "d'aucun homme" is
  // "de" + "aucun" + noun). When the remainder is itself a recognized
  // article, this must NOT be treated as noun fusion (which would both wrongly
  // offer the determiner itself as a noun candidate and, since "aucun" is
  // also a trigger word, end the search right there before ever reaching the
  // real noun that follows) - fall through and let "aucun" be classified as
  // a plain gender article instead, with its own normal forward lookahead
  const deElisionMatch =
    deElisionMatchRaw &&
    !GENDER_ARTICLES.has(cleanWord(deElisionMatchRaw[2])) &&
    !PLURAL_ARTICLES.has(cleanWord(deElisionMatchRaw[2]))
      ? deElisionMatchRaw
      : null;
  const jusqueElisionMatch =
    !elisionMatch && !trailingMatch && !deElisionMatch && token.match(JUSQUE_ELISION_RE);
  const cleanedToken = cleanWord(token);
  // "jusqu'au"/"jusqu'à"/"jusqu'aux" classify by their remainder ("au"/
  // "à"/"aux"), not by the fused "jusqu'..." spelling itself
  const effectiveToken = jusqueElisionMatch ? effectiveWord(token) : cleanedToken;

  // "le"/"la"/"les"/"l'" directly followed by a verb form can only be the
  // direct-object pronoun ("je l’ai trouvé", "en les tirant") - never the
  // article - since an article can never sit right in front of a bare verb.
  // Two sub-cases: a gerund (always "en" + pronoun + participe présent), or
  // any other recognized conjugated form (mostly auxiliaries right after
  // the pronoun, e.g. "l’ai", "la voit") - either way, skip the article
  // search entirely so nothing past the pronoun gets scanned as a noun
  if (elisionMatch) {
    const remainderCleaned = cleanWord(elisionMatch[2]);
    // "l'on" is a fixed euphonic spelling of the pronoun "on" (inserted
    // after "si"/"que"/"et"/etc. to avoid a vowel clash, e.g. "si l'on
    // veut") - the "l'" is not an elided article here at all, so nothing
    // after it should ever be scanned as a noun
    if (remainderCleaned === "on") {
      return null;
    }
    // an "-ant" word right after "l'" is a gerund after a pronoun ("en
    // l’entendant") - unless the cache already knows it as a noun ("l’enfant",
    // "l’intendant")
    if (
      isPureVerb(remainderCleaned, cache) ||
      (remainderCleaned.endsWith("ant") && !isKnownNoun(remainderCleaned, cache))
    ) {
      return null;
    }
  } else if (cleanedToken === "le" || cleanedToken === "la" || cleanedToken === "les") {
    let nextIdx = i + 1;
    while (nextIdx < tokens.length && /^\s+$/.test(tokens[nextIdx])) nextIdx++;
    const nextWord = nextIdx < tokens.length ? cleanWord(tokens[nextIdx]) : "";
    if (isPureVerb(nextWord, cache)) {
      return null;
    }
    if (nextWord.endsWith("ant")) {
      let prevIdx = i - 1;
      while (prevIdx >= 0 && /^\s+$/.test(tokens[prevIdx])) prevIdx--;
      const prevWord = prevIdx >= 0 ? cleanWord(tokens[prevIdx]) : "";
      if (prevWord === "en") {
        return null;
      }
    }
  }

  let outerPrefix = "";
  let articlePrefix = token;
  let articleRemainder = null;
  let isGenderArticle = false;
  let isPluralArticle = false;
  let isPrepositionTrigger = false;
  let isAvoir = false;
  let isEtre = false;
  let isFaire = false;
  let avoirNegated = false;
  let expectedGender = null;

  if (elisionMatch) {
    articlePrefix = elisionMatch[1];
    articleRemainder = elisionMatch[2];
    isGenderArticle = true;
    // "l'" could be an elided "le" or "la" - gender is unknown until the
    // noun itself is found, so there is nothing to check agreement against
  } else if (trailingMatch) {
    outerPrefix = trailingMatch[1];
    articlePrefix = trailingMatch[2];
    isGenderArticle = true;
    expectedGender = ARTICLE_GENDER[articlePrefix.toLowerCase()];
  } else if (deElisionMatch) {
    // "de" elided onto a following vowel-initial word (e.g. "d’épines") -
    // same role as the "de" preposition trigger, just fused into one token
    articlePrefix = deElisionMatch[1];
    articleRemainder = deElisionMatch[2];
    isPrepositionTrigger = true;
  } else if (GENDER_ARTICLES.has(effectiveToken)) {
    isGenderArticle = true;
    expectedGender = ARTICLE_GENDER[effectiveToken];
  } else if (PLURAL_ARTICLES.has(effectiveToken)) {
    isPluralArticle = true;
  } else if (PREPOSITION_TRIGGERS.has(effectiveToken)) {
    isPrepositionTrigger = true;
  } else {
    const avoir = isAvoirTrigger(tokens, i);
    if (avoir) {
      isPrepositionTrigger = true;
      isAvoir = true;
      isEtre = avoir.etre;
      isFaire = avoir.faire;
      avoirNegated = avoir.negated;
    }
  }

  if (!isGenderArticle && !isPluralArticle && !isPrepositionTrigger) {
    return null;
  }

  // is the word right behind this preposition trigger guaranteed to be a noun?
  // A fused "d’" is the preposition "de" even though effectiveToken is the
  // whole cleaned token ("épouvante" in "d’épouvante"). After "à"/"de"/
  // "par"/"pour"/"sans" only an INFINITIVE can be a verb ("sans force" vs
  // "sans dire", "d’épouvante" vs "d’aller"), so a word that does not look
  // like one is the noun
  const prepositionGuaranteesNoun = () => {
    const preposition = deElisionMatch ? "de" : effectiveToken;
    if (INFINITIVE_AFTER_PREPOSITIONS.has(preposition)) {
      return !isInfinitiveLike(followingWordOf(tokens, i, deElisionMatch), cache);
    }
    return NOUN_GUARANTEED_PREPOSITIONS.has(preposition);
  };

  // "du"/"au" (contracted "de"/"à" + "le"), "de la"/"à la", "un"/"une", and
  // "aucun"/"aucune" always introduce a noun phrase - unlike bare
  // "le"/"la", they can never be object pronouns - so when nothing better
  // is found afterward, even a verb-ambiguous word is trusted as a last
  // resort (see the isVerb fallback tier below)
  let mustBeNoun =
    effectiveToken === "du" ||
    effectiveToken === "au" ||
    effectiveToken === "un" ||
    effectiveToken === "une" ||
    effectiveToken === "aucun" ||
    effectiveToken === "aucune" ||
    NOUN_GUARANTEEING_DETERMINERS.has(effectiveToken) ||
    (isPrepositionTrigger && prepositionGuaranteesNoun());
  if (!mustBeNoun && QUANTIFIER_PRONOUN_FORMS.has(effectiveToken)) {
    let nextIdx = i + 1;
    while (nextIdx < tokens.length && /^\s+$/.test(tokens[nextIdx])) nextIdx++;
    const nextWord = nextIdx < tokens.length ? cleanWord(tokens[nextIdx]) : "";
    mustBeNoun = /[sx]$/.test(nextWord);
  }
  // "à dix cordes", "dans deux cordes": a number right behind a preposition is a
  // determiner (as a pronoun it would stand behind the subject, "nous deux"), so
  // what follows it is the noun, even a verb-ambiguous one
  if (!mustBeNoun && FRENCH_NUMBER_WORD_SET.has(effectiveToken)) {
    let prevIdx = i - 1;
    while (prevIdx >= 0 && /^\s+$/.test(tokens[prevIdx])) prevIdx--;
    if (prevIdx >= 0 && !endsGroup(tokens[prevIdx]) && !startsGroup(tokens[i])) {
      const before = cleanWord(tokens[prevIdx]);
      mustBeNoun = PREPOSITION_TRIGGERS.has(before) || NUMBER_PREPOSITIONS.has(before);
    }
  }
  if (!mustBeNoun && (effectiveToken === "ce" || QUEL_FORMS.has(effectiveToken))) {
    let nextIdx = i + 1;
    while (nextIdx < tokens.length && /^\s+$/.test(tokens[nextIdx])) nextIdx++;
    const nextToken = nextIdx < tokens.length ? tokens[nextIdx] : "";
    const nextWord = cleanWord(nextToken);
    // a noun never carries an elided pronoun in front of it ("ce n’est",
    // "ce qu’il"), and a gerund ("ce disant", "ce faisant") is not one
    mustBeNoun =
      nextWord !== "" &&
      !LEADING_ELISION_CAPTURE_RE.test(nextToken) &&
      !nextWord.endsWith("ant") &&
      !CE_PRONOUN_VERBS.has(nextWord);
  }
  if (
    !mustBeNoun &&
    (elisionMatch ||
      cleanedToken === "la" ||
      cleanedToken === "le" ||
      cleanedToken === "les")
  ) {
    let prevIdx = i - 1;
    while (prevIdx >= 0 && /^\s+$/.test(tokens[prevIdx])) prevIdx--;
    const prevWord = prevIdx >= 0 ? effectiveWord(tokens[prevIdx]) : "";
    const following = followingWordOf(tokens, i, elisionMatch);
    mustBeNoun =
      NOUN_GUARANTEED_PREPOSITIONS.has(prevWord) ||
      // "tout le peuple", "toute la ville", "tous les peuples": right after
      // tout/toute/tous/toutes, le/la/les is the article, not an object pronoun
      TOUT_FORMS.has(prevWord) ||
      (INFINITIVE_TAKING_PREPOSITIONS.has(prevWord) && !isInfinitiveLike(following, cache)) ||
      // an object pronoun is followed by a finite verb, an infinitive or a
      // present participle - never directly by a past participle (it goes
      // before the auxiliary: "je l’ai assemblée"), so "l’assemblée",
      // "la pensée" are nouns. Only the -é family: conjugated forms can end
      // in -i/-u/-s ("je le vois", "je les reçus")
      PAST_PARTICIPLE_ENDING_RE.test(following) ||
      PARTICIPLE_ONLY_FORMS.has(following);
  }
  // "leur" is a possessive determiner ("dans leur bouche") but also the
  // invariable indirect-object pronoun ("il leur parle", "de leur parler").
  // The word BEFORE it tells them apart: right after a preposition it is the
  // determiner, unless an infinitive/participle follows ("de leur parler");
  // after a subject pronoun or a verb it is left alone, as before
  if (!mustBeNoun && effectiveToken === "leur") {
    let prevIdx = i - 1;
    while (prevIdx >= 0 && /^\s+$/.test(tokens[prevIdx])) prevIdx--;
    const prevWord = prevIdx >= 0 ? effectiveWord(tokens[prevIdx]) : "";
    mustBeNoun =
      (NOUN_GUARANTEED_PREPOSITIONS.has(prevWord) ||
        INFINITIVE_TAKING_PREPOSITIONS.has(prevWord) ||
        // "toute leur armée", "tous leur biens": after tout/toute/tous/toutes
        // "leur" is the possessive determiner, not a pronoun
        TOUT_FORMS.has(prevWord)) &&
      !isInfinitiveLike(followingWordOf(tokens, i, null), cache);
  }
  // a capitalized "Le"/"La"/"Les"/"L’" opening a sentence is an article: an
  // object pronoun can only sit before a verb inside the clause, never start
  // a plain statement. The only starts that stay ambiguous are a present
  // participle ("Les voyant venir, ...") - an "-ant" word right after it
  // keeps the old cautious behaviour. (Infinitives and inverted questions
  // like "Les avez-vous vus?" need no special case: the word after the
  // pronoun there can't be a noun with a gender, so there is nothing to
  // wrongly highlight)
  if (
    !mustBeNoun &&
    (elisionMatch ||
      cleanedToken === "la" ||
      cleanedToken === "le" ||
      cleanedToken === "les") &&
    isSentenceStart(tokens, i)
  ) {
    mustBeNoun = !followingWordOf(tokens, i, elisionMatch).endsWith("ant");
  }

  const maxCandidates =
    isPrepositionTrigger && (isAvoir || NARROW_PREPOSITIONS.has(effectiveToken)) ? 1 : 3;
  const candidates = [];
  // tracks the previous non-whitespace "word", whether or not it became a
  // candidate, so filler right after "en"/"de"/"à" can be recognized even
  // when that trigger is itself just filler inside an unrelated search;
  // the fused "d’" elision counts as "de" even though cleanWord() can't
  // split it from the word it's fused to
  let prevCleaned = deElisionMatch ? "de" : effectiveToken;
  let clauseBroken = false;
  if (articleRemainder !== null) {
    const remainderCleaned = cleanWord(articleRemainder);
    // a gerund right after the trigger ends the search outright (it's not
    // just an unrelated word to skip past - "en"/"le"/"la"/"les" governing a
    // gerund means the whole phrase is a fixed construction with no noun to
    // find), same treatment as punctuation
    if (isFillerAfter(prevCleaned, remainderCleaned, cache)) {
      clauseBroken = true;
    } else {
      candidates.push({ word: articleRemainder, tokenIndex: i });
    }
    prevCleaned = remainderCleaned;
    clauseBroken =
      clauseBroken ||
      endsGroup(articleRemainder) ||
      isTriggerWord(remainderCleaned) ||
      isPureVerb(remainderCleaned, cache);
  }
  let idx = i + 1;
  // the search looks at three words, but a degree adverb in front of the adjective ("un
  // bien plus grand nombre": bien, plus) is not one of them - the noun comes behind it
  let degreeAdverbs = 0;
  while (
    !clauseBroken &&
    candidates.length - degreeAdverbs < maxCandidates &&
    idx < tokens.length
  ) {
    if (!/^\s+$/.test(tokens[idx])) {
      if (startsGroup(tokens[idx])) {
        break;
      }
      const wordCleaned = cleanWord(tokens[idx]);
      if (
        CLAUSE_BREAKING_CONJUNCTIONS.has(wordCleaned) ||
        ELIDED_CONJUNCTION_RE.test(tokens[idx])
      ) {
        break;
      }
      // "n’ayez PAS peur": the particle of the negation is not the word being
      // looked for, the noun is the one behind it
      if (avoirNegated && candidates.length === 0 && NEGATION_ADVERBS.has(wordCleaned)) {
        prevCleaned = wordCleaned;
        idx++;
        continue;
      }
      // a fused "d’" ("des collecteurs d’impôts") is the preposition "de",
      // which ends the noun phrase just like the spelled-out one does (it is a
      // trigger word) - but fused to its noun it was scanned as one more
      // candidate, so the unambiguous "impôts" behind it beat the
      // adjective-flagged "collecteurs" and the wrong word got the colour
      if (candidates.length > 0 && DE_ELISION_RE.test(tokens[idx])) {
        break;
      }
      // right after a trigger that guarantees a noun phrase, the next word is
      // an adjective or the noun - never the clause's verb - so a verb form
      // that is also an adjective ("de sombres nuages") must not end the search
      const cannotBeVerb =
        mustBeNoun &&
        candidates.length === 0 &&
        isVerbFormAndAdjective(wordCleaned, cache);
      if (isFillerAfter(prevCleaned, wordCleaned, cache)) {
        clauseBroken = true;
      } else {
        candidates.push({ word: tokens[idx], tokenIndex: idx });
        // only the ones standing right behind the article ("une bête pas très grosse":
        // très comes behind the noun and is not meant)
        if (
          maxCandidates > 1 &&
          DEGREE_ADVERBS.has(wordCleaned) &&
          candidates.length - 1 === degreeAdverbs
        ) {
          degreeAdverbs++;
        }
      }
      prevCleaned = wordCleaned;
      if (
        endsGroup(tokens[idx]) ||
        isTriggerWord(wordCleaned) ||
        (isPureVerb(wordCleaned, cache) && !cannotBeVerb)
      ) {
        clauseBroken = true;
      }
    }
    idx++;
  }

  if (
    POSSESSIVE_VOWEL_EXCEPTION.has(cleanedToken) &&
    candidates.length > 0 &&
    VOWEL_START_RE.test(cleanWord(candidates[0].word))
  ) {
    expectedGender = null;
  }

  // true when the last candidate is also the last word of the phrase
  // (punctuation, a bracket, or the end of the line right after it) - only
  // then can an adjective-only word be the substantivized noun itself
  // ("d’un démoniaque;"), since nothing after it could be the real noun
  let phraseEnds = false;
  if (candidates.length > 0) {
    const last = candidates[candidates.length - 1];
    if (endsGroup(last.word)) {
      phraseEnds = true;
    } else {
      let k = last.tokenIndex + 1;
      while (k < tokens.length && /^\s+$/.test(tokens[k])) k++;
      phraseEnds =
        k >= tokens.length ||
        startsGroup(tokens[k]) ||
        CLAUSE_BREAKING_CONJUNCTIONS.has(cleanWord(tokens[k])) ||
        ELIDED_CONJUNCTION_RE.test(tokens[k]);
    }
  }

  return {
    outerPrefix,
    articlePrefix,
    articleRemainder,
    isGenderArticle,
    expectedGender,
    candidates,
    mustBeNoun,
    isAvoir,
    isEtre,
    isFaire,
    isPrepositionTrigger,
    phraseEnds,
  };
}

// candidates that COULD be an adjective used as the noun of the phrase
// ("le démoniaque avait été guéri", "d’un démoniaque;"): everything after
// the candidate inside the phrase is only a closed-class word or a pure verb
// (so nothing after it could be the real noun), or the phrase ends right
// there. Whether the word actually is an adjective with no noun sense is a
// separate dictionary check, done by the callers
function substantivizedCandidates(info, cache) {
  const { candidates, phraseEnds } = info;
  const result = [];
  for (let c = 0; c < candidates.length; c++) {
    const cleaned = cleanWord(candidates[c].word);
    if (!cleaned || isExcludedCandidate(cleaned) || cleaned in ELISION_ONLY_NOUNS) {
      continue;
    }
    const followers = candidates.slice(c + 1);
    const nothingFollows = followers.every((f) => {
      const followerCleaned = cleanWord(f.word);
      return isExcludedCandidate(followerCleaned) || isPureVerb(followerCleaned, cache);
    });
    if (nothingFollows && (followers.length > 0 || phraseEnds)) {
      result.push(candidates[c]);
    }
  }
  return result;
}

// the words right before an article and right after the candidate noun after
// it (empty when there is none), as cleaned words
function verbNeighbourWords(tokens, articleIndex, candidate, cache) {
  let p = articleIndex - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  let n = candidate.tokenIndex + 1;
  while (n < tokens.length && /^\s+$/.test(tokens[n])) n++;
  // a group boundary (see endsGroup/startsGroup) between the verb and the
  // phrase means the verb belongs to another clause
  const prevBelongs =
    p >= 0 && !endsGroup(tokens[p]) && !startsGroup(tokens[articleIndex]);
  const nextBelongs =
    n < tokens.length && !endsGroup(candidate.word) && !startsGroup(tokens[n]);
  const words = [
    prevBelongs ? cleanWord(tokens[p]) : "",
    nextBelongs ? cleanWord(tokens[n]) : "",
  ];
  // "la porte massive s’ouvrit": possible adjectives between the word and the verb
  // after it do not hide that verb, so the word behind them is looked at as well
  // (the one right behind the word stays in the list: "la bouche ouverte" - a
  // participle there is a sign of a verb itself)
  let last = candidate.word;
  let m = n;
  while (
    cache &&
    m < tokens.length &&
    !endsGroup(last) &&
    !startsGroup(tokens[m]) &&
    isPossibleAdjective(cleanWord(tokens[m]), cache)
  ) {
    last = tokens[m];
    m++;
    while (m < tokens.length && /^\s+$/.test(tokens[m])) m++;
  }
  if (m !== n && m < tokens.length && !endsGroup(last) && !startsGroup(tokens[m])) {
    words.push(cleanWord(tokens[m]));
  }
  return words;
}

// an unmistakable finite verb: a form of être/avoir/aller or a word the cache
// knows only as a verb (see isPureVerb)
function hasVerbNeighbour(tokens, articleIndex, candidate, cache) {
  return (
    verbNeighbourWords(tokens, articleIndex, candidate, cache).some(
      (w) => w !== "" && (AUXILIARY_VERB_FORMS.has(w) || isPureVerb(w, cache)),
    ) ||
    isFollowedByReflexive(tokens, candidate) ||
    isPrecededByInvertedVerb(tokens, articleIndex) ||
    isPrecededByCompoundVerb(tokens, articleIndex)
  );
}

// Verbs that take a bare infinitive right after them ("doit le faire", "va le
// voir", "j’ai voulu le savoir", "laisse le faire"): after such a verb "le" can
// be the pronoun in front of that infinitive. After any other verb the word
// behind an article cannot be a verb, so it is the noun. Matched by stem + an
// optional ending, all forms at once (finite, participles); a false match only
// switches a highlight off, never on. Used only for words already known as verbs
const INFINITIVE_TAKING_VERB_RE = new RegExp(
  "^(?:" +
    [
      "peu", "pouv", "pourr", "puis", "puiss", "pu", "veu", "voul", "voudr", "veuill",
      "doi", "dev", "devr", "dû", "sai", "sav", "saur", "sach", "su", "va", "all",
      "aill", "fai", "fass", "fer", "fon", "laiss", "voi", "voy", "verr", "entend",
      "sent", "regard", "envo", "fau", "fall", "os", "vien", "ven", "croi", "croy",
      "pens", "compt", "désir", "aim", "préfér", "préfèr", "souhait", "espér", "espèr",
      "sembl", "ir",
    ].join("|") +
    ")(?:oir|re|er|ez|ons|ais|ait|ions|iez|aient|ant|ra|rai|ras|rons|rez|ront|rais|rait|rions|riez|raient|[sxt]|nt|e|es|é|ée|ées|és|u|û)?$",
  "iu",
);

// the clause already has its verb when one stands right before the article: what
// follows the article is then its object, not a second verb ("a le pouvoir de
// jeter", "est le dîner"). Not after a verb that takes a bare infinitive
function isPrecededByPlainVerb(tokens, articleIndex, cache) {
  if (startsGroup(tokens[articleIndex])) return false;
  let p = articleIndex - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  if (p < 0 || endsGroup(tokens[p])) return false;
  const word = cleanWord(tokens[p]);
  if (INFINITIVE_TAKING_VERB_RE.test(word)) return false;
  return AUXILIARY_VERB_FORMS.has(word) || isPureVerb(word, cache);
}

// "il doit la danse", "il fait la part": right after a verb that takes a bare
// infinitive the next verb has to be an infinitive. A word that is not one
// ("danse", "part") cannot be the second verb, so it is the noun
function isPrecededByInfinitiveTakingVerb(tokens, articleIndex, cache) {
  if (startsGroup(tokens[articleIndex])) return false;
  let p = articleIndex - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  if (p < 0 || endsGroup(tokens[p])) return false;
  const word = cleanWord(tokens[p]);
  if (!INFINITIVE_TAKING_VERB_RE.test(word)) return false;
  return (
    AUXILIARY_VERB_FORMS.has(word) ||
    (word in cache && !isStaleCacheEntry(cache[word]) && normalizeCacheEntry(cache[word]).isVerb)
  );
}

// What the verb right before an article says about the words behind it:
//   "finite": the clause has its verb ("a le pouvoir", "ai donné la pêche", "osciller la
//     large pédale") - nothing behind the article is a second verb, not even an infinitive;
//   "infinitive-taking": a verb that takes a bare infinitive ("il doit la danse", "il doit
//     la porter") - a word behind the article can only be an infinitive verb, any other
//     form of a verb-ambiguous word ("danse", "part") is the noun;
//   null: no such verb, the word behind may well be a verb.
// Never after a preposition ("obligé d’aller", "content de partir").
function verbContextBefore(tokens, articleIndex, cache) {
  if (isPrecededByCompoundVerb(tokens, articleIndex) || isPrecededByPlainVerb(tokens, articleIndex, cache)) {
    return "finite";
  }
  if (isPrecededByInfinitiveTakingVerb(tokens, articleIndex, cache)) return "infinitive-taking";
  return null;
}

// "ai donné le pouvoir", "a pris la part": two verb words in a row stand right
// before the article - a form of avoir/être and a participle. Same reasoning
// ("le" is the article, not a pronoun); not after the participle of a verb that
// takes an infinitive ("j’ai voulu le savoir", "j’ai vu le faire")
function isPrecededByCompoundVerb(tokens, articleIndex) {
  if (startsGroup(tokens[articleIndex])) return false;
  let p = articleIndex - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  if (p < 1 || endsGroup(tokens[p])) return false;
  const participle = cleanWord(tokens[p]);
  if (
    INFINITIVE_TAKING_VERB_RE.test(participle) ||
    !(ALL_PARTICIPLE_FORMS.has(participle) || PAST_PARTICIPLE_ENDING_RE.test(participle))
  ) {
    return false;
  }
  let q = p - 1;
  while (q >= 0 && /^\s+$/.test(tokens[q])) q--;
  if (q < 0 || endsGroup(tokens[q])) return false;
  return AUXILIARY_VERB_FORMS.has(cleanWord(tokens[q]));
}
// "vois-tu la paille", "dit-il la vérité", "donne-moi la main": a verb with a
// pronoun hooked on behind a hyphen (inversion, imperative) stands right before
// the article. ("rendez-vous" is a noun)
const INVERTED_VERB_RE =
  /^(?!rendez-vous)\p{L}+(?:-t)?-(?:je|tu|il|elle|on|nous|vous|ils|elles|ce|moi|toi|lui|leur|y|en)$/iu;
function isPrecededByInvertedVerb(tokens, articleIndex) {
  let p = articleIndex - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  return p >= 0 && !startsGroup(tokens[articleIndex]) && INVERTED_VERB_RE.test(tokens[p]);
}

// "la foule se pressait", "la porte s’ouvre": the reflexive "se"/"s’" stands
// between the subject and its verb, so the word right before it is the subject
// noun, never the verb
function isFollowedByReflexive(tokens, candidate) {
  if (endsGroup(candidate.word)) return false;
  let n = candidate.tokenIndex + 1;
  while (n < tokens.length && /^\s+$/.test(tokens[n])) n++;
  return n < tokens.length && /^s(?:e$|['’]\p{L})/iu.test(tokens[n]);
}

// prepositions that follow a bare noun ("femme de son frère", "peur de la
// mort", "fils du roi", "homme à la tête dure"). "de"/"d’" in all their forms
const PREPOSITIONS_AFTER_NOUN = new Set([
  "de", "du", "des", "à", "au", "aux", "dans", "avec", "pour", "sans", "sur",
  "sous", "par", "chez", "contre", "entre", "vers", "en", "parmi", "selon",
]);
// words the dictionary lists as nouns that are in fact adverbs/quantifiers
// before "de" ("beaucoup de", "assez de") - never a noun there
const NOT_A_NOUN_BEFORE_PREPOSITION = new Set([
  "beaucoup", "assez", "trop", "tant", "autant", "plus", "moins", "peu",
  "combien", "bien", "rien", "tout", "avant", "après", "loin", "près",
  "autour", "ainsi", "lors", "afin", "quant", "hors", "jusque", "pas",
  "dehors", "dedans", "dessus", "dessous", "devant", "derrière", "ailleurs",
  "ensemble", "alors", "encore", "toujours", "jamais", "souvent", "hier",
]);

// every form (masculine, feminine, plural, variant) of the adjectives with
// special forms (src/fr/irregular_adjectives.json, built from Lexique by
// extract_irregular_adjectives.js). The noun dictionary often knows only the
// noun reading of such a form ("blanche" = the name Blanche), so a form from
// this list is never taken as an unambiguous noun
const ADJECTIVE_FORMS = new Set();
for (const [masculine, forms] of Object.entries(
  JSON.parse(fs.readFileSync(path.join(__dirname, "irregular_adjectives.json"), "utf8")),
)) {
  ADJECTIVE_FORMS.add(masculine);
  for (const form of Object.values(forms)) ADJECTIVE_FORMS.add(form);
}

const PRONOUNS_BEFORE_VERB = new Set([
  "je", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ne", "qui",
  "se", "me", "te", "y", "en", "lui", "leur", "ce", "ça", "cela", "n", "s", "j",
  "m", "t", "c", "qu",
]);

// the next real word after tokens[i] is one of PREPOSITIONS_AFTER_NOUN (a fused
// "d’" counts as "de")
function isFollowedByPreposition(tokens, i) {
  if (endsGroup(tokens[i])) return false;
  let n = i + 1;
  while (n < tokens.length && /^\s+$/.test(tokens[n])) n++;
  if (n >= tokens.length || startsGroup(tokens[n])) return false;
  return DE_ELISION_RE.test(tokens[n]) || PREPOSITIONS_AFTER_NOUN.has(cleanWord(tokens[n]));
}

// the cleaned word that could be a bare noun in front of a preposition ("femme
// de son frère"): not preceded by an article or any other trigger word of its own
// (those searches already decide it), not a name, and not a closed-class word.
// Returns "" when it is not one
function bareNounCandidate(tokens, i, nounGender) {
  const token = tokens[i];
  if (!isFollowedByPreposition(tokens, i)) return "";
  const cleaned = cleanWord(token);
  if (cleaned.length < 3 || !/^\p{L}+$/u.test(cleaned)) return "";
  if (isTriggerWord(cleaned) || isExcludedCandidate(cleaned)) return "";
  if (NOT_A_NOUN_BEFORE_PREPOSITION.has(cleaned) || AUXILIARY_VERB_FORMS.has(cleaned)) return "";
  // right behind a subject pronoun or "ne" the word is the verb of the clause
  // ("il ne cesse de parler"), however the dictionary tags it
  let p = i - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  if (p >= 0 && PRONOUNS_BEFORE_VERB.has(effectiveWord(tokens[p]))) return "";
  // behind another noun it is an adjective that the dictionary also lists as a
  // noun ("la jument blanche à ..."), not a second noun
  if (p >= 0 && !endsGroup(tokens[p])) {
    const previous = lookupNounEntry(cleanWord(tokens[p]), nounGender);
    if (previous?.gender && !previous.isVerb) return "";
  }
  // a capitalized word inside a sentence is a name ("Pierre de")
  if (CAPITALIZED_WORD_RE.test(token) && !isSentenceStart(tokens, i)) return "";
  return cleaned;
}

// "Cent mesures d’huile", "trois mesures de farine": a plural word right behind a
// number is the noun even when it is also a verb form ("mesures"), unless a subject
// pronoun stands in front of the number ("nous deux restons de ..."); an adjective
// reading still keeps it out ("deux petits"), and so does a noun of both genders
// ("cent livres de myrrhe" are la livre, the dictionary's le livre would be wrong)
function isPluralNounAfterNumber(tokens, i, cleaned, entry) {
  if (entry.isAdjective || entry.dualGender || !/[sx]$/.test(cleaned)) return false;
  let p = i - 1;
  while (p >= 0 && /^\s+$/.test(tokens[p])) p--;
  if (p < 0 || !FRENCH_NUMBER_WORD_SET.has(cleanWord(tokens[p]))) return false;
  let q = p - 1;
  while (q >= 0 && /^\s+$/.test(tokens[q])) q--;
  return q < 0 || !PRONOUNS_BEFORE_VERB.has(effectiveWord(tokens[q]));
}

// only an unambiguous noun counts: a gender of its own, and no verb or adjective
// sense that could be what the word is here ("hache" is also hacher)
function bareNounGender(tokens, i, nounGender, cache) {
  const cleaned = bareNounCandidate(tokens, i, nounGender);
  if (!cleaned) return null;
  const entry = lookupNounEntry(cleaned, nounGender, cache);
  if (!entry || !entry.gender || entry.capitalizedOnly) return null;
  if (!isUnambiguousNoun(entry) && !isPluralNounAfterNumber(tokens, i, cleaned, entry)) return null;
  if (entry.hasCapitalizedVariant && CAPITALIZED_WORD_RE.test(tokens[i])) return null;
  return entry.gender;
}

function highlightNounGender(line, nounGender, cache) {
  const tokens = line.split(TOKEN_SPLIT_RE);
  const result = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    const info = findArticleInfo(tokens, i, cache);

    if (!info) {
      const bareGender = bareNounGender(tokens, i, nounGender, cache);
      if (bareGender) {
        const { prefix, core, suffix } = extractHighlightSpan(token);
        result.push(prefix);
        result.push(`<span class="${bareGender}">${withBoldEnding(core, bareGender)}</span>`);
        result.push(suffix);
      } else {
        result.push(token);
      }
      i++;
      continue;
    }

    const {
      outerPrefix,
      articlePrefix,
      articleRemainder,
      expectedGender,
      candidates,
      mustBeNoun,
      isAvoir,
      isEtre,
      isFaire,
      isPrepositionTrigger,
    } = info;
    // 1. the verb before the article is looked at ONCE and tells what the words behind
    // it cannot be; the search below then goes its general way (see verbContextBefore)
    const verbContext = isPrepositionTrigger ? null : verbContextBefore(tokens, i, cache);
    const isTout = TOUT_FORMS.has(cleanWord(articlePrefix));
    const isSuperlative =
      articleRemainder === null &&
      SUPERLATIVE_DETERMINERS.has(cleanWord(articlePrefix)) &&
      SUPERLATIVE_MARKERS.has(followingWordOf(tokens, i, null));
    // a modifier word was already passed in the superlative phrase: a word
    // after it that is also ambiguous can then be the noun it modifies
    let sawModifier = false;

    let matchedGender = null;
    let matchedCandidate = null;
    let fallbackGender = null;
    let fallbackCandidate = null;
    let fallbackUntagged = false;
    let verbFallbackGender = null;
    let verbFallbackCandidate = null;
    for (const candidate of candidates) {
      const cleaned = cleanWord(candidate.word);
      // a determiner or other closed-class word can't itself be the noun -
      // skip it so an unrelated search can't swallow it as a false match
      if (isExcludedCandidate(cleaned)) {
        if (ALMOST_ALWAYS_ADJECTIVES.includes(cleaned)) sawModifier = true;
        continue;
      }
      // "la plus belle chose": a degree adverb with more words behind it in
      // the phrase modifies the next word - the noun comes later (see
      // DEGREE_ADVERBS)
      // (a lone punctuation mark behind it - "pour ton bien ;" - is not a word)
      if (
        DEGREE_ADVERBS.has(cleaned) &&
        candidates.some(
          (later) =>
            later.tokenIndex > candidate.tokenIndex && cleanWord(later.word) !== "",
        )
      ) {
        continue;
      }
      if (cleaned in ELISION_ONLY_NOUNS) {
        if (candidate.tokenIndex === i) {
          matchedGender = ELISION_ONLY_NOUNS[cleaned];
          matchedCandidate = candidate;
          break;
        }
        continue; // found at a distance - never trust it (see comment above)
      }
      if (
        cleaned in ELISION_NOUNS_AFTER_PREPOSITION &&
        candidate.tokenIndex === i &&
        mustBeNoun
      ) {
        matchedGender = ELISION_NOUNS_AFTER_PREPOSITION[cleaned];
        matchedCandidate = candidate;
        break;
      }
      const foundEntry = lookupNounEntry(cleaned, nounGender, cache);
      // "le rire", "le dîner", "l’aller": the word right after le/la/les/l’ is a form
      // of verbs that take no direct object, so the article cannot be an object
      // pronoun (there is nothing to be the object of) - the word is the noun. Not
      // for forms that also belong to a transitive verb ("la vit": vivre / voir)
      if (
        foundEntry &&
        candidate === candidates[0] &&
        PLAIN_ARTICLE_RE.test(tokens[i]) &&
        isIntransitiveOnlyForm(cleaned) &&
        (expectedGender ?? foundEntry.gender)
      ) {
        matchedGender = expectedGender ?? foundEntry.gender;
        matchedCandidate = candidate;
        break;
      }
      // "tout" is also an adverb/pronoun, so the gender it seems to give is not
      // reliable: a noun with no gender of its own in the dictionary cannot
      // take it from "tout" ("tout autour" = all around, not a noun phrase)
      if (isTout && foundEntry && !foundEntry.gender) {
        continue;
      }
      // "de bonnes nouvelles", "des belles histoires": a plural has no article to
      // read the gender from, but a feminine-only adjective form right in front
      // of a noun with no gender of its own ("nouvelles" - the dictionary lists
      // no gender for it) says it is feminine
      const candidateIndex = candidates.indexOf(candidate);
      const precededByFeminineAdjective =
        candidateIndex > 0 &&
        FEMININE_ADJECTIVE_FORMS.has(cleanWord(candidates[candidateIndex - 1].word));
      let rawEntry =
        foundEntry &&
        effectiveEntry(
          foundEntry,
          expectedGender ?? (precededByFeminineAdjective && !foundEntry.gender ? "f" : null),
        );
      // the dictionary gives a noun one gender, but an adjective used as a noun
      // ("le mort s’assit", la mort) or any noun of both genders can have either, so
      // when the noun is certain - behind a preposition, or with an unmistakable verb
      // next to it - the article decides, whatever kind of word the dictionary says
      if (
        !rawEntry &&
        foundEntry &&
        expectedGender &&
        candidate === candidates[0] &&
        (mustBeNoun ||
          (!foundEntry.isInfinitive &&
            !cleaned.endsWith("ant") &&
            hasVerbNeighbour(tokens, i, candidate, cache)))
      ) {
        rawEntry = { ...foundEntry, gender: expectedGender };
      }
      if (!rawEntry) {
        continue;
      }
      // the dictionary spells this word only with a capital ("Égypte"): it is
      // a name, and only an occurrence that is itself capitalized is that name
      // (a single letter is an abbreviation - "par M. Kœhler" - not a noun)
      if (
        rawEntry.capitalizedOnly &&
        (cleaned.length < 2 || !isCapitalizedOccurrence(candidate.word))
      ) {
        continue;
      }
      // this exact occurrence is capitalized, and the dictionary also
      // recognizes a capitalized sense for the word (a name) - can't tell
      // from the text alone which sense is meant here, so skip it
      if (rawEntry.hasCapitalizedVariant && CAPITALIZED_WORD_RE.test(candidate.word)) {
        continue;
      }
      // (lookupNounEntry already made the adjectives that Yandex tags as plain
      // nouns ambiguous, so the search keeps looking for the real noun that
      // follows: "troisième jour" -> "jour", not "troisième" itself; and
      // "un jeune homme" no longer stops at "jeune" as a verb-ambiguous word)
      let entry = rawEntry;
      // right behind avoir a word that is a verb only as an agreeing participle
      // ("n’ayez crainte") is the noun (see AGREEING_PARTICIPLE_ONLY_FORMS)
      if (
        isAvoir &&
        entry.isVerb &&
        !entry.isAdjective &&
        AGREEING_PARTICIPLE_ONLY_FORMS.has(cleaned)
      ) {
        entry = { ...entry, isVerb: false };
      }
      // after a form of avoir only an unambiguous noun counts (see isAvoirTrigger)
      // behind être a participle is the verb ("est venue", "est mise", "est arrivée"),
      // even when it is also a noun
      if (
        isEtre &&
        (PARTICIPLE_ONLY_FORMS.has(cleaned) || PAST_PARTICIPLE_ENDING_RE.test(cleaned))
      ) {
        continue;
      }
      // behind faire a finite verb form cannot stand ("il fait nuit": nuit is
      // also a form of nuire, "faire attention"), only an infinitive can ("fait
      // venir"), so the dictionary's verb flag only counts for infinitive-looking
      // words there
      if (isFaire && entry.isVerb && !FAIRE_INFINITIVE_RE.test(cleaned)) {
        entry = { ...entry, isVerb: false };
      }
      // "l’en ferait repentir": an infinitive stays the verb even when the dictionary
      // entry of the word has no verb flag (the verb list of Lexique knows it); and a
      // capitalized name behind faire is no bare noun ("ce que fit David")
      if (
        isFaire &&
        (LEXIQUE_VERB_LEMMAS.has(cleaned) || CAPITALIZED_WORD_RE.test(candidate.word))
      ) {
        continue;
      }
      if (
        isAvoir &&
        (entry.isAdjective || entry.isVerb) &&
        !isBareNounException(tokens, candidate, cleaned, cache)
      ) {
        continue;
      }
      // the verb before the article already makes the word behind it a non-verb: the
      // dictionary's verb flag no longer counts (a present participle is still a
      // participle, and after a verb that takes an infinitive an infinitive stays one)
      if (
        verbContext &&
        entry.isVerb &&
        entry.gender &&
        !cleaned.endsWith("ant") &&
        (verbContext === "finite" || !entry.isInfinitive) &&
        // the word after the article, or after possible adjectives only (up to the third
        // word): "la large pédale". Anything else in front of it ("l’as prévenu") is
        // another word of the clause
        onlyPossibleAdjectivesBefore(candidates, candidate, cache)
      ) {
        entry = { ...entry, isVerb: false };
      }
      if (isUnambiguousNoun(entry)) {
        matchedGender = entry.gender;
        matchedCandidate = candidate;
        break;
      }
      // superlative: an adjective ("la plus belle qui soit") is not the noun,
      // and nothing is the noun by default - an ambiguous word only counts
      // when a modifier stands in front of it ("la plus grande force")
      if (isSuperlative && !sawModifier) {
        sawModifier = true;
        continue;
      }
      if (entry.isVerb) {
        // normally an infinitive doesn't reliably follow an article, so
        // this is untrustworthy - except right after "du"/"au"/"de la"/
        // "à la", where a noun is grammatically guaranteed and this may
        // be the only candidate available at all
        // the FIRST such candidate wins: right after a determiner the head
        // noun is the word closest to it, anything further along ("ma force
        // est épuisée" -> "est", the noun "east") is something else
        // ...and a form of être/avoir only counts when it is the FIRST word
        // after the article ("à l’est"): further along it is the verb of the
        // clause ("le maître est ici")
        // ...except a word that can be an adjective ("pesant", "brillant", a word
        // of the adjective lists): it is only a last-resort noun, and a plain
        // noun with a gender of its own among the first three words is the head
        // ("un pesant fardeau"). The clear noun always beats the doubtful one
        const mayBeAdjective =
          cleaned.endsWith("ant") ||
          entry.isAdjective ||
          ADJECTIVE_FORMS.has(cleaned) ||
          UNTAGGED_ADJECTIVE_WORDS.has(cleaned);
        if (
          mustBeNoun &&
          !verbFallbackCandidate &&
          (!AUXILIARY_VERB_FORMS.has(cleaned) || candidate === candidates[0]) &&
          !(mayBeAdjective && hasLaterUnambiguousNoun(candidates, candidate, nounGender, cache))
        ) {
          verbFallbackGender = entry.gender;
          verbFallbackCandidate = candidate;
          // a determiner that guarantees a noun is followed by adjectives and
          // then the noun itself, never a verb - so the first word that can be
          // the noun IS the head, and whatever comes after it is outside the
          // phrase: it must not take over the highlight ("sa tente autour de
          // lui": "autour" is a dictionary noun too, but "tente" comes first)
          break;
        }
        // "les premières places" / "les premiers sièges": "les" itself does
        // not prove a plural noun phrase (it can be the pronoun: "il les
        // place"), but an untagged adjective stands right behind it, and a
        // pronoun is not followed by a prenominal adjective. A verb-ambiguous
        // word ending in -s/-x directly behind that adjective is then the head
        // noun: if "les premiers" were the subject, its verb would end in -nt
        // ("les premiers siègent" keeps "premiers" as the noun)
        if (
          !mustBeNoun &&
          !verbFallbackCandidate &&
          entry.gender &&
          PLURAL_ARTICLES.has(cleanWord(articlePrefix)) &&
          /[sx]$/.test(cleaned) &&
          candidates.indexOf(candidate) > 0 &&
          UNTAGGED_ADJECTIVE_WORDS.has(
            cleanWord(candidates[candidates.indexOf(candidate) - 1].word),
          )
        ) {
          verbFallbackGender = entry.gender;
          verbFallbackCandidate = candidate;
          break;
        }
        // "la bonne part", "la belle danse": an adjective-like word (a noun entry
        // with no gender of its own, "bonne", "belle") stands right behind the
        // article, and a pronoun is not followed by an adjective - so "la" is the
        // article, and the verb-ambiguous word directly after that adjective is
        // the head noun, not a verb (and not the adjective taken for the noun)
        if (
          !mustBeNoun &&
          !verbFallbackCandidate &&
          entry.gender &&
          candidates.indexOf(candidate) > 0 &&
          isAdjectiveLikeCandidate(
            candidates[candidates.indexOf(candidate) - 1],
            fallbackUntagged ? fallbackCandidate : null,
          )
        ) {
          verbFallbackGender = entry.gender;
          verbFallbackCandidate = candidate;
          break;
        }
        // "la hache est mise", "brûlera la paille": right after the article the
        // word is the noun when an unmistakable finite verb stands right before
        // the article or right after the word itself - a clause needs its verb,
        // so the doubtful word cannot be that verb as well. Not for an
        // infinitive or a participle ("doit la porter")
        if (
          !mustBeNoun &&
          !verbFallbackCandidate &&
          candidate === candidates[0] &&
          entry.gender &&
          !entry.isInfinitive &&
          !cleaned.endsWith("ant") &&
          hasVerbNeighbour(tokens, i, candidate, cache)
        ) {
          verbFallbackGender = entry.gender;
          verbFallbackCandidate = candidate;
          break;
        }
        continue;
      }
      // also usable as an adjective (e.g. "grand") - keep looking for a
      // later word that's unambiguously the noun, but remember this one
      // (preferring the latest such candidate) in case nothing better turns up
      if (isTout) {
        continue; // "tous purs": a predicate adjective, see TOUT_FORMS
      }
      fallbackGender = entry.gender;
      fallbackCandidate = candidate;
      // an adjective whose noun entry has no gender of its own ("grosse",
      // "vrai") is an adjective for all practical purposes, just like the
      // untagged ones: a verb-ambiguous word behind it is the head noun ("une
      // grosse meule"), unlike a real noun that is also an adjective ("le
      // maître garde")
      fallbackUntagged = UNTAGGED_ADJECTIVE_WORDS.has(cleaned) || !foundEntry.gender;
    }

    // a verb-ambiguous word that comes AFTER an untagged adjective ("un tel
    // pouvoir") inside a guaranteed noun phrase must be the head noun - such
    // a word is never the noun itself, and a verb can't follow the adjective
    // there. Deliberately NOT done for a dictionary adjective that is also a
    // real noun ("le maître garde": "maître" is the noun, "garde" the verb) -
    // those keep the closer word, as before
    if (
      !matchedCandidate &&
      verbFallbackCandidate &&
      fallbackCandidate &&
      fallbackUntagged &&
      verbFallbackCandidate.tokenIndex > fallbackCandidate.tokenIndex
    ) {
      matchedGender = verbFallbackGender;
      matchedCandidate = verbFallbackCandidate;
    }
    if (!matchedCandidate && fallbackCandidate) {
      matchedGender = fallbackGender;
      matchedCandidate = fallbackCandidate;
    }
    if (!matchedCandidate && verbFallbackCandidate) {
      matchedGender = verbFallbackGender;
      matchedCandidate = verbFallbackCandidate;
    }
    // last resort: nothing in the phrase is a noun, and its final word can be an
    // adjective ("d’un démoniaque;", "rend la pareille") - it can only be the
    // adjective used as a noun, and the article says which gender. Never for an
    // elided "l’"/plural article (no gender to read). A POSSIBLE adjective is
    // enough, not only a word the dictionary tags as an adjective alone: an
    // inflected form is often tagged by its lemma only ("pareille" - "pareil"),
    // the Lexique forms list then says what it is
    if (!matchedCandidate && expectedGender && !isTout && !isSuperlative) {
      for (const candidate of substantivizedCandidates(info, cache)) {
        const cleaned = cleanWord(candidate.word);
        const cached = cleaned in cache ? normalizeCacheEntry(cache[cleaned]) : null;
        const isAdjectiveForm = !!cached && isPossibleAdjective(cleaned, cache);
        // "la toutepuissance paternelle": a word in front of it that the dictionary does
        // not know at all (not a noun, verb form, adjective, adverb...) may well be the
        // noun - then nothing is highlighted rather than the adjective
        const unknownBefore = candidates.some((other) => {
          if (other.tokenIndex >= candidate.tokenIndex) return false;
          return isUnknownWord(cleanWord(other.word), cache);
        });
        // "la porte massive", "la figure bien faite": a word in front of it that can be a
        // noun ("porte", "figure" - left unconfirmed because a verb is also possible) makes
        // the adjective just an adjective, not the noun
        const nounBefore = candidates.some((other) => {
          if (other.tokenIndex === candidate.tokenIndex) return false;
          const otherEntry = lookupNounEntry(cleanWord(other.word), nounGender, cache);
          return !!otherEntry && !!otherEntry.gender;
        });
        if (
          isAdjectiveForm &&
          !PRONOUN_LIKE_FORMS.has(cleaned) &&
          !nounBefore &&
          !unknownBefore &&
          !(cached.hasCapitalizedVariant && CAPITALIZED_WORD_RE.test(candidate.word))
        ) {
          matchedGender = expectedGender;
          matchedCandidate = candidate;
          break;
        }
      }
    }

    if (!matchedGender) {
      result.push(token);
      i++;
      continue;
    }

    if (matchedCandidate.tokenIndex === i) {
      // the noun is the elision remainder itself ("l'" + noun) - only the
      // noun part is highlighted, never the article (and never a trailing
      // "-ci"/"-là" or punctuation that may have come along with it)
      const { core: remainderCore, suffix: remainderSuffix } =
        extractHighlightSpan(articleRemainder);
      result.push(articlePrefix);
      result.push(`<span class="${matchedGender}">${withBoldEnding(remainderCore, matchedGender)}</span>`);
      result.push(remainderSuffix);
      i++;
    } else {
      // only the noun is highlighted - articles are never highlighted
      // themselves (too many false positives: "le"/"la" are often pronouns,
      // not articles, and the lookahead can land on an unrelated noun)
      result.push(outerPrefix);
      result.push(articlePrefix);
      if (articleRemainder !== null) {
        result.push(articleRemainder);
      }
      i++;
      while (i < matchedCandidate.tokenIndex) {
        result.push(tokens[i]);
        i++;
      }
      const { prefix: nounPrefix, core: nounCore, suffix: nounSuffix } =
        extractHighlightSpan(tokens[matchedCandidate.tokenIndex]);
      result.push(nounPrefix);
      result.push(`<span class="${matchedGender}">${withBoldEnding(nounCore, matchedGender)}</span>`);
      result.push(nounSuffix);
      i = matchedCandidate.tokenIndex + 1;
    }
  }
  return result.join("");
}

function collectUnresolvedWords(line, nounGender, unresolved, cache) {
  const tokens = line.split(TOKEN_SPLIT_RE);
  for (let i = 0; i < tokens.length; i++) {
    const info = findArticleInfo(tokens, i, cache);
    if (!info) {
      // a bare noun in front of a preposition ("femme de son frère") must be
      // known to be highlighted (see bareNounGender)
      const bare = bareNounCandidate(tokens, i, nounGender);
      if (bare) unresolved.add(bare);
      continue;
    }

    for (const candidate of info.candidates) {
      const cleaned = cleanWord(candidate.word);
      if (isExcludedCandidate(cleaned)) {
        continue;
      }
      if (cleaned in ELISION_ONLY_NOUNS) {
        if (candidate.tokenIndex === i) break; // resolved - see ELISION_ONLY_NOUNS
        continue; // found at a distance - never trust it
      }
      // a name that an older build cached as "not a noun" (before the
      // capital-only entries were read, see fetchGenderFromYandex) is dropped
      // from the cache so it is looked up again
      if (
        cleaned in cache &&
        isCapitalizedOccurrence(candidate.word) &&
        lacksCapitalizedInfo(cache[cleaned])
      ) {
        delete cache[cleaned];
      }
      const foundEntry = lookupNounEntry(cleaned, nounGender, cache);
      if (foundEntry) {
        // an old genderless noun entry doesn't say whether it is also an
        // adjective - re-check it (the word itself, or its singular)
        for (const key of [cleaned, ...singularForms(cleaned)]) {
          if (key in cache && lacksGenderlessAdjectiveInfo(cache[key])) {
            unresolved.add(key);
          }
        }
        const rawEntry = effectiveEntry(foundEntry, info.expectedGender);
        if (!rawEntry) {
          continue; // found but doesn't fit the article - not a dictionary gap
        }
        // the same reading as highlightNounGender (lookupNounEntry and
        // isUnambiguousNoun), or a later unresolved word in the same chain
        // (e.g. "jour" in "troisième jour") would never get queued
        const entry = rawEntry;
        if (isUnambiguousNoun(entry)) {
          break; // unambiguous match found - highlightNounGender would stop here too
        }
        // ambiguous (adjective) or verb-only (last-resort fallback when
        // mustBeNoun) - either way it's already resolved, not a dictionary gap
        continue;
      }
      if (cleaned) {
        unresolved.add(cleaned);
      }
    }
    // the adjective-only last resort in highlightNounGender needs the
    // `isAdjectiveOnly` flag, which older cache entries predate - look the
    // phrase-final word up again, but only here (not for every cached word)
    // the word right after a trigger decides the infinitive checks (see
    // isInfinitiveLike), so an old entry that doesn't say whether it is an
    // infinitive is looked up again
    const firstCandidate = info.candidates[0];
    if (firstCandidate) {
      const cleaned = cleanWord(firstCandidate.word);
      if (cleaned in cache && lacksInfinitiveInfo(cache[cleaned])) {
        unresolved.add(cleaned);
      }
      // a verb-ambiguous word right after the article is decided by the verbs
      // next to it (see hasVerbNeighbour), so those must be known: the one
      // BEFORE the article is never a candidate, so it is queued here
      if (cleaned in cache && normalizeCacheEntry(cache[cleaned]).isVerb) {
        for (const w of verbNeighbourWords(tokens, i, firstCandidate, cache)) {
          if (w && !(w in cache)) unresolved.add(w);
        }
      }
    }
    if (info.expectedGender) {
      for (const candidate of substantivizedCandidates(info, cache)) {
        const cleaned = cleanWord(candidate.word);
        if (cleaned in cache && lacksAdjectiveInfo(cache[cleaned])) {
          unresolved.add(cleaned);
        }
      }
    }
  }
}

const GENDER_CACHE_PATH = "./src/fr/noun_gender_cache.json";

function loadGenderCache() {
  try {
    return JSON.parse(fs.readFileSync(GENDER_CACHE_PATH, "utf8"));
  } catch {
    return {};
  }
}

// the cache is rewritten after every chapter, and on Windows an antivirus
// scan or an editor's file watcher can briefly hold the file right after a
// write, making the next open fail with an UNKNOWN error - a short retry is
// enough, and failing the whole multi-minute build over it is not worth it
function saveGenderCache(cache) {
  const json = JSON.stringify(cache, null, 2);
  const MAX_ATTEMPTS = 10;
  for (let attempt = 1; ; attempt++) {
    try {
      fs.writeFileSync(GENDER_CACHE_PATH, json);
      return;
    } catch (e) {
      if (attempt >= MAX_ATTEMPTS) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100 * attempt);
    }
  }
}

async function getYandexJson(word) {
  const url = new URL(
    "https://dictionary.yandex.net/dicservice.json/lookupMultiple",
  );
  url.searchParams.set("ui", "ru");
  url.searchParams.set("lang", "fr-ru");
  url.searchParams.set("dict", "fr-ru.regular");
  url.searchParams.set("type", "regular");
  url.searchParams.set("flags", "15783");
  url.searchParams.set("srv", "tr-text");
  url.searchParams.set("text", word);
  const response = await fetch(url);
  return response.json();
}

// manual corrections for words where Yandex itself returns the wrong
// gender, or (like "feu") a real but vanishingly rare second sense ("feu
// mon père" = my late father) that makes the fallback-chain wrongly skip
// past the common noun reading ("feu" = fire) to an unrelated later word
// An override changes the GENDER only. Whether the word is also a verb form (or
// an infinitive) stays as Yandex reports it and is decided in context like for
// any other ambiguous word: "lis" = lily (Yandex gives it no gender) is also "je
// les lis", "cesse" is also "il cesse", "conseiller" is also an infinitive
const GENDER_OVERRIDES = { pierre: "f", feu: "m", conseiller: "m", corde: "f", cesse: "f", lis: "m" };

// returns { gender: "m"|"f"|null, isAdjective: boolean, isVerb: boolean,
// isNoun: boolean } for the cache. `isNoun` is true whenever Yandex lists a
// noun entry for the word - even without a gender ("joue" = cheek is tagged
// "nn" with no "gen" at all), in which case the gender is read off the
// article at the point of use instead (see effectiveEntry)
async function fetchGenderFromYandex(word) {
  const json = await getYandexJson(word);
  const regular = json["fr-ru"]?.["regular"] ?? [];
  // Yandex sometimes answers with a related/suggested word instead of the
  // one asked for (e.g. querying "devant" also returns a "devoir" entry) -
  // only entries for the exact word asked about are meaningful for GENDER.
  // A plural query (e.g. "sièges") normalizes to the singular lemma in
  // Yandex's response ("siège"), so that's accepted too.
  // Case must match exactly (not just case-insensitively): a place/person
  // name queried lowercase (e.g. "jérusalem") comes back under its own
  // entry spelled "Jérusalem" with no separate lowercase entry at all - that
  // capitalization is the dictionary's only spelling, not incidental, and
  // means there is no common-noun sense to report at all
  const lower = word.toLowerCase();
  const singulars = singularForms(lower);
  const lowerEntries = regular.filter((it) => {
    const text = it.text;
    return text === lower || singulars.includes(text);
  });
  // a word the dictionary spells ONLY with a capital ("Égypte", "Israël",
  // "France" queried lowercase) is a name, and a name that Yandex tags as a
  // noun is a noun for sure - so those entries are used when there is no
  // lowercase one. Highlighting is limited to capitalized occurrences
  // (capitalizedOnly), and a name Yandex doesn't know at all ("Judée") stays
  // unhighlighted: nothing says it is a noun
  const capitalOnlyEntries =
    lowerEntries.length > 0
      ? []
      : regular.filter((it) => {
          if (!it.text) return false;
          const textLower = it.text.toLowerCase();
          return textLower !== it.text && (textLower === lower || singulars.includes(textLower));
        });
  const capitalizedOnly = capitalOnlyEntries.length > 0;
  const entries = capitalizedOnly ? capitalOnlyEntries : lowerEntries;
  // a capitalized instance in the source text (e.g. "Pierre"/"Jean"/"Lot")
  // is only ever highlighted as the common noun when the dictionary has NO
  // separate capitalized entry at all - if it does (even alongside a
  // genuine lowercase sense, like "pierre"/"Pierre" = stone/Pierre), that
  // confirms the word is also a recognized name, and there is no way to
  // tell from the text alone which sense this particular capitalized
  // instance means, so it's left unhighlighted rather than guessed at
  // (a capital-only word is the exception: the name IS the only sense there)
  const hasCapitalizedVariant =
    !capitalizedOnly &&
    regular.some((it) => {
      if (!it.text) return false;
      const textLower = it.text.toLowerCase();
      const matchesWord = textLower === lower || singulars.includes(textLower);
      return matchesWord && it.text !== textLower;
    });
  // what a cache entry says about capital-only spelling; the flag also marks
  // the entry as written after capital-only entries were read (see
  // lacksCapitalizedInfo)
  const capitalInfo = capitalizedOnly
    ? { capitalizedOnly: true, isCapitalizedChecked: true }
    : { isCapitalizedChecked: true };
  const noun = entries.find((it) => it.pos?.code === "nn");
  const gen = noun?.gen?.code;
  const gender = gen === "m" || gen === "f" ? gen : null;
  const isNoun = noun !== undefined;
  // also for a noun entry WITHOUT a gender ("vrai": adj + adv + nn with no
  // "gen"): it is used with the gender of the article, so it must still
  // count as ambiguous - otherwise "le vrai cep" stops at "vrai" and never
  // reaches the real noun
  const isAdjective = isNoun && entries.some((it) => it.pos?.code === "adj");
  // an adjective with no noun entry at all ("démoniaque") - can still be
  // the noun of a phrase when used substantivally ("d’un démoniaque")
  const isAdjectiveOnly =
    !capitalizedOnly && !isNoun && entries.some((it) => it.pos?.code === "adj");
  // a word that Yandex also lists as a verb ("vrb") is normally treated as
  // not a noun at all, even when it has a rare noun sense too (e.g.
  // "porter", "aller") - an infinitive doesn't reliably follow an article
  // the way an adjective does. The gender is still kept (tagged isVerb)
  // rather than discarded, for the rare case where a noun is grammatically
  // guaranteed (e.g. right after "du"/"au"/"de la"/"à la") and this is the
  // only candidate available.
  // Unlike gender/adjective, this checks the UNFILTERED response: a
  // conjugated form ("ai", "trouvé") comes back under its infinitive
  // ("avoir", "trouver") in `text`, which the exact-match filter above
  // would otherwise discard - that's a legitimate lemma normalization, not
  // an unrelated suggestion the way gender detection needs to guard against
  const isVerb = regular.some((it) => it.pos?.code === "vrb");
  // the word IS an infinitive when its verb entry is the word itself ("aller"
  // -> "aller"); a conjugated form or a noun that merely looks like one comes
  // back under a different lemma ("livre" -> "livrer", "assemblée" ->
  // "assembler"). Also unfiltered, for the same reason as isVerb
  const isInfinitive = regular.some((it) => it.pos?.code === "vrb" && it.text === lower);
  // check the override against the plural too (e.g. querying "pierres"
  // still needs the "pierre" override), not just the exact word queried
  const overrideKey =
    lower in GENDER_OVERRIDES
      ? lower
      : (singulars.find((form) => form in GENDER_OVERRIDES) ?? null);
  if (overrideKey) {
    return {
      gender: GENDER_OVERRIDES[overrideKey],
      isAdjective: false,
      isVerb,
      isNoun: true,
      isAdjectiveOnly: false,
      isInfinitive,
      isAdjectiveChecked: true,
      hasCapitalizedVariant,
      ...capitalInfo,
    };
  }
  if (isVerb) {
    return {
      gender,
      isAdjective: false,
      isVerb: true,
      isNoun,
      isAdjectiveOnly,
      isInfinitive,
      isAdjectiveChecked: true,
      hasCapitalizedVariant,
      ...capitalInfo,
    };
  }
  return {
    gender,
    isAdjective,
    isVerb: false,
    isNoun,
    isAdjectiveOnly,
    isInfinitive: false,
    isAdjectiveChecked: true,
    hasCapitalizedVariant,
    ...capitalInfo,
  };
}

// a genderless non-noun entry written before capital-only entries were read
// ("égypte" cached as "not a noun" because Yandex only spells it "Égypte"):
// whether it is such a name is unknown, so it is looked up again when it turns
// up capitalized (see collectUnresolvedWords). Not a reason to distrust the
// entry for lowercase occurrences
function lacksCapitalizedInfo(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !value.gender &&
    value.isNoun === false &&
    value.isCapitalizedChecked === undefined
  );
}

// a genderless noun entry written before the adjective sense was checked for
// such entries ("vrai"): whether it is also an adjective is unknown, so it is
// looked up again when it turns up as a candidate (not a reason to distrust
// the entry elsewhere)
function lacksGenderlessAdjectiveInfo(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !value.gender &&
    value.isNoun === true &&
    value.isAdjectiveChecked === undefined
  );
}

const FETCH_CONCURRENCY = 6;

async function resolveMissingGenders(unresolvedWords, cache) {
  const toFetch = [...unresolvedWords].filter(
    (word) =>
      !(word in cache) ||
      isStaleCacheEntry(cache[word]) ||
      lacksAdjectiveInfo(cache[word]) ||
      lacksInfinitiveInfo(cache[word]) ||
      lacksGenderlessAdjectiveInfo(cache[word]),
  );
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < toFetch.length) {
      const word = toFetch[nextIndex++];
      try {
        cache[word] = await fetchGenderFromYandex(word);
      } catch (e) {
        console.error(`Yandex lookup failed for "${word}": ${e.message}`);
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(FETCH_CONCURRENCY, toFetch.length) }, worker),
  );
}

// older cache entries are a bare "m"/"f"/null string (from before
// isAdjective was tracked) or lack isVerb (from before verb/noun ambiguity
// was tracked separately) - normalize to the full shape
function normalizeCacheEntry(value) {
  const raw = typeof value === "string" || value === null ? { gender: value } : value;
  return {
    gender: raw.gender,
    isAdjective: raw.isAdjective ?? false,
    isVerb: raw.isVerb ?? false,
    isNoun: raw.isNoun ?? false,
    isAdjectiveOnly: raw.isAdjectiveOnly ?? false,
    isInfinitive: raw.isInfinitive ?? false,
    hasCapitalizedVariant: raw.hasCapitalizedVariant ?? false,
    capitalizedOnly: raw.capitalizedOnly ?? false,
  };
}

// a verb entry written before isInfinitive was tracked - whether it IS the
// infinitive is unknown, so it is looked up again when it turns up right
// after a trigger (like lacksAdjectiveInfo, not a reason to distrust the
// entry elsewhere). Entries with no verb sense can't be infinitives
function lacksInfinitiveInfo(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    value.isVerb === true &&
    value.isInfinitive === undefined
  );
}

// a genderless non-noun entry written before isAdjectiveOnly was tracked -
// unlike isStaleCacheEntry this is NOT a reason to distrust the entry
// elsewhere (isPureVerb etc. stay correct), only to re-check it when it is
// the final word of a phrase
function lacksAdjectiveInfo(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !value.gender &&
    value.isNoun === false &&
    value.isAdjectiveOnly === undefined
  );
}

// a genderless entry written before isNoun was tracked - there's no way to
// tell whether Yandex had a (genderless) noun entry for it, so it has to be
// looked up again the next time it turns up as a candidate
function isStaleCacheEntry(value) {
  if (value === null || typeof value !== "object") return true;
  return !value.gender && value.isNoun === undefined;
}

// a noun with no gender of its own can still be used when the article
// supplies it ("à la joue" -> feminine); with no article gender to go on
// (plural article, elided "l'") it can't be told apart, so it's skipped.
// Returns null when the entry doesn't fit the article
function effectiveEntry(entry, expectedGender) {
  if (entry.dualGender && expectedGender) return { ...entry, gender: expectedGender };
  if (!entry.gender) {
    return expectedGender ? { ...entry, gender: expectedGender } : null;
  }
  if (expectedGender && entry.gender !== expectedGender) return null;
  return entry;
}

function mergeGenderMap(baseMap, cache) {
  const merged = new Map(baseMap);
  for (const [word, value] of Object.entries(cache)) {
    if (merged.has(word)) continue;
    const entry = normalizeCacheEntry(value);
    if (entry.gender === "m" || entry.gender === "f" || entry.isNoun) {
      merged.set(word, entry);
    }
  }
  return merged;
}

// true only when the cache has already confirmed `word` resolves to a verb
// with no competing noun sense at all - used to tell a direct-object
// pronoun ("le"/"la"/"les"/"l’") apart from the identical-looking article,
// since only a pronoun can sit directly in front of a verb. Returns false
// (not yet certain) for a word the cache hasn't seen yet, same as for a
// word confirmed NOT to be a pure verb - either way the article search
// proceeds as normal, and collectUnresolvedWords queues the word for a
// Yandex lookup via the ordinary candidate-gathering path so a later build
// pass (once cached) can make the correct call
// true when the cache has confirmed `word` as a noun (with a gender, or a
// genderless noun entry) - see isStaleCacheEntry for why an old entry
// without that information can't be trusted either way
// true when `word` is an infinitive - taken from the dictionary (the verb
// entry Yandex returns for it is the word itself: "aller", "manger", "vivre";
// for "livre"/"œuvre"/"épouvante" it is a different lemma: "livrer"/
// "œuvrer"/"épouvanter") - or a present participle ("-ant"). An unknown word
// counts as not an infinitive; collectUnresolvedWords queues the word right
// after a trigger so a later pass knows
function isInfinitiveLike(word, cache) {
  if (word.endsWith("ant")) return true;
  if (!(word in cache)) return false;
  return normalizeCacheEntry(cache[word]).isInfinitive;
}

function isKnownNoun(word, cache) {
  if (!(word in cache) || isStaleCacheEntry(cache[word])) return false;
  const entry = normalizeCacheEntry(cache[word]);
  return entry.gender === "m" || entry.gender === "f" || entry.isNoun;
}

function isPureVerb(word, cache) {
  if (!(word in cache) || isStaleCacheEntry(cache[word])) return false;
  const entry = normalizeCacheEntry(cache[word]);
  return entry.isVerb && entry.gender === null && !entry.isNoun;
}

// a word that is both a verb form and an adjective ("sombres" - sombrer,
// "dit", "amène"); whether it is the adjective is decided by its position
function isVerbFormAndAdjective(word, cache) {
  if (!(word in cache) || isStaleCacheEntry(cache[word])) return false;
  return normalizeCacheEntry(cache[word]).isAdjectiveOnly;
}

// every noun's gender comes from a live Yandex metadata check (gender +
// adjective/verb ambiguity) via the cache below - no static word list is
// trusted blindly, since all_nouns.js turned out to contain at least one
// bad entry ("aller") that bypassed ambiguity detection entirely
const nounGenderMap = new Map();

module.exports = {
  nounGenderMap,
  loadGenderCache,
  saveGenderCache,
  collectUnresolvedWords,
  resolveMissingGenders,
  mergeGenderMap,
  highlightNounGender,
};
