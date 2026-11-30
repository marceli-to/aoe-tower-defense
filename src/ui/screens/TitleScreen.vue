<script setup lang="ts">
import { ref } from 'vue';
import { MAPS } from '../../data/maps';
import type { Difficulty } from '../../data/types';
import SettingsSheet from './SettingsSheet.vue';
import CreditsSheet from './CreditsSheet.vue';

const props = defineProps<{ difficulty: Difficulty; mapId: string }>();
const emit = defineEmits<{ start: [difficulty: Difficulty, map: string] }>();

const diff = ref<Difficulty>(props.difficulty);
const map = ref(props.mapId);
const sheet = ref<'settings' | 'credits' | null>(null);

const DIFFS: { id: Difficulty; name: string; note: string }[] = [
  { id: 'easy', name: 'Easy', note: 'Smaller waves, a slow-witted foe.' },
  { id: 'standard', name: 'Standard', note: 'The intended challenge.' },
  { id: 'hard', name: 'Hard', note: 'Big waves that read your defence.' },
];
</script>

<template>
  <div class="relative h-full w-full overflow-hidden" style="background: radial-gradient(ellipse at 50% 35%, #3b2c1a, #120d07 70%)">
    <!-- Distant hills: a painted backdrop without art files. -->
    <svg class="absolute inset-x-0 bottom-0 h-1/2 w-full opacity-70" viewBox="0 0 1200 400" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 260 Q150 180 300 230 T600 210 T900 240 T1200 200 V400 H0Z" fill="#2a2414" />
      <path d="M0 300 Q200 240 420 290 T820 270 T1200 300 V400 H0Z" fill="#1d1a0e" />
      <g fill="#14120a">
        <path d="M720 290 h16 v-40 h-4 v-6 h-3 v4 h-3 v-4 h-3 v6 h-3z" />
        <path d="M760 292 h30 v-26 l-15 -12 l-15 12z" />
        <path d="M800 292 h12 v-56 l-6 -10 l-6 10z" />
      </g>
    </svg>
    <div class="relative z-10 flex h-full flex-col items-center justify-center gap-8 px-4">
      <div class="text-center">
        <h1 class="title-text engraved text-5xl font-black sm:text-7xl" style="color: #f0cf6e">Bastion of Ages</h1>
        <p class="mt-3 text-xl italic text-[#d9c49a]">Hold the Town Center through twenty waves.</p>
      </div>
      <div class="parchment w-full max-w-md rounded-sm p-6">
        <h2 class="title-text mb-3 text-center text-lg font-bold">New game</h2>
        <div class="mb-4">
          <div class="title-text mb-1 text-xs font-bold uppercase tracking-widest text-[var(--color-ink-soft)]">Map</div>
          <div class="flex gap-2">
            <button
              v-for="m in Object.values(MAPS)"
              :key="m.id"
              class="flex-1 rounded-sm border border-[#7a5a2e] px-3 py-2 text-left"
              :class="map === m.id ? 'bg-[#d8b864]/50' : 'bg-white/10 hover:bg-white/20'"
              @click="map = m.id"
            >
              <div class="title-text text-sm font-bold">{{ m.name }}</div>
              <div class="text-sm leading-tight text-[var(--color-ink-soft)]">{{ m.description }}</div>
            </button>
          </div>
        </div>
        <div class="mb-5">
          <div class="title-text mb-1 text-xs font-bold uppercase tracking-widest text-[var(--color-ink-soft)]">Difficulty</div>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="d in DIFFS"
              :key="d.id"
              class="rounded-sm border border-[#7a5a2e] px-2 py-2"
              :class="diff === d.id ? 'bg-[#d8b864]/50' : 'bg-white/10 hover:bg-white/20'"
              :title="d.note"
              @click="diff = d.id"
            >
              <span class="title-text text-sm font-bold">{{ d.name }}</span>
            </button>
          </div>
          <p class="mt-2 text-center text-sm italic text-[var(--color-ink-soft)]">{{ DIFFS.find((d) => d.id === diff)!.note }}</p>
        </div>
        <button class="btn-stone btn-gold w-full text-lg" @click="emit('start', diff, map)">To the civ draft</button>
      </div>
      <div class="flex gap-3">
        <button class="btn-stone text-sm" @click="sheet = 'settings'">Settings</button>
        <button class="btn-stone text-sm" @click="sheet = 'credits'">Credits</button>
      </div>
    </div>
    <SettingsSheet v-if="sheet === 'settings'" @close="sheet = null" />
    <CreditsSheet v-if="sheet === 'credits'" @close="sheet = null" />
  </div>
</template>
