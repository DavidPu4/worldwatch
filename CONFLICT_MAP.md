# Conflict Map

Follow the [Worldwatch setup guide](README.md#run-locally), then turn on **Data Layers → Events → Conflict Map** or [open the layer directly](http://127.0.0.1:4173/?conflicts=1&welcome=0&intro=0). On Windows, you can also launch **Open Conflict Map.cmd** after installation. The local server supplies the news feed. A static site alone cannot fetch it.

## Reading the map

- The first view centers on the country with the most reports in the selected period. The feed starts with all regions over 72 hours. Use the region selector or choose 24 hours or 7 days. The fit button reframes the selected reports.
- Red marks an attack report, orange marks clashes and blue marks civilian impacts. A pulse highlights reports published in the past hour. A number counts nearby reports. Several articles can cover the same incident.
- Click a dot or a report to focus the globe. Use the arrows on a grouped report to browse nearby articles. If one report clearly names several affected places, its popup also lets you move between those places. It counts once in the feed. **Compact dots** keeps more nearby places visible as you zoom in. Reports at the same location still share a dot.
- Follow the publisher link to check the original story. Times show publication in UTC. For a forwarded post, the map uses the original post time.
- **Map key & sources** lists the status of each publisher. Minimize the feed to see the normal Context panel with dots still visible. Closing the feed turns off the layer.

## Telegram

Click **Telegram** in Reports or Territory to filter the current selection to articles that link to an individual public Telegram post and any posts received through a paired bot. Click again to restore all sources. The number on the button counts reports in the selected area and time period.

**Publisher links work immediately.** Open a dot to see the article and the public post the publisher links to, when available. A citation can refer to one part of a story. It does not verify the claim. The map reads the article feed without scraping Telegram.

### Forward public posts from your account

1. Open [BotFather](https://t.me/BotFather) in Telegram. Send `/newbot` and follow its prompts. Use a dedicated bot because the app consumes its [update queue](https://core.telegram.org/bots/api#getupdates). A bot using a webhook or another reader can miss updates.
2. Double-click **Connect Telegram.cmd** in this folder. Paste the new token only into that local prompt. The token is hidden as you type. Keep it out of chat and screenshots.
3. Open the bot shown by the helper. Send the displayed `/start` line privately to that bot within three minutes. The helper saves the token and your numeric sender ID in the Git-ignored `.env.local` file. That file is plain text. Keep it private.
4. Restart the local server if it is running, then use **Open Conflict Map.cmd**. In **Reports → Map key & sources**, check **Direct bot feed**. A live status means Telegram responded successfully. It does not guarantee a matching report.
5. Forward a recent public channel post directly to your bot with its source attribution intact. The map checks for updates about every two minutes while active. It ignores ordinary private messages, other senders, protected posts and forwards without a public channel link. Eligible posts appear under **Telegram · @channel**.

### Receive channel posts automatically

For each channel, an administrator must first add the bot. [Telegram sends channel posts to bots that are members](https://core.telegram.org/bots/faq#what-messages-will-my-bot-get). Entering a public username alone does not grant access. If you cannot add a bot to a channel, use forwarding.

In `.env.local` beside `package.json`, add `GEV_TELEGRAM_CHANNELS` with the public usernames, separated by commas. Replace the examples below. If you ran the helper, keep the existing token and owner lines. Manual configuration requires the token and at least one of the other two settings. Omit the owner line to disable forwarding.

```dotenv
GEV_TELEGRAM_BOT_TOKEN=your_dedicated_bot_token
GEV_TELEGRAM_OWNER_ID=your_numeric_telegram_user_id
GEV_TELEGRAM_CHANNELS=@ExampleNews,@ExampleLocal
```

Restart the server after changing settings. Keep these variables server-side without a `VITE_` prefix. To disconnect, remove the Telegram settings and restart the server. The app reads new posts and channel edits. It cannot load a channel's full history or reliably detect deletions. Bot reports are held in server memory and can disappear on restart. Telegram keeps pending updates for [up to 24 hours](https://core.telegram.org/bots/api#getting-updates).

## Territory

Choose **Conflict Map → Territory**, open **Open Territory Map.cmd**, or [open the territory view](http://127.0.0.1:4173/?conflicts=1&territory=1&welcome=0&intro=0). Choose a war in the side panel or use the quick buttons above the globe. The recenter button fits both map editions. You can bookmark a comparison, for example [Yemen’s Changes view](http://127.0.0.1:4173/?conflicts=1&territory=yemen&comparison=changes&welcome=0&intro=0). Automatic suggestions pause during the comparison. Manually enabled layers remain available.

- Select either date to see areas shaded by group. **Changes** outlines the earlier map in a pale line and highlights changed areas in the later group’s color. The table estimates gross gains and losses in square kilometres across the same period. An outline in the key means the group has no visible fill in the selected view. A dash means no change was detected at this resolution.
- **Report dots** shows seven days of recent news even on historical maps. It starts off in Changes to keep small differences visible. **Refresh reports** updates the news only. **Sources & coverage** links to each map and its license.
- The dated maps are bundled with the application. They can lag events considerably. A shift can reflect a redrawn map, a change of legend or a revised estimate. The figures describe selected changes in shading and cannot establish a current front line, sovereignty or a verified total of land captured. Blank areas carry no claim.

### Dates and sources

The selector groups 21 conflicts based on the major and minor wars in the [15 December 2026 index by Wikipedia contributors](https://en.wikipedia.org/w/index.php?title=List_of_ongoing_armed_conflicts&oldid=1391235345). Names and regional scopes are shortened for navigation. Conflicts without comparable editions show their reporting where available.

| Coverage | Earlier | Later | Source |
| --- | --- | --- | --- |
| Ukraine | 1 Jan 2026 | 1 Dec 2026 | [VIINA 2.0](https://github.com/zhukovyuri/VIINA), an aggregate estimate |
| Gaza Strip | 10 Feb 2026 | 15 May 2026 | [Gaza–Israel map](https://commons.wikimedia.org/wiki/File:October_2023_Gaza%E2%88%92Israel_conflict.svg) |
| Yemen | 11 Jan 2026 | 15 Nov 2026 | [Yemeni Civil War](https://commons.wikimedia.org/wiki/File:Yemeni_Civil_War.svg) |
| Sudan | 27 Mar 2026 | 15 Nov 2026 | [War in Sudan](https://commons.wikimedia.org/wiki/File:War_in_Sudan_\(2023\).svg) |
| Syria | 31 Dec 2025 | 12 Sep 2026 | [Syrian Civil War map](https://commons.wikimedia.org/wiki/File:Syrian_Civil_War_map.svg) |
| Myanmar | 31 Oct 2025 | 6 Oct 2026 | [Myanmar civil war](https://commons.wikimedia.org/wiki/File:Myanmar_civil_war.svg) |
| North Kivu, DR Congo | 27 Dec 2024 | 3 Apr 2025 | [M23 map](https://commons.wikimedia.org/wiki/File:M23_Offensive_Map.svg), shared extent only |
| Somalia | 10 Jan 2026 | 28 Feb 2026 | [Somali Civil War](https://commons.wikimedia.org/wiki/File:Map_of_the_Somali_Civil_War.svg) |
| Mali | 24 Nov 2025 | 11 Oct 2026 | [Mali War](https://commons.wikimedia.org/wiki/File:MaliWar.svg) |
| Central African Republic | 12 Nov 2024 | 5 Sep 2025 | [War in Central African Republic](https://commons.wikimedia.org/wiki/File:War_in_Central_African_Republic.svg) |
| Ethiopia | 2 Oct 2026 | 16 Oct 2026 | [Ethiopian Civil War](https://commons.wikimedia.org/wiki/File:Ethiopian_Civil_War_%282020-present%29.svg) |

Haiti includes a [UN panel estimate for the metropolitan area of Port-au-Prince](https://digitallibrary.un.org/record/4129681/files/S_2026_714-EN.pdf#page=10). The percentage applies only to that area and is displayed as text.

The Ukraine adaptation uses VIINA 2.0 by Yuri Zhukov and Natalie Ayers under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The adapted database is available in the Ukraine panel and as the `ukraine` entry in [territories.json](src/layers/conflicts/territories.json) under that license. It uses 8 km equal-area cells with at least 80% area agreement, omitting mixed, unknown and isolated changes. The separate [Russia Matters report](https://www.russiamatters.org/news/russia-ukraine-war-report-card/russia-ukraine-war-report-card-dec-8-2026) uses a different method and period.

The other ten overlays adapt Wikimedia Commons map editions under the individual terms and credits in [the source manifests](scripts/territory) and in each map’s coverage section. CC BY-SA adaptations retain the same license. Dates identify file revisions except for the Central African Republic, where they come from the map captions. The converter registers the area colors on a common grid, clips to Natural Earth outlines and filters small patches. It compares only places assigned a group in both maps. The single M23 extent has separate labels for newly shaded and removed areas. No other group is inferred.

### Rebuilding the dated overlays

The app reads the generated JSON directly. To rebuild from the repository root, use Node 24 with the project dependencies and Python 3.13 with numpy, scipy, rasterio, shapely 2.1 or newer, pyproj, requests and lxml. Run `python -B scripts/territory/build.py` for all comparisons or append one or more IDs such as `gaza yemen`. Original editions are cached in `.cache/territories`. If a file at an upstream URL has changed, the checksum check stops the build. Locate the matching archived edition or review the new edition’s date, projection, legend and credit before updating its manifest. Verify changes against the reference maps and rerun the conflict tests.

## Coverage and limits

The layer polls 28 public RSS feeds and the optional Telegram bot every two minutes while active. Refreshes share the local server cache. It keeps up to 120 recent reports across publishers, with an age limit of seven days. Available history depends on the publishers' feed lengths and how long the server has been running. On upstream errors the server can retain the previous feed for up to an hour. Check the status and time before relying on any item.

The news filters use published headlines, short supporting excerpts and the first nonempty line of a bot post or caption. They skip ambiguous locations, speculation and many non-incident reports. Some English headlines are shortened. Selected Ukrainian reports get a short English label for the reported civilian impact. Coverage varies by region and reports can be incomplete or incorrect. The layer does not independently verify news. Use official guidance for urgent local conditions.

Map positions represent broad city or regional labels rounded to a tenth of a degree. They cannot establish an exact incident location. Sources for these labels include Wikidata, Natural Earth and [GeoNames for West Kordofan](https://www.geonames.org/408659). The news feeds and article validation rules are in `server/providers/conflictReports.js`. The location list and matching rules are in `server/providers/conflictPlaces.js`. The Liveuamap site served as an interaction reference. This layer uses independent publisher feeds and needs no Liveuamap subscription.
