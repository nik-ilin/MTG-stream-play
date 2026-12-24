// Cache only anonymous, public CORS responses with an explicit positive lifetime.
const imageCache = "companion-prints-v1";
let commits = Promise.resolve();
async function cardImage(request) {
  const cache = await caches.open(imageCache).catch(() => null);
  if (!cache) return fetch(request);
  const saved = await cache.match(request);
  if (saved && Number(saved.headers.get("x-companion-until")) > Date.now())
    return saved;
  if (saved) await cache.delete(request);
  const response = await fetch(request);
  const control = response.headers.get("cache-control") || "";
  const seconds = Number(control.match(/\bmax-age=(\d+)/i)?.[1]);
  if (
    response.status !== 200 ||
    response.type !== "cors" ||
    !response.headers.get("content-type")?.startsWith("image/") ||
    !/\bpublic\b/i.test(control) ||
    /no-store|private|no-cache|must-revalidate/i.test(control) ||
    !seconds
  )
    return response;
  const headers = new Headers(response.headers);
  headers.set(
    "x-companion-until",
    String(Date.now() + 1000 * Math.min(604800, seconds)),
  );
  const copy = new Response(response.clone().body, { headers });
  commits = commits
    .then(async () => {
      await cache.put(request, copy);
      const keys = await cache.keys();
      for (const key of keys.slice(0, Math.max(0, keys.length - 120)))
        await cache.delete(key);
    })
    .catch(() => {});
  await commits;
  return response;
}
self.addEventListener("fetch", (event) => {
  const r = event.request;
  if (
    r.method === "GET" &&
    r.mode === "cors" &&
    r.destination === "image" &&
    new URL(r.url).origin === "https://cards.scryfall.io" &&
    r.credentials !== "include" &&
    r.cache !== "no-store"
  )
    event.respondWith(cardImage(r));
});
