// Post chain: scene -> bloom on bright emissives (LED boards) -> AgX tone map + sRGB.
// AgX matches the Blender previews the lighting was graded against.
// Dev tuning: ?exposure=0.35&bloom=0.35&threshold=2.5 in the URL.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export type Post = { render(): void; setSize(w: number, h: number): void };

export const GRADE = { exposure: 1.2, bloomStrength: 0.4, bloomThreshold: 1.6 };

function param(name: string, fallback: number): number {
  if (typeof location === 'undefined') return fallback;
  const v = Number(new URLSearchParams(location.search).get(name));
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Post {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = param('exposure', GRADE.exposure);
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // Threshold is in scene-linear units before exposure: only LED screens/ribbons and
  // light fixtures exceed it, not the lit floor.
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), param('bloom', GRADE.bloomStrength), 0.5, param('threshold', GRADE.bloomThreshold));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return {
    render: () => composer.render(),
    setSize: (w, h) => {
      composer.setSize(w, h);
      bloom.setSize(w, h);
    },
  };
}
