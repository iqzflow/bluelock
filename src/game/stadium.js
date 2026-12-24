import * as THREE from 'three';
import { PITCH } from './constants.js';
import { createPitchLinesTexture, createLedBoardTexture } from './materials.js';

function createSoftBokehTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(130,235,255,0.85)');
  g.addColorStop(0.65, 'rgba(0,180,255,0.22)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createVolumetricBeamMaterial(colorHex = 0x58d8ff, opacity = 0.14) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 V = normalize(vViewPos);
        float edge = pow(abs(dot(normalize(vNormalView), V)), 1.75);
        float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        float alpha = edge * vert * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function buildStadium(scene, texLoader) {
  const group = new THREE.Group();
  scene.add(group);

  const skyTex = texLoader.load('./assets/stadium_skybox.jpg');
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const turfTex = texLoader.load('./assets/pitch_turf.jpg');
  turfTex.wrapS = turfTex.wrapT = THREE.RepeatWrapping;
  turfTex.repeat.set(9, 6);
  turfTex.colorSpace = THREE.SRGBColorSpace;
  turfTex.anisotropy = 4;

  const crowdTex = texLoader.load('./assets/crowd_banner.jpg');
  crowdTex.wrapS = THREE.RepeatWrapping;
  crowdTex.wrapT = THREE.ClampToEdgeWrapping;
  crowdTex.repeat.set(4, 1);
  crowdTex.colorSpace = THREE.SRGBColorSpace;

  // 1. Wide night dome skybox shell (far beyond camera & stands)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 18),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      color: 0x3b6396,
      fog: false,
    })
  );
  dome.position.y = 8;
  group.add(dome);

  // Outer pitch apron
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.LENGTH + 56, PITCH.WIDTH + 52),
    new THREE.MeshStandardMaterial({ color: 0x050e20, roughness: 0.45, metalness: 0.25 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.04;
  apron.receiveShadow = true;
  group.add(apron);

  // 2. Crisp High-Contrast Emerald Night Turf
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.LENGTH + 4, PITCH.WIDTH + 4),
    new THREE.MeshStandardMaterial({
      map: turfTex,
      color: 0x3f9f72,
      roughness: 0.58,
      metalness: 0.08,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Luminous crisp FIFA pitch lines (not over-bright so players pop!)
  const linesTex = createPitchLinesTexture(1024, 640);
  const linesMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.LENGTH + 2.8, PITCH.WIDTH + 2.8),
    new THREE.MeshBasicMaterial({
      map: linesTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      color: 0xcbeeff,
    })
  );
  linesMesh.rotation.x = -Math.PI / 2;
  linesMesh.position.y = 0.025;
  group.add(linesMesh);

  // Meta Vision Holographic Grid overlay
  const mvGrid = createMetaVisionGrid();
  group.add(mvGrid);

  // 3. Perimeter Animated LED Ribbon Boards
  const ledTex = createLedBoardTexture('#00d8ff', '#0050dd');
  const ledMat = new THREE.MeshBasicMaterial({
    map: ledTex,
    color: 0x8be9ff,
    side: THREE.DoubleSide,
  });
  const boardH = 1.35;
  const distX = PITCH.HALF_L + 4.4;
  const distZ = PITCH.HALF_W + 4.0;

  const makeBoard = (w, x, z, rotY) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, boardH), ledMat);
    b.position.set(x, boardH * 0.5, z);
    b.rotation.y = rotY;
    group.add(b);
  };
  // Far north & side boards (keep south low so camera never clips!)
  makeBoard(distX * 2, 0, -distZ, 0);
  makeBoard(distZ * 2, -distX, 0, Math.PI / 2);
  makeBoard(distZ * 2, distX, 0, -Math.PI / 2);
  const southBoard = new THREE.Mesh(new THREE.PlaneGeometry(distX * 2, 0.75), ledMat);
  southBoard.position.set(0, 0.37, distZ + 2.2);
  southBoard.rotation.y = Math.PI;
  group.add(southBoard);

  // 4. Open-South Curved Arena Bowl (stands frame NORTH, EAST, WEST far behind the pitch!)
  const crowdMat = new THREE.MeshBasicMaterial({
    map: crowdTex,
    color: 0x6ea9d6,
    side: THREE.BackSide,
  });
  // Back stadium bowl positioned safely behind camera radius (r = 72..92)
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(90, 74, 30, 12, 1, true), crowdMat);
  bowl.position.set(0, 15, -4);
  bowl.scale.set(1.16, 1, 0.94);
  group.add(bowl);

  // Architectural ribs strictly on the FAR arc (never crossing south camera!)
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x0b172f, roughness: 0.45, metalness: 0.7 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x00b8e6 });
  for (let i = 0; i <= 8; i++) {
    // Arc spans from West (PI) around North (1.5 PI) to East (2 PI) — strictly Z <= +6!
    const ang = Math.PI + (i / 8) * Math.PI;
    const rx = Math.cos(ang) * 76;
    const rz = Math.sin(ang) * 58 - 4;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 38, 1.4), ribMat);
    pillar.position.set(rx, 19, rz);
    pillar.lookAt(0, 19, 0);
    pillar.rotateX(0.18);
    group.add(pillar);

    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 35, 0.18), stripMat);
    glowStrip.position.set(Math.cos(ang) * 74, 18.5, Math.sin(ang) * 56.5 - 4);
    glowStrip.lookAt(0, 18.5, 0);
    glowStrip.rotateX(0.18);
    group.add(glowStrip);
  }

  // Far-North glowing roof fascia arch (creates iconic Neo Egoist silhouette!)
  const haloRings = [];
  const archSpecs = [
    { r: 34, y: 40, z: -20, tube: 0.42, color: 0x00c8f5 },
    { r: 19, y: 43, z: -12, tube: 0.34, color: 0x38bdf8 },
  ];
  archSpecs.forEach((cfg, idx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 8, idx === 0 ? 6 : 32),
      new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, cfg.y, cfg.z);
    if (idx === 0) ring.scale.set(1.35, 0.72, 1);
    group.add(ring);
    haloRings.push(ring);
  });

  // 5. Soft Volumetric Floodlight Shafts (far north bank only — zero camera obstruction, zero hard edges!)
  const floodPositions = [
    [-42, 34, -44], [-14, 36, -46], [14, 36, -46], [42, 34, -44],
  ];
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x9ce8ff });
  const shafts = [];

  floodPositions.forEach(([x, y, z]) => {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, 1.2), ribMat);
    housing.position.set(x, y, z);
    housing.lookAt(0, 0, -4);
    group.add(housing);

    const bank = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.9), bulbMat);
    bank.position.set(x, y - 0.1, z + 0.7);
    bank.lookAt(0, 0, 0);
    group.add(bank);

    // Smooth Fresnel + vertical fade volumetric beam shader
    const beamMat = createVolumetricBeamMaterial(0x4dd8ff, 0.11);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(14, 46, 20, 1, true), beamMat);
    beam.position.set(x * 0.65, y * 0.45, z * 0.62);
    beam.lookAt(x * 0.28, -2, -4);
    beam.rotateX(Math.PI / 2);
    group.add(beam);
    shafts.push(beam);
  });

  // 6. Vertical Goal Celebration Light Pillars (hidden until GOAL!)
  const pillarGeo = new THREE.CylinderGeometry(1.1, 2.8, 42, 16, 1, true);
  const goalPillars = [];
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((zp) => {
      const m = new THREE.Mesh(
        pillarGeo,
        createVolumetricBeamMaterial(side > 0 ? 0x00e5ff : 0xff2a5f, 0.0)
      );
      m.position.set(side * (PITCH.HALF_L + 1.5), 21, zp * (PITCH.GOAL_WIDTH * 0.5 + 1.6));
      group.add(m);
      goalPillars.push({ mesh: m, side });
    });
  });

  // 7. Corner Flags
  const flags = [];
  [
    [-PITCH.HALF_L, -PITCH.HALF_W],
    [PITCH.HALF_L, -PITCH.HALF_W],
    [-PITCH.HALF_L, PITCH.HALF_W],
    [PITCH.HALF_L, PITCH.HALF_W],
  ].forEach(([cx, cz]) => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6),
      new THREE.MeshBasicMaterial({ color: 0xdff8ff })
    );
    pole.position.set(cx, 0.95, cz);
    group.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.58),
      new THREE.MeshBasicMaterial({ color: cx > 0 ? 0xff2a5f : 0x00e5ff, side: THREE.DoubleSide })
    );
    flag.position.set(cx + 0.45, 1.62, cz);
    group.add(flag);
    flags.push(flag);
  });

  // 8. Detailed 3D Goals with Deformable Billowing Nets
  const goals = {
    right: createGoal(PITCH.HALF_L, 1, 0x00e5ff),
    left: createGoal(-PITCH.HALF_L, -1, 0xff2a5f),
  };
  group.add(goals.right.group);
  group.add(goals.left.group);

  // 9. Soft Circular Bokeh Arena Light Motes (NO square pixels!)
  const moteCount = 150;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * (PITCH.LENGTH + 20);
    motePos[i * 3 + 1] = 1.2 + Math.random() * 20;
    motePos[i * 3 + 2] = -28 + Math.random() * 44; // keep mostly ahead of camera
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: createSoftBokehTexture(),
    color: 0x7df9ff,
    size: 0.72,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // Balanced High-Contrast Anime Stadium Lighting
  const hemi = new THREE.HemisphereLight(0x9ce2ff, 0x0b1f38, 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xf3fbff, 1.65);
  keyLight.position.set(14, 34, 24);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 6;
  keyLight.shadow.camera.far = 96;
  const sd = 44;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0007;
  scene.add(keyLight);

  const rimCyan = new THREE.DirectionalLight(0x00d5ff, 0.85);
  rimCyan.position.set(-30, 16, -24);
  scene.add(rimCyan);

  const rimFill = new THREE.DirectionalLight(0x94c5ff, 0.52);
  rimFill.position.set(22, 12, -26);
  scene.add(rimFill);

  // Controlled Hero Spotlight for EGO Cutscenes (NO whiteout glare!)
  const egoSpot = new THREE.SpotLight(0x00e5ff, 0, 50, Math.PI / 6, 0.65, 1.2);
  egoSpot.position.set(0, 22, 0);
  scene.add(egoSpot);
  scene.add(egoSpot.target);

  let celebrationTimer = 0;
  let celebrationSide = 1;

  return {
    group,
    ledTex,
    ledMat,
    mvGrid,
    goals,
    egoSpot,
    haloRings,
    shafts,
    triggerGoalCelebration(side) {
      celebrationTimer = 2.6;
      celebrationSide = side;
    },
    triggerNetRipple(goalSide, localY, localZ, power = 1) {
      const g = goalSide > 0 ? goals.right : goals.left;
      g.ripple.strength = Math.min(1.5, 0.85 + power * 0.65);
      g.ripple.y = localY;
      g.ripple.z = localZ;
      g.ripple.time = 0;
    },
    update(dt, time, metaVisionActive, egoActiveColor = null) {
      ledTex.offset.x = (time * 0.14) % 1;
      if (celebrationTimer > 0) {
        celebrationTimer = Math.max(0, celebrationTimer - dt);
        const pulse = 0.5 + 0.5 * Math.sin(time * 22);
        ledMat.color.setHex(celebrationSide > 0 ? (pulse > 0.5 ? 0xccf8ff : 0x00c8ff) : (pulse > 0.5 ? 0xffccd8 : 0xff2a5f));
        goalPillars.forEach((p) => {
          p.mesh.material.uniforms.uOpacity.value = p.side === celebrationSide
            ? (celebrationTimer / 2.6) * (0.28 + pulse * 0.25)
            : 0;
        });
      } else {
        ledMat.color.setHex(egoActiveColor ?? 0x8be9ff);
        goalPillars.forEach((p) => {
          p.mesh.material.uniforms.uOpacity.value = 0;
        });
      }

      haloRings.forEach((r, i) => {
        r.rotation.z = time * (0.05 * (i % 2 === 0 ? 1 : -1));
      });
      flags.forEach((f, idx) => {
        f.rotation.y = Math.sin(time * 4.5 + idx * 1.4) * 0.25;
      });
      motes.rotation.y = time * 0.01;
      motes.position.y = Math.sin(time * 0.35) * 0.45;

      const targetMV = metaVisionActive ? 0.4 : 0.0;
      mvGrid.material.opacity += (targetMV - mvGrid.material.opacity) * Math.min(1, dt * 6);

      ['left', 'right'].forEach((k) => updateGoalNet(goals[k], dt));
    },
  };
}

function createMetaVisionGrid() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
  ctx.lineWidth = 2;
  const r = 34;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let col = 0; col < 22; col++) {
    for (let row = 0; row < 12; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 1 ? dy / 2 : 0);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.LENGTH + 2, PITCH.WIDTH + 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.05;
  return mesh;
}

function createGoal(goalX, dirSign, glowColor) {
  const group = new THREE.Group();
  group.position.set(goalX, 0, 0);

  const gw = PITCH.GOAL_WIDTH;
  const gh = PITCH.GOAL_HEIGHT;
  const gd = PITCH.GOAL_DEPTH * dirSign;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xe6f6ff,
    emissive: glowColor,
    emissiveIntensity: 0.36,
    roughness: 0.25,
    metalness: 0.65,
  });

  const postGeo = new THREE.CylinderGeometry(0.14, 0.14, gh, 10);
  const pLeft = new THREE.Mesh(postGeo, postMat);
  pLeft.position.set(0, gh / 2, -gw / 2);
  const pRight = new THREE.Mesh(postGeo, postMat);
  pRight.position.set(0, gh / 2, gw / 2);
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, gw + 0.28, 10), postMat);
  cross.rotation.x = Math.PI / 2;
  cross.position.set(0, gh, 0);
  group.add(pLeft, pRight, cross);

  const backMat = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.65 });
  const backTop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, gw, 8), backMat);
  backTop.rotation.x = Math.PI / 2;
  backTop.position.set(gd, gh, 0);
  group.add(backTop);

  [-gw / 2, gw / 2].forEach((z) => {
    const sideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, Math.abs(gd), 8), backMat);
    sideTop.rotation.z = Math.PI / 2;
    sideTop.position.set(gd / 2, gh, z);
    const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, gh, 8), backMat);
    backPost.position.set(gd, gh / 2, z);
    group.add(sideTop, backPost);
  });

  const netMat = new THREE.MeshBasicMaterial({
    color: 0xdffaff,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
  });
  const backNetGeo = new THREE.PlaneGeometry(gw, gh, 16, 8);
  backNetGeo.rotateY(Math.PI / 2);
  const backNetBase = backNetGeo.attributes.position.array.slice();
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(gd, gh / 2, 0);
  group.add(backNet);

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(gd), gw, 6, 14), netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(gd / 2, gh, 0);
  group.add(topNet);

  [-gw / 2, gw / 2].forEach((z) => {
    const sNet = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(gd), gh, 6, 8), netMat);
    sNet.position.set(gd / 2, gh / 2, z);
    group.add(sNet);
  });

  const glStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, gw),
    new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
  );
  glStrip.rotation.x = -Math.PI / 2;
  glStrip.position.set(0, 0.04, 0);
  group.add(glStrip);

  return { group, dirSign, backNet, backNetBase, ripple: { strength: 0, y: gh / 2, z: 0, time: 0 } };
}

function updateGoalNet(goal, dt) {
  if (goal.ripple.strength <= 0.005) return;
  goal.ripple.time += dt;
  goal.ripple.strength *= Math.pow(0.18, dt);

  const pos = goal.backNet.geometry.attributes.position;
  const base = goal.backNetBase;
  const s = goal.ripple.strength;
  const wave = Math.sin(goal.ripple.time * 18);

  for (let i = 0; i < pos.count; i++) {
    const ix = i * 3;
    const by = base[ix + 1] + PITCH.GOAL_HEIGHT / 2;
    const bz = base[ix + 2];
    const dist = Math.hypot(by - goal.ripple.y, bz - goal.ripple.z);
    const falloff = Math.exp(-dist * 0.35);
    pos.array[ix] = base[ix] + goal.dirSign * falloff * s * (1.35 + wave * 0.45);
  }
  pos.needsUpdate = true;
}
