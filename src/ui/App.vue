<script setup lang="ts">
import { ref } from 'vue';
import { DEFAULT_MAP, MAPS } from '../data/maps';
import { CIV_IDS } from '../data/progression';
import type { CivId, Difficulty } from '../data/types';
import { PARAMS } from '../game/params';
import { music } from '../audio/music';
import TitleScreen from './screens/TitleScreen.vue';
import CivDraft from './screens/CivDraft.vue';
import GameScreen from './GameScreen.vue';
import type { GameSetupInput } from '../game/controller';

type Screen = 'title' | 'draft' | 'game';

const screen = ref<Screen>('title');
const difficulty = ref<Difficulty>(PARAMS.difficulty ?? 'standard');
const mapId = ref(PARAMS.map && MAPS[PARAMS.map] ? PARAMS.map : DEFAULT_MAP);
const seed = ref(PARAMS.seed ?? (Math.random() * 2 ** 31) >>> 0);
const attacker = ref<CivId>(PARAMS.att ?? CIV_IDS[seed.value % CIV_IDS.length]!);
const setup = ref<GameSetupInput | null>(null);
const gameKey = ref(0);

music.play('build');

function startGame(defender: CivId): void {
  setup.value = {
    seed: seed.value,
    map: MAPS[mapId.value]!,
    difficulty: difficulty.value,
    attackerCiv: attacker.value,
    defenderCiv: defender,
    startWave: PARAMS.wave ?? undefined,
    bot: PARAMS.bot,
  };
  gameKey.value++;
  screen.value = 'game';
}

function toDraft(d: Difficulty, map: string): void {
  difficulty.value = d;
  mapId.value = map;
  screen.value = 'draft';
}

function backToTitle(): void {
  setup.value = null;
  seed.value = (Math.random() * 2 ** 31) >>> 0;
  attacker.value = CIV_IDS[seed.value % CIV_IDS.length]!;
  screen.value = 'title';
  music.play('build');
}

function restart(): void {
  if (!setup.value) return;
  setup.value = { ...setup.value, seed: (Math.random() * 2 ** 31) >>> 0 };
  gameKey.value++;
}

// Debug shortcuts: ?civ= skips the menus.
if (PARAMS.civ || PARAMS.bot) startGame(PARAMS.civ ?? CIV_IDS[(seed.value + 1) % CIV_IDS.length]!);
</script>

<template>
  <TitleScreen v-if="screen === 'title'" :difficulty="difficulty" :map-id="mapId" @start="toDraft" />
  <CivDraft v-else-if="screen === 'draft'" :attacker="attacker" @pick="startGame" @back="screen = 'title'" />
  <GameScreen v-else-if="screen === 'game' && setup" :key="gameKey" :setup="setup" @quit="backToTitle" @restart="restart" />
</template>
