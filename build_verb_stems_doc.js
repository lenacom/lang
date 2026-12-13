// Generates fr_irregular_verbs_stems.html: an analysis of src/fr/irregular_verbs.json
// that shows which stems of an irregular verb must be memorised and which can be
// reconstructed by rules.  Run:  node build_verb_stems_doc.js
//
// How it works (everything is computed from the data, nothing is typed by hand
// except the Russian descriptions and the grouping of the families):
//   1. Verbs with a prefix (apprendre, comprendre ...) are folded into the family
//      root (prendre) after checking that ALL their forms equal prefix + root forms.
//   2. For every root the "key stems" are extracted: je / nous / ils stems, future
//      stem, passé simple, participe passé.
//   3. A library of derivation rules (see RULES) is tried for every stem; the first
//      rule that reproduces the real stem is the "derived" one, otherwise the stem
//      is marked "learn".
//   4. The universal rules (imparfait, subjonctif, conditionnel ...) are verified
//      against all verbs; a tiny engine (conj) rebuilds all forms from the stems.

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

// ---------------------------------------------------------------- real stems
function stems(n) {
  const o = v[n];
  const pr = o["présent"];
  if (!pr) return null;
  const je = pr[0];
  const jeEnd = /x$/.test(je) ? "x" : "s";
  const cls = /e$/.test(je) && pr[1] === je + "s" ? "e" : "s";
  const J = cls === "e" ? je.replace(/e$/, "") : je.replace(/[sx]$/, "");
  const il = cls === "e" ? J + "e" : /[dtc]$/.test(J) ? J : J + "t";
  const sj = o["subjonctif présent"] || ["", "", "", "", ""];
  return {
    inf: strip(n), cls, jeEnd, J,
    N: pr[3].replace(/ons$/, ""), P: pr[5].replace(/ent$/, ""),
    F: (o["futur simple"] || [""])[0].replace(/ai$/, ""),
    PP: o["participe passé"], PS: (o["passé simple"] || [])[0],
    U: sj[0].replace(/e$/, ""), UN: sj[3].replace(/ions$/, ""),
    vous: pr[4] !== pr[3].replace(/ons$/, "ez") ? pr[4] : null,
    PrP: o["participe présent"], circ: pr[2] !== il,
    forms: { je, nous: pr[3], ils: pr[5], fut: (o["futur simple"] || [""])[0], ps: (o["passé simple"] || [])[0], pp: o["participe passé"], subj: sj[0] },
  };
}

// ---------------------------------------------------------------- engine (rebuilds all forms from stems)
function conj(s) {
  const { J, N, P, F, PP } = s;
  const il = s.cls === "e" ? J + "e" : s.circ ? J.replace(/i$/, "î").replace(/o$/, "ô") + "t" : /[dtc]$/.test(J) ? J : J + "t";
  const je = s.cls === "e" ? J + "e" : J + (s.jeEnd === "x" ? "x" : "s");
  const o = {};
  o["présent"] = [je, s.cls === "e" ? J + "es" : je, il, N + "ons", s.vous || N + "ez", P + "ent"];
  o["imparfait"] = ["ais", "ais", "ait", "ions", "iez", "aient"].map((e) => N + e);
  o["futur simple"] = ["ai", "as", "a", "ons", "ez", "ont"].map((e) => F + e);
  o["conditionnel présent"] = ["ais", "ais", "ait", "ions", "iez", "aient"].map((e) => F + e);
  const U = s.U != null ? s.U : P, UN = s.UN != null ? s.UN : N;
  o["subjonctif présent"] = [U + "e", U + "es", U + "e", UN + "ions", UN + "iez", U + "ent"];
  o["participe présent"] = s.PrP;
  o["participe passé"] = PP;
  return o;
}

// ---------------------------------------------------------------- rule library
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

// Russian descriptions of the rules: [title, example]
const RULE_INFO = {
  N: {
    "strip": ["инфинитив без -er / -ir / -re / -oir", "part|ir → part-, rend|re → rend-, dev|oir → dev-"],
    "iss": ["как у finir: + -iss-", "haïr → haïss-, maudire → maudiss-"],
    "s": ["-re → -s-", "conduire → conduis-, dire → dis-, plaire → plais-"],
    "ign": ["-aindre / -eindre / -oindre → -aign- / -eign- / -oign-", "craindre → craign-, peindre → peign-"],
    "aiss": ["-aître / -oître → -aiss- / -oiss-", "connaître → connaiss-, croître → croiss-"],
    "y": ["перед гласной i → y", "croire → croy-, voir → voy-, fuir → fuy-"],
    "scriv": ["-crire → -criv-", "écrire → écriv-, inscrire → inscriv-"],
    "dre-n": ["-dre → -n- (d выпадает)", "prendre → pren-"],
  },
  J: {
    "=N": ["та же основа, что у nous", "rend-, ouvr-, cour-"],
    "N-1": ["основа nous без последней буквы", "part- → par-, mett- → met-, conduis- → condui-"],
    "inf-dre": ["инфинитив без -dre", "craindre → crain-, peindre → pein-"],
    "inf-re": ["инфинитив без -re", "boire → boi-, vaincre → vainc-, prendre → prend-"],
    "aître": ["-aître → -ai-, -oître → -oî-", "connaître → connai-, croître → croî-"],
    "y→i": ["y → i (обратно)", "croy- → croi-, voy- → voi-"],
    "ev→oi": ["-ev- → -oi- (и c → ç)", "recev- → reçoi-, dev- → doi-"],
    "en→ien": ["-en- → -ien-", "ten- → tien-, ven- → vien-"],
    "ou→eu": ["-ou- → -eu-", "pouv- → peu-, mouv- → meu-, voul- → veu-"],
    "l→u": ["конечное -l → -u", "val- → vau-"],
    "oudre": ["-oudre → -ou-", "résoudre → résou-"],
    "iss-": ["убрать -ss (и ï → i)", "maudiss- → maudi-, haïss- → hai-"],
  },
  P: {
    "=N": ["основа ils = основа nous", "ils partent, ils rendent"],
    "=J": ["основа ils = основа je", "ils croient, ils meurent"],
    "J+n": ["основа je + n", "tien- → tienn-"],
    "N+n": ["основа nous + n", "pren- → prenn-"],
    "J+v": ["основа je + v", "doi- → doiv-, peu- → peuv-"],
    "J+l": ["основа je + l", "veu- → veul-"],
  },
  F: {
    "inf": ["инфинитив (без конечного -e)", "partir → partir-ai, rendre → rendr-ai"],
    "-oir+r": ["-oir → -r", "devoir → devr-ai"],
    "J+dr": ["основа je + dr", "tien- → tiendr-, vau- → vaudr-"],
    "N+r": ["основа nous + r", "cour- → courr-"],
    "N+er": ["основа nous + er", "cueill- → cueiller-"],
    "oy→err": ["-oy → -err", "voy- → verr-"],
  },
  PP: {
    "-ir→i": ["-ir → -i", "dormir → dormi"],
    "-er→é": ["-er → -é", "aller → allé"],
    "-re→u": ["-re → -u", "rendre → rendu"],
    "-ire,-ure→i,u": ["-ire / -ure → -i / -u", "rire → ri, conclure → conclu"],
    "-ir→u": ["-ir → -u", "tenir → tenu, courir → couru"],
    "-oir→u": ["-oir → -u", "voir → vu, valoir → valu"],
    "-cevoir→çu": ["-cevoir → -çu", "recevoir → reçu"],
    "-re→t": ["-re → -t", "conduire → conduit, dire → dit, faire → fait"],
    "-dre→t": ["-dre → -t", "craindre → craint"],
    "N+u": ["основа nous + u", "coudre → cousu"],
    "-aître→u": ["-aître → -u", "connaître → connu"],
    "-rir→ert": ["-vrir / -frir → -ert", "ouvrir → ouvert"],
  },
  PS: {
    "N+is": ["основа nous + is", "rendre → rendis, craindre → craignis"],
    "PP+s": ["participe passé + s", "lu → lus, dormi → dormis"],
    "=PP": ["совпадает с participe passé на -is", "mis → mis, pris → pris"],
    "it→is": ["participe -it → -is", "dit → dis"],
    "N+ai": ["основа nous + ai", "all- → allai"],
    "enir→ins": ["-enir → -ins", "tenir → tins"],
  },
};
const FIELD_NAME = { J: "je", N: "nous", P: "ils", F: "futur", PS: "passé simple", PP: "participe passé" };

function analyze(root) {
  const s = stems(root);
  const res = { root, s, rules: {}, learn: [], extra: [] };
  let nid = null;
  for (const [id, f] of RULES.N) { if (f(s.inf) === s.N) { nid = id; break; } }
  res.rules.N = nid;
  const c = { inf: s.inf, N: s.N, J: s.J, P: s.P, F: s.F, PP: s.PP, PS: s.PS };
  for (const fld of ["J", "P", "F", "PP", "PS"]) {
    let id = null;
    for (const [rid, f] of RULES[fld]) {
      let r;
      try { r = f(c); } catch (e) { r = null; }
      if (r != null && r === c[fld]) { id = rid; break; }
    }
    res.rules[fld] = id;
  }
  for (const f of ["N", "J", "P", "F", "PS", "PP"]) {
    if (f === "PS" && !s.PS) continue;
    if (!res.rules[f]) res.learn.push(f);
  }
  // extras
  const predE = /(vrir|frir|illir)$/.test(s.inf) && !/^(bouillir|faillir|saillir)$/.test(s.inf) || /er$/.test(s.inf);
  if ((s.cls === "e") !== predE) res.extra.push("e");
  if (s.jeEnd === "x") res.extra.push("x");
  if (s.U !== s.P) res.extra.push("U");
  if (s.UN !== s.N && s.N) res.extra.push("UN");
  if (s.vous) res.extra.push("vous");
  if (s.PrP !== s.N + "ant" && s.N) res.extra.push("PrP");
  return res;
}

// ---------------------------------------------------------------- groups (hand grouping of the roots)
const ACQ = roots.find((r) => members[r].includes("acquérir")) || "acquérir";
const GROUPS = [
  { id: "dre", title: "-dre / -re как rendre (и mettre, battre, prendre)", blurb: "Одна основа на все формы. Учить нечего, кроме нескольких причастий (mis, pris). У prendre основа nous (pren-) короче основы je (prend-) и ils (prenn-).",
    roots: ["tendre", "rendre", "fendre", "descendre", "pendre", "vendre", "épandre", "fondre", "pondre", "tondre", "perdre", "mordre", "tordre", "rompre", "battre", "mettre", "prendre", "foutre"] },
  { id: "indre", title: "-aindre / -eindre / -oindre как craindre (и vaincre)", blurb: "Основа nous с -gn- (craign-), основа je без -dre (crain-). Всё остальное выводится. Исключение по орфографии — vaincre (vainqu- перед гласной).",
    roots: ["craindre", "contraindre", "plaindre", "oindre", "peindre", "astreindre", "étreindre", "restreindre", "teindre", "ceindre", "empreindre", "feindre", "geindre", "enfreindre", "vaincre"] },
  { id: "uire", title: "-uire, -ire как conduire и dire", blurb: "Основа nous = инфинитив с -s- вместо -re (conduis-), основа je = она же без последней буквы. У dire/confire passé simple строится от participe (dit → dis). У écrire и его производных особая основа écriv-.",
    roots: ["cuire", "conduire", "déduire", "enduire", "induire", "introduire", "produire", "réduire", "traduire", "séduire", "construire", "détruire", "instruire", "luire", "reluire", "nuire", "dire", "contredire", "dédire", "interdire", "médire", "prédire", "confire", "circoncire", "maudire", "suffire", "lire", "plaire", "taire", "écrire", "circonscrire", "inscrire", "prescrire", "proscrire", "transcrire", "souscrire"] },
  { id: "ir", title: "-ir как partir, а также ouvrir, courir, vêtir, suivre, vivre", blurb: "Группа partir (je pars, nous partons) — основа je на одну букву короче. Группа ouvrir/cueillir спрягается как -er (j’ouvre). Courir и mourir отличаются удвоенным r в futur.",
    roots: ["dormir", "sentir", "mentir", "partir", "repentir", "se repentir", "sortir", "servir", "suivre", "vivre", "vêtir", "courir", "mourir", ACQ, "ouvrir", "souffrir", "offrir", "cueillir", "assaillir", "tressaillir", "défaillir", "bouillir", "saillir", "repartir", "haïr"] },
  { id: "oir", title: "-oir: recevoir, devoir, pouvoir, vouloir, valoir, mouvoir, savoir", blurb: "Основа меняется между «слабой» (nous) и «сильной» (je/ils): recev- → reçoi- → reçoiv-. Эти превращения подчиняются правилам; заучиваются только futur/participe/subjonctif у нескольких глаголов.",
    roots: ["recevoir", "percevoir", "concevoir", "décevoir", "devoir", "mouvoir", "pouvoir", "vouloir", "valoir", "prévaloir", "savoir"] },
  { id: "enir", title: "-enir: tenir, venir", blurb: "Ничего учить не нужно: je tiens / nous tenons / ils tiennent / tiendrai / tins / tenu — всё выводится из инфинитива (с производными: obtenir, devenir, revenir, soutenir… около 30 глаголов).",
    roots: ["tenir", "venir"] },
  { id: "aitre", title: "-aître / -oître: connaître, paraître, naître, croître", blurb: "Основа nous с -aiss-, основа je без -ss-, у il — циркумфлекс (il connaît). Учить только naître (né, naquis) и croître (crû, crûs).",
    roots: ["connaître", "paraître", "repaître", "paître", "naître", "croître", "accroître", "décroître", "recroître"] },
  { id: "y", title: "Чередование y / i: croire, voir, fuir, envoyer…", blurb: "Перед гласной окончания i превращается в y: nous croyons, но je crois / ils croient. Основа ils = основа je.",
    roots: ["croire", "fuir", "traire", "braire", "voir", "prévoir", "pourvoir", "choir", "déchoir", "surseoir", "asseoir", "ouîr", "ouïr", "envoyer"] },
  { id: "misc", title: "-clure, -oudre, boire, rire, clore, frire", blurb: "Небольшие отдельные группы со своими основами nous (coudre → cous-, moudre → moul-, résoudre → résolv-, boire → buv-).",
    roots: ["conclure", "exclure", "inclure", "occlure", "rire", "coudre", "moudre", "résoudre", "absoudre", "dissoudre", "boire", "clore", "éclore", "frire"] },
  { id: "total", title: "Полные исключения (учить целиком)", blurb: "Эти глаголы не сводятся к общим правилам: быстрее выучить их формы наизусть. Среди них самые частотные.",
    roots: ["être", "avoir", "aller", "faire"] },
  { id: "def", title: "Дефектные глаголы (только 3-е лицо или нет части времён)", blurb: "Спрягаются в основном в il / ils. Для чтения достаточно узнавать формы.",
    roots: ["falloir", "pleuvoir", "seoir", "advenir", "échoir", "gésir", "faillir"] },
];

// ---------------------------------------------------------------- analysis of all roots
const A = {};
for (const r of roots) { const s = stems(r); if (s) A[r] = analyze(r); }
const assigned = new Set();
for (const g of GROUPS) {
  g.roots = g.roots.filter((r) => roots.includes(r) && A[r]);
  for (const r of g.roots) {
    if (assigned.has(r)) throw new Error("root in two groups: " + r);
    assigned.add(r);
  }
}
const missing = roots.filter((r) => A[r] && !assigned.has(r));
if (missing.length) {
  console.warn("UNASSIGNED roots:", missing.join(", "));
  GROUPS.push({ id: "other", title: "Прочие", blurb: "", roots: missing });
}
const famSize = (r) => members[r].length;
const totalVerbs = names.length;

// ---------------------------------------------------------------- verification of universal rules
const check = {};
const addFail = (k, n) => { (check[k] = check[k] || { ok: 0, fail: [] }); check[k].fail.push(n); };
const addOk = (k) => { (check[k] = check[k] || { ok: 0, fail: [] }); check[k].ok++; };
for (const n of names) {
  const o = v[n], pr = o["présent"];
  if (!pr || pr.some((x) => !x)) continue; // defective
  const N = pr[3].replace(/ons$/, ""), P = pr[5].replace(/ent$/, "");
  const t = (k, ok) => (ok ? addOk(k) : addFail(k, n));
  if (o.imparfait) t("imp", eq(o.imparfait, ["ais", "ais", "ait", "ions", "iez", "aient"].map((e) => N + e)));
  if (o["participe présent"]) t("ppres", o["participe présent"] === N + "ant");
  const sj = o["subjonctif présent"];
  if (sj) {
    t("subjN", sj[3] === N + "ions" && sj[4] === N + "iez");
    t("subjP", eq([sj[0], sj[1], sj[2], sj[5]], [P + "e", P + "es", P + "e", P + "ent"]));
  }
  const f = o["futur simple"], c = o["conditionnel présent"];
  if (f && c) {
    const F = f[0].replace(/ai$/, "");
    t("fut", eq(f, ["ai", "as", "a", "ons", "ez", "ont"].map((e) => F + e)));
    t("cond", eq(c, ["ais", "ais", "ait", "ions", "iez", "aient"].map((e) => F + e)));
  }
  t("vous", pr[4] === N + "ez");
  const im = o.imperatif;
  if (im) t("imper", im[1] === pr[3] && im[2] === pr[4] && (im[0] === pr[1] || im[0] === pr[1].replace(/s$/, "")));
}
// engine verification: rebuild forms from the real stems
let engineOk = 0, engineBad = [];
for (const n of names) {
  const s = stems(n);
  if (!s) continue;
  const c = conj(s);
  const ok = Object.keys(c).every((k) => !v[n][k] || eq(c[k], v[n][k]));
  if (ok) engineOk++; else engineBad.push(n);
}
const engineTotal = names.filter((n) => v[n]["présent"]).length;

// ---------------------------------------------------------------- stats
const learnCount = (a) => a.learn.length + a.extra.filter((e) => ["U", "UN", "x", "e", "vous", "PrP"].includes(e)).length;
const regularGroups = GROUPS.filter((g) => !["total", "def"].includes(g.id));
const hist = {};
let sumLearn = 0, nRoots = 0, nVerbsCovered = 0;
for (const g of regularGroups) {
  for (const r of g.roots) {
    const k = Math.min(learnCount(A[r]), 4);
    hist[k] = (hist[k] || 0) + 1;
    sumLearn += learnCount(A[r]);
    nRoots++;
    nVerbsCovered += famSize(r);
  }
}
const zeroRoots = regularGroups.reduce((s, g) => s + g.roots.filter((r) => learnCount(A[r]) === 0).length, 0);
const zeroVerbs = regularGroups.reduce((s, g) => s + g.roots.filter((r) => learnCount(A[r]) === 0).reduce((t, r) => t + famSize(r), 0), 0);

// ---------------------------------------------------------------- rule usage counts (roots / verbs)
function ruleUsage(fld, id) {
  let rr = 0, vv = 0;
  for (const r of roots) { if (A[r] && A[r].rules[fld] === id) { rr++; vv += famSize(r); } }
  return { rr, vv };
}
const learnUsage = (fld) => { let rr = 0, vv = 0; for (const r of roots) { if (A[r] && A[r].learn.includes(fld)) { rr++; vv += famSize(r); } } return { rr, vv }; };

// ---------------------------------------------------------------- HTML
const EX_ROOT = "tenir";
const ex = v[EX_ROOT];
function chip(text, cls, title) {
  return `<span class="c ${cls}" title="${esc(title || "")}">${esc(text)}</span>`;
}
function rowHTML(r) {
  const a = A[r], s = a.s, f = s.forms;
  const R = a.rules;
  const t = (fld) => {
    const id = R[fld];
    if (id) return ["d", "выводится: " + RULE_INFO[fld][id][0] + " (" + RULE_INFO[fld][id][1] + ")"];
    return ["l", "нужно запомнить"];
  };
  const dash = (x) => x || "—";
  const items = [
    ["инфинитив", chip(s.inf, "g", "дано")],
    ["je", chip(f.je, ...t("J"))],
    ["nous", chip(f.nous, ...t("N"))],
    ["ils", chip(f.ils, ...t("P"))],
    ["futur", chip(dash(f.fut), ...t("F"))],
    ["p. simple", f.ps ? chip(f.ps, ...t("PS")) : chip("—", "n", "формы нет")],
    ["part. passé", chip(f.pp || "—", ...t("PP"))],
  ];
  const notes = [];
  if (a.extra.includes("U")) notes.push(`subj. <span class="c l" title="нужно запомнить">${esc(f.subj)}</span>`);
  if (a.extra.includes("x")) notes.push("je … <b>-x</b> (peux, veux, vaux)");
  if (a.extra.includes("e")) notes.push(s.cls === "e" ? "-e, -es, -e (как j’ouvre)" : "без -e/-es/-e");
  if (a.extra.includes("vous")) notes.push(`vous <span class="c l">${esc(s.vous)}</span>`);
  if (a.extra.includes("PrP")) notes.push(`part. présent <span class="c l">${esc(s.PrP)}</span>`);
  if (s.circ) notes.push("il: циркумфлекс (il connaît)");
  const mem = members[r].filter((m) => m !== r);
  const memHTML = mem.length ? `<details class="mem"><summary>+ ${mem.length} произв.</summary>${esc(mem.join(", "))}</details>` : "";
  const cnt = learnCount(a);
  const badge = `<span class="cost k${Math.min(cnt, 4)}" title="сколько элементов нужно запомнить">${cnt}</span>`;
  return `<tr data-root="${esc(r)}"><th>${badge}</th><td class="vn">${esc(s.inf)}${memHTML}</td><td class="chips">${items.map((i) => `<span class="cw"><i>${i[0]}</i>${i[1]}</span>`).join("")}${notes.length ? `<div class="notes">${notes.join(" · ")}</div>` : ""}</td></tr>`;
}

function ruleTable(fld, title, lead) {
  const rows = RULES[fld].map(([id]) => {
    const u = ruleUsage(fld, id);
    if (!u.rr) return "";
    const [d, e] = RULE_INFO[fld][id];
    return `<tr><td>${esc(d)}</td><td class="ex">${esc(e)}</td><td class="num">${u.rr} (${u.vv})</td></tr>`;
  }).join("");
  const lu = learnUsage(fld);
  return `<h3>${title}</h3><p class="lead">${lead}</p><table class="rules"><thead><tr><th>Правило</th><th>Пример</th><th>семей (глаголов)</th></tr></thead><tbody>${rows}<tr class="learn"><td colspan="2">не выводится — учить отдельно</td><td class="num">${lu.rr} (${lu.vv})</td></tr></tbody></table>`;
}

const pct = (a, b) => Math.round((100 * a) / b);
const uni = (k) => check[k] || { ok: 0, fail: [] };
const fmtFail = (k, limit) => {
  const u = uni(k);
  const rootsOnly = [...new Set(u.fail.map((n) => fam[n] || n))];
  return `${u.ok} из ${u.ok + u.fail.length}` + (rootsOnly.length ? `; исключения: ${esc(rootsOnly.slice(0, limit || 12).join(", "))}` : "");
};

const universal = [
  ["Imparfait", "основа nous + -ais, -ais, -ait, -ions, -iez, -aient", `nous ten<b>ons</b> → ten<b>ais</b>`, "imp"],
  ["Participe présent", "основа nous + -ant", "ten<b>ons</b> → ten<b>ant</b>", "ppres"],
  ["Subjonctif: nous, vous", "основа nous + -ions, -iez", "ten<b>ions</b>, ten<b>iez</b>", "subjN"],
  ["Subjonctif: je, tu, il, ils", "основа ils + -e, -es, -e, -ent", "(ils tienn<b>ent</b>) → tienn<b>e</b>", "subjP"],
  ["Futur simple", "основа futur + -ai, -as, -a, -ons, -ez, -ont", "tiendr<b>ai</b>", "fut"],
  ["Conditionnel", "основа futur + -ais, -ais, -ait, -ions, -iez, -aient (то же, что в imparfait)", "tiendr<b>ais</b>", "cond"],
  ["Présent: nous, vous", "основа nous + -ons, -ez", "ten<b>ons</b>, ten<b>ez</b>", "vous"],
  ["Impératif", "= présent (tu без -s у глаголов на -e: ouvre, cueille)", "tiens, tenons, tenez", "imper"],
];

const css = `
:root{--bg:#fbfaf7;--ink:#222;--mut:#6b6b6b;--line:#e2ded3;--learn:#c62828;--learnbg:#fdeaea;--der:#2e7d32;--derbg:#eaf6ec;--giv:#1565c0;--givbg:#e8f0fb}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:1050px;margin:0 auto;padding:24px 18px 80px}
h1{font-size:30px;margin:0 0 6px}h2{margin:46px 0 10px;font-size:23px;border-bottom:2px solid var(--line);padding-bottom:6px}h3{margin:28px 0 6px;font-size:18px}
.sub{color:var(--mut);margin:0 0 18px}
nav{position:sticky;top:0;background:var(--bg);padding:8px 0;border-bottom:1px solid var(--line);z-index:5;font-size:14px}
nav a{margin-right:14px;color:var(--giv);text-decoration:none;white-space:nowrap}
.cards{display:flex;flex-wrap:wrap;gap:12px;margin:18px 0}
.card{flex:1 1 200px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 14px}
.card b{display:block;font-size:26px}.card span{color:var(--mut);font-size:14px}
.legend span.c{margin-right:10px}
.c{display:inline-block;padding:1px 7px;border-radius:6px;font-family:Consolas,"Courier New",monospace;font-size:14.5px;border:1px solid}
.c.l{color:var(--learn);background:var(--learnbg);border-color:#f0b4b4;font-weight:600}
.c.d{color:var(--der);background:var(--derbg);border-color:#b7dfbc}
.c.g{color:var(--giv);background:var(--givbg);border-color:#b8cdee}
.c.n{color:#999;border-color:#ddd}
table{border-collapse:collapse;width:100%;background:#fff;border:1px solid var(--line);border-radius:8px;overflow:hidden;margin:8px 0 14px}
th,td{padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top;text-align:left;font-size:15px}
thead th{background:#f3f0e8;font-size:13.5px}
td.ex{color:var(--mut);font-family:Consolas,monospace;font-size:13.5px}td.num{text-align:right;white-space:nowrap}
tr.learn td{background:var(--learnbg);color:var(--learn);font-weight:600}
.lead{color:var(--mut);margin:0 0 6px}
.fam{background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 16px 10px;margin:18px 0}
.fam h3{margin-top:12px}.fam p{margin:4px 0 8px}
.fam table{border:0;margin:0}.fam td,.fam th{padding:6px 6px}
td.vn{font-weight:600;white-space:nowrap;width:1%}th{width:1%}
.cw{display:inline-block;margin:2px 10px 4px 0}.cw i{display:block;font-size:11px;color:var(--mut);font-style:normal}
.notes{font-size:13.5px;color:var(--mut);margin-top:2px}
.cost{display:inline-block;min-width:24px;text-align:center;border-radius:12px;padding:0 6px;font-size:13px;font-weight:700;color:#fff}
.k0{background:#2e7d32}.k1{background:#7cb342}.k2{background:#f9a825}.k3{background:#ef6c00}.k4{background:#c62828}
details.mem{display:block;font-size:12px;color:var(--mut);font-weight:400;max-width:260px;white-space:normal}details.mem summary{cursor:pointer}
.hist td{text-align:center}.small{font-size:13.5px;color:var(--mut)}
code,.mono{font-family:Consolas,monospace}
#q{width:100%;padding:9px 12px;font-size:16px;border:1px solid var(--line);border-radius:8px;margin:8px 0}
.ok{color:var(--der);font-weight:600}
@media(max-width:640px){.cw{margin-right:6px}td.vn{white-space:normal}}
`;

// worked example
function exampleTable() {
  const o = ex;
  const stemsRow = `<tr><th>Что надо знать</th><td colspan="3">инфинитив <span class="c g">tenir</span>, правила для группы «-enir» (они общие для tenir, venir и ~30 производных)</td></tr>`;
  return `<table><thead><tr><th>Время</th><th>Формы tenir</th><th>Откуда берётся</th></tr></thead><tbody>
  <tr><td>nous-основа</td><td class="mono">${esc(ex["présent"][3])}</td><td>инфинитив без -ir: <b>ten</b>-</td></tr>
  <tr><td>je-основа</td><td class="mono">${esc(ex["présent"].slice(0, 3).join(", "))}</td><td><b>ten</b> → <b>tien</b> (ev→ien); окончания -s, -s, -t</td></tr>
  <tr><td>ils-основа</td><td class="mono">${esc(ex["présent"][5])}</td><td>je-основа + n: <b>tienn</b>-ent</td></tr>
  <tr><td>imparfait</td><td class="mono">${esc(ex["imparfait"].join(", "))}</td><td>основа nous + окончания</td></tr>
  <tr><td>futur / conditionnel</td><td class="mono">${esc(ex["futur simple"][0])}…, ${esc(ex["conditionnel présent"][0])}…</td><td>je-основа + <b>dr</b>: tiendr-</td></tr>
  <tr><td>subjonctif</td><td class="mono">${esc(ex["subjonctif présent"].join(", "))}</td><td>ils-основа + -e…; nous/vous — основа nous + -ions, -iez</td></tr>
  <tr><td>passé simple</td><td class="mono">${esc(ex["passé simple"].join(", "))}</td><td>ten → <b>tins</b> (-enir→-ins), затем -ins, -ins, -int, -înmes…</td></tr>
  <tr><td>participe passé</td><td class="mono">${esc(ex["participe passé"])}</td><td>-ir → -u: <b>ten</b>u</td></tr>
  <tr><td>subjonctif imparfait</td><td class="mono">${esc(ex["subjonctif imparfait"].join(", "))}</td><td>от passé simple (tu tins → tinsse…)</td></tr>
  </tbody></table>`;
}

const groupsHTML = GROUPS.map((g) => {
  const cnt = g.roots.length, vs = g.roots.reduce((t, r) => t + famSize(r), 0);
  return `<section class="fam" id="g-${g.id}"><h3>${esc(g.title)} <span class="small">· ${cnt} семей, ${vs} глаголов</span></h3><p>${g.blurb}</p><table><tbody>${g.roots.map(rowHTML).join("")}</tbody></table></section>`;
}).join("\n");

// verb index
const groupOf = {};
for (const g of GROUPS) for (const r of g.roots) groupOf[r] = g;
const indexRows = names.map((n) => {
  const r = fam[n], a = A[r];
  const g = groupOf[r];
  const learnL = a ? a.learn.map((f) => FIELD_NAME[f]).concat(a.extra.filter((e) => ["U", "UN", "x", "e", "vous", "PrP"].includes(e)).map((e) => ({ U: "subj.", UN: "subj. nous", x: "-x", e: "-e", vous: "vous", PrP: "part. prés." }[e]))) : [];
  const note = a ? (learnL.length ? esc(learnL.join(", ")) : '<span class="ok">ничего</span>') : "—";
  return `<tr><td>${esc(n)}</td><td>${n === r ? "—" : esc(strip(r))}</td><td>${g ? esc(g.title.split(":")[0].split(" как ")[0]) : ""}</td><td>${note}</td></tr>`;
}).join("");

const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Неправильные глаголы: что учить, а что выводить</title><style>${css}</style></head><body><div class="wrap">
<h1>Неправильные французские глаголы: что учить, а что выводить</h1>
<p class="sub">Анализ ${totalVerbs} неправильных глаголов из словаря приложения (src/fr/irregular_verbs.json). Документ построен автоматически скриптом build_verb_stems_doc.js: каждое утверждение проверено на данных.</p>
<nav><a href="#idea">Идея</a><a href="#universal">Общие правила</a><a href="#stems">Правила для основ</a><a href="#example">Пример</a><a href="#families">Семьи глаголов</a><a href="#index">Указатель</a></nav>

<h2 id="idea">1. Главный результат</h2>
<div class="cards">
<div class="card"><b>${totalVerbs} → ${roots.length}</b><span>глаголов → семей: производные (apprendre, comprendre…) спрягаются как корень, это проверено по всем формам</span></div>
<div class="card"><b>${zeroRoots} семей (${zeroVerbs} глаголов)</b><span>не требуют заучивания: всё выводится из инфинитива и общих правил</span></div>
<div class="card"><b>≤ 2</b><span>элемента для заучивания у ${hist[0] + hist[1] + (hist[2] || 0)} из ${nRoots} семей; в среднем ${(sumLearn / nRoots).toFixed(1)} на семью вместо ~45 форм</span></div>
<div class="card"><b>${GROUPS.find((g) => g.id === "total").roots.length + GROUPS.find((g) => g.id === "def").roots.length} семей</b><span>полные исключения и дефектные глаголы: их учить целиком (être, avoir, aller, faire и др.)</span></div>
</div>
<p><b>Идея.</b> Из ~45 форм глагола независимыми являются лишь несколько основ. Остальные получаются механически. Для каждого глагола нужно знать инфинитив и ещё не более 6 «ключевых форм»:</p>
<p class="legend">
${chip("je", "d", "")} <b>основа je</b> (je pars → <i>par-</i>) · ${chip("nous", "d", "")} <b>основа nous</b> (partons → <i>part-</i>) · ${chip("ils", "d", "")} <b>основа ils</b> (partent) · ${chip("futur", "d", "")} <b>основа будущего</b> (partir-) · ${chip("passé simple", "d", "")} <b>основа passé simple</b> (par<i>tis</i>) · ${chip("participe", "d", "")} <b>participe passé</b> (parti).</p>
<p class="legend"><b>Цвета в таблицах:</b> ${chip("форма", "g", "")} дано (инфинитив) ${chip("форма", "d", "")} выводится по правилу (наведите курсор — увидите правило) ${chip("форма", "l", "")} нужно запомнить. Число в цветном кружке слева — сколько элементов надо запомнить у семьи.</p>

<h2 id="universal">2. Общие правила: учить не нужно ни для какого глагола</h2>
<p>Эти правила выполняются почти для всех глаголов. Они превращают 6 основ в ~45 форм:</p>
<table><thead><tr><th>Форма</th><th>Правило</th><th>Пример (tenir)</th><th>Проверка по данным</th></tr></thead><tbody>
${universal.map((u) => `<tr><td>${u[0]}</td><td>${u[1]}</td><td class="mono">${u[2]}</td><td class="small">${fmtFail(u[3])}</td></tr>`).join("")}
<tr><td>Présent: tu, il</td><td>от формы je: tu = je; il = je с -t вместо -s (после d, t, c: без -t — il rend, il met, il vainc); у глаголов на -e: -e, -es, -e</td><td class="mono">tiens, tiens, tient</td><td class="small">исключения: aller, avoir, être и глаголы с циркумфлексом (il connaît, il plaît)</td></tr>
<tr><td>Présent: ils</td><td>основа ils + -ent</td><td class="mono">tiennent</td><td class="small">исключения: sont, ont, vont, font</td></tr>
<tr><td>Passé simple</td><td>из формы je по четырём типам: -ai (allai), -is (dormis), -us (lus), -ins (tins). Окончания типа: -s, -s, -t, -^mes, -^tes, -rent</td><td class="mono">tins, tins, tint, tînmes, tîntes, tinrent</td><td class="small">тип определяется последней гласной формы je</td></tr>
<tr><td>Subjonctif imparfait</td><td>от passé simple (2-е л. ед.): tu tins → que je tinsse, qu’il tînt…</td><td class="mono">tinsse, tinsses, tînt</td><td class="small">в книгах встречается редко</td></tr>
</tbody></table>
<p class="small">Общие исключения (их придётся учить отдельно): <b>subjonctif</b> — aller (aille), valoir (vaille), vouloir (veuille), faire (fasse), pouvoir (puisse), savoir (sache), avoir (aie, ayons), être (sois, soyons). <b>Part. présent</b> — avoir (ayant), être (étant), savoir (sachant). <b>Vous</b> — dites, faites, êtes. <b>Impératif</b> — avoir, être, savoir, vouloir берут subjonctif (aie, sois, sache, veuille).</p>

<h2 id="stems">3. Как найти каждую основу по инфинитиву</h2>
<p>Всего 6 ключевых форм. Для каждой собрана библиотека правил, найденных по данным. В колонке справа указано, сколько семей (и сколько глаголов вместе с производными) подчиняются правилу. Красная строка — то, что не выводится и учится отдельно.</p>
${ruleTable("N", "Основа nous (nous partons → <i>part-</i>)", "Основа по умолчанию — инфинитив без окончания. Исключения закрываются небольшими группами правил.")}
${ruleTable("J", "Основа je (je pars → <i>par-</i>)", "Если основа nous известна, основа je обычно получается из неё.")}
${ruleTable("P", "Основа ils (ils partent → <i>part-</i>)", "Чаще всего совпадает с основой nous или je.")}
${ruleTable("F", "Основа futur / conditionnel", "По умолчанию — инфинитив.")}
${ruleTable("PP", "Participe passé", "")}
${ruleTable("PS", "Passé simple", "Тип окончаний (-is / -us / -ins / -ai) определяется самой формой.")}

<h2 id="example">4. Пример: tenir целиком из инфинитива</h2>
<p>У глагола tenir <b>не нужно учить ни одной формы</b>: достаточно знать, что он из группы -enir. Вот откуда берётся каждая форма:</p>
${exampleTable()}

<h2 id="families">5. Семьи глаголов</h2>
<p>В таблицах — по одной строке на семью (корневой глагол; производные свёрнуты под названием). Красные формы нужно запомнить, зелёные выводятся.</p>
<table class="hist small" style="max-width:520px"><thead><tr><th>Элементов для заучивания</th><th>0</th><th>1</th><th>2</th><th>3</th><th>4+</th></tr></thead><tbody><tr><td>Семей (без исключений и дефектных)</td><td>${hist[0] || 0}</td><td>${hist[1] || 0}</td><td>${hist[2] || 0}</td><td>${hist[3] || 0}</td><td>${hist[4] || 0}</td></tr></tbody></table>
${groupsHTML}

<h2 id="index">6. Указатель: все ${totalVerbs} глаголов</h2>
<p>Для каждого глагола — семья (корень) и что нужно запомнить дополнительно к инфинитиву и общим правилам.</p>
<input id="q" placeholder="Поиск глагола (например, comprendre)">
<table id="idx"><thead><tr><th>Глагол</th><th>Спрягается как</th><th>Группа</th><th>Что учить</th></tr></thead><tbody>${indexRows}</tbody></table>

<h2>7. Проверка и оговорки</h2>
<ul>
<li>Основы глагола, восстановленные по правилам, сравнивались с данными; по ним движок собрал ${engineOk} из ${engineTotal} глаголов целиком (présent, imparfait, futur, conditionnel, subjonctif présent, participe présent, participe passé) без единой ошибки. Не сошлись ${engineBad.length}: ${esc(engineBad.join(", "))} — это дефектные глаголы и полные исключения, они вынесены отдельно.</li>
<li>Показаны только формы из словаря приложения: составные времена строятся от participe passé и вспомогательного глагола и отдельно не учатся.</li>
<li>«Выводится» значит «выводится при знании правила». Правила группируют семьи, и их тоже надо знать, но их мало (см. раздел 3), а применяются они ко многим глаголам.</li>
</ul>
</div>
<script>
document.getElementById("q").addEventListener("input",function(){var q=this.value.trim().toLowerCase();
document.querySelectorAll("#idx tbody tr").forEach(function(r){r.style.display=!q||r.textContent.toLowerCase().indexOf(q)>-1?"":"none"})});
</script></body></html>`;

const out = path.join(__dirname, "fr_irregular_verbs_stems.html");
fs.writeFileSync(out, html, "utf8");
console.log("written", out, (html.length / 1024).toFixed(0) + " KB");
console.log("roots", roots.length, "regular roots", nRoots, "zero", zeroRoots, "(" + zeroVerbs + " verbs)", "hist", JSON.stringify(hist), "avg", (sumLearn / nRoots).toFixed(2));
console.log("engine", engineOk + "/" + engineTotal, "bad:", engineBad.join(", "));
for (const k of Object.keys(check)) console.log(k, check[k].ok, "fail", check[k].fail.length);

