<script setup lang="ts">
import { ref } from 'vue';
import SettingsSheet from '../screens/SettingsSheet.vue';

/** In-game menu (pauses the game). */
const emit = defineEmits<{ close: []; quit: []; restart: [] }>();
const settingsOpen = ref(false);
</script>

<template>
  <div class="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4" @click.self="emit('close')">
    <div class="parchment flex w-full max-w-xs flex-col gap-3 rounded-sm px-6 py-6">
      <div class="title-text text-center text-xl font-bold">Paused</div>
      <button class="btn-stone btn-gold" @click="emit('close')">Resume</button>
      <button class="btn-stone" @click="settingsOpen = true">Settings</button>
      <button class="btn-stone" @click="emit('restart')">Restart</button>
      <button class="btn-stone" @click="emit('quit')">Quit to main menu</button>
      <div class="text-center text-sm text-[var(--color-ink-soft)]">Pause any time with Pause or F3.</div>
    </div>
    <SettingsSheet v-if="settingsOpen" @close="settingsOpen = false" />
  </div>
</template>
