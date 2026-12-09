const fs = require("fs");

const PREVIOUS = "Предыдущая глава";
const NEXT = "Следующая глава";

// approximate size (in characters) of a piece when a single-file book has no chapters
const CHUNK_SIZE = 6000;
const SINGLE_FILE_CHAPTER = "Chapitre";

const SRC = "./src";
const DEST = "./dest";
const bookTemplate = fs.readFileSync("templates/book.html", "utf8");
const indexTemplate = fs.readFileSync("templates/index.html", "utf8");
const counter = fs.readFileSync("templates/yandex_counter.html", "utf8");

fs.rmSync(`${DEST}`, { recursive: true, force: true });
fs.mkdirSync(DEST);
fs.cpSync(`${SRC}/css`, `${DEST}/css`, { recursive: true });
fs.cpSync(`${SRC}/js`, `${DEST}/js`, { recursive: true });

const {
  nounGenderMap,
  loadGenderCache,
  saveGenderCache,
  collectUnresolvedWords,
  resolveMissingGenders,
  mergeGenderMap,
  highlightNounGender,
} = require("./src/fr/gender_highlight.js");

function createFileContent(fileName, title, body, selfPath, lang) {
  const content = bookTemplate
    .replace("[TITLE]", title)
    .replace("[BODY]", body + counter)
    .replaceAll("[SELF_PATH]", selfPath)
    .replaceAll("[LANG]", lang);
  fs.writeFileSync(fileName, content);
}

function chapterLinks(currentIndex, countChapters) {
  let result = "<div class='chapter-links'>";
  for (let index = 1; index <= countChapters; index++) {
    result +=
      index === currentIndex
        ? `<span class="current">${index}</span> `
        : `<a href='${index}.html'>${index}</a> `;
  }
  return result + "</div>";
}

function nextPreviousChapterLinks(currentIndex, countChapters) {
  const previous =
    currentIndex === 1
      ? ""
      : `<a href="${currentIndex - 1}.html">${PREVIOUS}</a>`;
  const next =
    currentIndex === countChapters
      ? ""
      : `<a href="${currentIndex + 1}.html">${NEXT}</a>`;
  return `<div class='chapter-links'>${previous}${next}</div>`;
}

// A text copied from a printed book keeps its line wraps. Lines are glued back
// into paragraphs; a paragraph ends where a line finishes a sentence and the
// next one starts a new one (capital letter, quote or dialogue dash), so a
// phrase is never cut in the middle. Words hyphenated at the wrap ("au- teur",
// or "au-" at the end of a line) are put back together.
function reflowParagraphs(lines, isHeading) {
  const result = [];
  let current = "";
  const flush = () => {
    if (current) result.push(current);
    current = "";
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.length === 0 || isHeading(line)) {
      flush();
      if (line.length > 0) result.push(line);
      continue;
    }
    if (current) {
      if (/\p{Ll}-$/u.test(current) && /^\p{Ll}/u.test(line)) {
        current = current.slice(0, -1) + line;
      } else {
        current += " " + line;
      }
    } else {
      current = line;
    }
    const endsSentence = /[.!?…»]["»]?$/u.test(current);
    const next = lines.slice(i + 1).find((l) => l.trim());
    if (endsSentence && (!next || /^[\p{Lu}«—–"]/u.test(next.trim()))) {
      flush();
    }
  }
  flush();
  return result.map((p) => p.replace(/(\p{Ll}{2,})- (\p{Ll})/gu, "$1$2"));
}

// Section titles written in capitals (the tales of a collection). A line counts
// as a title when it is all capitals, short, does not end like a sentence and
// stands alone between blank lines. Such lines are only trusted as titles if
// they really divide the book: at least 3 of them, with sections that are long
// compared to a title (so a lone author's name on the first line, or a few
// shouted words inside the story, never cut the text).
const MIN_CAPS_TITLES = 3;
const MIN_MEDIAN_SECTION = 1500;
// a title that opens the back matter: the book ends there
const BACK_MATTER_RE = /^(TABLE DES MATI[ÈE]RES|SOMMAIRE|TABLE)$/;
// note marks of a printed edition ("houle[1]") are not part of the text
const NOTE_MARK_RE = /\[\d+\]/g;

function detectCapsTitles(lines) {
  const blank = (i) => i < 0 || i >= lines.length || lines[i].trim() === "";
  const found = [];
  lines.forEach((raw, i) => {
    const s = raw.replace(NOTE_MARK_RE, "").trim();
    if (
      /\p{L}.*\p{L}.*\p{L}/u.test(s) &&
      s === s.toUpperCase() &&
      s.length <= 80 &&
      !/[.,;:]$/.test(s) &&
      blank(i - 1) &&
      blank(i + 1)
    ) {
      found.push(i);
    }
  });
  if (found.length < MIN_CAPS_TITLES) return new Set();
  const sizes = found.map((start, k) => {
    const end = k + 1 < found.length ? found[k + 1] : lines.length;
    return lines.slice(start + 1, end).join("").length;
  });
  sizes.sort((a, b) => a - b);
  if (sizes[Math.floor(sizes.length / 2)] < MIN_MEDIAN_SECTION) return new Set();
  return new Set(found.map((i) => lines[i].replace(NOTE_MARK_RE, "").trim()));
}

// A book says how it is divided by its own text: a line made only of a word and
// a number ("Chapitre 1", "Psaume 1") that counts 1, 2, 3... down the book is a
// chapter heading, and that word is the name of a chapter in this book. The
// first number must be 1 and at least MIN_NUMBERED_HEADINGS must follow one
// another, so a stray "Page 3" or "Livre 2" never makes a book "numbered".
// The headings after a gap in the numbering are still headings once the word
// is known. Returns the word, or null when the book has no such headings.
const MIN_NUMBERED_HEADINGS = 2;
const NUMBERED_HEADING_RE = /^(\p{L}[\p{L}'’-]*) (\d+)$/u;

function detectChapterWord(lines) {
  const numbers = new Map();
  for (const line of lines) {
    const m = line.trim().match(NUMBERED_HEADING_RE);
    if (!m) continue;
    if (!numbers.has(m[1])) numbers.set(m[1], []);
    numbers.get(m[1]).push(Number(m[2]));
  }
  let best = null;
  let bestRun = 0;
  for (const [word, list] of numbers) {
    let run = 0;
    while (run < list.length && list[run] === run + 1) run++;
    if (run >= MIN_NUMBERED_HEADINGS && run > bestRun) {
      best = word;
      bestRun = run;
    }
  }
  return best;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Returns the HTML of every chapter and the word that names a chapter in this
// book ("Chapitre", "Psaume"...).
async function buildChapters(lang, text, genderCache) {
  let lines = text.split(/\r?\n/);
  const numberedWord = detectChapterWord(lines);
  // a book without numbered headings is a text copied from a printed edition:
  // it has to be cleaned up and divided by its own titles (or into pieces)
  const isPlainText = numberedWord === null;
  const chapterWord = numberedWord ?? SINGLE_FILE_CHAPTER;
  const capsTitles = isPlainText ? detectCapsTitles(lines) : new Set();
  if (isPlainText) {
    lines = lines.map((line) => line.replace(NOTE_MARK_RE, ""));
  }
  // a chapter heading is the chapter word followed by ONLY its number (e.g.
  // "Psaume 3") - matching on startsWith alone would also catch a psalm's own
  // superscription line when it happens to begin with the same word (e.g.
  // "Psaume de David. A l'occasion de sa fuite..."), wrongly splitting that
  // line into a new chapter and leaving the real chapter empty
  const chapterHeadingRe = new RegExp(`^${escapeRegExp(chapterWord)} [0-9]+$`);
  // a line written entirely in capitals is also a heading; it needs at least
  // one letter, so "[p. 29]" or a bare number never counts
  const isUpperCaseHeading = (line) =>
    /\p{L}/u.test(line) && line === line.toUpperCase();
  // in a plain text an all-capitals line is a heading only if detectCapsTitles
  // found that such lines divide the whole book: an author's name on the first
  // line must not become a chapter
  const isTitle = (line) =>
    isPlainText
      ? capsTitles.has(line.trim())
      : isUpperCaseHeading(line.trim());
  if (isPlainText) {
    lines = reflowParagraphs(
      lines,
      (line) => chapterHeadingRe.test(line) || capsTitles.has(line),
    );
  }
  const chapterLines = [];
  const chapterTitles = [];
  for (const line of lines) {
    const isNumbered = chapterHeadingRe.test(line.trim());
    if (isTitle(line) && BACK_MATTER_RE.test(line.trim())) break;
    if (isNumbered || isTitle(line)) {
      chapterLines.push([]);
      // the chapter number is shown by the page itself; only a heading that
      // carries a name of its own (a tale title) is kept, under the number
      chapterTitles.push(isNumbered ? "" : line.trim());
    } else if (line.trim().length > 0) {
      // text before the first heading still belongs to a chapter
      if (chapterLines.length === 0) {
        chapterLines.push([]);
        chapterTitles.push("");
      }
      chapterLines[chapterLines.length - 1].push(line);
    }
  }
  if (isPlainText && chapterLines.length <= 1) {
    // no chapter headings were found: cut the text into pieces of a sensible size
    const all = lines.filter((line) => line.trim().length > 0);
    chapterLines.length = 0;
    chapterTitles.length = 0;
    let chunk = [];
    let size = 0;
    for (const line of all) {
      chunk.push(line);
      size += line.length;
      if (size >= CHUNK_SIZE) {
        chapterLines.push(chunk);
        chapterTitles.push("");
        chunk = [];
        size = 0;
      }
    }
    // a short tail is merged into the previous piece instead of standing alone
    if (chunk.length > 0) {
      if (chapterLines.length > 0 && size < CHUNK_SIZE / 2) {
        chapterLines[chapterLines.length - 1].push(...chunk);
      } else {
        chapterLines.push(chunk);
        chapterTitles.push("");
      }
    }
  }

  const chapters = [];
  for (let idx = 0; idx < chapterLines.length; idx++) {
    const rawLines = chapterLines[idx];

    let processedLines = rawLines;
    if (lang === "fr") {
      const unresolved = new Set();
      for (const line of rawLines) {
        collectUnresolvedWords(line, nounGenderMap, unresolved, genderCache);
      }
      await resolveMissingGenders(unresolved, genderCache);
      saveGenderCache(genderCache);
      const mergedMap = mergeGenderMap(nounGenderMap, genderCache);
      processedLines = rawLines.map((line) =>
        highlightNounGender(line, mergedMap, genderCache),
      );
    }

    const title = chapterTitles[idx]
      ? `<h3 class="chapter-title">${chapterTitles[idx]}</h3>`
      : "";
    chapters.push(
      title +
        processedLines
        .map(
          (line) => `<div>${line.replace(/([0-9]+)\s/, "<sup>$1</sup> ")}</div>`,
        )
        .join(""),
    );
  }
  return { chapters, chapterWord };
}

// the book code ends up in URLs, so it is made of plain lowercase latin letters
// and digits: "La gloire de mon père" -> "la-gloire-de-mon-pere"
function codeFromFileName(name) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// The title of a book is its file name without the extension. A number at the
// start ("05 Psaumes.txt") only puts the book in its place in the list: it is
// dropped from the title and from the code, so moving a book in the list never
// changes its address.
const SORT_PREFIX_RE = /^\d+[\s._)–—-]+(?=\S)/u;

function titleFromFileName(file) {
  const name = file.replace(/\.txt$/i, "").trim();
  return name.replace(SORT_PREFIX_RE, "") || name;
}

// books of a language: the .txt files lying in the language folder, in the order
// of their file names (numbers compared as numbers, so "2 ..." comes before
// "10 ...")
function listBooks(langSrcDir) {
  const files = fs
    .readdirSync(langSrcDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".txt"))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  const taken = new Set();
  return files.map((file) => {
    const name = titleFromFileName(file);
    const code = codeFromFileName(name) || `book-${taken.size + 1}`;
    if (taken.has(code)) {
      throw new Error(`Book code "${code}" of "${file}" is already used`);
    }
    taken.add(code);
    return {
      code,
      name,
      text: fs.readFileSync(`${langSrcDir}/${file}`, "utf8"),
    };
  });
}

async function main() {
  const genderCache = loadGenderCache();
  const booksSrcDir = `${SRC}/books`;
  const langs = fs
    .readdirSync(booksSrcDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  let index = "";

  for (const lang of langs) {
    const langSrcDir = `${booksSrcDir}/${lang}`;
    const langDestDir = `${DEST}/${lang}`;
    fs.mkdirSync(langDestDir);
    for (const { code: book, name, text } of listBooks(langSrcDir)) {
      const { chapters, chapterWord } = await buildChapters(
        lang,
        text,
        genderCache,
      );

      const bookDestDir = `${langDestDir}/${book}`;
      fs.mkdirSync(bookDestDir);
      const baseIndexPath = `${lang}/${book}`;

      const countChapters = chapters.length;
      chapters.forEach((chapter, index) => {
        const currentIndex = index + 1;
        const fileName = `${bookDestDir}/${currentIndex}.html`;
        const nextPrevious = nextPreviousChapterLinks(
          currentIndex,
          countChapters,
        );
        const body =
          `<h1 class="title">${name}</h1><h2 class="chapter">${chapterWord} ${currentIndex}</h2>` +
          chapterLinks(currentIndex, countChapters) +
          nextPrevious +
          chapter +
          nextPrevious;
        createFileContent(
          fileName,
          `${name} ${currentIndex}`,
          body,
          `${baseIndexPath}/${currentIndex}.html`,
          lang,
        );
      });

      index += `<div><a href="${baseIndexPath}/1.html">${name}</a></div>`;
    }
  }

  const content = indexTemplate
    .replace("[TITLE]", "Евангелие")
    .replace("[BODY]", index + counter);
  fs.writeFileSync(`${DEST}/index.html`, content);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
