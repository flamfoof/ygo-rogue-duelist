// What two players' mods differ in, as sentences for the one who was refused. Used by the rooms Worker for Draft Duels
// (draft-mods.mjs) and by Tag Duels (tag-session.js). A list of mods is [{ name, version, settings: { label: value } }]
// (mod-loader.js modSettings).

const MAX_LINES = 8;
const HOW_TO_CHANGE =
  "Change this in Mods on the main menu, restart, then try again.";

function settingLines(own, other) {
  const labels = new Set([
    ...Object.keys(own.settings || {}),
    ...Object.keys(other.settings || {}),
  ]);
  return [...labels].flatMap((label) => {
    const mine = own.settings?.[label] ?? "missing";
    const theirs = other.settings?.[label] ?? "missing";
    return mine === theirs
      ? []
      : [`${own.name}, ${label}: you have ${mine}, they have ${theirs}.`];
  });
}

function modLines(own, other) {
  const others = new Map(other.map((mod) => [mod.name, mod]));
  const mine = new Set(own.map(({ name }) => name));
  return [
    ...own.flatMap((mod) => {
      const theirs = others.get(mod.name);
      if (!theirs) return [`${mod.name}: turn it off, they do not use it.`];
      if (theirs.version !== mod.version)
        return [
          `${mod.name}: you have v${mod.version}, they have v${theirs.version}.`,
        ];
      return settingLines(mod, theirs);
    }),
    ...other
      .filter(({ name }) => !mine.has(name))
      .map(({ name, version }) => `${name} v${version}: turn it on.`),
  ];
}

// `own` and `other` can be undefined when a side's mods are not known.
export function modDifferences(own, other) {
  const lines = own && other ? modLines(own, other) : [];
  const shown = lines.slice(0, MAX_LINES);
  if (lines.length > MAX_LINES)
    shown.push(`And ${lines.length - MAX_LINES} more.`);
  if (!lines.length)
    shown.push("Use the same mods, versions, load order and settings.");
  return ["Your mods do not match.", ...shown, HOW_TO_CHANGE].join(" ");
}
