import * as THREE from 'three';

export interface Level10SharedMats {
  rock: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  leafGreen: THREE.MeshStandardMaterial;
  sakura: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  crystal: THREE.MeshPhysicalMaterial;
  marble: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  crimson: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
}

export interface Level10AnimRefs {
  heartCore?: THREE.Object3D;
  loveTreeGroup?: THREE.Group;
  satelliteRocks: THREE.Mesh[];
  lanterns: THREE.Mesh[];
  waterfallStreams: THREE.Mesh[];
  monolithGroup?: THREE.Group;
  astrolabeGroup?: THREE.Group;
  ringHalo?: THREE.Mesh;
  petGroup?: THREE.Group;
  petBaseRadius: number;
  level10Updater?: (t: number, dt: number) => void;
  disposables?: Array<{ dispose: () => void }>;
}

export interface Level10BuildParams {
  mats: Level10SharedMats;
  anim: Level10AnimRefs;
  treeLv: number;
  treeUnlocked: boolean;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  buildLoveTree: (treeLevel: number, isBlossomStage: boolean, unlocked: boolean, mats: Level10SharedMats) => THREE.Group;
}

// ─── Procedural Canvas Textures (Zero-404, cached per mount & cleanly disposed) ───

function createRoyalMarbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#fcfbff');
  grad.addColorStop(0.5, '#f5effa');
  grad.addColorStop(1, '#ede5f7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rose-gold and lavender marble veining
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(216, 180, 254, 0.24)' : 'rgba(251, 191, 36, 0.16)';
    ctx.beginPath();
    let x = (i * 37) % 256;
    let y = 0;
    ctx.moveTo(x, y);
    for (let s = 1; s <= 8; s++) {
      y = s * 32;
      x += Math.sin(s * 1.1 + i) * 18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createWaterfallFlowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 256, 0);
  bg.addColorStop(0, '#38bdf8');
  bg.addColorStop(0.25, '#7dd3fc');
  bg.addColorStop(0.5, '#e0f2fe');
  bg.addColorStop(0.75, '#7dd3fc');
  bg.addColorStop(1, '#38bdf8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Vertical foam & shimmer streaks
  for (let i = 0; i < 42; i++) {
    const x = (i * 19) % 256;
    const y = (i * 43) % 256;
    const h = 38 + (i % 5) * 24;
    const w = 3 + (i % 3) * 2;
    const streak = ctx.createLinearGradient(x, y, x, y + h);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.45, 'rgba(255,255,255,0.82)');
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(x, y, w, h);
    if (y + h > 256) {
      ctx.fillRect(x, y - 256, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createPinkCarpetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#9d174d');
  grad.addColorStop(0.12, '#ec4899');
  grad.addColorStop(0.5, '#f472b6');
  grad.addColorStop(0.88, '#ec4899');
  grad.addColorStop(1, '#9d174d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Gold embroidered border runner
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(10, 0, 8, 512);
  ctx.fillRect(238, 0, 8, 512);
  ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.fillRect(24, 0, 3, 512);
  ctx.fillRect(229, 0, 3, 512);

  // Center luminous filigree diamonds
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(128, y - 16);
    ctx.lineTo(148, y);
    ctx.lineTo(128, y + 16);
    ctx.lineTo(108, y);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createCrystalWindowTexture(isPurpleVariant: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (isPurpleVariant) {
    grad.addColorStop(0, '#f5d0fe');
    grad.addColorStop(0.45, '#c084fc');
    grad.addColorStop(1, '#7e22ce');
  } else {
    grad.addColorStop(0, '#fce7f3');
    grad.addColorStop(0.45, '#f472b6');
    grad.addColorStop(1, '#a21caf');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Crystal facets & golden tracery lines
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 248);
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.lineTo(64, 248);
  ctx.moveTo(8, 86);
  ctx.lineTo(120, 86);
  ctx.moveTo(8, 168);
  ctx.lineTo(120, 168);
  ctx.moveTo(12, 86);
  ctx.lineTo(64, 18);
  ctx.lineTo(116, 86);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,230,248,0.8)');
  grad.addColorStop(0.7, 'rgba(244,114,182,0.25)');
  grad.addColorStop(1, 'rgba(244,114,182,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ─── Sculpted Geometry Helpers ───

function createOnionDomeGeometry(radius: number, height: number, radialSegments = 22): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 0.96, 0),
    new THREE.Vector2(radius * 1.05, height * 0.14),
    new THREE.Vector2(radius * 1.04, height * 0.34),
    new THREE.Vector2(radius * 0.88, height * 0.56),
    new THREE.Vector2(radius * 0.58, height * 0.76),
    new THREE.Vector2(radius * 0.24, height * 0.91),
    new THREE.Vector2(radius * 0.08, height * 0.98),
    new THREE.Vector2(0.0, height),
  ];
  return new THREE.LatheGeometry(pts, radialSegments);
}

function createHeartArchFrameGeometry(outerScale: number, thickness: number, depth: number): THREE.ExtrudeGeometry {
  const makeHeartPath = (s: number): THREE.Path => {
    const p = new THREE.Path();
    p.moveTo(0, -0.78 * s);
    p.bezierCurveTo(0.82 * s, -0.22 * s, 1.04 * s, 0.52 * s, 0.48 * s, 0.74 * s);
    p.bezierCurveTo(0.16 * s, 0.86 * s, 0.03 * s, 0.56 * s, 0, 0.42 * s);
    p.bezierCurveTo(-0.03 * s, 0.56 * s, -0.16 * s, 0.86 * s, -0.48 * s, 0.74 * s);
    p.bezierCurveTo(-1.04 * s, 0.52 * s, -0.82 * s, -0.22 * s, 0, -0.78 * s);
    return p;
  };
  const outer = new THREE.Shape(makeHeartPath(outerScale).getPoints(36));
  const inner = makeHeartPath(outerScale - thickness);
  outer.holes.push(inner);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createSolidHeartGeometry(scale = 1, depth = 0.08): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42 * scale);
  s.bezierCurveTo(0.5 * sgnScale(scale), -0.1 * scale, 0.62 * scale, 0.36 * scale, 0.28 * scale, 0.46 * scale);
  s.bezierCurveTo(0.09 * scale, 0.52 * scale, 0, 0.32 * scale, 0, 0.24 * scale);
  s.bezierCurveTo(0, 0.32 * scale, -0.09 * scale, 0.52 * scale, -0.28 * scale, 0.46 * scale);
  s.bezierCurveTo(-0.62 * scale, 0.36 * scale, -0.5 * scale, -0.1 * scale, 0, -0.42 * scale);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function sgnScale(v: number): number {
  return v;
}

function createCrescentMoonGeometry(): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  outer.absarc(0, 0, 0.72, -Math.PI * 0.42, Math.PI * 0.85, false);
  outer.absarc(0.28, 0.16, 0.54, Math.PI * 0.82, -Math.PI * 0.38, true);
  outer.closePath();

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

function createRoyalArchWindowGroup(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.72, 0.05), glassMat);
  pane.position.y = height * 0.36;
  const archTop = new THREE.Mesh(
    new THREE.CylinderGeometry(width * 0.5, width * 0.5, 0.05, 14, 1, false, 0, Math.PI),
    glassMat
  );
  archTop.rotation.z = Math.PI / 2;
  archTop.rotation.y = Math.PI / 2;
  archTop.position.y = height * 0.72;

  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.09, 0.06, 0.1), frameMat);
  sill.position.y = 0.02;
  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, height * 0.74, 8), frameMat);
  pillarL.position.set(-width * 0.52, height * 0.37, 0.02);
  const pillarR = pillarL.clone();
  pillarR.position.x = width * 0.52;
  const archRim = new THREE.Mesh(new THREE.TorusGeometry(width * 0.52, 0.028, 8, 16, Math.PI), frameMat);
  archRim.position.set(0, height * 0.72, 0.02);

  g.add(pane, archTop, sill, pillarL, pillarR, archRim);
  return g;
}

function createGoldenPillar(height: number, radius: number, marbleMat: THREE.Material, goldMat: THREE.Material): THREE.Group {
  const p = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(radius * 3.1, height * 0.08, radius * 3.1), marbleMat);
  plinth.position.y = height * 0.04;
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.25, radius * 0.25, 6, 14), goldMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = height * 0.09;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 1.05, height * 0.78, 12), marbleMat);
  shaft.position.y = height * 0.5;
  shaft.castShadow = true;

  const goldBandMid = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, radius * 0.16, 6, 14), goldMat);
  goldBandMid.rotation.x = Math.PI / 2;
  goldBandMid.position.y = height * 0.5;

  const capital = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.48, radius * 0.95, height * 0.13, 12), goldMat);
  capital.position.y = height * 0.935;

  p.add(plinth, baseRing, shaft, goldBandMid, capital);
  return p;
}

function createCoupleSilhouetteGroup(goldMat: THREE.Material, heartGlowMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  const silMat = new THREE.MeshStandardMaterial({
    color: 0x160c28,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.32,
    roughness: 0.38,
    metalness: 0.25,
  });

  // Left figure (groom / prince silhouette)
  const left = new THREE.Group();
  const lCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.135, 0.38, 10), silMat);
  lCoat.position.y = 0.19;
  const lChest = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.22, 10), silMat);
  lChest.position.y = 0.44;
  const lHead = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), silMat);
  lHead.position.y = 0.62;
  const lCrown = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 14), goldMat);
  lCrown.rotation.x = Math.PI / 2;
  lCrown.position.y = 0.72;
  const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.16, 4, 6), silMat);
  lArm.position.set(0.11, 0.4, 0.03);
  lArm.rotation.z = -0.68;
  left.add(lCoat, lChest, lHead, lCrown, lArm);
  left.position.set(-0.145, 0, 0);
  left.rotation.y = 0.25;

  // Right figure (bride / princess silhouette with flowing gown)
  const right = new THREE.Group();
  const rGown = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.44, 12), silMat);
  rGown.position.y = 0.22;
  const rTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.2, 10), silMat);
  rTorso.position.y = 0.44;
  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 12), silMat);
  rHead.position.y = 0.6;
  const rTiara = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.011, 6, 14), goldMat);
  rTiara.rotation.x = Math.PI / 2;
  rTiara.position.y = 0.695;
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.15, 4, 6), silMat);
  rArm.position.set(-0.105, 0.4, 0.03);
  rArm.rotation.z = 0.72;
  right.add(rGown, rTorso, rHead, rTiara, rArm);
  right.position.set(0.145, 0, 0);
  right.rotation.y = -0.25;

  // Glowing golden-pink hand-in-hand spark between them
  const handSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), heartGlowMat);
  handSpark.position.set(0, 0.36, 0.05);

  // Subtle romantic rose-gold halo rim behind couple inside doorway
  const auraDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraDisc.position.set(0, 0.42, -0.1);

  g.add(auraDisc, left, right, handSpark);
  return g;
}

// ─── Main Level 10 Celestial Couple Palace Builder ───

export function buildLevel10CelestialCouplePalace(params: Level10BuildParams): THREE.Group {
  const { mats, anim, treeLv, treeUnlocked, isSoftwareGl, maxAnisotropy, buildLoveTree } = params;
  const root = new THREE.Group();
  anim.disposables = anim.disposables ?? [];

  // 1. Procedural Textures & Rich Palace Materials
  const marbleTex = createRoyalMarbleTexture(maxAnisotropy);
  const waterfallTex = createWaterfallFlowTexture(maxAnisotropy);
  const carpetTex = createPinkCarpetTexture(maxAnisotropy);
  const winPinkTex = createCrystalWindowTexture(false);
  const winPurpleTex = createCrystalWindowTexture(true);
  const glowSpriteTex = createSoftGlowSpriteTexture();
  anim.disposables.push(marbleTex, waterfallTex, carpetTex, winPinkTex, winPurpleTex, glowSpriteTex);

  const royalMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xfbf9ff,
    map: marbleTex,
    roughness: 0.24,
    metalness: 0.12,
  });

  const royalGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0x92400e,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });

  const cliffRockMat = new THREE.MeshStandardMaterial({
    color: 0x4b3d68,
    roughness: 0.88,
    metalness: 0.1,
    flatShading: true,
  });

  const meadowMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d6e,
    roughness: 0.72,
    metalness: 0.05,
  });

  const flowerPatchMat = new THREE.MeshStandardMaterial({
    color: 0xdb2777,
    emissive: 0x9d174d,
    emissiveIntensity: 0.22,
    roughness: 0.55,
  });

  const pinkGlassMat = new THREE.MeshStandardMaterial({
    color: 0xf9a8d4,
    map: winPinkTex,
    emissive: 0xec4899,
    emissiveMap: winPinkTex,
    emissiveIntensity: 1.05,
    roughness: 0.18,
    metalness: 0.2,
  });

  const purpleGlassMat = new THREE.MeshStandardMaterial({
    color: 0xd8b4fe,
    map: winPurpleTex,
    emissive: 0xa855f7,
    emissiveMap: winPurpleTex,
    emissiveIntensity: 1.0,
    roughness: 0.18,
    metalness: 0.22,
  });

  const carpetMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    map: carpetTex,
    emissive: 0xdb2777,
    emissiveIntensity: 0.36,
    roughness: 0.45,
    metalness: 0.12,
  });

  const heartNeonMat = new THREE.MeshStandardMaterial({
    color: 0xf9a8d4,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.15,
    roughness: 0.16,
    metalness: 0.25,
  });

  const waterfallMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    map: waterfallTex,
    emissive: 0x38bdf8,
    emissiveMap: waterfallTex,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });

  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf3e8ff,
    emissive: 0x6b21a8,
    emissiveIntensity: 0.22,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.84,
  });

  const moonMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.15,
    fog: false,
  });

  // 2. Sculpted Multi-Tiered Floating Island (Detailed from ALL 360° + Underside)
  const islandRadius = 4.1;
  const islandGroup = new THREE.Group();

  // Craggy layered island underside (central spire + surrounding crag buttresses)
  const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(islandRadius * 0.88, 3.8, 10), cliffRockMat);
  mainSpire.position.y = -2.05;
  mainSpire.rotation.x = Math.PI;
  islandGroup.add(mainSpire);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const dist = islandRadius * (0.58 + (i % 2) * 0.16);
    const cragH = 1.65 + (i % 3) * 0.55;
    const crag = new THREE.Mesh(new THREE.ConeGeometry(0.92 + (i % 2) * 0.28, cragH, 7), cliffRockMat);
    crag.position.set(Math.cos(a) * dist, -0.82 - (i % 2) * 0.25, Math.sin(a) * dist);
    crag.rotation.x = Math.PI;
    crag.rotation.z = Math.sin(a) * 0.08;
    islandGroup.add(crag);
  }

  // Embedded glowing amethyst/pink crystal veins beneath cliff
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), i % 2 === 0 ? pinkGlassMat : purpleGlassMat);
    shard.scale.set(0.55, 1.9, 0.55);
    shard.position.set(Math.cos(a) * 2.15, -1.55 - (i % 2) * 0.35, Math.sin(a) * 2.15);
    shard.rotation.set(Math.sin(a) * 0.35, a, Math.cos(a) * 0.35);
    islandGroup.add(shard);
  }

  // Cliff ledge + grassy meadow base + golden rim trim
  const upperCliff = new THREE.Mesh(new THREE.CylinderGeometry(islandRadius, islandRadius * 0.88, 0.72, 24), cliffRockMat);
  upperCliff.position.y = -0.34;
  islandGroup.add(upperCliff);

  const groundY = 0.28;
  const meadowTop = new THREE.Mesh(new THREE.CylinderGeometry(islandRadius, islandRadius * 0.98, 0.32, 32), meadowMat);
  meadowTop.position.y = 0.12;
  meadowTop.receiveShadow = true;
  islandGroup.add(meadowTop);

  // Subtle gold courtyard edge molding around island top
  const islandGoldRim = new THREE.Mesh(new THREE.TorusGeometry(islandRadius - 0.04, 0.055, 8, 48), royalGoldMat);
  islandGoldRim.rotation.x = Math.PI / 2;
  islandGoldRim.position.y = groundY - 0.02;
  islandGroup.add(islandGoldRim);

  // Elevated Royal White Marble Terrace (rear & central platform for palace)
  const terraceY = 0.68;
  const terraceBase = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.05, 0.42, 24), royalMarbleMat);
  terraceBase.position.set(0, groundY + 0.2, -0.45);
  terraceBase.receiveShadow = true;
  islandGroup.add(terraceBase);

  const terraceGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(2.86, 0.05, 8, 40), royalGoldMat);
  terraceGoldTrim.rotation.x = Math.PI / 2;
  terraceGoldTrim.position.set(0, terraceY, -0.45);
  islandGroup.add(terraceGoldTrim);

  // Palace Upper Plinth
  const palaceBaseY = 0.88;
  const palacePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.58, 0.24, 16), royalMarbleMat);
  palacePlinth.position.set(0, terraceY + 0.1, -0.58);
  palacePlinth.receiveShadow = true;
  islandGroup.add(palacePlinth);

  // Perimeter Golden Balustrade Posts around Rear & Side Terrace (InstancedMesh!)
  const postGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.28, 6);
  const balusterCount = 26;
  const balusters = new THREE.InstancedMesh(postGeo, royalGoldMat, balusterCount);
  const dummy = new THREE.Object3D();
  let bIdx = 0;
  for (let i = 0; i < balusterCount; i++) {
    const angle = Math.PI * 0.24 + (i / (balusterCount - 1)) * (Math.PI * 1.52);
    // Skip front staircase gap (around +Z = Math.PI/2)
    dummy.position.set(Math.cos(angle) * 2.75, terraceY + 0.14, -0.45 - Math.sin(angle) * 2.75);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    balusters.setMatrixAt(bIdx++, dummy.matrix);
  }
  balusters.instanceMatrix.needsUpdate = true;
  balusters.computeBoundingSphere();
  islandGroup.add(balusters);

  root.add(islandGroup);

  // 3. ROYAL WHITE MARBLE & GOLD CELESTIAL PALACE (Complete 360° Architecture)
  const palace = new THREE.Group();
  palace.position.set(0, palaceBaseY, -0.58);

  // 3A. Main Grand Central Rotunda & Facade Walls (Octagonal Core + Cross Wings)
  const mainHall = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, 1.52, 8), royalMarbleMat);
  mainHall.position.y = 0.76;
  mainHall.castShadow = true;
  mainHall.receiveShadow = true;
  palace.add(mainHall);

  // Golden cornice belt between tiers
  const lowerBelt = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.055, 8, 24), royalGoldMat);
  lowerBelt.rotation.x = Math.PI / 2;
  lowerBelt.position.y = 1.52;
  palace.add(lowerBelt);

  // Second Clerestory Drum beneath Central Golden Dome
  const upperDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.14, 0.82, 16), royalMarbleMat);
  upperDrum.position.y = 1.92;
  upperDrum.castShadow = true;
  palace.add(upperDrum);

  const drumCrownRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.06, 8, 32), royalGoldMat);
  drumCrownRing.rotation.x = Math.PI / 2;
  drumCrownRing.position.y = 2.34;
  palace.add(drumCrownRing);

  // 8 Pink & Purple Glowing Crystal Clerestory Windows all 360° around the upper drum!
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const win = createRoyalArchWindowGroup(
      0.34,
      0.48,
      royalGoldMat,
      i % 2 === 0 ? pinkGlassMat : purpleGlassMat
    );
    win.position.set(Math.sin(a) * 1.1, 1.66, Math.cos(a) * 1.1);
    win.rotation.y = a;
    palace.add(win);
  }

  // 3B. Large Central Golden Dome + Ribbed Crown + Floating Celestial Halo
  const centralDome = new THREE.Mesh(createOnionDomeGeometry(1.16, 1.38, 24), royalGoldMat);
  centralDome.position.y = 2.34;
  centralDome.castShadow = true;
  palace.add(centralDome);

  // Crystal lotus finial atop central dome
  const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.2, 12), royalGoldMat);
  finialBase.position.y = 3.72;
  const finialSpire = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 8), royalGoldMat);
  finialSpire.position.y = 4.14;
  const finialCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), pinkGlassMat);
  finialCrystal.position.y = 4.56;
  palace.add(finialBase, finialSpire, finialCrystal);

  // Floating golden astral halo above central spire
  const celestialHalo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 8, 32), royalGoldMat);
  celestialHalo.position.y = 4.45;
  celestialHalo.rotation.x = Math.PI * 0.44;
  palace.add(celestialHalo);

  // 3C. Front, Rear, Left & Right Royal Portico Wings (makes Back & Side views rich!)
  const wingDirs: Array<{ angle: number; isFront?: boolean; isRear?: boolean }> = [
    { angle: 0, isFront: true },
    { angle: Math.PI, isRear: true },
    { angle: Math.PI / 2 },
    { angle: -Math.PI / 2 },
  ];

  wingDirs.forEach(({ angle, isFront, isRear }) => {
    const wing = new THREE.Group();
    wing.rotation.y = angle;

    // Wing body
    const wingBlock = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.24, 0.92), royalMarbleMat);
    wingBlock.position.set(0, 0.62, 1.44);
    wingBlock.castShadow = true;
    wingBlock.receiveShadow = true;
    wing.add(wingBlock);

    // Decorative overhanging balcony on upper wing
    const balconyFloor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.44), royalMarbleMat);
    balconyFloor.position.set(0, 1.24, 1.88);
    const balconyGoldRail = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 0.04), royalGoldMat);
    balconyGoldRail.position.set(0, 1.36, 2.08);
    const balconyHeart = new THREE.Mesh(createSolidHeartGeometry(0.24, 0.04), heartNeonMat);
    balconyHeart.position.set(0, 1.38, 2.11);
    wing.add(balconyFloor, balconyGoldRail, balconyHeart);

    // Golden Roof Trim & Smaller Golden Wing Dome
    const wingCornice = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.02), royalGoldMat);
    wingCornice.position.set(0, 1.28, 1.44);
    const wingDome = new THREE.Mesh(createOnionDomeGeometry(0.52, 0.68, 18), royalGoldMat);
    wingDome.position.set(0, 1.32, 1.44);
    const wingSpire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), royalGoldMat);
    wingSpire.position.set(0, 2.14, 1.44);
    wing.add(wingCornice, wingDome, wingSpire);

    // Twin Golden Pillars flanking every wing facade
    const pL = createGoldenPillar(1.22, 0.075, royalMarbleMat, royalGoldMat);
    pL.position.set(-0.56, 0, 1.94);
    const pR = createGoldenPillar(1.22, 0.075, royalMarbleMat, royalGoldMat);
    pR.position.set(0.56, 0, 1.94);
    wing.add(pL, pR);

    if (isFront) {
      // Grand Glowing Heart Arch Entrance + Couple Silhouette
      const portalBacking = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 1.06, 0.12),
        new THREE.MeshStandardMaterial({
          color: 0x3b0764,
          emissive: 0xdb2777,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        })
      );
      portalBacking.position.set(0, 0.53, 1.88);
      wing.add(portalBacking);

      const heartArch = new THREE.Mesh(createHeartArchFrameGeometry(0.74, 0.14, 0.12), heartNeonMat);
      heartArch.position.set(0, 0.62, 1.95);
      wing.add(heartArch);

      const goldArchOuter = new THREE.Mesh(createHeartArchFrameGeometry(0.8, 0.045, 0.1), royalGoldMat);
      goldArchOuter.position.set(0, 0.62, 1.97);
      wing.add(goldArchOuter);

      // Romantic Couple Silhouette inside the Glowing Heart Entrance
      const couple = createCoupleSilhouetteGroup(royalGoldMat, heartNeonMat);
      couple.position.set(0, 0.02, 2.02);
      wing.add(couple);
    } else {
      // Side & Rear Royal Arched Crystal Windows + Gold Archway
      const centerWin = createRoyalArchWindowGroup(
        isRear ? 0.52 : 0.44,
        0.84,
        royalGoldMat,
        isRear ? pinkGlassMat : purpleGlassMat
      );
      centerWin.position.set(0, 0.16, 1.91);
      wing.add(centerWin);

      // Decorative heart crest above side & rear arches
      const crestHeart = new THREE.Mesh(createSolidHeartGeometry(0.28, 0.05), heartNeonMat);
      crestHeart.position.set(0, 1.56, 1.92);
      wing.add(crestHeart);
    }

    palace.add(wing);
  });

  // 3D. 4 Tall Diagonal Corner Turret Towers with Smaller Golden Domes & Glowing Windows
  const cornerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  cornerAngles.forEach((a, idx) => {
    const r = 1.92;
    const tx = Math.sin(a) * r;
    const tz = Math.cos(a) * r;
    const turret = new THREE.Group();
    turret.position.set(tx, 0, tz);

    const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.22, 12), royalMarbleMat);
    towerBase.position.y = 0.11;
    const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 1.62, 12), royalMarbleMat);
    towerShaft.position.y = 1.02;
    towerShaft.castShadow = true;

    // Wrap-around golden tower balcony ring
    const balc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.12, 14), royalGoldMat);
    balc.position.y = 1.56;

    // Glowing crystal windows on 2 outward sides of each corner tower
    const wMat = idx % 2 === 0 ? pinkGlassMat : purpleGlassMat;
    const win1 = createRoyalArchWindowGroup(0.2, 0.38, royalGoldMat, wMat);
    win1.position.set(Math.sin(a) * 0.31, 0.85, Math.cos(a) * 0.31);
    win1.rotation.y = a;

    const dome = new THREE.Mesh(createOnionDomeGeometry(0.38, 0.56, 16), royalGoldMat);
    dome.position.y = 1.84;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 6), royalGoldMat);
    spire.position.y = 2.5;

    turret.add(towerBase, towerShaft, balc, win1, dome, spire);
    palace.add(turret);
  });

  // Floating Crystal Heart Crown hovering gently above Palace Roof
  const crownHeart = new THREE.Mesh(createSolidHeartGeometry(0.55, 0.12), heartNeonMat);
  crownHeart.position.set(0, 4.95, 0);
  anim.heartCore = crownHeart;
  palace.add(crownHeart);

  root.add(palace);

  // 4. GRAND CENTRAL STAIRCASE + GLOWING PINK CARPET
  const stairsGroup = new THREE.Group();
  const stepCount = 8;
  const startZ = 1.48; // meets front palace terrace
  const endZ = 3.55; // lands on courtyard front lawn
  for (let i = 0; i < stepCount; i++) {
    const frac = i / (stepCount - 1);
    const stepY = palaceBaseY - frac * (palaceBaseY - groundY);
    const stepZ = THREE.MathUtils.lerp(startZ, endZ, frac);
    const stepW = 1.15 + frac * 0.42;

    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.11, 0.32), royalMarbleMat);
    step.position.set(0, stepY - 0.04, stepZ);
    step.receiveShadow = true;
    stairsGroup.add(step);

    // Pink Glowing Carpet strip flowing down every step
    const carpetStep = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.032, 0.335), carpetMat);
    carpetStep.position.set(0, stepY + 0.024, stepZ + 0.005);
    stairsGroup.add(carpetStep);
  }

  // Lower Courtyard Pink Glowing Carpet Runner leading to front garden edge
  const lawnCarpet = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.028, 0.72), carpetMat);
  lawnCarpet.position.set(0, groundY + 0.018, 3.74);
  stairsGroup.add(lawnCarpet);

  // Diagonal Golden Stair Balustrades & Glowing Crystal Lanterns at Base
  [-1, 1].forEach((side) => {
    const railCurve = new THREE.LineCurve3(
      new THREE.Vector3(side * 0.66, palaceBaseY + 0.24, startZ + 0.05),
      new THREE.Vector3(side * 0.86, groundY + 0.26, endZ)
    );
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 8, 0.042, 8, false), royalGoldMat);
    stairsGroup.add(rail);

    // Top & bottom lantern pedestals
    [
      [side * 0.66, palaceBaseY, startZ + 0.05],
      [side * 0.86, groundY, endZ + 0.02],
    ].forEach(([lx, ly, lz]) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.34, 8), royalMarbleMat);
      ped.position.set(lx, ly + 0.17, lz);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), pinkGlassMat);
      orb.position.set(lx, ly + 0.42, lz);
      anim.lanterns.push(orb);
      stairsGroup.add(ped, orb);
    });
  });

  root.add(stairsGroup);

  // 5. PINK FLOWER GARDENS & HEART-SHAPED DECORATIONS
  // Lush garden hedge beds left/right/rear
  const hedgeSpots: Array<[number, number, number]> = [
    [-1.95, 2.35, 0.56],
    [-2.55, 1.55, 0.52],
    [1.95, 2.35, 0.56],
    [2.55, 1.55, 0.52],
    [-3.1, -0.35, 0.5],
    [3.1, -0.35, 0.5],
    [-2.15, -2.55, 0.52],
    [2.15, -2.55, 0.52],
    [0, -3.28, 0.6],
  ];
  hedgeSpots.forEach(([hx, hz, hr]) => {
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(hr, 1), meadowMat);
    bush.scale.set(1.25, 0.55, 1.15);
    bush.position.set(hx, groundY + 0.12, hz);
    root.add(bush);
  });

  // Instanced Pink Blossom Flowers across all gardens (low draw call!)
  const flowerCount = 54;
  const flowerGeo = new THREE.DodecahedronGeometry(0.095, 0);
  const flowerInstances = new THREE.InstancedMesh(flowerGeo, flowerPatchMat, flowerCount);
  for (let i = 0; i < flowerCount; i++) {
    const cluster = hedgeSpots[i % hedgeSpots.length];
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 0.14 + (i % 4) * 0.11;
    dummy.position.set(
      cluster[0] + Math.cos(ang) * rad,
      groundY + 0.25 + (i % 3) * 0.05,
      cluster[1] + Math.sin(ang) * rad
    );
    const s = 0.8 + (i % 3) * 0.25;
    dummy.scale.set(s, s, s);
    dummy.rotation.set(ang, ang * 0.5, 0);
    dummy.updateMatrix();
    flowerInstances.setMatrixAt(i, dummy.matrix);
  }
  flowerInstances.instanceMatrix.needsUpdate = true;
  flowerInstances.computeBoundingSphere();
  root.add(flowerInstances);

  // Decorative Heart-Shaped Garden Arches & Glowing Heart Topiaries flanking courtyard
  const heartStandCoords: Array<[number, number, number]> = [
    [-1.65, 2.75, 0.35],
    [1.65, 2.75, -0.35],
    [-2.55, -1.95, 2.4],
    [2.55, -1.95, -2.4],
  ];
  heartStandCoords.forEach(([sx, sz, rotY]) => {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.22, 10), royalMarbleMat);
    plinth.position.y = 0.11;
    const arch = new THREE.Mesh(createHeartArchFrameGeometry(0.42, 0.08, 0.06), royalGoldMat);
    arch.position.y = 0.56;
    const innerHeart = new THREE.Mesh(createSolidHeartGeometry(0.24, 0.05), heartNeonMat);
    innerHeart.position.y = 0.56;
    g.add(plinth, arch, innerHeart);
    g.position.set(sx, groundY, sz);
    g.rotation.y = rotY;
    root.add(g);
  });

  // Couple Love Tree preserved seamlessly in left garden terrace (so Water Tree action animates!)
  const loveTree = buildLoveTree(Math.max(5, treeLv + 2), true, treeUnlocked, mats);
  loveTree.scale.setScalar(1.05);
  loveTree.position.set(-2.95, groundY + 0.04, 1.35);
  anim.loveTreeGroup = loveTree;
  root.add(loveTree);

  // 6. TWIN CONTINUOUS ANIMATED WATERFALLS (Left & Right Flanks of Floating Island)
  const splashClouds: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }> = [];
  [-1, 1].forEach((side) => {
    const wfGroup = new THREE.Group();
    const edgeX = side * (islandRadius - 0.16);
    const rotY = side > 0 ? Math.PI * 0.42 : -Math.PI * 0.42;

    // Carved marble & crystal upper spring pool feeding the waterfall
    const poolBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.68, 0.14, 16), royalMarbleMat);
    poolBasin.position.set(0, 0.03, -0.32);
    const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.06, 16), waterfallMat);
    poolWater.position.set(0, 0.09, -0.32);

    // Curved ribbon waterfall pouring over cliff edge
    const wfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, -0.1),
      new THREE.Vector3(0, -0.04, 0.25),
      new THREE.Vector3(0, -1.35, 0.42),
      new THREE.Vector3(0, -2.95, 0.56),
    ]);
    const ribbonGeo = new THREE.TubeGeometry(wfCurve, 18, 0.28, 8, false);
    ribbonGeo.scale(1.45, 1, 0.35);
    const streamMesh = new THREE.Mesh(ribbonGeo, waterfallMat);
    anim.waterfallStreams.push(streamMesh);

    // Secondary bright foam inner ribbon
    const foamMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.75, 0.08), waterfallMat);
    foamMesh.position.set(0, -1.45, 0.38);
    foamMesh.rotation.x = -0.08;

    // Rising mist puffs at bottom of waterfall
    for (let m = 0; m < 3; m++) {
      const mist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 + m * 0.08, 1), cloudMat);
      mist.scale.set(1.4, 0.65, 1.2);
      mist.position.set((m - 1) * 0.24, -2.85 + m * 0.12, 0.58);
      wfGroup.add(mist);
      splashClouds.push({ mesh: mist, baseX: (m - 1) * 0.24, baseY: -2.85 + m * 0.12, phase: m * 1.9 + side });
    }

    wfGroup.add(poolBasin, poolWater, streamMesh, foamMesh);
    wfGroup.position.set(edgeX, groundY, 0.55);
    wfGroup.rotation.y = rotY;
    root.add(wfGroup);
  });

  // 7. FLOATING SATELLITE ROCKS & DRIFTING MAGICAL CLOUDS
  const floatingRockOrbiters: Array<{
    group: THREE.Group;
    angle: number;
    radius: number;
    baseY: number;
    speed: number;
  }> = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.35;
    const rad = islandRadius + 1.15 + (i % 3) * 0.45;
    const by = -0.95 + (i % 3) * 0.65;
    const rockGrp = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 2) * 0.14, 0), cliffRockMat);
    const mossCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.1, 8), meadowMat);
    mossCap.position.y = 0.2;
    const miniCrystal = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.34, 5),
      i % 2 === 0 ? pinkGlassMat : purpleGlassMat
    );
    miniCrystal.position.set(0.04, 0.38, 0);
    rockGrp.add(rock, mossCap, miniCrystal);
    rockGrp.position.set(Math.cos(a) * rad, by, Math.sin(a) * rad);
    root.add(rockGrp);
    floatingRockOrbiters.push({
      group: rockGrp,
      angle: a,
      radius: rad,
      baseY: by,
      speed: 0.08 + (i % 3) * 0.025,
    });
  }

  // Soft 3D Magical Cloud Banks drifting gently around the floating island base & horizon
  const cloudBanks: Array<{ group: THREE.Group; angle: number; radius: number; baseY: number; speed: number }> = [];
  const cloudCount = isSoftwareGl ? 6 : 9;
  for (let i = 0; i < cloudCount; i++) {
    const cGrp = new THREE.Group();
    const puffOffsets: Array<[number, number, number, number]> = [
      [0, 0, 0, 0.56],
      [-0.46, -0.08, 0.1, 0.42],
      [0.48, -0.06, -0.08, 0.44],
      [0.12, 0.22, 0.04, 0.36],
    ];
    puffOffsets.forEach(([px, py, pz, pr]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 10, 8), cloudMat);
      puff.scale.set(1.35, 0.72, 1.1);
      puff.position.set(px, py, pz);
      cGrp.add(puff);
    });
    const angle = (i / cloudCount) * Math.PI * 2;
    const radius = 4.6 + (i % 3) * 1.15;
    const baseY = -1.6 + (i % 4) * 0.75;
    cGrp.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    cGrp.lookAt(0, baseY, 0);
    root.add(cGrp);
    cloudBanks.push({
      group: cGrp,
      angle,
      radius,
      baseY,
      speed: 0.045 + (i % 2) * 0.02,
    });
  }

  // 8. NIGHT SKY CRESCENT MOON, TWINKLING STARS & GENTLE MAGICAL PARTICLES
  // Glowing 3D Crescent Moon hanging majestically behind the palace in the night sky
  const moonGroup = new THREE.Group();
  const crescentMesh = new THREE.Mesh(createCrescentMoonGeometry(), moonMat);
  crescentMesh.scale.setScalar(1.35);
  const moonHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.32, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.position.set(-0.08, 0.02, -0.05);
  moonGroup.add(crescentMesh, moonHalo);
  moonGroup.position.set(2.35, 5.45, -5.2);
  moonGroup.lookAt(0, 2.0, 2.0);
  root.add(moonGroup);

  // Night Sky Star Dome (twinkling multi-hue stars surrounding 360°)
  const twinkleStarCount = isSoftwareGl ? 90 : 210;
  const starPositions = new Float32Array(twinkleStarCount * 3);
  const starColors = new Float32Array(twinkleStarCount * 3);
  const paletteChoices = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xfef08a),
    new THREE.Color(0xf9a8d4),
    new THREE.Color(0xd8b4fe),
  ];
  for (let i = 0; i < twinkleStarCount; i++) {
    const r = 9.5 + (i % 5) * 1.4;
    const phi = Math.acos(1 - 2 * ((i + 0.5) / twinkleStarCount) * 0.85);
    const theta = i * 2.39996;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r * 0.68 + 1.4;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    const col = paletteChoices[i % paletteChoices.length];
    starColors[i * 3] = col.r;
    starColors[i * 3 + 1] = col.g;
    starColors[i * 3 + 2] = col.b;
  }
  const skyStarsGeo = new THREE.BufferGeometry();
  skyStarsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  skyStarsGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const skyStarsMat = new THREE.PointsMaterial({
    size: 0.24,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const skyStars = new THREE.Points(skyStarsGeo, skyStarsMat);
  root.add(skyStars);

  // Rising Magical Fireflies / Petals drifting around Palace & Gardens
  const magicCount = isSoftwareGl ? 32 : 70;
  const magicPositions = new Float32Array(magicCount * 3);
  const magicBaseAngles = new Float32Array(magicCount);
  const magicRadii = new Float32Array(magicCount);
  const magicSpeeds = new Float32Array(magicCount);
  for (let i = 0; i < magicCount; i++) {
    magicBaseAngles[i] = (i / magicCount) * Math.PI * 2;
    magicRadii[i] = 1.15 + (i % 7) * 0.44;
    magicSpeeds[i] = 0.22 + (i % 5) * 0.08;
    magicPositions[i * 3] = Math.cos(magicBaseAngles[i]) * magicRadii[i];
    magicPositions[i * 3 + 1] = 0.6 + ((i * 0.37) % 4.5);
    magicPositions[i * 3 + 2] = Math.sin(magicBaseAngles[i]) * magicRadii[i];
  }
  const magicGeo = new THREE.BufferGeometry();
  magicGeo.setAttribute('position', new THREE.BufferAttribute(magicPositions, 3));
  const magicMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.19,
    map: glowSpriteTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const magicParticles = new THREE.Points(magicGeo, magicMat);
  root.add(magicParticles);

  // Warm Palace Courtyard & Heart Entrance Glow Lights
  const heartEntranceLight = new THREE.PointLight(0xf472b6, 2.4, 7.5);
  heartEntranceLight.position.set(0, palaceBaseY + 1.0, 2.1);
  root.add(heartEntranceLight);

  const domeCrownLight = new THREE.PointLight(0xfbbf24, 1.9, 9.0);
  domeCrownLight.position.set(0, palaceBaseY + 4.4, -0.58);
  root.add(domeCrownLight);

  // Set companion pet orbit outside the grand palace footprint
  anim.petBaseRadius = 3.55;

  // Per-frame Level 10 Animations (Zero GC in render loop!)
  anim.level10Updater = (t: number) => {
    // 1. Continuous flowing waterfall texture scroll + splash mist
    waterfallTex.offset.y = -(t * 1.45) % 1;
    waterfallMat.emissiveIntensity = 0.6 + Math.sin(t * 3.4) * 0.14;
    carpetTex.offset.y = -(t * 0.18) % 1;
    splashClouds.forEach((sc) => {
      sc.mesh.position.y = sc.baseY + Math.sin(t * 2.8 + sc.phase) * 0.09;
      const pulse = 1 + Math.sin(t * 3.1 + sc.phase) * 0.12;
      sc.mesh.scale.set(1.4 * pulse, 0.65 * pulse, 1.2 * pulse);
    });

    // 2. Orbiting satellite rocks
    floatingRockOrbiters.forEach((orb) => {
      const ang = orb.angle + t * orb.speed * 0.35;
      orb.group.position.set(
        Math.cos(ang) * orb.radius,
        orb.baseY + Math.sin(t * 1.15 + orb.angle * 2) * 0.14,
        Math.sin(ang) * orb.radius
      );
      orb.group.rotation.y = t * 0.3 + orb.angle;
    });

    // 3. Slowly drifting magical clouds
    cloudBanks.forEach((cb) => {
      const ang = cb.angle + t * cb.speed * 0.28;
      cb.group.position.set(
        Math.cos(ang) * cb.radius,
        cb.baseY + Math.sin(t * 0.65 + cb.angle) * 0.12,
        Math.sin(ang) * cb.radius
      );
      cb.group.lookAt(0, cb.baseY, 0);
    });

    // 4. Gentle shimmer on crystal windows, heart entrance, and halo
    const crystalShimmer = 0.92 + Math.sin(t * 2.2) * 0.16;
    pinkGlassMat.emissiveIntensity = crystalShimmer;
    purpleGlassMat.emissiveIntensity = 0.88 + Math.cos(t * 1.9) * 0.16;
    heartNeonMat.emissiveIntensity = 1.05 + Math.sin(t * 2.8) * 0.22;
    celestialHalo.rotation.z = t * 0.45;
    moonGroup.position.y = 5.45 + Math.sin(t * 0.7) * 0.08;

    // 5. Twinkling sky stars & rising magical particles
    skyStars.rotation.y = t * 0.02;
    skyStarsMat.opacity = 0.78 + Math.sin(t * 2.5) * 0.16;

    const posAttr = magicGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < magicCount; i++) {
      const cycle = ((t * magicSpeeds[i] + i * 0.19) % 4.6);
      const ang = magicBaseAngles[i] + t * 0.24;
      arr[i * 3] = Math.cos(ang) * magicRadii[i];
      arr[i * 3 + 1] = 0.5 + cycle;
      arr[i * 3 + 2] = Math.sin(ang) * magicRadii[i] - 0.35;
    }
    posAttr.needsUpdate = true;
  };

  return root;
}
