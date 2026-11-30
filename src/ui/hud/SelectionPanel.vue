<script setup lang="ts">
import type { GameController, Hud } from '../../game/controller';
import Icon from '../Icon.vue';

/** Centre of the bottom panel: the selected object (portrait, HP, stats) or a grid of portraits. */
const props = defineProps<{ hud: Hud; game: GameController }>();

function cancel(i: number): void {
  if (props.hud.selection.kind === 'structure') props.game.send({ kind: 'cancelTrain', structure: props.hud.selection.id, index: i });
}
</script>

<template>
  <div class="bronze flex min-w-0 gap-3 overflow-hidden bg-black/40 p-2">
    <template v-if="hud.selection.kind === 'none'">
      <div class="flex flex-1 flex-col justify-center gap-1 px-2 text-[15px] leading-snug text-[#e8d6ac]">
        <div class="title-text text-sm font-bold text-[#f0cf6e]">No selection</div>
        <div>Pick a building from the build menu to place it. Click or drag to select units; right-click to order them.</div>
        <div class="opacity-75">Pan: arrow keys, screen edge or middle-drag · Zoom: wheel · H: Town Center · Ctrl+1–9: groups · Enter: ready</div>
      </div>
    </template>
    <template v-else-if="hud.selection.group.length">
      <div class="flex min-w-0 flex-1 flex-col">
        <div class="title-text mb-1 text-sm font-bold text-[#f0cf6e]">{{ hud.selection.title }}</div>
        <div class="flex flex-wrap gap-1 overflow-hidden">
          <div v-for="u in hud.selection.group" :key="u.id" class="slot !h-10 !w-10 flex items-center justify-center" :title="u.type">
            <Icon :id="u.icon" :size="28" />
            <div class="absolute inset-x-0.5 bottom-0.5 h-1 bg-[#3b0f0a]"><div class="h-full bg-[#5ccf3d]" :style="{ width: `${u.hp * 100}%` }" /></div>
          </div>
        </div>
      </div>
    </template>
    <template v-else>
      <div class="flex shrink-0 flex-col items-center gap-1">
        <div class="bronze flex h-[92px] w-[92px] items-center justify-center overflow-hidden bg-[#2a2016]">
          <img v-if="hud.selection.portrait" :src="hud.selection.portrait" class="h-full w-full object-cover" alt="" />
          <Icon v-else :id="hud.selection.icon" :size="60" />
        </div>
        <div class="bar-hp w-[92px]"><div :style="{ width: `${(hud.selection.hp / Math.max(1, hud.selection.maxHp)) * 100}%` }" /></div>
        <div class="engraved text-sm tabular-nums">{{ Math.ceil(hud.selection.hp) }} / {{ hud.selection.maxHp }}</div>
      </div>
      <div class="flex min-w-0 flex-1 flex-col">
        <div class="title-text truncate text-base font-bold" :class="hud.selection.kind === 'enemy' ? 'text-[#ff9a7a]' : 'text-[#f0cf6e]'">{{ hud.selection.title }}</div>
        <div class="mb-1 line-clamp-2 text-[15px] leading-tight text-[#d9c49a]">{{ hud.selection.subtitle }}</div>
        <div class="grid grid-cols-2 gap-x-4 text-[15px] leading-snug">
          <div v-for="s in hud.selection.stats" :key="s.label" class="flex justify-between gap-2">
            <span class="opacity-75">{{ s.label }}</span><span class="engraved tabular-nums">{{ s.value }}</span>
          </div>
        </div>
        <div v-if="hud.selection.progress" class="mt-1">
          <div class="text-sm opacity-80">{{ hud.selection.progress.label }} — {{ Math.round(hud.selection.progress.value * 100) }}%</div>
          <div class="h-1.5 w-full max-w-xs bg-black/60"><div class="h-full bg-[#e8c35a]" :style="{ width: `${hud.selection.progress.value * 100}%` }" /></div>
        </div>
        <div v-if="hud.selection.queue.length" class="mt-1 flex gap-1">
          <div v-for="(q, i) in hud.selection.queue" :key="i" class="slot !h-9 !w-9 flex cursor-pointer items-center justify-center" title="Click to cancel (refund)" @click="cancel(i)">
            <Icon :id="q.icon" :size="24" />
            <div v-if="i === 0" class="absolute inset-x-0.5 bottom-0.5 h-1 bg-black/70"><div class="h-full bg-[#e8c35a]" :style="{ width: `${q.progress * 100}%` }" /></div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
