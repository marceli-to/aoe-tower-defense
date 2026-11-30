<script setup lang="ts">
import type { Hud } from '../../game/controller';

/** Big banner for wave starts, ages, victory and defeat. */
defineProps<{ banner: Hud['banner'] }>();
</script>

<template>
  <Transition name="banner">
    <div v-if="banner" :key="banner.key" class="pointer-events-none absolute inset-x-0 top-[18%] z-10 flex justify-center px-4">
      <div class="px-10 py-3 text-center" style="background: linear-gradient(90deg, transparent, rgb(20 12 6 / 0.82) 15%, rgb(20 12 6 / 0.82) 85%, transparent)">
        <div class="title-text engraved text-3xl font-black sm:text-4xl" style="color: #f0cf6e">{{ banner.title }}</div>
        <div class="mt-1 text-lg italic text-[#e8d6ac]">{{ banner.sub }}</div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.banner-enter-active {
  transition: opacity 0.35s ease-out, transform 0.35s ease-out;
}
.banner-leave-active {
  transition: opacity 0.6s ease-in;
}
.banner-enter-from {
  opacity: 0;
  transform: translateY(-12px) scale(0.97);
}
.banner-leave-to {
  opacity: 0;
}
</style>
