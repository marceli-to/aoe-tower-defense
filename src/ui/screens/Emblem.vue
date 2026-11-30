<script setup lang="ts">
import { computed } from 'vue';
import { CIVS } from '../../data/progression';
import type { CivId } from '../../data/types';
import { emblemUrl } from '../textures';

/** A civ's heraldic emblem (`ui/emblems/<civ>.png`), else a drawn shield in the civ's colours. */
const props = defineProps<{ civ: CivId; size?: number }>();
const url = computed(() => emblemUrl(props.civ));
const civ = computed(() => CIVS[props.civ]);
const CHARGE: Record<CivId, string> = {
  britons: 'M20 30l6-4 6 4-2-7 5-4h-6l-3-6-3 6h-6l5 4z',
  franks: 'M32 14c-3 4-3 8 0 12 3-4 3-8 0-12zm-7 8c-2 3 0 6 3 7l-1 4h10l-1-4c3-1 5-4 3-7-3 0-4 2-5 4-1-2-2-4-4-4-2 0-3 2-4 4-1-2-1-4 0-4zm1 13h12v2H26z',
  mongols: 'M18 40c6-14 22-18 30-10l-4 2c-6-5-17-1-22 10zM20 22l24 18-1.5 1.5-24-18z',
  teutons: 'M29 12h6v8l8-3v6l-8-3v14h-6V20l-8 3v-6l8 3z',
};
</script>

<template>
  <img v-if="url" :src="url" :width="size ?? 64" :height="size ?? 64" alt="" />
  <svg v-else :width="size ?? 64" :height="size ?? 64" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M10 8h44v20c0 16-10 24-22 30C20 52 10 44 10 28z" :fill="civ.colors[0]" stroke="#2a1a0c" stroke-width="2.5" />
    <path d="M14 12h36v16c0 13-8 20-18 25-10-5-18-12-18-25z" fill="none" :stroke="civ.colors[1]" stroke-width="1.5" opacity="0.8" />
    <path :d="CHARGE[civ.id]" :fill="civ.colors[1]" stroke="#2a1a0c" stroke-width="0.8" />
  </svg>
</template>
