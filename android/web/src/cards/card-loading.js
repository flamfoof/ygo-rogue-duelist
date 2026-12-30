// A card-shaped frame in place of a card picture that is still loading (user, 2026-12-29); before, the card's name in
// plain text stood there. Mounted once by mobile.js on the element that holds the current screen.
const CARD_PICTURE = "assets/cards/";
// Pictures looked at per check; the rest of a long list is outside the view anyway.
const MOST_PICTURES = 60;
const release = (event) => {
  const img = event.target;
  img.classList.remove("card-loading");
  img.removeEventListener("load", release);
  img.removeEventListener("error", release);
};
// Marks the unloaded card pictures in `root` that are in view. A picture that fails gives its name back.
function markLoading(root) {
  const waiting = [
    ...root.querySelectorAll(`img[src*="${CARD_PICTURE}"]`),
  ].slice(0, MOST_PICTURES);
  for (const img of waiting) {
    if (img.complete || img.classList.contains("card-loading")) continue;
    img.addEventListener("load", release);
    img.addEventListener("error", release);
    img.classList.add("card-loading");
  }
}
// Watches `app` for new screens. One check per frame at most, and none while nothing changes.
export function mountCardLoading(app) {
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      markLoading(app);
    });
  };
  new MutationObserver(check).observe(app, { childList: true });
  check();
}
