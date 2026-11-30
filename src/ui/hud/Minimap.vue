<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { GameController } from '../../game/controller';

/** The diamond minimap, drawn from the sim state (plan §10). Left-click looks, right-click moves. */
const props = defineProps<{ game: GameController }>();
const canvas = ref<HTMLCanvasElement | null>(null);
const SIZE = 156;
let raf = 0;
const dragging = ref(false);
function down(e: PointerEvent): void {
  if (e.button === 2) at(e, true);
  else if (e.button === 0) {
    dragging.value = true;
    at(e, false);
  }
}

function draw(): void {
  const c = canvas.value;
  if (c) props.game.drawMinimap(c.getContext('2d')!, SIZE);
  raf = window.setTimeout(() => requestAnimationFrame(draw), 120) as unknown as number;
}

function at(e: MouseEvent, right: boolean): void {
  const r = canvas.value!.getBoundingClientRect();
  props.game.minimapClick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, SIZE, right);
}

onMounted(draw);
onBeforeUnmount(() => window.clearTimeout(raf));
</script>

<template>
  <div class="bronze hidden shrink-0 items-center justify-center bg-black/60 sm:flex" style="width: 164px">
    <canvas
      ref="canvas"
      :width="SIZE"
      :height="SIZE"
      class="block cursor-pointer"
      @contextmenu.prevent
      @pointerdown="down"
      @pointermove="(e) => dragging && at(e, false)"
      @pointerup="dragging = false"
      @pointerleave="dragging = false"
    />
  </div>
</template>
