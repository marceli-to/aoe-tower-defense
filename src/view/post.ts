import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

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
