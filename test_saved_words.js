// Tests for the logic of the helper (src/fr/verbs_code.js): where a saved word
// stands in the text of the chapter (it is underlined there), how a selection
// is matched to it (the "Удалить" button), how the sentence of the "Учить"
// dialog underlines the word, and the speech (choice of the voice, the silent
// warm-up of the engine).
//
// Run from the project root:  node test_saved_words.js
//
// verbs_code.js is a browser script, so it is loaded into a sandbox with just
// enough fake browser to run its top level; only the pure functions are called.
const fs = require("fs");
const vm = require("vm");

const noop = () => {};
const sandbox = {
  irregularVerbs: {},
  regularVerbs: {},
  regularVerbBases1: new Set(),
  regularVerbBases2: new Set(),
  document: { addEventListener: noop },
  speechSynthesis: { addEventListener: noop },
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  window: {},
  console,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync("./src/fr/verb_forms.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync("./src/fr/verb_endings.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync("./src/fr/verbs_code.js", "utf8"), sandbox);
const call = (name, ...args) => sandbox[name] ?? vm.runInContext(name, sandbox);
const fn = (name) => vm.runInContext(name, sandbox);

let failed = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failed++;
    console.log(`FAIL ${name}\n  got      ${a}\n  expected ${e}`);
  }
}

// ---- a word saved before: the dialog warns (in red) but lets it be added again ----
{
  const stored = {
    "Книга А": { "Глава 1": [["chat", "кот", false, "1", "chat", "", ""], ["chat", "кошка", false, "2", "chat", "", ""]] },
    "Книга Б": { "Глава 3": [["chat", "кот", false, "3", "chat", "", ""]] },
  };
  const box = { style: { display: "none" }, textContent: "" };
  sandbox.getWordsToLearn = () => stored;
  sandbox.document.getElementById = (id) => (id === "x_warning" ? box : null);
  const find = fn("findWordToLearnLocations");
  check("duplicates: all the places",
    find("chat"),
    [{ book: "Книга А", chapter: "Глава 1", count: 2 }, { book: "Книга Б", chapter: "Глава 3", count: 1 }]);
  check("duplicates: not saved", find("chien"), []);
  fn("updateLearnWarning")("x", "chat");
  check("duplicates: the note",
    [box.style.display, box.textContent],
    ["block", "Слово уже добавлено: Книга А, Глава 1 (×2); Книга Б, Глава 3"]);
  fn("updateLearnWarning")("x", "chien");
  check("duplicates: the note goes away", [box.style.display, box.textContent], ["none", ""]);
}

// ---- the sentence of the dialog: the word underlined, not bold ----
const underline = fn("sentenceWithUnderline");
check("underline: the form as in the text",
  underline("Elle parlait trop.", ["parler", "parlait"]),
  "Elle <u>parlait</u> trop.");
check("underline: a phrase",
  underline("Il faut faire attention ici.", ["faire attention", "attention"]),
  "Il faut <u>faire attention</u> ici.");
check("underline: no bold left",
  underline("Le chat dort.", ["chat"]).includes("<b>"), false);
check("underline: the word is corrected and is not in the sentence",
  underline("Le chat dort.", ["chien", "chiot"]), "");
check("underline: whole words only",
  underline("Il chante dans la chambre.", ["chant"]), "");
check("underline: apostrophe of either kind",
  underline("Je pense à l’homme.", ["l'homme"]), "Je pense à <u>l’homme</u>.");
check("underline: html in the sentence is escaped",
  underline("a < b et chat", ["chat"]), "a &lt; b et <u>chat</u>");
check("underline: nothing without a sentence", underline("", ["chat"]), "");

// the nouns the chapter coloured in the sentence are coloured in it too
check("sentence nouns: coloured, the word underlined",
  underline("Le chat mange la souris.", ["mange"], [[3, 7, "m"], [17, 23, "f"]]),
  'Le <span class="m">ch<b>at</b></span> <u>mange</u> la <span class="f">sour<b class="m">is</b></span>.');
check("sentence nouns: the underlined word is a coloured noun",
  underline("Le chat dort.", ["chat"], [[3, 7, "m"]]),
  'Le <u><span class="m">ch<b>at</b></span></u> dort.');
check("sentence nouns: a phrase over a noun",
  underline("Il a une bonne action.", ["une bonne action"], [[9, 21, "f"]]),
  'Il a <u>une </u><u><span class="f">bonne ac<b>tion</b></span></u>.');
check("sentence nouns: none given is as before",
  underline("Le chat dort.", ["chat"], null), "Le <u>chat</u> dort.");
check("sentence nouns: ranges outside the sentence are ignored",
  underline("Le chat dort.", ["chat"], [[40, 50, "m"]]), "Le <u>chat</u> dort.");

// ---- where the saved word stands in the text of a block ----
const locate = fn("locateSavedForm");
const text1 = "Il disait : « Elle parlait trop. » Puis il partit.";
let p = locate(text1, "Elle parlait trop.", ["parler", "parlait"]);
check("locate: the form", p && text1.slice(p.start, p.end), "parlait");
p = locate(text1, "Puis il partit.", ["partit"]);
check("locate: the second sentence", p && text1.slice(p.start, p.end), "partit");
check("locate: the sentence is not in the block",
  locate(text1, "Autre phrase.", ["parlait"]), null);
check("locate: the word is not in the sentence",
  locate(text1, "Puis il partit.", ["chat"]), null);

const spaced = "Le   chat\n  noir dort.";
p = locate(spaced, "Le chat noir dort.", ["chat noir"]);
check("locate: a phrase across white space", p && spaced.slice(p.start, p.end), "chat\n  noir");

const longText = "Un début. Elle parlait trop et trop longtemps, vraiment. La fin.";
p = locate(longText, "… Elle parlait trop et trop longtemps, vraiment. …", ["parlait"]);
check("locate: a sentence cut with the … marks", p && longText.slice(p.start, p.end), "parlait");

const repeated = "Chat noir. Le chat dort.";
p = locate(repeated, "Le chat dort.", ["chat"]);
check("locate: the right sentence, not the first occurrence of the word",
  p, { start: 14, end: 18 });

// ---- an entry saved without a sentence: every place of the word ----
const all = fn("locateAllForms");
const t2 = "Le chat voit un chat. Les chats dorment.";
check("locate all: whole words",
  all(t2, ["chat"]).map((it) => t2.slice(it.start, it.end)), ["chat", "chat"]);
check("locate all: falls back to the next form only if the first has none",
  all(t2, ["chien", "chats"]).map((it) => t2.slice(it.start, it.end)), ["chats"]);

// her report, 2026-12-31 (Psaume 71): "ondée" saved with no sentence and no form,
// the text has "ondées"
const t4 = "comme des ondées qui arrosent la campagne.";
check("locate all: the headword finds its plural in the text",
  all(t4, ["ondée", ""]).map((it) => t4.slice(it.start, it.end)), ["ondées"]);

// her report, 2026-12-31: she selected "ondée" without the final s of "ondées"
const whole = fn("wholeWordsAround");
check("whole words: a selection that stops short of the end of the word",
  whole(t4, 10, 15), "ondées");
check("whole words: a selection cut at both ends", whole(t4, 11, 14), "ondées");
check("whole words: a whole word stays", whole(t4, 10, 16), "ondées");
check("whole words: a phrase", whole(t4, 6, 16), "des ondées");

// ---- the selection ----
const trim = fn("trimOffsetsToLetters");
const t3 = "«Elle parlait trop.»";
check("trim: quotes and the full stop", trim(t3, 0, t3.length), { start: 1, end: 18 });
check("trim: only punctuation", trim("...", 0, 3), { start: 3, end: 3 });
check("trim: a trailing space after a double click",
  trim("le chat dort", 3, 8), { start: 3, end: 7 });

const matches = fn("selectionMatchesSaved");
const saved = { start: 10, end: 20 };
check("match: the same word", matches(10, 20, saved), true);
check("match: a part of a saved phrase", matches(15, 20, saved), true);
check("match: a selection that covers the saved word", matches(8, 22, saved), true);
check("match: the neighbour word", matches(21, 25, saved), false);
check("match: a selection that only touches the saved word", matches(18, 25, saved), false);

// ---- the text nodes of a block ----
const pos = fn("offsetsToNodePositions");
// "Le " + <span>chat</span> + " noir"  -> node lengths 3, 4, 5
check("nodes: inside one node", pos([3, 4, 5], 3, 7),
  { startIndex: 1, startOffset: 0, endIndex: 1, endOffset: 4 });
check("nodes: across nodes", pos([3, 4, 5], 1, 10),
  { startIndex: 0, startOffset: 1, endIndex: 2, endOffset: 3 });
check("nodes: ends exactly where a node ends", pos([3, 4, 5], 0, 3),
  { startIndex: 0, startOffset: 0, endIndex: 0, endOffset: 3 });
check("nodes: to the very end", pos([3, 4, 5], 7, 12),
  { startIndex: 2, startOffset: 0, endIndex: 2, endOffset: 5 });
check("nodes: beyond the text", pos([3, 4, 5], 20, 25), null);

const norm = fn("normalizeSpaces");
check("normalize: map", norm("a \n b"), { text: "a b", map: [0, 1, 4, 5] });

// ---- the voice of the speech: a device voice, "fr_FR" of Android included ----
const pick = fn("pickVoice");
const v = (lang, localService, name) => ({ lang, localService, name });
const names = (voice) => voice && voice.name;
check("voice: the exact language",
  names(pick([v("en-US", true, "en"), v("fr-FR", true, "fr")], "fr-FR")), "fr");
check("voice: Android writes fr_FR",
  names(pick([v("fr_FR", true, "fr")], "fr-FR")), "fr");
check("voice: a device voice is preferred to a network one",
  names(pick([v("fr-FR", false, "net"), v("fr-FR", true, "local")], "fr-FR")), "local");
check("voice: only a network one is left - it is used",
  names(pick([v("fr-FR", false, "net")], "fr-FR")), "net");
check("voice: none for the language", pick([v("en-US", true, "en")], "fr-FR"), undefined);
check("voice: no voices at all", pick([], "fr-FR"), undefined);
check("voice: Canadian French is not French of France",
  pick([v("fr-CA", true, "ca")], "fr-FR"), undefined);

// ---- the text of a selected phrase: names keep their capitals ----
const shownText = fn("phraseDisplayText");
check("phrase: a name at the start of the sentence stays",
  shownText("Pierre se souvint de la parole", ""), "Pierre se souvint de la parole");
check("phrase: a name after a full stop stays",
  shownText("Pierre se souvint de la parole", "Il partit. "), "Pierre se souvint de la parole");
check("phrase: a name in the middle of the sentence stays",
  shownText("Pierre se lever", "Il voit "), "Pierre se lever");
check("phrase: a name inside the phrase stays",
  shownText("Elle parlait avec Marie", ""), "elle parlait avec Marie");
check("phrase: a capital only at the sentence start goes",
  shownText("Il faut faire attention", ""), "il faut faire attention");
check("phrase: ... also after a quote mark",
  shownText("Le chat dort", "Il dit : « "), "le chat dort");
check("phrase: an elided article at the start",
  shownText("L'homme parle", ""), "l'homme parle");
check("phrase: the second sentence inside the selection",
  shownText("Il part. Elle reste", ""), "il part. elle reste");
check("phrase: a name that is also a verb form stays",
  shownText("Marie parlait", ""), "Marie parlait");
check("phrase: already lowercase is untouched",
  shownText("faire attention", "Il faut "), "faire attention");
check("single word: lowercased as before", shownText("Pierre", ""), "pierre");
check("single word: lowercased as before (2)", shownText("Maintenant", ""), "maintenant");

// ---- the gender colours of a saved word or phrase in the study dialog ----
// (the sandbox has no vowel-noun table of the build; a small one is put in)
vm.runInContext(
  `var vowelNounGenders = { "égard": "m", "idée": "f", "ami": "m", "amie": "f" };`,
  sandbox,
);
const paint = fn("highlightGender");
check("gender: a whole phrase, each noun phrase on its own",
  paint("une bonne action à mon égard"),
  'une <span class="f">bonne ac<b>tion</b></span> à mon <span class="m">ég<b>ard</b></span>');
check("gender: article and noun", paint("le chat"), 'le <span class="m">ch<b>at</b></span>');
check("gender: feminine", paint("la maison"), 'la <span class="f">m<b>aison</b></span>');
check("gender: the article is never coloured, like on the chapter pages",
  paint("coucher _du soleil_"), 'coucher _du <span class="m">sol<b>eil</b></span>_');
check("gender: adjectives in between",
  paint("un très bon ami"), 'un <span class="m">très bon am<b>i</b></span>');
check("gender: a phrase of two nouns",
  paint("le chat de la voisine"),
  'le <span class="m">ch<b>at</b></span> de la <span class="f">vois<b>ine</b></span>');
check("gender: an elided \"d'une\"",
  paint("avoir peur d'une bonne idée"),
  'avoir peur d\'une <span class="f">bonne id<b>ée</b></span>');
check("gender: stops before a comma",
  paint("un chat, une chatte"),
  'un <span class="m">ch<b>at</b></span>, une <span class="f">chatte</span>');
check("gender: stops before a pronoun or a verb form of être",
  paint("la porte est ouverte"), 'la <span class="f">porte</span> est ouverte');
check("gender: mon + a feminine noun with a vowel",
  paint("mon idée"), 'mon <span class="f">id<b>ée</b></span>');
check("gender: mon + a masculine noun with a vowel",
  paint("mon égard"), 'mon <span class="m">ég<b>ard</b></span>');
check("gender: mon + an unknown noun with a vowel is left alone",
  paint("mon inconnu"), "mon inconnu");
check("gender: ma + a consonant", paint("ma sœur"), 'ma <span class="f">sœur</span>');
check("gender: a lone determiner colours nothing", paint("à la"), "à la");
check("gender: no determiner", paint("faire attention"), "faire attention");
check("gender: the marker of the dictionary is as before",
  paint("chat m"), '<span class="m">ch<b>at</b> m</span>');
check("gender: html is escaped", paint("le chat<b>"), 'le <span class="m">ch<b>at</b></span>&lt;b&gt;');

// the gender the chapter itself showed when the word was saved wins over a guess
const genders = { n: 28, r: [[10, 16, "f"], [23, 28, "m"]] };
check("gender: ranges saved from the chapter",
  paint("une bonne action à mon égard", genders),
  'une bonne <span class="f">ac<b>tion</b></span> à mon <span class="m">ég<b>ard</b></span>');
check("gender: ranges that do not fit the (corrected) word are ignored",
  paint("une bonne action", genders), 'une <span class="f">bonne ac<b>tion</b></span>');
check("gender: the dictionary marker still comes first",
  paint("chat m", { n: 6, r: [[0, 4, "f"]] }), '<span class="m">ch<b>at</b> m</span>');
check("gender: ranges are escaped", paint("a<b", { n: 3, r: [[0, 1, "m"]] }),
  '<span class="m">a</span>&lt;b');

// the ending that points to the real gender of the noun (as in fr_noun_gen) is in bold
check("ending: feminine ending of a feminine noun", paint("la nation"), 'la <span class="f">na<b>tion</b></span>');
check("ending: only the last word of the phrase", paint("une belle maison"), 'une <span class="f">belle m<b>aison</b></span>');
check("ending: the ending points to the other gender - in the colour of that gender",
  paint("la souris"), 'la <span class="f">sour<b class="m">is</b></span>');
check("ending: a plural, the final s stays out of the bold ending",
  paint("les nations", { n: 11, r: [[4, 11, "f"]] }), 'les <span class="f">na<b>tion</b>s</span>');
check("ending: -ment as a whole, not only -ent", paint("le commencement"), 'le <span class="m">commence<b>ment</b></span>');
check("ending: no known ending - not bold", paint("le mur"), 'le <span class="m">mur</span>');
check("ending: the dictionary marker, a feminine word",
  paint("maison f"), '<span class="f">m<b>aison</b> f</span>');
check("ending: in a saved sentence the noun stays in one span",
  underline("La nation dort.", ["dort"], [[3, 9, "f"]]),
  'La <span class="f">na<b>tion</b></span> <u>dort</u>.');
check("ending: the underline over a coloured noun with a bold ending",
  underline("La nation dort.", ["nation"], [[3, 9, "f"]]),
  'La <u><span class="f">na<b>tion</b></span></u> dort.');

// ---- the reference for adjectives with special forms ----
vm.runInContext(
  `var irregularAdjectives = { beau: { f: "belle", mp: "beaux", alt: "bel" }, heureux: { f: "heureuse" }, long: { f: "longue" }, normal: { f: "normale", mp: "normaux" }, glacial: { f: "glaciale", mp: "glacials / glaciaux" } };`,
  sandbox,
);
const adjectiveHTML = fn("irregularAdjectiveHTML");
const red = (w) => `<span style='color:red;'>${w}</span>`;
check("adjective: a feminine form shows all four, the selected one in red",
  adjectiveHTML("belle"),
  `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;"><div><div>м.р.: beau, bel</div><div>ж.р.: ${red("bel<b>le</b>")}</div><div>м.р. мн.: beau<b>x</b></div><div>ж.р. мн.: belle<b>s</b></div><div style="opacity: 0.7;">bel - перед гласной или h</div></div></div>`);
check("adjective: the form before a vowel is found too", adjectiveHTML("bel").includes(red("bel")), true);
check("adjective: the masculine plural of -x is the masculine itself",
  adjectiveHTML("heureuse"),
  `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;"><div><div>м.р.: heureux</div><div>ж.р.: ${red("heureu<b>se</b>")}</div><div>м.р. мн.: heureux</div><div>ж.р. мн.: heureuse<b>s</b></div></div></div>`);
check("adjective: a plural form is found", adjectiveHTML("longues").includes(red("longue<b>s</b>")), true);
check("adjective: a word with two plurals",
  adjectiveHTML("glacial").includes("м.р. мн.: glacial<b>s</b>, glacia<b>ux</b>"), true);
// the speak button says all the forms at once, each form once
sandbox.window.speechSynthesis = {};
check("adjective: one speak button for all the forms",
  adjectiveHTML("belle").includes("speak('beau, bel, belle, beaux, belles')"), true);
check("adjective: a form that repeats is said once",
  adjectiveHTML("heureuse").includes("speak('heureux, heureuse, heureuses')"), true);
check("adjective: only one button", (adjectiveHTML("belle").match(/<button/g) || []).length, 1);
delete sandbox.window.speechSynthesis;check("adjective: not an adjective of the table", adjectiveHTML("chat"), "");
check("adjective: a phrase gets nothing", adjectiveHTML("belle maison"), "");

// ---- the speak button of the translation: English only ----
const isEnglish = fn("isEnglishText");
check("english: words", isEnglish("house, building"), true);
check("english: Russian", isEnglish("дом, здание"), false);
check("english: a mix is not English", isEnglish("house, дом"), false);
check("english: no letters", isEnglish("12, 3"), false);
sandbox.window.speechSynthesis = {};
const translationButton = fn("translationSpeakBtnHTML");
check("button: Russian translation has none", translationButton("дом, здание"), "");
const englishButton = translationButton("house, building");
check("button: English translation has one for all the words",
  englishButton.includes("speak('house, building', 'en-US')"), true);
check("button: only one button", (englishButton.match(/<button/g) || []).length, 1);
check("button: quotes are escaped",
  translationButton("to take (someone's) place").includes("someone\\'s"), true);
check("button: the French word keeps its old form",
  fn("speakBtnHTML")("bonjour").includes("speak('bonjour')"), true);
delete sandbox.window.speechSynthesis;

// ---- the first, silent utterance wakes the engine; words wait for it ----
function speechWorld() {
  const spoken = [];
  const listeners = {};
  const synth = {
    speaking: false,
    pending: false,
    cancelled: 0,
    getVoices: () => [],
    addEventListener: noop,
    cancel() { this.cancelled++; },
    speak(utterance) { spoken.push(utterance); },
  };
  const world = {
    irregularVerbs: {}, regularVerbs: {}, regularVerbBases1: new Set(), regularVerbBases2: new Set(),
    document: { addEventListener: (type, fn) => (listeners[type] ??= []).push(fn) },
    speechSynthesis: synth,
    SpeechSynthesisUtterance: function (text) { this.text = text; },
    window: { speechSynthesis: synth },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    setTimeout: noop,
    console,
  };
  vm.createContext(world);
  vm.runInContext(fs.readFileSync("./src/fr/verb_forms.js", "utf8"), world);
vm.runInContext(fs.readFileSync("./src/fr/verb_endings.js", "utf8"), world);
vm.runInContext(fs.readFileSync("./src/fr/verbs_code.js", "utf8"), world);
  return { world, spoken, synth, touch: () => listeners.pointerdown.forEach((f) => f({ target: {} })), speak: (t) => vm.runInContext(`speak(${JSON.stringify(t)})`, world) };
}

let w = speechWorld();
w.touch();
check("speech: the first touch says one silent utterance", w.spoken.map((u) => [u.text, u.volume]), [["a", 0]]);
w.touch();
check("speech: a second touch does not warm up again", w.spoken.length, 1);
w.speak("bonjour");
check("speech: a word asked for while warming up waits", w.spoken.length, 1);
check("speech: ... and nothing is cancelled meanwhile", w.synth.cancelled, 0);
w.speak("merci");
w.speak("salut");
w.spoken[0].onend();
check("speech: only the latest waiting word is said, once, aloud",
  w.spoken.slice(1).map((u) => [u.text, u.volume]), [["salut", 1]]);
w.spoken[0].onend();
check("speech: a repeated end of the warm-up changes nothing", w.spoken.length, 2);

w = speechWorld();
w.touch();
w.spoken[0].onend();
vm.runInContext(`speak("house, building", "en-US")`, w.world);
check("speech: an English text is said in English",
  w.spoken.slice(1).map((u) => [u.text, u.lang, u.volume]), [["house, building", "en-US", 1]]);
w.speak("bonjour");
check("speech: a French word is still French", w.spoken.at(-1).lang, "fr-FR");

w = speechWorld();
w.touch();
vm.runInContext(`speak("house", "en-US")`, w.world);
w.spoken[0].onend();
check("speech: a waiting English text keeps its language",
  w.spoken.slice(1).map((u) => [u.text, u.lang]), [["house", "en-US"]]);

w = speechWorld();
w.touch();
w.speak("bonjour");
w.spoken[0].onerror();
check("speech: a failed warm-up still releases the waiting word",
  w.spoken.slice(1).map((u) => u.text), ["bonjour"]);

w = speechWorld();
w.touch();
w.spoken[0].onend();
w.speak("un");
check("speech: after the warm-up a word is said at once", w.spoken.slice(1).map((u) => [u.text, u.volume]), [["un", 1]]);
check("speech: nothing is playing, so no cancel", w.synth.cancelled, 0);
w.synth.speaking = true;
w.speak("deux");
check("speech: a phrase still playing is cancelled", w.synth.cancelled, 1);

// with an English voice on the device it is woken up too (silently), after the
// French one, and only then the waiting word is said
w = speechWorld();
w.synth.getVoices = () => [{ lang: "fr-FR", localService: true }, { lang: "en_US", localService: true }];
vm.runInContext("loadVoices()", w.world);
w.touch();
w.speak("bonjour");
w.spoken[0].onend();
check("speech: the English voice is woken up after the French one",
  w.spoken.slice(1).map((u) => [u.text, u.lang, u.volume]), [["a", "en-US", 0]]);
w.spoken[1].onend();
check("speech: then the waiting word is said aloud",
  w.spoken.slice(2).map((u) => [u.text, u.volume]), [["bonjour", 1]]);
w.speak("un");
vm.runInContext(`speak("house", "en-US")`, w.world);
check("speech: the English voice is woken up once",
  w.spoken.filter((u) => u.volume === 0).length, 2);

// the voices arrive only after the first (French) warm-up has ended: the English
// voice is woken up when they do
w = speechWorld();
w.touch();
w.spoken[0].onend();
w.synth.getVoices = () => [{ lang: "fr-FR", localService: true }, { lang: "en-US", localService: true }];
vm.runInContext("loadVoices()", w.world);
check("speech: late voices - the English one is woken up then",
  w.spoken.slice(1).map((u) => [u.text, u.lang, u.volume]), [["a", "en-US", 0]]);
w.speak("bonjour");
check("speech: ... a word asked for meanwhile waits", w.spoken.length, 2);
w.spoken[1].onend();
check("speech: ... and is said when it is over",
  w.spoken.slice(2).map((u) => [u.text, u.volume]), [["bonjour", 1]]);
vm.runInContext("loadVoices()", w.world);
check("speech: late voices - no second wake-up", w.spoken.length, 3);

// ---- the word in the helper panel: a noun is written like in the chapter ----
// (its gender colour, only the ending that points to the gender in bold)
{
  const panel = (text, genderCode, pos) =>
    fn("getTranslationHTML")([{ text, ts: "", tr: [{ text: "x" }], gen: genderCode ? { code: genderCode } : undefined, pos: { code: pos } }]);
  const noun = panel("nation", "f", "noun");
  check("panel noun: the ending in bold, the rest not", noun.includes('<span class="f">na<b>tion</b></span>'), true);
  check("panel noun: the whole word is not bold", noun.includes('<b class="f">'), false);
  check("panel noun: the gender letter stays", noun.includes('<span class="f">f</span>'), true);
  const exception = panel("avion", "m", "noun");
  check("panel noun: an exception (-ion but masculine) - the ending is feminine-coloured",
    exception.includes('<span class="m">av<b class="f">ion</b></span>'), true);
  check("panel word: a verb stays bold as a whole", panel("vendre", null, "vrb").includes("<b>vendre</b>"), true);
}

// ---- elision before a verb form ----
{
  check("elision: j’ai, s’asseoir, but none before the aspirated h of haïr",
    ["ai", "asseoir", "hais", "haïssons", "parle"].map((it) => fn("startsWithVowel")(it)), [true, true, false, false, false]);
}

console.log(failed ? `\n${failed} test(s) FAILED` : "all saved-words tests passed");
process.exit(failed ? 1 : 0);
