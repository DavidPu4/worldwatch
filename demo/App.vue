<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { startMap } from './globe.js';
import { hazards, readJSON, usable, kinds } from './feeds.js';
import { pollHeadlines, combine } from './data/direct.js';
import {
  wars,
  legend,
  territoryFeatures,
  dateLabel,
  areaLabel,
  licenseURL,
} from '../src/layers/conflicts/territory.js';
import { mappedCases } from '../src/predictive/lectures.js';
import { briefTitle, simulate } from '../src/predictive/model.js';
const modes = {
  events: 'Monitor',
  territory: 'Territory',
  atlas: 'Predictive History',
};
const requested = location.hash.slice(1);
const tab = ref(Object.hasOwn(modes, requested) ? requested : 'events');
const root = ref(null),
  mode = ref(''),
  filter = ref('all'),
  q = ref(''),
  selected = ref(null),
  nearby = ref([]),
  list = ref(null);
const now = ref(Date.now()),
  checked = ref(0),
  loading = ref(false),
  events = ref([]),
  stamp = ref(0),
  rss = ref(0),
  live = ref([]);
const repo = 'https://github.com/DavidPu4/worldwatch';
const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const time = (t) => fmt.format(new Date(t)) + ' UTC';
const age = (t) => {
  const minutes = Math.max(0, Math.floor((now.value - t) / 60000));
  return minutes < 1
    ? 'Just now'
    : minutes < 60
      ? minutes + 'm ago'
      : minutes < 1440
        ? Math.floor(minutes / 60) + 'h ago'
        : dateLabel(new Date(t).toISOString().slice(0, 10));
};
const filters = ['all', 'news', 'conflict', 'quake', 'nature'];
const archive = mappedCases.map((item) => ({
  ...item,
  kind: 'case',
  time: Date.parse(item.date),
  publisher: 'Predictive History',
  title: briefTitle(item),
  place: item.region,
}));
const pool = computed(() =>
  tab.value === 'atlas'
    ? archive
    : tab.value === 'territory'
      ? []
      : events.value,
);
const filtered = computed(() =>
  pool.value.filter(
    (e) =>
      (filter.value === 'all' || e.kind === filter.value) &&
      [e.place, e.title, e.publisher, e.theme]
        .join(' ')
        .toLowerCase()
        .includes(q.value.trim().toLowerCase()),
  ),
);
let map;
function focus(item, group = []) {
  selected.value = item;
  nearby.value = group;
  map.fly({
    lon: item.lon,
    lat: item.lat,
    height: item.precision === 'country' ? 5400000 : 2150000,
  });
}
function choose(item) {
  const group = filtered.value.filter(
    (e) => e.lat === item.lat && e.lon === item.lon,
  );
  focus(item, group);
}
function reset() {
  selected.value = null;
  nearby.value = [];
  map?.home();
}
async function load() {
  if (loading.value) return;
  loading.value = true;
  const direct = pollHeadlines();
  const [reports, backup] = await Promise.allSettled([
    readJSON('./reports.json'),
    readJSON('./hazards.json'),
  ]);
  const byKind = (data, kind) =>
    data?.events?.filter((e) => e.kind === kind && usable(e)) || [];
  const prior = events.value;
  let headlines = prior.filter(
    (e) => e.kind === 'conflict' || e.kind === 'news',
  );
  if (reports.value?.events && reports.value.updatedAt >= stamp.value) {
    headlines = [
      ...headlines,
      ...['news', 'conflict'].flatMap((k) => byKind(reports.value, k)),
    ];
    stamp.value = reports.value.updatedAt;
  }
  const names = ['quake', 'nature'];
  const cache = names.map((k) =>
    prior.some((e) => e.kind === k)
      ? prior.filter((e) => e.kind === k)
      : byKind(backup.value, k),
  );
  const sort = (a, b) => b.time - a.time;
  events.value = [...combine(headlines, Date.now()), ...cache.flat()].sort(
    sort,
  );
  const [feeds, updated] = await Promise.all([
    Promise.allSettled(names.map(hazards)),
    direct,
  ]);
  rss.value = updated.count;
  live.value = names.filter((_, i) => feeds[i].status === 'fulfilled');
  events.value = [
    ...combine([...updated.events.filter(usable), ...headlines], Date.now()),
    ...feeds.flatMap((r, i) => r.value ?? cache[i]),
  ].sort(sort);
  checked.value = Date.now();
  loading.value = false;
}
const regions = wars.filter((w) => w.map);
const war = ref('ukraine'),
  edition = ref('new');
const current = computed(() => regions.find((r) => r.id === war.value));
const chart = computed(() => current.value.map);
const shading = computed(() =>
  tab.value === 'territory'
    ? territoryFeatures(chart.value, edition.value)
    : [],
);
const key = computed(() => legend(chart.value, edition.value));
function frame() {
  const coords = [];
  for (const item of chart.value.new.areas.concat(chart.value.old.areas)) {
    const geo = item.geometry;
    for (const p of geo.type === 'Polygon'
      ? [geo.coordinates]
      : geo.coordinates)
      coords.push(...p[0]);
  }
  const lon = coords.map((p) => p[0]),
    lat = coords.map((p) => p[1]);
  const range = (a) => Math.max(...a) - Math.min(...a);
  const middle = (a) => Math.min(...a) + range(a) / 2;
  const span = Math.max(
    range(lon) *
      Math.cos((middle(lat) * Math.PI) / 180) *
      Math.max(1, root.value.clientHeight / root.value.clientWidth),
    range(lat) * Math.max(1, root.value.clientWidth / root.value.clientHeight),
  );
  map.fly({
    lon: middle(lon),
    lat: middle(lat),
    height: Math.max(53000, span * 131000),
  });
}
function center() {
  if (tab.value === 'territory') frame();
  else if (selected.value) focus(selected.value, nearby.value);
  else map.home();
}
watch(war, frame);
const desk = ref(false),
  cost = ref(1.5),
  base = ref(3),
  term = ref(3),
  saved = ref([]),
  err = ref('');
const result = computed(() =>
  simulate({
    base: base.value,
    shock: cost.value,
    years: 5,
    duration: term.value,
    strategy: 3,
  }),
);
const palette = ['#63ecda', '#ffc065', '#ff7e76'];
const labels = [
  'Open trade',
  'One side raises barriers',
  'Both raise barriers',
];
const curves = computed(() => {
  const pts = result.value.paths.flat();
  const lo = Math.min(...pts) - 1,
    hi = Math.max(...pts) + 1;
  return result.value.paths.map((arr) =>
    arr
      .map((p, i) => [12 + i * 54, 14 + ((hi - p) / (hi - lo)) * 112].join(','))
      .join(' '),
  );
});
const storage = 'worldwatch:demo:scenario:v1';
function store(next) {
  saved.value = next;
  try {
    localStorage.setItem(storage, JSON.stringify(next));
  } catch {
    err.value = 'Storage blocked. Saved for this visit only.';
  }
}
function save() {
  store(
    [
      {
        id: Date.now(),
        base: base.value,
        cost: cost.value,
        term: term.value,
        value: result.value.end.toFixed(1),
      },
      ...saved.value,
    ].slice(0, 25),
  );
}
function reopen(row) {
  if (
    row.base >= 0 &&
    row.base <= 8 &&
    row.cost >= 0 &&
    row.cost <= 5 &&
    row.term >= 1 &&
    row.term <= 5
  ) {
    base.value = Number(row.base);
    cost.value = Number(row.cost);
    term.value = Number(row.term);
  }
}
function navigate(id) {
  if (tab.value === id) {
    desk.value = false;
    reset();
    center();
    return;
  }
  tab.value = id;
  history.replaceState(null, '', '#' + id);
}
watch(tab, () => {
  q.value = '';
  filter.value = 'all';
  selected.value = null;
  nearby.value = [];
  desk.value = false;
  if (tab.value === 'territory') frame();
  else map?.home();
});
watch([filter, q], () => {
  selected.value = null;
  nearby.value = [];
  if (list.value) list.value.scrollTop = 0;
});
watch([filtered, shading, selected, desk], () => {
  map?.set(desk.value ? [] : filtered.value, shading.value, selected.value?.id);
});
onMounted(() => {
  try {
    const rows = JSON.parse(localStorage.getItem(storage));
    if (Array.isArray(rows))
      saved.value = rows.filter((r) => Number.isFinite(r?.id)).slice(0, 25);
  } catch {}
  map = startMap(
    root.value,
    (items) => {
      if (items.length) focus(items[0], items);
    },
    (m) => {
      mode.value = m;
    },
  );
  map.set(filtered.value, shading.value);
  if (tab.value === 'territory') frame();
  load();
  setInterval(() => (now.value = Date.now()), 1000);
  setInterval(() => {
    if (!document.hidden) load();
  }, 300000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - checked.value > 300000) load();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (desk.value) desk.value = false;
      else reset();
    }
  });
});
</script>

<template>
  <header>
    <a href="./" class="brand"
      ><img
        src="../public/icons/icon-192.png"
        alt=""
        width="42"
        height="42"
      />Worldwatch</a
    >
    <nav aria-label="Workspaces">
      <button
        v-for="(title, id) in modes"
        :key="id"
        :aria-pressed="tab === id"
        @click="navigate(id)"
        >{{ title }}</button
      >
    </nav>
    <div class="links">
      <a href="./watch/" class="tour"
        ><svg viewBox="0 0 24 24"><path d="M6 4l13 8-13 8z" /></svg>Video
        demo</a
      >
      <a
        :href="repo"
        title="View code on GitHub"
        aria-label="View code on GitHub"
        class="source"
        ><svg viewBox="0 0 24 24">
          <path d="m7 6-6 6 6 6m10-12 6 6-6 6m-3-15-4 18" /></svg
        ><span>GitHub</span></a
      >
    </div>
  </header>
  <main>
    <section class="world" ref="root" aria-label="Interactive map">
      <div class="earth"></div>
      <canvas class="overlay"></canvas>
      <div class="clock"
        ><i></i>{{ new Date(now).toISOString().slice(11, 19) }} UTC</div
      >
      <div class="navigator" aria-label="Map controls">
        <button title="Zoom in" aria-label="Zoom in" @click="map.zoom(1.6)"
          >+</button
        >
        <button title="Zoom out" aria-label="Zoom out" @click="map.zoom(0.625)"
          >−</button
        >
        <button title="Recenter" aria-label="Recenter" @click="center"
          ><svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="7" />
            <path d="M12 1v6m0 10v6M1 12h6m10 0h6" /></svg
        ></button>
      </div>
      <div class="caption" v-if="!mode">Loading the globe…</div>
      <div class="caption" v-else-if="tab === 'territory'"
        >{{ chart.name }} ·
        {{
          edition === 'changes' ? 'Changes' : dateLabel(chart[edition].date)
        }}</div
      >
      <div v-else-if="!selected" class="caption"
        >{{ mode === '3D' ? 'Drag to rotate' : 'Drag to pan' }} · Select a
        marker</div
      >
      <small v-if="mode === '2D'" class="flat">2D view · Natural Earth</small>
    </section>
    <aside>
      <template v-if="tab === 'territory'">
        <div class="top"
          ><div class="kicker"
            >Historical maps · {{ regions.length }} comparisons</div
          >
          <h1>Territory</h1>
          <select v-model="war" aria-label="Choose region">
            <option v-for="r in regions" :key="r.id" :value="r.id">{{
              r.map.name
            }}</option>
          </select>
          <div class="editions"
            ><button
              v-for="e in ['old', 'new', 'changes']"
              :key="e"
              @click="edition = e"
              :aria-pressed="edition === e"
              >{{
                e === 'changes' ? 'Changes' : dateLabel(chart[e].date)
              }}</button
            ></div
          >
        </div>
        <article class="scroll">
          <div class="kicker">{{
            edition === 'changes' ? 'Change in mapped area' : 'Map legend'
          }}</div>
          <div class="legend" v-for="entry in key" :key="entry.name">
            <b><i :style="{ background: entry.color }"></i>{{ entry.name }}</b>
            <div v-if="entry.flow && edition === 'changes'" class="amount"
              >+{{ areaLabel(entry.flow[0]) }} km²
              <span v-if="chart.groups.length > 1">
                / −{{ areaLabel(entry.flow[1]) }} km²</span
              ></div
            >
          </div>
          <p v-if="!key.length"
            >No visible change between these map editions.</p
          >
          <p>{{ chart.note }}</p>
          <p
            >Shading reflects estimates on the dates shown. Compare the source
            maps before interpreting a change in area.</p
          >
          <div class="references">
            <a :href="chart.old.url" target="_blank" rel="noopener"
              >Earlier map ↗</a
            >
            ·
            <a :href="chart.new.url" target="_blank" rel="noopener"
              >Later map ↗</a
            >
            <p
              >{{ chart.credit }} ·
              <a
                :href="chart.licenseUrl || licenseURL(chart.license)"
                target="_blank"
                rel="noopener"
                >{{ chart.license }}</a
              ></p
            >
            <a href="./territories.json" download>Map data</a> ·
            <a
              :href="repo + '/blob/main/CONFLICT_MAP.md#dates-and-sources'"
              target="_blank"
              rel="noopener"
              >Methods and credits</a
            >
          </div>
        </article>
      </template>
      <template v-else-if="desk">
        <div class="top"
          ><button class="back" @click="desk = false"
            >← Predictive History</button
          ><h1>Trade simulator</h1></div
        >
        <article class="scroll">
          <div class="kicker">Output index · Year 0 = 100</div>
          <svg
            class="chart"
            viewBox="0 0 294 155"
            role="img"
            aria-label="Modeled output over five years"
          >
            <path d="M12 15H282M12 70H282M12 126H282" stroke="#283e4b" />
            <polyline
              v-for="(curve, i) in curves"
              :points="curve"
              stroke-width="2.8"
              :stroke="palette[i]"
              fill="none"
              :key="i"
            />
            <text
              v-for="i in 6"
              :x="12 + (i - 1) * 54"
              y="150"
              text-anchor="middle"
              :key="i"
            >
              {{ i - 1 }}
            </text>
          </svg>
          <div v-for="(item, i) in labels" :key="i" class="legend compact"
            ><b><i :style="{ background: palette[i] }"></i>{{ item }}</b>
            {{ result.paths[i].at(-1).toFixed(1) }}</div
          >

          <label
            >Annual growth <strong>{{ base }}%</strong
            ><input
              type="range"
              v-model.number="base"
              min="0"
              max="8"
              step=".25"
          /></label>
          <label
            >Cost per side <strong>{{ cost }} pp</strong
            ><input
              type="range"
              v-model.number="cost"
              min="0"
              max="5"
              step=".25"
          /></label>
          <label
            >Years with barriers <strong>{{ term }}</strong
            ><input type="range" v-model.number="term" min="1" max="5"
          /></label>
          <p
            >In this scenario, each side raising barriers subtracts
            {{ cost }} percentage points from annual growth. After five years,
            output with both barriers is {{ Math.abs(result.gap).toFixed(1) }}%
            below open trade.</p
          >
          <button class="primary" @click="save">Save scenario</button>
          <p class="muted">{{
            err || 'Saved in this browser only. This is an illustrative model.'
          }}</p>
          <div class="saved" v-for="row in saved" :key="row.id"
            ><button @click="reopen(row)"
              >{{ row.base }}% · {{ row.cost }} pp · {{ row.term }}y →
              {{ row.value }}</button
            ><button
              @click="store(saved.filter((s) => s.id !== row.id))"
              aria-label="Delete scenario"
              >×</button
            ></div
          >
        </article>
      </template>
      <template v-else-if="selected">
        <div class="top"
          ><button class="back" @click="reset"
            >← Back to
            {{ tab === 'events' ? 'events' : 'case studies' }}</button
          ></div
        >
        <article class="scroll" :key="selected.id">
          <div class="kicker" :style="{ color: kinds[selected.kind].color }"
            >{{ selected.theme || kinds[selected.kind].label }} ·
            {{ selected.place }}</div
          >
          <h2>{{ selected.title }}</h2>
          <p class="muted"
            >{{ selected.publisher }} ·
            {{ selected.date || time(selected.time) }}</p
          >
          <template v-if="selected.kind === 'case'">
            <p>{{ selected.summary }}</p
            ><p>{{ selected.assessment }}</p>
            <blockquote v-if="selected.question">{{
              selected.question
            }}</blockquote>
          </template>
          <p v-else
            >{{ selected.note }}
            {{
              {
                country:
                  'The pin represents the country mentioned in the report.',
                city: 'Approximate city location from the headline.',
                region: 'Approximate region mentioned in the report.',
                epicenter: 'Reported epicenter.',
                'reported location': 'Most recent reported location.',
              }[selected.precision]
            }}</p
          >
          <a class="primary" :href="selected.url" target="_blank" rel="noopener"
            >Open source ↗</a
          >
          <template v-if="nearby.length > 1">
            <h3>At this marker</h3>
            <button
              class="related"
              v-for="e in nearby.filter((e) => e.id !== selected.id)"
              :key="e.id"
              @click="focus(e, nearby)"
              >{{ e.title }}</button
            >
          </template>
        </article>
      </template>
      <template v-else>
        <div class="top">
          <div class="kicker">{{
            tab === 'events' ? 'Global monitor' : 'Predictive History'
          }}</div>
          <div class="title">
            <h1
              >{{ tab === 'events' ? 'World events' : 'Case studies' }}
              <span>{{ filtered.length }}</span></h1
            >
            <button
              v-if="tab === 'events'"
              class="refresh"
              :disabled="loading"
              @click="load"
              title="Refresh feeds"
              aria-label="Refresh feeds"
              ><svg viewBox="0 0 24 24">
                <path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7" /></svg
            ></button>
          </div>
          <button v-if="tab === 'atlas'" @click="desk = true" class="primary"
            >Try the trade simulator <span>→</span></button
          >
          <div class="search"
            ><svg viewBox="0 0 24 24">
              <circle cx="10" cy="10" r="6.6" />
              <path d="m15 15 6 6" /></svg
            ><input
              v-model="q"
              type="search"
              placeholder="Search by topic or place"
              aria-label="Search by topic or place"
          /></div>
          <div v-if="tab === 'events'" class="filters">
            <button
              v-for="k in filters"
              :key="k"
              :aria-pressed="filter === k"
              @click="filter = k"
            >
              <i v-if="k !== 'all'" :style="{ background: kinds[k].color }"></i
              >{{ k === 'all' ? 'All' : kinds[k].label }}
            </button>
          </div>
        </div>
        <div class="scroll stream" ref="list">
          <button
            v-for="e in filtered"
            :key="e.id"
            class="story"
            @click="choose(e)"
          >
            <span class="meta"
              ><span :style="{ color: kinds[e.kind].color }">{{
                e.theme || e.publisher
              }}</span
              ><time>{{ e.date || age(e.time) }}</time></span
            >
            <b>{{ e.title }}</b
            ><span class="location">{{ e.place }} <span>↗</span></span>
          </button>
          <p v-if="!filtered.length" class="empty">{{
            loading
              ? 'Loading reports…'
              : q
                ? 'No matches. Try another place or topic.'
                : 'No events available. Try another filter.'
          }}</p>
        </div>
        <div class="status" v-if="tab === 'events'">
          <span>{{
            loading
              ? 'Refreshing feeds…'
              : live.length
                ? live
                    .map((k) => (k === 'quake' ? 'USGS' : 'NASA'))
                    .join(' + ') +
                  ' · checked ' +
                  new Date(checked).toISOString().slice(11, 16) +
                  ' UTC'
                : 'Hazard feeds unavailable · saved data'
          }}</span>
          <span v-if="rss"
            >{{ rss }} publisher feeds checked ·
            <a
              :href="repo + '/tree/main/demo/data'"
              target="_blank"
              rel="noopener"
              >Sources</a
            ></span
          >
          <span v-if="stamp && Date.now() - stamp < 7 * 86400000"
            >Additional reports · {{ time(stamp) }}</span
          >
        </div>
      </template>
      <footer
        ><a href="./watch/">Watch the full tour</a
        ><a href="./notices.txt" target="_blank" rel="noopener"
          >Credits &amp; licenses</a
        ></footer
      >
    </aside>
  </main>
</template>
