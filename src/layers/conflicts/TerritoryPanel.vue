<script setup>
import { computed } from 'vue';
import {
  wars,
  warIndex,
  dateLabel,
  areaLabel,
  licenseURL,
  legend,
} from './territory.js';
import Glyph from './Symbol.vue';

const props = defineProps({
  war: Object,
  edition: String,
  reports: Array,
  label: String,
  dots: Boolean,
});
const emit = defineEmits(['war', 'edition', 'dots', 'select']);
const mapped = wars.filter((w) => w.map);
const remaining = wars.filter((w) => !w.map);
const map = computed(() => props.war.map);
const model = computed(() => map.value?.license === 'ODbL 1.0');
const download = computed(() =>
  model.value
    ? 'data:application/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(map.value))
    : '',
);
const rows = computed(() => legend(map.value, props.edition));
const changes = computed(() => props.edition === 'changes');
const single = computed(() => map.value?.groups.length === 1);
const totals = computed(
  () => map.value?.flow && (!single.value || changes.value),
);

function open(report) {
  emit('dots', true);
  emit('select', report);
}
</script>

<template>
  <div class="cm-line cm-filters ct-picker">
    <select
      aria-label="Choose war"
      :value="war.id"
      @change="emit('war', $event.target.value)"
    >
      <optgroup :label="'Territorial maps · ' + mapped.length">
        <option v-for="w in mapped" :key="w.id" :value="w.id">{{
          w.name
        }}</option>
      </optgroup>
      <optgroup label="Reports and background">
        <option v-for="w in remaining" :key="w.id" :value="w.id">{{
          w.name
        }}</option>
      </optgroup>
    </select>
    <button
      class="cm-icon"
      aria-label="Recenter on conflict"
      title="Recenter on conflict"
      @click="emit('war', war.id)"
      ><Glyph kind="fit"
    /></button>
  </div>
  <section
    class="ct-main cm-list"
    :key="war.id"
    aria-label="Territory comparison"
  >
    <template v-if="map">
      <div class="ct-caption cm-line">
        <h3>{{ single ? 'Mapped extent' : 'Territorial control' }}</h3>
        <span>{{ model ? 'Model estimate' : 'Historical' }}</span>
      </div>
      <div role="group" aria-label="Map edition" class="ct-editions">
        <button
          v-if="map.old"
          :aria-pressed="edition === 'old'"
          @click="emit('edition', 'old')"
          >{{ dateLabel(map.old.date) }}</button
        >
        <button
          :aria-pressed="edition === 'new'"
          @click="emit('edition', 'new')"
          >{{ dateLabel(map.new.date) }}</button
        >
        <button
          v-if="map.old"
          :aria-pressed="changes"
          @click="emit('edition', 'changes')"
          >Changes</button
        >
      </div>
      <p class="ct-tip" v-if="changes">{{
        single
          ? 'The pale outline shows the earlier M23 extent. Colors show changes.'
          : 'Pale lines trace the earlier map. Color shows which group gained each changed area.'
      }}</p>
      <table class="ct-key">
        <thead v-if="totals">
          <tr
            ><th scope="col">Map change · km²</th
            ><th scope="col">{{ single ? 'Area' : 'Gained' }}</th
            ><th v-if="!single" scope="col">Lost</th></tr
          >
        </thead>
        <tbody>
          <tr v-for="row of rows" :key="row.name">
            <th scope="row"
              ><span
                ><i
                  :style="{
                    border: '1px solid ' + row.color,
                    backgroundColor: row.shaded ? row.color : 'transparent',
                  }"
                />{{ row.name }}</span
              ></th
            >
            <td v-if="totals" class="ct-gain">{{ areaLabel(row.flow[0]) }}</td>
            <td v-if="totals && !single" class="ct-loss">{{
              areaLabel(row.flow[1])
            }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="!rows.length">No change is visible at this map scale.</p>
      <p v-if="map.old" class="ct-tip"
        >Approximate change in shading between dates.
        {{
          single
            ? 'Blank areas have no assigned control.'
            : 'A dash means no measurable change.'
        }}</p
      >
      <div v-if="war.id === 'ukraine'" class="ct-dispatch">
        <h4>Other reporting · 8 Nov – 6 Dec 2026</h4>
        Russia held about 19% of Ukraine at the end of the period, down a net of
        about 73 km² over four weeks.
        <a
          class="cm-link"
          href="https://www.russiamatters.org/news/russia-ukraine-war-report-card/russia-ukraine-war-report-card-dec-8-2026"
          target="_blank"
          rel="noopener noreferrer"
          >Russia Matters ↗</a
        >
      </div>
      <p v-if="!model" class="ct-note">{{ map.note }}</p>
    </template>
    <template v-else>
      <h3>{{ war.id === 'haiti' ? 'Regional estimate' : 'Reports only' }}</h3>
      <div v-if="war.id === 'haiti'" class="ct-dispatch">
        <h4>Port-au-Prince metro area · Sep 2026</h4>
        A UN panel estimated that gangs controlled about 70% of the metropolitan
        area, down from 85% in its earlier estimate.
        <a
          class="cm-link"
          href="https://digitallibrary.un.org/record/4129681/files/S_2026_714-EN.pdf#page=10"
          target="_blank"
          rel="noopener noreferrer"
          >UN panel · paragraph 34 ↗</a
        >
      </div>
      <p class="ct-note"
        >There is no comparable pair of territory maps for {{ war.name }} in
        this collection. Report locations alone cannot establish control.</p
      >
      <a
        class="cm-link"
        :href="war.background"
        target="_blank"
        rel="noopener noreferrer"
        >Conflict background ↗</a
      >
    </template>
    <div class="cm-line ct-toggle">
      <label
        ><input
          type="checkbox"
          :checked="dots"
          @change="emit('dots', $event.target.checked)"
        />Report dots · 7 days</label
      >
      <span>{{ label }} · {{ reports.length }}</span>
    </div>
    <p v-if="model" class="ct-note">{{ map.note }}</p>
    <div v-if="!map" class="ct-reports">
      <p v-if="!reports.length">{{
        label === 'Connecting'
          ? 'Checking news feeds…'
          : 'No recent reports were mapped here.'
      }}</p>
      <button v-for="e in reports" :key="e.id" @click="open(e)"
        ><strong>{{ e.place }} · {{ e.publisher }}</strong
        >{{ e.title }}</button
      >
    </div>
    <details>
      <summary>Sources &amp; coverage</summary>
      <template v-if="map">
        <p
          >Adapted from
          <a
            class="cm-link"
            :href="map.source"
            target="_blank"
            rel="noopener noreferrer"
            >{{ model ? 'VIINA 2.0' : 'Wikimedia Commons' }} ↗</a
          >
          by {{ map.credit.replace(/\.$/, '') }}.
          <a
            class="cm-link"
            :href="licenseURL(map.license)"
            target="_blank"
            rel="noopener noreferrer"
            >{{ map.license }} ↗</a
          ></p
        >
        <p
          ><span v-if="!model && map.id !== 'car'"
            >Each date identifies a map revision. </span
          >Boundaries are generalized on a grid of about {{ map.km }} km. Small
          changes are omitted. Redrawing and classification can affect
          estimates. Shading conveys reported control or extent and has no
          bearing on sovereignty.</p
        >
        <p v-if="model"
          ><a
            class="cm-link"
            :href="download"
            download="ukraine-estimates-2026.json"
            >Download adapted Ukraine data ↓</a
          ></p
        >
        <p v-if="map.id === 'somalia'"
          ><a
            class="cm-link"
            href="https://creativecommons.org/licenses/by-sa/3.0/"
            target="_blank"
            rel="noopener noreferrer"
            >Base map license ↗</a
          ></p
        >
        <p v-if="map.id === 'drc'"
          ><a
            class="cm-link"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            >© OpenStreetMap contributors ↗</a
          ></p
        >
        <p v-if="!single && map.old"
          >Only places assigned a group in both maps count toward gains and
          losses.</p
        >
      </template>
      <p
        >{{ mapped.length }} of {{ wars.length }} conflicts have maps. Selection
        follows the major and minor wars in the
        <a
          class="cm-link"
          :href="warIndex"
          target="_blank"
          rel="noopener noreferrer"
          >15 Dec 2026 index ↗</a
        >. Dots show recent regional reporting, independent of map dates.</p
      >
    </details>
  </section>
</template>
<style src="./territory.css"></style>
