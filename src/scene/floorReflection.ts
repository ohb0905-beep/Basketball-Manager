// Glossy planar reflection for the varnished court floor.
// A mirrored camera renders the scene (clipped to y > 0) into a half-resolution
// mip-mapped target; the floor shader samples it projectively, blurring by roughness
// and weighting by Fresnel so reflections strengthen toward grazing angles.
import * as THREE from 'three';

const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.001);

export type FloorReflection = { update(): void; setSize(w: number, h: number): void };

export function createFloorReflection(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  floor: THREE.Mesh,
  opts: { roughnessMap?: THREE.Texture; normalMap?: THREE.Texture; tileM?: number; floorSizeM?: [number, number] } = {},
): FloorReflection {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const virtualCam = camera.clone();
  const textureMatrix = new THREE.Matrix4();

  const mat = floor.material as THREE.MeshStandardMaterial;
  mat.roughness = 1.0; // the map below supplies the actual values
  if (opts.roughnessMap && opts.floorSizeM && opts.tileM) {
    for (const t of [opts.roughnessMap, opts.normalMap].filter(Boolean) as THREE.Texture[]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(opts.floorSizeM[0] / opts.tileM, opts.floorSizeM[1] / opts.tileM);
    }
    // Varnish: remap the CC0 roughness (raw wood) into a glossy 0.12..0.32 band.
    mat.roughnessMap = opts.roughnessMap;
    mat.roughness = 0.4;
    if (opts.normalMap) {
      mat.normalMap = opts.normalMap;
      mat.normalScale.set(0.25, 0.25);
    }
  }
  const uniforms = {
    reflectionMap: { value: target.texture },
    reflectionMatrix: { value: textureMatrix },
    reflectionStrength: { value: 0.55 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 reflectionMatrix;\nvarying vec4 vReflCoord;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvReflCoord = reflectionMatrix * modelMatrix * vec4(transformed, 1.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D reflectionMap;\nuniform float reflectionStrength;\nvarying vec4 vReflCoord;')
      .replace(
        '#include <tonemapping_fragment>',
        `{
          vec2 ruv = vReflCoord.xy / vReflCoord.w + normal.xy * 0.015;
          float lod = 1.0 + roughnessFactor * 7.0;
          vec3 refl = textureLod(reflectionMap, ruv, lod).rgb;
          // vViewPosition is the camera-relative vector pointing at the camera.
          float ndv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          float fresnel = 0.06 + 0.94 * pow(1.0 - ndv, 5.0);
          gl_FragColor.rgb += refl * reflectionStrength * fresnel * (1.0 - roughnessFactor * 0.6);
        }
        #include <tonemapping_fragment>`,
      );
  };
  mat.needsUpdate = true;

  const camPos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const up = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function update(): void {
    camera.updateMatrixWorld();
    camPos.setFromMatrixPosition(camera.matrixWorld);
    if (camPos.y <= 0.01) return; // never render from below the floor
    camera.getWorldDirection(lookTarget).add(camPos);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);

    // Mirror position, look target and up vector through the y = 0 plane.
    virtualCam.position.set(camPos.x, -camPos.y, camPos.z);
    virtualCam.up.set(up.x, -up.y, up.z);
    virtualCam.lookAt(lookTarget.x, -lookTarget.y, lookTarget.z);
    virtualCam.fov = camera.fov;
    virtualCam.aspect = camera.aspect;
    virtualCam.near = camera.near;
    virtualCam.far = camera.far;
    virtualCam.updateProjectionMatrix();
    virtualCam.updateMatrixWorld();
    textureMatrix.copy(bias).multiply(virtualCam.projectionMatrix).multiply(virtualCam.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevClip = renderer.clippingPlanes;
    floor.visible = false;
    renderer.clippingPlanes = [FLOOR_PLANE];
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, virtualCam);
    renderer.setRenderTarget(prevTarget);
    renderer.clippingPlanes = prevClip;
    floor.visible = true;
  }

  return {
    update,
    setSize(w: number, h: number) {
      target.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    },
  };
}
