<script setup>
import { computed, ref, watch } from 'vue';
import { browserStorage } from '../browserStorage.js';
import { COUNTRY_CENTRES } from '../data/homeCountries.js';
import { countries } from './evidence.js';
import { score, timeLabel, verdicts } from './model.js';
import {
  archiveOrigin,
  newPrediction,
  restorePredictions,
  reviewPrediction,
  trackerKey,
  utcDay,
} from './tracker.js';

const props = defineProps({ draft: Object, items: Map, code: String });
const emit = defineEmits(['place', 'source', 'side']);
const places = Object.entries(countries).filter(
  ([code]) => COUNTRY_CENTRES[code],
);
const storage = browserStorage();
const storageError = ref('');
const records = ref([]);
let snapshot;
try {
  snapshot = storage.getItem(trackerKey);
  records.value = restorePredictions(props.items, JSON.parse(snapshot ?? '[]'));
} catch {
  storageError.value =
    'Could not read this browser’s records. Saving is disabled to protect existing data.';
  records.value = restorePredictions(props.items, []);
}

const find = (id) => records.value.find((record) => record.id === id);
const initial =
  props.draft && !props.draft.id
    ? newPrediction(props.code, props.draft)
    : find(props.draft?.id) || records.value[0] || newPrediction(props.code);
const form = ref({ ...initial });
const evidence = ref('');
const notice = ref('');
const error = ref('');
const seeded = computed(() => form.value.origin === archiveOrigin);
const sourceRecord = computed(() => props.items.get(form.value.itemId));
const stats = computed(() => score(records.value));
const today = utcDay();
const dirty = computed(
  () =>
    evidence.value.trim() ||
    JSON.stringify(form.value) !==
      JSON.stringify(find(form.value.id) || newPrediction(props.code)),
);
function canLeave() {
  return (
    !dirty.value ||
    window.confirm('Discard the unsaved changes to this prediction?')
  );
}
defineExpose({ canLeave });
watch(
  () => form.value.code,
  (value) => emit('place', value),
  { immediate: true },
);

function select(record) {
  if (record?.id && record.id === form.value.id) return emit('side', 'right');
  if (!canLeave()) return;
  form.value = { ...(record || newPrediction(props.code)) };
  evidence.value = error.value = notice.value = '';
  emit('side', 'right');
}
function commit(next, selected, message) {
  try {
    if (storage.getItem(trackerKey) !== snapshot) {
      error.value =
        'Records changed in another tab. Reopen Tracker before editing.';
      return;
    }
    const encoded = JSON.stringify(next);
    storage.setItem(trackerKey, encoded);
    snapshot = encoded;
    records.value = next;
    form.value = { ...selected };
    evidence.value = error.value = '';
    notice.value = message;
  } catch {
    error.value =
      'Your browser could not save these changes. Check storage space and access.';
  }
}
function save() {
  try {
    const value = reviewPrediction(
      form.value,
      find(form.value.id),
      evidence.value,
    );
    const next = form.value.id
      ? records.value.map((row) => (row.id === value.id ? value : row))
      : [value, ...records.value];
    commit(next, value, 'Saved in this browser.');
  } catch (reason) {
    error.value = reason.message;
  }
}
function remove() {
  if (
    seeded.value ||
    !form.value.id ||
    !window.confirm('Delete this prediction and its entire review history?')
  )
    return;
  const next = records.value.filter((row) => row.id !== form.value.id);
  commit(next, next[0] || newPrediction(props.code), 'Prediction deleted.');
}
function download() {
  const json = JSON.stringify(
    { exportedAt: new Date().toISOString(), records: records.value },
    null,
    2,
  );
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([json], { type: 'application/json' }),
  );
  link.download = `predictions-${utcDay()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
</script>

<template>
  <div class="ph-pair">
    <aside class="ph-pane ph-left ph-library">
      <div class="ph-kicker">04 / Tracker</div>
      <h2>Predictions</h2>
      <p
        >{{ stats.open }} open · {{ stats.hits }} confirmed ·
        {{ stats.settled - stats.hits }} contradicted ·
        {{ records.length - stats.open - stats.settled }} inconclusive</p
      >
      <small class="ph-muted"
        >Your rulings across all entries{{
          stats.rate === null
            ? '. No confirmed or contradicted entries yet.'
            : ' · ' +
              stats.rate +
              '% confirmed among ' +
              stats.settled +
              ' decisive rulings.'
        }}</small
      >
      <div class="ph-actions">
        <button class="ph-primary" @click="select()">+ New prediction</button>
        <button @click="download" :disabled="!!storageError"
          >Export JSON</button
        >
      </div>
      <div class="ph-list">
        <button
          class="ph-row"
          v-for="record of records"
          :key="record.id"
          :aria-pressed="record.id === form.id"
          @click="select(record)"
        >
          <span class="ph-byline"
            ><b>{{ countries[record.code] ?? 'Global' }}</b
            ><span>{{ record.status }}</span></span
          >
          <strong>{{ record.claim }}</strong>
          <small>{{ record.origin }} · {{ record.date }}</small>
          <small
            v-if="record.due && record.status === 'Open'"
            :class="{ 'ph-warm': record.due <= today }"
            >Review {{ record.due }}</small
          >
        </button>
      </div>
      <small class="ph-muted"
        >Saved on this browser only. Export includes saved entries and review
        history.</small
      >
    </aside>
    <section class="ph-pane ph-right" :key="form.id">
      <div class="ph-kicker"
        >{{ seeded ? 'Source record' : form.origin }} / {{ form.date }}</div
      >
      <h2>{{
        seeded ? archiveOrigin : form.id ? 'Your prediction' : 'New prediction'
      }}</h2>
      <p v-if="storageError" class="ph-warm" role="alert">{{ storageError }}</p>
      <form @submit.prevent="save" @input="notice = error = ''">
        <template v-if="seeded">
          <p>{{ form.claim }}</p>
          <div
            v-if="form.horizon != null || form.signal != null"
            class="ph-note"
          >
            <template v-if="form.horizon != null">
              <h3>Time horizon</h3>
              <p>{{ form.horizon }}</p>
            </template>
            <template v-if="form.signal != null">
              <h3>What to watch</h3>
              <p>{{ form.signal }}</p>
            </template>
          </div>
          <details>
            <summary>Source details</summary>
            <p class="ph-muted"
              >Paraphrased from a video published {{ form.date }}. The ruling
              and notes below are yours.</p
            >
            <div class="ph-actions">
              <a
                v-if="form.source"
                class="ph-link"
                :href="form.source"
                target="_blank"
                rel="noopener noreferrer"
              >
                <template v-if="form.timestamp != null"
                  >▶ Watch at {{ timeLabel(form.timestamp) }} ↗</template
                >
                <template v-else-if="form.source === sourceRecord?.url"
                  >▶ Watch source ↗</template
                >
                <template v-else>Read source ↗</template>
              </a>
              <button
                type="button"
                class="ph-link"
                @click="emit('source', form.itemId)"
                >View case →</button
              >
            </div>
          </details>
        </template>
        <template v-else>
          <label
            >Prediction
            <textarea
              v-model="form.claim"
              rows="4"
              required
              maxlength="4000"
              placeholder="What observable outcome do you expect, and by when?"
            ></textarea>
          </label>
          <label
            >Country
            <select v-model="form.code">
              <option
                v-for="[code, name] of places"
                :key="code"
                :value="code"
                >{{ name }}</option
              >
            </select>
          </label>
          <button
            v-if="sourceRecord && form.origin === 'AI-assisted'"
            type="button"
            class="ph-link"
            @click="emit('source', form.itemId)"
            >View related case →</button
          >
        </template>
        <label
          >My assumptions and review criteria
          <textarea
            v-model="form.notes"
            rows="3"
            maxlength="10000"
            placeholder="What would confirm or contradict the prediction?"
          ></textarea>
        </label>
        <div class="ph-review">
          <label
            >Review date
            <input type="date" v-model="form.due" :min="form.date" />
          </label>
          <label
            >My ruling
            <select v-model="form.status"
              ><option v-for="status of verdicts" :key="status">{{
                status
              }}</option></select
            >
          </label>
        </div>
        <label
          >Review evidence
          <textarea
            v-model="evidence"
            rows="3"
            maxlength="6000"
            placeholder="Include a source, observation date and reason for your ruling."
          ></textarea>
        </label>
        <div class="ph-actions">
          <button class="ph-primary" :disabled="!!storageError">{{
            form.id ? 'Save review' : 'Save prediction'
          }}</button>
          <button
            type="button"
            v-if="form.id && !seeded"
            @click="remove"
            :disabled="!!storageError"
            >Delete</button
          >
        </div>
        <p v-if="error" class="ph-warm" role="alert">{{ error }}</p>
        <small v-else role="status">{{
          notice ||
          (dirty
            ? 'Unsaved changes. Save before switching tabs.'
            : 'Review dates are personal reminders in this list.')
        }}</small>
      </form>
      <h3 v-if="form.log.length">Review history</h3>
      <div
        v-for="entry of [...form.log].reverse()"
        :key="entry.at"
        class="ph-note"
      >
        <small>{{ entry.at.slice(0, 10) }} UTC · {{ entry.status }}</small>
        <p v-if="entry.evidence">{{ entry.evidence }}</p>
        <p v-if="entry.previousClaim" class="ph-muted"
          >Previously · {{ countries[entry.previousCode] }} ·
          {{ entry.previousClaim }}</p
        >
      </div>
    </section>
  </div>
</template>

<style scoped>
.ph-review {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(132px, 1fr));
  gap: 10px;
}
form label {
  display: block;
  margin: 12px 0 0;
}
form label > :is(input, select, textarea) {
  display: block;
  width: 100%;
  margin-top: 6px;
}
.ph-note p,
.ph-row strong {
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.ph-row strong {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
