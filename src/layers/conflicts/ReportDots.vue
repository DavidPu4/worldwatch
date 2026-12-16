<script setup>
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import { fromDegrees } from '../../geo/ellipsoid.js';
import { isPointerFree } from '../../data/inputOwnership.js';
import {
  categories,
  clusterPoints,
  placeLabels,
  published,
  reportAtPlace,
  reportLocations,
  hour,
} from './reports.js';
import Glyph from './Symbol.vue';
const props = defineProps({
  renderer: Object,
  reports: Array,
  selected: Object,
  now: Number,
  compact: Boolean,
});
const emit = defineEmits(['select', 'dismiss']);
// A report id stays stable in the feed. Its dots need distinct identities
// even when a refresh changes the order of the places in the article.
const markerId = (e) => JSON.stringify([e.id, e.code, e.lat, e.lon]);
const selectedMarker = computed(
  () => props.selected && markerId(props.selected),
);
const points = computed(() =>
  props.reports.flatMap((article) =>
    reportLocations(article).map((place) => {
      const report = reportAtPlace(article, place);
      return {
        id: markerId(report),
        articleId: article.id,
        report,
        xyz: fromDegrees(place.lon, place.lat, 1000),
      };
    }),
  ),
);
const groups = shallowRef([]);
const center = shallowRef(0);
const labels = computed(() =>
  placeLabels(groups.value, selectedMarker.value, center.value),
);
const anchor = computed(
  () =>
    props.selected && groups.value.find((g) => g.id === selectedMarker.value),
);
// Maintain feed order when switching entries, even though the selected
// marker is drawn first. Zooming separates distinct points automatically.
const nearby = computed(() => {
  const ids = new Set(anchor.value?.ids);
  return points.value.filter((p) => ids.has(p.id));
});
const position = computed(() =>
  nearby.value.findIndex((p) => p.id === selectedMarker.value),
);
const articlePoints = computed(() =>
  points.value.filter((p) => p.articleId === props.selected?.id),
);
const placePosition = computed(() =>
  articlePoints.value.findIndex((p) => p.id === selectedMarker.value),
);
function stepReport(delta) {
  const rows = nearby.value;
  const next = rows[(position.value + rows.length + delta) % rows.length];
  if (next) emit('select', next.report, false);
}
function stepPlace(delta) {
  const rows = articlePoints.value;
  const next = rows[(placePosition.value + rows.length + delta) % rows.length];
  if (next) emit('select', next.report);
}
let off;
let last = '';
function paint() {
  const { canvas, query } = props.renderer;
  const rect = canvas.getBoundingClientRect();
  center.value = rect.left + rect.width / 2;
  const visible = [];
  if (isPointerFree() && !document.body.classList.contains('ph-open')) {
    for (const point of points.value) {
      const spot = query.project(point.xyz);
      if (
        !spot ||
        spot.x < 0 ||
        spot.x > rect.width ||
        spot.y < 0 ||
        spot.y > rect.height ||
        query.isOccluded(point.xyz)
      )
        continue;
      visible.push({
        id: point.id,
        articleId: point.articleId,
        report: point.report,
        x: Math.round(rect.left + spot.x),
        y: Math.round(rect.top + spot.y),
      });
    }
  }
  const key = visible.map((p) => p.id + ' ' + p.x + ' ' + p.y).join('/');
  if (last === key) return;
  last = key;
  groups.value = clusterPoints(
    visible,
    selectedMarker.value,
    props.compact ? 23 : 36,
  );
}
onMounted(() => {
  off = props.renderer.frame.on('postRender', paint);
  paint();
});
watch([points, selectedMarker, () => props.compact], () => {
  last = null;
  paint();
});
onBeforeUnmount(() => off?.());
const dotLabel = (g) =>
  g.report.place +
  ' · ' +
  (g.ids.length > 1 ? g.ids.length + ' reports · ' : '') +
  g.report.title;
</script>
<template>
  <div class="cm-dots" role="group" aria-label="Mapped conflict reports">
    <button
      v-for="group of groups"
      :key="group.id"
      class="cm-dot"
      :data-tone="categories[group.report.category].icon"
      :class="{ 'cm-recent': now - group.report.time < hour }"
      :style="{ left: group.x + 'px', top: group.y + 'px' }"
      :aria-label="dotLabel(group)"
      :title="dotLabel(group)"
      :aria-pressed="selectedMarker === group.id"
      @click="emit('select', group.report)"
    >
      <Glyph :kind="categories[group.report.category].icon" />
      <span v-if="group.ids.length > 1">{{ group.ids.length }}</span>
      <small
        v-if="labels.has(group.id)"
        aria-hidden="true"
        :style="{
          '--offset': labels.get(group.id).dy + 'px',
          '--shift': labels.get(group.id).dx + 'px',
        }"
        >{{ labels.get(group.id).name }}</small
      >
    </button>
  </div>
  <div
    v-if="anchor"
    class="cm-anchor"
    :style="{
      left: anchor.x + 'px',
      top: anchor.y + 'px',
      '--cx': anchor.x + 'px',
      '--cy': anchor.y + 'px',
    }"
  >
    <article
      class="cm-popover"
      :class="{ 'cm-below': anchor.y < 340 }"
      :data-tone="categories[selected.category].icon"
      aria-live="polite"
    >
      <div class="cm-line cm-header-line">
        <span class="cm-kind"
          ><Glyph :kind="categories[selected.category].icon" />{{
            selected.category
          }}</span
        >
        <button
          class="cm-icon"
          aria-label="Close report"
          @click="emit('dismiss')"
          ><Glyph kind="close"
        /></button>
      </div>
      <h3>{{ selected.place }}</h3>
      <div class="cm-precision"
        >{{ selected.precision === 'city' ? 'City' : 'Region' }} estimate<br />
        Published {{ published(selected.time) }}</div
      >
      <p>{{ selected.title }}</p>
      <a
        class="cm-link"
        :href="selected.url"
        rel="noopener noreferrer"
        target="_blank"
        >Source · {{ selected.publisher }} <Glyph kind="link"
      /></a>
      <a
        v-if="selected.telegramUrl && selected.telegramUrl !== selected.url"
        class="cm-link cm-telegram-link"
        :href="selected.telegramUrl"
        target="_blank"
        rel="noopener noreferrer"
        >Telegram post ↗</a
      >
      <p class="cm-detail" v-if="selected.detail">{{ selected.detail }}</p>
      <div v-if="articlePoints.length > 1" class="cm-pager">
        <button
          aria-label="Previous place in this report"
          @click="stepPlace(-1)"
          >‹</button
        >
        <span
          >{{ placePosition + 1 }} of {{ articlePoints.length }} places</span
        >
        <button aria-label="Next place in this report" @click="stepPlace(1)"
          >›</button
        >
      </div>
      <div v-if="nearby.length > 1" class="cm-pager">
        <button aria-label="Previous report here" @click="stepReport(-1)"
          >‹</button
        >
        <span
          >{{ position + 1 }} of {{ nearby.length }}
          {{ anchor.mixed ? 'nearby' : 'here' }}</span
        >
        <button aria-label="Next report here" @click="stepReport(1)">›</button>
      </div>
    </article>
  </div>
</template>
