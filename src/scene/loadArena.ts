// Loads the baked Chase Center glb and wires its node/extras contract:
//   Collider_*            -> hidden physics boxes (extras.collider = 'static')
//   extras.lightmap/Scale -> baked irradiance on TEXCOORD_1 (uv1)
//   extras.emissive       -> LED screens (left to the bloom pass)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Side } from '../court/spec';

export type Arena = {
  root: THREE.Object3D;
  colliders: THREE.Mesh[];
  floor: THREE.Mesh;
  hoops: Record<Side, THREE.Object3D>;
};

/** Small amount of image-based specular on baked surfaces; the lightmap carries the diffuse light. */
const BAKED_ENV_INTENSITY = 0.15;

/** Global gain on baked light (and the env map, via scene.environmentIntensity) so the lit
 * court sits near 1.0 scene-linear and only LED emissives (3-5) cross the bloom threshold. */
export const BAKE_GAIN = 0.25;

function meshesOf(obj: THREE.Object3D): THREE.Mesh[] {
  if ((obj as THREE.Mesh).isMesh) return [obj as THREE.Mesh];
  return obj.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
}

/**
 * Applies each node's baked lightmap. Materials are cloned per mesh because the glb
 * shares materials between objects that each have their own lightmap.
 * Returns the number of meshes lit.
 */
export function applyBakedLighting(root: THREE.Object3D, getLightmap: (name: string) => THREE.Texture): number {
  let count = 0;
  root.traverse((obj) => {
    const { lightmap, lightmapScale } = obj.userData as { lightmap?: string; lightmapScale?: number };
    if (!lightmap) return;
    for (const mesh of meshesOf(obj)) {
      if (!mesh.geometry.getAttribute('uv1')) continue;
      const tex = getLightmap(lightmap);
      tex.channel = 1;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.lightMap = tex;
      // Bake stores radiance of a white diffuse surface / scale; three.js divides
      // light-map irradiance by PI in the Lambert BRDF, so multiply it back.
      mat.lightMapIntensity = (lightmapScale ?? 1) * Math.PI * BAKE_GAIN;
      mat.envMapIntensity = BAKED_ENV_INTENSITY;
      mesh.material = mat;
      count++;
    }
  });
  return count;
}

/** Hides colliders and finds the named parts the rest of the app needs. */
export function prepareArena(root: THREE.Object3D): Arena {
  const colliders: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj.name.startsWith('Collider_')) {
      obj.visible = false;
      colliders.push(...meshesOf(obj));
    }
  });
  const floor = root.getObjectByName('Court_Floor') as THREE.Mesh;
  const home = root.getObjectByName('Hoop_home');
  const away = root.getObjectByName('Hoop_away');
  if (!floor || !home || !away) throw new Error('arena glb is missing Court_Floor or Hoop_home/Hoop_away');
  return { root, colliders, floor, hoops: { home, away } };
}

export async function loadArena(renderer: THREE.WebGLRenderer, url: string): Promise<Arena> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const arena = prepareArena(gltf.scene);

  const texLoader = new THREE.TextureLoader();
  const cache = new Map<string, THREE.Texture>();
  const pending: Promise<unknown>[] = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  applyBakedLighting(gltf.scene, (name) => {
    let tex = cache.get(name);
    if (!tex) {
      tex = new THREE.Texture();
      const t = tex;
      pending.push(
        texLoader.loadAsync(`/assets/lightmaps/${encodeURIComponent(name)}`).then((img) => {
          t.image = img.image;
          t.flipY = false; // glTF UV convention
          t.colorSpace = THREE.SRGBColorSpace; // stored sRGB-encoded for 8-bit precision
          t.anisotropy = Math.min(4, maxAniso);
          t.needsUpdate = true;
        }),
      );
      cache.set(name, tex);
    }
    return tex;
  });
  await Promise.all(pending);
  return arena;
}

export async function loadEnvironment(renderer: THREE.WebGLRenderer, url: string): Promise<THREE.Texture> {
  const hdr = await new RGBELoader().loadAsync(url);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(hdr).texture;
  hdr.dispose();
  pmrem.dispose();
  return env;
}
