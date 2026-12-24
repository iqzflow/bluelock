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
  g.addColorStop(0.65, 'rgba(0,180,255,0.2)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createPentagonCrestTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.translate(256, 256);

  const drawPoly = (sides, r, rot = -Math.PI / 2) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 16;
  ctx.lineWidth = 6;
  drawPoly(5, 200);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(200, 248, 255, 0.48)';
  drawPoly(5, 146, -Math.PI / 2 + Math.PI / 5);
  ctx.stroke();

  // Inner lock keyhole geometric rays
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
    ctx.lineTo(Math.cos(a) * 200, Math.sin(a) * 200);
    ctx.stroke();
  }
  drawPoly(5, 62);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWingBannerTexture(label, sub, accent = '#00e5ff') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#060f1f';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 14, 128);
  ctx.fillRect(498, 0, 14, 128);
  ctx.fillRect(0, 118, 512, 10);

  ctx.fillStyle = '#e8f9ff';
  ctx.font = 'bold 58px Teko, Impact, Arial Narrow, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 12;
  ctx.fillText(label, 256, 54);
  ctx.shadowBlur = 0;
  ctx.fillStyle = accent;
  ctx.font = 'bold 24px Chakra Petch, Arial, sans-serif';
  ctx.fillText(sub, 256, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVolumetricBeamMaterial(colorHex = 0x58d8ff, opacity = 0.12) {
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
        float edge = pow(abs(dot(normalize(vNormalView), V)), 1.8);
        float vert = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
        gl_FragColor = vec4(uColor, edge * vert * uOpacity);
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

  const wallTex = texLoader.load('./assets/bluelock_wall.jpg');
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.wrapT = THREE.ClampToEdgeWrapping;

  const jumboTex = texLoader.load('./assets/jumbotron_screen.jpg');
  jumboTex.colorSpace = THREE.SRGBColorSpace;

  const turfTex = texLoader.load('./assets/pitch_turf.jpg');
  turfTex.wrapS = turfTex.wrapT = THREE.RepeatWrapping;
  turfTex.repeat.set(9, 6);
  turfTex.colorSpace = THREE.SRGBColorSpace;
  turfTex.anisotropy = 4;

  const crowdTex = texLoader.load('./assets/crowd_banner.jpg');
  crowdTex.wrapS = THREE.RepeatWrapping;
  crowdTex.wrapT = THREE.ClampToEdgeWrapping;
  crowdTex.repeat.set(3, 1);
  crowdTex.colorSpace = THREE.SRGBColorSpace;

  // Enclosed Blue Lock Facility Dimensions (ample room behind every goal/touchline for TPP/OTS/FPP!)
  const ROOM_HX = PITCH.HALF_L + 16; // 55m (X: -55..+55)
  const ROOM_HZ = PITCH.HALF_W + 14; // 38m (Z: -38..+38)
  const WALL_H = 26;

  // 1. Dark Brutalist Concrete Apron Floor surrounding pitch
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_HX * 2 + 8, ROOM_HZ * 2 + 8),
    new THREE.MeshStandardMaterial({ color: 0x091120, roughness: 0.5, metalness: 0.32 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.04;
  apron.receiveShadow = true;
  group.add(apron);

  // Glowing perimeter Blue Lock floor track strips
  const floorStripMat = new THREE.MeshBasicMaterial({ color: 0x00c8ff, transparent: true, opacity: 0.7 });
  [
    { w: ROOM_HX * 2, d: 0.28, x: 0, z: -PITCH.HALF_W - 6 },
    { w: ROOM_HX * 2, d: 0.28, x: 0, z: PITCH.HALF_W + 6 },
    { w: 0.28, d: ROOM_HZ * 2, x: -PITCH.HALF_L - 8, z: 0 },
    { w: 0.28, d: ROOM_HZ * 2, x: PITCH.HALF_L + 8, z: 0 },
  ].forEach((s) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.d), floorStripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(s.x, 0.01, s.z);
    group.add(strip);
  });

  // 2. Crisp Manicured Emerald Night Turf
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.LENGTH + 4, PITCH.WIDTH + 4),
    new THREE.MeshStandardMaterial({
      map: turfTex,
      color: 0x3b9d6e,
      roughness: 0.56,
      metalness: 0.08,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Luminous crisp FIFA pitch lines + central Blue Lock Pentagon Crest!
  const linesTex = createPitchLinesTexture(1024, 640);
  const linesMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.LENGTH + 2.8, PITCH.WIDTH + 2.8),
    new THREE.MeshBasicMaterial({ map: linesTex, transparent: true, opacity: 0.92, depthWrite: false, color: 0xcbeeff })
  );
  linesMesh.rotation.x = -Math.PI / 2;
  linesMesh.position.y = 0.025;
  group.add(linesMesh);

  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({
      map: createPentagonCrestTexture(),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  crest.rotation.x = -Math.PI / 2;
  crest.position.y = 0.032;
  group.add(crest);

  const mvGrid = createMetaVisionGrid();
  group.add(mvGrid);

  // 3. 360° Enclosed Iconic Blue Lock Brutalist Facility Walls (bluelock_wall.jpg!)
  const makeWall = (width, x, z, rotY, repeatX) => {
    const t = wallTex.clone();
    t.needsUpdate = true;
    t.repeat.set(repeatX, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: t,
      roughness: 0.55,
      metalness: 0.42,
      emissive: 0x051a30,
      emissiveIntensity: 0.38,
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, WALL_H), mat);
    wall.position.set(x, WALL_H * 0.5, z);
    wall.rotation.y = rotY;
    group.add(wall);

    // Continuous glowing horizontal iconic Blue Lock facility light strip bands
    const bandMat = new THREE.MeshBasicMaterial({ color: 0x00d8ff });
    [5.2, 13.8, 22.4].forEach((by, i) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width, i === 1 ? 0.34 : 0.22, 0.22), bandMat);
      strip.position.set(x, by, z);
      strip.rotation.y = rotY;
      // Nudge inward slightly toward pitch
      strip.translateZ(0.2);
      group.add(strip);
    });
  };
  makeWall(ROOM_HX * 2, 0, -ROOM_HZ, 0, 4);           // North wall
  makeWall(ROOM_HX * 2, 0, ROOM_HZ, Math.PI, 4);      // South wall
  makeWall(ROOM_HZ * 2, ROOM_HX, 0, -Math.PI / 2, 3); // East wall (behind Rival goal!)
  makeWall(ROOM_HZ * 2, -ROOM_HX, 0, Math.PI / 2, 3); // West wall (behind Blue goal!)

  // Upper Crowd / Observation Tier ribbons wrapping inside North & South walls
  const upperCrowdMat = new THREE.MeshBasicMaterial({
    map: crowdTex,
    color: 0x6ea9d6,
    transparent: true,
    opacity: 0.85,
  });
  [-ROOM_HZ + 0.6, ROOM_HZ - 0.6].forEach((wz, idx) => {
    const tier = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HX * 1.9, 6.2), upperCrowdMat);
    tier.position.set(0, 18.2, wz);
    tier.rotation.y = idx === 0 ? 0 : Math.PI;
    group.add(tier);
  });

  // Heavy Brutalist Steel Buttress Columns around perimeter (never inside pitch!)
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x111a2c, roughness: 0.42, metalness: 0.72 });
  const pillarStripMat = new THREE.MeshBasicMaterial({ color: 0x00c8f5 });
  for (let i = -3; i <= 3; i++) {
    const px = i * 16;
    [-ROOM_HZ + 0.8, ROOM_HZ - 0.8].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.8, WALL_H, 2.2), steelMat);
      col.position.set(px, WALL_H * 0.5, pz);
      group.add(col);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.18, WALL_H - 2, 0.18), pillarStripMat);
      glow.position.set(px, WALL_H * 0.5, pz + (pz < 0 ? 1.2 : -1.2));
      group.add(glow);
    });
  }

  // 4. Giant Glowing Blue Lock Jumbotron Radar Screens ABOVE BOTH GOALS (framed in TPP / OTS / FPP!)
  const jumboMat = new THREE.MeshBasicMaterial({ map: jumboTex, color: 0xc2f6ff });
  const jumboFrameMat = new THREE.MeshStandardMaterial({ color: 0x0c1628, roughness: 0.35, metalness: 0.8 });
  const jumbos = [];
  [-1, 1].forEach((side) => {
    const jg = new THREE.Group();
    const fx = side * (ROOM_HX - 1.4);
    jg.position.set(fx, 14.2, 0);
    jg.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(27, 12.2, 1.0), jumboFrameMat);
    jg.add(frame);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(25.2, 10.6), jumboMat);
    screen.position.z = 0.55;
    jg.add(screen);

    // Wing badge signage flanking jumbotron
    const wingL = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.75),
      new THREE.MeshBasicMaterial({
        map: createWingBannerTexture(side > 0 ? 'BLUE LOCK // V' : 'STRATUM // I', side > 0 ? 'TARGET ZONE' : 'DEFENSE LOCK', side > 0 ? '#00e5ff' : '#ff2a5f'),
      })
    );
    wingL.position.set(-19.5, -1.8, 0.25);
    jg.add(wingL);

    const wingR = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.75),
      new THREE.MeshBasicMaterial({
        map: createWingBannerTexture(side > 0 ? 'EGOIST ARENA' : 'LOCKED XI', side > 0 ? 'DEVOUR & SCORE' : 'SURVIVAL MATCH', side > 0 ? '#00e5ff' : '#ff2a5f'),
      })
    );
    wingR.position.set(19.5, -1.8, 0.25);
    jg.add(wingR);

    group.add(jg);
    jumbos.push(jg);
  });

  // Glowing Metallic Blast Door Frames directly behind each goal
  const blastMat = new THREE.MeshStandardMaterial({ color: 0x0b1526, roughness: 0.4, metalness: 0.78 });
  [-1, 1].forEach((side) => {
    const color = side > 0 ? 0x00e5ff : 0xff2a5f;
    const arch = new THREE.Group();
    arch.position.set(side * (ROOM_HX - 0.6), 0, 0);
    arch.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(15.5, 6.8, 0.9), blastMat);
    frame.position.y = 3.4;
    arch.add(frame);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.3, 1.05), new THREE.MeshBasicMaterial({ color }));
    edge.position.y = 6.85;
    arch.add(edge);
    [-7.7, 7.7].forEach((ex) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.8, 1.05), new THREE.MeshBasicMaterial({ color }));
      strip.position.set(ex, 3.4, 0);
      arch.add(strip);
    });
    group.add(arch);
  });

  // 5. Industrial Steel Roof Deck & Iconic Glowing Blue Lock Ceiling Grid!
  const roof = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_HX * 2 + 4, ROOM_HZ * 2 + 4),
    new THREE.MeshBasicMaterial({ color: 0x040914, side: THREE.DoubleSide })
  );
  roof.rotation.x = Math.PI / 2;
  roof.position.y = WALL_H;
  group.add(roof);

  // Overhead cross trusses + glowing neon ceiling ribs
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x0d1729, roughness: 0.45, metalness: 0.72 });
  const ceilLightMat = new THREE.MeshBasicMaterial({ color: 0x7deaff });
  const haloRings = [];
  for (let i = -3; i <= 3; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, ROOM_HZ * 2), trussMat);
    beam.position.set(i * 15, WALL_H - 0.9, 0);
    group.add(beam);

    const light = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, ROOM_HZ * 1.7), ceilLightMat);
    light.position.set(i * 15, WALL_H - 1.6, 0);
    group.add(light);
  }
  // Iconic central glowing hexagonal overhead light ring (Blue Lock signature!)
  [
    { r: 22, y: WALL_H - 2.0, tube: 0.42, sides: 5, color: 0x00d8ff },
    { r: 10.5, y: WALL_H - 2.4, tube: 0.32, sides: 5, color: 0x99f6ff },
  ].forEach((cfg) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 8, cfg.sides),
      new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.88 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = -Math.PI / 2;
    ring.position.y = cfg.y;
    group.add(ring);
    haloRings.push(ring);
  });

  // Soft Overhead Volumetric Down-Light Shafts (Fresnel shader — zero sharp edges!)
  const shafts = [];
  [[-22, 0], [0, 0], [22, 0]].forEach(([sx, sz]) => {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(13, WALL_H - 2, 20, 1, true),
      createVolumetricBeamMaterial(0x3ad8ff, 0.065)
    );
    beam.position.set(sx, WALL_H * 0.5, sz);
    group.add(beam);
    shafts.push(beam);
  });

  // 6. Perimeter Animated LED Ribbon Boards
  const ledTex = createLedBoardTexture('#00e5ff', '#0055ff');
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, color: 0x99ecff, side: THREE.DoubleSide });
  const boardH = 1.25;
  const distX = PITCH.HALF_L + 4.4;
  const distZ = PITCH.HALF_W + 4.0;
  const makeBoard = (w, x, z, rotY) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, boardH), ledMat);
    b.position.set(x, boardH * 0.5, z);
    b.rotation.y = rotY;
    group.add(b);
  };
  makeBoard(distX * 2, 0, -distZ, 0);
  makeBoard(distX * 2, 0, distZ, Math.PI);
  makeBoard(distZ * 2, -distX, 0, Math.PI / 2);
  makeBoard(distZ * 2, distX, 0, -Math.PI / 2);

  // 7. Vertical Goal Celebration Light Pillars
  const pillarGeo = new THREE.CylinderGeometry(1.1, 2.8, WALL_H, 16, 1, true);
  const goalPillars = [];
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((zp) => {
      const m = new THREE.Mesh(pillarGeo, createVolumetricBeamMaterial(side > 0 ? 0x00e5ff : 0xff2a5f, 0.0));
      m.position.set(side * (PITCH.HALF_L + 1.5), WALL_H * 0.5, zp * (PITCH.GOAL_WIDTH * 0.5 + 1.6));
      group.add(m);
      goalPillars.push({ mesh: m, side });
    });
  });

  // 8. Corner Flags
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

  // 9. Goals with Deformable Billowing Nets
  const goals = {
    right: createGoal(PITCH.HALF_L, 1, 0x00e5ff),
    left: createGoal(-PITCH.HALF_L, -1, 0xff2a5f),
  };
  group.add(goals.right.group);
  group.add(goals.left.group);

  // 10. Soft Circular Bokeh Arena Motes
  const moteCount = 160;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * (ROOM_HX * 1.8);
    motePos[i * 3 + 1] = 1.2 + Math.random() * (WALL_H - 4);
    motePos[i * 3 + 2] = (Math.random() - 0.5) * (ROOM_HZ * 1.8);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: createSoftBokehTexture(),
      color: 0x7df9ff,
      size: 0.68,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(motes);

  // High-Contrast Anime Facility Lighting
  scene.add(new THREE.HemisphereLight(0xa3e6ff, 0x091a30, 1.15));
  const keyLight = new THREE.DirectionalLight(0xf3fbff, 1.55);
  keyLight.position.set(16, 24, 18);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 96;
  const sd = 44;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0007;
  scene.add(keyLight);

  const rimCyan = new THREE.DirectionalLight(0x00d5ff, 0.78);
  rimCyan.position.set(-34, 14, -22);
  scene.add(rimCyan);

  const rimEast = new THREE.DirectionalLight(0x45c8ff, 0.55);
  rimEast.position.set(34, 12, 16);
  scene.add(rimEast);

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
        ledMat.color.setHex(egoActiveColor ?? 0x99ecff);
        goalPillars.forEach((p) => { p.mesh.material.uniforms.uOpacity.value = 0; });
      }

      haloRings.forEach((r, i) => {
        r.rotation.z = -Math.PI / 2 + time * (0.04 * (i % 2 === 0 ? 1 : -1));
      });
      flags.forEach((f, idx) => {
        f.rotation.y = Math.sin(time * 4.5 + idx * 1.4) * 0.25;
      });
      motes.rotation.y = time * 0.01;
      motes.position.y = Math.sin(time * 0.35) * 0.35;

      const targetMV = metaVisionActive ? 0.36 : 0.0;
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

  const netMat = new THREE.MeshBasicMaterial({ color: 0xdffaff, wireframe: true, transparent: true, opacity: 0.48 });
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
