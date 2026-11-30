<script setup lang="ts">
import type { Hud } from '../../game/controller';
import Icon from '../Icon.vue';

/** The scout report (plan §8): during the build phase, the rough make-up of the next wave per lane. */
defineProps<{ hud: Hud }>();
defineEmits<{ ready: [] }>();
const NAMES: Record<string, string> = { infantry: 'Infantry', archer: 'Archers', cavalry: 'Cavalry', siege: 'Siege' };
const ICON: Record<string, string> = { infantry: 'infantry', archer: 'archerClass', cavalry: 'cavalry', siege: 'siege' };
</script>

<template>
  <div v-if="hud.phase === 'build' && hud.report.length" class="parchment absolute right-3 top-3 z-10 w-56 rounded-sm px-3 py-2 text-[15px] leading-snug">
    <div class="title-text text-sm font-bold">Scout report · wave {{ hud.wave + 1 }}</div>
    <div v-for="r in hud.report" :key="r.lane" class="mt-1">
      <div class="italic text-[var(--color-ink-soft)]">{{ r.lane }}</div>
      <div v-if="!r.classes.length" class="pl-2 opacity-70">quiet</div>
      <div v-for="[c, n] in r.classes" :key="c" class="flex items-center gap-1.5 pl-1">
        <span class="inline-flex rounded-sm bg-[#3a2615] p-0.5"><Icon :id="ICON[c]!" :size="16" /></span>
        <span>{{ NAMES[c] }}</span>
        <span class="ml-auto font-bold" :class="n === 'many' ? 'text-[#9e2a1e]' : ''">{{ n }}</span>
      </div>
    </div>
    <button class="btn-stone mt-2 w-full !py-1 text-xs" style="pointer-events: auto" @click="$emit('ready')">Ready (Enter)</button>
  </div>
</template>
