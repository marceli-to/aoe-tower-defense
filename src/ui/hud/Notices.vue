<script setup lang="ts">
import type { Notice } from '../../game/controller';

/** Short messages above the bottom panel ("Not enough stone.", "Your Town Center is under attack!"). */
defineProps<{ notices: Notice[] }>();
</script>

<template>
  <div class="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-col gap-1">
    <TransitionGroup name="notice">
      <div
        v-for="n in notices"
        :key="n.id"
        class="rounded-sm bg-black/65 px-3 py-1 text-[16px] leading-tight"
        :class="n.tone === 'warn' ? 'text-[#ffb08a]' : n.tone === 'good' ? 'text-[#b8e88a]' : 'text-[#f3e2b5]'"
      >
        {{ n.text }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.notice-enter-active,
.notice-leave-active {
  transition: opacity 0.3s, transform 0.3s;
}
.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}
</style>
