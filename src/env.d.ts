/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

/** Final-art files present under public/ (see the `assetManifest` plugin in vite.config.ts). */
declare module 'virtual:asset-manifest' {
  const files: string[];
  export default files;
}
