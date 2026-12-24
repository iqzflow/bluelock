import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Ready-to-plug GLTF/GLB Custom Model + Texture Variant + AnimationMixer pipeline.
 * Once you upload your named .glb/.gltf models into public/models/, register them here:
 *
 * Example:
 * export const CUSTOM_MODELS = {
 *   isagi: { url: './models/isagi.glb', scale: 1.0, textureOverrides: { body: './assets/alt_kit.png' }, animations: { idle: 'Idle', run: 'Sprint', kick: 'Shoot' } },
 * };
 */
export const CUSTOM_MODELS = {};

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
const gltfCache = new Map();

export async function loadCustomCharacterModel(strikerSpec) {
  const entry = CUSTOM_MODELS[strikerSpec.id];
  if (!entry) return null;

  try {
    let base = gltfCache.get(entry.url);
    if (!base) {
      base = await loader.loadAsync(entry.url);
      gltfCache.set(entry.url, base);
    }

    const clonedScene = cloneSkeleton(base.scene);
    clonedScene.scale.setScalar(entry.scale ?? 1.0);

    // Optional texture tweaks / variant recoloring by mesh or material name
    if (entry.textureOverrides || entry.tintHex) {
      clonedScene.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((origMat) => {
          const mat = origMat.clone();
          const key = (obj.name || mat.name || '').toLowerCase();
          if (entry.textureOverrides) {
            for (const [match, texUrl] of Object.entries(entry.textureOverrides)) {
              if (key.includes(match.toLowerCase())) {
                const t = texLoader.load(texUrl);
                t.colorSpace = THREE.SRGBColorSpace;
                t.flipY = false;
                mat.map = t;
                mat.needsUpdate = true;
              }
            }
          }
          if (entry.tintHex && mat.color) {
            mat.color.lerp(new THREE.Color(entry.tintHex), entry.tintAmount ?? 0.35);
          }
          obj.material = mat;
        });
      });
    }

    // Bind preferred AnimationMixer clips
    const mixer = new THREE.AnimationMixer(clonedScene);
    const actions = {};
    const clipMap = entry.animations ?? {};
    for (const [stateName, clipHint] of Object.entries(clipMap)) {
      const clip = base.animations.find(
        (c) => c.name.toLowerCase() === clipHint.toLowerCase() || c.name.toLowerCase().includes(clipHint.toLowerCase())
      );
      if (clip) {
        actions[stateName] = mixer.clipAction(clip);
      }
    }

    return { scene: clonedScene, mixer, actions, activeAction: null };
  } catch (err) {
    console.warn(`[ModelPipeline] Could not load ${entry.url}, falling back to procedural rig:`, err);
    return null;
  }
}

export function playModelAnimation(customModel, stateName, fade = 0.16, loop = true) {
  if (!customModel?.actions) return;
  const next = customModel.actions[stateName] || customModel.actions.idle;
  if (!next || next === customModel.activeAction) return;
  next.reset();
  next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
  next.clampWhenFinished = !loop;
  next.fadeIn(fade).play();
  if (customModel.activeAction) {
    customModel.activeAction.fadeOut(fade);
  }
  customModel.activeAction = next;
}
