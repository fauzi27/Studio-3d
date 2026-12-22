import * as THREE from 'three';

/**
 * Generates a refined composite 3D articulated studio mannequin stand-in
 * with genuine AnimationClip tracks (Idle, Walk, Wave) so the viewport and
 * animation pipeline work immediately before a user imports their own GLB.
 */
export function buildStudioStandInCharacter(): {
  group: THREE.Group;
  clips: THREE.AnimationClip[];
} {
  const root = new THREE.Group();
  root.name = 'StudioStandIn';

  // Calibrated PBR material contrast (matte ceramic/polymer vs satin graphite vs amber visor accent)
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xd4d7dc,
    roughness: 0.42,
    metalness: 0.12,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x262a33,
    roughness: 0.68,
    metalness: 0.35,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: 0x7c8492,
    roughness: 0.25,
    metalness: 0.86,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.1,
    metalness: 0.9,
    emissive: 0xe5a00d,
    emissiveIntensity: 0.42,
  });

  // Helper to ensure every mesh casts and receives shadows cleanly
  const makeMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Pelvis / Hips root pivot (y = 0.96m)
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, 0.96, 0);
  root.add(hips);

  const pelvisMesh = makeMesh(new THREE.BoxGeometry(0.28, 0.12, 0.19), jointMat, 'Pelvis');
  hips.add(pelvisMesh);
  const beltTrim = makeMesh(new THREE.BoxGeometry(0.3, 0.035, 0.21), metalTrimMat, 'BeltTrim');
  beltTrim.position.y = 0.04;
  hips.add(beltTrim);

  // Spine & Torso
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.07, 0);
  hips.add(spine);

  const waist = makeMesh(new THREE.CylinderGeometry(0.115, 0.12, 0.16, 20), jointMat, 'Waist');
  waist.position.y = 0.08;
  spine.add(waist);

  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.16, 0);
  spine.add(chest);

  const chestCore = makeMesh(new THREE.BoxGeometry(0.36, 0.3, 0.22), shellMat, 'ChestArmor');
  chestCore.position.y = 0.15;
  chest.add(chestCore);

  const sternumPlate = makeMesh(new THREE.BoxGeometry(0.16, 0.18, 0.04), metalTrimMat, 'Sternum');
  sternumPlate.position.set(0, 0.18, 0.11);
  chest.add(sternumPlate);

  const chestBeacon = makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 20), visorMat, 'ChestEmblem');
  chestBeacon.rotation.x = Math.PI / 2;
  chestBeacon.position.set(0, 0.18, 0.132);
  chest.add(chestBeacon);

  const collar = makeMesh(new THREE.TorusGeometry(0.095, 0.022, 12, 24), metalTrimMat, 'Collar');
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.31;
  chest.add(collar);

  // Neck & Head
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.set(0, 0.34, 0);
  chest.add(headGroup);

  const neck = makeMesh(new THREE.CylinderGeometry(0.052, 0.064, 0.09, 16), jointMat, 'Neck');
  neck.position.y = 0.02;
  headGroup.add(neck);

  const cranium = makeMesh(new THREE.SphereGeometry(0.128, 32, 24), shellMat, 'Cranium');
  cranium.scale.set(0.92, 1.08, 1.0);
  cranium.position.y = 0.17;
  headGroup.add(cranium);

  const jaw = makeMesh(new THREE.CylinderGeometry(0.072, 0.058, 0.085, 20), jointMat, 'Jaw');
  jaw.position.set(0, 0.09, 0.032);
  headGroup.add(jaw);

  const visorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    roughness: 0.08,
    metalness: 0.92,
  });
  const visorShell = makeMesh(new THREE.CylinderGeometry(0.124, 0.121, 0.058, 28, 1, false, -0.82, 1.64), visorGlassMat, 'VisorShell');
  visorShell.scale.set(0.96, 1.0, 1.02);
  visorShell.position.set(0, 0.168, 0.004);
  headGroup.add(visorShell);

  const visorGlow = makeMesh(new THREE.CylinderGeometry(0.126, 0.126, 0.014, 24, 1, false, -0.58, 1.16), visorMat, 'VisorStrip');
  visorGlow.scale.set(0.96, 1.0, 1.02);
  visorGlow.position.set(0, 0.168, 0.004);
  headGroup.add(visorGlow);

  const earCapL = makeMesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 18), metalTrimMat, 'EarCapL');
  earCapL.rotation.z = Math.PI / 2;
  earCapL.position.set(0.122, 0.168, 0);
  headGroup.add(earCapL);

  const earCapR = earCapL.clone();
  earCapR.name = 'EarCapR';
  earCapR.position.x = -0.122;
  headGroup.add(earCapR);

  // Arms factory
  const buildArm = (side: 1 | -1, prefix: string) => {
    const shoulder = new THREE.Group();
    shoulder.name = `${prefix}Shoulder`;
    shoulder.position.set(side * 0.235, 0.26, 0);
    chest.add(shoulder);

    const pauldron = makeMesh(new THREE.SphereGeometry(0.078, 20, 16), shellMat, `${prefix}Pauldron`);
    shoulder.add(pauldron);

    const upperArm = makeMesh(new THREE.CylinderGeometry(0.044, 0.038, 0.26, 16), jointMat, `${prefix}UpperArm`);
    upperArm.position.y = -0.15;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.name = `${prefix}Elbow`;
    elbow.position.set(0, -0.29, 0);
    shoulder.add(elbow);

    const elbowJoint = makeMesh(new THREE.SphereGeometry(0.042, 16, 12), metalTrimMat, `${prefix}ElbowJoint`);
    elbow.add(elbowJoint);

    const forearm = makeMesh(new THREE.CylinderGeometry(0.045, 0.035, 0.24, 16), shellMat, `${prefix}Forearm`);
    forearm.position.y = -0.14;
    elbow.add(forearm);

    const hand = makeMesh(new THREE.BoxGeometry(0.06, 0.09, 0.04), jointMat, `${prefix}Hand`);
    hand.position.y = -0.29;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(1, 'Left');
  const rightArm = buildArm(-1, 'Right');

  // Legs factory
  const buildLeg = (side: 1 | -1, prefix: string) => {
    const hip = new THREE.Group();
    hip.name = `${prefix}Hip`;
    hip.position.set(side * 0.1, -0.04, 0);
    hips.add(hip);

    const hipJoint = makeMesh(new THREE.SphereGeometry(0.056, 16, 14), jointMat, `${prefix}HipJoint`);
    hip.add(hipJoint);

    const thigh = makeMesh(new THREE.CylinderGeometry(0.066, 0.052, 0.38, 18), shellMat, `${prefix}Thigh`);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = `${prefix}Knee`;
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    const kneeJoint = makeMesh(new THREE.SphereGeometry(0.052, 16, 12), metalTrimMat, `${prefix}KneeJoint`);
    knee.add(kneeJoint);

    const shin = makeMesh(new THREE.CylinderGeometry(0.054, 0.044, 0.38, 18), shellMat, `${prefix}Shin`);
    shin.position.y = -0.21;
    knee.add(shin);

    const foot = makeMesh(new THREE.BoxGeometry(0.11, 0.075, 0.24), jointMat, `${prefix}Foot`);
    foot.position.set(0, -0.455, 0.05);
    knee.add(foot);

    const sole = makeMesh(new THREE.BoxGeometry(0.118, 0.025, 0.25), metalTrimMat, `${prefix}Sole`);
    sole.position.set(0, -0.487, 0.05);
    knee.add(sole);

    return { hip, knee };
  };

  buildLeg(1, 'Left');
  buildLeg(-1, 'Right');

  // Helper to build quaternion keyframes cleanly from euler angles
  const eulerQuatTrack = (
    nodeName: string,
    times: number[],
    angles: Array<[number, number, number]>
  ): THREE.QuaternionKeyframeTrack => {
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const values: number[] = [];
    for (const [rx, ry, rz] of angles) {
      e.set(rx, ry, rz, 'XYZ');
      q.setFromEuler(e);
      values.push(q.x, q.y, q.z, q.w);
    }
    return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
  };

  // Clip 1: Idle (breathing chest, subtle head glance, relaxed shoulders)
  const idleTimes = [0, 1.5, 3.0];
  const idleClip = new THREE.AnimationClip('Idle', 3.0, [
    new THREE.VectorKeyframeTrack('Hips.position', idleTimes, [
      0, 0.96, 0,
      0, 0.945, 0,
      0, 0.96, 0,
    ]),
    eulerQuatTrack('Chest', idleTimes, [
      [0.02, 0, 0],
      [-0.02, 0.03, 0],
      [0.02, 0, 0],
    ]),
    eulerQuatTrack('Head', [0, 1.0, 2.0, 3.0], [
      [0, 0, 0],
      [0.03, 0.14, 0],
      [-0.02, -0.1, 0],
      [0, 0, 0],
    ]),
    eulerQuatTrack('LeftShoulder', idleTimes, [
      [0, 0, 0.12],
      [0.03, 0, 0.16],
      [0, 0, 0.12],
    ]),
    eulerQuatTrack('RightShoulder', idleTimes, [
      [0, 0, -0.12],
      [0.03, 0, -0.16],
      [0, 0, -0.12],
    ]),
    eulerQuatTrack('LeftElbow', idleTimes, [
      [-0.18, 0, 0],
      [-0.24, 0, 0],
      [-0.18, 0, 0],
    ]),
    eulerQuatTrack('RightElbow', idleTimes, [
      [-0.18, 0, 0],
      [-0.24, 0, 0],
      [-0.18, 0, 0],
    ]),
  ]);

  // Clip 2: Walk (in-place cinematic stride cycle)
  const wTimes = [0, 0.35, 0.7, 1.05, 1.4];
  const walkClip = new THREE.AnimationClip('Walk', 1.4, [
    new THREE.VectorKeyframeTrack('Hips.position', wTimes, [
      0, 0.94, 0,
      0, 0.98, 0,
      0, 0.94, 0,
      0, 0.98, 0,
      0, 0.94, 0,
    ]),
    eulerQuatTrack('Chest', wTimes, [
      [0.05, -0.12, 0],
      [0.03, 0, 0],
      [0.05, 0.12, 0],
      [0.03, 0, 0],
      [0.05, -0.12, 0],
    ]),
    eulerQuatTrack('LeftHip', wTimes, [
      [-0.45, 0, 0],
      [0, 0, 0],
      [0.45, 0, 0],
      [0.05, 0, 0],
      [-0.45, 0, 0],
    ]),
    eulerQuatTrack('LeftKnee', wTimes, [
      [0.08, 0, 0],
      [0.45, 0, 0],
      [0.12, 0, 0],
      [0.65, 0, 0],
      [0.08, 0, 0],
    ]),
    eulerQuatTrack('RightHip', wTimes, [
      [0.45, 0, 0],
      [0.05, 0, 0],
      [-0.45, 0, 0],
      [0, 0, 0],
      [0.45, 0, 0],
    ]),
    eulerQuatTrack('RightKnee', wTimes, [
      [0.12, 0, 0],
      [0.65, 0, 0],
      [0.08, 0, 0],
      [0.45, 0, 0],
      [0.12, 0, 0],
    ]),
    eulerQuatTrack('LeftShoulder', wTimes, [
      [0.42, 0, 0.08],
      [0, 0, 0.08],
      [-0.42, 0, 0.08],
      [0, 0, 0.08],
      [0.42, 0, 0.08],
    ]),
    eulerQuatTrack('RightShoulder', wTimes, [
      [-0.42, 0, -0.08],
      [0, 0, -0.08],
      [0.42, 0, -0.08],
      [0, 0, -0.08],
      [-0.42, 0, -0.08],
    ]),
    eulerQuatTrack('LeftElbow', wTimes, [
      [-0.3, 0, 0],
      [-0.45, 0, 0],
      [-0.65, 0, 0],
      [-0.35, 0, 0],
      [-0.3, 0, 0],
    ]),
    eulerQuatTrack('RightElbow', wTimes, [
      [-0.65, 0, 0],
      [-0.35, 0, 0],
      [-0.3, 0, 0],
      [-0.45, 0, 0],
      [-0.65, 0, 0],
    ]),
  ]);

  // Clip 3: Run (dynamic forward-lean sprint cycle for Idle/Walk/Run blending)
  const rTimes = [0, 0.2, 0.4, 0.6, 0.8];
  const runClip = new THREE.AnimationClip('Run', 0.8, [
    new THREE.VectorKeyframeTrack('Hips.position', rTimes, [
      0, 0.91, 0,
      0, 1.03, 0,
      0, 0.91, 0,
      0, 1.03, 0,
      0, 0.91, 0,
    ]),
    eulerQuatTrack('Chest', rTimes, [
      [0.24, -0.2, 0],
      [0.19, 0, 0],
      [0.24, 0.2, 0],
      [0.19, 0, 0],
      [0.24, -0.2, 0],
    ]),
    eulerQuatTrack('Head', rTimes, [
      [-0.18, 0.14, 0],
      [-0.14, 0, 0],
      [-0.18, -0.14, 0],
      [-0.14, 0, 0],
      [-0.18, 0.14, 0],
    ]),
    eulerQuatTrack('LeftHip', rTimes, [
      [-0.85, 0, 0],
      [0.05, 0, 0],
      [0.78, 0, 0],
      [-0.25, 0, 0],
      [-0.85, 0, 0],
    ]),
    eulerQuatTrack('LeftKnee', rTimes, [
      [0.16, 0, 0],
      [0.85, 0, 0],
      [0.35, 0, 0],
      [1.25, 0, 0],
      [0.16, 0, 0],
    ]),
    eulerQuatTrack('RightHip', rTimes, [
      [0.78, 0, 0],
      [-0.25, 0, 0],
      [-0.85, 0, 0],
      [0.05, 0, 0],
      [0.78, 0, 0],
    ]),
    eulerQuatTrack('RightKnee', rTimes, [
      [0.35, 0, 0],
      [1.25, 0, 0],
      [0.16, 0, 0],
      [0.85, 0, 0],
      [0.35, 0, 0],
    ]),
    eulerQuatTrack('LeftShoulder', rTimes, [
      [0.85, 0, 0.14],
      [0, 0, 0.14],
      [-0.85, 0, 0.14],
      [0, 0, 0.14],
      [0.85, 0, 0.14],
    ]),
    eulerQuatTrack('RightShoulder', rTimes, [
      [-0.85, 0, -0.14],
      [0, 0, -0.14],
      [0.85, 0, -0.14],
      [0, 0, -0.14],
      [-0.85, 0, -0.14],
    ]),
    eulerQuatTrack('LeftElbow', rTimes, [
      [-1.05, 0, 0],
      [-1.25, 0, 0],
      [-1.4, 0, 0],
      [-1.15, 0, 0],
      [-1.05, 0, 0],
    ]),
    eulerQuatTrack('RightElbow', rTimes, [
      [-1.4, 0, 0],
      [-1.15, 0, 0],
      [-1.05, 0, 0],
      [-1.25, 0, 0],
      [-1.4, 0, 0],
    ]),
  ]);

  // Clip 4: Wave (director greeting gesture)
  const gvTimes = [0, 0.5, 0.9, 1.3, 1.7, 2.2];
  const waveClip = new THREE.AnimationClip('Wave', 2.2, [
    eulerQuatTrack('LeftShoulder', gvTimes, [
      [0, 0, 0.12],
      [-0.2, 0, 2.25],
      [-0.2, 0, 2.45],
      [-0.2, 0, 2.15],
      [-0.2, 0, 2.4],
      [0, 0, 0.12],
    ]),
    eulerQuatTrack('LeftElbow', gvTimes, [
      [-0.18, 0, 0],
      [-0.85, 0, 0.3],
      [-1.05, 0, -0.35],
      [-0.85, 0, 0.35],
      [-1.05, 0, -0.25],
      [-0.18, 0, 0],
    ]),
    eulerQuatTrack('Head', gvTimes, [
      [0, 0, 0],
      [-0.04, 0.14, 0.06],
      [-0.04, 0.18, 0.08],
      [-0.04, 0.12, 0.05],
      [-0.04, 0.16, 0.06],
      [0, 0, 0],
    ]),
    eulerQuatTrack('Chest', gvTimes, [
      [0, 0, 0],
      [-0.04, -0.1, -0.05],
      [-0.04, -0.12, -0.06],
      [-0.04, -0.08, -0.04],
      [-0.04, -0.1, -0.05],
      [0, 0, 0],
    ]),
  ]);

  // Avoid unused var warning cleanly
  void leftArm;
  void rightArm;

  return {
    group: root,
    clips: [idleClip, walkClip, runClip, waveClip],
  };
}
