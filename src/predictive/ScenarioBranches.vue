<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
import { analysisPrompt, generateAnalysis, briefTitle } from './model.js';
import AIResponse from './AIResponse.vue';

const props = defineProps({
  item: Object,
  country: String,
  evidence: Object,
  loading: Boolean,
});
const emit = defineEmits(['trade', 'record', 'side']);
const premise = ref(
  'A new government in ' +
    props.country +
    ' proposes a large shift in public spending. Its coalition partners disagree over who should pay.',
);
const actors = ref(
  'Government officials want to keep their coalition together. Local leaders want to protect public services.',
);
const years = ref(5),
  answer = ref(''),
  busy = ref(false),
  error = ref('');
const year = new Date().getFullYear();
let request;
watch([premise, actors, years], () => {
  answer.value = '';
  error.value = '';
});
onBeforeUnmount(() => request?.abort());
function situation() {
  return (
    'Horizon ' +
    (year + years.value) +
    ' in ' +
    props.country +
    '. ' +
    premise.value.trim() +
    ' ' +
    actors.value.trim()
  );
}
async function run() {
  request = new AbortController();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90000)]);
  busy.value = true;
  error.value = '';
  answer.value = '';
  const prompt = analysisPrompt({
    country: props.country,
    evidence: props.evidence,
    item: props.item,
    passages: [],
    question:
      'How could this situation develop under three different sets of choices? Use the historical case only as a possible analogy.',
    scenario: situation(),
    today: new Date().toISOString().slice(0, 10),
    branches: true,
  });
  emit('side', 'right');
  try {
    answer.value = await generateAnalysis(prompt, signal);
  } catch (e) {
    if (!request.signal.aborted) error.value = e.message;
  } finally {
    busy.value = false;
  }
}
function track() {
  emit('record', {
    origin: 'AI-assisted',
    claim: '',
    notes:
      situation() + '\nExploratory paths from the local AI\n' + answer.value,
    due: year + years.value + '-12-31',
  });
}
</script>
<template>
  <div class="ph-pair">
    <aside class="ph-pane ph-left">
      <div class="ph-kicker">03 / Scenario inputs</div>
      <div class="ph-segments"
        ><button @click="emit('trade')">Trade model</button
        ><button aria-pressed="true">Custom scenario</button></div
      >
      <h2>What could change?</h2>
      <p>Try a policy decision or an economic shock in {{ country }}.</p>
      <label
        >Starting conditions<textarea
          v-model="premise"
          rows="5"
          maxlength="600"
          :disabled="busy"
        />
      </label>
      <label
        >Who is involved and what do they want?<textarea
          v-model="actors"
          rows="4"
          maxlength="400"
          :disabled="busy"
        />
      </label>
      <h3>Time horizon</h3>
      <div class="ph-segments"
        ><button
          v-for="n in [1, 5, 10]"
          :key="n"
          :disabled="busy"
          :aria-pressed="years === n"
          @click="years = n"
          >{{ n }} {{ n === 1 ? 'year' : 'years' }}</button
        ></div
      >
      <button
        class="ph-primary"
        :disabled="loading || busy || !premise.trim() || !actors.trim()"
        @click="run"
        >{{
          busy
            ? 'Exploring…'
            : loading
              ? 'Loading evidence…'
              : 'Explore three paths →'
        }}</button
      >
    </aside>
    <section class="ph-pane ph-right">
      <div class="ph-kicker">Local AI · {{ country }} · {{ year + years }}</div>
      <h2>Possible futures</h2>
      <p class="ph-muted"
        >The model uses your assumptions, available World Bank indicators and
        the selected case. These paths have no assigned probabilities.</p
      >
      <div class="ph-note">
        <h3>Case background</h3>
        <p>{{ briefTitle(item) }}</p>
        <small>{{
          item.summary ||
          'Only the title is available here. Supply your own context in the starting conditions.'
        }}</small>
      </div>
      <div v-if="busy" role="status"
        ><p>Exploring alternative choices on this computer…</p
        ><button @click="request.abort()">Cancel</button></div
      >
      <p v-else-if="error" role="alert" class="ph-warm">{{ error }}</p>
      <template v-else-if="answer">
        <h3>AI scenarios · verify assumptions</h3>
        <AIResponse :text="answer" />
        <button @click="track">Draft a prediction →</button>
      </template>
      <template v-else>
        <h3>Cooperation</h3
        ><p>What would each side need to give up for a deal?</p>
        <h3>Deadlock</h3><p>Who benefits from keeping the existing rules?</p>
        <h3>Reversal</h3><p>Which new incentive might change the outcome?</p>
      </template>
    </section>
  </div>
</template>
