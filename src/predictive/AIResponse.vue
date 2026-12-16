<script setup>
import { computed } from 'vue';

const props = defineProps({ text: { type: String, required: true } });

// The model varies the case and separators of its headings. Leave any
// unrecognized text untouched and retain the original reply for the tracker.
const parts = computed(() => {
  const headings =
    /^(interpretation|alternative|evidence(?: to check)?|what to watch|cooperation|deadlock|reversal)[ \t]*(?:[:—–-]|\r?$)[ \t]*/gim;
  const [intro, ...pairs] = props.text.split(headings);
  const result = intro.trim() ? [{ body: intro.trim() }] : [];
  for (let i = 0; i < pairs.length; i += 2) {
    result.push({ title: pairs[i], body: pairs[i + 1].trim() });
  }
  return result;
});
</script>

<template>
  <div class="ph-answer" role="status">
    <template v-for="(part, index) in parts" :key="index">
      <h3 v-if="part.title">{{ part.title }}</h3>
      <p>{{ part.body }}</p>
    </template>
  </div>
</template>
