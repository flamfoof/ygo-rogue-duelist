// Slurs in online chat (user, 2026-12-29: "block them automatically, but only the really bad stuff"). Racist, antisemitic,
// homophobic and transphobic slurs and Nazi slogans are blocked; ordinary swearing is not. Words that are harmless in
// another of the game's languages stay allowed ("negro" is Spanish for black, "retard" is French for delay).
// Used by online-chat.js (nothing is sent), chat-core.js (nothing is shown) and the rooms Worker (hub.mjs).

// Characters used in place of a letter: digits, symbols and Cyrillic letters that look the same.
const LOOKALIKES = {
  0: "o",
  1: "i",
  3: "e",
  4: "a",
  5: "s",
  "@": "a",
  $: "s",
  а: "a",
  е: "e",
  і: "i",
  о: "o",
  с: "c",
  к: "k",
};
// "!" and "|" stand for an "i" only inside a word: at its end they are punctuation.
const INNER_I = /[!|](?=[a-z])/g;
// Each pattern is one whole word (or slogan); a repeated letter may be typed any number of times.
const SLURS = [
  "(?:sand|snow)?n+[iy]+g{2,}(?:[ae]+r*|u+h*|[ae]+h+|l+e+t+|o+)?[sz]*",
  "k+i+k+e+s*",
  "s+p+i+c+k*s*",
  "c+h+i+n+k+s*",
  "g+o{2,}k+s*",
  "w+e+t+b+a+c+k+s*",
  "t+o+w+e+l+h+e+a+d+s*",
  "r+a+g+h+e+a+d+s*",
  "c+o{2}n+s+",
  "f+a+g{2,}[oieay]*t*s*",
  "f+a+g+s*",
  "d+y+k+e+s*",
  "t+r+a+n{2,}(?:y+|i+e+s*)",
  "youpins?",
  "bougnoules?",
  "judensau",
  "kanaken?",
  "maricon(?:es)?",
  "frocio",
  "h+e+i+l+ h+i+t+l+e+r+",
  "sieg heil",
  "gas the (?:jews|kikes)",
];
const SLUR = new RegExp(`(?<![a-z])(?:${SLURS.join("|")})(?![a-z])`);
// Letters typed apart ("n i g g e r", "n.i.g.g.e.r"): four or more single letters in a row.
const SPACED = /(?<![a-z])[a-z](?:[^a-z]+[a-z](?![a-z])){3,}/g;

// The text in plain small letters: no accents, and lookalikes read as the letters they stand for when `mapped`.
function plainText(text, mapped) {
  const letters = String(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (!mapped) return letters;
  return Array.from(letters.replace(INNER_I, "i"))
    .map((character) => LOOKALIKES[character] ?? character)
    .join("");
}

/** True when a chat line holds a slur. */
export function hasSlur(text) {
  return [false, true].some((mapped) => {
    const plain = plainText(text, mapped),
      joined = plain.replace(SPACED, (run) => run.replace(/[^a-z]+/g, ""));
    return SLUR.test(plain) || SLUR.test(joined);
  });
}
