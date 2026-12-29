// Generates fr_irregular_verbs_stems.html: a learning page for the irregular verbs of
// src/fr/irregular_verbs.json that shows, for every verb, ONLY the forms that have to
// be memorised; everything else is rebuilt by the (few, general) rules.
//   Run:  node build_verb_stems_doc.js
//
// Which forms are shown (all other forms of the verb are reconstructed):
//   - infinitive (once, in the first column) + Russian translation
//   - présent je                            (always)
//   - présent nous                          (always; green when a rule gives it: "je" + -ons - -s after a
//                                           consonant, -x and -e are dropped: rends -> rendons, -s after a
//                                           vowel stays: conduis -> conduisons - or the infinitive rules)
//   - présent ils                           unless it is "nous" with -ons replaced by -ent
//   - futur (je)                            unless it is the infinitive (without the final -e) + -ai
//   - participe passé                       (always, when the verb has it; the passé simple, a literary tense, is only in the full conjugation)
//   - extra forms (tu / il / vous, imparfait, subjonctif, impératif, participe présent ...)
//     only when the general rules cannot rebuild them - found by actually rebuilding
//     every tense from the shown forms and comparing with the dictionary data.
// Verbs whose présent is conjugated like a verb of the 1st group (j'ouvre, tu ouvres ...)
// form their own group: for them only "je" is shown in the présent.
// Verbs with a prefix (apprendre, comprendre ...) are folded into the family root
// (prendre) after checking that ALL their forms equal prefix + root forms.

const fs = require("fs");
const path = require("path");
const v = JSON.parse(fs.readFileSync(path.join(__dirname, "src/fr/irregular_verbs.json"), "utf8"));
const { createKeyForms, FULL_CONJUGATION_ROOTS, usesEtre } = require("./verb_key_forms.js");
const { markVerbEnding } = require("./src/fr/verb_endings.js");
const { names, strip, eq, fam, members, roots, isRefl, lab, isDefective, analyze, TENSE_LABEL, PERS } = createKeyForms(v);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");


// ---------------------------------------------------------------- Russian translations
const RU = {
  absoudre: "отпускать грехи; оправдывать", dissoudre: "растворять; распускать", acquérir: "приобретать", conquérir: "завоёвывать",
  quérir: "привести, принести (только в инфинитиве)", reconquérir: "отвоёвывать", requérir: "требовать; ходатайствовать", aller: "идти, ехать",
  assaillir: "нападать, атаковать", saillir: "выступать, выдаваться", tressaillir: "вздрагивать", asseoir: "сажать, усаживать",
  rasseoir: "снова усаживать", avoir: "иметь", battre: "бить", abattre: "сбивать, валить", combattre: "сражаться, бороться",
  débattre: "обсуждать", "s'ébattre": "резвиться", embattre: "надевать обод на колесо", rabattre: "опускать; загибать; сбавлять",
  rebattre: "снова бить; повторять без конца", boire: "пить", bouillir: "кипеть", choir: "падать (устар.)", déchoir: "приходить в упадок; лишаться",
  échoir: "выпадать на долю; наступать (о сроке)", clore: "закрывать, завершать", résoudre: "решать (проблему)", déclore: "открывать (устар.)",
  éclore: "вылупляться; распускаться", enclore: "огораживать", forclore: "лишать права (юр.)", conclure: "заключать; делать вывод",
  exclure: "исключать", inclure: "включать", occlure: "закупоривать", confire: "консервировать (в сахаре, уксусе)", circoncire: "совершать обрезание",
  frire: "жарить во фритюре", suffire: "хватать, быть достаточным", connaître: "знать (кого-л., что-л.)", méconnaître: "не признавать; недооценивать",
  reconnaître: "узнавать; признавать", paraître: "казаться; появляться", apparaître: "появляться", comparaître: "являться (в суд)",
  disparaître: "исчезать", réapparaître: "вновь появляться", recomparaître: "снова являться (в суд)", reparaître: "вновь появляться",
  transparaître: "просвечивать, проступать", coudre: "шить", découdre: "распарывать", recoudre: "зашивать, пришивать", courir: "бегать, бежать",
  accourir: "прибегать", concourir: "состязаться; способствовать", encourir: "навлекать на себя", parcourir: "пробегать; обходить",
  recourir: "прибегать (к чему-л.)", secourir: "помогать, спасать", couvrir: "покрывать, накрывать", découvrir: "открывать; обнаруживать",
  recouvrir: "снова покрывать", ouvrir: "открывать", entrouvrir: "приоткрывать", rentrouvrir: "снова приоткрывать", rouvrir: "снова открывать",
  souffrir: "страдать; терпеть", offrir: "предлагать; дарить", craindre: "бояться", contraindre: "принуждать", plaindre: "жалеть, сочувствовать",
  croire: "верить; полагать", croître: "расти", accroître: "увеличивать", décroître: "убывать", recroître: "снова расти",
  cueillir: "собирать, срывать", accueillir: "принимать (гостей)", recueillir: "собирать; приютить", cuire: "варить, печь",
  recuire: "снова варить, обжигать", conduire: "водить, вести", déduire: "вычитать; делать вывод", éconduire: "выпроваживать; отказывать",
  enduire: "обмазывать, покрывать слоем", induire: "вводить (в заблуждение); влечь за собой", introduire: "вводить", produire: "производить",
  reconduire: "провожать; продлевать", réduire: "уменьшать, сокращать", réintroduire: "вновь вводить", reproduire: "воспроизводить",
  retraduire: "переводить заново", séduire: "соблазнять", traduire: "переводить (текст)", construire: "строить", détruire: "разрушать, уничтожать",
  instruire: "обучать; вести следствие", reconstruire: "перестраивать", devoir: "быть должным; долженствовать", dire: "говорить, сказать",
  contredire: "противоречить", dédire: "брать назад (слово)", interdire: "запрещать", maudire: "проклинать", médire: "злословить",
  prédire: "предсказывать", redire: "повторять", dormir: "спать", endormir: "усыплять", rendormir: "снова усыплять", écrire: "писать",
  circonscrire: "ограничивать, очерчивать", décrire: "описывать", inscrire: "записывать, вписывать", prescrire: "предписывать",
  proscrire: "запрещать; изгонять", récrire: "переписывать", réinscrire: "вновь записывать", retranscrire: "снова записывать",
  souscrire: "подписываться (на что-л.)", transcrire: "переписывать; транскрибировать", être: "быть", faillir: "чуть не (сделать); оплошать",
  défaillir: "слабеть; терять сознание", faire: "делать", contrefaire: "подделывать; передразнивать", défaire: "развязывать; разбирать",
  malfaire: "творить зло (редк.)", méfaire: "вредить (устар.)", parfaire: "доводить до совершенства", redéfaire: "снова развязывать",
  satisfaire: "удовлетворять", surfaire: "преувеличивать; завышать цену", falloir: "быть нужным, надо", fuir: "бежать, убегать",
  "s'enfuir": "убегать, спасаться бегством", joindre: "соединять; связываться", adjoindre: "присоединять, придавать", conjoindre: "соединять (юр.)",
  disjoindre: "разъединять", enjoindre: "предписывать, приказывать", rejoindre: "присоединяться; догонять", oindre: "помазывать",
  poindre: "брезжить; пробиваться", lire: "читать", élire: "избирать", réélire: "переизбирать", relire: "перечитывать", luire: "светить, блестеть",
  reluire: "блестеть, сверкать", nuire: "вредить", "s'entre-nuire": "вредить друг другу", mettre: "класть; надевать", admettre: "допускать; признавать",
  commettre: "совершать (проступок)", démettre: "смещать; вывихнуть", émettre: "испускать; выпускать", "s'entremettre": "вмешиваться; быть посредником",
  omettre: "пропускать, опускать", permettre: "позволять", promettre: "обещать", réadmettre: "вновь допускать", remettre: "вручать; откладывать",
  retransmettre: "снова передавать", soumettre: "подчинять; представлять на рассмотрение", transmettre: "передавать", moudre: "молоть",
  émoudre: "точить (устар.)", remoudre: "снова молоть", mourir: "умирать", mouvoir: "приводить в движение", émouvoir: "волновать, трогать",
  promouvoir: "продвигать; содействовать", naître: "родиться", renaître: "возрождаться", ouîr: "слышать (устар.)", gésir: "покоиться, лежать",
  paître: "пастись", repaître: "насыщать; упиваться", peindre: "рисовать красками; красить", dépeindre: "описывать, изображать", repeindre: "перекрашивать",
  astreindre: "принуждать, обязывать", étreindre: "сжимать в объятиях", restreindre: "ограничивать", atteindre: "достигать", ceindre: "опоясывать",
  enceindre: "окружать оградой", empreindre: "запечатлевать", feindre: "притворяться", geindre: "стонать, ныть", teindre: "красить (ткань, волосы)",
  déteindre: "линять", éteindre: "тушить, выключать", reteindre: "красить заново", plaire: "нравиться", complaire: "угождать", déplaire: "не нравиться",
  taire: "умалчивать (se taire — молчать)", pleuvoir: "идти (о дожде)", pourvoir: "снабжать; обеспечивать", pouvoir: "мочь", prendre: "брать",
  apprendre: "учить, учиться; узнавать", comprendre: "понимать; включать в себя", détendre: "ослаблять; расслаблять", déprendre: "освобождать (редк.)",
  entreprendre: "предпринимать", "s'éprendre": "влюбляться", "se méprendre": "ошибаться, обманываться", réapprendre: "учить заново",
  reprendre: "возобновлять; брать снова", surprendre: "удивлять; застигать", recevoir: "получать; принимать", apercevoir: "замечать",
  concevoir: "задумывать; понимать", décevoir: "разочаровывать", percevoir: "воспринимать; взимать", rendre: "возвращать; делать (каким-л.)",
  défendre: "защищать; запрещать", descendre: "спускаться", condescendre: "снисходить", fendre: "раскалывать, рассекать", pourfendre: "громить, поражать",
  refendre: "снова расщеплять", dépendre: "зависеть", suspendre: "подвешивать; приостанавливать", tendre: "натягивать; протягивать", attendre: "ждать",
  distendre: "растягивать", entendre: "слышать; понимать", étendre: "растягивать; расстилать", prétendre: "утверждать; претендовать",
  retendre: "снова натягивать", "sous-entendre": "подразумевать", "sous-tendre": "лежать в основе", vendre: "продавать", mévendre: "продавать в убыток",
  épandre: "разбрасывать, разливать", répandre: "разливать; распространять", fondre: "плавить; таять", confondre: "путать, смешивать",
  parfondre: "сплавлять", refondre: "переплавлять", pondre: "нести (яйца)", répondre: "отвечать", correspondre: "соответствовать; переписываться",
  tondre: "стричь", perdre: "терять; проигрывать", reperdre: "снова терять", mordre: "кусать", démordre: "отступаться (от мнения)", remordre: "снова кусать",
  tordre: "скручивать", détordre: "раскручивать", distordre: "искривлять", retordre: "снова скручивать", rompre: "ломать, разрывать",
  corrompre: "развращать; подкупать", interrompre: "прерывать", foutre: "делать; совать (вульг.)", "se contrefoutre": "плевать (вульг.)", rire: "смеяться",
  sourire: "улыбаться", savoir: "знать; уметь", sentir: "чувствовать; пахнуть", consentir: "соглашаться", pressentir: "предчувствовать",
  ressentir: "ощущать, испытывать", mentir: "лгать", démentir: "опровергать", partir: "уходить, уезжать", départir: "наделять; распределять",
  repartir: "снова уезжать; резко ответить", "se repentir": "раскаиваться", sortir: "выходить", ressortir: "снова выходить; выделяться",
  seoir: "подобать, быть к лицу", messeoir: "не подобать", servir: "служить; подавать", desservir: "обслуживать (транспортом); убирать со стола",
  resservir: "снова подавать", suivre: "следовать, идти за", "s'ensuivre": "вытекать, следовать (из чего-л.)", poursuivre: "преследовать; продолжать",
  surseoir: "откладывать, приостанавливать", tenir: "держать", "s'abstenir": "воздерживаться", appartenir: "принадлежать", contenir: "содержать; сдерживать",
  détenir: "удерживать; хранить", entretenir: "поддерживать; беседовать", maintenir: "поддерживать, сохранять", obtenir: "получать, добиваться",
  retenir: "удерживать; запоминать", soutenir: "поддерживать", venir: "приходить", advenir: "случаться, происходить", circonvenir: "обманывать, опутывать",
  contrevenir: "нарушать (закон)", convenir: "подходить; договариваться", devenir: "становиться", disconvenir: "не соглашаться (устар.)",
  intervenir: "вмешиваться", obvenir: "доставаться (юр.)", parvenir: "достигать, добираться", prévenir: "предупреждать", provenir: "происходить (от)",
  redevenir: "снова становиться", revenir: "возвращаться", "se souvenir": "вспоминать, помнить", subvenir: "обеспечивать (нужды)",
  survenir: "внезапно происходить", traire: "доить", abstraire: "абстрагировать", distraire: "отвлекать; развлекать", extraire: "извлекать",
  soustraire: "вычитать; похищать", braire: "реветь (об осле)", vaincre: "побеждать", convaincre: "убеждать", valoir: "стоить",
  équivaloir: "быть равнозначным", prévaloir: "преобладать", vêtir: "одевать", dévêtir: "раздевать", revêtir: "надевать; облекать", vivre: "жить",
  revivre: "оживать", survivre: "пережить, выжить", voir: "видеть", entrevoir: "мельком увидеть", prévoir: "предвидеть, предусматривать",
  revoir: "снова видеть; пересматривать", vouloir: "хотеть", ouïr: "слышать (устар.)", pendre: "вешать", haïr: "ненавидеть", envoyer: "посылать",
  renvoyer: "отсылать; увольнять", compromettre: "компрометировать", enfreindre: "нарушать", "se morfondre": "тосковать, изводить себя",
  redescendre: "снова спускаться", revendre: "перепродавать",
};
const noRu = names.filter((n) => !RU[n]);
if (noRu.length) console.warn("NO RUSSIAN TRANSLATION:", noRu.join(", "));

// ---------------------------------------------------------------- frequency (Lexique 3 ranks) -> "most frequent" set
const rank = {};
for (const l of fs.readFileSync(path.join(__dirname, "src/fr/frequent_verbs_lexique.txt"), "utf8").split(/\r?\n/)) {
  const m = l.match(/^(\d+) (\S+) /);
  if (m) rank[m[2]] = +m[1];
}
const FREQ_N = 100;
const freqSet = new Set(
  names.map((n) => [n, rank[strip(n)] || 1e9]).sort((a, b) => a[1] - b[1]).slice(0, FREQ_N).map((x) => x[0]),
);

// ---------------------------------------------------------------- the regular verbs (the first section)
// Two model verbs - the 1st group (parler) and the 2nd group (finir) - go through the same engine as
// the irregular ones, so they show the same key forms: for the regular verbs all of them follow a rule.
// They are added to `v` only now: the families, the frequency set and the counters above stay as they were.
const conjER = (s) => ({
  "présent": ["e", "es", "e", "ons", "ez", "ent"].map((e) => s + e),
  "imparfait": ["ais", "ais", "ait", "ions", "iez", "aient"].map((e) => s + e),
  "passé simple": ["ai", "as", "a", "âmes", "âtes", "èrent"].map((e) => s + e),
  "futur simple": ["erai", "eras", "era", "erons", "erez", "eront"].map((e) => s + e),
  "conditionnel présent": ["erais", "erais", "erait", "erions", "eriez", "eraient"].map((e) => s + e),
  "subjonctif présent": ["e", "es", "e", "ions", "iez", "ent"].map((e) => s + e),
  "subjonctif imparfait": ["asse", "asses", "ât", "assions", "assiez", "assent"].map((e) => s + e),
  imperatif: ["e", "ons", "ez"].map((e) => s + e),
  "participe présent": s + "ant",
  "participe passé": s + "é",
});
const conjIR = (s) => ({
  "présent": ["is", "is", "it", "issons", "issez", "issent"].map((e) => s + e),
  "imparfait": ["issais", "issais", "issait", "issions", "issiez", "issaient"].map((e) => s + e),
  "passé simple": ["is", "is", "it", "îmes", "îtes", "irent"].map((e) => s + e),
  "futur simple": ["irai", "iras", "ira", "irons", "irez", "iront"].map((e) => s + e),
  "conditionnel présent": ["irais", "irais", "irait", "irions", "iriez", "iraient"].map((e) => s + e),
  "subjonctif présent": ["isse", "isses", "isse", "issions", "issiez", "issent"].map((e) => s + e),
  "subjonctif imparfait": ["isse", "isses", "ît", "issions", "issiez", "issent"].map((e) => s + e),
  imperatif: ["is", "issons", "issez"].map((e) => s + e),
  "participe présent": s + "issant",
  "participe passé": s + "i",
});
const REGULAR_MODELS = { parler: conjER("parl"), finir: conjIR("fin") };
Object.assign(v, REGULAR_MODELS);
Object.assign(RU, { parler: "говорить", finir: "заканчивать" });
for (const m of Object.keys(REGULAR_MODELS)) { members[m] = [m]; freqSet.add(m); }

// ---------------------------------------------------------------- groups
const GROUPS = [
  { id: "regular", lead: "Правильные глаголы: 1-я группа (parler), 2-я группа (finir)", blurb: "Для сравнения: так выглядят глаголы, спрягающиеся по общим правилам.",
    roots: ["parler", "finir"] },
  { id: "total", lead: "Полные исключения: être, avoir, aller, faire", blurb: "Не сводятся к общим правилам: проще выучить спряжение наизусть целиком.",
    roots: [...FULL_CONJUGATION_ROOTS] },
  { id: "dre", ends: ["-dre", "-re"], ex: ["rendre", "mettre", "battre", "prendre", "rompre"], more: true, blurb: "Одна основа на все формы (je rends, nous rendons, ils rendent), futur совпадает с инфинитивом. Нужно запомнить причастие; у mettre, battre основа с -tt-, у prendre — pren-/prenn-.",
    roots: ["tendre", "rendre", "fendre", "descendre", "pendre", "vendre", "épandre", "fondre", "pondre", "tondre", "perdre", "mordre", "tordre", "rompre", "battre", "mettre", "prendre", "foutre"] },
  { id: "indre", ends: ["-aindre", "-eindre", "-oindre"], ex: ["craindre", "peindre", "joindre", "vaincre"], blurb: "В nous/ils появляется -gn- (je crains, nous craignons); у vaincre — vainqu- перед гласной.",
    roots: ["craindre", "contraindre", "plaindre", "oindre", "peindre", "astreindre", "étreindre", "restreindre", "teindre", "ceindre", "empreindre", "feindre", "geindre", "enfreindre", "vaincre", "joindre", "poindre"] },
  { id: "uire", ends: ["-uire", "-ire", "-crire"], ex: ["conduire", "dire", "lire", "écrire", "plaire"], more: true, blurb: "Основа nous с -s- (nous conduisons, nous lisons), основа je — без последней согласной. У écrire и его производных — основа écriv-.",
    roots: ["cuire", "conduire", "déduire", "enduire", "induire", "introduire", "produire", "réduire", "traduire", "séduire", "construire", "détruire", "instruire", "luire", "reluire", "nuire", "dire", "contredire", "dédire", "interdire", "médire", "prédire", "confire", "circoncire", "maudire", "suffire", "lire", "plaire", "taire", "écrire", "circonscrire", "inscrire", "prescrire", "proscrire", "transcrire", "souscrire"] },
  { id: "ir", ends: ["-ir"], ex: ["partir", "dormir", "servir", "suivre", "vivre", "courir", "mourir", "vêtir"], more: true, blurb: "Основа je обычно на одну согласную короче основы nous (je pars, nous partons); courir и mourir — удвоенное -rr- в futur.",
    roots: ["dormir", "sentir", "mentir", "partir", "repentir", "se repentir", "sortir", "servir", "suivre", "vivre", "vêtir", "courir", "mourir", "acquérir", "haïr", "bouillir", "repartir"] },
  { id: "e1", lead: "Спрягаются в présent как глаголы 1-й группы", ex: ["ouvrir", "offrir", "souffrir", "cueillir"], more: true, blurb: "",
    roots: [] },
  { id: "oir", ends: ["-oir"], ex: ["recevoir", "devoir", "pouvoir", "vouloir", "valoir", "savoir"], more: true, blurb: "Основа меняется между «слабой» (nous devons) и «сильной» (je dois, ils doivent).",
    roots: ["recevoir", "percevoir", "concevoir", "décevoir", "devoir", "mouvoir", "pouvoir", "vouloir", "valoir", "prévaloir", "savoir"] },
  { id: "enir", lead: "-enir: tenir, venir (и их производные)", blurb: "",
    roots: ["tenir", "venir"] },
  { id: "aitre", ends: ["-aître", "-oître"], ex: ["connaître", "paraître", "naître", "croître"], blurb: "Основа nous с -aiss-, у il — циркумфлекс (il connaît).",
    roots: ["connaître", "paraître", "repaître", "paître", "naître", "croître", "accroître", "décroître", "recroître"] },
  { id: "y", lead: "Чередование y / i", ex: ["croire", "voir", "fuir", "envoyer"], more: true, blurb: "Перед гласной окончания i превращается в y: nous croyons, но je crois, ils croient.",
    roots: ["croire", "fuir", "traire", "braire", "voir", "prévoir", "pourvoir", "choir", "déchoir", "surseoir", "asseoir", "ouîr", "ouïr", "envoyer"] },
  { id: "misc", ends: ["-clure", "-oudre"], ex: ["boire", "rire", "coudre", "frire"], more: true, blurb: "Небольшие отдельные группы со своими основами.",
    roots: ["conclure", "exclure", "inclure", "occlure", "rire", "coudre", "moudre", "résoudre", "absoudre", "dissoudre", "boire", "clore", "éclore", "frire"] },
  { id: "def", lead: "Дефектные глаголы: только 3-е лицо или нет части времён", blurb: "",
    roots: ["falloir", "pleuvoir", "seoir", "advenir", "échoir", "gésir", "faillir"] },
];

// ---------------------------------------------------------------- analysis
const A = {};
for (const r of [...roots, ...Object.keys(REGULAR_MODELS)]) { if (v[r]["présent"]) A[r] = analyze(r); }
// the roots whose présent is conjugated like the 1st group form their own group
const e1 = GROUPS.find((g) => g.id === "e1");
for (const g of GROUPS) {
  if (g === e1 || ["regular", "total", "def"].includes(g.id)) continue;
  g.roots = g.roots.filter((r) => { if (A[r] && A[r].stat.cls === "e") { e1.roots.push(r); return false; } return true; });
}
// roots that are not listed anywhere: e-class ones go to e1, the rest to "Прочие"
const listed = new Set(GROUPS.flatMap((g) => g.roots));
const missing = roots.filter((r) => A[r] && !listed.has(r));
for (const r of missing) { if (A[r].stat.cls === "e") e1.roots.push(r); }
const missing2 = missing.filter((r) => A[r].stat.cls !== "e");
if (missing2.length) { console.warn("UNASSIGNED roots:", missing2.join(", ")); GROUPS.push({ id: "other", title: "Прочие", blurb: "", roots: missing2 }); }
const seen = new Set();
for (const g of GROUPS) {
  g.roots = g.roots.filter((r) => (roots.includes(r) || r in REGULAR_MODELS) && A[r]);
  for (const r of g.roots) { if (seen.has(r)) throw new Error("root in two groups: " + r); seen.add(r); }
}

// ---------------------------------------------------------------- statistics for the report
const normal = roots.filter((r) => A[r] && !A[r].stat.defective);
const countHidden = (k) => normal.filter((r) => A[r].stat.hidden.includes(k)).length;
const extraCount = {};
for (const r of normal) for (const e of new Set(A[r].stat.extras)) (extraCount[e] = extraCount[e] || []).push(strip(r));
console.log("roots", roots.length, "normal", normal.length, "defective", roots.length - normal.length);
console.log("hidden ils", countHidden("ils"), "futur", countHidden("futur"));
for (const [k, list] of Object.entries(extraCount)) console.log("extra", k, list.length, list.join(", "));
// how many forms are shown per family (the verb itself is the first column, not counted)
const shownHist = {};
for (const r of normal) { const n = Math.min(A[r].chips.length, 8); shownHist[n] = (shownHist[n] || 0) + 1; }
console.log("forms shown per family (8 = 8 or more):", JSON.stringify(shownHist));
const typical = normal.filter((r) => !["total"].includes((GROUPS.find((g) => g.roots.includes(r)) || {}).id));
console.log("average shown, without être/avoir/aller/faire:", (typical.reduce((s, r) => s + A[r].chips.length, 0) / typical.length).toFixed(2));

// ---------------------------------------------------------------- HTML
// the passé simple is a literary tense: it is not among the key forms (chips), only in the full conjugation
// a participe passé of a verb that takes être gets "(être)" (je suis venu)
// the ending of a form in bold (verb_endings.js); in the total exceptions (être, avoir, aller, faire) only the regular endings (-ons, -ez…)
const endingsHTML = (text, k, idx, verb) => { const [a, b] = markVerbEnding(text, k, idx, verb); return esc(a) + (b ? `<b>${esc(b)}</b>` : ""); };
const chipHTML = (root) => (c) => `<span class="cw"><i>${TENSE_LABEL[c.k]}</i><span class="c ${c.red ? "l" : "d"}">${endingsHTML(c.text, c.k, c.idx, root)}${c.k === "ppa" && usesEtre(root) ? " (être)" : ""}</span></span>`;
// the total exceptions (être, avoir, aller, faire): no short forms, only the whole conjugation (hidden until the row is clicked), nothing highlighted
const FULL_ROOTS = new Set(GROUPS.find((g) => g.id === "total").roots);
function rowHTML(r) {
  const a = A[r];
  const full = FULL_ROOTS.has(r);
  const mem = members[r].filter((m) => m !== r);
  const rootFreq = freqSet.has(r);
  const anyFreq = members[r].some((m) => freqSet.has(m));
  const memHTML = mem.length
    ? `<div class="mem">${mem.map((m) => `<a class="m${freqSet.has(m) ? " f1" : ""}" data-v="${esc(m)}">${esc(m)}<small> ${esc(RU[m] || "")}${usesEtre(m) ? " · être" : ""}</small></a>`).join("")}</div>`
    : "";
  const q = members[r].map((m) => m + " " + (RU[m] || "")).join(" ").toLowerCase();
  // cells to colour in the full conjugation: red ones as they are, green ones with a "g!" prefix
  const mask = full ? "" : a.chips.flatMap((c) => c.cells.map((x) => (c.red ? x : "g!" + x))).join(" ");
  return `<tr class="row${anyFreq ? " anyf" : ""}" data-root="${esc(r)}" data-mask="${esc(mask)}" data-q="${esc(q)}">` +
    `<td class="vn"><a class="m root${rootFreq ? " f1" : ""}" data-v="${esc(r)}">${esc(strip(r))}</a><div class="ru">${esc(RU[r] || "")}</div>${memHTML}</td>` +
    `<td class="chips">${full ? `<span class="small">спряжение целиком — нажмите на строку</span>` : a.chips.filter((c) => c.k !== "ps").map(chipHTML(r)).join("")}</td></tr>` +
    `<tr class="det" hidden><td colspan="2"><div class="conj"></div></td></tr>`;
}
// the heading of a group: its endings and examples ("-dre, -re: rendre, mettre…"); the page script rebuilds it from the verbs that are shown
const groupTitle = (g) => (g.ends || g.ex ? [[...(g.lead ? [g.lead] : []), ...(g.ends || [])].join(", "), (g.ex || []).join(", ") + (g.more ? "…" : "")].filter(Boolean).join(": ") : g.lead);
const groupsHTML = GROUPS.filter((g) => g.roots.length).map((g) => {
  const vs = g.roots.reduce((t, r) => t + members[r].length, 0);
  return `<section class="fam" id="g-${g.id}" data-n="${g.roots.length}" data-g="${esc(JSON.stringify({ lead: g.lead || "", ends: g.ends || [], ex: g.ex || [], more: !!g.more, dyn: !!(g.ends || g.ex) }))}"><h3><span class="gt">${esc(groupTitle(g))}</span> <span class="small gc">· семей: ${g.roots.length}, глаголов: ${vs}</span></h3>${g.blurb ? `<p>${g.blurb}</p>` : ""}<table><tbody>${g.roots.map(rowHTML).join("")}</tbody></table></section>`;
}).join("\n");

// compact conjugation data for the whole dictionary
const KEYMAP = { p: "présent", i: "imparfait", ps: "passé simple", f: "futur simple", c: "conditionnel présent", s: "subjonctif présent", si: "subjonctif imparfait", im: "imperatif" };
const VD = {};
for (const n of [...names, ...Object.keys(REGULAR_MODELS)]) {
  const o = v[n], d = {};
  for (const [k, key] of Object.entries(KEYMAP)) if (o[key] && o[key].some((x) => x)) d[k] = o[key];
  if (o["participe présent"]) d.ppr = o["participe présent"];
  if (o["participe passé"]) d.ppa = o["participe passé"];
  if (isRefl(n)) d.r = 1;
  if (usesEtre(n)) d.e = 1;
  d.ru = RU[n] || ""; if (FULL_ROOTS.has(fam[n]) && fam[n] !== "avoir") d.full = 1;
  VD[n] = d;
}

const css = `
:root{--bg:#fbfaf7;--ink:#222;--mut:#6b6b6b;--line:#e2ded3;--learn:#c62828;--learnbg:#fdeaea;--der:#2e7d32;--derbg:#eaf6ec;--giv:#1565c0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:1100px;margin:0 auto;padding:20px 14px 80px}
h1{font-size:27px;margin:0 0 6px}h3{margin:10px 0 4px;font-size:18px}
.sub{color:var(--mut);margin:0 0 12px}
.how{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 16px;margin:10px 0;font-size:15px}
.how ul{margin:4px 0 4px 18px;padding:0}.how li{margin:2px 0}
.bar{position:sticky;top:0;z-index:5;background:var(--bg);padding:8px 0;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff}
.seg button{border:0;background:#fff;padding:7px 14px;font-size:15px;cursor:pointer;color:var(--ink)}
.seg button.on{background:var(--giv);color:#fff}
#q{flex:1 1 220px;padding:8px 12px;font-size:16px;border:1px solid var(--line);border-radius:8px}
#cnt{color:var(--mut);font-size:14px}
.c{display:inline-block;padding:1px 7px;border-radius:6px;font-family:Consolas,"Courier New",monospace;font-size:14.5px;border:1px solid}
.c.l{color:var(--learn);background:var(--learnbg);border-color:#f0b4b4}.c b{font-weight:800}
.c.d{color:var(--der);background:var(--derbg);border-color:#b7dfbc}
table{border-collapse:collapse;width:100%}
.fam{background:#fff;border:1px solid var(--line);border-radius:10px;padding:4px 14px 10px;margin:16px 0}
.fam p{margin:2px 0 8px;color:var(--mut);font-size:14.5px}
.fam td{padding:7px 6px;border-top:1px solid var(--line);vertical-align:top;text-align:left}
tr.row{cursor:pointer}tr.row:hover td{background:#faf8f2}
td.vn{width:230px;min-width:170px}
a.m{cursor:pointer;color:var(--giv);text-decoration:none}a.m:hover{text-decoration:underline}
a.m.root{font-weight:700;font-size:17px}
.ru{color:#444;font-size:14px}
.mem{margin-top:4px;font-size:12.5px;line-height:1.5}.mem a.m{display:inline-block;margin:0 8px 0 0;white-space:nowrap}.mem small{color:var(--mut)}
.hit{margin-top:4px;font-size:13px;color:#444;line-height:1.45}.hit b{color:var(--learn)}.hit:empty{display:none}
.cw{display:inline-block;margin:2px 12px 4px 0;vertical-align:top}.cw i{display:block;font-size:11px;color:var(--mut);font-style:normal}
tr.det td{background:#fdfcf9;padding:10px 8px}
.conj h4{margin:0 0 6px;font-size:16px}
.conj table{border:1px solid var(--line);font-size:14.5px}
.conj th,.conj td{border:1px solid var(--line);padding:4px 8px;text-align:left;border-top:1px solid var(--line)}
.conj th{background:#f3f0e8;font-size:13px}.conj td.t{font-weight:600;white-space:nowrap;background:#faf8f2}
.conj .pp{margin-top:6px}.conj .pp>span{margin-right:18px}
.small{font-size:13.5px;color:var(--mut);font-weight:400}
body.freq .mem a.m:not(.f1){display:none}
.say{margin-left:6px;padding:2px 7px;line-height:0;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--giv);cursor:pointer;vertical-align:middle}
.say:hover{background:#eef3fb}
.conj .pp .say{margin-left:0}
.empty{display:none;color:var(--mut);padding:20px 0}
@media(max-width:700px){td.vn{width:auto}.fam tr.row{display:block}.fam td{display:block;border:0}}
`;

const pageJS = `
var V=${JSON.stringify(VD)};
${fs.readFileSync(path.join(__dirname, "src/fr/verb_endings.js"), "utf8")}
var PERS=["je","tu","il","nous","vous","ils"],REFL=["me","te","se","nous","vous","se"];
var COLS=[["p","présent"],["i","imparfait"],["f","futur"],["c","conditionnel"],["s","subjonctif présent"],["im","impératif"],["ps","passé simple"],["si","subjonctif imparfait"]];
var VOW=/^(?!ha[iï])[aeiouyhâàéèêëîïôöûüœæ]/i;
function cell(d,i,f){ if(!d.r) return f; var rp=REFL[i]; if((rp==="me"||rp==="te"||rp==="se")&&VOW.test(f)) rp=rp.slice(0,-1)+"’"; else rp+=" "; return rp+f; }
// ---- speech: a button next to a tense says all its forms in one go (one utterance, a pause after each form)
var HAS_TTS=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance), frVoice=null;
var ICON='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="15" height="15"><path fill="currentColor" d="M48 352l48 0 134.1 119.2c6.4 5.7 14.6 8.8 23.1 8.8 19.2 0 34.8-15.6 34.8-34.8l0-378.4c0-19.2-15.6-34.8-34.8-34.8-8.5 0-16.7 3.1-23.1 8.8L96 160 48 160c-26.5 0-48 21.5-48 48l0 96c0 26.5 21.5 48 48 48zM441.1 107c-10.3-8.4-25.4-6.8-33.8 3.5s-6.8 25.4 3.5 33.8C443.3 170.7 464 210.9 464 256s-20.7 85.3-53.2 111.8c-10.3 8.4-11.8 23.5-3.5 33.8s23.5 11.8 33.8 3.5c43.2-35.2 70.9-88.9 70.9-149s-27.7-113.8-70.9-149zm-60.5 74.5c-10.3-8.4-25.4-6.8-33.8 3.5s-6.8 25.4 3.5 33.8C361.1 227.6 368 241 368 256s-6.9 28.4-17.7 37.3c-10.3 8.4-11.8 23.5-3.5 33.8s23.5 11.8 33.8 3.5C402.1 312.9 416 286.1 416 256s-13.9-56.9-35.5-74.5z"/></svg>';
function pickVoice(){
  var fr=speechSynthesis.getVoices().filter(function(v){ return v.lang.replace("_","-").toLowerCase()==="fr-fr"; });
  frVoice=fr.filter(function(v){ return v.localService; })[0]||fr[0]||null;
}
if(HAS_TTS){ pickVoice(); speechSynthesis.addEventListener("voiceschanged",pickVoice); }
function speak(text){
  var s=window.speechSynthesis;
  if(s.speaking||s.pending) s.cancel();
  var u=new SpeechSynthesisUtterance(text); u.lang="fr-FR"; u.rate=0.8; if(frVoice) u.voice=frVoice;
  s.speak(u);
}
// "je tiens", "j’ai", "que je sois", "qu’il soit" (the impératif has no pronouns)
function say(d,k,i,f){
  if(k==="im") return f;
  var b=cell(d,i,f), q=(k==="s"||k==="si"), p=PERS[i];
  if(i===0&&VOW.test(b)) return (q?"que ":"")+"j’"+b;
  return (q?(i===2||i===5?"qu’":"que "):"")+p+" "+b;
}
function sayBtn(text){
  return HAS_TTS&&text ? ' <button class="say" title="Озвучить" data-t="'+esc(text)+'">'+ICON+'</button>' : "";
}
document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("button.say"); if(b){ e.stopPropagation(); speak(b.getAttribute("data-t")); }
});
function conj(name,mask){
  var d=V[name], set={}; mask.split(" ").forEach(function(x){ if(!x) return; if(x.indexOf("g!")===0) set[x.slice(2)]="d"; else set[x]="l"; });
  // a form to learn (red) or following a rule (green) is a pill, like in the short row; the others are plain text
  function mk(text,k,i){ var m=markVerbEnding(text,k,i,name); return esc(m[0])+(m[1]?'<b>'+esc(m[1])+'</b>':''); }
  function pill(k,text,tk,ti){ var h=mk(text,tk,ti); return set[k] ? '<span class="c '+set[k]+'">'+h+'</span>' : h; }
  var h='<h4>'+esc(name)+' — '+esc(d.ru)+'</h4><table><thead><tr><th></th>';
  PERS.forEach(function(p){ h+='<th>'+p+'</th>'; }); h+='</tr></thead><tbody>';
  COLS.forEach(function(t){
    var k=t[0], a=d[k]; if(!a) return;
    var pos= k==="im" ? [1,3,4] : [0,1,2,3,4,5];
    var said=[]; a.forEach(function(f,i){ if(f) said.push(say(d,k,i,f)); });
    h+='<tr><td class="t">'+t[1]+sayBtn(said.join(", ")+".")+'</td>';
    for(var c=0;c<6;c++){
      var idx=pos.indexOf(c), f= idx>-1 ? a[idx] : "";
      if(!f){ h+='<td></td>'; continue; }
      h+='<td>'+pill(k+":"+idx,cell(d,c,f),k,idx)+'</td>';
    }
    h+='</tr>';
  });
  h+='</tbody></table><div class="pp">';
  if(d.ppr) h+='<span>participe présent: '+pill("ppr:0",d.ppr,"ppr",0)+'</span>';
  if(d.ppa) h+='<span>participe passé: '+pill("ppa:0",d.ppa,"ppa",0)+(d.e?" (être)":"")+'</span>';
  h+=sayBtn([d.ppr,d.ppa].filter(Boolean).join(", ")+".");
  return h+'</div>';
}
function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
var rows=[].slice.call(document.querySelectorAll("tr.row")), secs=[].slice.call(document.querySelectorAll("section.fam"));
var mode="freq";
// ---- search by a verb FORM: every form of every verb -> [verb, tense, person, the form as written]
// (accents, case and a leading pronoun are ignored: "tiens", "Tiens", "tu tiens", "j’ai", "qu’il soit")
function norm(s){ return s.toLowerCase().normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]","g"),"").replace(/’/g,"'").replace(/œ/g,"oe").replace(/æ/g,"ae"); }
function stripPron(q){
  var re=/^(?:(?:que|je|tu|il|elle|on|nous|vous|ils|elles|me|te|se)\\s+|(?:qu'|j'|m'|t'|s'|l')\\s*)/, r=q;
  while(re.test(r) && r.replace(re,"")) r=r.replace(re,"");
  return r;
}
var FIDX={};
function addForm(f,name,label,person){ var k=norm(f); (FIDX[k]=FIDX[k]||[]).push([name,label,person,f]); }
Object.keys(V).forEach(function(name){
  var d=V[name];
  COLS.forEach(function(t){
    var a=d[t[0]]; if(!a) return;
    var pos= t[0]==="im" ? [1,3,4] : [0,1,2,3,4,5];
    a.forEach(function(f,i){ if(f) addForm(f,name,t[1],PERS[pos[i]]); });
  });
  if(d.ppr) addForm(d.ppr,name,"participe présent","");
  if(d.ppa) addForm(d.ppa,name,"participe passé","");
});
rows.forEach(function(r){
  r._v=[].map.call(r.querySelectorAll("a.m"),function(a){ return a.getAttribute("data-v"); });
  r._nq=norm(r.getAttribute("data-q"));
  r._hit=document.createElement("div"); r._hit.className="hit"; r.querySelector("td.vn").appendChild(r._hit);
});
// the lines "tiens — tenir: présent (je, tu)" shown under a verb whose form was searched for
function hitHTML(hits,verbs){
  var by={}, order=[];
  hits.forEach(function(h){
    if(verbs.indexOf(h[0])<0) return;
    var key=h[0]+"|"+h[3]; if(!by[key]){ by[key]={n:h[0],f:h[3],t:{},o:[]}; order.push(key); }
    var b=by[key]; if(!b.t[h[1]]){ b.t[h[1]]=[]; b.o.push(h[1]); }
    if(h[2]) b.t[h[1]].push(h[2]);
  });
  return order.map(function(k){ var b=by[k];
    return '<div><b>'+esc(b.f)+'</b> — <a class="m" data-v="'+esc(b.n)+'">'+esc(b.n)+'</a>: '+b.o.map(function(l){ return esc(l)+(b.t[l].length?" ("+b.t[l].join(", ")+")":""); }).join("; ")+'</div>';
  }).join("");
}
// the heading of a group: its endings and examples; with the roots given (the verbs shown now)
// only the endings that some of them have, and those verbs as the examples
function groupTitle(g,roots){
  if(!g.dyn) return g.lead;
  var ends=g.ends, ex=g.ex, more=g.more;
  if(roots){
    ends=ends.filter(function(e){ return roots.some(function(r){ return r.slice(1-e.length)===e.slice(1); }); });
    more=roots.length>6; ex=roots.slice(0,6);
  }
  var head=[g.lead].concat(ends).filter(Boolean).join(", "), verbs=ex.join(", ")+(more?"…":"");
  return [head,verbs].filter(Boolean).join(": ");
}
function apply(){
  var q=document.getElementById("q").value.trim().toLowerCase(), nf=0, nv=0;
  var qn=norm(q), hits=qn ? FIDX[stripPron(qn)] || [] : [];
  document.body.className= mode==="freq" && !q ? "freq" : "";
  rows.forEach(function(r){
    var hh= hits.length ? hitHTML(hits,r._v) : "";
    r._hit.innerHTML=hh;
    var show= q ? (r._nq.indexOf(qn)>-1 || !!hh) : (mode==="all" || r.classList.contains("anyf"));
    r.style.display= show ? "" : "none"; r.nextElementSibling.style.display= show ? "" : "none";
    r.setAttribute("data-nv", show ? ((q || mode==="all") ? r.querySelectorAll(".mem a").length+1 : r.querySelectorAll(".mem a.f1").length+(r.querySelector("a.root.f1")?1:0)) : 0);
    if(show){ nf++; nv+= +r.getAttribute("data-nv"); }
  });
  // every group shows the numbers of what is visible in it now
  var dyn= mode==="freq" && !q;
  secs.forEach(function(s){
    var vis=[].filter.call(s.querySelectorAll("tr.row"),function(r){return r.style.display!=="none";});
    s.style.display= vis.length ? "" : "none";
    s.querySelector(".gt").textContent=groupTitle(JSON.parse(s.getAttribute("data-g")), dyn ? vis.map(function(r){ return r.getAttribute("data-root").replace(/^(se |s'|s’)/,""); }) : null);
    s.querySelector(".gc").textContent="· семей: "+vis.length+", глаголов: "+vis.reduce(function(t,r){return t+ +r.getAttribute("data-nv");},0);
  });
  document.getElementById("cnt").textContent="Показано семей: "+nf+", глаголов: "+nv;
  document.getElementById("empty").style.display= nf ? "none" : "block";
}
document.querySelectorAll(".seg button").forEach(function(b){ b.addEventListener("click",function(){
  mode=b.getAttribute("data-m"); document.querySelectorAll(".seg button").forEach(function(x){x.classList.toggle("on",x===b);}); apply(); }); });
document.getElementById("q").addEventListener("input",apply);
function show(row,name){
  var det=row.nextElementSibling, box=det.querySelector(".conj");
  if(!det.hidden && det.getAttribute("data-v")===name){ det.hidden=true; return; }
  box.innerHTML=conj(name,row.getAttribute("data-mask")); det.setAttribute("data-v",name); det.hidden=false;
}
rows.forEach(function(r){ r.addEventListener("click",function(e){
  var a=e.target.closest("a.m"); show(r, a ? a.getAttribute("data-v") : r.getAttribute("data-root")); if(a) e.preventDefault(); }); });
apply();
// a link like #v=tenir (or #v=apprendre) opens the full conjugation of that verb
var hp=decodeURIComponent((location.hash.match(/^#v=(.+)$/)||[])[1]||"").split("&"), hv=hp[0];
if(hv && V[hv]){
  var hr=rows.filter(function(r){ return r.getAttribute("data-root")===hv || r.querySelector('a.m[data-v="'+hv+'"]'); })[0];
  if(hr){ mode="all"; document.querySelectorAll(".seg button").forEach(function(x){x.classList.toggle("on",x.getAttribute("data-m")==="all");});
    if(hp[1]==="only") document.getElementById("q").value=hv;
    apply(); show(hr,hv); if(hp[1]!=="only") hr.scrollIntoView(); }
}
`;

const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Неправильные глаголы: что нужно запомнить</title><style>${css}</style></head><body><div class="wrap">
<h1>Неправильные французские глаголы: что нужно запомнить</h1>
<p class="sub">Для каждого глагола показаны только ключевые формы, остальное строится по общим правилам. <span class="c l">Красным</span> выделено то, что по правилам не получается и его нужно запомнить, <span class="c d">зелёным</span> — формы, которые выводятся по правилу. Жирным выделены окончания. Нажмите на строку или на глагол — откроется полное спряжение с теми же цветами.</p>
<div class="how"><b>Что не показано, потому что выводится:</b>
<ul>
<li><b>ils</b> présent — если это форма <b>nous</b> с -ent вместо -ons (nous rendons → ils rendent);</li>
<li><b>futur</b> — если совпадает с инфинитивом (rendre → je rendrai; partir → je partirai);</li>
<li><b>imparfait</b> — основа из формы <b>nous</b> présent (без -ons): nous prenons → je prenais, nous prenions; nous faisons → je faisais (исключение — être: j’étais);</li>
<li><b>subjonctif présent</b> — если формы <b>je</b>, <b>tu</b>, <b>il</b>, <b>ils</b> выводятся из формы <b>ils</b> présent (без -ent) + -e, -es, -e, -ent; если формы <b>nous</b> и <b>vous</b> выводятся из форм <b>nous</b> и <b>vous</b> présent (без -ons, -ez) + -ions, -iez: ils prennent → que je prenne, nous prenons → que nous prenions, vous prenez → que vous preniez; ils doivent → que je doive, nous devons → que nous devions.</li>
</ul></div>
<div class="bar"><div class="seg"><button data-m="freq" class="on">Самые частотные (~${FREQ_N})</button><button data-m="all">Все (${names.length})</button></div>
<input id="q" placeholder="Поиск: глагол, его форма или перевод (comprendre, tiens, понимать)"><span id="cnt"></span></div>
${groupsHTML}
<p class="empty" id="empty">Ничего не найдено.</p>
</div>
<script>${pageJS}</script></body></html>`;

const out = path.join(__dirname, "fr_irregular_verbs_stems.html");
fs.writeFileSync(out, html, "utf8");
console.log("written", out, (html.length / 1024).toFixed(0) + " KB", "frequent set:", freqSet.size);
