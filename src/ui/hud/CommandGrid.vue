<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Resource } from '../../data/types';
import type { GameController, Hud } from '../../game/controller';
import type { Slot } from '../../game/commandGrid';
import Icon from '../Icon.vue';

/** The 3 × 5 command grid (plan §10): icon, hotkey, and a parchment tooltip with the cost. */
const props = defineProps<{ hud: Hud; game: GameController }>();
const hovered = ref<Slot | null>(null);

const cells = computed(() => {
  const out: (Slot | null)[] = Array(15).fill(null);
  for (const s of props.hud.slots) out[s.index] = s;
  return out;
});

const RES: Resource[] = ['food', 'wood', 'gold', 'stone'];

function lacking(r: Resource, v: number): boolean {
  return props.hud.resources[r] < v;
}
</script>

<template>
  <div class="relative shrink-0">
    <div class="grid grid-cols-5 gap-1">
      <template v-for="(slot, i) in cells" :key="i">
        <button
          v-if="slot"
          class="slot flex items-center justify-center"
          :class="{ 'is-disabled': slot.disabled, 'is-active': slot.active }"
          :aria-label="slot.label"
          @click="!slot.disabled && game.activate(slot.action)"
          @mouseenter="hovered = slot"
          @mouseleave="hovered = null"
        >
          <Icon :id="slot.icon" :size="40" />
          <span class="key">{{ slot.key }}</span>
        </button>
        <div v-else class="slot opacity-40" />
      </template>
    </div>
    <!-- Tooltip above the grid. -->
    <div v-if="hovered" class="parchment pointer-events-none absolute bottom-full right-0 mb-2 w-72 rounded-sm px-3 py-2 text-[15px] leading-snug">
      <div class="title-text text-sm font-bold">
        {{ hovered.label }} <span class="text-[var(--color-ink-soft)]">({{ hovered.key.toUpperCase() }})</span>
      </div>
      <div v-if="hovered.cost && Object.keys(hovered.cost).length" class="mt-0.5 flex flex-wrap gap-x-3">
        <span v-for="r in RES.filter((r) => hovered!.cost![r])" :key="r" class="flex items-center gap-1" :class="lacking(r, hovered.cost![r]!) ? 'text-[#9e2a1e]' : ''">
          <Icon :id="r" :size="16" />{{ hovered.cost[r] }}
        </span>
      </div>
      <div v-if="hovered.note" class="mt-0.5 font-bold text-[#9e2a1e]">{{ hovered.note }}</div>
      <div v-if="hovered.blurb" class="mt-0.5 text-[var(--color-ink-soft)]">{{ hovered.blurb }}</div>
    </div>
  </div>
</template>
