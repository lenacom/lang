// Regression tests for the French noun-gender highlighter (src/fr/gender_highlight.js).
//
// Run from the project root:  node test_gender_highlight.js
//
// Each case is a real phrase that once highlighted the wrong word (or nothing)
// plus the output it must produce. The tests read the real
// src/fr/noun_gender_cache.json and never call Yandex, so every word used here
// must already be in the cache (a normal build puts it there) - a case that
// fails because its word is unknown says so explicitly.
const { loadGenderCache, mergeGenderMap, nounGenderMap, highlightNounGender } = require("./src/fr/gender_highlight");

const m = (w) => `<span class="m">${w}</span>`;
const f = (w) => `<span class="f">${w}</span>`;

// [phrase, expected output, why it is here]
const CASES = [
  // --- possessive / demonstrative determiners: a noun is guaranteed ---
  ["avec sa salive", `avec sa ${f("salive")}`, "possessive + verb-ambiguous noun (salive/saliver)"],
  ["avec sa propre salive;", `avec sa propre ${f("salive")};`, "prenominal adjective, then the verb-ambiguous noun"],
  ["de la salive", `de la ${f("salive")}`, "de la + verb-ambiguous noun"],
  ["Car tu frappes à la joue", `Car tu frappes à la ${f("joue")}`, "Yandex: noun without gender, gender comes from the article"],
  ["croyez à ces œuvres,", `croyez à ces ${f("œuvres")},`, "demonstrative + noun that is also a verb form (œuvrer)"],
  ["ce sont ces œuvres", `ce sont ces ${f("œuvres")}`, "ce is a pronoun here, ces is still a determiner"],
  ["ma force est épuisée", `ma ${f("force")} est épuisée`, "the verb of the clause must not be taken as a noun"],

  ["dans leur bouche;", `dans leur ${f("bouche")};`, "leur after a preposition is a determiner; bouche is also a verb form (boucher)"],
  ["elles n’ont point de souffle dans leur bouche.", `elles n’ont point de ${m("souffle")} dans leur ${f("bouche")}.`, "same, inside a longer verse"],
  ["toute leur armée", `toute leur ${f("armée")}`, "after toute/tout/tous/toutes, leur is the possessive determiner; armée is also a past participle"],
  ["ils perdirent toute leur armée.", `ils perdirent toute leur ${f("armée")}.`, "same, inside a sentence"],
  ["il leur parle", "il leur parle", "leur after a subject pronoun is the indirect-object pronoun"],
  ["de leur parler", "de leur parler", "de + leur + infinitive: pronoun, not a determiner"],
  ["prirent des branches", `prirent des ${f("branches")}`, "des always introduces a noun; branches is also a verb form (brancher)"],
  ["il indiquait de quelle mort", `il indiquait de quelle ${f("mort")}`, "quelle + noun that is also a past participle (mourir)"],
  ["Quel est ton nom", `Quel est ton ${m("nom")}`, "quel + être must not take 'est' as the noun (only 'nom' is highlighted)"],

  ["je suis sans force ;", `je suis sans ${f("force")} ;`, "after 'sans' only an infinitive can be a verb - force is the noun"],
  ["Ils m’ont haï sans cause.", `Ils m’ont haï sans ${f("cause")}.`, "same (cause/causer)"],
  ["sans lui faire aucun mal", `sans lui faire aucun ${m("mal")}`, "sans + pronoun + infinitive: the infinitive is not taken as a noun"],
  ["chaque nuit ma couche est baignée", `chaque ${f("nuit")} ma ${f("couche")} est baignée`, "chaque is always a determiner; nuit is also a verb form (nuire)"],
  ["saisis d’épouvante ;", `saisis d’${f("épouvante")} ;`, "fused d’ is the preposition de, after which only an infinitive can be a verb"],
  ["au milieu de l’assemblée.", `au ${m("milieu")} de l’${f("assemblée")}.`, "l’ + a word in -ée can only be a noun (a participle can't follow the pronoun)"],
  ["il enfante le néant.", `il enfante le ${m("néant")}.`, "le + a noun ending in -ant is not a gerund"],

  ["dans son antre", `dans son ${m("antre")}`, "possessive + a noun that only entered the cache after the book was built"],

  // --- geographic names ---
  // Yandex spells these only with a capital and tags them as nouns, so they count
  ["d’Israël", `d’${m("Israël")}`, "name Yandex has only capitalized, fused to an elided d’"],
  ["en Égypte", `en ${f("Égypte")}`, "capital-only Yandex entry after en (no article to read the gender from)"],
  ["le pays d’Égypte", `le ${m("pays")} d’${f("Égypte")}`, "the common noun and the name each get their own span"],
  ["la France", `la ${f("France")}`, "capital-only Yandex entry after an article"],
  ["en égypte", "en égypte", "a capital-only entry is a name only when the occurrence is capitalized"],
  ["résumé par M. Kœhler", "résumé par M. Kœhler", "a capital-only single letter is the abbreviation M. (Monsieur), not a noun"],
  // Yandex doesn't know these at all, so nothing says they are nouns: left alone
  ["la Judée", "la Judée", "unknown to Yandex - not highlighted just because an article precedes it"],
  ["de la Galilée", "de la Galilée", "same"],
  ["dans la Zorbanie", "dans la Zorbanie", "a made-up capitalized word is never highlighted"],
  ["le Très Haut", "le Très Haut", "the adverb Très must not be taken as a name after the article"],

  ["de peur d’aller occuper la place", `de ${f("peur")} d’aller occuper la ${f("place")}`, "d’ + infinitive: 'aller' is a verb here, not the noun (only 'peur' is highlighted)"],
  ["avoir été traité comme lui", "avoir été traité comme lui", "an infinitive-like word / participle after être is not a noun"],

  ["il dit: Vous n’êtes pas tous purs.", "il dit: Vous n’êtes pas tous purs.", "tous is a floating quantifier here, purs a predicate adjective - nothing to highlight"],
  ["Vous n’êtes pas tous _purs_", "Vous n’êtes pas tous _purs_", "same, with italic markers"],
  ["toutes choses ont été faites", `toutes ${f("choses")} ont été faites`, "tout* + a noun for sure still counts"],
  ["Tout le peuple se faisant baptiser", `Tout le ${m("peuple")} se faisant baptiser`, "tout + le: the article, so the verb-ambiguous noun (peuple/peupler) counts"],
  ["tout le peuple qui l’a entendu", `tout le ${m("peuple")} qui l’a entendu`, "same, inside a sentence"],
  ["tous les peuples", `tous les ${m("peuples")}`, "tous + les, verb-ambiguous plural"],
  ["tous les hommes", `tous les ${m("hommes")}`, "tout* + article: the article does the work"],
  ["il prit le _pain_", `il prit le _${m("pain")}_`, "an italic _ marker stays outside the highlighted span"],

  ["Je suis le vrai cep", `Je suis le vrai ${m("cep")}`, "vrai: adj + noun without gender - ambiguous, so the real noun after it wins"],
  ["Je suis le _vrai_ cep", `Je suis le _vrai_ ${m("cep")}`, "same, with italic markers"],
  ["vous êtes avec moi dès le commencement.", `vous êtes avec moi dès le ${m("commencement")}.`, "dès + le + verb-ambiguous noun: after a preposition the noun is guaranteed"],
  ["Jésus savait dès le commencement qui étaient ceux", `Jésus savait dès le ${m("commencement")} qui étaient ceux`, "same, in the middle of a verse"],

  // --- sentence start: Le/La/Les is an article ---
  ["Les œuvres que je fais", `Les ${f("œuvres")} que je fais`, "capitalized article at sentence start"],
  ["Le maître _est_ ici", `Le ${m("maître")} _est_ ici`, "noun+adjective word must beat the verb 'est'"],
  ["Le maître garde la porte", `Le ${m("maître")} garde la porte`, "noun+adjective word must beat the verb-ambiguous 'garde'; 'la porte' is deliberately NOT highlighted (la + porte could be pronoun + verb: 'il la porte')"],

  // --- tel / prenominal adjectives are fallbacks, the real noun follows ---
  ["faire de tels miracles?", `faire de tels ${m("miracles")}?`, "tel is a determiner-like adjective"],
  ["un tel pouvoir", `un tel ${m("pouvoir")}`, "verb-ambiguous noun after an untagged adjective"],
  ["chez un tel et vous", `chez un ${m("tel")} et vous`, "tel as a real noun (so-and-so)"],
  ["de bonnes nouvelles sont", `de bonnes ${f("nouvelles")} sont`, "plural, no article: the feminine adjective 'bonnes' gives the gender of the genderless noun"],
  ["des belles histoires", `des belles ${f("histoires")}`, "same with des"],
  ["les veaux", `les ${m("veaux")}`, "veau is highlighted"],
  ["la bonne nouvelle",`la bonne ${f("nouvelle")}`, "prenominal adjectives are skipped"],
  ["le bon berger", `le bon ${m("berger")}`, "prenominal adjective"],
  ["les premières places", `les premières ${f("places")}`, "plural article + ordinal with no gender + verb-ambiguous noun in -s (a plural subject's verb ends in -nt)"],
  ["les premiers sièges", `les premiers ${m("sièges")}`, "same: the noun, not the adjective premiers, is highlighted"],
  ["les _premiers_ sièges", `les _premiers_ ${m("sièges")}`, "same, with italic markers"],
  ["aux premières places", `aux premières ${f("places")}`, "after aux the noun was already guaranteed"],
  ["les premiers siègent", `les ${m("premiers")} siègent`, "a verb in -nt after the adjective is still a verb: premiers is the noun here"],

  // --- adjectives used as nouns ---
  ["les paroles d’un démoniaque;", `les ${f("paroles")} d’un ${m("démoniaque")};`, "adjective-only word at the end of the phrase"],
  ["arrivé au démoniaque et aux porcs", `arrivé au ${m("démoniaque")} et aux ${m("porcs")}`, "adjective-only word right before a conjunction"],
  ["le démoniaque avait été guéri", `le ${m("démoniaque")} avait été guéri`, "adjective-only word right before a verb"],

  // --- phrase boundaries ---
  ["de Siloé (nom qui signifie envoyé)", "de Siloé (nom qui signifie envoyé)", "an opening bracket ends the search"],
  ["de Siloé _(nom_ qui signifie envoyé).", "de Siloé _(nom_ qui signifie envoyé).", "same, with italic markers"],
  ["les yeux vers le haut et _dit_", `les ${m("yeux")} vers le ${m("haut")} et _dit_`, "a conjunction ends the search; haut as a fallback noun"],
  ["de haute naissance", `de haute ${f("naissance")}`, "haut(e) is skipped when a noun follows"],
  ["à haute voix", `à haute ${f("voix")}`, "same"],
  ["Quel est donc l’intendant fidèle et prudent que le maître établira", `Quel est donc l’${m("intendant")} fidèle et prudent que le ${m("maître")} établira`, "-ant noun after l’, conjunctions end the search"],
  ["une si grande tempête que la barque", `une si grande ${f("tempête")} que la ${f("barque")}`, "'si' is an adverb here and must not end the search"],
  ["un si grand nombre de personnes", `un si grand ${m("nombre")} de ${f("personnes")}`, "same"],

  // --- prepositions ---
  ["meure pour le peuple", `meure pour le ${m("peuple")}`, "pour + article + verb-ambiguous noun"],
  ["pour la voie", `pour la ${f("voie")}`, "same"],
  ["pour le voir", "pour le voir", "pour + pronoun + infinitive stays unhighlighted"],
  ["sans les voir", "sans les voir", "same"],
  ["à l’est de la ville", `à l’${m("est")} de la ${f("ville")}`, "à l’ + est is the noun 'east'"],
  ["celui qui est fidèle l’est aussi", "celui qui est fidèle l’est aussi", "l’est = le + verb, no preposition before it"],

  // --- gerund / pronoun guards must keep working ---
  ["en l’entendant", "en l’entendant", "l’ + gerund is a pronoun"],
  ["ce qui sort de la bouche", `ce qui sort de la ${f("bouche")}`, "a verb after 'ce qui' is not a noun"],

  // --- the first possible noun after a noun-guaranteeing determiner is the head ---
  ["sa tente autour de lui,", `sa ${f("tente")} autour de lui,`, "sa + tente (also a verb form): a later dictionary noun (autour) must not take over"],
  ["sa tente _autour_ de lui", `sa ${f("tente")} _autour_ de lui`, "same, with italic markers"],
  ["il était enveloppé des eaux obscures et de sombres nuages.", `il était enveloppé des ${f("eaux")} obscures et de sombres ${m("nuages")}.`, "sombres is also a verb form (sombrer) but an adjective here: it must not end the phrase"],
  ["m'a pris la patte dans cette fente.—Si je te délivre, que lui feras-tu?", `m'a pris la ${f("patte")} dans cette ${f("fente")}.—Si je te délivre, que lui feras-tu?`, "a dialogue dash glued to the word before it is a separate token"],
  ["sa grande tente autour de lui",`sa grande ${f("tente")} autour de lui`, "same, with a prenominal adjective in between"],
  ["tout autour de Jérusalem,", `tout autour de ${m("Jérusalem")},`, "tout + autour: a noun with no gender of its own cannot take it from the quantifier tout (only the noun after 'de' is highlighted)"],

  // --- degree adverbs (plus, moins, très...) before an adjective: never the noun ---
  // (her report: "la plus belle chose" - exact phrase not remembered, so these are invented from her description)
  ["C'est la plus belle chose du monde.", `C'est la plus belle ${f("chose")} du ${m("monde")}.`, "la + plus + adjective + noun (invented)"],
  ["de la plus belle chose", `de la plus belle ${f("chose")}`, "after de la the noun is guaranteed, but plus is still the adverb (invented)"],
  ["un plus grand bonheur", `un plus grand ${m("bonheur")}`, "un guarantees a noun, plus (also a noun) must not be taken (invented)"],
  ["du plus bel homme", `du plus bel ${m("homme")}`, "same with du (invented)"],
  ["de moins bonnes raisons", `de moins bonnes ${f("raisons")}`, "moins, same rule (invented)"],
  ["un bien grand malheur", `un bien grand ${m("malheur")}`, "bien is a noun too (le bien), but here an adverb (invented)"],
  ["un plus.", "un plus.", "plus is practically never a noun, even with nothing behind it (her statement, 2026-11-18)"],

  // --- superlative "le/la/les plus + adjective": the adjective is never the noun ---
  // (her report: "la plus grande qui..." - a noun does not have to follow the adjective; the continuations below are invented)
  ["C'est la plus grande qui est venue.", "C'est la plus grande qui est venue.", "la plus grande qui: grande is an adjective, no noun follows (invented continuation)"],
  ["Il aime le plus grand de tous.", "Il aime le plus grand de tous.", "le plus grand: adjective, not the noun (invented)"],
  ["les plus grands qui sont là", "les plus grands qui sont là", "same, plural (invented)"],
  ["la plus belle qui soit", "la plus belle qui soit", "belle is both noun and adjective: in a superlative with no noun after it, not highlighted (invented)"],
  ["la plus grande maison du village", `la plus grande ${f("maison")} du ${m("village")}`, "the certain noun after the adjective is still found (invented)"],
  ["des plus grandes douleurs", `des plus grandes ${f("douleurs")}`, "des + plus: superlative, noun after the adjective (invented)"],
  ["le plus beau jour de ma vie", `le plus beau ${m("jour")} de ma ${f("vie")}`, "same (invented)"],
  ["une grande qui chante", "une grande qui chante", "grande is practically never a noun (her statement, 2026-11-18)"],
  ["au long cours", `au long ${m("cours")}`, "long is practically always an adjective: the noun is cours (her report, 2026-11-26)"],
  ["une longue histoire", `une longue ${f("histoire")}`, "same, feminine"],
  ["de longs voyages", `de longs ${m("voyages")}`, "same, plural"],

  // after "sans" only an infinitive can be a verb; Yandex lists only the verb "cesser" for "cesse", so its gender is a manual override
  ["sans cesse", `sans ${f("cesse")}`, "sans + a non-infinitive: the noun (cesse is feminine, GENDER_OVERRIDES)"],
  ["je prie sans cesse.", `je prie sans ${f("cesse")}.`, "same, inside a sentence"],
  ["il ne cesse de parler", "il ne cesse de parler", "cesse as a verb, no article/preposition in front, stays plain"],

  // after a form of avoir: only the first word, only an unambiguous noun
  ["a soif", `a ${f("soif")}`, "avoir + a bare noun"],
  ["il a soif", `il a ${f("soif")}`, "same, with a subject"],
  ["j’ai faim", `j’ai ${f("faim")}`, "elided j’ai"],
  ["tu as peur", `tu as ${f("peur")}`, "as"],
  ["ils ont peur", `ils ont ${f("peur")}`, "ont"],
  ["nous avons raison", `nous avons ${f("raison")}`, "avons"],
  ["vous avez besoin", `vous avez ${m("besoin")}`, "avez"],
  ["il a chaud", "il a chaud", "chaud is also an adjective: ambiguous, left alone"],
  ["il a été", "il a été", "été is also a verb form: left alone"],
  ["il a fait", "il a fait", "fait is also a verb form: left alone"],
  ["il a un chat", `il a un ${m("chat")}`, "an article after avoir is handled by the article itself"],
  ["il y a un homme", `il y a un ${m("homme")}`, "il y a + article"],
  ["A midi", "A midi", "a capital A is the preposition (à), not avoir"],
  ["je n’ai personne", "je n’ai personne", "negated clause: personne is a pronoun there"],
  ["il n’y a personne", "il n’y a personne", "same"],

  // every form of avoir, and a negation with pas/plus/jamais in between (her
  // report, 2026-12-09: "n’ayez pas peur", "aura honte")
  ["n’ayez pas peur", `n’ayez pas ${f("peur")}`, "negated imperative: the noun is behind the pas"],
  ["Ne craignez rien, n’ayez pas peur !", `Ne craignez rien, n’ayez pas ${f("peur")} !`, "same, inside a sentence"],
  ["il aura honte", `il aura ${f("honte")}`, "future form of avoir"],
  ["elle aura honte de lui", `elle aura ${f("honte")} de lui`, "same, with more text after the noun"],
  ["il avait faim", `il avait ${f("faim")}`, "imperfect"],
  ["il eut peur", `il eut ${f("peur")}`, "passé simple"],
  ["il a eu peur", `il a eu ${f("peur")}`, "past participle eu"],
  ["il aurait honte", `il aurait ${f("honte")}`, "conditional"],
  ["qu’il ait peur", `qu’il ait ${f("peur")}`, "subjunctive"],
  ["sans avoir peur", `sans avoir ${f("peur")}`, "infinitive"],
  ["ayant faim", `ayant ${f("faim")}`, "present participle"],
  ["Ayez peur", `Ayez ${f("peur")}`, "a long form opening a sentence is still avoir"],
  ["il n’a pas peur", `il n’a pas ${f("peur")}`, "negated present, the negation fused to the verb"],
  ["je n’ai plus faim", `je n’ai plus ${f("faim")}`, "plus as the negation particle"],
  ["elle n’a jamais honte", `elle n’a jamais ${f("honte")}`, "jamais as the negation particle"],
  ["vous n’aurez pas honte", `vous n’aurez pas ${f("honte")}`, "negated future"],
  ["tu ne dois pas avoir peur", `tu ne dois pas avoir ${f("peur")}`, "negation before a modal, avoir in the infinitive"],
  ["il n’a pas été", "il n’a pas été", "negated, but été is a verb form: left alone"],
  ["il n’a pas chaud", "il n’a pas chaud", "negated, but chaud is also an adjective: left alone"],
  ["ils n’ont personne", "ils n’ont personne", "negated without a particle: personne is a pronoun"],
  ["De qui aurais-je crainte ?", `De qui aurais-je ${f("crainte")} ?`, "inversion: the subject pronoun fused behind avoir (her report, 2026-12-09)"],
  ["avez-vous peur ?", `avez-vous ${f("peur")} ?`, "same, avez-vous"],
  ["a-t-il honte ?", `a-t-il ${f("honte")} ?`, "same, with the -t- of the inversion"],
  ["n’avez-vous pas peur ?", `n’avez-vous pas ${f("peur")} ?`, "negation + inversion"],

  // faire works like avoir: a bare noun right behind it (her report, 2026-12-29:
  // "fera honneur")
  ["il fera honneur à sa famille", `il fera ${m("honneur")} à sa ${f("famille")}`, "fera + a bare noun (her report)"],
  ["ça fait peur", `ça fait ${f("peur")}`, "fait"],
  ["il fait nuit", `il fait ${f("nuit")}`, "fait + nuit"],
  ["faire attention", `faire ${f("attention")}`, "infinitive"],
  ["ils font honte à leurs parents", `ils font ${f("honte")} à leurs ${m("parents")}`, "font"],
  ["ça ne fait pas peur", `ça ne fait pas ${f("peur")}`, "negated: the noun is behind the pas"],
  ["il fait chaud", "il fait chaud", "chaud is also an adjective: left alone"],
  // an inflected adjective used as a noun: the dictionary tags only the lemma
  // "pareil", the Lexique form list knows "pareille" (her report, 2026-12-29)
  ["je suis obligé d’aller le voir", "je suis obligé d’aller le voir", "a verb before \"d’\" says nothing: aller (also a noun) stays an infinitive (her report 2026-12-29)"],
  ["je suis content d’aller voir", "je suis content d’aller voir", "same, with an adjective that the dictionary also tags as a verb"],
  ["il est forcé d’aller", "il est forcé d’aller", "same, at the end of the phrase"],
  ["il ouvre la prochaine.",`il ouvre la ${f("prochaine")}.`, "inflected adjective with no dictionary tags, lemma 'prochain' is an adjective"],
  ["il aime le rire", `il aime le ${m("rire")}`, "le + an infinitive of a verb with no direct object (rire): le is an article, the word is the noun (her rule, 2026-12-29)"],
  ["elle entend le rire des enfants", `elle entend le ${m("rire")} des ${m("enfants")}`, "same, mid-sentence"],
  ["il pense à l’aller", `il pense à l’${m("aller")}`, "l’ + aller (an intransitive verb that is also a noun)"],
  ["ils attendent le déjeuner", `ils attendent le ${m("déjeuner")}`, "déjeuner: intransitive verb and noun"],
  ["elle admire le sourire de sa mère", `elle admire le ${m("sourire")} de sa ${f("mère")}`, "sourire has no direct object, so le in front of it is an article"],
  ["elle la vit", "elle la vit", "vit is a form of vivre (intransitive) AND of voir (transitive): left alone"],
  ["il va le voir", "il va le voir", "voir is transitive: le is the pronoun"],
  ["la porte massive s’ouvrit devant lui", `la ${f("porte")} massive s’ouvrit devant lui`, "a possible adjective between the word and the verb after it does not hide that verb: porte is the noun, not massive (her report, 2026-12-29)"],
  ["la figure bien faite, ce qui", `la ${f("figure")} bien faite, ce qui`, "same: bien and faite stand between the word and the (participle) verb; figure is the noun, not bien"],
  ["Un bien plus grand nombre crurent", `Un bien plus grand ${m("nombre")} crurent`, "bien and plus are degree adverbs: they do not use up the three words of the search, the noun is nombre"],
  ["ce que fit David, lorsqu’il eut faim", `ce que fit David, lorsqu’il eut ${f("faim")}`, "a capitalized name behind faire is no bare noun"],
  ["il l’en ferait repentir pendant toute sa vie", `il l’en ferait repentir pendant toute sa ${f("vie")}`, "an infinitive behind faire stays the verb even when its dictionary entry has no verb flag"],
  ["osciller la large pédale que", `osciller la large ${f("pédale")} que`, "a verb before the article: the verb-ambiguous word behind the (possible) adjective is the noun, not the adjective (her unified rule, 2026-12-29)"],
  ["et j’admirais la toutepuissance paternelle. Il tenait", "et j’admirais la toutepuissance paternelle. Il tenait", "an unknown word in front of the adjective may be the noun: nothing is highlighted"],
  ["C’était une ancienne ferme en ruine", `C’était une ancienne ${f("ferme")} en ${f("ruine")}`, "verb before the article: the verb-ambiguous word behind the adjective is the noun, even behind un/une"],
  ["Il montrait un large sourire", `Il montrait un large ${m("sourire")}`, "same: large is an adjective AND a noun, sourire is the noun"],
  ["elles passaient devant leur ancienne demeure", `elles passaient devant leur ancienne ${f("demeure")}`, "same with a possessive"],
  ["étaient fichées deux jolies plumes rouges", `étaient fichées deux jolies ${f("plumes")} rouges`, "the noun behind the possible adjectives, not the adjective after it"],
  ["Car tu l’as prévenu par les bénédictions", `Car tu l’as prévenu par les ${f("bénédictions")}`, "a participle behind l’as is no noun: other words stand between the article and it"],
  ["ne les relève point !", "ne les relève point !", "point is the adverb of the negation: relève stands in front of it"],
  ["il fait mal", `il fait ${m("mal")}`, "mal is also an adjective/adverb in the dictionary (like chaud), but after faire/avoir it is the noun (her report, 2026-12-29)"],
  ["il a mal à la tête", `il a ${m("mal")} à la ${f("tête")}`, "avoir mal"],
  ["il a pas mal d’argent", `il a pas mal d’${m("argent")}`, "pas mal de is an adverb: mal stays plain"],
  ["il fait chaud", "il fait chaud", "chaud is an adjective: left alone (the exception covers mal only)"],
  ["c’est la mienne.", "c’est la mienne.", "a possessive pronoun is no noun (her rule)"],
  ["elle prend la sienne.", "elle prend la sienne.", "same"],
  ["il en ramena une seule.", "il en ramena une seule.", "une seule: a pronoun, no noun"],
  ["la petite le déplia", `la ${f("petite")} le déplia`, "an adjective used as a noun in front of a pronoun + verb"],
  ["rende la pareille",`rende la ${f("pareille")}`, "la + a feminine adjective form used as a noun (her report)"],
  ["Il lui rendra la pareille.", `Il lui rendra la ${f("pareille")}.`, "same, at the end of a sentence"],
  ["elle fait venir son frère", `elle fait venir son ${m("frère")}`, "an infinitive behind fait is not a noun"],

  // "crainte" is a dictionary verb only as the feminine participle of craindre,
  // and a participle never stands right behind "la" (her report, 2026-12-09)
  ["Je vous enseignerai la crainte de Dieu.", `Je vous enseignerai la ${f("crainte")} de Dieu.`, "la + a word that is only a participle: the noun"],
  ["la crainte de Dieu n’est pas devant ses yeux", `la ${f("crainte")} de Dieu n’est pas devant ses ${m("yeux")}`, "same, at the start of a line (lowercase)"],
  ["la crainte et la peur m’assaillent", `la ${f("crainte")} et la ${f("peur")} m’assaillent`, "same, followed by et"],
  ["Car il ne savait que dire, la crainte les ayant saisis.", `Car il ne savait que dire, la ${f("crainte")} les ayant saisis.`, "same, after a comma"],
  // an adjective with no gender of its own ("grosse") in front of a noun that is also a verb form ("meule")
  ["une grosse meule", `une grosse ${f("meule")}`, "meule is the noun, grosse the adjective (her report, 2026-12-09)"],
  ["une _grosse_ meule", `une _grosse_ ${f("meule")}`, "same, with the italic markers"],
  ["le maître garde la maison", `le ${m("maître")} garde la ${f("maison")}`, "a real noun that is also an adjective keeps the closer word"],
  // "jeune" is also listed as a verb form (jeûner) - after "un"/"une" that made it the head noun on the spot
  ["un jeune homme", `un jeune ${m("homme")}`, "homme is the noun, jeune the adjective (her report, 2026-12-14)"],
  ["une jeune fille", `une jeune ${f("fille")}`, "same with une"],
  ["ce jeune homme", `ce jeune ${m("homme")}`, "same with ce"],
  ["un _jeune_ homme", `un _jeune_ ${m("homme")}`, "same, with the italic markers"],
  ["il la porte", "il la porte", "porte is a finite form: pronoun + verb stays plain"],
  ["Car plusieurs démons étaient", `Car plusieurs ${m("démons")} étaient`, "plusieurs is a plural determiner: a trigger like des/quelques (her report 2026-12-22)"],
  ["guérit plusieurs personnes de _maladies_ ,", `guérit plusieurs ${f("personnes")} de _${f("maladies")}_ ,`, "same: plusieurs + personnes"],
  ["devant le peuple", `devant le ${m("peuple")}`, "devant is a preposition that guarantees a noun after the article (her report 2026-12-22)"],
  ["était prophète", `était ${m("prophète")}`, "a form of être + a status noun without an article"],
  ["il n’était pas prophète", `il n’était pas ${m("prophète")}`, "same, negated"],
  ["il est beau", "il est beau", "être + an adjective: nothing to highlight"],
  ["il est loin", "il est loin", "être + an adverb: nothing to highlight"],
  ["il est parti", "il est parti", "être + a participle: nothing to highlight"],
  ["certains hommes",`certains ${m("hommes")}`, "certains is a plural determiner too"],
  ["diverses choses", `diverses ${f("choses")}`, "divers/diverses: plural determiner"],
  ["a choisi la _bonne_ part et", `a choisi la _bonne_ ${f("part")} et`, "an adjective-like word with no gender (bonne) right behind la: the verb-ambiguous word after it is the noun, not the adjective (her report 2026-12-25)"],
  ["la grande part", `la grande ${f("part")}`, "the same after an adjective that is no noun at all"],
  ["la meilleure part", `la meilleure ${f("part")}`, "the same with meilleure"],
  ["la belle danse", `la belle ${f("danse")}`, "belle is an adjective here, danse the noun"],
  ["ai donné le pouvoir de marcher", `ai donné le ${m("pouvoir")} de marcher`, "an infinitive that is also a noun, behind a compound verb (avoir + participle): the clause has its verb, so it is the noun (her criterion, 2026-12-25)"],
  ["ils ont pris le dîner", `ils ont pris le ${m("dîner")}`, "the same with an irregular participle (pris is also a passé simple form)"],
  ["il a pris la part", `il a pris la ${f("part")}`, "the compound verb also settles a verb-ambiguous noun"],
  [", a le pouvoir de jeter", `, a le ${m("pouvoir")} de jeter`, "avoir right before the article takes no le + infinitive: pouvoir is the noun (her report 2026-12-26)"],
  ["elle avait le devoir de partir", `elle avait le ${m("devoir")} de partir`, "the same with avait"],
  ["il va le faire", "il va le faire", "aller does take le + infinitive: still plain"],
  ["il peut le faire", "il peut le faire", "a modal in front: le is the pronoun"],
  ["croissent les lis", `croissent les ${m("lis")}`, "lis = lily is masculine; Yandex gives no gender (manual override, her report 2026-12-26)"],
  ["un lis blanc", `un ${m("lis")} blanc`, "the same in the singular"],
  ["un _pesant_ fardeau", `un _pesant_ ${m("fardeau")}`, "pesant is a participle with no gender of its own: only the article gave it one, the plain noun behind it is the head (her report 2026-12-26)"],
  ["un pesant fardeau", `un pesant ${m("fardeau")}`, "the same without the italic marks"],
  ["un brillant avenir", `un brillant ${m("avenir")}`, "a doubtful noun that can be an adjective (brillant, -ant) loses to the clear noun within the first three words (her principle 2026-12-26)"],
  ["un charmant jeune fardeau", `un charmant jeune ${m("fardeau")}`, "two possible adjectives, then the clear noun"],
  ["sa tente autour de lui", `sa ${f("tente")} autour de lui`, "a word that cannot be an adjective keeps the highlight (the clear-noun rule only overrides adjective-like words)"],
  ["un pesant", `un ${m("pesant")}`, "alone, with nothing behind it, it is still the noun"],
  ["dans les cieux", `dans les ${m("cieux")}`, "irregular plural of ciel: the dictionary only has the singular (her report 2026-12-26)"],
  ["aux cieux", `aux ${m("cieux")}`, "the same after aux"],
  ["dans les travaux", `dans les ${m("travaux")}`, "-aux can also be the plural of -ail (travail)"],
  ["à dix cordes", `à dix ${f("cordes")}`, "a number right behind a preposition is a determiner: the verb-ambiguous word after it is the noun (cordes is also corder)"],
  ["dans deux cordes", `dans deux ${f("cordes")}`, "the same with dans"],
  ["nous deux avions", "nous deux avions", "a number behind a subject pronoun is a pronoun: nothing to highlight"],
  ["il ne cesse de pleurer", "il ne cesse de pleurer", "cesse keeps its verb reading next to the noun override"],
  ["sans cesse", `sans ${f("cesse")}`, "...and still the noun after sans"],
  ["je les lis", "je les lis", "lis is also a verb form: a pronoun les and a verb, nothing to highlight (the override keeps the verb reading)"],
  ["je lis les lettres", `je lis les ${f("lettres")}`, "the verb before les: only the noun after the article"],
  ["il doit la danse", `il doit la ${f("danse")}`, "after a verb that takes an infinitive the second verb must be an infinitive: danse is not one, so it is the noun (her rule 2026-12-26)"],
  ["il fait la part", `il fait la ${f("part")}`, "the same with fait"],
  ["il laisse la part", `il laisse la ${f("part")}`, "the same with laisse"],
  ["il veut le sort de la ville", `il veut le ${m("sort")} de la ${f("ville")}`, "the same with veut"],
  ["elle laisse le faire", "elle laisse le faire", "laisser takes a bare infinitive: plain"],
  ["il sait le faire", "il sait le faire", "savoir too"],
  ["il possède le pouvoir de jeter", `il possède le ${m("pouvoir")} de jeter`, "any other finite verb in front: the clause has its verb, pouvoir is the noun (her criterion, 2026-12-26)"],
  ["elle cherche le pouvoir de jeter", `elle cherche le ${m("pouvoir")} de jeter`, "the same with another verb"],
  ["il doit le faire", "il doit le faire", "a plain infinitive after the pronoun le: nothing to highlight"],
  ["il veut le pouvoir", "il veut le pouvoir", "no compound verb before: still read as the pronoun + infinitive"],
  ["j’ai voulu le savoir", "j’ai voulu le savoir", "the participle of a modal: le is the pronoun in front of the infinitive"],
  ["j’ai vu le faire", "j’ai vu le faire", "the same with vu"],
  ["a pris le bon sort", `a pris le bon ${m("sort")}`, "masculine: a verb-ambiguous noun behind bon"],
  ["avait le grand cours", `avait le grand ${m("cours")}`, "the same behind grand"],
  ["les bons sorts", `les bons ${m("sorts")}`, "the same in the plural"],
  ["il la porte", "il la porte", "a pronoun la: no adjective behind it, nothing changes"],
  ["occupée à diverses tâches domestiques,", `occupée à diverses ${f("tâches")} domestiques,`, "diverses is always a determiner, so the noun/verb \"tâches\" is the noun (her report 2026-12-25)"],
  ["plusieurs tâches", `plusieurs ${f("tâches")}`, "plusieurs + a word in -s: the noun, a pronoun is followed by a verb in -nt"],
  ["certaines tâches", `certaines ${f("tâches")}`, "the same with certaines"],
  ["certains tâchent", "certains tâchent", "certains as a pronoun in front of a verb in -nt: still nothing to highlight"],
  ["certains disent", "certains disent", "certains as a pronoun in front of a verb: nothing to highlight"],
  ["plusieurs étaient venus","plusieurs étaient venus", "plusieurs as a pronoun in front of a verb: nothing to highlight"],
  ["le mort s’assit",`le ${m("mort")} s’assit`, "a participle used as a noun: the dictionary has la mort, but with an unmistakable verb next to it the article decides the gender (her report 2026-12-22)"],
  ["du mort", `du ${m("mort")}`, "same after a preposition"],
  ["il le porte", "il le porte", "pronoun + verb: the gender of the dictionary does not match le, but it is not a noun"],
  ["elle la mord", "elle la mord", "same"],
  ["je le vois", "je le vois", "same"],
  ["il le tente", "il le tente", "same: tente is also a noun (la tente), le is the pronoun"],
  ["elle le cache", "elle le cache", "same: cache is also a noun"],
  ["il le fouille", "il le fouille", "same: fouille is also a noun"],
  ["la mort s’approche",`la ${f("mort")} s’approche`, "the dictionary gender, unchanged"],
  ["la foule se pressait",`la ${f("foule")} se pressait`, "a reflexive se right behind the word: it is the subject noun, not a verb (fouler)"],
  ["la foule s’approchait", `la ${f("foule")} s’approchait`, "same with the elided s’"],
  ["une tour _forte_", `une ${f("tour")} _forte_`, "tour is both le tour and la tour: the article decides, not the dictionary's one gender"],
  ["la tour forte", `la ${f("tour")} forte`, "same, la tour"],
  ["le tour", `le ${m("tour")}`, "same, le tour"],
  ["une mode", `une ${f("mode")}`, "another noun of both genders"],
  ["vois-tu la paille qui",`vois-tu la ${f("paille")} qui`, "a verb with an inverted pronoun right before the article"],
  ["donne-moi la paille", `donne-moi la ${f("paille")}`, "an imperative with a hyphenated pronoun before the article"],
  ["vois-tu, la paille qui", "vois-tu, la paille qui", "a comma after the inverted verb: another clause, cautious"],
  ["la foule, se pressait","la foule, se pressait", "a comma between: the old cautious behaviour"],
  ["je la crains", "je la crains", "crains is a finite form: stays plain"],

  // --- her report, 2026-12-17: no gender colour after "des" ---
  ["des collecteurs d’impôts", `des ${m("collecteurs")} d’${m("impôts")}`, "a fused d’ is the preposition de: it ends the phrase, the noun behind it is its own phrase"],
  ["un ami des collecteurs d’impôts et des gens", `un ${m("ami")} des ${m("collecteurs")} d’${m("impôts")} et des ${m("gens")}`, "same, inside a verse"],
  ["des enchanteurs", `des ${m("enchanteurs")}`, "no gender in the dictionary and a plural article: the plain -eur form is masculine"],
  ["des moqueurs", `des ${m("moqueurs")}`, "same family (moqueuse is a different word)"],
  ["les trompeurs", `les ${m("trompeurs")}`, "same family"],
  ["un enchanteur", `un ${m("enchanteur")}`, "singular with an article: unchanged"],

  // --- her request, 2026-12-17: an unmistakable verb next to a doubtful noun ---
  ["la hache est mise", `la ${f("hache")} est mise`, "hache is also a verb form (hacher), but est follows it: the clause already has its verb"],
  ["brûlera la paille", `brûlera la ${f("paille")}`, "paille is also a verb form (pailler), but brûlera stands before the article"],
  ["il brûlera, la paille", "il brûlera, la paille", "a comma between the verb and the phrase: the verb is in another clause"],
  ["il brûlera: la paille", "il brûlera: la paille", "any punctuation counts, a colon too"],
  ["il brûlera « la paille", "il brûlera « la paille", "a quote mark too"],
  ["la paille, brûlera", "la paille, brûlera", "punctuation after the word: the verb behind it is not counted"],
  ["femme de son _frère_", `${f("femme")} de son _${m("frère")}_`, "an unambiguous bare noun in front of de gets its dictionary gender (her report 2026-12-17)"],
  ["Sois sans crainte", `Sois sans ${f("crainte")}`, "sois is the verb être, not a noun, even in front of a preposition"],
  ["la jument blanche dans une pâture", `la ${f("jument")} blanche dans une ${f("pâture")}`, "an adjective that the dictionary also lists as a noun, right behind a noun, stays plain"],
  ["elle est blanche de peur", `elle est blanche de ${f("peur")}`, "a form from irregular_adjectives.json is never a bare noun, even when no noun stands before it"],
  ["fils de son frère", `${m("fils")} de son ${m("frère")}`, "same, a masculine noun"],
  ["peur de la mort", `${f("peur")} de la ${f("mort")}`, "same, the noun after the article still works"],
  ["Pierre de son frère", `Pierre de son ${m("frère")}`, "a capitalized word inside the sentence is a name, never a bare noun"],
  ["il la porte", "il la porte", "a pronoun before la, nothing after: stays plain (pronoun + verb)"],
  ["il doit la porter", "il doit la porter", "an infinitive is never taken as the noun, even next to a verb"],

  // --- her report, 2026-12-30 (Luc 16): a plural noun that is also a verb form, behind a number ---
  ["Cent mesures d’huile, répondit-il.", `Cent ${f("mesures")} d’${f("huile")}, répondit-il.`, "mesures is also a verb form, but a plural word right behind a number is the noun"],
  ["Cent mesures de blé, répondit-il.", `Cent ${f("mesures")} de ${m("blé")}, répondit-il.`, "same, de before a masculine noun"],
  ["d’environ cent livres de myrrhe", `d’environ cent livres de ${f("myrrhe")}`, "livres is la livre (pound) here, but the dictionary has only le livre: a noun of both genders behind a number is not coloured"],
  ["dans trois mesures de farine", `dans trois ${f("mesures")} de ${f("farine")}`, "same, behind a preposition and a number (this worked before)"],
];

const cache = loadGenderCache();
const map = mergeGenderMap(nounGenderMap, cache);

let failed = 0;
// the cases above are about WHICH word gets coloured: the bold ending inside
// the colour is checked on its own below, so it is taken out here
const withoutBold = (html) => html.replace(/<b( class="[mf]")?>|<\/b>/g, "");
for (const [phrase, expected, why] of CASES) {
  const actual = highlightNounGender(phrase, map, cache);
  if (withoutBold(actual) === expected) continue;
  failed++;
  console.log(`FAIL: ${phrase}\n  why:      ${why}\n  expected: ${expected}\n  actual:   ${actual}`);
}

// --- the ending of the noun is in bold; when it points to the other gender than the noun's ---
// --- (an exception) it is coloured by that gender: a blue word with a red ending ---
// (the same table as markEnding in training/fr/fr_noun_gen.html)
const BOLD_CASES = [
  ["une tempête", `une <span class="f">temp<b>ête</b></span>`, "-ête is always feminine (tête, fête, tempête, bête, requête, conquête...)"],
  ["la tête", `la <span class="f">t<b>ête</b></span>`, "a stem of one letter"],
  ["la crête", `la <span class="f">cr<b>ête</b></span>`, "-ête, a stem of two letters"],
  ["le prophète",`le <span class="m">prophète</span>`, "-ète is not a reliable ending (poète, prophète m; planète, comète f): never bold"],
  ["la nation", `la <span class="f">na<b>tion</b></span>`, "feminine ending of a feminine noun"],
  ["les nations", `les <span class="f">na<b>tion</b>s</span>`, "a plural: the final s stays out of the bold ending"],
  ["des châteaux", `des <span class="m">chât<b>eau</b>x</span>`, "a plural in -x"],
  ["le jardin", `le <span class="m">jard<b>in</b></span>`, "masculine ending of a masculine noun"],
  ["dès le commencement", `dès le <span class="m">commence<b>ment</b></span>`, "-ment as a whole (the -ent rule used to take its end)"],
  ["le saut", `le <span class="m">s<b>aut</b></span>`, "-aut as a whole, not only -ut"],
  ["un défaut", `un <span class="m">déf<b>aut</b></span>`, "-aut"],
  ["un acteur", `un <span class="m">ac<b>teur</b></span>`, "-teur is masculine (96%, agent nouns), 2026-12-22"],
  ["un professeur", `un <span class="m">profes<b>seur</b></span>`, "-seur is masculine"],
  ["la hauteur", `la <span class="f">hau<b class="m">teur</b></span>`, "-teur exception: a feminine word, the masculine ending in its own colour (2026-12-25)"],
  ["le frère", `le <span class="m">frère</span>`, "frère, père: the masculine is obvious, their -ère is not shown (2026-12-25)"],
  ["son père", `son <span class="m">père</span>`, "the same"],
  ["un beau-père", `un <span class="m">beau-père</span>`, "the same in a compound"],
  ["les frères", `les <span class="m">frères</span>`, "the same, a plural"],
  ["une belle-mère", `une <span class="f">belle-mère</span>`, "the gender stands in the word: no ending shown (her request 2026-12-26)"],
  ["sa belle-fille", `sa <span class="f">belle-fille</span>`, "the same with belle-fille"],
  ["une misère", `une <span class="f">mis<b>ère</b></span>`, "-ère stays for the other words: a feminine word with a feminine ending"],
  ["une nuit", `une <span class="f">nu<b class="m">it</b></span>`, "an exception to -it"],
  ["à la durée", `à la <span class="f">dur<b>ée</b></span>`, "-ée is feminine (her request 2026-12-26)"],
  ["une fée", `une <span class="f">f<b>ée</b></span>`, "-ée with a one-letter stem"],
  ["les années", `les <span class="f">ann<b>ée</b>s</span>`, "the plural: the final s stays outside the bold ending"],
  ["un musée", `un <span class="m">mus<b class="f">ée</b></span>`, "an exception to -ée"],
  ["la jument", `la <span class="f">ju<b class="m">ment</b></span>`, "an exception to -ment"],
  ["une souris", `une <span class="f">sour<b class="m">is</b></span>`, "the -s of \"souris\" is part of the ending, not a plural of \"souri\""],
  ["les fourmis", `les <span class="f">fourm<b class="m">is</b></span>`, "the same, a plural"],
  ["les amis", `les <span class="m">am<b>is</b></span>`, "a plural in -is: read as it is, the s is inside the bold -is (harmless)"],
  ["un parvis", `un <span class="m">parv<b>is</b></span>`, "a singular in -is is not a plural of -i (2026-12-25)"],
  ["un tapis", `un <span class="m">tap<b>is</b></span>`, "the same"],
  ["la maison",`la <span class="f">m<b>aison</b></span>`, "-aison as a whole, with a 1-letter stem (was -ison, her report 2026-12-17)"],
  ["les maisons", `les <span class="f">m<b>aison</b>s</span>`, "plural of the same"],
  ["la raison", `la <span class="f">r<b>aison</b></span>`, "-aison, 1-letter stem"],
  ["la combinaison", `la <span class="f">combin<b>aison</b></span>`, "-aison after a longer stem"],
  ["la prison", `la <span class="f">pr<b>ison</b></span>`, "-ison without a: unchanged"],
  ["un assaut", `un <span class="m">ass<b>aut</b></span>`, "-aut after a double consonant"],
  ["un sursaut", `un <span class="m">surs<b>aut</b></span>`, "-aut as a whole"],
  ["le chien", `le <span class="m">ch<b>ien</b></span>`, "-ien as a whole"],
  ["un soutien", `un <span class="m">sout<b>ien</b></span>`, "-ien after a longer stem"],
  ["le miel", `le <span class="m">m<b>iel</b></span>`, "-iel with a 1-letter stem (not -el)"],
  ["le ciel", `le <span class="m">c<b>iel</b></span>`, "-iel with a 1-letter stem (not -el)"],
  ["le salut", `le <span class="m">sal<b>ut</b></span>`, "-ut after a consonant stays -ut"],
  ["le village",`le <span class="m">vill<b>age</b></span>`, "masculine ending -age"],
  ["la fourmi", `la <span class="f">fourm<b class="m">i</b></span>`, "the ending (-i) points to the other gender - shown in its own colour"],
  ["le mur", `le <span class="m">mur</span>`, "no known ending - not bold"],
  ["en l’an", `en l’<span class="m">an</span>`, "a word of two letters has no ending to show"],
  ["une grosse meule", `une grosse <span class="f">meule</span>`, "an adjective in front is never in bold, only the noun"],
  ["les veaux", `les <span class="m">v<b>eau</b>x</span>`, "two-vowel ending: 1 letter before it is enough (v + eau, not ve + au)"],
  ["Je suis le _vrai_ cep", `Je suis le _vrai_ <span class="m">cep</span>`, "italic markers stay outside the span"],
];
for (const [phrase, expected, why] of BOLD_CASES) {
  const actual = highlightNounGender(phrase, map, cache);
  if (actual === expected) continue;
  failed++;
  console.log(`FAIL: ${phrase}\n  why:      ${why}\n  expected: ${expected}\n  actual:   ${actual}`);
}

const total = CASES.length + BOLD_CASES.length;
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
