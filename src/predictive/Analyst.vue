<script setup>
import { onMounted, onBeforeUnmount, ref, computed, watch } from 'vue';
import { t } from '../i18n/index.js';
import {
  analysisPrompt,
  analystUrl,
  generateAnalysis,
  lookup,
  httpUrl,
  passageHref,
  passageLabel,
  briefTitle,
  neutralText,
} from './model.js';
import { indicators } from './evidence.js';
import AIResponse from './AIResponse.vue';
const props = defineProps({
  runOnOpen: Boolean,
  item: Object,
  passage: Object,
  country: String,
  evidence: Object,
  loading: Boolean,
  scenario: String,
});
const emit = defineEmits(['record', 'source', 'refresh', 'side']);
const labels = {
  growth: 'Real GDP growth',
  trade: 'Trade / GDP',
  inflation: 'Inflation',
};
// Keep headlines verbatim when displayed, and out of the model context.
const headlines = computed(() =>
  (props.evidence?.headlines || []).filter(({ title, publisher }) => {
    const text = title + ' ' + publisher;
    return neutralText(text) === text;
  }),
);
const presets = computed(() => [
  {
    label: t('Compare eras'),
    value:
      'Which part of the argument could explain conditions in ' +
      props.country +
      ' today? Where does the analogy break down?',
  },
  {
    label: t('Incentives'),
    value:
      'Which two groups in ' +
      props.country +
      ' face conflicting incentives, and what could change their choices?',
  },
  {
    label: t('Test a claim'),
    value:
      'Propose a conditional, measurable economic prediction for ' +
      props.country +
      ' over the next year. What evidence could disprove it?',
  },
]);
const prompt = ref(
  props.scenario
    ? 'What could overturn the assumptions of this trade scenario? Explain how each partner might respond.'
    : props.passage
      ? 'What is the central claim in this passage? Test it against a competing explanation and identify the evidence that would settle the question.'
      : props.item.question || presets.value[0].value,
);
const model = ref(null),
  answer = ref(''),
  lastQuestion = ref(''),
  excerpts = ref([]),
  error = ref(''),
  running = ref(false);
let request;
let pendingBrief = props.runOnOpen;
const life = new AbortController();
async function check() {
  try {
    const reply = await fetch(analystUrl, { signal: life.signal });
    if (!reply.ok) throw new Error();
    model.value = await reply.json();
  } catch {
    model.value = { available: false };
  }
}
onMounted(check);
// A brief is requested explicitly from the atlas. Wait for the selected
// country's data and the model check, then run once. Editing takes priority.
watch([model, () => props.loading], ([info, loading]) => {
  if (!pendingBrief || !info || loading) return;
  pendingBrief = false;
  if (info.available) run();
});
watch(
  prompt,
  () => {
    pendingBrief = false;
  },
  { flush: 'sync' },
);
onBeforeUnmount(() => {
  life.abort();
  request?.abort();
});
watch(
  () => props.country,
  () => {
    pendingBrief = false;
    request?.abort();
    prompt.value = presets.value[0].value;
    answer.value = '';
    error.value = '';
    excerpts.value = [];
  },
);
function spark(series) {
  const values = series.slice(-20);
  const max = Math.max(...values.map((p) => p.value)),
    min = Math.min(...values.map((p) => p.value));
  return values
    .map(
      (p, i) =>
        (i ? 'L' : 'M') +
        (
          ((p.year - values[0].year) * 116) /
            Math.max(1, values.at(-1).year - values[0].year) +
          2
        ).toFixed(1) +
        ' ' +
        (max === min ? 17 : 31 - ((p.value - min) * 28) / (max - min)).toFixed(
          1,
        ),
    )
    .join(' ');
}
const stamp = () => new Date().toISOString().slice(0, 10);
async function run() {
  if (!prompt.value.trim() || running.value || props.loading) return;
  pendingBrief = false;
  const controller = (request = new AbortController());
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(90000),
  ]);
  running.value = true;
  error.value = '';
  answer.value = '';
  excerpts.value = [];
  lastQuestion.value = prompt.value.trim();
  try {
    let passages = props.passage ? [props.passage] : [];
    if (!passages.length) {
      const query =
        lastQuestion.value + ' ' + (props.item.theme || briefTitle(props.item));
      const result = await lookup(
        { id: props.item.id, q: query.slice(0, 590), context: '1' },
        signal,
      ).catch(() => null);
      passages = result?.results || [];
    }
    signal.throwIfAborted();
    excerpts.value = passages;
    const body = analysisPrompt({
      country: props.country,
      item: props.item,
      evidence: props.evidence,
      question: lastQuestion.value,
      passages,
      scenario: props.scenario,
      today: stamp(),
    });
    const result = await generateAnalysis(body, signal);
    signal.throwIfAborted();
    answer.value = result;
    emit('side', 'right');
  } catch (e) {
    if (!controller.signal.aborted)
      error.value = signal.aborted
        ? 'Timed out. Try a shorter question.'
        : e.message;
  } finally {
    running.value = false;
  }
}
function track() {
  emit('record', {
    origin: 'AI-assisted',
    claim: '',
    notes: (
      'Question — ' +
      lastQuestion.value +
      '\nLocal model draft · ' +
      stamp() +
      '\n' +
      answer.value
    ).slice(0, 1800),
  });
}
</script>
<template>
  <div class="ph-pair">
    <aside class="ph-pane ph-left">
      <div class="ph-kicker">02 / Evidence</div>
      <h2>{{ country }}</h2>
      <div class="ph-byline"
        ><h3>World Bank · annual</h3
        ><button class="ph-link" :disabled="loading" @click="emit('refresh')"
          >Refresh ↻</button
        ></div
      >
      <p v-if="loading" role="status">Reading indicators and headlines…</p>
      <template v-if="evidence">
        <div v-for="(label, key) in labels" :key="key" class="ph-metric">
          <div>
            <a
              :href="
                'https://data.worldbank.org/indicator/' +
                indicators[key] +
                '?locations=' +
                evidence.code
              "
              target="_blank"
              rel="noopener noreferrer"
              >{{ label }} ↗</a
            >
            <p v-if="evidence[key].length"
              ><strong>{{ evidence[key].at(-1).value.toFixed(1) }}%</strong> ·
              {{ evidence[key].at(-1).year }}</p
            >
            <small v-else>Unavailable</small>
          </div>
          <div v-if="evidence[key].length > 1">
            <svg
              viewBox="0 0 120 34"
              width="106"
              height="32"
              aria-hidden="true"
            >
              <path
                :d="spark(evidence[key])"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
              />
            </svg>
            <small
              >{{ evidence[key].slice(-20)[0].year }} –
              {{ evidence[key].at(-1).year }}</small
            >
          </div>
        </div>
        <details v-if="Object.keys(labels).some((key) => evidence[key].length)">
          <summary>Annual observations</summary>
          <table>
            <thead
              ><tr
                ><th>Year</th><th>Growth</th><th>Trade</th
                ><th>Inflation</th></tr
              ></thead
            >
            <tbody>
              <tr
                v-for="year in [
                  ...new Set(
                    Object.keys(labels).flatMap((key) =>
                      evidence[key].map((p) => p.year),
                    ),
                  ),
                ].sort((a, b) => b - a)"
                :key="year"
              >
                <td>{{ year }}</td
                ><td v-for="(_, key) in labels" :key="key">{{
                  evidence[key]
                    .find((p) => p.year === year)
                    ?.value.toFixed(2) ?? '—'
                }}</td>
              </tr>
            </tbody>
          </table>
        </details>
        <h3>Recent headlines</h3>
        <small>Google News RSS · personal use · past 14 days</small>
        <a
          v-for="article in headlines"
          :key="article.url"
          :href="httpUrl(article.url)"
          class="ph-headline"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ article.title }} ↗
          <small
            >{{ article.publisher }} · {{ article.date.slice(0, 10) }}</small
          >
        </a>
        <p v-for="msg in evidence.errors" :key="msg" class="ph-warm">{{
          msg
        }}</p>
        <small v-if="evidence.fetchedAt"
          >Retrieved {{ new Date(evidence.fetchedAt).toLocaleString() }}</small
        >
      </template>
    </aside>
    <section class="ph-pane ph-right">
      <div class="ph-kicker"
        >Local AI · {{ model?.model || 'Checking model' }}</div
      >
      <h2>{{ answer || running ? 'AI strategy brief' : 'Ask the analyst' }}</h2>
      <button class="ph-link" @click="emit('source', item.id)"
        >{{ briefTitle(item) }} ↗</button
      >
      <p v-if="running" role="status" class="ph-muted"
        >Generating on this computer…</p
      >
      <template v-if="answer">
        <AIResponse :text="answer" />
        <button @click="track">Draft a prediction →</button>
        <details>
          <summary>Question and sources</summary>
          <p>{{ lastQuestion }}</p>
          <p v-for="p in excerpts" :key="p.position ?? p.start">
            <a
              target="_blank"
              rel="noopener noreferrer"
              :href="passageHref(item, p)"
              >{{ passageLabel(p) }} ↗</a
            >
            {{ p.body }}</p
          >
          <small v-if="!excerpts.length"
            >No matching transcript passage. Check the original material in the
            Atlas.</small
          >
        </details>
        <h3>Ask another question</h3>
      </template>
      <p v-if="scenario" class="ph-note">{{ scenario }}</p>
      <p class="ph-muted"
        >The AI compares competing explanations. Ask a custom question to
        include available economic data. Check the conclusions against the
        sources. Headlines stay outside the prompt.</p
      >
      <div class="ph-actions">
        <button
          v-for="p in presets"
          :key="p.label"
          class="ph-chip"
          :disabled="running"
          @click="prompt = p.value"
          >{{ p.label }}</button
        >
      </div>
      <textarea
        v-model="prompt"
        maxlength="600"
        rows="4"
        :disabled="running"
        aria-label="Question for local analyst"
        @keydown.ctrl.enter.prevent="run"
        placeholder="Describe an event or ask a question…"
      ></textarea>
      <div class="ph-actions">
        <button v-if="running" @click="request?.abort()">Cancel</button>
        <button v-else-if="model && !model.available" @click="check"
          >Retry local model</button
        >
        <button
          v-else
          class="ph-primary"
          :disabled="!model || !prompt.trim() || loading"
          @click="run"
          >{{ loading ? 'Loading data…' : 'Analyze locally →' }}</button
        >
        <button class="ph-mobile" @click="emit('side', 'left')"
          >Review data</button
        >
      </div>
      <p v-if="model && !model.available" class="ph-warm"
        >The local model is unavailable. See the Predictive History setup
        guide.</p
      >
      <p v-if="error" role="alert" class="ph-warm">{{ error }}</p>
    </section>
  </div>
</template>
