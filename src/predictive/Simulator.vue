<script setup>
import { computed, ref, watch } from 'vue';
import { recentGrowth, simulate, strategies } from './model.js';
import { countries } from './evidence.js';
import ScenarioBranches from './ScenarioBranches.vue';
const props = defineProps({
  code: String,
  country: String,
  evidence: Object,
  loading: Boolean,
  item: Object,
});
const emit = defineEmits(['analyze', 'record', 'side']);
const custom = ref(false);
const years = ref(5),
  term = ref(3),
  cost = ref(1),
  strategy = ref(3),
  manual = ref(null);
const partner = ref(props.code === 'US' ? 'CN' : 'US');
const anchor = computed(() => recentGrowth(props.evidence?.growth));
const base = computed(
  () => manual.value ?? Math.max(-20, Math.min(30, anchor.value ?? 2)),
);
const year = new Date().getFullYear();
watch(years, (v) => (term.value = Math.min(v, term.value)));
const choice = computed(() => strategies[strategy.value]);
const result = computed(() =>
  simulate({
    base: base.value,
    shock: cost.value,
    years: years.value,
    duration: term.value,
    strategy: strategy.value,
  }),
);
const axis = computed(() => {
  const all = result.value.paths.flat();
  const max = Math.max(...all, 101),
    min = Math.min(...all, 99);
  return { max, min, y: (v) => 18 + ((max - v) * 132) / (max - min) };
});
const lines = ['Open trade', 'One side raises barriers', 'Both raise barriers'];
const coords = (values) =>
  values
    .map(
      (v, i) =>
        (i ? 'L' : 'M') +
        (42 + (i * 258) / years.value) +
        ' ' +
        axis.value.y(v),
    )
    .join(' ');
const summary = computed(
  () =>
    props.country +
    ' and ' +
    countries[partner.value] +
    '. ' +
    choice.value.name +
    '. Baseline growth ' +
    base.value +
    '% a year. Each side raising barriers subtracts ' +
    cost.value +
    ' percentage points from annual growth in ' +
    props.country +
    ' for ' +
    term.value +
    ' years. Real output index starts at 100 in ' +
    year +
    ' and reaches ' +
    result.value.end.toFixed(1) +
    ' in ' +
    (year + years.value) +
    '.',
);
function track() {
  emit('record', {
    origin: 'Simulation',
    claim:
      'If this trade scenario holds, real GDP in ' +
      props.country +
      ' in ' +
      (year + years.value) +
      ' will be within 2 index points of ' +
      result.value.end.toFixed(1) +
      ' (' +
      year +
      ' = 100).',
    notes:
      summary.value +
      ' Check the policy conditions before scoring. Use World Bank real GDP growth, compounded from the base year.',
    due: year + years.value + 1 + '-12-31',
  });
}
</script>
<template>
  <ScenarioBranches
    v-if="custom"
    :item="item"
    :country="country"
    :evidence="evidence"
    :loading="loading"
    @record="emit('record', $event)"
    @side="emit('side', $event)"
    @trade="custom = false"
  />
  <div class="ph-pair" v-else>
    <aside class="ph-pane ph-left">
      <div class="ph-kicker">03 / Scenario inputs</div>
      <div class="ph-segments"
        ><button aria-pressed="true">Trade model</button
        ><button @click="custom = true">Custom scenario</button></div
      >
      <h2>Trade negotiations</h2>
      <p
        >Explore how two governments’ choices might affect output in
        <b>{{ country }}</b
        >.</p
      >
      <label
        >Trading partner
        <select v-model="partner"
          ><option
            v-for="(name, key) in countries"
            :key="key"
            :disabled="key === code"
            :value="key"
            >{{ name }}</option
          ></select
        >
      </label>
      <h3>Choose a policy pair</h3>
      <div class="ph-grid">
        <button
          v-for="(s, i) in strategies"
          :key="i"
          :aria-pressed="strategy === i"
          @click="strategy = i"
          >{{ s.name }}<b>{{ s.rank[0] }} · {{ s.rank[1] }}</b></button
        >
      </div>
      <small
        >Payoff ranks for {{ code }} · {{ partner }}. A higher rank means a more
        attractive political outcome. Your partner choice informs AI analysis.
        The chart uses the same costs for all partners.</small
      >
      <h3>Time horizon</h3>
      <div class="ph-segments">
        <button
          v-for="n in [1, 5, 10]"
          :key="n"
          :aria-pressed="years === n"
          @click="years = n"
          >{{ n }} {{ n === 1 ? 'year' : 'years' }}</button
        >
      </div>
      <label
        >Annual baseline growth <b>{{ base }}%</b>
        <input
          type="range"
          min="-20"
          max="30"
          step="0.1"
          :value="base"
          @input="manual = Number($event.target.value)"
        />
      </label>
      <small v-if="loading">Loading the historical average…</small>
      <small v-else-if="anchor !== null"
        >World Bank mean of {{ evidence.growth.slice(-5).length }} latest
        observations through {{ evidence.growth.at(-1).year }} ·
        {{ anchor }}%</small
      >
      <small v-else>No historical series. Starting assumption is 2%.</small>
      <button v-if="manual !== null" class="ph-link" @click="manual = null"
        >Reset baseline</button
      >
      <label
        >Growth cost per side <b>{{ cost.toFixed(1) }} pp</b>
        <input v-model.number="cost" type="range" min="0" max="5" step="0.1" />
      </label>
      <label
        >Years affected <b>{{ term }}</b>
        <input
          v-model.number="term"
          type="range"
          min="1"
          :max="years"
          step="1"
          :disabled="years === 1"
        />
      </label>
      <button class="ph-mobile ph-primary" @click="emit('side', 'right')"
        >See results →</button
      >
    </aside>
    <section class="ph-pane ph-right">
      <div class="ph-kicker">What if · {{ country }} · {{ year + years }}</div>
      <h2>{{ choice.name }}</h2>
      <p>{{ choice.detail }}</p>
      <div class="ph-stats">
        <div
          ><strong>{{ result.end.toFixed(1) }}</strong
          ><small>Real GDP · {{ year }} = 100</small></div
        >
        <div
          ><strong>{{ result.gap.toFixed(1) }}%</strong
          ><small>vs. open trade</small></div
        >
      </div>
      <svg
        viewBox="0 0 320 184"
        class="ph-chart"
        role="img"
        aria-label="Real GDP index under three illustrative trade policies"
      >
        <g v-for="v in [axis.min, 100, axis.max]" :key="v">
          <path
            d="M42 0H300"
            :transform="'translate(0 ' + axis.y(v) + ')'"
            stroke="#324454"
            stroke-dasharray="3 3"
          />
          <text
            v-if="v === 100 || Math.abs(axis.y(v) - axis.y(100)) > 13"
            x="0"
            :y="axis.y(v) + 4"
          >
            {{ v.toFixed(0) }}
          </text>
        </g>
        <path
          v-for="(values, i) in result.paths"
          :key="i"
          :d="coords(values)"
          fill="none"
          :stroke="['#58ddcc', '#ffc16c', '#f38287'][i]"
          :stroke-width="choice.impact === i ? 3.5 : 1.5"
        />
        <circle cx="300" :cy="axis.y(result.end)" r="4" fill="white" />
        <text x="42" y="176">{{ year }}</text>
        <text x="274" y="176">{{ year + years }}</text>
      </svg>
      <div
        v-for="(values, i) of result.paths"
        :key="i"
        class="ph-byline ph-legend"
        ><span
          ><i :style="{ background: ['#58ddcc', '#ffc16c', '#f38287'][i] }"></i
          >{{ lines[i] }}</span
        ><b>{{ values.at(-1).toFixed(1) }}</b></div
      >
      <h3>Why choose a costly policy?</h3>
      <p
        >In this game, each side gains one political rank by raising barriers
        regardless of the other’s choice. Both end up at 2 instead of the 3 each
        would get by cooperating.</p
      >
      <details>
        <summary>Model assumptions and limits</summary>
        <p
          >The chart compounds assumed annual growth from a base of 100. For
          each side that raises barriers, subtract the chosen cost in percentage
          points during the affected years. Growth then returns to baseline.</p
        >
        <p
          >The payoffs and trade costs are illustrative. Partners give context
          to the AI discussion. The calculation uses no bilateral trade
          estimates or probabilities. Changing the country updates its growth
          baseline.</p
        >
      </details>
      <div class="ph-actions">
        <button
          :disabled="loading"
          class="ph-primary"
          @click="emit('analyze', summary)"
          >Challenge with AI →</button
        >
        <button :disabled="loading" @click="track">Track scenario</button>
      </div>
      <small>Illustrative model · results depend on your assumptions.</small>
    </section>
  </div>
</template>
