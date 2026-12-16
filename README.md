<p align="center">
  <img src="public/icons/icon-192.png" alt="Worldwatch globe and orbit" width="96" height="96">
</p>

# Worldwatch

**[Live demo](https://davidpu4.github.io/worldwatch/)** &nbsp;·&nbsp; **[Video demo · 4:28](https://davidpu4.github.io/worldwatch/watch/)** &nbsp;·&nbsp; [GitHub](https://github.com/DavidPu4/worldwatch)

**Explore breaking news, compare territorial maps and track forecasts on a 3D globe.**

Worldwatch groups reports from 28 feeds by location. Select a marker to read the original reporting, compare two map editions to see what changed, or test a trade scenario and save a prediction for later review.

In the browser, select a marker to read a report, compare two [territory maps](https://davidpu4.github.io/worldwatch/#territory), or try the trade simulator in [Predictive History](https://davidpu4.github.io/worldwatch/#atlas). The demo checks USGS, NASA and five publisher feeds every five minutes while visible. Additional stories come from a dated snapshot. The chaptered video covers the full desktop app, including flights, street traffic and local AI.

[Run locally](#run-locally) · [Browser demo](demo/) · [Conflict Map](CONFLICT_MAP.md) · [Predictive History](PREDICTIVE_HISTORY.md) · [Source and license notes](#sources-and-licenses)

## Worldwatch features

| Feature | How it works |
| --- | --- |
| **[Conflict Map](src/layers/conflicts/ConflictMap.vue)** | A Node.js service checks 28 RSS feeds, removes duplicate reports and matches place names to a local gazetteer. Open a marker for the publisher, date and any public Telegram citation. Several places can share a single report. |
| **[Territory](scripts/territory/)** | Compare two dated editions for 11 mapped areas. The Python pipeline aligns the source maps on a common grid and estimates the area that changed hands between editions. The interface shows both dates and the source of each estimate. |
| **[Global monitor](src/predictive/Monitor.vue)** | Follow major headlines, earthquakes and disaster alerts on the globe. Each event distinguishes a reported epicenter from an approximate city or region. |
| **[Predictive History](src/predictive/)** | Explore 204 catalog entries, test alternative scenarios, and record predictions with deadlines, evidence and outcomes. A numerical trade simulator and optional local language model support separate kinds of analysis. |
| **[Telegram connector](server/providers/conflictTelegram.js)** | Read eligible public posts through a dedicated Telegram bot, or follow individual post links cited by publishers without configuring a bot. |

## Run locally

Use **Node.js 24.14 or later in the 24.x series**, or **Node.js 26.x**, with npm and a WebGL-capable browser.

```sh
git clone https://github.com/DavidPu4/worldwatch.git
cd worldwatch
npm ci
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [Worldwatch](http://127.0.0.1:4173/) and keep the terminal running. On Windows, after `npm ci`, you can also double-click **Open Worldwatch.cmd**. The development server supplies the local API routes. A static file host alone cannot run the full project.

### Try it in three steps

1. Open [Conflict Map](http://127.0.0.1:4173/?conflicts=1&welcome=0&intro=0). Pick a region and click a numbered marker to read the reports grouped there.
2. Switch to [Territory](http://127.0.0.1:4173/?conflicts=1&territory=1&welcome=0&intro=0). Choose a conflict and select **Changes** to compare the two dates. The report dots have their own time window.
3. Open [Predictive History](http://127.0.0.1:4173/?history=1). Follow a story in **Monitor**, then use **Tracker** to write a measurable claim and choose a review date.

### Optional features

- [Transcript search and local AI](PREDICTIVE_HISTORY.md#optional-features) require separate downloads. The Windows x64 AI setup runs Qwen3-4B through llama.cpp on a Vulkan-capable GPU.
- [Direct Telegram updates](CONFLICT_MAP.md#telegram) require a bot with channel access or a public post forwarded by the paired user. The standard publisher feeds work without a bot.
- Some imagery and data providers require individual credentials. See [.env.example](.env.example). Keep secrets in local environment files. The project excludes credentials, local caches and model weights from Git.

## Engineering notes

**Vue 3** renders the controls and article cards. **CesiumJS** projects geographic markers onto the globe. **Node.js** handles feed requests, caching and source validation. The [report proxy](server/providers/common/reportProxy.js) shares concurrent requests and distinguishes fresh, cached and unavailable sources. The [place matcher](server/providers/conflictPlaces.js) skips ambiguous locations. The tracker keeps personal notes in browser storage.

Run `npm test` for the repository test suite and `npm run build` to build the frontend. For a focused check of the map and forecast code, use the following command.

```sh
node --import=./build/registerVue.js --import=./src/testSupport/loadCatalogs.mjs --test "src/layers/conflicts/*.test.mjs" "src/predictive/*.test.mjs" "server/providers/conflict*.test.mjs" "server/providers/predictive*.test.mjs" src/tooling/connectTelegram.test.mjs
```

## Sources and licenses

[DavidPu4](https://github.com/DavidPu4) developed the conflict map, territory comparisons, global monitor and prediction tools in this fork.

The [MIT license](LICENSE) covers the source code. Original copyright notices are retained. [Data sources](DATA_SOURCES.md), [third-party notices](THIRD_PARTY_NOTICES.md) and the [territorial map credits](CONFLICT_MAP.md#dates-and-sources) describe separate terms for geographic data, media and derivative maps. The [Predictive History guide](PREDICTIVE_HISTORY.md#coverage-and-interpretation) credits the original channel and transcript sources.

Reports can be delayed or incomplete. Map positions usually identify a city or region. Territorial estimates reflect historical map editions and cannot establish current control. Forecasts and simulations are hypotheses to evaluate.

<details>
<summary>Local hosting and reverse proxy notes</summary>

The default setup binds to the local computer. Read the [security guidance](SECURITY.md) before sharing an instance.

For a trusted reverse proxy listed in `GEV_TRUSTED_PROXY_IPS`, preserve the original host and protocol. Caddy needs `header_up -X-Forwarded-Host` and `header_up -Via` inside `reverse_proxy`. With nginx, use `proxy_set_header Host $http_host;`, `proxy_set_header X-Forwarded-Proto $scheme;` and `proxy_set_header X-Forwarded-For $remote_addr;`. Configure `GEV_ALLOWED_HOSTS` for the hostname. Some features require a direct local connection.

</details>
