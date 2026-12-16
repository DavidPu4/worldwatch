<script setup>
import { computed, ref, watch } from 'vue';
import { mappedCases, catalog } from './lectures.js';
import {
  briefTitle,
  collection,
  atTime,
  timeLabel,
  lookup,
  forecastEntries,
  passageHref,
  passageLabel,
} from './model.js';
import { countries } from './evidence.js';
const props = defineProps({
  item: Object,
  passage: Object,
  transcripts: Array,
});
const emit = defineEmits(['choose', 'mode', 'record', 'analyze']);
const query = ref(''),
  filter = ref('Mapped'),
  matching = ref([]),
  busy = ref(false),
  error = ref('');
const library = new Map(catalog.map((x) => [x.id, x]));
const options = computed(() => ({
  Mapped: mappedCases.length,
  Archive: catalog.length,
  Transcripts: props.transcripts?.length || 0,
}));
const indexed = computed(() => new Set(props.transcripts));
const inText = computed(() => filter.value === 'Transcripts');
const listEl = ref(null);
const forecasts = computed(() => forecastEntries(props.item));
const highlights = ref([]);
const previewStatus = ref('');
const sourceTime = computed(() => props.passage?.start ?? props.item.timestamp);
function countLabel(n) {
  return n + (n === 1 ? ' forecast' : ' forecasts');
}
function switchCollection(name) {
  if (filter.value === name) return;
  filter.value = name;
  query.value = '';
  if (name === 'Mapped' && !props.item.mapped)
    emit('choose', mappedCases[0], null, false);
  else if (name === 'Transcripts' && !indexed.value.has(props.item.id)) {
    const first = catalog.find((x) => indexed.value.has(x.id));
    if (first) emit('choose', first, null, false);
  } else if (props.passage) emit('choose', props.item, null, false);
}
function compare() {
  query.value = '';
  emit('choose', library.get(props.item.relatedId));
}
// Keep the selected row visible when following a citation or switching tabs.
watch(
  [filter, () => props.item.id],
  () => {
    listEl.value
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  },
  { flush: 'post' },
);
// Pin and tracker navigation can open a case outside the active collection.
watch(
  () => props.item.id,
  (id) => {
    if (
      (filter.value === 'Mapped' && !props.item.mapped) ||
      (inText.value && !indexed.value.has(id))
    ) {
      filter.value = 'Archive';
      query.value = '';
    }
  },
);
const rows = computed(() => {
  const key = query.value.toLowerCase().trim();
  const list = filter.value === 'Mapped' ? mappedCases : catalog;
  const entries = list
    .filter((x) => {
      if (inText.value && !indexed.value.has(x.id)) return false;
      if (!key) return true;
      if (inText.value)
        return [briefTitle(x), x.title].some((s) =>
          s.toLowerCase().includes(key),
        );
      return [
        briefTitle(x),
        x.title,
        x.region,
        countries[x.code],
        x.theme,
        x.assessment,
        x.summary,
        x.question,
        ...forecastEntries(x).map((f) => f.claim),
        x.date,
      ]
        .join(' ')
        .toLowerCase()
        .includes(key);
    })
    .map((entry) => ({ entry, count: forecastEntries(entry).length }));
  return inText.value && key ? [...entries, ...matching.value] : entries;
});
watch(
  [() => props.item.id, inText, indexed, () => props.passage],
  async ([id, show, ids, selected], _, cleanup) => {
    highlights.value = [];
    previewStatus.value = '';
    if (!show || !ids.has(id) || selected) return;
    const controller = new AbortController();
    cleanup(() => controller.abort());
    previewStatus.value = 'Finding relevant passages…';
    try {
      const { results } = await lookup(
        {
          id,
          preview: '1',
          q: (props.item.previewTerms || props.item.summary).slice(0, 580),
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      highlights.value = results;
      previewStatus.value = results.length
        ? ''
        : 'No excerpts available for this entry.';
    } catch {
      if (!controller.signal.aborted)
        previewStatus.value =
          'Could not load passages. Open Sources to read the transcript.';
    }
  },
);
watch([query, filter], ([value, selected], _, cleanup) => {
  matching.value = [];
  error.value = '';
  busy.value = false;
  if (selected !== 'Transcripts' || !value.trim()) return;
  const controller = new AbortController();
  busy.value = true;
  const timer = setTimeout(async () => {
    try {
      const { results } = await lookup({ q: value.trim() }, controller.signal);
      if (!controller.signal.aborted)
        matching.value = results
          .filter((p) => library.has(p.id))
          .map((p) => ({ entry: library.get(p.id), match: p }));
    } catch {
      if (!controller.signal.aborted)
        error.value = 'Transcript search is unavailable.';
    } finally {
      if (!controller.signal.aborted) busy.value = false;
    }
  }, 260);
  cleanup(() => {
    clearTimeout(timer);
    controller.abort();
  });
});
</script>
<template>
  <div class="ph-pair">
    <aside class="ph-pane ph-left ph-library">
      <div class="ph-kicker">01 / Atlas</div>
      <h2>Strategy library</h2>
      <input
        type="search"
        maxlength="120"
        aria-label="Search cases"
        v-model="query"
        :placeholder="
          filter === 'Transcripts'
            ? 'Search spoken words…'
            : 'Search by topic, date or place…'
        "
      />
      <div class="ph-segments">
        <button
          v-for="(count, name) in options"
          :key="name"
          :aria-pressed="filter === name"
          @click="switchCollection(name)"
          >{{ name }} <b>{{ count }}</b></button
        >
      </div>
      <div class="ph-list" ref="listEl" :key="filter + query">
        <small v-if="inText">{{
          transcripts === null
            ? 'Local transcript index unavailable.'
            : 'Search spoken words or select a title for excerpts.'
        }}</small>
        <p v-if="!rows.length">{{
          busy
            ? 'Searching…'
            : error || 'No matches. Try a shorter search or switch collections.'
        }}</p>
        <button
          v-for="{ entry, match, count } in rows"
          :key="entry.id + '-' + match?.position"
          class="ph-row"
          :aria-pressed="
            item.id === entry.id &&
            (match ? passage?.position === match.position : !passage)
          "
          @click="emit('choose', entry, match)"
        >
          <span class="ph-byline"
            ><b>{{ collection(entry) }}</b> <span>{{ entry.date }}</span></span
          >
          <strong>{{ briefTitle(entry) }}</strong>
          <small v-if="match"
            >{{ passageLabel(match) }} · {{ match.body }}</small
          >
          <template v-else>
            <small class="ph-abstract">{{ entry.summary }}</small>
            <small v-if="count" class="ph-warm">{{ countLabel(count) }}</small>
            <small v-else-if="entry.basis === 'guide'">Reading guide</small>
          </template>
        </button>
      </div>
      <div class="ph-credit">{{
        filter === 'Mapped'
          ? 'Recent cases · Select a topic or a pin on the globe.'
          : inText
            ? 'Check transcript wording against the recording.'
            : 'Includes historical comparisons and reading guides.'
      }}</div>
    </aside>
    <section
      class="ph-pane ph-right ph-case"
      :key="filter + item.id + '-' + passage?.position"
    >
      <div class="ph-byline"
        ><b>{{
          item.basis === 'guide'
            ? 'Reading guide'
            : item.theme || collection(item)
        }}</b
        ><span>{{ item.date }}</span></div
      >
      <h2>{{ briefTitle(item) }}</h2>
      <div v-if="passage" class="ph-quote">
        <a
          :href="passageHref(item, passage)"
          target="_blank"
          rel="noopener noreferrer"
          >{{ passageLabel(passage) }} ↗</a
        >
        <p>{{ passage.body }}</p>
        <button class="ph-link" @click="emit('analyze')"
          >Analyze passage →</button
        >
      </div>
      <p>{{ item.summary }}</p>
      <small v-if="item.basis === 'guide'"
        >Based on the listed topic. No transcript is available for this
        recording.</small
      >
      <div
        v-if="item.relatedId || (!inText && indexed.has(item.id))"
        class="ph-case-links"
      >
        <button v-if="item.relatedId" class="ph-link" @click="compare"
          >{{ item.relatedLabel }} →</button
        >
        <button
          v-if="!inText && indexed.has(item.id)"
          class="ph-link"
          @click="switchCollection('Transcripts')"
          >Read excerpts →</button
        >
      </div>
      <template v-if="inText && !passage && indexed.has(item.id)">
        <h3>Transcript highlights</h3>
        <small v-if="previewStatus" role="status">{{ previewStatus }}</small>
        <div
          v-for="excerpt in highlights"
          :key="excerpt.position"
          class="ph-quote"
        >
          <a
            :href="passageHref(item, excerpt)"
            target="_blank"
            rel="noopener noreferrer"
            >{{ passageLabel(excerpt) }} ↗</a
          >
          <p>{{ excerpt.body }}</p>
          <button
            class="ph-link"
            @click="
              emit('choose', item, excerpt);
              emit('analyze');
            "
            >Analyze passage →</button
          >
        </div>
      </template>
      <template v-if="forecasts.length">
        <h3 class="ph-warm"
          >{{ countLabel(forecasts.length) }} · {{ item.date }}</h3
        >
        <article v-for="(f, i) in forecasts" :key="f.id" class="ph-forecast">
          <div class="ph-byline ph-warm"
            >0{{ i + 1 }} / {{ f.horizon || 'Archived forecast' }}</div
          >
          <p>{{ f.claim }}</p>
          <details v-if="f.signal">
            <summary>What to watch</summary>
            <p>{{ f.signal }}</p>
          </details>
          <div class="ph-citations">
            <button class="ph-link" @click="emit('record', { id: f.id })"
              >Review in Tracker →</button
            >
            <a
              :href="passageHref(item, f)"
              target="_blank"
              rel="noopener noreferrer"
              >{{ f.anchor ? 'Chapter' : 'Source' }} ↗</a
            >
          </div>
        </article>
      </template>
      <template v-if="item.assessment">
        <h3>Strategic assessment</h3>
        <p>{{ item.assessment }}</p>
      </template>
      <div class="ph-question">{{ item.question }}</div>
      <div class="ph-actions">
        <button class="ph-primary" @click="emit('analyze')"
          >Generate AI brief →</button
        >
        <button @click="emit('mode', 'Simulator')">Simulate</button>
      </div>
      <template v-if="item.actors?.length">
        <h3>Competing interests</h3>
        <p v-for="actor in item.actors" :key="actor.name" class="ph-actor"
          ><b>{{ actor.name }}</b> {{ actor.goal }}</p
        >
      </template>
      <template v-if="item.analogy">
        <h3>Comparison</h3>
        <p>{{ item.analogy }}</p>
      </template>
      <details>
        <summary>Sources · {{ item.date }}</summary>
        <div class="ph-actions">
          <a
            target="_blank"
            rel="noopener noreferrer"
            :href="atTime(item.url, sourceTime)"
            >▶ Original video
            {{ sourceTime != null ? 'at ' + timeLabel(sourceTime) : '' }} ↗</a
          >
          <a
            v-if="item.evidenceUrl"
            :href="item.evidenceUrl"
            target="_blank"
            rel="noopener noreferrer"
            >Read transcript ↗</a
          >
        </div>
        <div class="ph-credit">
          <a
            href="https://www.youtube.com/@PredictiveHistory"
            target="_blank"
            rel="noopener noreferrer"
            >Video collection ↗</a
          >
          ·
          <a
            href="https://github.com/pdrrr3/predictive-history-transcripts"
            target="_blank"
            rel="noopener noreferrer"
            >Transcript archive ↗</a
          >
        </div>
      </details>
    </section>
  </div>
</template>
