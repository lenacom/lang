// Generates fr_irregular_verbs_stems.html: a learning page for the irregular verbs of
// src/fr/irregular_verbs.json that shows, for every verb, ONLY the forms that have to
// be memorised; everything else is rebuilt by the (few, general) rules.
//   Run:  node build_verb_stems_doc.js
//
// Which forms are shown (all other forms of the verb are reconstructed):
//   - infinitive (once, in the first column) + Russian translation
//   - présent je                            (always)
//   - présent nous                          unless it is "je" with its ending (-s/-x/-e) replaced by -ons
//   - présent ils                           unless it is "nous" with -ons replaced by -ent
//   - futur (je)                            unless it is the infinitive (without the final -e) + -ai
//   - passé simple (je), participe passé    (always, when the verb has them)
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
const names = Object.keys(v);
const strip = (n) => n.replace(/^(se |s'|s’)/, "");
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------------------------------------------------------------- families
function buildFamilies() {
  const fam = {};
  for (const a of names) {
    const A = strip(a);
    let base = a;
    for (const b of names) {
      const B = strip(b);
      if (B === A || B.length >= A.length || !A.endsWith(B)) continue;
      const pre = A.slice(0, A.length - B.length);
      let ok = true;
      for (const k of Object.keys(v[b])) {
        const x = v[a][k], y = v[b][k];
        if (!x) continue;
        const xs = [].concat(x), ys = [].concat(y);
        if (xs.length !== ys.length) { ok = false; break; }
        for (let i = 0; i < xs.length; i++) {
          const xx = xs[i].replace(/^(s'|se |s’)/, "");
          if (xx !== pre + ys[i] && xx !== ys[i]) { ok = false; break; }
        }
        if (!ok) break;
      }
      if (ok && (base === a || strip(base).length > B.length)) base = b;
    }
    fam[a] = base;
  }
  // a root without any présent (quérir) is replaced by its first member that has one
  const members = {};
  for (const a of names) (members[fam[a]] = members[fam[a]] || []).push(a);
  for (const r of Object.keys(members)) {
    if (v[r]["présent"]) continue;
    const alt = members[r].find((m) => m !== r && v[m]["présent"]);
    if (!alt) continue;
    for (const m of members[r]) fam[m] = alt;
    members[alt] = members[r];
    delete members[r];
  }
  return { fam, members };
}
const { fam, members } = buildFamilies();
const roots = Object.keys(members);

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

// ---------------------------------------------------------------- pronouns
const PERS = ["je", "tu", "il", "nous", "vous", "ils"];
const REFL = ["me", "te", "se", "nous", "vous", "se"];
const VOWEL = /^[aeiouyhâàéèêëîïôöûüœæ]/i;
const isRefl = (name) => /^(se |s'|s’)/.test(name);
// a form with its pronoun: "je pars", "j’ouvre", "il se repent"; que = subjunctive ("que je ...", "qu’il ...")
function lab(i, form, refl, que) {
  const elide = (p) => (p.endsWith("e") && VOWEL.test(form) ? p.slice(0, -1) + "’" : p + " ");
  let pre = PERS[i];
  if (que) pre = i === 2 || i === 5 ? "qu’" + pre : "que " + pre;
  if (refl) {
    const rp = REFL[i];
    const head = que ? (i === 2 || i === 5 ? "qu’" + PERS[i] + " " : "que " + PERS[i] + " ") : PERS[i] + " ";
    const tail = rp === "nous" || rp === "vous" ? rp + " " : elide(rp);
    return head + tail + form;
  }
  if (i === 0 && VOWEL.test(form)) return (que ? "que " : "") + "j’" + form;
  if (que && (i === 2 || i === 5)) return pre + " " + form;
  return pre + " " + form;
}

// ---------------------------------------------------------------- colours: is a shown form "learn" (red) or derived by a rule (green)?
// A library of derivation rules for the key stems (je / nous / ils / futur / passé simple /
// participe passé).  The first rule that reproduces the real stem makes the form green
// (derived), when no rule fits the form is red (learn by heart).
function stems(n) {
  const o = v[n];
  const pr = o["présent"];
  if (!pr) return null;
  const je = pr[0];
  const cls = /e$/.test(je) && pr[1] === je + "s" ? "e" : "s";
  const J = cls === "e" ? je.replace(/e$/, "") : je.replace(/[sx]$/, "");
  return {
    inf: strip(n), J,
    N: pr[3].replace(/ons$/, ""), P: pr[5].replace(/ent$/, ""),
    F: (o["futur simple"] || [""])[0].replace(/ai$/, ""),
    PP: o["participe passé"], PS: (o["passé simple"] || [])[0],
  };
}
const ç = (s) => s.replace(/c(oi|u)$/, "ç$1");
const RULES = {
  N: [
    ["strip", (i) => i.replace(/(oir|ir|re|er)$/, "")],
    ["iss", (i) => (/[iï]r$/.test(i) ? i.replace(/r$/, "ss") : /ire$/.test(i) ? i.replace(/re$/, "ss") : null)],
    ["s", (i) => (/re$/.test(i) ? i.replace(/re$/, "s") : null)],
    ["ign", (i) => (/[aeo]indre$/.test(i) ? i.replace(/ndre$/, "gn") : null)],
    ["aiss", (i) => (/[ao]ître$/.test(i) ? i.replace(/ître$/, "iss") : null)],
    ["y", (i) => { const b = i.replace(/re?$/, ""); return /[oua]i$/.test(b) ? b.replace(/i$/, "y") : null; }],
    ["scriv", (i) => (/crire$/.test(i) ? i.replace(/crire$/, "criv") : null)],
    ["dre-n", (i) => (/dre$/.test(i) ? i.replace(/dre$/, "") : null)],
  ],
  J: [
    ["=N", (c) => c.N],
    ["N-1", (c) => c.N.slice(0, -1)],
    ["inf-dre", (c) => c.inf.replace(/dre$/, "")],
    ["inf-re", (c) => c.inf.replace(/re$/, "")],
    ["aître", (c) => (/aître$/.test(c.inf) ? c.inf.replace(/aître$/, "ai") : /oître$/.test(c.inf) ? c.inf.replace(/oître$/, "oî") : null)],
    ["y→i", (c) => (/y$/.test(c.N) ? c.N.replace(/y$/, "i") : null)],
    ["ev→oi", (c) => (/ev$/.test(c.N) ? ç(c.N.replace(/ev$/, "oi")) : null)],
    ["en→ien", (c) => (/en$/.test(c.N) ? c.N.replace(/en$/, "ien") : null)],
    ["ou→eu", (c) => (/ou[vl]$/.test(c.N) ? c.N.replace(/ou[vl]$/, "eu") : null)],
    ["l→u", (c) => (/l$/.test(c.N) ? c.N.replace(/l$/, "u") : null)],
    ["oudre", (c) => (/oudre$/.test(c.inf) ? c.inf.replace(/oudre$/, "ou") : null)],
    ["iss-", (c) => (/ss$/.test(c.N) ? c.N.replace(/ss$/, "").replace(/ï$/, "i") : null)],
  ],
  P: [
    ["=N", (c) => c.N], ["=J", (c) => c.J], ["J+n", (c) => c.J + "n"], ["N+n", (c) => c.N + "n"],
    ["J+v", (c) => c.J + "v"], ["J+l", (c) => c.J + "l"],
  ],
  F: [
    ["inf", (c) => c.inf.replace(/e$/, "")],
    ["-oir+r", (c) => (/oir$/.test(c.inf) ? c.inf.replace(/oir$/, "r") : null)],
    ["J+dr", (c) => c.J + "dr"],
    ["N+r", (c) => c.N + "r"],
    ["N+er", (c) => c.N + "er"],
    ["oy→err", (c) => (/oy$/.test(c.N) ? c.N.replace(/oy$/, "err") : null)],
  ],
  PP: [
    ["-ir→i", (c) => (/ir$/.test(c.inf) ? c.inf.replace(/r$/, "") : null)],
    ["-er→é", (c) => (/er$/.test(c.inf) ? c.inf.replace(/er$/, "é") : null)],
    ["-re→u", (c) => (/re$/.test(c.inf) && !/[iu]re$/.test(c.inf) ? c.inf.replace(/re$/, "u") : null)],
    ["-ire,-ure→i,u", (c) => (/[iu]re$/.test(c.inf) ? c.inf.replace(/re$/, "") : null)],
    ["-ir→u", (c) => (/ir$/.test(c.inf) ? c.inf.replace(/ir$/, "u") : null)],
    ["-oir→u", (c) => (/oir$/.test(c.inf) ? c.inf.replace(/oir$/, "u") : null)],
    ["-cevoir→çu", (c) => (/cevoir$/.test(c.inf) ? c.inf.replace(/cevoir$/, "çu") : null)],
    ["-re→t", (c) => (/re$/.test(c.inf) ? c.inf.replace(/re$/, "t") : null)],
    ["-dre→t", (c) => (/dre$/.test(c.inf) ? c.inf.replace(/dre$/, "t") : null)],
    ["N+u", (c) => c.N + "u"],
    ["-aître→u", (c) => (/aître$/.test(c.inf) ? c.inf.replace(/aître$/, "u") : null)],
    ["-rir→ert", (c) => (/rir$/.test(c.inf) ? c.inf.replace(/rir$/, "ert") : null)],
  ],
  PS: [
    ["N+is", (c) => c.N + "is"],
    ["PP+s", (c) => (/[ui]$/.test(c.PP) ? c.PP + "s" : /û$/.test(c.PP) ? c.PP.replace(/û$/, "u") + "s" : null)],
    ["=PP", (c) => (/is$/.test(c.PP) ? c.PP : null)],
    ["it→is", (c) => (/it$/.test(c.PP) ? c.PP.replace(/it$/, "is") : null)],
    ["N+ai", (c) => c.N + "ai"],
    ["enir→ins", (c) => (/enir$/.test(c.inf) ? c.inf.replace(/enir$/, "ins") : null)],
  ],
};
// which rule (if any) reproduces each key stem of a root: { J, N, P, F, PP, PS } -> rule id or null
function ruleOf(root) {
  const s = stems(root);
  const res = {};
  res.N = (RULES.N.find(([, f]) => f(s.inf) === s.N) || [])[0] || null;
  const c = { inf: s.inf, N: s.N, J: s.J, P: s.P, F: s.F, PP: s.PP, PS: s.PS };
  for (const fld of ["J", "P", "F", "PP", "PS"]) {
    res[fld] = null;
    for (const [rid, f] of RULES[fld]) {
      let r;
      try { r = f(c); } catch (e) { r = null; }
      if (r != null && r === c[fld]) { res[fld] = rid; break; }
    }
  }
  return res;
}
// the cell of a shown form -> the key stem whose rule decides its colour
const CELL_FIELD = { "p:0": "J", "p:3": "N", "p:5": "P", "f:0": "F", "ps:0": "PS", "ppa:0": "PP" };

// ---------------------------------------------------------------- the rebuilding engine
const IMP_END = ["ais", "ais", "ait", "ions", "iez", "aient"];
const FUT_END = ["ai", "as", "a", "ons", "ez", "ont"];
const circ = (s) => s.replace(/([aiu])([^aiu]*)$/, (m, a, rest) => ({ a: "â", i: "î", u: "û" }[a]) + rest);
function psType(psJe, inf) {
  if (/ai$/.test(psJe)) return [psJe.slice(0, -2), ["ai", "as", "a", "âmes", "âtes", "èrent"]];
  if (/ins$/.test(psJe) && /enir$/.test(inf)) return [psJe.slice(0, -3), ["ins", "ins", "int", "înmes", "întes", "inrent"]];
  if (/is$/.test(psJe)) return [psJe.slice(0, -2), ["is", "is", "it", "îmes", "îtes", "irent"]];
  if (/us$/.test(psJe)) return [psJe.slice(0, -2), ["us", "us", "ut", "ûmes", "ûtes", "urent"]];
  return null;
}
function subjImparfait(psTu) {
  const base = psTu.slice(0, -1);
  return [psTu + "se", psTu + "ses", circ(base) + "t", psTu + "sions", psTu + "siez", psTu + "sent"];
}
const isDefective = (r) => { const p = v[r]["présent"]; return !p || p.some((x) => !x); };
// the présent of a defective verb, but only when its "ils" form exists (it gives the stem of the subjonctif)
const pr0 = (o) => (o["présent"] && o["présent"][5] ? o["présent"] : null);

const TENSE_LABEL = { p: "présent", f: "futur", ps: "passé simple", ppa: "participe passé", i: "imparfait", c: "conditionnel", s: "subjonctif", si: "subj. imparfait", im: "impératif", ppr: "participe présent" };
const ORDER = { p: 0, f: 1, ppa: 2, i: 3, c: 4, s: 5, im: 6, ppr: 7, ps: 8, si: 9 };

// returns { chips, stat } for a family root
function analyze(r) {
  const o = v[r], inf = strip(r), refl = isRefl(r);
  const chips = [];
  const stat = { hidden: [], extras: [], nousFromInf: false };
  // force = the form replaces a whole tense that cannot be rebuilt: always red
  const push = (k, idx, text, cells, force) => { const c = { k, idx, text, cells, force: !!force, red: true }; chips.push(c); return c; };

  if (isDefective(r)) {
    stat.defective = true;
    const first = (arr) => (arr || []).map((f, i) => [i, f]).filter((x) => x[1]);
    for (const [k, key] of [["p", "présent"], ["f", "futur simple"], ["ps", "passé simple"]]) {
      const fs2 = first(o[key]).slice(0, 2);
      fs2.forEach(([i, f]) => push(k, i, lab(i, f, refl), [k + ":" + i]));
    }
    if (o["participe passé"]) push("ppa", 0, o["participe passé"], ["ppa:0"]);
    // the other tenses are checked against the general rules, with the persons the verb has
    // (the stem of "nous" does not exist, so the infinitive gives it); what does not follow is shown
    const stemInf = inf.replace(/(oir|ir|re|er)$/, "");
    const have = (key) => (o[key] || []).map((f, i) => [i, f]).filter((x) => x[1]);
    const rule = (k, key, pred, que) => {
      for (const [i, f] of have(key)) {
        const p = pred(i);
        if (p !== f) { push(k, i, lab(i, f, refl, que), [k + ":" + i]); stat.extras.push(TENSE_LABEL[k]); }
      }
    };
    const futStem = (i) => (o["futur simple"] || [])[i] ? o["futur simple"][i].slice(0, -FUT_END[i].length) : null;
    const ilsStem = pr0(o) ? pr0(o)[5].replace(/ent$/, "") : null;
    rule("i", "imparfait", (i) => stemInf + IMP_END[i]);
    rule("c", "conditionnel présent", (i) => (futStem(i) != null ? futStem(i) + IMP_END[i] : null));
    rule("s", "subjonctif présent", (i) => (ilsStem != null ? ilsStem : stemInf) + ["e", "es", "e", "ions", "iez", "ent"][i], true);
    const psArr = o["passé simple"] || [];
    // from the passé simple: il fallut -> qu’il fallût, ils échurent -> qu’ils échussent
    rule("si", "subjonctif imparfait", (i) => (i === 2 && psArr[2] ? circ(psArr[2].slice(0, -1)) + "t" : i === 5 && /rent$/.test(psArr[5] || "") ? psArr[5].slice(0, -4) + "ssent" : null), true);
    if (o["participe présent"] && o["participe présent"] !== stemInf + "ant") push("ppr", 0, o["participe présent"], ["ppr:0"]);
    if (o.imperatif && o.imperatif.some((x) => x)) o.imperatif.forEach((f, i) => { if (f) push("im", i, f, ["im:" + i]); });
    chips.sort((a, b) => ORDER[a.k] - ORDER[b.k] || a.idx - b.idx);
    return { chips, stat };
  }

  const pr = o["présent"], je = pr[0];
  const cls = /e$/.test(je) && pr[1] === je + "s" ? "e" : "s";
  stat.cls = cls;
  push("p", 0, lab(0, je, refl), ["p:0"]);

  // nous: hidden when it is "je" with -ons instead of -s/-x/-e (je rends -> rendons), or the
  // infinitive without -er/-ir/-re/-oir plus -ons (partir -> partons, tenir -> tenons)
  const nousFromJe = je.replace(/[sxe]$/, "") + "ons";
  const nousFromInf = inf.replace(/(oir|ir|re|er)$/, "") + "ons";
  if (pr[3] === nousFromJe) stat.hidden.push("nous");
  else if (pr[3] === nousFromInf) stat.hidden.push("nous (от инфинитива)");
  else push("p", 3, lab(3, pr[3], refl), ["p:3"]);
  // ils
  if (pr[5] === pr[3].replace(/ons$/, "ent")) stat.hidden.push("ils");
  else push("p", 5, lab(5, pr[5], refl), ["p:5"]);
  // futur
  const fut = o["futur simple"];
  if (fut) {
    if (fut[0] === inf.replace(/e$/, "") + "ai") stat.hidden.push("futur");
    else push("f", 0, lab(0, fut[0], refl), ["f:0"]);
  }
  // passé simple, participe passé
  const ps = o["passé simple"];
  if (ps && ps[0]) push("ps", 0, lab(0, ps[0], refl), ["ps:0"]);
  if (o["participe passé"]) push("ppa", 0, o["participe passé"], ["ppa:0"]);

  // ---- extra forms: rebuild every tense from the shown/derived stems and compare with the data
  const N = pr[3].replace(/ons$/, ""), P = pr[5].replace(/ent$/, "");
  const base = je.replace(/[sx]$/, "");
  const predTu = cls === "e" ? je + "s" : je;
  const predIl = cls === "e" ? je : /[dtc]$/.test(base) ? base : base + "t";
  const predVous = N + "ez";
  for (const [i, pred] of [[1, predTu], [2, predIl], [4, predVous]]) {
    if (pr[i] !== pred) {
      const chip = push("p", i, lab(i, pr[i], refl), ["p:" + i]);
      // il connaît, il plaît: the circumflex is a regular spelling rule, not a form to learn
      if (i === 2 && pr[2] === base.replace(/i$/, "î").replace(/o$/, "ô") + "t") chip.red = false;
      stat.extras.push(PERS[i]);
    }
  }
  // generic: a tense is rebuilt with a stem taken from the shown positions S (candidates, shortest first)
  const tense = (k, key, gens, showLabel) => {
    const act = o[key];
    if (!act || act.some((x) => !x)) return;
    for (const S of gens.cands) {
      if (eq(gens.gen(S), act)) {
        S.forEach((i) => push(k, i, lab(i, act[i], refl, k === "s" || k === "si"), [k + ":" + i]));
        if (S.length) stat.extras.push(showLabel);
        return;
      }
    }
    // cannot be rebuilt: the whole tense has to be learned
    act.forEach((f, i) => push(k, i, lab(i, f, refl, k === "s" || k === "si"), [k + ":" + i]));
    stat.extras.push(showLabel + " (вся форма)");
  };
  // futur: the 6 forms must all come from the stem of "je" (shown or taken from the infinitive)
  if (fut && !eq(FUT_END.map((e) => fut[0].replace(/ai$/, "") + e), fut)) {
    for (let a = chips.length - 1; a >= 0; a--) if (chips[a].k === "f") chips.splice(a, 1);
    fut.forEach((f, i) => push("f", i, lab(i, f, refl), ["f:" + i], true));
    stat.extras.push("futur (вся форма)");
  }
  tense("i", "imparfait", {
    cands: [[], [0]],
    gen: (S) => { const st = S.length ? o.imparfait[0].replace(/ais$/, "") : N; return IMP_END.map((e) => st + e); },
  }, "imparfait");
  tense("c", "conditionnel présent", {
    cands: [[], [0]],
    gen: (S) => { const st = S.length ? o["conditionnel présent"][0].replace(/ais$/, "") : fut ? fut[0].replace(/ai$/, "") : ""; return IMP_END.map((e) => st + e); },
  }, "conditionnel");
  tense("s", "subjonctif présent", {
    cands: [[], [0], [3], [0, 3]],
    gen: (S) => {
      const a = o["subjonctif présent"];
      const U = S.includes(0) ? a[0].replace(/e$/, "") : P, UN = S.includes(3) ? a[3].replace(/ions$/, "") : N;
      return [U + "e", U + "es", U + "e", UN + "ions", UN + "iez", U + "ent"];
    },
  }, "subjonctif");
  // impératif: = présent (tu without -s after -e verbs); the differing positions are shown
  if (o.imperatif && o.imperatif.every((x) => x)) {
    const act = o.imperatif, pred = [cls === "e" ? je : pr[1], pr[3], pr[4]];
    act.forEach((f, i) => { if (f !== pred[i]) { push("im", i, f, ["im:" + i]); } });
    if (!eq(act, pred)) stat.extras.push("impératif");
  }
  // participe présent
  if (o["participe présent"] && o["participe présent"] !== N + "ant") { push("ppr", 0, o["participe présent"], ["ppr:0"]); stat.extras.push("participe présent"); }
  // passé simple: whole tense by type
  if (ps && ps.every((x) => x)) {
    const t = psType(ps[0], inf);
    if (!t || !eq(t[1].map((e) => t[0] + e), ps)) {
      for (let a = chips.length - 1; a >= 0; a--) if (chips[a].k === "ps") chips.splice(a, 1);
      ps.forEach((f, i) => push("ps", i, lab(i, f, refl), ["ps:" + i], true));
      stat.extras.push("passé simple (вся форма)");
    }
    const si = o["subjonctif imparfait"];
    if (si && si.every((x) => x) && !eq(subjImparfait(ps[1]), si)) {
      si.forEach((f, i) => push("si", i, lab(i, f, refl, true), ["si:" + i]));
      stat.extras.push("subj. imparfait (вся форма)");
    }
  }
  // colour: red = no rule reproduces the form (learn by heart); green = it follows a rule
  const rules = ruleOf(r);
  for (const c of chips) {
    const fld = c.cells.length === 1 && !c.force ? CELL_FIELD[c.cells[0]] : null;
    if (fld && rules[fld]) c.red = false;
  }
  chips.sort((a, b) => ORDER[a.k] - ORDER[b.k] || a.idx - b.idx);
  return { chips, stat };
}

// ---------------------------------------------------------------- groups
const GROUPS = [
  { id: "dre", title: "-dre, -re: rendre, mettre, battre, prendre, rompre…", blurb: "Одна основа на все формы (je rends, nous rendons, ils rendent), futur совпадает с инфинитивом. Нужно запомнить причастие и passé simple; у mettre, battre основа с -tt-, у prendre — pren-/prenn-.",
    roots: ["tendre", "rendre", "fendre", "descendre", "pendre", "vendre", "épandre", "fondre", "pondre", "tondre", "perdre", "mordre", "tordre", "rompre", "battre", "mettre", "prendre", "foutre"] },
  { id: "indre", title: "-aindre, -eindre, -oindre: craindre, peindre, joindre; vaincre", blurb: "В nous/ils появляется -gn- (je crains, nous craignons); у vaincre — vainqu- перед гласной.",
    roots: ["craindre", "contraindre", "plaindre", "oindre", "peindre", "astreindre", "étreindre", "restreindre", "teindre", "ceindre", "empreindre", "feindre", "geindre", "enfreindre", "vaincre", "joindre", "poindre"] },
  { id: "uire", title: "-uire, -ire, -crire: conduire, dire, lire, écrire, plaire…", blurb: "Основа nous с -s- (nous conduisons, nous lisons), основа je — без последней согласной. У écrire и его производных — основа écriv-.",
    roots: ["cuire", "conduire", "déduire", "enduire", "induire", "introduire", "produire", "réduire", "traduire", "séduire", "construire", "détruire", "instruire", "luire", "reluire", "nuire", "dire", "contredire", "dédire", "interdire", "médire", "prédire", "confire", "circoncire", "maudire", "suffire", "lire", "plaire", "taire", "écrire", "circonscrire", "inscrire", "prescrire", "proscrire", "transcrire", "souscrire"] },
  { id: "ir", title: "-ir как partir, dormir, servir; suivre, vivre, courir, mourir, vêtir…", blurb: "Основа je обычно на одну согласную короче основы nous (je pars, nous partons); courir и mourir — удвоенное -rr- в futur.",
    roots: ["dormir", "sentir", "mentir", "partir", "repentir", "se repentir", "sortir", "servir", "suivre", "vivre", "vêtir", "courir", "mourir", "acquérir", "haïr", "bouillir", "repartir"] },
  { id: "e1", title: "Спрягаются в présent как глаголы 1-й группы: ouvrir, offrir, souffrir, cueillir…", blurb: "j’ouvre, tu ouvres, il ouvre, nous ouvrons, vous ouvrez, ils ouvrent — окончания -e, -es, -e, -ons, -ez, -ent, как у parler. Поэтому в présent показана только форма je.",
    roots: [] },
  { id: "oir", title: "-oir: recevoir, devoir, pouvoir, vouloir, valoir, savoir…", blurb: "Основа меняется между «слабой» (nous devons) и «сильной» (je dois, ils doivent).",
    roots: ["recevoir", "percevoir", "concevoir", "décevoir", "devoir", "mouvoir", "pouvoir", "vouloir", "valoir", "prévaloir", "savoir"] },
  { id: "enir", title: "-enir: tenir, venir (и их производные)", blurb: "je tiens, nous tenons, ils tiennent; futur tiendrai; passé simple tins.",
    roots: ["tenir", "venir"] },
  { id: "aitre", title: "-aître, -oître: connaître, paraître, naître, croître", blurb: "Основа nous с -aiss-, у il — циркумфлекс (il connaît).",
    roots: ["connaître", "paraître", "repaître", "paître", "naître", "croître", "accroître", "décroître", "recroître"] },
  { id: "y", title: "Чередование y / i: croire, voir, fuir, envoyer…", blurb: "Перед гласной окончания i превращается в y: nous croyons, но je crois, ils croient.",
    roots: ["croire", "fuir", "traire", "braire", "voir", "prévoir", "pourvoir", "choir", "déchoir", "surseoir", "asseoir", "ouîr", "ouïr", "envoyer"] },
  { id: "misc", title: "-clure, -oudre, boire, rire, coudre, frire…", blurb: "Небольшие отдельные группы со своими основами (coudre — cous-, moudre — moul-, résoudre — résolv-, boire — buv-).",
    roots: ["conclure", "exclure", "inclure", "occlure", "rire", "coudre", "moudre", "résoudre", "absoudre", "dissoudre", "boire", "clore", "éclore", "frire"] },
  { id: "total", title: "Полные исключения: être, avoir, aller, faire", blurb: "Не сводятся к общим правилам: проще выучить спряжение наизусть целиком.",
    roots: ["être", "avoir", "aller", "faire"] },
  { id: "def", title: "Дефектные глаголы: только 3-е лицо или нет части времён", blurb: "Для чтения достаточно узнавать формы.",
    roots: ["falloir", "pleuvoir", "seoir", "advenir", "échoir", "gésir", "faillir"] },
];

// ---------------------------------------------------------------- analysis
const A = {};
for (const r of roots) { if (v[r]["présent"]) A[r] = analyze(r); }
// the roots whose présent is conjugated like the 1st group form their own group
const e1 = GROUPS.find((g) => g.id === "e1");
for (const g of GROUPS) {
  if (g === e1 || ["total", "def"].includes(g.id)) continue;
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
  g.roots = g.roots.filter((r) => roots.includes(r) && A[r]);
  for (const r of g.roots) { if (seen.has(r)) throw new Error("root in two groups: " + r); seen.add(r); }
}

// ---------------------------------------------------------------- statistics for the report
const normal = roots.filter((r) => A[r] && !A[r].stat.defective);
const countHidden = (k) => normal.filter((r) => A[r].stat.hidden.includes(k)).length;
const extraCount = {};
for (const r of normal) for (const e of new Set(A[r].stat.extras)) (extraCount[e] = extraCount[e] || []).push(strip(r));
console.log("roots", roots.length, "normal", normal.length, "defective", roots.length - normal.length);
console.log("hidden nous (from je)", countHidden("nous"), "nous (from infinitive)", countHidden("nous (от инфинитива)"), "ils", countHidden("ils"), "futur", countHidden("futur"));
for (const [k, list] of Object.entries(extraCount)) console.log("extra", k, list.length, list.join(", "));
// how many forms are shown per family (the verb itself is the first column, not counted)
const shownHist = {};
for (const r of normal) { const n = Math.min(A[r].chips.length, 8); shownHist[n] = (shownHist[n] || 0) + 1; }
console.log("forms shown per family (8 = 8 or more):", JSON.stringify(shownHist));
const typical = normal.filter((r) => !["total"].includes((GROUPS.find((g) => g.roots.includes(r)) || {}).id));
console.log("average shown, without être/avoir/aller/faire:", (typical.reduce((s, r) => s + A[r].chips.length, 0) / typical.length).toFixed(2));

// ---------------------------------------------------------------- HTML
const chipHTML = (c) => `<span class="cw"><i>${TENSE_LABEL[c.k]}</i><span class="c ${c.red ? "l" : "d"}">${esc(c.text)}</span></span>`;
// the total exceptions (être, avoir, aller, faire): no short forms, only the whole conjugation (hidden until the row is clicked), nothing highlighted
const FULL_ROOTS = new Set(GROUPS.find((g) => g.id === "total").roots);
function rowHTML(r) {
  const a = A[r];
  const full = FULL_ROOTS.has(r);
  const mem = members[r].filter((m) => m !== r);
  const rootFreq = freqSet.has(r);
  const anyFreq = members[r].some((m) => freqSet.has(m));
  const memHTML = mem.length
    ? `<div class="mem">${mem.map((m) => `<a class="m${freqSet.has(m) ? " f1" : ""}" data-v="${esc(m)}">${esc(m)}<small> ${esc(RU[m] || "")}</small></a>`).join("")}</div>`
    : "";
  const q = members[r].map((m) => m + " " + (RU[m] || "")).join(" ").toLowerCase();
  // cells to colour in the full conjugation: red ones as they are, green ones with a "g!" prefix
  const mask = full ? "" : a.chips.flatMap((c) => c.cells.map((x) => (c.red ? x : "g!" + x))).join(" ");
  const note = a.stat.cls === "e" ? `<span class="tag">présent как 1-я группа</span>` : a.stat.defective ? `<span class="tag">дефектный</span>` : "";
  return `<tr class="row${anyFreq ? " anyf" : ""}" data-root="${esc(r)}" data-mask="${esc(mask)}" data-q="${esc(q)}">` +
    `<td class="vn"><a class="m root${rootFreq ? " f1" : ""}" data-v="${esc(r)}">${esc(strip(r))}</a><div class="ru">${esc(RU[r] || "")}</div>${note}${memHTML}</td>` +
    `<td class="chips">${full ? `<span class="small">спряжение целиком — нажмите на строку</span>` : a.chips.map(chipHTML).join("")}</td></tr>` +
    `<tr class="det" hidden><td colspan="2"><div class="conj"></div></td></tr>`;
}
const groupsHTML = GROUPS.filter((g) => g.roots.length).map((g) => {
  const vs = g.roots.reduce((t, r) => t + members[r].length, 0);
  return `<section class="fam" id="g-${g.id}" data-n="${g.roots.length}"><h3>${esc(g.title)} <span class="small gc">· семей: ${g.roots.length}, глаголов: ${vs}</span></h3><p>${g.blurb}</p><table><tbody>${g.roots.map(rowHTML).join("")}</tbody></table></section>`;
}).join("\n");

// compact conjugation data for the whole dictionary
const KEYMAP = { p: "présent", i: "imparfait", ps: "passé simple", f: "futur simple", c: "conditionnel présent", s: "subjonctif présent", si: "subjonctif imparfait", im: "imperatif" };
const VD = {};
for (const n of names) {
  const o = v[n], d = {};
  for (const [k, key] of Object.entries(KEYMAP)) if (o[key] && o[key].some((x) => x)) d[k] = o[key];
  if (o["participe présent"]) d.ppr = o["participe présent"];
  if (o["participe passé"]) d.ppa = o["participe passé"];
  if (isRefl(n)) d.r = 1;
  d.ru = RU[n] || "";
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
.c.l{color:var(--learn);background:var(--learnbg);border-color:#f0b4b4;font-weight:600}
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
.tag{display:inline-block;font-size:11.5px;color:#6d4c00;background:#fff3d6;border:1px solid #efd9a0;border-radius:5px;padding:0 6px;margin-top:2px}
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
var PERS=["je","tu","il","nous","vous","ils"],REFL=["me","te","se","nous","vous","se"];
var COLS=[["p","présent"],["i","imparfait"],["f","futur"],["c","conditionnel"],["s","subjonctif présent"],["im","impératif"],["ps","passé simple"],["si","subjonctif imparfait"]];
var VOW=/^[aeiouyhâàéèêëîïôöûüœæ]/i;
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
  function pill(k,text,plain){ return set[k] ? '<span class="c '+set[k]+'">'+esc(text)+'</span>' : (plain||esc)(text); }
  function bold(t){ return '<b>'+esc(t)+'</b>'; }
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
      h+='<td>'+pill(k+":"+idx,cell(d,c,f))+'</td>';
    }
    h+='</tr>';
  });
  h+='</tbody></table><div class="pp">';
  if(d.ppr) h+='<span>participe présent: '+pill("ppr:0",d.ppr,bold)+'</span>';
  if(d.ppa) h+='<span>participe passé: '+pill("ppa:0",d.ppa,bold)+'</span>';
  h+=sayBtn([d.ppr,d.ppa].filter(Boolean).join(", ")+".");
  return h+'</div>';
}
function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
var rows=[].slice.call(document.querySelectorAll("tr.row")), secs=[].slice.call(document.querySelectorAll("section.fam"));
var mode="freq";
function apply(){
  var q=document.getElementById("q").value.trim().toLowerCase(), nf=0, nv=0;
  document.body.className= mode==="freq" && !q ? "freq" : "";
  rows.forEach(function(r){
    var show= q ? r.getAttribute("data-q").indexOf(q)>-1 : (mode==="all" || r.classList.contains("anyf"));
    r.style.display= show ? "" : "none"; r.nextElementSibling.style.display= show ? "" : "none";
    r.setAttribute("data-nv", show ? ((q || mode==="all") ? r.querySelectorAll(".mem a").length+1 : r.querySelectorAll(".mem a.f1").length+(r.querySelector("a.root.f1")?1:0)) : 0);
    if(show){ nf++; nv+= +r.getAttribute("data-nv"); }
  });
  // every group shows the numbers of what is visible in it now
  secs.forEach(function(s){
    var vis=[].filter.call(s.querySelectorAll("tr.row"),function(r){return r.style.display!=="none";});
    s.style.display= vis.length ? "" : "none";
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
<p class="sub">Для каждого глагола показаны только ключевые формы, остальное строится по общим правилам. <span class="c l">Красным</span> выделено то, что по правилам не получается и его нужно запомнить, <span class="c d">зелёным</span> — формы, которые выводятся по правилу. Нажмите на строку или на глагол — откроется полное спряжение с теми же цветами.</p>
<div class="how"><b>Что не показано, потому что выводится:</b>
<ul>
<li><b>nous</b> — если это форма je, у которой окончание заменено на -ons (je rends → nous rendons), или инфинитив без -er/-ir/-re/-oir + -ons (partir → partons, tenir → tenons);</li>
<li><b>ils</b> — если это форма nous с -ent вместо -ons (nous rendons → ils rendent);</li>
<li><b>futur</b> — если совпадает с инфинитивом (rendre → je rendrai; partir → je partirai);</li>
<li>imparfait, conditionnel, subjonctif, impératif, participe présent, tu, il, vous — по общим правилам; в строке они появляются, только если от правила отступают.</li>
</ul></div>
<div class="bar"><div class="seg"><button data-m="freq" class="on">Самые частотные (~${FREQ_N})</button><button data-m="all">Все (${names.length})</button></div>
<input id="q" placeholder="Поиск: глагол или перевод (например, comprendre, понимать)"><span id="cnt"></span></div>
${groupsHTML}
<p class="empty" id="empty">Ничего не найдено.</p>
</div>
<script>${pageJS}</script></body></html>`;

const out = path.join(__dirname, "fr_irregular_verbs_stems.html");
fs.writeFileSync(out, html, "utf8");
console.log("written", out, (html.length / 1024).toFixed(0) + " KB", "frequent set:", freqSet.size);
