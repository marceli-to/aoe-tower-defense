import { createApp } from 'vue';
import App from './ui/App.vue';
import { audio } from './audio/engine';
import { installUiSound } from './audio/uiSound';
import { applyUiTextures } from './ui/textures';
import './settings/settings';
import './style.css';

audio.installUnlock();
installUiSound();
applyUiTextures();
createApp(App).mount('#app');
