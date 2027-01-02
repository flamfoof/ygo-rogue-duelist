// Numbers of the 150K poll's results, written for the player's language.
import { t, currentLocale } from "../core/i18n.js";

export const num = (value) =>
  Number(value).toLocaleString(currentLocale() || undefined);
// A share in percent with one decimal.
export const percent = (part, total) =>
  total ? Math.round((part * 1000) / total) / 10 : 0;
export const voteCount = (count) =>
  t(`${num(count)} ${count === 1 ? "vote" : "votes"}`);
