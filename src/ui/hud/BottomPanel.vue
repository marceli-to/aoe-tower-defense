<script setup lang="ts">
import type { GameController } from '../../game/controller';
import Minimap from './Minimap.vue';
import SelectionPanel from './SelectionPanel.vue';
import CommandGrid from './CommandGrid.vue';

/** Bottom panel (plan §10): minimap left, selection centre, command grid right. */
defineProps<{ game: GameController }>();
</script>

<template>
  <div class="wood relative z-20 flex h-[172px] shrink-0 items-stretch gap-2 border-t-2 border-black/80 p-2 sm:gap-3">
    <Minimap :game="game" />
    <SelectionPanel class="min-w-0 flex-1" :hud="game.hud" :game="game" />
    <CommandGrid :hud="game.hud" :game="game" />
  </div>
</template>
