// Personal Draft rejoin links keep their seat credential in the URL fragment.
const FRAGMENT = "draft-rejoin";
const ROOM_CODE = /^[a-z0-9]{5,8}$/i;
const UUID = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const PLAYER_ID = new RegExp(`^${UUID}$`, "i");
const PLAYER_TOKEN = new RegExp(`^${UUID}${UUID}$`, "i");

export function validDraftSeat(seat) {
  return !!seat && PLAYER_ID.test(seat.id) && PLAYER_TOKEN.test(seat.token);
}

export function draftRejoinLink(href, room, seat) {
  if (!ROOM_CODE.test(room) || !validDraftSeat(seat)) return null;
  const url = new URL(href);
  url.search = "";
  url.hash = new URLSearchParams({
    [FRAGMENT]: [room, seat.id, seat.token].join("."),
  }).toString();
  return url.href;
}

export function readDraftRejoinLink(href) {
  const url = new URL(href);
  const params = new URLSearchParams(url.hash.slice(1));
  const entry = params.get(FRAGMENT);
  if (entry === null) return null;
  params.delete(FRAGMENT);
  url.hash = params.toString();
  const [room, id, token, ...extra] = entry.split(".");
  const seat = { id, token };
  return {
    cleanUrl: url.href,
    room,
    seat:
      !extra.length && ROOM_CODE.test(room) && validDraftSeat(seat)
        ? seat
        : null,
  };
}
