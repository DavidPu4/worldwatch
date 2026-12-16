<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import { age, levels, locationNote, precisionLabels, utc } from './monitor.js';
import GlobePins from './GlobePins.vue';

const props = defineProps({
  scene: Object,
  feed: Object,
  startId: String,
  follow: Boolean,
});
const emit = defineEmits(['lost', 'acknowledge', 'select', 'follow']);
const filter = ref('All');
const globe = ref(null),
  list = ref(null),
  popup = ref(true);
const selected = ref((props.follow && props.feed.alert?.id) || props.startId);
const now = ref(Date.now());
const touring = ref(false);
const checked = computed(
  () => props.feed.sources.filter((s) => s.state === 'live').length,
);
const filtered = computed(() => ({
  All: props.feed.events,
  Major: props.feed.events.filter((e) => e.priority >= 2),
  Hazards: props.feed.events.filter((e) => e.category === 'Disaster'),
}));
const stories = computed(() => filtered.value[filter.value]);
const active = computed(
  () => stories.value.find((e) => e.id === selected.value) || stories.value[0],
);
const focus = computed(
  () => active.value && { ...active.value, height: 11200000 },
);
const pins = computed(() =>
  active.value
    ? [active.value, ...stories.value.filter((e) => e.id !== active.value.id)]
    : [],
);
const currentIndex = computed(() => stories.value.indexOf(active.value));
const notice = computed(() =>
  props.feed.alert && props.feed.alert.id !== active.value?.id
    ? props.feed.alert
    : null,
);
const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});
const iso = (t) => new Date(t).toISOString();
let clock, nextTour;
function show(item, manual = true) {
  if (!item) return;
  if (manual) touring.value = false;
  if (item.id === active.value?.id) globe.value?.fly();
  selected.value = item.id;
  popup.value = true;
  if (item.id === props.feed.alert?.id) emit('acknowledge');
}
function step(n, manual = true) {
  const all = stories.value;
  if (all.length)
    show(all[(currentIndex.value + n + all.length) % all.length], manual);
}
function setFilter(name) {
  if (filter.value === name) return;
  touring.value = false;
  filter.value = name;
  selected.value = stories.value[0]?.id;
  popup.value = true;
  if (list.value) list.value.scrollTop = 0;
}
function showAlert(item, manual = true) {
  if (!stories.value.some((e) => e.id === item.id)) filter.value = 'All';
  show(item, manual);
  nextTour = Date.now() + 15000;
}
function zoom() {
  if (!focus.value) return;
  touring.value = false;
  const height = {
    point: 350000,
    area: 2200000,
    city: 720000,
    country: 4700000,
  }[active.value.precision];
  globe.value.fly({ ...focus.value, height });
  popup.value = true;
}
function wide() {
  touring.value = false;
  globe.value.fly();
  popup.value = true;
}
function toggleTour() {
  touring.value = !touring.value;
  if (touring.value) {
    popup.value = true;
    nextTour = Date.now() + 15000;
  }
}
function tick() {
  now.value = Date.now();
  if (touring.value && !document.hidden && now.value >= nextTour) {
    step(1, false);
    nextTour = now.value + 15000;
  }
}
watch([() => props.feed.alert, () => props.follow], ([event, follow]) => {
  if (event && follow) showAlert(event, false);
});
watch(
  () => active.value?.id,
  (id) => {
    if (stories.value.length < 2) touring.value = false;
    if (!id) return;
    selected.value = id;
    emit('select', id);
    popup.value = true;
    nextTick(() => {
      const row = list.value?.querySelector('[aria-pressed="true"]');
      row?.scrollIntoView?.({ block: 'nearest' });
    });
  },
  { immediate: true },
);
onMounted(() => {
  if (props.feed.alert?.id === active.value?.id) emit('acknowledge');
  clock = setInterval(tick, 1000);
});
onBeforeUnmount(() => clearInterval(clock));
</script>

<template>
  <div class="ph-monitor">
    <GlobePins
      ref="globe"
      :scene="scene"
      :pins="pins"
      :focus="focus"
      news
      @select="show"
      @lost="emit('lost')"
    >
      <article
        v-if="active && popup"
        :key="active.id"
        class="ph-story-popup"
        :data-level="active.priority"
        aria-live="polite"
      >
        <div class="ph-story-meta">
          <b>{{
            active.priority > 1 ? levels[active.priority] : active.category
          }}</b>
          <span>{{ date.format(active.time) }} · {{ utc(active.time) }}</span>
          <button
            aria-label="Close news popup"
            @click="
              popup = false;
              touring = false;
            "
            >×</button
          >
        </div>
        <strong>{{ active.title }}</strong>
        <div class="ph-story-place" :title="precisionLabels[active.precision]">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
          <span>{{
            active.precision === 'point' ? 'Epicenter' : active.place
          }}</span>
          <span>{{ locationNote(active) }}</span>
        </div>
        <div class="ph-story-foot">
          <a :href="active.url" target="_blank" rel="noopener noreferrer"
            >{{ active.publisher }} ↗</a
          >
          <button class="ph-link" @click="zoom">Zoom in <span>＋</span></button>
        </div>
      </article>
    </GlobePins>

    <aside class="ph-pane ph-left ph-wire">
      <div class="ph-wire-heading">
        <div>
          <div class="ph-wire-kicker"
            >World events <span>/</span> Last 24 hours</div
          >
          <h2>Breaking news</h2>
        </div>
        <button
          aria-label="Refresh news"
          title="Refresh news"
          @click="feed.refresh"
          :disabled="feed.loading"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 10a8 8 0 1 0-1.2 6M20 4v6h-6" />
          </svg>
        </button>
      </div>
      <div class="ph-segments">
        <button
          v-for="(items, name) in filtered"
          :key="name"
          :aria-pressed="filter === name"
          @click="setFilter(name)"
          >{{ name }} <b>{{ items.length }}</b></button
        >
      </div>
      <p v-if="feed.failed" class="ph-warm" role="status">{{
        feed.events.length
          ? 'Updates paused. Showing earlier reports.'
          : 'Feeds unavailable. Retrying in one minute.'
      }}</p>
      <div ref="list" class="ph-list" aria-label="Recent world events">
        <template v-if="!stories.length">
          <p v-if="feed.loading" role="status"
            >Checking news and disaster feeds…</p
          >
          <p v-else-if="!feed.failed"
            >No matching reports in the past 24 hours.</p
          >
          <button
            v-if="filter !== 'All'"
            class="ph-link"
            @click="setFilter('All')"
            >Show all reports →</button
          >
        </template>
        <button
          v-for="event in stories"
          :key="event.id"
          class="ph-row ph-wire-row"
          :aria-pressed="active?.id === event.id"
          :data-level="event.priority"
          @click="show(event)"
        >
          <span class="ph-byline">
            <b>{{
              event.precision === 'point' ? 'Earthquake' : event.place
            }}</b>
            <time :datetime="iso(event.time)" :title="iso(event.time)">{{
              age(event.time, now)
            }}</time>
          </span>
          <strong>{{ event.title }}</strong>
          <span class="ph-wire-credit"
            ><span v-if="event.priority > 1" class="ph-priority">{{
              levels[event.priority]
            }}</span
            >{{ event.publisher }} <i />
            {{ precisionLabels[event.precision] }}</span
          >
        </button>
      </div>
      <details class="ph-sources">
        <summary>
          <span :class="{ 'ph-warm': checked !== feed.sources.length }"
            >{{ checked }}/{{ feed.sources.length || '…' }} sources online</span
          >
          <span>{{
            feed.loading
              ? 'Checking…'
              : feed.checked
                ? 'Checked ' + utc(feed.checked)
                : 'Waiting'
          }}</span>
        </summary>
        <div>
          <p
            >Feeds refresh every 1–5 minutes. Importance is estimated from
            headlines and official alert levels.</p
          >
          <p
            >News pins refer to named cities or countries. Only reported
            epicenters use point coordinates. Other disaster markers represent
            an affected area.</p
          >
          <div
            class="ph-byline"
            v-for="source in feed.sources"
            :key="source.name"
          >
            <b>{{ source.name }}</b>
            <span
              >{{ source.state }}
              {{ source.at ? '· ' + utc(source.at) : '' }}</span
            >
          </div>
        </div>
      </details>
    </aside>

    <div class="ph-global-tools">
      <div class="ph-world-clock">
        <span
          class="ph-signal"
          :class="{ 'ph-inactive': feed.failed || !checked }"
        />
        {{ feed.failed ? 'Offline' : checked ? 'Live' : 'Connecting' }}
        <time :datetime="iso(now)"
          >{{ date.format(now) }} · {{ iso(now).slice(11, 19) }} UTC</time
        >
      </div>
      <button
        class="ph-follow"
        role="switch"
        :aria-checked="follow"
        @click="emit('follow', !follow)"
        title="Automatically focus on new major and urgent reports"
      >
        <i />Follow alerts
      </button>
    </div>
    <button v-if="notice" class="ph-news-toast" @click="showAlert(notice)"
      >New alert · {{ notice.place }} →</button
    >
    <div v-if="active" class="ph-map-controls">
      <button
        @click="step(-1)"
        :disabled="stories.length < 2"
        aria-label="Previous report"
        >‹</button
      >
      <button
        @click="toggleTour"
        :aria-pressed="touring"
        :disabled="stories.length < 2"
        class="ph-tour"
        title="Cycle through reports every 15 seconds"
      >
        <svg v-if="touring" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 2h3v12H3zM10 2h3v12h-3z" />
        </svg>
        <svg v-else viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 1l11 7-11 7z" />
        </svg>
        {{ touring ? 'Pause tour' : 'Play tour' }}
      </button>
      <span>{{ currentIndex + 1 }} / {{ stories.length }}</span>
      <button
        @click="step(1)"
        :disabled="stories.length < 2"
        aria-label="Next report"
        >›</button
      >
      <button
        @click="wide"
        aria-label="Recenter world view"
        title="Recenter world view"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <ellipse cx="12" cy="12" rx="3.5" ry="8" />
          <path d="M4 12h16" />
        </svg>
      </button>
    </div>
  </div>
</template>
