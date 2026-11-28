const CACHE = "thebag-v1";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.png",
  "./songs.js",
  "./songs-dead-archive.js",
  "./songs-phish.js",
  "./songs-discobiscuits.js",
  "./songs-spafford.js",
  "./songs-goose.js",
  "./songs-umphreys.js",
  "./setlists.js",
  "./songsterr-index.js",
  "./vendor/alphatab/alphaTab.min.js",
  "./vendor/alphatab/font/Bravura.woff2",
  "./media/RambleOnRose.score.js",
  "./media/AlabamaGetaway.score.js",
  "./media/Althea.score.js",
  "./media/BigRiver.score.js",
  "./media/BirdSong.score.js",
  "./media/BrokedownPalace.score.js",
  "./media/ChinaRider.score.js",
  "./media/CumberlandBlues.score.js",
  "./media/EyesOfTheWorld.score.js",
  "./media/JackStraw.score.js",
  "./media/SugarMagnolia.score.js",
  "./media/SunshineDaydream.score.js",
  "./media/TheOtherOne.score.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/api/")) return;

  if (url.pathname.endsWith("/lyrics.js") || url.pathname.endsWith("/songs-custom.js")) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
          return res;
        }
        return caches.match(req).then((cached) => cached || new Response("", {
          status: 200,
          headers: { "Content-Type": "application/javascript" }
        }));
      }).catch(() =>
        caches.match(req).then((cached) => cached || new Response("", {
          status: 200,
          headers: { "Content-Type": "application/javascript" }
        }))
      )
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const netFetch = fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => null);

      if (cached) {
        event.waitUntil(netFetch);
        return cached;
      }

      return netFetch.then((res) => {
        if (res) return res;
        if (req.mode === "navigate") return caches.match("./index.html");
        return new Response("", { status: 504 });
      });
    })
  );
});
