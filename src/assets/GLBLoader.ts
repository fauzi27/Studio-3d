import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { ClipMetadata, ModelMetadata } from '../types/studio';
import { validateModelFile, validateModelUrl } from './assetUtils';

export interface LoadedGLBResult {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  metadata: ModelMetadata;
  warning?: string;
}

export interface LoadProgressCallback {
  (progress: number | null, message: string): void;
}

export function extractModelMetadata(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[],
  generator?: string
): ModelMetadata {
  let meshCount = 0;
  let skinnedMeshCount = 0;
  let triangleCount = 0;
  let hasMorphTargets = false;
  const boneSet = new Set<THREE.Object3D>();
  const materialSet = new Set<THREE.Material>();
  const textureSet = new Set<THREE.Texture>();

  root.updateMatrixWorld(true);

  root.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      boneSet.add(obj);
    }

    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      meshCount += 1;
      const geo = mesh.geometry;
      if (geo) {
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (geo.attributes.position) {
          triangleCount += Math.floor(geo.attributes.position.count / 3);
        }
        if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) {
          hasMorphTargets = true;
        }
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mat of mats) {
        materialSet.add(mat);
        const rec = mat as unknown as Record<string, unknown>;
        for (const value of Object.values(rec)) {
          if (value instanceof THREE.Texture) {
            textureSet.add(value);
          }
        }
      }
    }

    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      skinnedMeshCount += 1;
      if (skinned.skeleton) {
        for (const b of skinned.skeleton.bones) {
          boneSet.add(b);
        }
      }
    }
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  }

  const clipList: ClipMetadata[] = animations.map((clip, index) => ({
    name: clip.name?.trim() || `Clip ${index + 1}`,
    duration: Number.isFinite(clip.duration) ? clip.duration : 0,
    trackCount: clip.tracks.length,
    index,
  }));

  return {
    meshCount,
    skinnedMeshCount,
    boneCount: boneSet.size,
    triangleCount,
    materialCount: materialSet.size,
    textureCount: textureSet.size,
    hasSkeleton: skinnedMeshCount > 0 || boneSet.size > 0,
    hasMorphTargets,
    dimensions: {
      x: Number.isFinite(size.x) ? size.x : 0,
      y: Number.isFinite(size.y) ? size.y : 0,
      z: Number.isFinite(size.z) ? size.z : 0,
    },
    animations: clipList,
    generator,
  };
}

export class StudioGLBLoader {
  private readonly loader: GLTFLoader;

  constructor() {
    this.loader = new GLTFLoader();
    THREE.Cache.enabled = false;
  }

  private configureMeshes(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (mat && 'envMapIntensity' in mat) {
            (mat as THREE.MeshStandardMaterial).envMapIntensity = 1.0;
          }
        }
      }
    });
  }

  private finalizeGltf(gltf: GLTF, warning?: string): LoadedGLBResult {
    const root = gltf.scene || new THREE.Group();
    this.configureMeshes(root);
    const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
    const generator =
      gltf.asset && typeof gltf.asset.generator === 'string' ? gltf.asset.generator : undefined;
    const metadata = extractModelMetadata(root, animations, generator);

    return {
      scene: root,
      animations,
      metadata,
      warning,
    };
  }

  public async loadFromFile(file: File, onProgress?: LoadProgressCallback): Promise<LoadedGLBResult> {
    const validation = validateModelFile(file.name, file.size);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid model file.');
    }

    onProgress?.(null, `Reading ${file.name}...`);

    const arrayBuffer = await file.arrayBuffer();
    onProgress?.(null, `Parsing ${file.name}...`);

    return new Promise<LoadedGLBResult>((resolve, reject) => {
      try {
        this.loader.parse(
          arrayBuffer,
          '',
          (gltf) => {
            onProgress?.(100, 'Preparing scene...');
            resolve(this.finalizeGltf(gltf, validation.warning));
          },
          (err) => {
            const msg = err instanceof Error ? err.message : 'Unable to parse GLB/GLTF file.';
            reject(new Error(`Failed to parse "${file.name}": ${msg}`));
          }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected parser error.';
        reject(new Error(`Failed to parse "${file.name}": ${msg}`));
      }
    });
  }

  public async loadFromUrl(url: string, onProgress?: LoadProgressCallback): Promise<LoadedGLBResult> {
    const validation = validateModelUrl(url);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid model URL.');
    }

    const trimmed = url.trim();
    onProgress?.(0, 'Connecting to model URL...');

    return new Promise<LoadedGLBResult>((resolve, reject) => {
      this.loader.load(
        trimmed,
        (gltf) => {
          onProgress?.(100, 'Preparing scene...');
          resolve(this.finalizeGltf(gltf, validation.warning));
        },
        (event) => {
          if (event.lengthComputable && event.total > 0) {
            const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
            onProgress?.(pct, `Downloading model... ${pct}%`);
          } else {
            onProgress?.(null, 'Downloading model...');
          }
        },
        (err) => {
          const msg =
            err instanceof Error
              ? err.message
              : 'Network or CORS error while fetching model URL.';
          reject(new Error(`Could not load URL: ${msg}`));
        }
      );
    });
  }
}
