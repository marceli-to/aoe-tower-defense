<script setup lang="ts">
import type { Hud } from '../../game/controller';

/** Victory or defeat, with a few numbers from the game. */
defineProps<{ hud: Hud }>();
const emit = defineEmits<{ quit: []; restart: [] }>();
</script>

<template>
  <div class="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
    <div class="parchment w-full max-w-md rounded-sm px-6 py-6 text-center">
      <div class="title-text text-4xl font-black" :class="hud.phase === 'won' ? 'text-[#7a5a10]' : 'text-[#7c1a10]'">{{ hud.phase === 'won' ? 'Victory' : 'Defeat' }}</div>
      <p class="mt-2 text-lg italic">
        {{ hud.phase === 'won' ? 'All twenty waves broke on your walls.' : `Your Town Center fell during wave ${hud.wave}.` }}
      </p>
      <div class="mx-auto mt-4 grid max-w-xs grid-cols-2 gap-x-6 gap-y-1 text-left text-base">
        <span>Enemies slain</span><b class="text-right tabular-nums">{{ hud.stats.kills }}</b>
        <span>Units lost</span><b class="text-right tabular-nums">{{ hud.stats.lost }}</b>
        <span>Buildings raised</span><b class="text-right tabular-nums">{{ hud.stats.structuresBuilt }}</b>
        <span>Buildings lost</span><b class="text-right tabular-nums">{{ hud.stats.structuresLost }}</b>
        <span>Food gathered</span><b class="text-right tabular-nums">{{ hud.stats.gathered.food }}</b>
        <span>Wood gathered</span><b class="text-right tabular-nums">{{ hud.stats.gathered.wood }}</b>
        <span>Gold gathered</span><b class="text-right tabular-nums">{{ hud.stats.gathered.gold }}</b>
        <span>Stone gathered</span><b class="text-right tabular-nums">{{ hud.stats.gathered.stone }}</b>
      </div>
      <div class="mt-6 flex justify-center gap-3">
        <button class="btn-stone" @click="emit('quit')">Main menu</button>
        <button class="btn-stone btn-gold" @click="emit('restart')">Play again</button>
      </div>
    </div>
  </div>
</template>
