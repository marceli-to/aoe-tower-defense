import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';

/** Layers the units are on besides the default one, per side (for the silhouettes). */
export const SILHOUETTE_LAYER = { def: 1, att: 2 } as const;
/** Trees and buildings: the only things that make a unit show as a silhouette (not other units). */
export const OCCLUDER_LAYER = 3;

/**
 * Units hidden behind trees or buildings show as a flat team-coloured silhouette (classic RTS
 * behaviour): the units are drawn again where something nearer already covers them.
 */
function silhouetteMaterial(color: string): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth });
  // Drawn a little toward the camera: the unit's own depth (and rounding noise between two draws of
  // the same mesh) never counts as "hidden"; only something clearly in front of it does. In this
  // orthographic view 1 m of depth is about 0.005 in clip space (near 1, far 400).
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.z -= 0.004 * gl_Position.w;');
  };
  return m;
}

class SilhouettePass extends Pass {
  private readonly mats = { def: silhouetteMaterial('#7fb6ff'), att: silhouetteMaterial('#ff7a5c') };
  private readonly depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });

  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
  ) {
    super();
    this.needsSwap = false;
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const autoClear = renderer.autoClear;
    const layers = this.camera.layers.mask;
    const bg = this.scene.background;
    renderer.autoClear = false;
    renderer.setRenderTarget(read);
    this.scene.background = null;
    // Depth of the occluders alone, then units where an occluder is in front of them.
    renderer.clearDepth();
    this.camera.layers.set(OCCLUDER_LAYER);
    this.scene.overrideMaterial = this.depthOnly;
    renderer.render(this.scene, this.camera);
    for (const side of ['def', 'att'] as const) {
      this.camera.layers.set(SILHOUETTE_LAYER[side]);
      this.scene.overrideMaterial = this.mats[side];
      renderer.render(this.scene, this.camera);
    }
    this.scene.overrideMaterial = null;
    this.scene.background = bg;
    this.camera.layers.mask = layers;
    renderer.autoClear = autoClear;
  }
}

/**
 * The colour grade (plan §3): a slight warm, earthy pass so models, terrain and UI read as one
 * painting. No bloom, no lens effects. Adapted from Heerschar's post.ts.
 */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uAmount: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uAmount; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // Warm gain, a little lift in the shadows, slightly muted saturation (earthy, not neon).
      vec3 g = c.rgb * vec3(1.06, 1.0, 0.86) + vec3(0.012, 0.008, 0.0);
      float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
      g = mix(vec3(l), g, 0.92);
      // Gentle S-curve.
      g = g * g * (3.0 - 2.0 * g) * 0.35 + g * 0.65;
      vec2 d = vUv - 0.5;
      g *= 1.0 - dot(d, d) * 0.35;
      gl_FragColor = vec4(mix(c.rgb, g, uAmount), c.a);
    }`,
};

export class Post {
  readonly composer: EffectComposer;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = renderer.getSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new SilhouettePass(scene, camera));
    this.composer.addPass(new ShaderPass(GradeShader));
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h);
  }

  setPixelRatio(r: number): void {
    this.composer.setPixelRatio(r);
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
  }
}
