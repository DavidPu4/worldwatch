# Worldwatch public feeds

The demo checks ABC News International, Kyiv Post, Rubryka, Yemen Monitor and Informator Dnipro directly in the browser. It uses the same headline filters and location rules as the snapshot. These public RSS requests omit credentials and the referring page. Some providers may be unavailable or have no matching articles. The counter reports successful checks, including feeds without a matching story.

The five-minute refresh also checks [USGS earthquakes](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) and [NASA EONET](https://eonet.gsfc.nasa.gov/docs/v3). The initial dataset includes an additional dated snapshot from other publishers. News expires after 72 hours and conflict reports after seven days.

## Build a snapshot

Run these commands from the repository root with Node.js 24.14+ or 26.x.

```sh
node --test demo/data/snapshot.test.mjs
node demo/data/snapshot.mjs output/pages
```

The second command fetches public RSS feeds and writes `output/pages/reports.json`. Pass a different output directory to target your static site build. The script runs without credentials, a development server, or a Telegram account. It never requests article URLs or reads local feed caches.

The JSON contains `updatedAt` and an `events` array, newest first. Both `updatedAt` and each article's publication `time` use Unix milliseconds. Each record includes a short headline or impact label, a publisher link, and an approximate location. News can refer to a city or country. Conflict reports refer to a city or region. Coordinates represent place labels and cannot establish an exact incident location.

The existing providers accept up to 72 hours of world news and seven days of conflict reporting. The snapshot includes at most 200 of each kind. Some feeds may be unavailable or have no eligible reports. If nothing qualifies, the script exits unsuccessfully and preserves any existing file. A deployment should keep the previous snapshot and its timestamp in that case.

GitHub Pages serves the file as a dated snapshot. Refresh it by running the generator again and publishing the new file. The local tests use synthetic feeds and make no network requests.
