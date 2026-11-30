<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { CIVS, CIV_IDS } from '../../data/progression';
import { UNITS } from '../../data/units';
import type { CivId } from '../../data/types';
import { audio } from '../../audio/engine';
import Emblem from './Emblem.vue';

/**
 * The civ draft (plan §1, §5): the attacker bot picks first and its civ is revealed under a wax
 * seal; then the player picks a civ to counter it.
 */
const props = defineProps<{ attacker: CivId }>();
const emit = defineEmits<{ pick: [civ: CivId]; back: [] }>();

const revealed = ref(false);
const chosen = ref<CivId | null>(null);

onMounted(() => {
  window.setTimeout(() => {
    revealed.value = true;
    audio.play('uiSeal', { bus: 'ui', gain: 0.9 });
  }, 900);
});

const att = CIVS[props.attacker];
</script>

<template>
  <div class="relative flex h-full w-full flex-col items-center overflow-y-auto px-4 py-8" style="background: radial-gradient(ellipse at 50% 30%, #3b2c1a, #120d07 75%)">
    <h1 class="title-text engraved mb-1 text-center text-3xl font-black sm:text-4xl" style="color: #f0cf6e">The Draft</h1>
    <p class="mb-6 text-center text-lg italic text-[#d9c49a]">The enemy has chosen. Pick your people to counter them.</p>

    <!-- The attacker's pick, sealed, then revealed. -->
    <div class="parchment relative mb-8 w-full max-w-md rounded-sm px-6 py-5 text-center">
      <div class="title-text text-xs font-bold uppercase tracking-[0.25em] text-[var(--color-ink-soft)]">The attacker marches as</div>
      <div class="relative mx-auto my-3 flex h-24 items-center justify-center">
        <Transition name="seal">
          <div v-if="!revealed" class="absolute flex h-20 w-20 items-center justify-center rounded-full text-3xl" style="background: radial-gradient(circle at 35% 30%, #c43b2b, #7c140c); box-shadow: 0 3px 8px #0008, inset 0 2px 4px #fff3">
            <span class="title-text font-black text-[#3d0904]">✠</span>
          </div>
        </Transition>
        <Transition name="reveal">
          <Emblem v-if="revealed" :civ="att.id" :size="88" />
        </Transition>
      </div>
      <Transition name="reveal">
        <div v-if="revealed">
          <div class="title-text text-2xl font-bold">{{ att.name }}</div>
          <div class="mt-1 text-lg">Attack bonus: <b>{{ att.attackerText }}</b></div>
          <div class="text-base text-[var(--color-ink-soft)]">Unique unit: {{ UNITS[att.uniqueUnit].name }} (from the Castle Age)</div>
        </div>
      </Transition>
    </div>

    <div class="grid w-full max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <button
        v-for="id in CIV_IDS"
        :key="id"
        class="parchment group flex flex-col items-center rounded-sm px-4 py-5 text-center transition-transform hover:-translate-y-1 disabled:opacity-60"
        :class="chosen === id ? 'ring-4 ring-[var(--color-gold)]' : ''"
        :disabled="!revealed"
        @click="chosen = id"
      >
        <Emblem :civ="id" :size="72" />
        <div class="title-text mt-2 text-xl font-bold">{{ CIVS[id].name }}</div>
        <div class="mt-2 text-base leading-tight">
          <span class="title-text text-xs font-bold uppercase tracking-widest text-[var(--color-ink-soft)]">As defender</span><br />
          <b>{{ CIVS[id].defenderText }}</b>
        </div>
        <div class="mt-2 text-sm leading-tight text-[var(--color-ink-soft)]">Unique unit: {{ UNITS[CIVS[id].uniqueUnit].name }}<br />{{ UNITS[CIVS[id].uniqueUnit].blurb }}</div>
      </button>
    </div>
    <div class="mt-8 flex gap-3">
      <button class="btn-stone" @click="emit('back')">Back</button>
      <button class="btn-stone btn-gold text-lg" :disabled="!chosen" @click="chosen && emit('pick', chosen)">Take the field</button>
    </div>
  </div>
</template>

<style scoped>
.seal-leave-active {
  transition: transform 0.45s ease-in, opacity 0.45s ease-in;
}
.seal-leave-to {
  transform: scale(1.6) rotate(25deg);
  opacity: 0;
}
.reveal-enter-active {
  transition: transform 0.5s cubic-bezier(0.2, 1.4, 0.4, 1), opacity 0.4s ease-out;
}
.reveal-enter-from {
  transform: scale(0.6);
  opacity: 0;
}
</style>
