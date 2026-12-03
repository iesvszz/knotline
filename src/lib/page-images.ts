// Shared loader for pre-rendered issue pages. Decoding happens off the main
// thread (img.decode), and results are cached so a preload during the envelope
// is reused by the reader instead of fetched again.
const cache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(url: string): Promise<HTMLImageElement> {
  let pending = cache.get(url);
  if (!pending) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    pending = img.decode().then(() => img);
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending;
}

export const loadPageImages = (urls: string[]) => Promise.all(urls.map(loadImage));

const warmed = new Set<string>();

/**
 * Warm the HTTP cache at low priority — network only, no decoding — so
 * animations running meanwhile keep the CPU. The reader decodes on open.
 */
export function preloadPageImages(urls: string[]) {
  for (const url of urls) {
    if (warmed.has(url) || cache.has(url)) continue;
    warmed.add(url);
    fetch(url, { priority: "low" } as RequestInit).catch(() => warmed.delete(url));
  }
}
