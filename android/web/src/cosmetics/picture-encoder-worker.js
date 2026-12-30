// Compresses finished card pictures away from the thread that runs the game (card-styles.js encodePicture): on a cheap
// phone each one would hold the game up for a moment. Takes {id, bitmap, type, quality}, answers {id, blob}, or {id}
// alone when this browser cannot do it here.
self.onmessage = async ({ data: { id, bitmap, type, quality } }) => {
  let blob;
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    blob = await canvas.convertToBlob({ type, quality });
  } catch {
    // Answered without a blob: card-styles.js compresses the picture itself.
  } finally {
    bitmap.close();
  }
  self.postMessage({ id, blob });
};
