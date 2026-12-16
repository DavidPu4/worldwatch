<script setup>
defineProps({ kind: String });
</script>
<template>
  <svg
    viewBox="0 0 24 24"
    stroke="currentColor"
    stroke-width="1.8"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      v-if="kind === 'telegram'"
      fill="currentColor"
      stroke="none"
      d="M21.5 3.2 18.3 20c-.2 1-1 1.3-1.9.7L11 16.8l-2.5 2.4c-.3.3-.6.5-1 .5l.5-5.6L18 5.4c.5-.4-.1-.6-.6-.3L5.2 12.8.8 11.4c-1.1-.3-1.1-1.1.3-1.7L20 2.4c.9-.3 1.7 0 1.5.8Z"
    />
    <g v-else-if="kind === 'dots'">
      <circle cx="7" cy="7" r="3" />
      <circle cx="17" cy="7" r="3" />
      <circle cx="7" cy="17" r="3" />
      <circle cx="17" cy="17" r="3" />
    </g>
    <template v-else-if="kind === 'people'">
      <circle cx="9" cy="8" r="3.6" />
      <path
        d="M2 20v-2a7 5 0 0 1 14 0v2M16 5a3.5 3.5 0 0 1 0 6.5m2 3q4 .7 4 5.5"
      />
    </template>
    <template v-else-if="kind === 'clash'">
      <path d="M2 12h7m-4-4 4 4-4 4m17-4h-7m4-4-4 4 4 4m-7-9V3m0 14v4" />
    </template>
    <template v-else-if="kind === 'burst'">
      <path
        d="m12 2 2.4 6.1L21 6l-3.7 5.8 4.2 5.1-6.7-.6L12 22l-2.8-5.7-6.7.6 4.2-5.1L3 6l6.6 2.1Z"
      />
    </template>
    <path
      v-else-if="kind === 'refresh'"
      d="M20 10a8.4 8.4 0 1 0-1.4 7M20 4v6h-6"
    />
    <path v-else-if="kind === 'close'" d="M6 6l12 12M18 6 6 18" />
    <path v-else-if="kind === 'minus'" d="M5 12h14" />
    <path
      v-else-if="kind === 'fit'"
      d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"
    />
    <path v-else-if="kind === 'link'" d="M9 5H4v15h15v-5m-8-2 9-9m-7 0h7v7" />
  </svg>
</template>
