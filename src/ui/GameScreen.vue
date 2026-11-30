<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { GameController, type GameSetupInput } from '../game/controller';
import { PARAMS } from '../game/params';
import { preload, SCENERY_PATH } from '../view/models/library';
import { unitModelPaths } from '../view/models/catalog';
import { preloadMasks } from '../view/models/library';
import { listAssets } from '../view/manifest';
import { settings } from '../settings/settings';
import TopBar from './hud/TopBar.vue';
import BottomPanel from './hud/BottomPanel.vue';
import Banner from './hud/Banner.vue';
import Notices from './hud/Notices.vue';
import ScoutReport from './hud/ScoutReport.vue';
import EndScreen from './hud/EndScreen.vue';
import GameMenu from './hud/GameMenu.vue';

const props = defineProps<{ setup: GameSetupInput }>();
const emit = defineEmits<{ quit: []; restart: [] }>();

const canvas = ref<HTMLCanvasElement | null>(null);
const overlay = ref<HTMLCanvasElement | null>(null);
const game = shallowRef<GameController | null>(null);
const loading = ref(true);
const menu = ref(false);

onMounted(async () => {
  // Every GLB the game may show, loaded once before the battle starts.
  const props_ = listAssets('models/props/');
  await Promise.all([preload([...unitModelPaths(), SCENERY_PATH, ...props_]), preloadMasks()]);
  loading.value = false;
  const g = new GameController(canvas.value!, overlay.value!, props.setup);
  game.value = g;
  g.start();
  // The HUD bars appear with the game: size the canvas to whatever space they leave.
  observer = new ResizeObserver(() => g.resize());
  observer.observe(canvas.value!.parentElement!);
  if (PARAMS.debug) Object.assign(window, { __game: g });
});

let observer: ResizeObserver | null = null;
onBeforeUnmount(() => {
  observer?.disconnect();
  game.value?.stop();
});

watch(
  () => settings.pixelMode,
  (v) => game.value?.view.setPixelMode(v),
);

function openMenu(): void {
  menu.value = true;
  game.value?.setPaused(true);
}
function closeMenu(): void {
  menu.value = false;
  game.value?.setPaused(false);
}
</script>

<template>
  <div class="flex h-full w-full flex-col">
    <TopBar v-if="game" :hud="game.hud" @menu="openMenu" />
    <div class="relative min-h-0 flex-1">
      <canvas ref="canvas" class="absolute inset-0 block h-full w-full" />
      <canvas ref="overlay" class="pointer-events-none absolute inset-0 block" />
      <div v-if="loading" class="absolute inset-0 flex items-center justify-center bg-[#120d07]">
        <div class="title-text engraved animate-pulse text-2xl">Raising the banners…</div>
      </div>
      <template v-if="game">
        <Banner :banner="game.hud.banner" />
        <Notices :notices="game.hud.notices" />
        <ScoutReport :hud="game.hud" @ready="game.send({ kind: 'ready' })" />
        <div v-if="game.hud.placing" class="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-sm bg-black/60 px-3 py-1 text-base">
          Click to place · Shift-click to place several · Right-click or Esc to cancel
        </div>
        <div v-if="game.hud.repairMode" class="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-sm bg-black/60 px-3 py-1 text-base">Click a damaged building to repair it</div>
        <div v-if="game.hud.paused && !menu" class="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div class="title-text engraved text-4xl">Paused</div>
        </div>
        <div v-if="PARAMS.debug" class="pointer-events-none absolute right-2 top-2 rounded-sm bg-black/60 px-2 py-1 font-mono text-xs leading-tight">
          fps {{ game.hud.fps }} · tick {{ game.hud.tick }}
        </div>
        <EndScreen v-if="game.hud.phase === 'won' || game.hud.phase === 'lost'" :hud="game.hud" @quit="emit('quit')" @restart="emit('restart')" />
        <GameMenu v-if="menu" @close="closeMenu" @quit="emit('quit')" @restart="emit('restart')" />
      </template>
    </div>
    <BottomPanel v-if="game" :game="game" />
  </div>
</template>
