import * as THREE from 'three';
import { addInkOutline, createAnimeFaceTexture, createWrappedJerseyTexture, getSoftToonRamp, makeToonMat } from './materials.js';

function createAuraShaderMat(colorHex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 V = normalize(vViewPos);
        float rim = pow(1.0 - abs(dot(normalize(vNormalView), V)), 1.6);
        float wave = 0.55 + 0.45 * sin(vUv.x * 32.0 + sin(vUv.y * 8.0 - uTime * 9.0) * 2.0);
        float fade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float a = rim * wave * fade * uOpacity;
        gl_FragColor = vec4(uColor * 1.15, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createHairGroup(style, color, accentColor) {
  const hair = new THREE.Group();
  const mat = makeToonMat(color, { soft: true });
  const accentMat = makeToonMat(accentColor, { emissive: accentColor, emissiveIntensity: 0.14 });

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.355, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
  cap.position.y = 0.05;
  cap.rotation.x = -0.26;
  addInkOutline(cap, 1.06);
  hair.add(cap);

  const lockGeo = new THREE.ConeGeometry(0.095, 0.34, 6);
  const addLock = (x, y, z, rx, ry, rz, sx, sy, sz, isAccent = false) => {
    const m = new THREE.Mesh(lockGeo, isAccent ? accentMat : mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    addInkOutline(m, 1.065);
    hair.add(m);
    return m;
  };

  if (style === 'spiky') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addLock(Math.sin(a) * 0.24, 0.28, Math.cos(a) * 0.22, Math.cos(a) * 0.85, 0, -Math.sin(a) * 0.72, 1.05, 1.15, 0.85);
    }
    addLock(0, 0.38, -0.02, -0.25, 0, 0.12, 1.25, 1.2, 0.9);
    addLock(0, 0.2, 0.3, 1.72, 0, 0.16, 0.8, 0.78, 0.55);
    addLock(-0.15, 0.19, 0.28, 1.68, 0.25, 0.42, 0.72, 0.82, 0.55);
    addLock(0.15, 0.19, 0.28, 1.68, -0.25, -0.42, 0.72, 0.82, 0.55);
    addLock(-0.25, 0.04, 0.2, 1.95, 0.5, 0.55, 0.65, 1.0, 0.55);
    addLock(0.25, 0.04, 0.2, 1.95, -0.5, -0.55, 0.65, 1.0, 0.55);
  } else if (style === 'swept') {
    addLock(0.06, 0.26, 0.3, 1.62, -0.22, -0.44, 1.32, 1.28, 0.55);
    addLock(0.18, 0.2, 0.25, 1.82, -0.45, -0.52, 0.86, 1.08, 0.55);
    addLock(-0.17, 0.24, 0.27, 1.55, 0.32, 0.48, 0.94, 1.05, 0.55);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.55 + (i / 5) * Math.PI * 0.9;
      addLock(Math.cos(a) * 0.26, 0.24, Math.sin(a) * 0.22, -0.55, 0, Math.cos(a) * -0.45, 1.1, 1.25, 0.8);
    }
  } else if (style === 'fluffy') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.145, 1), mat);
      tuft.position.set(Math.cos(a) * 0.23, 0.22 + (i % 3) * 0.05, Math.sin(a) * 0.22);
      tuft.scale.set(1.18, 0.88, 1.12);
      addInkOutline(tuft, 1.05);
      hair.add(tuft);
    }
    addLock(0.02, 0.19, 0.3, 1.68, 0, 0.22, 1.1, 0.82, 0.55);
  } else if (style === 'wild') {
    addLock(0, 0.47, -0.02, -0.18, 0, 0, 1.35, 1.55, 0.9, true);
    addLock(-0.2, 0.4, -0.05, -0.15, 0, 0.48, 1.05, 1.42, 0.85);
    addLock(0.2, 0.4, -0.05, -0.15, 0, -0.48, 1.05, 1.42, 0.85, true);
    addLock(-0.14, 0.36, -0.22, -0.68, 0, 0.35, 1.15, 1.38, 0.85, true);
    addLock(0.14, 0.36, -0.22, -0.68, 0, -0.35, 1.15, 1.38, 0.85);
    addLock(0, 0.28, 0.27, 1.05, 0, 0, 0.9, 0.92, 0.68);
  } else if (style === 'long') {
    addLock(-0.14, 0.2, 0.28, 1.68, 0.22, 0.32, 0.92, 0.95, 0.55);
    addLock(0.14, 0.2, 0.28, 1.68, -0.22, -0.32, 0.92, 0.95, 0.55);
    addLock(-0.27, 0.0, 0.14, 2.2, 0.35, 0.32, 0.8, 1.45, 0.62);
    addLock(0.27, 0.0, 0.14, 2.2, -0.35, -0.32, 0.8, 1.45, 0.62);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.23, 1.05, 8), mat);
    tail.position.set(0, -0.2, -0.35);
    tail.rotation.x = Math.PI + 0.45;
    tail.scale.set(1.25, 1.0, 0.68);
    addInkOutline(tail, 1.06);
    hair.add(tail);
    hair.userData.ponytail = tail;
  }

  return hair;
}

export function createAnimeCharacter(config, team, isGK = false) {
  const root = new THREE.Group();
  const scale = (config.heightScale ?? 1.0) * 1.18;

  const isBlue = team === 'blue';
  const jerseyBase = isGK ? (isBlue ? 0x065f46 : 0x92400e) : (config.jerseyColor ?? (isBlue ? 0x0b2250 : 0x3b0c1c));
  const jerseyTrim = isGK ? (isBlue ? 0x34d399 : 0xfbbf24) : (config.trimColor ?? config.accentHex ?? (isBlue ? 0x00e5ff : 0xff2a5f));
  const skinColor = config.skinColor ?? 0xf4cfb2;
  const eyeColor = config.eyeColor ?? config.accentHex ?? (isBlue ? 0x00e5ff : 0xff2a5f);

  const skinMat = makeToonMat(skinColor, { soft: true });
  const jerseyMat = makeToonMat(jerseyBase, { soft: true });
  const trimMat = makeToonMat(jerseyTrim, { emissive: jerseyTrim, emissiveIntensity: 0.16 });
  const shortsMat = makeToonMat(isBlue ? 0x07132c : 0x220810, { soft: true });
  const socksMat = makeToonMat(jerseyTrim, { emissive: jerseyTrim, emissiveIntensity: 0.16 });
  const bootMat = makeToonMat(0x0f172a, { emissive: jerseyTrim, emissiveIntensity: 0.28 });

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(scale);
  root.add(bodyPivot);

  const hips = new THREE.Group();
  hips.position.y = 1.08;
  bodyPivot.add(hips);

  // Sculpted Athletic Shorts
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.32, 14), shortsMat);
  pelvis.scale.set(1.08, 1.0, 0.72);
  addInkOutline(pelvis, 1.055);
  hips.add(pelvis);

  // Tapered Athletic Torso with FLUSH WRAPPED jersey CanvasTexture (NO sticking-out flat cards!)
  const wrappedJersey = createWrappedJerseyTexture(jerseyBase, jerseyTrim, config.num ?? 10);
  const torsoMat = new THREE.MeshToonMaterial({
    map: wrappedJersey,
    gradientMap: getSoftToonRamp(),
  });
  const torsoGeo = new THREE.CylinderGeometry(0.35, 0.25, 0.82, 20, 1, false);
  // Rotate UV alignment so jersey front faces +Z cleanly!
  torsoGeo.rotateY(-Math.PI / 2);
  const torso = new THREE.Mesh(torsoGeo, torsoMat);
  torso.position.y = 0.54;
  torso.scale.set(1.08, 1.0, 0.68);
  torso.castShadow = true;
  addInkOutline(torso, 1.05);
  hips.add(torso);

  // Fitted Neon Shoulder Caps (subtle emissive so zero bloom hotspot)
  [-0.32, 0.32].forEach((sx) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), trimMat);
    cap.position.set(sx, 0.83, 0);
    cap.scale.set(1.08, 0.86, 1.05);
    addInkOutline(cap, 1.06);
    hips.add(cap);
  });

  // Neck + Flush Collar
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.22, 10), skinMat);
  neck.position.y = 0.99;
  hips.add(neck);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.165, 0.028, 6, 16),
    new THREE.MeshBasicMaterial({ color: jerseyTrim })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.94;
  hips.add(collar);

  // Sculpted Anime Head with FLUSH EXPRESSIVE FACE TEXTURE (visible from every angle!)
  const headPivot = new THREE.Group();
  headPivot.position.y = 1.18;
  hips.add(headPivot);

  const faceTex = createAnimeFaceTexture(skinColor, eyeColor);
  const headGeo = new THREE.SphereGeometry(0.32, 22, 16);
  headGeo.rotateY(-Math.PI / 2); // Align face UV center (u=0.5) straight forward (+Z)!
  const headMat = new THREE.MeshToonMaterial({ map: faceTex, gradientMap: getSoftToonRamp() });
  const head = new THREE.Mesh(headGeo, headMat);
  head.scale.set(0.92, 1.04, 0.95);
  head.castShadow = true;
  addInkOutline(head, 1.055);
  headPivot.add(head);

  // Extra proud glowing anime iris rings (glows subtly in Unreal Bloom!)
  const eyeGlowMat = new THREE.MeshBasicMaterial({ color: eyeColor });
  const eyes = [];
  [-0.088, 0.088].forEach((ex) => {
    const iris = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.032, 12), eyeGlowMat);
    iris.position.set(ex, -0.015, 0.305);
    iris.rotation.y = ex < 0 ? -0.26 : 0.26;
    headPivot.add(iris);
    eyes.push(iris);
  });

  // Layered Anime Hair
  const hair = createHairGroup(config.hairStyle ?? 'spiky', config.hairColor ?? 0x101c33, jerseyTrim);
  headPivot.add(hair);

  // Articulated Arms with Elbows + Sculpted Hands / GK Gloves
  const handMat = isGK ? new THREE.MeshBasicMaterial({ color: jerseyTrim }) : skinMat;
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.4, 0.82, 0);
    hips.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 6, 10), jerseyMat);
    upper.position.y = -0.2;
    upper.castShadow = true;
    addInkOutline(upper, 1.06);
    shoulder.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 8), skinMat);
    elbow.position.y = -0.39;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.3, 6, 10), handMat);
    forearm.position.set(0, -0.56, 0.02);
    addInkOutline(forearm, 1.06);
    shoulder.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(isGK ? 0.115 : 0.08, 10, 8), handMat);
    hand.position.set(0, -0.76, 0.04);
    hand.scale.set(0.95, 1.15, 0.85);
    addInkOutline(hand, 1.06);
    shoulder.add(hand);

    return shoulder;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Articulated Legs with Kneepads + Ankle/Cleat Contours
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.175, -0.08, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.112, 0.32, 6, 10), shortsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    addInkOutline(thigh, 1.055);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.46;
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), skinMat);
    knee.add(kneeCap);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.35, 6, 10), socksMat);
    calf.position.y = -0.23;
    calf.castShadow = true;
    addInkOutline(calf, 1.055);
    knee.add(calf);

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.22, 5, 8), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.47, 0.11);
    addInkOutline(boot, 1.065);
    knee.add(boot);

    return { hip, knee, boot };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Crisp Ground Contact Shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.86, 20),
    new THREE.MeshBasicMaterial({ color: 0x01040c, transparent: true, opacity: 0.48, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  // Active Player Glowing Ring
  const activeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.18, 28),
    new THREE.MeshBasicMaterial({ color: jerseyTrim, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.065;
  root.add(activeRing);

  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(1.22, 1.38, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.058;
  root.add(targetRing);

  // Floating Active Indicator Diamond
  const arrow = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshBasicMaterial({ color: jerseyTrim })
  );
  arrow.scale.set(0.75, 1.3, 0.75);
  arrow.position.y = 3.25 * scale;
  arrow.visible = false;
  root.add(arrow);

  // Custom GLSL Flowing Anime Flame Aura (never washes out face to solid white!)
  const auraMat = createAuraShaderMat(jerseyTrim);
  const auraCone = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.62, 2.75, 24, 1, true), auraMat);
  auraCone.position.y = 1.48;
  root.add(auraCone);

  const auraEyeGlow = new THREE.PointLight(eyeColor, 0, 5.5);
  auraEyeGlow.position.set(0, 2.1, 0.55);
  root.add(auraEyeGlow);

  // Cleat Charge Ring around right shooting boot (lights up while holding SHOT / Space!)
  const cleatGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.34, 16),
    new THREE.MeshBasicMaterial({
      color: jerseyTrim,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  cleatGlow.position.set(0, -0.45, 0.14);
  legR.knee.add(cleatGlow);

  return {
    root, bodyPivot, hips, headPivot, hair, armL, armR, legL, legR,
    activeRing, targetRing, arrow, auraCone, auraMat, auraEyeGlow, eyeGlowMat, eyes, cleatGlow,
    accentHex: jerseyTrim,
    animPhase: Math.random() * 6,
    kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 0,
    lastYaw: 0,
    leanSmooth: 0,
  };
}

const damp = (curr, target, rate, dt) => curr + (target - curr) * (1 - Math.exp(-rate * dt));

export function animateCharacter(rig, state, dt, time) {
  const speed = state.speed ?? 0;
  const sprinting = state.sprinting ?? false;
  const egoActive = state.egoActive ?? false;
  const chargePower = state.chargePower ?? 0;
  const hideHead = state.hideHead ?? false;
  const turnBank = state.turnBank ?? 0;

  // Hide own head/hair seamlessly in FPP mode (zero camera clipping!)
  rig.headPivot.visible = !hideHead;
  rig.arrow.visible = Boolean(state.isControlled && !hideHead);

  // Smooth target pose values
  let tHipY = 1.07;
  let tHipX = 0;
  let tHipYRot = 0;
  let tHipZ = 0;
  let tArmLX = 0.08, tArmLZ = 0.22;
  let tArmRX = -0.08, tArmRZ = -0.22;
  let tLegLX = 0.06, tKneeLX = 0.16;
  let tLegRX = -0.06, tKneeRX = 0.16;
  let tHeadX = 0;
  let blendRate = 14;

  if (rig.diveTimer > 0) {
    rig.diveTimer = Math.max(0, rig.diveTimer - dt);
    tHipY = 0.72;
    tHipZ = rig.diveDir * 1.18;
    tHipX = 0.1;
    tArmLX = -0.35; tArmLZ = 2.45;
    tArmRX = -0.35; tArmRZ = -2.45;
    tLegLX = 0.35; tKneeLX = 0.2;
    tLegRX = -0.22; tKneeRX = 0.4;
    blendRate = 18;
  } else if (rig.tackleTimer > 0) {
    rig.tackleTimer = Math.max(0, rig.tackleTimer - dt);
    tHipY = 0.46;
    tHipX = -0.96;
    tLegRX = -1.25; tKneeRX = 0.08;
    tLegLX = 0.52; tKneeLX = 1.22;
    tArmLX = 0.65; tArmLZ = 0.55;
    tArmRX = -0.5; tArmRZ = -0.45;
    blendRate = 20;
  } else if (rig.kickTimer > 0) {
    rig.kickTimer = Math.max(0, rig.kickTimer - dt);
    const p = 1 - rig.kickTimer / 0.4; // smoother 0.4s kinetic chain!
    if (p < 0.28) {
      // Phase 1: Explosive Wind-up
      const e = p / 0.28;
      tHipY = 1.04 - 0.06 * e;
      tHipX = -0.22 * e;
      tHipYRot = -0.46 * e;
      tLegRX = 1.15 * e;
      tKneeRX = 1.35 * e;
      tLegLX = -0.25 * e;
      tKneeLX = 0.32 * e;
      tArmLX = -0.95 * e;
      tArmLZ = 0.85 * e;
      tArmRX = 0.55 * e;
    } else if (p < 0.58) {
      // Phase 2: Whip Snap Contact!
      const e = (p - 0.28) / 0.3;
      const whip = 1 - Math.pow(1 - e, 3);
      tHipY = 1.02 + 0.14 * whip;
      tHipX = -0.22 + 0.52 * whip;
      tHipYRot = -0.46 + 1.05 * whip;
      tLegRX = 1.15 - 2.65 * whip;
      tKneeRX = 1.35 - 1.28 * whip;
      tLegLX = 0.4 * whip;
      tKneeLX = 0.28;
      tArmLX = -0.95 + 1.75 * whip;
      tArmLZ = 0.65;
      tArmRX = 0.55 - 1.45 * whip;
    } else {
      // Phase 3: Smooth Athletic Follow-through & Landing
      const e = (p - 0.58) / 0.42;
      tHipY = 1.16 - 0.09 * e;
      tHipX = 0.3 * (1 - e);
      tHipYRot = 0.59 * (1 - e);
      tLegRX = -1.5 * (1 - e);
      tKneeRX = 0.12 + 0.25 * e;
      tLegLX = 0.4 * (1 - e);
      tKneeLX = 0.2;
      tArmLX = 0.8 * (1 - e);
      tArmRX = -0.9 * (1 - e);
    }
    blendRate = 28;
  } else if (chargePower > 0.05) {
    // Live Shot Charge Wind-up pose while holding Space / SHOT button!
    const c = Math.min(1, chargePower);
    tHipY = 1.03 - 0.05 * c;
    tHipX = -0.18 * c;
    tHipYRot = -0.42 * c;
    tHipZ = -0.08 * c;
    tLegRX = 0.98 * c;
    tKneeRX = 1.25 * c;
    tLegLX = -0.22 * c;
    tKneeLX = 0.28;
    tArmLX = -0.82 * c;
    tArmLZ = 0.72 * c;
    tArmRX = 0.48 * c;
    tArmRZ = -0.42 * c;
    tHeadX = 0.08 * c;
    blendRate = 16;
  } else if (rig.celebrateTimer > 0) {
    rig.celebrateTimer = Math.max(0, rig.celebrateTimer - dt);
    const bounce = Math.abs(Math.sin(time * 8.5)) * 0.22;
    tHipY = 1.12 + bounce;
    tHipX = -0.08;
    tArmLX = -2.55; tArmLZ = 0.38;
    tArmRX = -2.55; tArmRZ = -0.38;
    tLegLX = Math.sin(time * 8.5) * 0.32;
    tLegRX = -Math.sin(time * 8.5) * 0.32;
    blendRate = 14;
  } else if (speed > 0.45) {
    rig.animPhase += dt * (sprinting ? 14.8 : 10.6) * Math.min(1.35, 0.52 + speed / 11.5);
    const ph = rig.animPhase;
    const amp = Math.min(1.0, speed / 9.2) * (sprinting ? 1.2 : 0.86);
    tHipY = 1.03 + Math.abs(Math.sin(ph)) * 0.16 * amp;
    tHipX = (sprinting ? 0.3 : 0.16) * amp;
    tHipYRot = -Math.sin(ph) * 0.16 * amp;
    tHipZ = THREE.MathUtils.clamp(turnBank, -0.32, 0.32);
    tLegLX = Math.sin(ph) * 0.88 * amp;
    tLegRX = -Math.sin(ph) * 0.88 * amp;
    tKneeLX = Math.max(0.06, -Math.cos(ph)) * 0.98 * amp;
    tKneeRX = Math.max(0.06, Math.cos(ph)) * 0.98 * amp;
    tArmLX = -Math.sin(ph) * 0.82 * amp;
    tArmRX = Math.sin(ph) * 0.82 * amp;
    tArmLZ = 0.24;
    tArmRZ = -0.24;
    tHeadX = -0.14 * amp;
    blendRate = 16;
  } else {
    const idle = Math.sin(time * 3.2 + rig.animPhase);
    tHipY = 1.07 + idle * 0.036;
    tHeadX = idle * 0.03;
    tArmLX = 0.14 + idle * 0.04;
    tArmLZ = 0.34;
    tArmRX = -0.1 + idle * 0.04;
    tArmRZ = -0.34;
    tLegLX = 0.09;
    tLegRX = -0.09;
    blendRate = 10;
  }

  // Smooth exponential damping on every joint!
  rig.hips.position.y = damp(rig.hips.position.y, tHipY, blendRate, dt);
  rig.hips.rotation.x = damp(rig.hips.rotation.x, tHipX, blendRate, dt);
  rig.hips.rotation.y = damp(rig.hips.rotation.y, tHipYRot, blendRate, dt);
  rig.hips.rotation.z = damp(rig.hips.rotation.z, tHipZ, blendRate, dt);

  rig.armL.rotation.x = damp(rig.armL.rotation.x, tArmLX, blendRate, dt);
  rig.armL.rotation.z = damp(rig.armL.rotation.z, tArmLZ, blendRate, dt);
  rig.armR.rotation.x = damp(rig.armR.rotation.x, tArmRX, blendRate, dt);
  rig.armR.rotation.z = damp(rig.armR.rotation.z, tArmRZ, blendRate, dt);

  rig.legL.hip.rotation.x = damp(rig.legL.hip.rotation.x, tLegLX, blendRate, dt);
  rig.legL.knee.rotation.x = damp(rig.legL.knee.rotation.x, tKneeLX, blendRate, dt);
  rig.legR.hip.rotation.x = damp(rig.legR.hip.rotation.x, tLegRX, blendRate, dt);
  rig.legR.knee.rotation.x = damp(rig.legR.knee.rotation.x, tKneeRX, blendRate, dt);
  rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, tHeadX, 12, dt);

  // Secondary hair ponytail physics (Chigiri!)
  if (rig.hair.userData.ponytail) {
    rig.hair.userData.ponytail.rotation.x =
      Math.PI + 0.4 + Math.min(0.65, speed * 0.048) + Math.sin(time * 12) * 0.09;
    rig.hair.userData.ponytail.rotation.z = damp(
      rig.hair.userData.ponytail.rotation.z,
      -turnBank * 0.9,
      10,
      dt
    );
  }

  // Cleat Charge Ring glow scaling with shot charge power!
  if (rig.cleatGlow) {
    rig.cleatGlow.material.opacity = chargePower > 0.05 ? 0.55 + chargePower * 0.4 : 0;
    rig.cleatGlow.scale.setScalar(0.8 + chargePower * 1.45 + Math.sin(time * 24) * 0.12);
    rig.cleatGlow.rotation.z = time * 8;
  }

  if (state.isControlled && !hideHead) {
    rig.arrow.position.y = 3.85 + Math.sin(time * 7) * 0.14;
    rig.arrow.rotation.y = time * 3.2;
  }
  rig.activeRing.material.opacity = state.isControlled ? (hideHead ? 0.35 : 0.78 + Math.sin(time * 8) * 0.15) : 0;
  rig.targetRing.material.opacity = state.isPassTarget ? 0.65 + Math.sin(time * 10) * 0.2 : 0;

  // Custom GLSL flame aura shader uniforms
  rig.auraMat.uniforms.uTime.value = time;
  const targetOp = hideHead ? 0 : (egoActive ? 0.78 : (state.isControlled && sprinting ? 0.24 : 0));
  rig.auraMat.uniforms.uOpacity.value += (targetOp - rig.auraMat.uniforms.uOpacity.value) * Math.min(1, dt * 8);
  rig.auraEyeGlow.intensity = egoActive ? 1.15 : 0;
  rig.eyes.forEach((iris) => {
    iris.scale.setScalar(egoActive ? 1.38 + Math.sin(time * 16) * 0.1 : 1.0);
  });
}
