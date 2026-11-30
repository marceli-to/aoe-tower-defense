import { reactive, watch } from 'vue';
import { audio } from '../audio/engine';

/** Player settings, kept in localStorage (plan §2: no backend). */
export interface Settings {
  master: number;
  music: number;
  sfx: number;
  damageNumbers: boolean;
  pixelMode: boolean;
  edgeScroll: boolean;
}

const KEY = 'bastion.settings.v1';
const DEFAULTS: Settings = { master: 0.8, music: 0.45, sfx: 0.85, damageNumbers: true, pixelMode: false, edgeScroll: true };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    // Private mode or blocked storage: defaults.
  }
  return { ...DEFAULTS };
}

export const settings = reactive<Settings>(load());

function apply(): void {
  audio.volume.master = settings.master;
  audio.volume.music = settings.music;
  audio.volume.sfx = settings.sfx;
  audio.volume.ui = settings.sfx * 0.8;
  audio.applyVolumes();
}

apply();
watch(
  settings,
  () => {
    apply();
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // Not saved; the settings still apply for this session.
    }
  },
  { deep: true },
);
