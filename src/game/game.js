import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { MATCH_MODES, PITCH, RIVAL_ROSTER, STRIKERS } from './constants.js';
import { buildStadium } from './stadium.js';
import { animateCharacter, createAnimeCharacter } from './characters.js';
import { VFXSystem } from './vfx.js';
import { sound } from './audio.js';

export class EgoXIGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;

    // Renderer tuned for ACES filmic anime contrast + Unreal Bloom glow
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02081a);
    this.scene.fog = new THREE.FogExp2(0x030c22, 0.0052);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.3, 300);
    this.camera.position.set(0, 17, 29);
    this.camLookAt = new THREE.Vector3(0, 0.8, 0);

    // Unreal Bloom Post-Processing Stack tuned crisp (zero whiteout!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(window.innerWidth * 0.75), Math.floor(window.innerHeight * 0.75)),
      0.42,  // crisp base neon bloom strength
      0.38,  // tight refined halo radius
      0.86   // threshold: only neon accents, eyes, energy trails bloom!
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.texLoader = new THREE.TextureLoader();
    this.stadium = buildStadium(this.scene, this.texLoader);
    this.vfx = new VFXSystem(this.scene);

    // Futuristic Ball with Nano Banana texture + bloom aura core
    this.ball = this.createBall();
    this.scene.add(this.ball.mesh);
    this.ballPos = new THREE.Vector3(0, PITCH.BALL_RADIUS, 0);
    this.ballVel = new THREE.Vector3();
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.lastTouchTeam = 'blue';
    this.lastTouchPlayer = null;
    this.superShotActive = false;
    this.superShotColor = 0x00e5ff;
    this.kickCooldown = 0;

    // Match State
    this.state = 'title'; // 'title' | 'playing' | 'cutscene' | 'goal' | 'paused' | 'results'
    this.selectedStriker = STRIKERS[0];
    this.modeKey = 'quick';
    this.matchTime = MATCH_MODES.quick.duration;
    this.score = { blue: 0, rival: 0 };
    this.stats = { shots: 0, egoGoals: 0, steals: 0, bluePossTime: 0, totalTime: 0 };
    this.egoGauge = 68; // start high so player experiences anime EGO cutscene quickly!
    this.egoActiveTimer = 0;
    this.metaVision = false;
    this.cameraShake = 0;
    this.hitstopTimer = 0;
    this.timeScale = 1;
    this.cutsceneTimer = 0;
    this.cutsceneTarget = null;
    this.goalTimer = 0;
    this.demoOrbit = 0;
    this.time = 0;
    this.pendingSuperShot = false;

    // Action Camera System: 'tpp' (default) | 'ots' (over-the-shoulder) | 'fpp' (first-person)
    this.cameraMode = 'tpp';
    this.camYaw = 0;          // 0 = looking along +X straight toward Rival goal & jumbotron!
    this.camFovPunch = 0;
    this.camHeadBob = 0;
    this.camDrag = { active: false, lastX: 0, id: null };
    this.camUserTimer = 0;

    // Controls
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.touchSprint = false;
    this.chargePower = 0;
    this.isCharging = false;

    // Teams
    this.players = [];
    this.controlled = null;
    this.passTarget = null;

    this.buildTeams();
    this.resetPositions(true);
    this.bindEvents();

    // Start loop immediately so live 3D arena glows behind title screen!
    this.lastFrame = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  createBall() {
    const tex = this.texLoader.load('./assets/ball_texture.jpg');
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.25,
      metalness: 0.28,
      emissive: 0x00a8e8,
      emissiveIntensity: 0.32,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(PITCH.BALL_RADIUS, 20, 16), mat);
    mesh.castShadow = true;

    // Subtle glowing energy halo around ball (pops in Unreal Bloom!)
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(PITCH.BALL_RADIUS * 1.38, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.add(halo);

    // Ground ring marker beneath ball so depth is always crystal clear
    const shadow = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.78, 20),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);

    return { mesh, mat, halo, shadow };
  }

  buildTeams() {
    // Clear existing player meshes
    this.players.forEach((p) => this.scene.remove(p.rig.root));
    this.players = [];

    // Blue Team: Selected Ace Striker + 3 Blue Lock Teammates + 1 GK
    const ace = this.selectedStriker;
    const teammates = STRIKERS.filter((s) => s.id !== ace.id).slice(0, 3);
    const blueSpecs = [
      { spec: ace, role: 'ST', home: new THREE.Vector3(-4, 0, 0), isAce: true },
      { spec: teammates[0], role: 'LW', home: new THREE.Vector3(-12, 0, -11.5) },
      { spec: teammates[1], role: 'RW', home: new THREE.Vector3(-12, 0, 11.5) },
      { spec: teammates[2], role: 'CB', home: new THREE.Vector3(-23, 0, 0) },
      {
        spec: { name: 'GAGAMARU', num: 1, hairColor: 0x0f172a, hairStyle: 'wild', accentHex: 0x34d399, skinColor: 0xf4cfb0, speedMult: 1.0, shotMult: 1.0, curveMult: 0.4 },
        role: 'GK',
        home: new THREE.Vector3(-PITCH.HALF_L + 2.2, 0, 0),
        isGK: true,
      },
    ];

    blueSpecs.forEach((entry, idx) => {
      const rig = createAnimeCharacter(entry.spec, 'blue', Boolean(entry.isGK));
      this.scene.add(rig.root);
      this.players.push({
        id: `b_${idx}`,
        team: 'blue',
        role: entry.role,
        isGK: Boolean(entry.isGK),
        isAce: Boolean(entry.isAce),
        spec: entry.spec,
        rig,
        home: entry.home.clone(),
        pos: entry.home.clone(),
        vel: new THREE.Vector3(),
        facing: new THREE.Vector3(1, 0, 0),
        stamina: 100,
        tackleCd: 0,
      });
    });

    // Rival Team (NEO XI)
    const rivalHomes = [
      new THREE.Vector3(5, 0, 0),
      new THREE.Vector3(13, 0, -10.5),
      new THREE.Vector3(13, 0, 10.5),
      new THREE.Vector3(24, 0, 0),
      new THREE.Vector3(PITCH.HALF_L - 2.2, 0, 0),
    ];
    RIVAL_ROSTER.forEach((spec, idx) => {
      const isGK = idx === 4;
      const rig = createAnimeCharacter(spec, 'rival', isGK);
      this.scene.add(rig.root);
      this.players.push({
        id: `r_${idx}`,
        team: 'rival',
        role: isGK ? 'GK' : idx === 0 ? 'ST' : idx === 3 ? 'CB' : 'MF',
        isGK,
        spec,
        rig,
        home: rivalHomes[idx].clone(),
        pos: rivalHomes[idx].clone(),
        vel: new THREE.Vector3(),
        facing: new THREE.Vector3(-1, 0, 0),
        stamina: 100,
        tackleCd: 0,
      });
    });

    this.controlled = this.players.find((p) => p.team === 'blue' && p.isAce) ?? this.players[0];
  }

  selectStriker(id) {
    const found = STRIKERS.find((s) => s.id === id);
    if (!found) return;
    this.selectedStriker = found;
    document.documentElement.style.setProperty('--accent', found.accent);
    this.buildTeams();
    this.resetPositions(true);
    sound.playUI();
    // Dramatic aura burst on preview character
    this.vfx.spawnPuzzleBurst(this.controlled.pos.clone().add(new THREE.Vector3(0, 1, 0)), 14, found.accentHex, 5.5, 4);
    this.ui.syncHUD(this);
  }

  setMode(modeKey) {
    if (!MATCH_MODES[modeKey]) return;
    this.modeKey = modeKey;
    sound.playUI();
  }

  startMatch() {
    sound.unlock();
    sound.playWhistle(false);
    this.score = { blue: 0, rival: 0 };
    this.stats = { shots: 0, egoGoals: 0, steals: 0, bluePossTime: 0, totalTime: 0 };
    this.matchTime = MATCH_MODES[this.modeKey].duration;
    this.egoGauge = this.modeKey === 'practice' ? 100 : 70;
    this.egoActiveTimer = 0;
    this.metaVision = false;
    this.buildTeams();
    this.resetPositions(true);
    this.state = 'playing';
    this.ui.showScreen('hud');
    this.ui.toast('KICK OFF!', false, 1.3);
    this.ui.syncHUD(this);
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.ui.showModal('pause');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.ui.showModal(null);
    }
  }

  returnToMenu() {
    this.state = 'title';
    this.metaVision = false;
    this.egoActiveTimer = 0;
    this.resetPositions(true);
    this.ui.showModal(null);
    this.ui.showScreen('title');
  }

  cycleCameraMode() {
    sound.unlock();
    const order = ['tpp', 'ots', 'fpp'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    const label = this.cameraMode.toUpperCase();
    const badge = document.getElementById('cam-mode-label');
    if (badge) badge.textContent = label;
    sound.playUI();
    if (this.state === 'playing') {
      const desc = this.cameraMode === 'tpp' ? 'TPP // THIRD PERSON'
        : this.cameraMode === 'ots' ? 'OTS // OVER SHOULDER'
        : 'FPP // FIRST PERSON';
      this.ui.toast(desc, false, 0.95);
    }
  }

  toggleMetaVision() {
    sound.unlock();
    this.metaVision = !this.metaVision;
    sound.playUI();
    document.getElementById('btn-metavision')?.classList.toggle('active', this.metaVision);
    document.getElementById('fx-metavision')?.classList.toggle('active', this.metaVision);
    if (this.metaVision && this.state === 'playing') {
      this.ui.toast('METAVISION ON', false, 1.0);
    }
  }

  resetPositions(giveBlueStart = true) {
    this.camYaw = 0;
    this.camFovPunch = 0;
    this.players.forEach((p) => {
      p.pos.copy(p.home);
      p.vel.set(0, 0, 0);
      p.facing.set(p.team === 'blue' ? 1 : -1, 0, 0);
      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.y = Math.atan2(p.facing.x, p.facing.z);
      p.rig.kickTimer = 0;
      p.rig.tackleTimer = 0;
      p.rig.diveTimer = 0;
      p.rig.celebrateTimer = 0;
      p.stamina = 100;
    });
    this.ballPos.set(0, PITCH.BALL_RADIUS, 0);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.superShotActive = false;
    this.pendingSuperShot = false;
    this.kickCooldown = 0.25;
    this.ballOwner = null;
    if (giveBlueStart) {
      const ace = this.players.find((p) => p.team === 'blue' && p.isAce);
      if (ace) {
        ace.pos.set(-1.8, 0, 0);
        this.controlled = ace;
      }
    }
  }

  // Trigger Blue Lock Anime Cutscene + Ego Awakening!
  triggerEgoAwakening() {
    if (this.state !== 'playing') return;
    if (this.egoGauge < 100 && this.modeKey !== 'practice') {
      this.ui.toast('EGO NOT READY', true, 0.9);
      return;
    }
    const p = this.controlled;
    if (!p) return;

    this.egoGauge = this.modeKey === 'practice' ? 100 : 0;
    this.egoActiveTimer = 7.5;
    this.state = 'cutscene';
    this.cutsceneTimer = 0.96;
    this.cutsceneTarget = p;
    this.pendingSuperShot = this.ballOwner === p || this.ballPos.distanceTo(p.pos) < 3.6;

    sound.playEgoAwaken();
    this.ui.triggerFlash(p.spec.id === 'barou' || p.spec.id === 'chigiri' ? 'crimson' : 'cyan');
    this.ui.playCutin(p.spec);
    this.stadium.egoSpot.color.setHex(p.spec.accentHex);
    this.stadium.egoSpot.intensity = 2.6;
    this.stadium.egoSpot.target.position.copy(p.pos);
    this.stadium.egoSpot.position.set(p.pos.x - 2, 18, p.pos.z + 5);
    this.vfx.spawnPuzzleBurst(p.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 18, p.spec.accentHex, 9, 4.5);
    this.vfx.spawnShockwave(p.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), new THREE.Vector3(0, 1, 0), p.spec.accentHex, 4.8);
    this.cameraShake = 0.35;
  }

  fireSuperShot(p) {
    const goalTargetZ = (Math.random() > 0.5 ? 1 : -1) * (PITCH.GOAL_WIDTH * 0.34);
    const target = new THREE.Vector3(PITCH.HALF_L + 0.5, 2.3 + Math.random() * 1.1, goalTargetZ);
    const dir = target.sub(this.ballPos).normalize();

    const power = 44 * (p.spec.shotMult ?? 1.2);
    this.ballOwner = null;
    this.ballVel.copy(dir).multiplyScalar(power);
    this.ballVel.y = Math.max(4.5, this.ballVel.y + 1.8);
    this.ballSpinY = (p.spec.curveMult ?? 0.6) * (this.ballPos.z > 0 ? -1 : 1) * 1.5;
    this.superShotActive = true;
    this.superShotColor = p.spec.accentHex;
    this.lastTouchTeam = 'blue';
    this.lastTouchPlayer = p;
    this.kickCooldown = 0.45;
    this.stats.shots++;

    p.rig.kickTimer = 0.4;
    p.facing.set(dir.x, 0, dir.z).normalize();
    sound.playSuperShot();
    this.hitstopTimer = 0.085;
    this.cameraShake = 0.95;
    this.camFovPunch = 11.0;
    this.vfx.spawnKickSlash(p.pos, p.facing, p.spec.accentHex, 1.45);
    this.vfx.spawnShockwave(this.ballPos.clone(), dir, p.spec.accentHex, 5.2);
    this.vfx.spawnPuzzleBurst(this.ballPos.clone(), 22, p.spec.accentHex, 12, 5);
    this.vfx.spawnSparks(this.ballPos.clone(), 24, p.spec.accentHex, 16);
    this.ui.triggerFlash('cyan');
  }

  attemptShoot(power = 0.75) {
    const p = this.controlled;
    if (!p || this.state !== 'playing') return;
    if (this.ballOwner !== p && this.ballPos.distanceTo(p.pos) > 3.6) return;

    const egoBoost = this.egoActiveTimer > 0;
    // Aim along camera yaw blended with goal assist when looking toward Rival goal (+X)!
    const camFwd = new THREE.Vector3(Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    const goalCenter = new THREE.Vector3(PITCH.HALF_L, 0, 0);
    const toGoal = goalCenter.sub(this.ballPos);
    toGoal.y = 0;
    toGoal.normalize();
    const move = this.getInputVec();
    const aimBlend = camFwd.dot(toGoal) > 0.35
      ? toGoal.clone().lerp(camFwd, 0.38).normalize()
      : camFwd;
    const goalTargetZ = THREE.MathUtils.clamp((move.z || aimBlend.z) * 4.4, -4.6, 4.6);
    const dir = new THREE.Vector3(PITCH.HALF_L, 0, goalTargetZ).sub(this.ballPos);
    dir.y = 0;
    dir.normalize();

    const baseSpd = 21 + power * 18;
    const mult = (egoBoost ? 1.38 : 1.0) * (p.spec.shotMult ?? 1.0) * 0.9;

    this.ballOwner = null;
    this.ballVel.set(dir.x * baseSpd * mult, 3.0 + power * 5.2 + (egoBoost ? 1.8 : 0), dir.z * baseSpd * mult);
    this.ballSpinY = (move.z || 0) * (p.spec.curveMult ?? 0.6) * (egoBoost ? 1.8 : 0.9);
    this.lastTouchTeam = 'blue';
    this.lastTouchPlayer = p;
    this.superShotActive = egoBoost || power > 0.85;
    this.superShotColor = p.spec.accentHex;
    this.kickCooldown = 0.34;
    this.stats.shots++;
    this.egoGauge = Math.min(100, this.egoGauge + 12);

    p.rig.kickTimer = 0.4;
    p.facing.copy(dir);
    this.camFovPunch = egoBoost || power > 0.7 ? 7.5 : 3.8;
    this.vfx.spawnKickSlash(p.pos, dir, p.spec.accentHex, egoBoost ? 1.35 : (0.85 + power * 0.4));
    if (egoBoost || power > 0.85) {
      sound.playSuperShot();
      this.cameraShake = 0.58;
      this.vfx.spawnShockwave(this.ballPos.clone(), dir, p.spec.accentHex, 4.2);
      this.vfx.spawnSparks(this.ballPos.clone(), 16, p.spec.accentHex, 13);
    } else {
      sound.playKick(power);
      this.vfx.spawnSparks(this.ballPos.clone(), 10, p.spec.accentHex, 9);
    }
  }

  attemptPass() {
    const p = this.controlled;
    if (!p || this.state !== 'playing') return;
    if (this.ballOwner !== p && this.ballPos.distanceTo(p.pos) > 2.6) {
      this.switchControlledPlayer();
      return;
    }
    const target = this.findBestPassTarget(p);
    if (!target) return;

    const lead = target.pos.clone().addScaledVector(target.vel, 0.28);
    const dir = lead.sub(this.ballPos);
    const dist = dir.length();
    dir.y = 0;
    dir.normalize();
    const passSpd = THREE.MathUtils.clamp(16 + dist * 0.62, 18, 30);

    this.ballOwner = null;
    this.ballVel.set(dir.x * passSpd, 1.3 + Math.min(2.6, dist * 0.05), dir.z * passSpd);
    this.ballSpinY = 0;
    this.superShotActive = false;
    this.lastTouchTeam = 'blue';
    this.lastTouchPlayer = p;
    this.kickCooldown = 0.26;
    this.egoGauge = Math.min(100, this.egoGauge + 8);
    p.rig.kickTimer = 0.34;
    p.facing.copy(dir);
    sound.playKick(0.45);
    this.vfx.spawnKickSlash(p.pos, dir, 0x7df9ff, 0.65);
    this.vfx.spawnSparks(this.ballPos.clone(), 6, 0x00e5ff, 6);
    this.controlled = target;
  }

  attemptTackleOrSwitch() {
    const p = this.controlled;
    if (!p || this.state !== 'playing') return;
    if (this.ballOwner === p) return;

    const distToBall = p.pos.distanceTo(this.ballPos);
    if (distToBall < 6.4 && p.tackleCd <= 0) {
      // Lunge slide tackle toward ball!
      const dir = new THREE.Vector3(this.ballPos.x - p.pos.x, 0, this.ballPos.z - p.pos.z).normalize();
      p.vel.copy(dir).multiplyScalar(19);
      p.facing.copy(dir);
      p.rig.tackleTimer = 0.36;
      p.tackleCd = 0.75;
      sound.playKick(0.35);
      this.vfx.spawnSparks(p.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 10, 0x7df9ff, 7);
      if (distToBall < 2.65) {
        this.ballOwner = p;
        this.lastTouchTeam = 'blue';
        this.lastTouchPlayer = p;
        this.stats.steals++;
        this.egoGauge = Math.min(100, this.egoGauge + 18);
        sound.playSteal();
        this.ui.toast('STEAL! +EGO', false, 0.8);
      }
    } else {
      this.switchControlledPlayer();
    }
  }

  switchControlledPlayer() {
    const mates = this.players.filter((p) => p.team === 'blue' && !p.isGK && p !== this.controlled);
    mates.sort((a, b) => a.pos.distanceTo(this.ballPos) - b.pos.distanceTo(this.ballPos));
    if (mates[0]) {
      this.controlled = mates[0];
      sound.playUI();
    }
  }

  findBestPassTarget(sender) {
    const mates = this.players.filter((p) => p.team === 'blue' && !p.isGK && p !== sender);
    if (!mates.length) return null;
    const input = this.getInputVec();
    const hasInput = input.lengthSq() > 0.08;
    let best = mates[0];
    let bestScore = -Infinity;
    for (const m of mates) {
      const toM = new THREE.Vector3(m.pos.x - sender.pos.x, 0, m.pos.z - sender.pos.z);
      const dist = toM.length();
      toM.normalize();
      const align = hasInput ? toM.dot(input) : toM.x * 0.6;
      const score = align * 2.2 - dist * 0.03 + (m.pos.x > sender.pos.x ? 0.35 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  getInputVec() {
    let forward = -this.touchMove.y;
    let right = this.touchMove.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    // Camera-relative horizontal movement vector!
    const fx = Math.cos(this.camYaw);
    const fz = Math.sin(this.camYaw);
    const rx = -fz;
    const rz = fx;
    const v = new THREE.Vector3(fx * forward + rx * right, 0, fz * forward + rz * right);
    if (v.lengthSq() > 1) v.normalize();
    return v;
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;

    // Hitstop freeze frame for anime impact!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.bloomPass.strength = 0.72;
      this.vfx.update(dt * 0.25);
      return;
    }

    // Dynamic Unreal Bloom smoothing (crisp neon glow, zero whiteout!)
    const targetBloom =
      this.state === 'cutscene' ? 0.64 :
      this.state === 'goal' ? 0.68 :
      this.egoActiveTimer > 0 ? 0.56 :
      this.superShotActive ? 0.6 :
      this.metaVision ? 0.5 : 0.42;
    this.bloomPass.strength += (targetBloom - this.bloomPass.strength) * Math.min(1, dt * 8);

    // Decay hero ego spotlight
    if (this.state !== 'cutscene') {
      this.stadium.egoSpot.intensity += (0 - this.stadium.egoSpot.intensity) * Math.min(1, dt * 5);
    }

    this.stadium.update(
      dt,
      this.time,
      this.metaVision || (this.egoActiveTimer > 0 && this.state === 'playing'),
      this.egoActiveTimer > 0 ? this.selectedStriker.accentHex : null
    );
    this.vfx.update(dt);

    if (this.state === 'title') {
      this.demoOrbit += dt * 0.28;
      // Dramatic low sweeping shot INSIDE the enclosed Blue Lock facility toward Ace + giant pentagon jumbotron!
      const ace = this.controlled ?? this.players[0];
      const ax = ace?.pos.x ?? -2;
      const az = ace?.pos.z ?? 0;
      const sx = ax - 14 + Math.cos(this.demoOrbit) * 4.5;
      const sz = az + Math.sin(this.demoOrbit) * 14;
      this.camera.position.set(sx, 5.8 + Math.sin(this.demoOrbit * 0.9) * 1.1, sz);
      this.camLookAt.set(ax + 12, 3.6, az * 0.5);
      this.camera.lookAt(this.camLookAt);
      this.players.forEach((p) => {
        animateCharacter(p.rig, { speed: 0, isControlled: p.isAce, egoActive: p.isAce, hideHead: false }, dt, this.time);
        if (p.isAce) this.vfx.emitLightningAround(p.pos, p.spec.accentHex, 1.5);
      });
      this.updateBallVisuals();
      return;
    }

    if (this.state === 'paused' || this.state === 'results') {
      return;
    }

    if (this.state === 'cutscene') {
      this.cutsceneTimer -= dt;
      const p = this.cutsceneTarget ?? this.controlled;
      if (p) {
        this.vfx.emitLightningAround(p.pos, p.spec.accentHex, 1.9);
        const sway = Math.sin(this.time * 2.5) * 1.4;
        this.camera.position.lerp(
          new THREE.Vector3(p.pos.x - 4.4 + sway, 2.6, p.pos.z + 6.4),
          Math.min(1, dt * 10)
        );
        this.camLookAt.lerp(p.pos.clone().add(new THREE.Vector3(0, 1.95, 0)), Math.min(1, dt * 12));
        this.camera.lookAt(this.camLookAt);
        animateCharacter(p.rig, { speed: 0, isControlled: true, egoActive: true }, dt, this.time);
      }
      if (this.cutsceneTimer <= 0) {
        this.state = 'playing';
        if (this.pendingSuperShot && p) {
          this.pendingSuperShot = false;
          this.fireSuperShot(p);
        }
      }
      return;
    }

    if (this.state === 'goal') {
      this.goalTimer -= dt;
      // Dramatic slow-mo camera orbiting goal net
      const gx = this.ballPos.x > 0 ? PITCH.HALF_L : -PITCH.HALF_L;
      this.camera.position.lerp(new THREE.Vector3(gx - Math.sign(gx) * 14, 5.5, 11.5), Math.min(1, dt * 4));
      this.camLookAt.lerp(new THREE.Vector3(gx, 2.0, 0), Math.min(1, dt * 6));
      this.camera.lookAt(this.camLookAt);
      this.players.forEach((p) => {
        animateCharacter(p.rig, { speed: 0, egoActive: p.rig.celebrateTimer > 0 }, dt, this.time);
      });
      this.updateBallPhysics(dt * 0.4);
      if (this.goalTimer <= 0) {
        this.ui.hideGoal();
        this.resetPositions(this.lastGoalTeam !== 'blue');
        this.state = 'playing';
        sound.playWhistle(false);
      }
      return;
    }

    // Active Playing Loop
    this.updateMatchClock(dt);
    this.updatePlayers(dt);
    this.updateBallPhysics(dt);
    this.updateCamera(dt);
    this.ui.syncHUD(this);
  }

  updateMatchClock(dt) {
    if (this.modeKey !== 'practice') {
      this.matchTime = Math.max(0, this.matchTime - dt);
      if (this.matchTime <= 0) {
        this.state = 'results';
        sound.playWhistle(true);
        this.ui.showResults(this);
        return;
      }
    }
    this.stats.totalTime += dt;
    if (this.ballOwner && this.ballOwner.team === 'blue') {
      this.stats.bluePossTime += dt;
      this.egoGauge = Math.min(100, this.egoGauge + dt * 4.5);
    } else {
      this.egoGauge = Math.min(100, this.egoGauge + dt * 2.2);
    }
    if (this.egoActiveTimer > 0) {
      this.egoActiveTimer = Math.max(0, this.egoActiveTimer - dt);
    }
    if (this.kickCooldown > 0) this.kickCooldown -= dt;

    // Shot charge handling
    if (this.isCharging) {
      this.chargePower = Math.min(1, this.chargePower + dt * 1.45);
    }

    // Speedlines during sprinting or EGO flow
    const sprinting = this.controlled && this.controlled.vel.length() > 11.2;
    document.getElementById('fx-speedlines')?.classList.toggle('active', this.egoActiveTimer > 0 || (sprinting && this.ballOwner === this.controlled));
  }

  updatePlayers(dt) {
    const input = this.getInputVec();
    const sprintingInput = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;

    this.passTarget = this.controlled && this.ballOwner === this.controlled
      ? this.findBestPassTarget(this.controlled)
      : null;

    // Determine closest AI presser per team
    const rivalOutfield = this.players.filter((p) => p.team === 'rival' && !p.isGK);
    rivalOutfield.sort((a, b) => a.pos.distanceTo(this.ballPos) - b.pos.distanceTo(this.ballPos));
    const rivalPresser = this.modeKey === 'practice' ? null : rivalOutfield[0];

    const blueOutfield = this.players.filter((p) => p.team === 'blue' && !p.isGK && p !== this.controlled);
    blueOutfield.sort((a, b) => a.pos.distanceTo(this.ballPos) - b.pos.distanceTo(this.ballPos));
    const blueHelper = (this.ballOwner?.team === 'blue' || this.modeKey === 'practice') ? null : blueOutfield[0];

    for (const p of this.players) {
      if (p.tackleCd > 0) p.tackleCd -= dt;
      const isCtrl = p === this.controlled;

      if (p.isGK) {
        this.updateGoalkeeper(p, dt);
      } else if (isCtrl) {
        const egoSpd = this.egoActiveTimer > 0 ? 1.18 : 1.0;
        const speedMult = (p.spec.speedMult ?? 1.0) * egoSpd;
        const canSprint = sprintingInput && p.stamina > 8;
        const maxSpd = (canSprint ? 13.8 : 10.2) * speedMult * (this.ballOwner === p ? 0.94 : 1.0);
        if (p.rig.tackleTimer <= 0) {
          const targetVel = input.clone().multiplyScalar(maxSpd);
          p.vel.lerp(targetVel, Math.min(1, dt * 11));
        }
        p.stamina = canSprint && input.lengthSq() > 0.1
          ? Math.max(0, p.stamina - dt * 20)
          : Math.min(100, p.stamina + dt * 22);
      } else if (p.team === 'blue') {
        this.updateBlueAI(p, p === blueHelper, dt);
      } else {
        this.updateRivalAI(p, p === rivalPresser, dt);
      }

      // Move & clamp inside pitch boundaries
      p.pos.addScaledVector(p.vel, dt);
      p.pos.x = THREE.MathUtils.clamp(p.pos.x, -PITCH.HALF_L + 1.1, PITCH.HALF_L - 1.1);
      p.pos.z = THREE.MathUtils.clamp(p.pos.z, -PITCH.HALF_W + 1.1, PITCH.HALF_W - 1.1);

      if (p.vel.lengthSq() > 0.35 && p.rig.kickTimer <= 0 && p.rig.diveTimer <= 0) {
        const tgtFace = new THREE.Vector3(p.vel.x, 0, p.vel.z).normalize();
        p.facing.lerp(tgtFace, Math.min(1, dt * 14)).normalize();
      }

      // Soft player-to-player separation
      for (const q of this.players) {
        if (p === q) continue;
        const dx = p.pos.x - q.pos.x;
        const dz = p.pos.z - q.pos.z;
        const d2 = dx * dx + dz * dz;
        const minD = PITCH.PLAYER_RADIUS * 2.05;
        if (d2 > 0.001 && d2 < minD * minD) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * 0.45;
          p.pos.x += (dx / d) * push;
          p.pos.z += (dz / d) * push;
        }
      }

      // Ball Pickup / Steal logic
      if (this.kickCooldown <= 0 && this.ballPos.y < 1.85) {
        const d = Math.hypot(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z);
        if (d < 1.48) {
          if (!this.ballOwner) {
            this.ballOwner = p;
            this.superShotActive = false;
            this.lastTouchTeam = p.team;
            this.lastTouchPlayer = p;
            if (p.team === 'blue' && !p.isGK && this.modeKey !== 'practice') this.controlled = p;
            if (p.isGK) this.gkClearDelay = 0.55;
          } else if (this.ballOwner.team !== p.team && p.tackleCd <= 0 && !this.ballOwner.isGK) {
            // Contested steal check
            const stealBonus = p.rig.tackleTimer > 0 ? 0.9 : 0.14;
            if (Math.random() < stealBonus * dt * 14 || p.rig.tackleTimer > 0) {
              this.ballOwner = p;
              this.lastTouchTeam = p.team;
              this.lastTouchPlayer = p;
              p.tackleCd = 0.6;
              this.kickCooldown = 0.25;
              if (p.team === 'blue') {
                if (!p.isGK && this.modeKey !== 'practice') this.controlled = p;
                this.stats.steals++;
                this.egoGauge = Math.min(100, this.egoGauge + 14);
                sound.playSteal();
              } else {
                sound.playKick(0.3);
              }
              this.vfx.spawnSparks(this.ballPos.clone(), 8, p.spec.accentHex, 7);
            }
          }
        }
      }

      // Apply transform & smooth kinetic animation
      const yawNow = Math.atan2(p.facing.x, p.facing.z);
      let dYaw = yawNow - (p.rig.lastYaw ?? yawNow);
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      p.rig.lastYaw = yawNow;
      p.rig.leanSmooth = (p.rig.leanSmooth ?? 0) * 0.85 + THREE.MathUtils.clamp(-dYaw * 2.4, -0.35, 0.35) * 0.15;

      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.y = yawNow;
      const isEgo = p.team === 'blue' && this.egoActiveTimer > 0 && isCtrl;
      animateCharacter(p.rig, {
        speed: p.vel.length(),
        sprinting: p.vel.length() > 11,
        isControlled: isCtrl,
        isPassTarget: p === this.passTarget,
        egoActive: isEgo,
        chargePower: isCtrl && this.isCharging ? this.chargePower : 0,
        hideHead: isCtrl && this.cameraMode === 'fpp' && this.state === 'playing',
        turnBank: p.rig.leanSmooth,
      }, dt, this.time);

      if (isEgo) this.vfx.emitLightningAround(p.pos, p.spec.accentHex, 1.5);
    }

    // Update Meta Vision 3D shooting guide when holding ball or charging
    const c = this.controlled;
    if (c && (this.isCharging || (this.metaVision && this.ballOwner === c))) {
      const move = this.getInputVec();
      const goalTarget = new THREE.Vector3(PITCH.HALF_L, 0, THREE.MathUtils.clamp(move.z * 4.4, -4.6, 4.6));
      const d = goalTarget.sub(this.ballPos).normalize();
      this.vfx.updateAimGuide(
        this.ballPos,
        d,
        this.isCharging ? this.chargePower : 0.65,
        move.z * (c.spec.curveMult ?? 0.6),
        c.spec.accentHex,
        true
      );
    } else {
      this.vfx.updateAimGuide(this.ballPos, new THREE.Vector3(), 0, 0, 0x00e5ff, false);
    }
  }

  updateGoalkeeper(gk, dt) {
    const goalX = gk.team === 'blue' ? -PITCH.HALF_L + 2.2 : PITCH.HALF_L - 2.2;
    const targetZ = THREE.MathUtils.clamp(this.ballPos.z * 0.72, -PITCH.GOAL_WIDTH * 0.42, PITCH.GOAL_WIDTH * 0.42);
    const dx = goalX - gk.pos.x;
    const dz = targetZ - gk.pos.z;
    gk.vel.set(dx * 5, 0, THREE.MathUtils.clamp(dz * 6.5, -9.2, 9.2));

    // Dive reflex when a fast shot approaches goal!
    const incoming = gk.team === 'rival'
      ? this.ballVel.x > 16 && this.ballPos.x > 12
      : this.ballVel.x < -16 && this.ballPos.x < -12;
    if (incoming && gk.rig.diveTimer <= 0 && Math.abs(this.ballPos.x - goalX) < 13) {
      const predictedZ = this.ballPos.z + (this.ballVel.z / (Math.abs(this.ballVel.x) + 0.01)) * Math.abs(goalX - this.ballPos.x);
      if (Math.abs(predictedZ - gk.pos.z) > 1.3 && Math.abs(predictedZ) < PITCH.GOAL_WIDTH * 0.56) {
        gk.rig.diveTimer = 0.46;
        gk.rig.diveDir = predictedZ > gk.pos.z ? 1 : -1;
        gk.vel.z = gk.rig.diveDir * 12.2;
      }
    }

    // GK kicks ball back out after save
    if (this.ballOwner === gk) {
      this.gkClearDelay = (this.gkClearDelay ?? 0.5) - dt;
      if (this.gkClearDelay <= 0) {
        const dirX = gk.team === 'blue' ? 1 : -1;
        this.ballOwner = null;
        this.ballVel.set(dirX * 22, 5.2, (Math.random() - 0.5) * 10);
        this.kickCooldown = 0.35;
        gk.rig.kickTimer = 0.3;
        sound.playKick(0.75);
      }
    }
    gk.facing.set(gk.team === 'blue' ? 1 : -1, 0, 0);
  }

  updateBlueAI(p, isHelper, dt) {
    let target = p.home.clone();
    if (this.ballOwner?.team === 'blue') {
      // Attacking runs — spread into open Blue Lock triangles!
      target.x = Math.min(PITCH.HALF_L - 8, p.home.x + Math.max(8, this.ballPos.x * 0.65 + 14));
      target.z = p.home.z + Math.sin(this.time * 1.4 + p.home.z) * 2.5;
    } else if (isHelper) {
      target.copy(this.ballPos);
    } else {
      target.x = THREE.MathUtils.clamp(p.home.x + this.ballPos.x * 0.45, -PITCH.HALF_L + 6, PITCH.HALF_L - 12);
    }
    const dir = target.sub(p.pos);
    dir.y = 0;
    const d = dir.length();
    if (d > 0.8) {
      dir.normalize();
      p.vel.lerp(dir.multiplyScalar(isHelper ? 9.8 : 8.4), Math.min(1, dt * 7));
    } else {
      p.vel.multiplyScalar(0.86);
    }
  }

  updateRivalAI(p, isPresser, dt) {
    if (this.ballOwner === p) {
      // Rival drives toward Blue goal (-X), passes or shoots!
      const goal = new THREE.Vector3(-PITCH.HALF_L, 0, 0);
      const dist = p.pos.distanceTo(goal);
      if (dist < 22 && (this.modeKey !== 'practice')) {
        // Rival shoots!
        const dir = new THREE.Vector3(-PITCH.HALF_L, 0, (Math.random() - 0.5) * (PITCH.GOAL_WIDTH * 0.7)).sub(this.ballPos).normalize();
        this.ballOwner = null;
        this.ballVel.set(dir.x * 26, 3.8 + Math.random() * 2.2, dir.z * 26);
        this.lastTouchTeam = 'rival';
        this.lastTouchPlayer = p;
        this.superShotActive = Math.random() > 0.55;
        this.superShotColor = 0xff2a5f;
        this.kickCooldown = 0.42;
        p.rig.kickTimer = 0.32;
        sound.playKick(0.85);
        this.vfx.spawnSparks(this.ballPos.clone(), 12, 0xff2a5f, 10);
        if (this.superShotActive) this.ui.toast('NEO STRIKE!', true, 0.9);
      } else {
        const dir = goal.sub(p.pos).normalize();
        p.vel.lerp(dir.multiplyScalar(8.4), Math.min(1, dt * 6));
      }
      return;
    }

    let target = p.home.clone();
    if (isPresser) {
      target.copy(this.ballPos);
    } else if (this.ballOwner?.team === 'rival') {
      target.x = Math.max(-PITCH.HALF_L + 10, p.home.x - 12);
    } else {
      target.x = THREE.MathUtils.clamp(p.home.x + this.ballPos.x * 0.4, -PITCH.HALF_L + 12, PITCH.HALF_L - 6);
      target.z = p.home.z + (this.ballPos.z - p.home.z) * 0.35;
    }
    const dir = target.sub(p.pos);
    dir.y = 0;
    if (dir.length() > 0.65) {
      dir.normalize();
      const spd = this.modeKey === 'practice' ? 5.2 : (isPresser ? 8.2 : 7.0);
      p.vel.lerp(dir.multiplyScalar(spd), Math.min(1, dt * 6));
    } else {
      p.vel.multiplyScalar(0.85);
    }
  }

  updateBallPhysics(dt) {
    if (this.ballOwner) {
      const o = this.ballOwner;
      const pushDist = o.vel.length() > 10 ? 1.38 : 1.05;
      const desired = new THREE.Vector3(
        o.pos.x + o.facing.x * pushDist,
        PITCH.BALL_RADIUS,
        o.pos.z + o.facing.z * pushDist
      );
      this.ballPos.lerp(desired, Math.min(1, dt * 22));
      this.ballVel.copy(o.vel);
    } else {
      // Gravity
      this.ballVel.y -= 14.5 * dt;

      // Magnus effect curve spin!
      if (Math.abs(this.ballSpinY) > 0.02) {
        const perpX = -this.ballVel.z;
        const perpZ = this.ballVel.x;
        const mag = Math.hypot(perpX, perpZ) + 0.001;
        this.ballVel.x += (perpX / mag) * this.ballSpinY * 11.5 * dt;
        this.ballVel.z += (perpZ / mag) * this.ballSpinY * 11.5 * dt;
        this.ballSpinY *= Math.pow(0.65, dt);
      }

      this.ballPos.addScaledVector(this.ballVel, dt);

      // Ground bounce + grass friction
      if (this.ballPos.y < PITCH.BALL_RADIUS) {
        this.ballPos.y = PITCH.BALL_RADIUS;
        if (Math.abs(this.ballVel.y) > 2.2) {
          this.ballVel.y *= -0.58;
        } else {
          this.ballVel.y = 0;
        }
        this.ballVel.x *= Math.pow(0.45, dt);
        this.ballVel.z *= Math.pow(0.45, dt);
        if (this.ballVel.length() < 9) this.superShotActive = false;
      }

      // Check Goal Scoring!
      const inGoalMouthZ = Math.abs(this.ballPos.z) < PITCH.GOAL_WIDTH * 0.5 - 0.12;
      const underCrossbar = this.ballPos.y < PITCH.GOAL_HEIGHT - 0.1;

      if (this.state === 'playing' && inGoalMouthZ && underCrossbar) {
        if (this.ballPos.x > PITCH.HALF_L + PITCH.BALL_RADIUS * 0.35) {
          this.onGoalScored('blue', 1);
          return;
        } else if (this.ballPos.x < -PITCH.HALF_L - PITCH.BALL_RADIUS * 0.35) {
          this.onGoalScored('rival', -1);
          return;
        }
      }

      // Post & crossbar bounce
      if (Math.abs(this.ballPos.x) > PITCH.HALF_L - PITCH.BALL_RADIUS && !inGoalMouthZ) {
        this.ballPos.x = Math.sign(this.ballPos.x) * (PITCH.HALF_L - PITCH.BALL_RADIUS);
        this.ballVel.x *= -0.68;
      } else if (
        Math.abs(this.ballPos.x) > PITCH.HALF_L - 0.4 &&
        Math.abs(Math.abs(this.ballPos.z) - PITCH.GOAL_WIDTH * 0.5) < 0.45 &&
        underCrossbar
      ) {
        this.ballVel.x *= -0.78;
        this.ballVel.z += Math.sign(this.ballPos.z) * 2.5;
        sound.playPostClang();
        this.vfx.spawnSparks(this.ballPos.clone(), 12, 0xffffff, 12);
      }

      // Side touchline bounce
      if (Math.abs(this.ballPos.z) > PITCH.HALF_W - PITCH.BALL_RADIUS) {
        this.ballPos.z = Math.sign(this.ballPos.z) * (PITCH.HALF_W - PITCH.BALL_RADIUS);
        this.ballVel.z *= -0.7;
      }

      // Clamp back net inside goal during goal celebration
      if (this.state === 'goal') {
        this.ballPos.x = THREE.MathUtils.clamp(this.ballPos.x, -PITCH.HALF_L - PITCH.GOAL_DEPTH + 0.5, PITCH.HALF_L + PITCH.GOAL_DEPTH - 0.5);
        this.ballVel.multiplyScalar(0.86);
      }
    }

    this.updateBallVisuals(dt);
  }

  updateBallVisuals(dt = 0.016) {
    this.ball.mesh.position.copy(this.ballPos);
    const spd = this.ballVel.length();
    this.ball.mesh.rotation.x += this.ballVel.z * dt * 1.4;
    this.ball.mesh.rotation.z -= this.ballVel.x * dt * 1.4;
    this.ball.halo.material.color.setHex(this.superShotActive ? this.superShotColor : 0x00e5ff);
    this.ball.halo.material.opacity = this.superShotActive ? 0.32 : 0.1;
    this.ball.mat.emissive.setHex(this.superShotActive ? this.superShotColor : 0x0077b6);
    this.ball.mat.emissiveIntensity = this.superShotActive ? 0.75 : 0.2;

    this.ball.shadow.position.set(this.ballPos.x, 0.045, this.ballPos.z);
    const s = THREE.MathUtils.clamp(1.15 - this.ballPos.y * 0.08, 0.45, 1.15);
    this.ball.shadow.scale.setScalar(s);

    this.vfx.updateTrail(this.ballPos, spd, this.superShotColor, this.superShotActive);
  }

  onGoalScored(team, goalSide) {
    this.state = 'goal';
    this.goalTimer = 2.65;
    this.lastGoalTeam = team;
    this.score[team]++;
    if (team === 'blue' && (this.egoActiveTimer > 0 || this.superShotActive)) {
      this.stats.egoGoals++;
    }

    // Explosive anime VFX + net billowing + hitstop!
    this.hitstopTimer = 0.095;
    this.cameraShake = 1.05;
    this.stadium.triggerGoalCelebration(goalSide);
    this.stadium.triggerNetRipple(goalSide, this.ballPos.y, this.ballPos.z, 1.25);
    const color = team === 'blue' ? this.selectedStriker.accentHex : 0xff2a5f;
    this.vfx.spawnPuzzleBurst(this.ballPos.clone(), 28, color, 14, 7);
    this.vfx.spawnShockwave(this.ballPos.clone(), new THREE.Vector3(-goalSide, 0, 0), color, 6.8);
    this.vfx.spawnSparks(this.ballPos.clone(), 22, 0xdff8ff, 15);

    this.players.forEach((p) => {
      if (p.team === team) p.rig.celebrateTimer = 2.6;
    });

    sound.playGoal(team === 'blue');
    this.ui.triggerFlash(team === 'blue' ? 'cyan' : 'crimson');
    const scorerName = this.lastTouchPlayer
      ? `${this.lastTouchPlayer.spec.name} #${this.lastTouchPlayer.spec.num}`
      : (team === 'blue' ? 'BLUE XI' : 'NEO XI');
    const weapon = team === 'blue' && this.superShotActive ? ` — ${this.selectedStriker.weapon}` : '';
    this.ui.showGoal(team, `${scorerName}${weapon}`);
    this.ui.syncHUD(this);
  }

  updateCamera(dt) {
    const p = this.controlled;
    if (!p) return;

    // Gentle auto-align camera toward Rival goal (+X) when user isn't dragging
    if (this.camUserTimer > 0) {
      this.camUserTimer = Math.max(0, this.camUserTimer - dt);
    } else {
      const toGoalX = PITCH.HALF_L - p.pos.x;
      const toGoalZ = 0 - p.pos.z;
      const goalYaw = Math.atan2(toGoalZ, Math.max(4, toGoalX));
      let diff = goalYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, dt * 1.4);
    }

    const fx = Math.cos(this.camYaw);
    const fz = Math.sin(this.camYaw);
    const rx = -fz;
    const rz = fx;
    const speed = p.vel.length();
    const sprinting = speed > 10.5 || this.egoActiveTimer > 0;
    const mvZoom = this.metaVision ? 1.32 : 1.0;

    // Dynamic FOV sprint & kick punch
    this.camFovPunch *= Math.pow(0.03, dt);
    const baseFov =
      this.cameraMode === 'fpp' ? (sprinting ? 82 : 70)
      : this.cameraMode === 'ots' ? (sprinting ? 60 : 51)
      : (sprinting ? 65 : 55);
    const targetFov = baseFov + this.camFovPunch + (this.metaVision ? 7 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 9);
      this.camera.updateProjectionMatrix();
    }

    let targetPos;
    let lookTarget;

    if (this.cameraMode === 'fpp') {
      // First-Person Eye-Level Striker Camera with sprint bob & kick lunge!
      this.camHeadBob += dt * (speed > 0.8 ? (sprinting ? 14.5 : 10.2) : 2.2);
      const bobY = speed > 0.8 ? Math.sin(this.camHeadBob * 2) * 0.085 : Math.sin(this.camHeadBob) * 0.018;
      const kickLunge = p.rig.kickTimer > 0 ? 0.25 : 0;
      targetPos = new THREE.Vector3(
        p.pos.x + fx * (0.38 + kickLunge),
        2.32 + bobY,
        p.pos.z + fz * (0.38 + kickLunge)
      );
      lookTarget = new THREE.Vector3(
        p.pos.x + fx * 18,
        1.85 + bobY * 0.4 - (p.rig.kickTimer > 0 ? 0.35 : 0),
        p.pos.z + fz * 18
      );
      this.camera.position.lerp(targetPos, Math.min(1, dt * 20));
      this.camLookAt.lerp(lookTarget, Math.min(1, dt * 18));
    } else if (this.cameraMode === 'ots') {
      // Over-The-Right-Shoulder Dramatic Anime Action Camera!
      const dist = 4.9 * mvZoom;
      const shoulderR = 1.38;
      targetPos = new THREE.Vector3(
        p.pos.x - fx * dist + rx * shoulderR,
        2.62 * mvZoom,
        p.pos.z - fz * dist + rz * shoulderR
      );
      lookTarget = new THREE.Vector3(
        p.pos.x + fx * 13 + rx * 0.55,
        1.92,
        p.pos.z + fz * 13 + rz * 0.55
      );
      this.camera.position.lerp(targetPos, Math.min(1, dt * 10));
      this.camLookAt.lerp(lookTarget, Math.min(1, dt * 12));
    } else {
      // Default TPP: Dynamic Behind-The-Back Action Camera (Blue Lock Rivals / Rematch vibe!)
      const dist = 9.4 * mvZoom;
      const height = 4.35 * mvZoom;
      targetPos = new THREE.Vector3(
        p.pos.x - fx * dist,
        height,
        p.pos.z - fz * dist
      );
      const ballBiasX = THREE.MathUtils.lerp(p.pos.x + fx * 12, this.ballPos.x, 0.28);
      const ballBiasZ = THREE.MathUtils.lerp(p.pos.z + fz * 12, this.ballPos.z, 0.28);
      lookTarget = new THREE.Vector3(ballBiasX, 1.55, ballBiasZ);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 7.8));
      this.camLookAt.lerp(lookTarget, Math.min(1, dt * 9.5));
    }

    // Clamp camera safely inside Blue Lock Facility AND never behind goal frames/nets!
    const inGoalLane = Math.abs(this.camera.position.z) < PITCH.GOAL_WIDTH * 0.68;
    const minX = inGoalLane ? -PITCH.HALF_L + 1.4 : -PITCH.HALF_L - 10.5;
    const maxX = inGoalLane ? PITCH.HALF_L - 1.4 : PITCH.HALF_L + 10.5;
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, minX, maxX);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -PITCH.HALF_W - 10.5, PITCH.HALF_W + 10.5);
    this.camera.position.y = Math.max(0.8, this.camera.position.y);

    if (this.cameraShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.55;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.38;
      this.cameraShake *= Math.pow(0.05, dt);
    }

    this.camera.lookAt(this.camLookAt);
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(Math.floor(w * 0.75), Math.floor(h * 0.75));
    });

    // Smooth mouse-drag camera orbit during active play
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.36 && e.clientY > window.innerHeight * 0.45) return;
      this.camDrag = { active: true, lastX: e.clientX, id: e.pointerId };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.camDrag.active || e.pointerId !== this.camDrag.id || this.state !== 'playing') return;
      const dx = e.clientX - this.camDrag.lastX;
      this.camDrag.lastX = e.clientX;
      this.camYaw += dx * 0.0055;
      this.camUserTimer = 1.6;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.camDrag.id) this.camDrag.active = false;
    });

    window.addEventListener('keydown', (e) => {
      sound.unlock();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(e.code);

      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.togglePause();
      } else if (e.code === 'KeyM') {
        this.toggleMetaVision();
      } else if (e.code === 'KeyC') {
        this.cycleCameraMode();
      } else if (this.state === 'playing') {
        if (e.code === 'Space') {
          this.isCharging = true;
          this.chargePower = 0.25;
        } else if (e.code === 'KeyE' || e.code === 'KeyJ') {
          this.attemptPass();
        } else if (e.code === 'KeyQ' || e.code === 'KeyK') {
          this.attemptTackleOrSwitch();
        } else if (e.code === 'KeyF' || e.code === 'Enter') {
          this.triggerEgoAwakening();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.isCharging) {
        this.isCharging = false;
        this.attemptShoot(this.chargePower);
        this.chargePower = 0;
      }
    });
  }

  loop(now) {
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    this.update(rawDt);
    this.composer.render();
    requestAnimationFrame(this.loop);
  }
}
