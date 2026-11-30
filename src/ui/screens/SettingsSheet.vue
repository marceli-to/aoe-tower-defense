<script setup lang="ts">
import { settings } from '../../settings/settings';

const emit = defineEmits<{ close: [] }>();
const sliders = [
  { key: 'master', label: 'Master volume' },
  { key: 'music', label: 'Music' },
  { key: 'sfx', label: 'Effects' },
] as const;
const toggles = [
  { key: 'damageNumbers', label: 'Floating damage numbers' },
  { key: 'pixelMode', label: 'Pixel mode (crunchy 90s render)' },
  { key: 'edgeScroll', label: 'Scroll at the screen edge' },
] as const;
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" @click.self="emit('close')">
    <div class="parchment w-full max-w-sm rounded-sm p-6">
      <h2 class="title-text mb-4 text-center text-xl font-bold">Settings</h2>
      <label v-for="s in sliders" :key="s.key" class="mb-3 block">
        <span class="mb-1 flex justify-between text-base"
          ><span>{{ s.label }}</span><span class="tabular-nums">{{ Math.round(settings[s.key] * 100) }}</span></span
        >
        <input v-model.number="settings[s.key]" type="range" min="0" max="1" step="0.05" class="w-full accent-[#8a5a24]" />
      </label>
      <label v-for="t in toggles" :key="t.key" class="mb-2 flex cursor-pointer items-center gap-3 text-base">
        <input v-model="settings[t.key]" type="checkbox" class="h-4 w-4 accent-[#8a5a24]" />
        {{ t.label }}
      </label>
      <div class="mt-4 text-center">
        <button class="btn-stone" @click="emit('close')">Close</button>
      </div>
    </div>
  </div>
</template>
