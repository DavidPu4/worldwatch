# Predictive History in Worldwatch

Follow the [Worldwatch setup guide](README.md#run-locally), then open [Predictive History](http://127.0.0.1:4173/?history=1) or click **Predictive History** in the top toolbar. Escape or **Back to globe** returns to the same map area. You can also [start in the Atlas](http://127.0.0.1:4173/?history=1&view=atlas). On Windows, **Open Predictive History.cmd** starts the server after installation.

The archive, tracker and trade simulator are included in the checkout. Transcript search and local AI require separate downloads, described under [optional features](#optional-features).

## Monitor world events

The **Monitor** tab opens first. Pick a headline or a pin to see the location, time in UTC, and a link to the publisher. **Major** filters for high-priority reports. **Hazards** shows the disaster feed and selected disaster coverage. **Play tour** cycles through the current list every 15 seconds. Use the globe button to return to a wider view.

**Follow alerts** starts on. When a new major or urgent report from the past two hours arrives, the globe moves to the location and opens its popup. If several arrive together, each gets 15 seconds. Switching off follow keeps your view in place. Other Predictive History tabs display a clickable notice without interrupting your work.

Keep the computer awake, online and running the server with Predictive History open for continuous monitoring. The page checks for reports every minute and refreshes when you return. Sources can take longer to update. Open **sources online** at the bottom of the list to check each feed. A failed feed can retain cached reports for up to an hour. A lost server connection pauses updates until the next successful check.

The feed covers a rolling 24 hours. It uses headlines from BBC World, France 24, NPR World, The Guardian and UN News, plus [USGS earthquake reports](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) and [GDACS disaster alerts](https://www.gdacs.org/). News times are publication times. Hazard times refer to events or recent bulletins. Priority is a screening estimate based on wording and hazard data. The feed is selective, can be delayed and can include more than one report about an event.

**Reported epicenter** uses the coordinates published by USGS. **Affected area** indicates a representative point for a regional alert. **City estimate** and **Country reference** use place names in the report and local map data. These markers can be approximate or mistaken. Ambiguous reports may be omitted. Check the linked source before relying on a location.

## Try a question

1. Open **Atlas** and search the mapped collection for **Trade and labor**. Select New Delhi. Read the strategic assessment and click **Generate AI brief**. The local AI will test the case and suggest evidence to watch. Open **Sources** in the Atlas for the original material.
2. To write your own question, choose **Analyst**. The country menu on the map changes the economic data. Try **Incentives**, or describe a current event and ask how it changes the argument. **Analyze locally** runs Qwen3-4B on this PC. Open **Question and sources** under an answer to check the passages used.
3. Under **Simulator**, try **Custom scenario**. Describe a change in labor policy, specify who has an interest and compare the three possible paths. Alternatively, use **Trade model** to run a numerical exercise. Try a 5-year horizon, then change the cost and see how far apart the curves move.
4. Use **Tracker** to record a measurable prediction, the conditions, review date and evidence. Give it a ruling when the evidence is in. The 37 archived forecasts start unrated. Each forecast has its own evidence and review history. Open can also mean nobody has reviewed an older claim. An inconclusive ruling is available for ambiguous or conditional cases.

## Coverage and interpretation

The December 15, 2026 snapshot has 204 entries from the public [videos](https://www.youtube.com/@PredictiveHistory/videos) and [streams](https://www.youtube.com/@PredictiveHistory/streams) tabs. The Atlas opens on 14 recent cases. Pins identify a place central to each discussion or outlook. The Monitor handles live events. The Archive keeps every entry searchable, including older historical comparisons. Every entry has a description and a question. The 15 recordings without transcripts have topic-based reading guides.

The [community transcript collection](https://github.com/pdrrr3/predictive-history-transcripts/tree/f845c1364dbf98114f80bfeb43586ef4c5d9a7fe) provides timed passages for 133 entries. An additional 56 public transcript editions bring local coverage to 189 recordings. **Transcripts** displays up to three highlights per entry. Search the words spoken to find up to 32 matching passages. Follow a timestamp or chapter to check the source, or select **Analyze passage** for a closer reading. The app uses topic headings and replaces the presenter’s name in excerpts with **[speaker]**. External sources retain their original titles and credits. Check the recording before quoting anyone.

The Atlas assessments, comparisons, questions and descriptions of motives are prepared interpretations. Background summaries and archived forecasts paraphrase the original material. **Generate AI brief** tests a hypothesis against the case background and a selected passage or up to two matching passages. The AI considers the archived forecast when a question asks about it. Annual indicators are available for custom questions and scenarios. Reading guides describe the subject and cannot establish what the speaker said. The model cannot open links or review a full recording. Check its conclusions against the evidence.

Economic history comes from the World Bank’s [GDP growth](https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG), [trade share](https://data.worldbank.org/indicator/NE.TRD.GNFS.ZS) and [inflation](https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG) data. The model uses at most the three latest available observations for each indicator. Google News RSS shows up to five economy and trade headlines from the last 14 days for personal reading. Article text and RSS titles stay out of generated analysis. Describe the event in your question for the model to consider it.

## What the trade model measures

The chart starts real GDP at 100 in the current year. Initial baseline growth is the arithmetic mean of up to five recent annual observations, rounded to one decimal place and limited to the slider range. With no series, a labeled 2% starting assumption is used. Change this value to test sensitivity. Each side introducing barriers reduces growth by the chosen number of percentage points for the specified years. The index compounds annually and then resumes baseline growth. A lower level can persist even after the growth rate recovers.

Payoffs are assumed short-term political rankings for an illustrative two-player game. There are no fitted trade elasticities, bilateral exposures or estimated probabilities. The partner name supplies context to the analyst. The quantitative trade model and the AI scenarios are independent exercises.

## Local storage and setup

- Predictions and evidence notes stay in this browser profile at this exact local address. Use **Export JSON** for a copy before clearing browser storage. Export is one-way. AI replies are temporary unless you save a tracker entry.
- The app requests annual indicators and country-specific RSS data over the internet. The AI runs on demand through llama.cpp with Vulkan. It needs no API key and exits after each response. Model files and the runtime occupy about 2.6 GB under the ignored project cache.
- Keep the server on the loopback interface. The standalone development server provides the model, search and evidence routes. The static build alone does not supply them.
- The channel catalog is a snapshot. News and indicators refresh through the local server. Scores reflect your decisions across all entries and exclude open and inconclusive results. The hand-picked sample cannot establish channel-wide accuracy.

## Optional features

**Transcript search** uses Python 3 with SQLite FTS5 and the project's Node.js runtime. From the repository root, run the following commands in order.

```sh
python scripts/predictive-index.py
node scripts/predictive-editions.mjs
```

The scripts build a local search index under `.cache/`. The number of available editions depends on the source websites. Rerun the second command to retry missing editions. The repository contains the catalog and source links. Full transcripts stay out of version control.

**Local AI** uses a Windows x64 machine with a Vulkan-capable GPU. Run the installer from PowerShell if you want the analyst. It downloads the Qwen3-4B model and llama.cpp, checks the recorded hashes, and needs about 2.6 GB of disk space.

```powershell
.\scripts\predictive-model.ps1
```

Restart the development server after installation. The [search status](http://127.0.0.1:4173/api/predictive/search) lists indexed IDs and the [analyst status](http://127.0.0.1:4173/api/predictive/analyze) reports whether the runtime is available.
