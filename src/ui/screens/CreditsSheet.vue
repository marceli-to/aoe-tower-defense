<script setup lang="ts">
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" @click.self="emit('close')">
    <div class="parchment max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-sm p-6 text-base leading-snug">
      <h2 class="title-text mb-3 text-center text-xl font-bold">Credits</h2>
      <p class="mb-2">A tower defence in the style of the classic late-90s strategy games. An original work; no assets of any existing game are used.</p>
      <p class="mb-2"><b>Code</b> adapted from Heerschar and Tin Wolf (same author): seeded RNG, fixed-timestep loop, purity test, movement and pathfinding, model loading and team recolouring.</p>
      <p class="mb-2"><b>Placeholder figures</b> made with game-pack-generator (same author). <b>Scenery</b>: KayKit Medieval Hexagon Pack by Kay Lousberg, CC0 1.0.</p>
      <p class="mb-2"><b>Sound effects</b> (CC0): Kenney (kenney.nl), rubberduck and other OpenGameArt contributors.</p>
      <p class="mb-2">
        <b>Music</b>: “Medieval: The Old Tower Inn” by RandomMind (CC0); “Ringing of Steel” by Alexandr Zhelanov (CC BY 4.0); “VICTORY” from “Fanfares” by Spring Spring (CC BY 4.0);
        “sadending1” by Robin Lamb (CC0).
      </p>
      <p class="mb-4"><b>Fonts</b>: Cinzel by Natanael Gama and IM FELL English by Igino Marini, SIL Open Font License 1.1.</p>
      <div class="text-center"><button class="btn-stone" @click="emit('close')">Close</button></div>
    </div>
  </div>
</template>
