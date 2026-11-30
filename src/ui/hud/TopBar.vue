<script setup lang="ts">
import { computed } from 'vue';
import { CIVS } from '../../data/progression';
import type { Hud } from '../../game/controller';
import Icon from '../Icon.vue';

/** Top bar (plan §10): resources, population, age, wave counter and timer, menu. */
const props = defineProps<{ hud: Hud }>();
const emit = defineEmits<{ menu: [] }>();

const RES = ['food', 'wood', 'gold', 'stone'] as const;
const timer = computed(() => {
  const t = Math.ceil(props.hud.timer);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
});
</script>

<template>
  <div class="stone relative z-20 flex h-11 shrink-0 items-center gap-1 border-b-2 border-black/70 px-2 text-[15px] sm:gap-3 sm:px-3">
    <div v-for="r in RES" :key="r" class="flex items-center gap-1 rounded-sm bg-black/35 px-1.5 py-0.5 sm:px-2" :title="r">
      <Icon :id="r" :size="22" />
      <span class="engraved min-w-[2.6rem] tabular-nums">{{ hud.resources[r] }}</span>
    </div>
    <div class="hidden items-center gap-1 rounded-sm bg-black/35 px-2 py-0.5 md:flex" title="Army / population cap · villagers / cap">
      <Icon id="sword" :size="20" />
      <span class="engraved tabular-nums" :class="hud.army >= hud.popCap ? 'text-[#ff9a7a]' : ''">{{ hud.army }}/{{ hud.popCap }}</span>
      <span class="engraved mx-1 opacity-60">·</span>
      <Icon id="villager" :size="20" />
      <span class="engraved tabular-nums">{{ hud.villagers }}/{{ hud.villagerCap }}</span>
      <span v-if="hud.idleVillagers" class="ml-1 rounded-sm bg-[#9e2a1e] px-1 text-sm text-white" title="Idle villagers (press .)">{{ hud.idleVillagers }} idle</span>
    </div>
    <div class="flex-1" />
    <div class="hidden flex-col items-end leading-none lg:flex">
      <span class="title-text engraved text-sm font-bold">{{ hud.age }}</span>
      <span v-if="hud.ageUp" class="text-xs text-[#f0d58a]">→ {{ hud.ageUp.name }} {{ Math.round(hud.ageUp.progress * 100) }}%</span>
      <span v-else-if="hud.defCiv" class="text-xs opacity-75">{{ CIVS[hud.defCiv].name }} vs {{ CIVS[hud.attCiv].name }} ({{ hud.attAge }})</span>
    </div>
    <div class="flex items-center gap-2 rounded-sm bg-black/45 px-2.5 py-0.5">
      <span class="title-text engraved font-bold">Wave {{ Math.max(1, hud.phase === 'wave' ? hud.wave : hud.wave + 1) }}/{{ hud.waves }}</span>
      <span v-if="hud.phase === 'build'" class="engraved tabular-nums text-[#f0d58a]" title="Until the next wave">{{ timer }}</span>
      <span v-else-if="hud.phase === 'wave'" class="engraved text-[#ff9a7a]" title="Attackers left">⚔ {{ hud.attackersLeft }}</span>
    </div>
    <button class="btn-stone !px-3 !py-1 text-sm" @click="emit('menu')">Menu</button>
  </div>
</template>
