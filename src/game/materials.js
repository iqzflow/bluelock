import * as THREE from 'three';

let cachedToonRamp = null;
let cachedSoftRamp = null;
let cachedPuzzleTex = null;

export function getToonRamp() {
  if (cachedToonRamp) return cachedToonRamp;
  const colors = new Uint8Array([
    82, 94, 130, 255,
    162, 178, 212, 255,
    244, 249, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonRamp = tex;
  return tex;
}

export function getSoftToonRamp() {
  if (cachedSoftRamp) return cachedSoftRamp;
  const colors = new Uint8Array([
    98, 112, 146, 255,
    152, 168, 200, 255,
    210, 224, 246, 255,
    252, 254, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedSoftRamp = tex;
  return tex;
}

export function makeToonMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: opts.soft ? getSoftToonRamp() : getToonRamp(),
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

export function addInkOutline(mesh, thickness = 1.055, color = 0x030712) {
  const outlineMat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

// Wrapped cylindrical jersey texture: front & back seamlessly contoured around torso!
export function createWrappedJerseyTexture(baseHex, trimHex, number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  const base = '#' + new THREE.Color(baseHex).getHexString();
  const trim = '#' + new THREE.Color(trimHex).getHexString();

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle futuristic diagonal weave across whole kit
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 4;
  for (let i = -256; i < 768; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 180, 256);
    ctx.stroke();
  }

  // Side neon panel stripes (at u=0.0, 0.5, 1.0)
  ctx.fillStyle = trim;
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(249, 0, 14, 256);
  ctx.fillRect(498, 0, 14, 256);

  // Bottom hem neon stripe
  ctx.fillRect(0, 238, 512, 14);

  // FRONT (centered around x=128) & BACK (centered around x=384)
  [128, 384].forEach((cx, isBack) => {
    // Sleek Blue Lock V-chevron shoulder harness
    ctx.strokeStyle = trim;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 76, 22);
    ctx.lineTo(cx, 78);
    ctx.lineTo(cx + 76, 22);
    ctx.stroke();

    if (!isBack) {
      // Geometric chest crest
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.moveTo(cx, 92);
      ctx.lineTo(cx + 15, 102);
      ctx.lineTo(cx + 12, 122);
      ctx.lineTo(cx, 130);
      ctx.lineTo(cx - 12, 122);
      ctx.lineTo(cx - 15, 102);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8fcff';
      ctx.font = 'bold 58px Teko, Impact, Arial Narrow, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(number), cx, 178);
    } else {
      ctx.fillStyle = '#f8fcff';
      ctx.font = 'bold 116px Teko, Impact, Arial Narrow, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = trim;
      ctx.shadowBlur = 10;
      ctx.fillText(String(number), cx, 148);
      ctx.shadowBlur = 0;
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// High-resolution crisp Anime Face CanvasTexture wrapped cleanly on sphere front!
export function createAnimeFaceTexture(skinHex, eyeHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const skin = '#' + new THREE.Color(skinHex).getHexString();
  const eyeCol = '#' + new THREE.Color(eyeHex).getHexString();

  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cel cheek shadow contour
  const blush = ctx.createRadialGradient(256, 290, 40, 256, 290, 170);
  blush.addColorStop(0, 'rgba(255,190,170,0.0)');
  blush.addColorStop(1, 'rgba(120,75,65,0.2)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, 512, 512);

  // Sphere UV places front face around (u = 0.25 -> x = 128) OR (u = 0.5 -> x = 256 when rotated -PI/2)
  const cx = 256;
  const cy = 266;

  // Draw sharp intense anime eyes!
  [-1, 1].forEach((side) => {
    const ex = cx + side * 44;
    const ey = cy;

    // Upper thick anime lash line
    ctx.strokeStyle = '#070c1a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(ex - side * 26, ey - 8);
    ctx.quadraticCurveTo(ex, ey - 20, ex + side * 24, ey - 6);
    ctx.stroke();

    // Eye white sclera
    ctx.fillStyle = '#090e1c';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 2, 22, 16, side * -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Blue Lock Ego Iris Ring!
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 5;
    ctx.shadowColor = eyeCol;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(ex, ey + 2, 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = eyeCol;
    ctx.beginPath();
    ctx.arc(ex, ey + 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Specular anime white eye glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 6, ey - 3, 4, 0, Math.PI * 2);
    ctx.fill();

    // Fierce slanted anime eyebrows
    ctx.strokeStyle = '#090e1a';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(ex - side * 28, ey - 24);
    ctx.lineTo(ex + side * 24, ey - 32);
    ctx.stroke();
  });

  // Crisp anime nose tick & determined smirk
  ctx.strokeStyle = 'rgba(70,40,35,0.68)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 16);
  ctx.lineTo(cx - 5, cy + 40);
  ctx.lineTo(cx + 4, cy + 44);
  ctx.stroke();

  ctx.strokeStyle = '#2d1414';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy + 68);
  ctx.quadraticCurveTo(cx + 4, cy + 74, cx + 24, cy + 62);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Smooth anti-aliased glowing holographic Blue Lock puzzle piece sprite texture!
export function getPuzzleSpriteTexture() {
  if (cachedPuzzleTex) return cachedPuzzleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.save();
  ctx.translate(128, 128);
  ctx.scale(1.65, 1.65);

  const drawPath = () => {
    ctx.beginPath();
    ctx.moveTo(-42, -34);
    ctx.lineTo(-14, -34);
    ctx.bezierCurveTo(-18, -56, 18, -56, 14, -34);
    ctx.lineTo(42, -34);
    ctx.lineTo(42, -12);
    ctx.bezierCurveTo(64, -16, 64, 16, 42, 12);
    ctx.lineTo(42, 34);
    ctx.lineTo(-42, 34);
    ctx.lineTo(-42, 12);
    ctx.bezierCurveTo(-24, 16, -24, -16, -42, -12);
    ctx.closePath();
  };

  drawPath();
  const grad = ctx.createLinearGradient(-44, -44, 44, 44);
  grad.addColorStop(0, 'rgba(220,252,255,0.92)');
  grad.addColorStop(0.5, 'rgba(0,229,255,0.58)');
  grad.addColorStop(1, 'rgba(0,115,255,0.34)');
  ctx.fillStyle = grad;
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 18;
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPuzzleTex = tex;
  return tex;
}

export function createPitchLinesTexture(width = 1024, height = 640) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const stripes = 14;
  const sw = width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(6, 52, 48, 0.34)' : 'rgba(20, 98, 76, 0.14)';
    ctx.fillRect(i * sw, 0, sw, height);
  }

  ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
  ctx.lineWidth = 2;
  const drawHex = (cx, cy, r) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k - Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };
  drawHex(width / 2, height / 2, 118);
  drawHex(width / 2, height / 2, 62);

  const padX = 28;
  const padY = 24;
  const fw = width - padX * 2;
  const fh = height - padY * 2;

  ctx.strokeStyle = '#dffaff';
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 5;

  ctx.strokeRect(padX, padY, fw, fh);
  ctx.beginPath();
  ctx.moveTo(width / 2, padY);
  ctx.lineTo(width / 2, height - padY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#00e5ff';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  const penW = fw * 0.173;
  const penH = fh * 0.52;
  const penY = (height - penH) / 2;
  ctx.strokeRect(padX, penY, penW, penH);
  ctx.strokeRect(width - padX - penW, penY, penW, penH);

  const gW = fw * 0.068;
  const gH = fh * 0.28;
  const gY = (height - gH) / 2;
  ctx.strokeRect(padX, gY, gW, gH);
  ctx.strokeRect(width - padX - gW, gY, gW, gH);

  const pSpot = fw * 0.12;
  ctx.beginPath(); ctx.arc(padX + pSpot, height / 2, 72, -0.78, 0.78); ctx.stroke();
  ctx.beginPath(); ctx.arc(width - padX - pSpot, height / 2, 72, Math.PI - 0.78, Math.PI + 0.78); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(padX + pSpot, height / 2, 5, 0, Math.PI * 2);
  ctx.arc(width - padX - pSpot, height / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  const cr = 22;
  ctx.beginPath(); ctx.arc(padX, padY, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(width - padX, padY, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(width - padX, height - padY, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(padX, height - padY, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createLedBoardTexture(primary = '#00e5ff', secondary = '#0a58ff') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#02081a';
  ctx.fillRect(0, 0, 1024, 96);

  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? primary : secondary;
    ctx.globalAlpha = i % 2 === 0 ? 0.88 : 0.45;
    ctx.beginPath();
    ctx.moveTo(i * 64 + 16, 12);
    ctx.lineTo(i * 64 + 54, 12);
    ctx.lineTo(i * 64 + 38, 84);
    ctx.lineTo(i * 64, 84);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f8fcff';
  ctx.font = 'bold 46px Teko, Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EGO XI   ///   NEO STRIKER ARENA   ///   DEVOUR THE PITCH   ///   EGO XI', 512, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
