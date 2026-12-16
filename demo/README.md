# Browser demo

[Open the interactive demo](https://davidpu4.github.io/worldwatch/) · [Watch the project tour](https://davidpu4.github.io/worldwatch/watch/)

The demo reuses the project's Cesium imagery, territory comparisons, case studies and trade model. It works without an account. A pannable 2D map uses the bundled Natural Earth tiles when WebGL is unavailable.

- **Monitor** checks the USGS, NASA EONET and [five publisher feeds](data/) every five minutes while visible. It also reads the latest published news snapshot. Check the timestamp below the feed. A location can represent a city, region or country mentioned in a report.
- **Territory** compares two historical maps for each of 11 regions. Open the source links and methods for each comparison.
- **Predictive History** includes 14 mapped case studies and an interactive five-year trade scenario. Saved scenarios stay in the current browser.
- **Video demo** plays the narrated desktop tour. Copy a chapter link to share a specific scene, such as [the simulator](https://davidpu4.github.io/worldwatch/watch/#t=217).

The [full local app](../README.md#run-locally) also provides the server-backed layer library, optional local AI, Telegram integration and transcript search. The browser demo has a separate Vite entry point with environment loading disabled. It never requests local credentials or starts a public development server.

## Reproduce the site

Use the Node.js version in the project README. From the repository root, run the following commands. The media and fallback feeds are on the published branch to keep them out of the source tree.

```sh
npm ci
git fetch origin codex/pages
mkdir -p output/portfolio-site/worldwatch
git archive origin/codex/pages watch/Worldwatch.mp4 watch/Worldwatch.vtt watch/poster.jpg reports.json hazards.json | tar -x -C output/portfolio-site/worldwatch
node demo/build.mjs --ui-only
node --test demo/data/snapshot.test.mjs
```

Serve the output directory with a static file server and open the worldwatch subdirectory. For example, run `python -m http.server 5179 --bind 127.0.0.1 --directory output/portfolio-site` and open [the local preview](http://127.0.0.1:5179/worldwatch/). To refresh the public reports locally, run `node demo/data/snapshot.mjs output/portfolio-site/worldwatch`.

For a new recording, place the video and poster under `output/pages-media/` as `Worldwatch.mp4` and `poster.jpg`. Place the transcript in `output/worldwatch-demo/Worldwatch-Portfolio.vtt`. Update the chapter markers in `demo/watch/player.js`, then run `node demo/build.mjs` to include the media and refresh both fallback feeds. Publish only the generated site directory. Keep the [source notices](../THIRD_PARTY_NOTICES.md), imagery credits and [territory licenses](../CONFLICT_MAP.md#dates-and-sources) with the site.
