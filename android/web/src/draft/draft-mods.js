// Tells the rooms Worker about this player's mods before a Draft room: their duelists, boosters, cards and relics, which
// the Worker deals from (multiplayer/cloudflare/draft-mods.mjs), and the settings it names when two players' mods differ.
import { modsActive, modSettings } from "../mods/mod-loader.js";

// The Worker's limit for one request, with room for the rest of it.
const MAX_UPLOAD = 950000;

function loadoutRow(character, idsByName) {
  return {
    name: character.name,
    pack: character.pack,
    packs: character.starting_packs || [character.pack],
    cards: (character.cards || []).flatMap((name) => idsByName.get(name) ?? []),
  };
}

function characterRow(id, character, idsByName) {
  const { alternate } = character;
  return {
    id,
    standard: loadoutRow(character, idsByName),
    ...(alternate
      ? {
          alternate: loadoutRow(
            {
              ...character,
              ...alternate,
              pack: alternate.pack || character.pack,
            },
            idsByName,
          ),
        }
      : {}),
  };
}

// What the Worker needs of `content` (content.json with the mods in it). `relics`: draft_relics.py mod_offers().
export function modCatalog(content, relics) {
  const idsByName = new Map(content.cards.map(({ id, name }) => [name, id]));
  return {
    cards: content.cards.map(({ id, name, type, data }) => [
      id,
      name,
      data.type,
      data.alias || 0,
      type,
    ]),
    packs: content.packs.map(({ id, common, rare, draft_only }) => ({
      id,
      common: common || [],
      rare: rare || [],
      ...(draft_only ? { draftOnly: true } : {}),
    })),
    characters: content.playable
      .filter((id) => content.characters[id].mod_key)
      .map((id) => characterRow(id, content.characters[id], idsByName)),
    relics,
  };
}

// `ui`: the Draft screen (draft-ui.js). Does nothing without mods.
export async function shareMods(ui) {
  if (!modsActive()) return;
  const mods = modSettings();
  const { known } = await ui.api("mods", { mods });
  if (known) return;
  const upload = modCatalog(ui.content, await ui.python("draft-mod-relics"));
  if (JSON.stringify(upload).length > MAX_UPLOAD)
    throw Error(
      "Your mods add too many cards for Draft Duels. Turn off a part of them in Mods, such as later eras.",
    );
  await ui.api("mods", { mods, upload });
}
