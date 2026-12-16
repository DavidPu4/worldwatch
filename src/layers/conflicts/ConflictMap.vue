<script setup>
import {
  computed,
  ref,
  watch,
  nextTick,
  onBeforeUnmount,
  onMounted,
} from 'vue';
import {
  categories,
  countryName,
  hour,
  overview,
  published,
  reportAge,
  reportLocations,
  reportInPlaces,
  reportAtPlace,
} from './reports.js';
import TerritoryPanel from './TerritoryPanel.vue';
import {
  wars,
  warView,
  territoryFeatures,
  readComparison,
  writeComparison,
} from './territory.js';
import { createTerritoryOverlay } from './territoryOverlay.js';
import ReportDots from './ReportDots.vue';
import Glyph from './Symbol.vue';

const props = defineProps({
  renderer: Object,
  state: Object,
  focusOnOpen: Boolean,
});
const emit = defineEmits(['navigate', 'refresh', 'close', 'count']);
const collapsed = ref(false),
  showSources = ref(false),
  region = ref(''),
  hours = ref(72);
const selectedPlace = ref(null),
  telegramOnly = ref(false),
  compact = ref(true);
const selectedId = ref(''),
  list = ref(null),
  now = ref(Date.now());
let timer;
let initial = props.focusOnOpen;
const query = new URLSearchParams(globalThis.location?.search);
const restored = readComparison(query);
const territory = ref(restored.active);
const warId = ref(restored.id),
  edition = ref(restored.edition),
  dots = ref(true),
  changeDots = ref(false);
const showDots = computed(
  () =>
    !territory.value ||
    (edition.value === 'changes' ? changeDots.value : dots.value),
);
function toggleDots(value) {
  if (edition.value === 'changes') changeDots.value = value;
  else dots.value = value;
  selectedId.value = '';
}
const war = computed(() => wars.find((w) => w.id === warId.value));
const overlay = createTerritoryOverlay(props.renderer);
const hidden = ref(false);
let observer;

function drawTerritory() {
  document.body.classList.toggle(
    'territory-open',
    territory.value && !hidden.value,
  );
  if (!territory.value || hidden.value || !war.value.map) overlay.clear();
  else
    overlay.show(
      territoryFeatures(war.value.map, edition.value),
      edition.value === 'changes'
        ? territoryFeatures(war.value.map, 'old')
        : [],
    );
}
watch([territory, war, edition, hidden], drawTerritory);
watch([territory, warId, edition], ([active, id, mode]) =>
  writeComparison(globalThis, active ? id : null, mode),
);
function chooseWar(id) {
  initial = false;
  selectedId.value = '';
  if (id !== warId.value) edition.value = 'new';
  warId.value = id;
  const { width, height } = props.renderer.canvas.getBoundingClientRect();
  emit('navigate', warView(war.value, width, height));
}
function switchMode(mode) {
  if (mode === territory.value) return;
  initial = false;
  selectedId.value = '';
  showSources.value = false;
  territory.value = mode;
  if (mode) {
    const match = wars.find((w) => w.codes.includes(region.value));
    chooseWar(match?.id ?? warId.value);
  } else {
    region.value = war.value.codes[0];
    hours.value = 168;
  }
}
function reportInView(e) {
  return territory.value
    ? war.value.codes.includes(e.code)
    : !region.value || e.code === region.value;
}
const recent = computed(() =>
  props.state.events.filter(
    (e) => now.value - e.time < 168 * hour && e.time <= now.value,
  ),
);
const areaOptions = computed(() => {
  const keys = new Set(
    recent.value.flatMap((e) => reportLocations(e).map((p) => p.code)),
  );
  if (region.value) keys.add(region.value);
  return [...keys].sort((a, b) => countryName(a).localeCompare(countryName(b)));
});
const scoped = computed(() =>
  recent.value
    .filter(
      (e) => now.value - e.time < (territory.value ? 168 : hours.value) * hour,
    )
    .map((e) => reportInPlaces(e, reportInView))
    .filter(Boolean),
);
const linked = computed(() => scoped.value.filter((e) => e.telegramUrl));
const bot = computed(() =>
  props.state.sources.find((s) => s.name === 'Telegram Bot'),
);
const reports = computed(() =>
  telegramOnly.value ? linked.value : scoped.value,
);
const selected = computed(() =>
  reportAtPlace(
    reports.value.find((e) => e.id === selectedId.value),
    selectedPlace.value,
  ),
);
function filterTelegram() {
  initial = false;
  selectedId.value = '';
  telegramOnly.value = !telegramOnly.value;
  if (list.value) list.value.scrollTop = 0;
  if (territory.value) toggleDots(true);
  else if (telegramOnly.value && reports.value.length) fit();
}
watch(
  () => (showDots.value ? reports.value.length : 0),
  (count) => emit('count', count),
  { immediate: true },
);
const online = computed(
  () => props.state.sources.filter((s) => s.state === 'live').length,
);
const healthy = computed(
  () =>
    online.value &&
    !props.state.failed &&
    now.value - props.state.checked < 5 * 60_000,
);
const label = computed(() =>
  props.state.loading && !props.state.checked
    ? 'Connecting'
    : healthy.value
      ? 'Live'
      : reports.value.length
        ? 'Cached'
        : 'Offline',
);
const listTitle = computed(
  () =>
    reports.value.length +
    (reports.value.length === 1 ? ' report' : ' reports'),
);
function fit(rows = reports.value) {
  initial = false;
  const dest = overview(rows);
  if (dest) emit('navigate', dest);
}
function filter(code, windowHours) {
  region.value = code;
  hours.value = windowHours;
  selectedId.value = '';
  showSources.value = false;
  if (list.value) list.value.scrollTop = 0;
  fit();
}
function select(e, fly = true) {
  initial = false;
  showSources.value = false;
  selectedPlace.value = e;
  selectedId.value = e.id;
  if (fly)
    emit('navigate', {
      lat: e.lat,
      lon: e.lon,
      height: e.precision === 'city' ? 375000 : 620000,
    });
  nextTick(() =>
    list.value
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest' }),
  );
}
function escape() {
  if (showSources.value) showSources.value = false;
  else if (selectedId.value) selectedId.value = '';
  else collapsed.value = true;
}
function cancelFocus() {
  initial = false;
}
watch(
  () => props.state.checked,
  () => {
    now.value = Date.now();
    if (!initial || territory.value) return;
    // Explicit opens start in the busiest reporting area. Background refreshes
    // and session restores must leave an existing camera and selection alone.
    initial = false;
    if (!reports.value.length || document.body.classList.contains('ph-open'))
      return;
    const areas = new Map();
    for (const row of reports.value) {
      if (!areas.has(row.code)) areas.set(row.code, []);
      areas.get(row.code).push(row);
    }
    fit([...areas.values()].sort((a, b) => b.length - a.length)[0]);
  },
);
watch(showDots, (visible) => {
  if (!visible) selectedId.value = '';
});
watch(selected, (e) => {
  if (!e) selectedId.value = '';
});
onMounted(() => {
  const sync = () => {
    hidden.value = document.body.classList.contains('ph-open');
  };
  sync();
  observer = new MutationObserver(sync);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
  if (territory.value) {
    drawTerritory();
    if (!hidden.value && (initial || query.get('conflicts') === '1'))
      chooseWar(warId.value);
  }
  timer = setInterval(() => (now.value = Date.now()), 30_000);
  for (const event of ['pointerdown', 'wheel'])
    props.renderer.canvas.addEventListener(event, cancelFocus, {
      passive: true,
    });
});
onBeforeUnmount(() => {
  observer?.disconnect();
  document.body.classList.remove('territory-open');
  overlay.destroy();
  clearInterval(timer);
  for (const event of ['pointerdown', 'wheel'])
    props.renderer.canvas.removeEventListener(event, cancelFocus);
});
</script>

<template>
  <div
    class="cm-view"
    :class="{ 'cm-compact': compact }"
    lang="en"
    dir="ltr"
    @keydown.esc.stop="escape"
    @keydown.stop
    @keyup.stop
  >
    <ReportDots
      :compact="compact"
      :renderer="renderer"
      :now="now"
      :reports="showDots ? reports : []"
      :selected="selected"
      @select="select"
      @dismiss="selectedId = ''"
    />
    <nav
      v-if="territory && !collapsed"
      class="cm-quick"
      aria-label="Quick war selection"
    >
      <button
        v-for="(text, i) of ['Ukraine', 'Gaza', 'Yemen', 'Iran', 'Sudan']"
        :key="text"
        :aria-pressed="warId === wars[i].id"
        @click="chooseWar(wars[i].id)"
        >{{ text }}</button
      >
    </nav>
    <button
      v-if="collapsed"
      class="cm-mini"
      :aria-label="
        territory ? 'Show territory comparisons' : 'Show Conflict Map reports'
      "
      @click="collapsed = false"
    >
      <span class="cm-light" :class="{ 'cm-dim': !healthy }" /> Conflict Map
      <b>{{ territory ? war.name : reports.length }}</b>
    </button>
    <aside v-else class="cm-panel" aria-label="Conflict Map">
      <header>
        <div class="cm-line">
          <h2>Conflict Map</h2>
          <div class="cm-line cm-buttons">
            <button
              class="cm-icon"
              aria-label="Refresh reports"
              title="Refresh reports"
              :disabled="state.loading"
              @click="emit('refresh')"
              ><Glyph kind="refresh"
            /></button>
            <button
              class="cm-icon"
              aria-label="Minimize conflict feed"
              :title="
                territory ? 'Keep the map visible' : 'Keep dots on the map'
              "
              @click="collapsed = true"
              ><Glyph kind="minus"
            /></button>
            <button
              class="cm-icon"
              aria-label="Turn off Conflict Map"
              title="Turn off Conflict Map"
              @click="emit('close')"
              ><Glyph kind="close"
            /></button>
          </div>
        </div>
        <div class="cm-modes" role="group" aria-label="Conflict map view">
          <button :aria-pressed="!territory" @click="switchMode(false)"
            >Reports</button
          >
          <button :aria-pressed="territory" @click="switchMode(true)"
            >Territory</button
          >
        </div>
        <div v-if="!territory" class="cm-status" role="status">
          <span :class="{ 'cm-dim': !healthy }"
            ><i class="cm-light" />{{ label }}</span
          >
          <template v-if="state.checked"
            >{{ listTitle }} · Checked
            {{ published(state.checked).slice(13) }}</template
          >
          <template v-else-if="state.failed">Feed unavailable</template>
        </div>
        <div v-if="!territory" class="cm-line cm-filters">
          <select
            :value="region"
            aria-label="Conflict region"
            @change="filter($event.target.value, hours)"
          >
            <option value="">All regions</option>
            <option v-for="code in areaOptions" :key="code" :value="code">{{
              countryName(code)
            }}</option>
          </select>
          <div role="group" aria-label="Publication window" class="cm-segments">
            <button
              v-for="n of [24, 72, 168]"
              :key="n"
              :aria-pressed="hours === n"
              @click="filter(region, n)"
              >{{ n === 168 ? '7d' : n + 'h' }}</button
            >
          </div>
          <button
            class="cm-icon"
            aria-label="Fit reports on map"
            title="Fit reports on map"
            :disabled="!reports.length"
            @click="fit()"
            ><Glyph kind="fit"
          /></button>
        </div>
        <div
          v-if="!showSources"
          class="cm-line cm-mark-options"
          role="group"
          aria-label="Report display"
        >
          <button
            class="cm-tg-switch"
            :aria-pressed="telegramOnly"
            @click="filterTelegram"
            title="Only show Telegram posts and articles citing them"
            ><Glyph kind="telegram" />Telegram
            <b>{{ linked.length }}</b></button
          >
          <button
            :aria-pressed="compact"
            @click="compact = !compact"
            title="Separate nearby places with smaller markers"
            ><Glyph kind="dots" />Compact dots</button
          >
        </div>
        <p
          role="status"
          class="cm-tg-hint"
          v-if="territory && telegramOnly && !linked.length"
          >No Telegram reports here this week.
          <button class="cm-link" @click="filterTelegram">Show all</button></p
        >
      </header>
      <TerritoryPanel
        v-if="territory"
        :war="war"
        :edition="edition"
        :reports="reports"
        :dots="showDots"
        :label="label"
        @war="chooseWar"
        @edition="edition = $event"
        @dots="toggleDots"
        @select="select"
      />
      <section
        v-else-if="showSources"
        class="cm-sources"
        aria-label="Report coverage"
      >
        <h3>Map key</h3>
        <div
          class="cm-key"
          v-for="(kind, name) in categories"
          :key="name"
          :data-tone="kind.icon"
          ><Glyph :kind="kind.icon" />{{ name }}</div
        >
        <p
          >Dots mark approximate cities or regions named in published reports. A
          number groups nearby reports. A report naming several places can have
          several dots. Select it to browse the places.</p
        >
        <p
          >Dates refer to publication. Coverage depends on the feeds and place
          names we can match. Headlines may be shortened. Reports may be
          incomplete or unconfirmed.</p
        >
        <h3>Telegram</h3>
        <p
          >The Telegram filter includes articles with a public post link and
          posts delivered directly by a bot. A citation identifies the
          publisher’s source. It does not independently confirm the event.</p
        >
        <div class="cm-line"
          ><span>Direct bot feed</span
          ><span :class="{ 'cm-dim': bot?.state !== 'live' }">{{
            bot?.state ?? 'Not connected'
          }}</span></div
        >
        <p v-if="!bot"
          >Publisher links work immediately. To connect your own bot, see the
          Telegram setup in CONFLICT_MAP.md in the app folder.</p
        >
        <h3>Publishers · checked every 2 min</h3>
        <div class="cm-line" v-for="s of state.sources" :key="s.name"
          ><span>{{ s.name }}</span
          ><span :class="{ 'cm-dim': state.failed || s.state !== 'live' }">{{
            state.failed ? 'unknown' : s.state
          }}</span></div
        >
        <p
          >Place labels use Wikidata and Natural Earth. West Kordofan uses a
          rounded
          <a
            class="cm-link"
            href="https://www.geonames.org/408659"
            target="_blank"
            rel="noopener noreferrer"
            >GeoNames label ↗</a
          >.
        </p>
      </section>
      <section
        ref="list"
        v-else
        class="cm-list"
        aria-label="Latest conflict reports"
      >
        <p class="cm-alert" v-if="state.failed || (state.checked && !healthy)"
          >Updates unavailable.
          {{
            reports.length ? 'Showing earlier reports.' : 'Try refreshing.'
          }}</p
        >
        <div class="cm-blank" v-if="!reports.length">
          <template v-if="state.loading">Checking publishers…</template>
          <template v-else-if="telegramOnly"
            >No Telegram posts or citations for this selection.<button
              class="cm-link"
              @click="filterTelegram"
              >Show all sources →</button
            ></template
          >
          <template v-else-if="!state.failed"
            >No mapped reports in this window.
            <button
              v-if="region || hours < 168"
              class="cm-link"
              @click="filter('', 168)"
              >All regions · 7 days →</button
            >
          </template>
        </div>
        <article
          v-for="e of reports"
          :key="e.id"
          class="cm-report"
          :data-tone="categories[e.category].icon"
          :class="{ 'cm-active': selectedId === e.id }"
        >
          <button :aria-pressed="selectedId === e.id" @click="select(e)">
            <span class="cm-badge"
              ><Glyph :kind="categories[e.category].icon"
            /></span>
            <span class="cm-line">
              <strong
                >{{ e.place
                }}<span v-if="e.locations">
                  · +{{ e.locations.length - 1 }} more</span
                ></strong
              >
              <time
                :datetime="new Date(e.time).toISOString()"
                :title="published(e.time)"
                >{{ reportAge(e.time, now) }}</time
              >
            </span>
            <span class="cm-headline">{{ e.title }}</span>
          </button>
          <a
            class="cm-link"
            target="_blank"
            :href="e.url"
            rel="noopener noreferrer"
            :aria-label="'Source · ' + e.publisher + ' · ' + e.title"
            >{{ e.publisher }} <Glyph kind="link"
          /></a>
          <a
            v-if="e.telegramUrl && e.telegramUrl !== e.url"
            class="cm-link cm-telegram-link"
            :href="e.telegramUrl"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="'Telegram citation · ' + e.title"
            ><Glyph kind="telegram" /> Telegram <Glyph kind="link"
          /></a>
        </article>
      </section>
      <button
        v-if="!territory"
        class="cm-foot cm-line"
        @click="showSources = !showSources"
        :aria-expanded="showSources"
      >
        <span>{{
          showSources ? '← Back to reports' : 'Map key & sources'
        }}</span>
        <span>{{
          state.failed
            ? 'Offline'
            : online + ' / ' + state.sources.length + ' online'
        }}</span>
      </button>
    </aside>
  </div>
</template>
<style src="./conflictMap.css"></style>
