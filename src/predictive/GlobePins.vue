<script setup>
import { onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue';
import { fromDegrees } from '../geo/ellipsoid.js';
import { stopFollowing } from '../data/followed.js';
import { announceNavigationAuthority } from '../navigationPolicy.js';
import { prefersReducedMotion } from '../reducedMotion.js';
import { claimPointer, releasePointer } from '../data/inputOwnership.js';
import { briefTitle } from './model.js';

const props = defineProps({
  scene: Object,
  focus: Object,
  pins: Array,
  news: Boolean,
});
const emit = defineEmits(['select', 'lost']);
const { renderer, viewer } = props.scene;
const { camera, frame, canvas, query } = renderer;
const pinLayer = ref(null);
const anchor = ref(null);
let off,
  lease,
  nodes = [];
function paint() {
  const rect = canvas.getBoundingClientRect();
  const taken = [];
  if (anchor.value && !nodes.length) anchor.value.hidden = true;
  for (const node of nodes) {
    const { el, point } = node;
    const screen = query.project(point);
    const visible =
      screen &&
      !query.isOccluded(point) &&
      (!props.news ||
        (screen.x >= 0 &&
          screen.y >= 0 &&
          screen.x <= rect.width &&
          screen.y <= rect.height)) &&
      !taken.some((s) => Math.hypot(screen.x - s.x, screen.y - s.y) < 29);
    el.hidden = !visible;
    const popup = node === nodes[0] && anchor.value;
    if (popup) popup.hidden = !visible;
    if (!visible) continue;
    taken.push(screen);
    el.style.transform =
      'translate3d(' +
      Math.round(rect.left + screen.x) +
      'px,' +
      Math.round(rect.top + screen.y) +
      'px,0)';
    if (popup) {
      popup.style.transform = el.style.transform;
      // Retain the pointer over the geographic anchor when the user pans.
      const half = Math.min(182, (rect.width - 24) / 2);
      const dx =
        Math.max(half + 10, Math.min(screen.x, rect.width - half - 10)) -
        screen.x;
      popup.style.setProperty('--card-shift', Math.round(dx) + 'px');
      popup.classList.toggle(
        'ph-under',
        screen.y < 290 && screen.y < rect.height / 2 - 12,
      );
    }
  }
}
function assign() {
  if (!pinLayer.value) return;
  nodes = Array.from(pinLayer.value.children, (el, i) => {
    const { lon, lat } = props.pins[i];
    return { el, point: fromDegrees(lon, lat, 1200) };
  });
  paint();
}
function fly(target = props.focus) {
  if (!target) return;
  stopFollowing(viewer);
  announceNavigationAuthority('predictive-history');
  const { lon, lat } = target;
  const height = target.height || 6150000;
  camera.flyTo(
    { lat, lon, height },
    {
      orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
      durationS: prefersReducedMotion() ? 0 : 1.35,
    },
  );
}
onMounted(() => {
  lease = claimPointer('predictive-history', { onLost: () => emit('lost') });
  off = frame.on('postRender', paint);
  assign();
  fly();
});
watch(
  () => props.pins,
  () => nextTick(assign),
);
watch(
  [() => props.focus?.id, () => props.focus?.lat, () => props.focus?.lon],
  () => fly(),
);
onBeforeUnmount(() => {
  off?.();
  releasePointer(lease);
});
defineExpose({ fly });
</script>
<template>
  <div ref="pinLayer" class="ph-pins" :class="{ 'ph-news-pins': news }">
    <button
      v-for="(pin, i) in pins"
      :key="pin.id"
      :class="{ 'ph-focused': i === 0 && !!focus }"
      :title="
        news
          ? pin.place + ' · ' + pin.title
          : pin.region + ' · ' + briefTitle(pin)
      "
      :aria-label="
        news
          ? pin.place + ' · ' + pin.title
          : pin.region + ' · ' + briefTitle(pin)
      "
      :data-level="pin.priority"
      :data-precision="pin.precision"
      @click="emit('select', pin)"
    >
      <span v-if="i === 0 && focus && !news">{{ pin.region }}</span>
    </button>
  </div>
  <div v-if="news" ref="anchor" class="ph-event-anchor" hidden><slot /></div>
</template>
