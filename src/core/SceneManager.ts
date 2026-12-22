import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { LightingConfig, LightingPresetId } from '../types/studio';
import { computeGroundOffsetY, computeNormalizationScale } from '../assets/assetUtils';
import { disposeObject3D } from '../utils/disposal';

export interface LightingPresetDef {
  id: LightingPresetId;
  label: string;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  rimPos: [number, number, number];
  exposure: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetDef> = {
  'studio-warm': {
    id: 'studio-warm',
    label: 'Studio Warm',
    backgroundHex: 0x0c0f15,
    fogHex: 0x0c0f15,
    fogDensity: 0.038,
    keyColor: 0xffe8c8,
    keyIntensity: 2.9,
    keyPos: [4.2, 6.8, 5.0],
    hemiSky: 0x7b9cc6,
    hemiGround: 0x161414,
    hemiIntensity: 0.62,
    rimColor: 0x6ea8f5,
    rimIntensity: 1.55,
    rimPos: [-4.2, 4.0, -4.6],
    exposure: 1.0,
  },
  'cool-noir': {
    id: 'cool-noir',
    label: 'Cool Noir',
    backgroundHex: 0x090d14,
    fogHex: 0x090d14,
    fogDensity: 0.036,
    keyColor: 0xc8def8,
    keyIntensity: 2.45,
    keyPos: [-4.8, 6.2, 4.0],
    hemiSky: 0x41608a,
    hemiGround: 0x0f1218,
    hemiIntensity: 0.55,
    rimColor: 0xe5a00d,
    rimIntensity: 1.65,
    rimPos: [4.2, 3.6, -4.8],
    exposure: 1.05,
  },
  'high-key': {
    id: 'high-key',
    label: 'High Key',
    backgroundHex: 0x262b35,
    fogHex: 0x262b35,
    fogDensity: 0.018,
    keyColor: 0xffffff,
    keyIntensity: 3.1,
    keyPos: [3.5, 8.5, 6.0],
    hemiSky: 0xdce6f5,
    hemiGround: 0x3b3d42,
    hemiIntensity: 1.35,
    rimColor: 0xe8f0ff,
    rimIntensity: 1.1,
    rimPos: [-3.5, 5.0, -4.0],
    exposure: 1.12,
  },
  'sunset-rim': {
    id: 'sunset-rim',
    label: 'Golden Hour',
    backgroundHex: 0x161213,
    fogHex: 0x161213,
    fogDensity: 0.03,
    keyColor: 0xffba73,
    keyIntensity: 3.2,
    keyPos: [6.0, 3.2, 3.8],
    hemiSky: 0x62739e,
    hemiGround: 0x2a1f1c,
    hemiIntensity: 0.72,
    rimColor: 0xff8b4d,
    rimIntensity: 1.9,
    rimPos: [-5.0, 2.8, -4.5],
    exposure: 1.06,
  },
};

function createStudioFloorTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  cCtx.fillStyle = '#11141a';
  cCtx.fillRect(0, 0, size, size);

  // Ultra-fine matte concrete grain (no blocky speckles)
  for (let i = 0; i < 6500; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * size;
    const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * size;
    const alpha = 0.012 + Math.abs(Math.sin(i * 3.1)) * 0.016;
    cCtx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.5})`;
    cCtx.fillRect(px, py, 1, 1);
  }

  // Subtle architectural expansion seams
  cCtx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  cCtx.lineWidth = 1;
  cCtx.strokeRect(0.5, 0.5, size - 1, size - 1);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 14);
  map.anisotropy = Math.min(8, maxAnisotropy);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#b8b8b8'; // ~0.72 satin-matte stage floor
  rCtx.fillRect(0, 0, 256, 256);
  const roughGrad = rCtx.createLinearGradient(0, 0, 256, 256);
  roughGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
  roughGrad.addColorStop(0.5, 'rgba(0,0,0,0.08)');
  roughGrad.addColorStop(1, 'rgba(255,255,255,0.05)');
  rCtx.fillStyle = roughGrad;
  rCtx.fillRect(0, 0, 256, 256);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(14, 14);
  roughnessMap.anisotropy = Math.min(4, maxAnisotropy);

  return { map, roughnessMap };
}

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly keyLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly stageGroup: THREE.Group;
  public readonly floorMesh: THREE.Mesh;
  public readonly gridHelper: THREE.GridHelper;
  public readonly environmentContainer: THREE.Group;

  private pmremEnvTexture: THREE.Texture | null = null;
  private activeEnvModel: THREE.Object3D | null = null;
  private floorTextures: { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.scene = new THREE.Scene();
    const def = LIGHTING_PRESETS['studio-warm'];
    this.scene.background = new THREE.Color(def.backgroundHex);
    this.scene.fog = new THREE.FogExp2(def.fogHex, def.fogDensity);

    // Procedural RoomEnvironment for crisp PBR metallic reflections on all devices
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.pmremEnvTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnvTexture;
    pmrem.dispose();

    // Balanced 3-point warm/cool studio lighting rig
    this.hemiLight = new THREE.HemisphereLight(def.hemiSky, def.hemiGround, def.hemiIntensity);
    this.hemiLight.position.set(0, 18, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(def.keyColor, def.keyIntensity);
    this.keyLight.position.set(...def.keyPos);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 26;
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 6;
    this.keyLight.shadow.camera.bottom = -6;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(def.rimColor, def.rimIntensity);
    this.rimLight.position.set(...def.rimPos);
    this.scene.add(this.rimLight);

    // Soundstage composite group (floor deck + cyclorama marker rings + subtle backdrop)
    this.stageGroup = new THREE.Group();
    this.stageGroup.name = 'StudioCycloramaStage';

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.floorTextures = createStudioFloorTexture(maxAniso);

    const floorGeo = new THREE.CircleGeometry(36, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.floorTextures.map,
      roughnessMap: this.floorTextures.roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
      envMapIntensity: 0.45,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = 'StudioFloor';
    this.floorMesh = floor;
    this.stageGroup.add(floor);

    // Subtle brass/amber turntable stage calibration ring (flush-offset by 0.008 to prevent Z-fighting)
    const outerRingGeo = new THREE.RingGeometry(1.56, 1.59, 64);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.42,
      metalness: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.008;
    outerRing.receiveShadow = true;
    this.stageGroup.add(outerRing);

    const centerMarkGeo = new THREE.RingGeometry(0.46, 0.478, 48);
    const centerMarkMat = new THREE.MeshStandardMaterial({
      color: 0xe5a00d,
      roughness: 0.3,
      metalness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const centerMark = new THREE.Mesh(centerMarkGeo, centerMarkMat);
    centerMark.rotation.x = -Math.PI / 2;
    centerMark.position.y = 0.009;
    this.stageGroup.add(centerMark);

    // Low cylindrical studio riser ring edge
    const stageRimGeo = new THREE.CylinderGeometry(1.62, 1.66, 0.03, 64, 1, true);
    const stageRimMat = new THREE.MeshStandardMaterial({
      color: 0x20252f,
      roughness: 0.35,
      metalness: 0.8,
      side: THREE.DoubleSide,
    });
    const stageRim = new THREE.Mesh(stageRimGeo, stageRimMat);
    stageRim.position.y = 0.015;
    this.stageGroup.add(stageRim);

    // Grounded rear soundstage truss arch so wide shots have purposeful film-set depth
    const archGroup = new THREE.Group();
    archGroup.name = 'StudioBackWallRig';
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1c2028,
      roughness: 0.52,
      metalness: 0.75,
    });
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x15181e,
      roughness: 0.7,
      metalness: 0.4,
    });
    const lightStripMat = new THREE.MeshStandardMaterial({
      color: 0x141820,
      emissive: 0x8ab4eb,
      emissiveIntensity: 0.5,
      roughness: 0.2,
    });

    const pillarGeo = new THREE.BoxGeometry(0.11, 2.9, 0.11);
    const footGeo = new THREE.BoxGeometry(0.38, 0.06, 0.38);
    const stripGeo = new THREE.BoxGeometry(0.035, 1.85, 0.035);
    const beamGeo = new THREE.BoxGeometry(5.6, 0.09, 0.12);

    const trussZ = -6.2;
    const trussXs = [-2.75, 2.75];
    for (const x of trussXs) {
      const foot = new THREE.Mesh(footGeo, baseMat);
      foot.position.set(x, 0.03, trussZ);
      archGroup.add(foot);

      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(x, 1.48, trussZ);
      archGroup.add(p);

      const strip = new THREE.Mesh(stripGeo, lightStripMat);
      strip.position.set(0, -0.05, 0.065);
      p.add(strip);
    }

    const crossBeam = new THREE.Mesh(beamGeo, pillarMat);
    crossBeam.position.set(0, 2.94, trussZ);
    archGroup.add(crossBeam);

    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.03, 0.035), lightStripMat);
    topStrip.position.set(0, -0.05, 0.05);
    crossBeam.add(topStrip);

    this.stageGroup.add(archGroup);

    this.scene.add(this.stageGroup);

    // Subtle crisp studio grid helper
    this.gridHelper = new THREE.GridHelper(24, 24, 0x3b4250, 0x1f242e);
    this.gridHelper.position.y = 0.004;
    const gridMats = Array.isArray(this.gridHelper.material)
      ? this.gridHelper.material
      : [this.gridHelper.material];
    for (const m of gridMats) {
      m.transparent = true;
      m.opacity = 0.55;
      m.depthWrite = false;
    }
    this.scene.add(this.gridHelper);

    // Imported 3D environment container
    this.environmentContainer = new THREE.Group();
    this.environmentContainer.name = 'ImportedEnvironmentContainer';
    this.scene.add(this.environmentContainer);
  }

  public applyLighting(config: LightingConfig): void {
    const def = LIGHTING_PRESETS[config.presetId] ?? LIGHTING_PRESETS['studio-warm'];
    this.scene.background = new THREE.Color(def.backgroundHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(def.fogHex);
      this.scene.fog.density = def.fogDensity;
    }

    this.keyLight.color.setHex(def.keyColor);
    this.keyLight.intensity = config.keyIntensity;
    this.keyLight.position.set(...def.keyPos);

    this.hemiLight.color.setHex(def.hemiSky);
    this.hemiLight.groundColor.setHex(def.hemiGround);
    this.hemiLight.intensity = config.fillIntensity;

    this.rimLight.color.setHex(def.rimColor);
    this.rimLight.intensity = def.rimIntensity;
    this.rimLight.position.set(...def.rimPos);

    this.stageGroup.visible = config.showStage;
    this.gridHelper.visible = config.showGrid;
  }

  public setEnvironmentModel(model: THREE.Group | null): void {
    if (this.activeEnvModel) {
      this.environmentContainer.remove(this.activeEnvModel);
      this.activeEnvModel = null;
    }
    if (!model) return;

    model.position.set(0, 0, 0);
    model.scale.set(1, 1, 1);
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = computeNormalizationScale(size, 0, 22);
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y += computeGroundOffsetY(scaledBox.min.y, -0.02);
    }

    this.environmentContainer.add(model);
    this.activeEnvModel = model;
  }

  public dispose(): void {
    if (this.pmremEnvTexture) {
      this.pmremEnvTexture.dispose();
      this.pmremEnvTexture = null;
    }
    if (this.floorTextures) {
      this.floorTextures.map.dispose();
      this.floorTextures.roughnessMap.dispose();
      this.floorTextures = null;
    }
    disposeObject3D(this.stageGroup);
    this.gridHelper.geometry.dispose();
    const gridMats = Array.isArray(this.gridHelper.material)
      ? this.gridHelper.material
      : [this.gridHelper.material];
    gridMats.forEach((m) => m.dispose());
  }
}
