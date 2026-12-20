// The engine behind the "key forms" of the irregular verbs: for a verb of
// src/fr/irregular_verbs.json it finds the few forms that have to be memorised
// (the others are rebuilt by the general rules) and tells which of them follow a
// rule (green) and which do not (red). Used by build_verb_stems_doc.js (the
// learning page) and by build_fr_verbs.js (the key forms shown in the helper).
//
// createKeyForms(v) takes the whole dictionary (the contents of irregular_verbs.json).
"use strict";

function createKeyForms(v) {
const names = Object.keys(v);
const strip = (n) => n.replace(/^(se |s'|s’)/, "");
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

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

// ---------------------------------------------------------------- pronouns
const PERS = ["je", "tu", "il", "nous", "vous", "ils"];
const REFL = ["me", "te", "se", "nous", "vous", "se"];
const VOWEL = /^(?!ha[iï])[aeiouyhâàéèêëîïôöûüœæ]/i;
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
  // nous from "je": -ons added to the form of je; an -s after a vowel stays (je conduis ->
  // conduisons, je lis -> lisons), after a consonant it goes (je rends -> rendons); -x and -e go too
  if (!res.N) {
    const je = v[root]["présent"][0];
    const fromJe = /[aeiouyàâéèêëîïôùûü]s$/.test(je) ? je : je.replace(/[sxe]$/, "");
    if (fromJe === s.N) res.N = "je+ons";
  }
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

  // nous: always shown; green when a rule gives it (see ruleOf: "je + -ons" or one of the
  // infinitive rules), red when it has to be learned. Not for the verbs whose présent is
  // conjugated like the 1st group (j’ouvre, nous ouvrons): there only "je" is shown
  if (cls !== "e") push("p", 3, lab(3, pr[3], refl), ["p:3"]);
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
  // (je rendis = nous rendons with -ons -> -is: not shown, the page states the rule)
  if (ps && ps[0]) {
    if (ps[0] === pr[3].replace(/ons$/, "is")) stat.hidden.push("passé simple");
    else push("ps", 0, lab(0, ps[0], refl), ["ps:0"]);
  }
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

return { names, strip, eq, fam, members, roots, isRefl, lab, isDefective, analyze, ruleOf, PERS, TENSE_LABEL, ORDER };
}

// the verbs whose compound tenses are made with être (je suis venu). All reflexive verbs
// (se souvenir, s’enfuir ...) do, the others are listed: the dictionary has no auxiliary.
// Only the verbs for which être is the normal auxiliary; the ones with either (apparaître,
// choir, déchoir, échoir, accourir, passer) are not in it. The first line is the irregular
// verbs, the second the regular ones (arriver, entrer, rester, tomber ...)
const ETRE_VERBS = new Set([
  "aller", "venir", "advenir", "devenir", "redevenir", "revenir", "parvenir", "provenir",
  "survenir", "intervenir", "obvenir", "mourir", "naître", "renaître", "partir", "repartir",
  "sortir", "ressortir", "éclore", "descendre", "redescendre",
  "arriver", "entrer", "rentrer", "rester", "demeurer", "tomber", "retomber", "monter",
  "remonter", "retourner", "décéder",
]);
const usesEtre = (name) => /^(se |s'|s’)/.test(name) || ETRE_VERBS.has(name);

// the verbs that are not reduced to key forms: nothing short is shown for them, only the whole conjugation
const FULL_CONJUGATION_ROOTS = ["être", "avoir", "aller", "faire"];

// The key forms of the irregular verbs for the helper panel: the few forms of a
// verb that have to be memorised, [tense, form with its pronoun, 1 = learn by
// heart (red) | 0 = follows a rule (green)]. They are the ones of the learning
// page (build_verb_stems_doc.js, the same engine): a verb with a prefix
// (apprendre) gets the forms of the root of its family (prendre), taken from
// its own data. The verbs that are better learnt whole (être, avoir, aller,
// faire and their prefixed verbs) have none.
function keyFormsTable(irregularVerbs) {
  const kf = createKeyForms(irregularVerbs);
  const full = new Set(FULL_CONJUGATION_ROOTS);
  const TENSE_KEY = {
    p: "présent",
    i: "imparfait",
    f: "futur simple",
    c: "conditionnel présent",
    s: "subjonctif présent",
    si: "subjonctif imparfait",
    im: "imperatif",
    ps: "passé simple",
  };
  const table = {};
  for (const name of kf.names) {
    const root = kf.fam[name];
    if (full.has(root)) continue;
    const data = irregularVerbs[name];
    const forms = [];
    for (const chip of kf.analyze(root).chips) {
      let text;
      if (chip.k === "ppa") text = data["participe passé"] && data["participe passé"] + (usesEtre(name) ? " (être)" : "");
      else if (chip.k === "ppr") text = data["participe présent"];
      else {
        const form = data[TENSE_KEY[chip.k]]?.[chip.idx];
        text = form && (chip.k === "im" ? form : kf.lab(chip.idx, form, kf.isRefl(name), chip.k === "s" || chip.k === "si"));
      }
      if (text) forms.push([kf.TENSE_LABEL[chip.k], text, chip.red ? 1 : 0]);
    }
    if (forms.length) table[name] = forms;
  }
  return table;
}

module.exports = { createKeyForms, FULL_CONJUGATION_ROOTS, keyFormsTable, usesEtre, ETRE_VERBS };
