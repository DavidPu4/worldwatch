<script setup>
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  nextTick,
} from 'vue';
import { COUNTRY_CENTRES } from '../data/homeCountries.js';
import { t } from '../i18n/index.js';
import { mappedCases, catalog } from './lectures.js';
import { countries, loadEvidence } from './evidence.js';
import { lookup } from './model.js';
import GlobePins from './GlobePins.vue';
import Atlas from './Atlas.vue';
import Analyst from './Analyst.vue';
import Simulator from './Simulator.vue';
import Tracker from './Tracker.vue';
import Monitor from './Monitor.vue';
import { useNewsMonitor } from './monitor.js';

defineProps({ scene: Object });
const emit = defineEmits(['close']);
const modes = ['Monitor', 'Atlas', 'Analyst', 'Simulator', 'Tracker'];
const mode = ref(
  new URLSearchParams(window.location.search).get('view') === 'atlas'
    ? 'Atlas'
    : 'Monitor',
);
const news = useNewsMonitor();
const newsId = ref('');
const followAlerts = ref(true);
function viewAlert() {
  if (!news.alert || !change('Monitor')) return;
  newsId.value = news.alert.id;
  news.alert = null;
}
const runOnOpen = ref(false);
const focusMode = ref('left');
const items = new Map(catalog.map((item) => [item.id, item]));
const item = ref(mappedCases[0]);
const passage = ref(null);
const code = ref(item.value.code);
const country = computed(() => countries[code.value]);
const evidence = ref(null),
  loading = ref(false),
  refresh = ref(0);
const globe = ref(null),
  transcripts = ref([]),
  draft = ref(null),
  scenario = ref('');
const desk = ref(null),
  activeTrackerPlace = ref(null),
  tracker = ref(null);
const rootController = new AbortController();
const centers = Object.entries(countries).filter(
  ([key]) => COUNTRY_CENTRES[key],
);
const focus = computed(() => {
  if (mode.value === 'Atlas') return item.value.mapped ? item.value : null;
  if (mode.value === 'Tracker' && activeTrackerPlace.value === '') return null;
  const key =
    mode.value === 'Tracker'
      ? activeTrackerPlace.value || code.value
      : code.value;
  const [lat, lon] = COUNTRY_CENTRES[key] ?? [item.value.lat, item.value.lon];
  return {
    region: countries[key],
    code: key,
    id: 'country-' + key,
    title: t('Country of analysis'),
    lat,
    lon,
  };
});
const pins = computed(() => {
  if (mode.value !== 'Atlas') return focus.value ? [focus.value] : [];
  if (!focus.value) return mappedCases;
  return [focus.value, ...mappedCases.filter((x) => x.id !== item.value.id)];
});
const needsData = computed(() => ['Analyst', 'Simulator'].includes(mode.value));
watch([code, needsData, refresh], async ([key, needed], _, cleanup) => {
  evidence.value = null;
  loading.value = needed;
  if (!needed) return;
  const controller = new AbortController();
  cleanup(() => controller.abort());
  try {
    const data = await loadEvidence(key, { signal: controller.signal });
    if (!controller.signal.aborted) evidence.value = data;
  } catch (err) {
    if (!controller.signal.aborted) console.warn(err);
  } finally {
    if (!controller.signal.aborted) loading.value = false;
  }
});
function side(value) {
  focusMode.value = value;
  nextTick(() => {
    const el = Array.from(
      desk.value?.querySelectorAll('.ph-' + value) ?? [],
    ).find((p) => p.getClientRects().length);
    if (el) el.scrollTop = 0;
  });
}
function change(value, analyze = false) {
  if (value !== mode.value && tracker.value && !tracker.value.canLeave())
    return false;
  runOnOpen.value = analyze;
  mode.value = value;
  if (value !== 'Tracker') draft.value = null;
  if (value !== 'Analyst') scenario.value = '';
  side(value === 'Analyst' ? 'right' : 'left');
  return true;
}
function close() {
  if (!tracker.value || tracker.value.canLeave()) emit('close');
}
watch(code, () => {
  scenario.value = '';
});
function choose(entry, result = null, openBrief = true) {
  item.value = items.get(entry.id);
  if (item.value.mapped) code.value = item.value.code;
  passage.value = result;
  if (openBrief) side('right');
}
function selectPin(pin) {
  if (pin.mapped) choose(pin);
  else globe.value?.fly();
}
function record(values) {
  draft.value = { code: code.value, itemId: item.value.id, ...values };
  change('Tracker');
  side('right');
}
function visit(id) {
  if (items.has(id) && change('Atlas')) choose(items.get(id));
}
function listen(ev) {
  if (ev.key === 'Escape' && !ev.isComposing) {
    ev.preventDefault();
    ev.stopPropagation();
    close();
  }
}
onMounted(() => {
  document.body.classList.add('ph-open');
  window.addEventListener('keydown', listen, true);
  desk.value
    ?.querySelector('button[aria-current="page"]')
    ?.focus({ preventScroll: true });
  lookup({}, rootController.signal)
    .then((x) => (transcripts.value = x.ids.filter((id) => items.has(id))))
    .catch(() => {
      transcripts.value = null;
    });
});
onBeforeUnmount(() => {
  document.body.classList.remove('ph-open');
  window.removeEventListener('keydown', listen, true);
  rootController.abort();
});
</script>
<template>
  <div
    class="ph-desk"
    ref="desk"
    :data-side="focusMode"
    :data-mode="mode"
    lang="en"
    dir="ltr"
    @keydown.stop
    @keyup.stop
    @keypress.stop
  >
    <header>
      <div class="ph-brand">
        <svg
          width="33"
          height="33"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="14" />
          <path
            d="M4 16h24M16 2c-9 6-9 22 0 28M16 2c9 6 9 22 0 28M5 8q11 6 22 0M5 24q11-6 22 0"
          />
          <circle r="3" cx="21" cy="16" fill="currentColor" />
        </svg>
        <div
          ><span>Worldwatch · Local AI</span
          ><strong>Predictive History</strong></div
        >
      </div>
      <nav aria-label="Predictive History">
        <button
          v-for="(name, index) of modes"
          :key="name"
          :aria-current="mode === name ? 'page' : undefined"
          @click="change(name)"
        >
          <i
            v-if="!index"
            class="ph-signal"
            :class="{ 'ph-inactive': news.failed || !news.checked }"
          />
          <small v-else>0{{ index }}</small
          >{{ name }}
        </button>
      </nav>
      <button
        class="ph-exit"
        title="Close and keep this map view (Esc)"
        @click="close"
        >Back to globe <span>×</span></button
      >
    </header>
    <Monitor
      v-if="mode === 'Monitor'"
      :scene="scene"
      :feed="news"
      :start-id="newsId"
      :follow="followAlerts"
      @follow="followAlerts = $event"
      @select="newsId = $event"
      @acknowledge="news.alert = null"
      @lost="emit('close')"
    />
    <template v-else>
      <GlobePins
        ref="globe"
        :scene="scene"
        :focus="focus"
        :pins="pins"
        @select="selectPin"
        @lost="emit('close')"
      />
      <div class="ph-location" v-if="focus || mode === 'Atlas'">
        <span v-if="!focus">Apply to</span>
        <button
          v-else
          @click="globe.fly()"
          title="Recenter globe"
          aria-label="Recenter globe"
          >◎</button
        >
        <label v-if="needsData || !focus">
          <select v-model="code" aria-label="Country of analysis">
            <option v-for="[key, name] of centers" :key="key" :value="key">{{
              name
            }}</option>
          </select>
        </label>
        <span v-else>{{ focus.region }}</span>
        <button
          v-if="focus"
          title="Show wider view"
          aria-label="Show wider view"
          @click="globe.fly({ ...focus, height: 14700000 })"
          >−</button
        >
      </div>
      <div class="ph-switch">
        <button :aria-pressed="focusMode === 'left'" @click="side('left')">{{
          {
            Atlas: 'Library',
            Analyst: 'Evidence',
            Simulator: 'Inputs',
            Tracker: 'Predictions',
          }[mode]
        }}</button>
        <button :aria-pressed="focusMode === 'right'" @click="side('right')">{{
          {
            Atlas: 'Brief',
            Analyst: 'Ask AI',
            Simulator: 'Results',
            Tracker: 'Details',
          }[mode]
        }}</button>
      </div>
      <div class="ph-news-toast" v-if="news.alert" role="status">
        <button @click="viewAlert"
          >New alert · {{ news.alert.place }}
          <strong>{{ news.alert.title }}</strong> Show on map →</button
        >
        <button aria-label="Dismiss alert" @click="news.alert = null">×</button>
      </div>
    </template>
    <Atlas
      v-show="mode === 'Atlas'"
      :item="item"
      :passage="passage"
      :transcripts="transcripts"
      @choose="choose"
      @mode="change"
      @analyze="change('Analyst', true)"
      @record="record"
    />
    <Analyst
      v-if="mode === 'Analyst'"
      :run-on-open="runOnOpen"
      :item="item"
      :passage="passage"
      :country="country"
      :evidence="evidence"
      :loading="loading"
      :scenario="scenario"
      @refresh="refresh++"
      @record="record"
      @source="visit"
      @side="side"
    />
    <Simulator
      v-if="mode === 'Simulator'"
      :key="code"
      :item="item"
      :country="country"
      :code="code"
      :evidence="evidence"
      :loading="loading"
      @record="record"
      @analyze="
        (value) => {
          scenario = value;
          change('Analyst');
        }
      "
      @side="side"
    />
    <Tracker
      v-if="mode === 'Tracker'"
      ref="tracker"
      :draft="draft"
      :items="items"
      :code="code"
      @place="activeTrackerPlace = $event"
      @source="visit"
      @side="side"
    />
  </div>
</template>
