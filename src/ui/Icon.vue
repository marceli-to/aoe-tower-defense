<script setup lang="ts">
import { computed } from 'vue';
import { iconUrl } from './textures';

/**
 * A command, unit or resource icon: the painted icon from `ui/icons/<id>.png` (prompt.md §6) when
 * it exists, else a simple engraved glyph so the game is fully usable before the art is done.
 */
const props = defineProps<{ id: string; size?: number }>();

const GLYPH: Record<string, string> = {
  watch_tower: 'tower', guard_tower: 'tower2', keep: 'keep', pike_garrison: 'pikes', mangonel_tower: 'catapult', scorpion: 'ballista',
  bombard_tower: 'cannon', palisade: 'palisade', stone_wall: 'wall', barracks: 'house', archery_range: 'target', stable: 'horse',
  blacksmith: 'anvil', castle: 'castle', farm: 'wheat', town_center: 'house',
  villager: 'villager', militia: 'sword', man_at_arms: 'sword', long_swordsman: 'sword', spearman: 'spear', pikeman: 'spear',
  skirmisher: 'javelin', archer: 'bow', crossbowman: 'bow', longbowman: 'bow', scout: 'horse', light_cavalry: 'horse', knight: 'horse',
  mangudai: 'horse', battering_ram: 'ram', throwing_axeman: 'axe', teutonic_knight: 'sword',
  forging: 'sword', iron_casting: 'sword', blast_furnace: 'sword', fletching: 'arrow', bodkin_arrow: 'arrow', bracer: 'arrow',
  scale_mail: 'armor', chain_mail: 'armor', plate_mail: 'armor', scale_barding: 'horse', chain_barding: 'horse', plate_barding: 'horse',
  padded_archer: 'armor', leather_archer: 'armor', ring_archer: 'armor',
  age_1: 'shield', age_2: 'castle', age_3: 'crown', ready: 'bell', aggressive: 'sword', defensive: 'shield', ground: 'spear',
  stop: 'stop', sell: 'sell', repair: 'hammer', food: 'food', wood: 'wood', gold: 'gold', stone: 'stone', infantry: 'sword',
  archerClass: 'bow', cavalry: 'horse', siege: 'ram',
};

const PATHS: Record<string, string> = {
  tower: 'M9 28h14l-2-14h-10zM8 14h16v-3h-3v2h-2.5v-2h-5v2H11v-2H8zM14 22h4v6h-4z',
  tower2: 'M10 28h12V12H10zM9 12h14V8h-3v2h-2V8h-4v2h-2V8H9zM15 16h2v4h-2z',
  keep: 'M10 28h12V13H10zM9 13l7-9 7 9zM15 18h2v5h-2z',
  pikes: 'M6 26h20v2H6zM8 26L12 6l1 .3-3.5 19.7zM14 26l2-21 1 0 0 21zM20 26l-1-21 1-.2 2.5 21.2zM24 26l-4-19 1-.3 4.5 19.3z',
  catapult: 'M5 25h22v3H5zM9 25l4-8h2l-3 8zM19 25l-3-8h2l4 8zM12 17L24 6l1.5 1.5L14 19zM22 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  ballista: 'M6 24h20v3H6zM15 24v-6h2v6zM5 15q11-8 22 0l-1 1.5Q16 9 6 16.5zM8 16h18l-3-2v4z',
  cannon: 'M6 22a4 4 0 1 0 8 0 4 4 0 1 0-8 0zM10 20l15-7 1.5 3.2L11.5 23z',
  palisade: 'M5 27h22v1H5zM6 27V10l2-3 2 3v17zM12 27V9l2-3 2 3v18zM18 27V10l2-3 2 3v17zM24 27V11l1.5-2.5L27 11v16z',
  wall: 'M4 28h24V14H4zM4 14V9h3v3h3V9h3v3h3V9h3v3h3V9h3v3h3V9h3v5zM8 18h6v3H8zM18 18h6v3h-6zM12 23h8v3h-8z',
  house: 'M7 28h18V16H7zM4 17L16 6l12 11-1.5 1.5L16 9 5.5 18.5zM14 21h4v7h-4z',
  target: 'M16 6a10 10 0 1 0 0 20 10 10 0 1 0 0-20zm0 4a6 6 0 1 1 0 12 6 6 0 1 1 0-12zm0 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
  horse: 'M8 27l2-8-3-1 1-5 5-3 5-5 2 1-1 3 3 4-2 2-3-2-1 4 6 2 3 6-2 1-3-4-6-1-2 6z',
  anvil: 'M5 12h18c0 3-3 5-6 5v3h3v3H10v-3h3v-3c-4 0-8-2-8-5zM23 12h4v2h-4z',
  castle: 'M5 28h22V16h-2v-4h-3v3h-2v-6h-2V6h-4v3h-2v6H8v-3H5v4zM14 22h4v6h-4z',
  wheat: 'M15 28V10h2v18zM16 10c-3-1-4-4-3-6 3 1 4 4 3 6zm0 0c3-1 4-4 3-6-3 1-4 4-3 6zM16 16c-3-1-5-3-4-6 3 1 5 3 4 6zm0 0c3-1 5-3 4-6-3 1-5 3-4 6zM16 22c-3-1-5-3-4-6 3 1 5 3 4 6zm0 0c3-1 5-3 4-6-3 1-5 3-4 6z',
  villager: 'M16 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 28l2-14h8l2 14h-4l-1-7h-2l-1 7zM9 9h14v2H9z',
  sword: 'M24 4l4 0 0 4-13 13-4-4zM9 17l6 6-2 2-2-2-3 3 1 2-2 1-3-3 1-2 2 1 3-3-2-2z',
  spear: 'M25 3l4 1 1 4-3 1-17 17-2-2 17-17zM6 22l4 4-3 3-4-4z',
  javelin: 'M27 4l1 5-3-1L8 25l-2-2L23 6l-1-3zM4 24l4 4-1 1-4-4z',
  bow: 'M8 4q16 12 0 24l-1-1q13-11 0-22zM7 5l1 22M6 16h20l-3-2v4z',
  arrow: 'M4 26L22 8l-1-4 7-1-1 7-4-1L5 27zM6 22l4 4',
  armor: 'M10 6l6 2 6-2 4 4-3 4v14H9V14l-3-4zM13 14h6v2h-6z',
  shield: 'M16 4l11 4c0 10-4 17-11 20C9 25 5 18 5 8zm0 4v16c4-2 7-7 7-13z',
  crown: 'M5 24h22v3H5zM5 22l-1-12 7 6 5-9 5 9 7-6-1 12z',
  bell: 'M16 4a2 2 0 0 1 2 2v1c5 1 7 5 7 10v5l2 3H5l2-3v-5c0-5 2-9 7-10V6a2 2 0 0 1 2-2zM13 27h6a3 3 0 0 1-6 0z',
  stop: 'M11 4h10l7 7v10l-7 7H11l-7-7V11zM10 14h12v4H10z',
  sell: 'M8 8l16 16-2 2L6 10zM24 8L8 24l-2-2L22 6z',
  hammer: 'M6 10l8-6 6 4-3 3 10 13-3 3-11-12-3 3z',
  axe: 'M10 28l-2-2L20 14l-3-3c3-4 8-6 12-5-1 4-3 9-7 12l-3-3z',
  ram: 'M4 24h24v2H4zM7 24a3 3 0 1 0 6 0zM19 24a3 3 0 1 0 6 0zM6 21l10-9 10 9zM2 15h22v3H2z',
  food: 'M20 4c4 2 6 7 4 11l-6 3-8 9-4-4 9-8 2-6c1-3 2-4 3-5z',
  wood: 'M4 22h24v5H4zM6 15h20v5H6zM9 8h14v5H9z',
  gold: 'M6 22a10 4 0 1 0 20 0 10 4 0 1 0-20 0zM8 17a8 3.5 0 1 0 16 0 8 3.5 0 1 0-16 0zM10 12a6 3 0 1 0 12 0 6 3 0 1 0-12 0z',
  stone: 'M5 24l3-10 8-4 9 3 2 11-9 3z',
};

const url = computed(() => iconUrl(props.id));
const path = computed(() => PATHS[GLYPH[props.id] ?? ''] ?? PATHS['shield']!);
</script>

<template>
  <img v-if="url" :src="url" :width="size ?? 40" :height="size ?? 40" alt="" draggable="false" class="block" />
  <svg v-else :width="size ?? 40" :height="size ?? 40" viewBox="0 0 32 32" class="block" aria-hidden="true">
    <path :d="path" fill="#1a1008" transform="translate(0.8 1.2)" opacity="0.8" />
    <path :d="path" fill="#e6cf98" stroke="#5a3d1c" stroke-width="0.5" />
  </svg>
</template>
