// Finds the Deep Dive answer a player typed, in the game's language or English, with spelling help. Runs only when the
// answer is sent.
// Words that name nothing on their own.
const FILLER = new Set(
  "the of and a an der die das und les des de la le du los las el del y di il lo do da dos e o".split(
    " ",
  ),
);
// Scripts written without spaces: part of a name is enough ("海馬" finds 海馬瀬人).
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
// Arabic letters players write in more than one way.
const ARABIC = {
  أ: "ا",
  إ: "ا",
  آ: "ا",
  ٱ: "ا",
  ى: "ي",
  ئ: "ي",
  ؤ: "و",
  ة: "ه",
  ـ: "",
};
// One spelling for everything that reads the same: no case, accents, punctuation, full-width or Hiragana forms.
function plain(text) {
  return String(text)
    .replace(/[أإآٱىئؤةـ]/g, (letter) => ARABIC[letter])
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ı/g, "i")
    .replace(/[\u3041-\u3096]/g, (kana) =>
      String.fromCharCode(kana.charCodeAt(0) + 0x60),
    )
    .replace(/['’`´"“”]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const squash = (text) => text.replace(/ /g, "");
// Typing mistakes between two texts (a swapped pair counts once); more than `limit` is not counted to the end.
function mistakes(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before = [],
    last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], before[j - 2] + 1);
      best = Math.min(best, row[j]);
    }
    if (best > limit) return limit + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}
// Korean is compared letter by letter, and one syllable is two or three letters.
const HANGUL = /[\u1100-\u11ff]/;
// How many mistakes a text of this length forgives.
function forgiven(text) {
  const length = text.length;
  if (CJK.test(text)) return length < 3 ? 0 : length < 6 ? 1 : 2;
  if (HANGUL.test(text))
    return length < 6 ? 1 : Math.min(6, Math.floor(length * 0.34));
  return length < 4
    ? 0
    : length < 6
      ? 1
      : length < 10
        ? 2
        : length < 16
          ? 3
          : 4;
}
// How well the typed text fits a name: 0 exact, 1 part of it, 2 misspelled, 3 a misspelled part; Infinity not at all.
function fit(typed, name) {
  const whole = squash(typed),
    full = squash(name);
  if (whole === full) return 0;
  if (CJK.test(typed)) {
    if (whole.length >= 2 && full.includes(whole)) return 1;
  } else {
    const words = typed.split(" ").filter((word) => !FILLER.has(word)),
      known = name.split(" ");
    if (
      words.length &&
      squash(words.join("")).length >= 3 &&
      words.every((word) => known.includes(word))
    )
      return 1;
  }
  const limit = forgiven(whole),
    wrong = mistakes(whole, full, limit);
  if (wrong <= limit) return 2 + wrong / 100;
  if (CJK.test(typed) || whole.length < 4) return Infinity;
  const words = name.split(" "),
    size = typed.split(" ").length;
  let best = Infinity;
  for (let at = 0; at + size <= words.length; at++) {
    const part = words.slice(at, at + size);
    if (part.every((word) => FILLER.has(word))) continue;
    const text = part.join(""),
      allowed = Math.min(limit, forgiven(text)),
      wrongHere = mistakes(whole, text, allowed);
    if (wrongHere <= allowed) best = Math.min(best, 3 + wrongHere / 100);
  }
  return best;
}
const prepared = new WeakMap();
// Every answer with its names in one spelling: [{ answer, names }].
function prepare(answers, translate) {
  if (!prepared.has(answers))
    prepared.set(
      answers,
      answers.map((answer) => ({
        answer,
        names: [
          ...new Set(
            [answer.name, translate(answer.name), ...answer.codes].map(plain),
          ),
        ],
      })),
    );
  return prepared.get(answers);
}
// { answer, corrected } for what was typed, or null. answers: [{ name, votes, codes }]; translate: a name in the game's
// language. A part that fits several answers means the best known one, so a vague answer never reaches a rare name.
export function findAnswer(text, answers, translate) {
  const typed = plain(text);
  if (!typed) return null;
  let best = null,
    score = Infinity;
  for (const { answer, names } of prepare(answers, translate))
    for (const name of names) {
      const now = fit(typed, name);
      if (
        now < score ||
        (now === score && now < Infinity && answer.votes > best.votes)
      ) {
        score = now;
        best = answer;
      }
    }
  return best && { answer: best, corrected: score >= 1 };
}
