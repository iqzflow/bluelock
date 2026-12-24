import * as THREE from 'three';
import { getPuzzleSpriteTexture } from './materials.js';

export class VFXSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.puzzleTex = getPuzzleSpriteTexture();
    this.puzzleGeo = new THREE.PlaneGeometry(0.86, 0.86);
    this.sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.sparkGeo.scale(0.65, 0.65, 3.2);
    this.ringGeo = new THREE.TorusGeometry(0.95, 0.065, 8, 32);

    this.shards = [];
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.lightningBolts = [];

    // Curved 3D Anime Kick-Arc Slash geometry (sweeping crescent blade!)
    this.slashGeo = new THREE.RingGeometry(1.15, 2.05, 22, 1, -Math.PI * 0.42, Math.PI * 0.88);
    this.slashGeo.rotateX(-Math.PI * 0.34);

    // Smooth Continuous Tapered Energy Ribbon Trail behind the ball!
    this.trailLen = 24;
    this.trailHistory = [];
    const positions = new Float32Array(this.trailLen * 2 * 3);
    const uvs = new Float32Array(this.trailLen * 2 * 2);
    const indices = [];
    for (let i = 0; i < this.trailLen; i++) {
      const u = i / (this.trailLen - 1);
      uvs[i * 4] = u; uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
      if (i < this.trailLen - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const ribGeo = new THREE.BufferGeometry();
    ribGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    ribGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    ribGeo.setIndex(indices);
    this.ribbonMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x00e5ff) },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float along = pow(1.0 - vUv.x, 1.45);
          float across = sin(vUv.y * 3.14159);
          float core = pow(across, 3.0) * (1.0 - vUv.x) * 0.68;
          vec3 col = mix(uColor, vec3(1.0), core);
          gl_FragColor = vec4(col, along * across * uOpacity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ribbonMesh = new THREE.Mesh(ribGeo, this.ribbonMat);
    this.ribbonMesh.frustumCulled = false;
    this.group.add(this.ribbonMesh);

    // 5 reusable crackling anime lightning bolts
    for (let i = 0; i < 5; i++) {
      const pts = new Float32Array(12 * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x7df9ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);
      this.lightningBolts.push({ line, geo, mat, life: 0 });
    }

    // Meta Vision shot trajectory preview arc
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    this.shotArc = new THREE.Line(
      arcGeo,
      new THREE.LineBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      })
    );
    this.group.add(this.shotArc);

    this.aimArrow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 3.4),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.aimArrow.rotation.x = -Math.PI / 2;
    this.aimArrow.position.y = 0.08;
    this.group.add(this.aimArrow);
  }

  spawnKickSlash(origin, facingDir, color = 0x00e5ff, scale = 1.0) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.set(origin.x, 0.95, origin.z);
    const yaw = Math.atan2(facingDir.x, facingDir.z);
    mesh.rotation.y = yaw - Math.PI * 0.5;
    mesh.scale.setScalar(0.58 * scale);
    this.group.add(mesh);

    // Inner razor white core slash
    const core = new THREE.Mesh(
      this.slashGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    core.scale.set(0.92, 0.65, 0.92);
    mesh.add(core);

    this.slashes.push({ mesh, coreMat: core.material, life: 0.28, maxLife: 0.28, baseScale: 0.58 * scale, spin: 3.8 });

    // Ground Turf Shockwave Ring directly beneath cleat!
    const gRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.72, 28),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    gRing.rotation.x = -Math.PI / 2;
    gRing.position.set(origin.x, 0.08, origin.z);
    this.group.add(gRing);
    this.rings.push({ mesh: gRing, life: 0.42, maxLife: 0.42, maxScale: 3.6 * scale });
  }

  spawnPuzzleBurst(origin, count = 16, color = 0x00e5ff, speed = 8.0, rise = 3.8) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.puzzleTex,
        color: i % 4 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.puzzleGeo, mat);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      mesh.position.copy(origin);
      mesh.position.x += (Math.random() - 0.5) * 1.1;
      mesh.position.y += 0.3 + Math.random() * 1.1;
      mesh.position.z += (Math.random() - 0.5) * 1.1;
      mesh.scale.setScalar(0.42 + Math.random() * 0.72);
      this.group.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * spd, rise * (0.5 + Math.random()), Math.sin(a) * spd),
        rot: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
        life: 0.65 + Math.random() * 0.55,
        maxLife: 1.2,
      });
    }
  }

  spawnSparks(origin, count = 12, color = 0x7df9ff, speed = 10) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xe6fbff : color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(origin);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.7 + 0.15, Math.random() - 0.5).normalize();
      const vel = dir.multiplyScalar(speed * (0.45 + Math.random() * 0.75));
      mesh.lookAt(origin.clone().add(vel));
      this.group.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.25 + Math.random() * 0.22, maxLife: 0.47 });
    }
  }

  spawnShockwave(origin, direction, color = 0x00e5ff, maxScale = 4.2) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(origin);
    if (direction && direction.lengthSq() > 0.001) {
      mesh.lookAt(origin.clone().add(direction));
    }
    mesh.scale.setScalar(0.35);
    this.group.add(mesh);
    this.rings.push({ mesh, life: 0.46, maxLife: 0.46, maxScale });
  }

  emitLightningAround(center, color = 0x00e5ff, radius = 1.65) {
    this.lightningBolts.forEach((b) => {
      if (Math.random() > 0.38 && b.life > 0.02) return;
      b.mat.color.setHex(Math.random() > 0.3 ? color : 0xd8fbff);
      b.mat.opacity = 0.8;
      b.life = 0.06 + Math.random() * 0.06;
      const arr = b.geo.attributes.position.array;
      const startAng = Math.random() * Math.PI * 2;
      const segs = 12;
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const a = startAng + t * (1.2 + Math.random() * 0.5);
        const r = radius * (0.55 + 0.45 * Math.sin(t * Math.PI)) + (Math.random() - 0.5) * 0.4;
        arr[i * 3] = center.x + Math.cos(a) * r;
        arr[i * 3 + 1] = center.y + 0.3 + t * 2.5 + (Math.random() - 0.5) * 0.3;
        arr[i * 3 + 2] = center.z + Math.sin(a) * r;
      }
      b.geo.attributes.position.needsUpdate = true;
    });
  }

  updateTrail(ballPos, ballSpeed, color = 0x00e5ff, superActive = false) {
    const active = ballSpeed > 9.5 || superActive;
    if (active) {
      this.trailHistory.unshift(ballPos.clone());
      if (this.trailHistory.length > this.trailLen) this.trailHistory.pop();
    } else if (this.trailHistory.length > 0) {
      this.trailHistory.pop();
    }

    if (this.trailHistory.length < 3) {
      this.ribbonMat.uniforms.uOpacity.value = 0;
      return;
    }

    this.ribbonMat.uniforms.uColor.value.setHex(color);
    this.ribbonMat.uniforms.uOpacity.value = superActive ? 0.92 : 0.52;

    const arr = this.ribbonMesh.geometry.attributes.position.array;
    const baseHalfW = superActive ? 0.56 : 0.3;
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();

    for (let i = 0; i < this.trailLen; i++) {
      const idx = Math.min(i, this.trailHistory.length - 1);
      const curr = this.trailHistory[idx];
      const next = this.trailHistory[Math.min(idx + 1, this.trailHistory.length - 1)];
      dir.subVectors(curr, next);
      if (dir.lengthSq() < 0.0001) dir.set(1, 0, 0);
      side.crossVectors(dir, up).normalize();
      if (side.lengthSq() < 0.0001) side.set(0, 0, 1);

      const taper = (1 - i / (this.trailLen - 1)) * baseHalfW;
      const pIdx = i * 6;
      arr[pIdx] = curr.x - side.x * taper;
      arr[pIdx + 1] = curr.y - side.y * taper;
      arr[pIdx + 2] = curr.z - side.z * taper;
      arr[pIdx + 3] = curr.x + side.x * taper;
      arr[pIdx + 4] = curr.y + side.y * taper;
      arr[pIdx + 5] = curr.z + side.z * taper;
    }
    this.ribbonMesh.geometry.attributes.position.needsUpdate = true;
  }

  updateAimGuide(origin, dir, power, curveAmt, color = 0x00e5ff, show = false) {
    if (!show || dir.lengthSq() < 0.001) {
      this.shotArc.material.opacity = 0;
      this.aimArrow.material.opacity = 0;
      return;
    }
    this.shotArc.material.color.setHex(color);
    this.shotArc.material.opacity = 0.65 + power * 0.25;
    const arr = this.shotArc.geometry.attributes.position.array;
    const speed = 22 + power * 24;
    const vy0 = 2.8 + power * 5.8;
    const d = dir.clone().normalize();
    const perp = new THREE.Vector3(-d.z, 0, d.x);
    for (let i = 0; i < 24; i++) {
      const t = (i / 23) * 0.85;
      const px = origin.x + d.x * speed * t + perp.x * curveAmt * t * t * 6;
      const py = Math.max(0.15, origin.y + vy0 * t - 0.5 * 14.5 * t * t);
      const pz = origin.z + d.z * speed * t + perp.z * curveAmt * t * t * 6;
      arr[i * 3] = px;
      arr[i * 3 + 1] = py;
      arr[i * 3 + 2] = pz;
    }
    this.shotArc.geometry.attributes.position.needsUpdate = true;

    this.aimArrow.material.color.setHex(color);
    this.aimArrow.material.opacity = 0.34;
    this.aimArrow.position.set(origin.x + d.x * 2.2, 0.08, origin.z + d.z * 2.2);
    this.aimArrow.rotation.z = -Math.atan2(d.x, d.z);
    this.aimArrow.scale.set(0.8 + power * 0.5, 0.8 + power * 0.8, 1);
  }

  update(dt) {
    // Animate sweeping anime kick slashes!
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      if (sl.life <= 0) {
        this.group.remove(sl.mesh);
        sl.mesh.material.dispose();
        sl.coreMat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const p = 1 - sl.life / sl.maxLife;
      sl.mesh.rotation.y += sl.spin * dt;
      sl.mesh.scale.setScalar(sl.baseScale * (1 + p * 0.92));
      sl.mesh.material.opacity = (1 - p) * 0.94;
      sl.coreMat.opacity = (1 - p) * 0.85;
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.group.remove(s.mesh);
        s.mesh.material.dispose();
        this.shards.splice(i, 1);
        continue;
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.y -= 5.0 * dt;
      s.vel.multiplyScalar(Math.pow(0.45, dt));
      s.mesh.rotation.x += s.rot.x * dt;
      s.mesh.rotation.y += s.rot.y * dt;
      s.mesh.rotation.z += s.rot.z * dt;
      s.mesh.material.opacity = Math.min(0.8, (s.life / s.maxLife) * 1.2);
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.group.remove(sp.mesh);
        sp.mesh.material.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.vel.y -= 16 * dt;
      sp.mesh.material.opacity = (sp.life / sp.maxLife) * 0.9;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.group.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
      r.mesh.material.opacity = (1 - p) * 0.72;
    }

    this.lightningBolts.forEach((b) => {
      if (b.life > 0) {
        b.life -= dt;
        if (b.life <= 0) b.mat.opacity = 0;
      }
    });
  }
}
