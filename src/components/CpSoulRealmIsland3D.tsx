import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, Sparkles } from 'lucide-react';

export interface CpSoulRealmIsland3DProps {
  level: number;
  stageName: string;
  islandTheme: string;
  equippedPetId: string | null;
  equippedDecorIds: string[];
  partnerNames: [string, string];
  loveTreeLevel?: number;
  loveTreeUnlocked?: boolean;
  waterBurstTick?: number;
  feedBurstTick?: number;
  evolutionTransitionTick?: number;
  isPreviewMode?: boolean;
}

interface ThemePalette {
  skyTop: number;
  fogColor: number;
  grassColor: number;
  rockColor: number;
  accentColor: number;
  emissiveColor: number;
  waterColor: number;
}

const THEME_PALETTES: Record<string, ThemePalette> = {
  celestial_meadow: {
    skyTop: 0x0f1938,
    fogColor: 0x142144,
    grassColor: 0x2ea87e,
    rockColor: 0x4b4a67,
    accentColor: 0xf472b6,
    emissiveColor: 0x38bdf8,
    waterColor: 0x38bdf8,
  },
  twilight_bloom: {
    skyTop: 0x26123b,
    fogColor: 0x31184c,
    grassColor: 0xb85d8e,
    rockColor: 0x4f355c,
    accentColor: 0xf9a8d4,
    emissiveColor: 0xf472b6,
    waterColor: 0xe879f9,
  },
  aurora_sanctuary: {
    skyTop: 0x091d36,
    fogColor: 0x0d2847,
    grassColor: 0x22999e,
    rockColor: 0x314a66,
    accentColor: 0x2dd4bf,
    emissiveColor: 0x38bdf8,
    waterColor: 0x22d3ee,
  },
  rose_nebula: {
    skyTop: 0x1e0e3a,
    fogColor: 0x2a144d,
    grassColor: 0x7c4dad,
    rockColor: 0x3e2d5c,
    accentColor: 0xc084fc,
    emissiveColor: 0xf43f5e,
    waterColor: 0xa855f7,
  },
  golden_empyrean: {
    skyTop: 0x22180c,
    fogColor: 0x302212,
    grassColor: 0xc99a42,
    rockColor: 0x624d34,
    accentColor: 0xfde047,
    emissiveColor: 0xf59e0b,
    waterColor: 0xfbbf24,
  },
};

interface SharedMats {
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

interface AnimRefs {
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

function buildHeartShapeGeometry(scale = 1, depth = 0.08): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.35 * scale);
  s.bezierCurveTo(0.45 * scale, -0.05 * scale, 0.55 * scale, 0.35 * scale, 0.25 * scale, 0.42 * scale);
  s.bezierCurveTo(0.08 * scale, 0.46 * scale, 0, 0.28 * scale, 0, 0.22 * scale);
  s.bezierCurveTo(0, 0.28 * scale, -0.08 * scale, 0.46 * scale, -0.25 * scale, 0.42 * scale);
  s.bezierCurveTo(-0.55 * scale, 0.35 * scale, -0.45 * scale, -0.05 * scale, 0, -0.35 * scale);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function buildCoupleAvatars(mats: SharedMats): THREE.Group {
  const group = new THREE.Group();
  const makeAvatar = (xOffset: number, outfitColor: number, hairColor: number) => {
    const a = new THREE.Group();
    const torsoMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.45, metalness: 0.15 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.5 });

    // Grounded skirt/legs
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.28, 10), torsoMat);
    base.position.y = 0.14;
    // Upper torso
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.2, 10), torsoMat);
    chest.position.y = 0.36;
    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 14), skinMat);
    head.position.y = 0.56;
    // Hair cap
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hair.position.y = 0.58;
    // Cute halo/crown accent
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 16), mats.gold);
    crown.position.y = 0.72;
    crown.rotation.x = Math.PI / 2;

    a.add(base, chest, head, hair, crown);
    a.position.set(xOffset, 0, 0);
    return a;
  };
  group.add(makeAvatar(-0.22, 0x38bdf8, 0x1e293b));
  group.add(makeAvatar(0.22, 0xf472b6, 0x4c1d95));
  return group;
}

function buildWoodenBench(mats: SharedMats): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.32), mats.wood);
  seat.position.y = 0.24;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.05), mats.wood);
  back.position.set(0, 0.39, -0.14);
  back.rotation.x = -0.12;
  const legGeo = new THREE.BoxGeometry(0.07, 0.24, 0.26);
  const legL = new THREE.Mesh(legGeo, mats.rock);
  legL.position.set(-0.34, 0.12, 0);
  const legR = new THREE.Mesh(legGeo, mats.rock);
  legR.position.set(0.34, 0.12, 0);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.24), mats.accent);
  cushion.position.y = 0.285;
  g.add(seat, back, legL, legR, cushion);
  return g;
}

function buildLoveTree(
  treeLevel: number,
  isBlossomStage: boolean,
  unlocked: boolean,
  mats: SharedMats
): THREE.Group {
  const tree = new THREE.Group();
  const scale = 0.72 + Math.min(10, Math.max(1, treeLevel)) * 0.08 + (isBlossomStage ? 0.28 : 0);
  const foliageMat = isBlossomStage ? mats.sakura : mats.leafGreen;

  // Tapered trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.16, 1.05, 8), mats.wood);
  trunk.position.y = 0.525;
  trunk.castShadow = true;
  tree.add(trunk);

  // Two spreading branches
  const branchL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.52, 6), mats.wood);
  branchL.position.set(-0.18, 0.92, 0.06);
  branchL.rotation.z = 0.65;
  const branchR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.48, 6), mats.wood);
  branchR.position.set(0.18, 0.88, -0.05);
  branchR.rotation.z = -0.6;
  tree.add(branchL, branchR);

  // Multi-sphere composite canopy (never 1 primitive!)
  const canopyOffsets: Array<[number, number, number, number]> = [
    [0, 1.25, 0, 0.44],
    [-0.3, 1.08, 0.14, 0.31],
    [0.3, 1.06, -0.1, 0.3],
    [0.05, 1.48, -0.08, 0.28],
    [-0.12, 1.15, -0.22, 0.26],
  ];
  canopyOffsets.forEach(([x, y, z, r]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), foliageMat);
    puff.position.set(x, y, z);
    puff.castShadow = true;
    tree.add(puff);
  });

  // Glowing love fruits / blossoms
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.accent);
    fruit.position.set(Math.cos(a) * 0.32, 1.12 + (i % 2) * 0.14, Math.sin(a) * 0.32);
    tree.add(fruit);
  }

  // Translucent lock aura ring on Lv.1 before Water Tree unlocks
  if (!unlocked) {
    const sealRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.55,
      })
    );
    sealRing.position.y = 0.08;
    sealRing.rotation.x = Math.PI / 2;
    tree.add(sealRing);
  }

  tree.scale.setScalar(scale);
  return tree;
}

function buildCompanionPetGroup(petId: string): THREE.Group {
  const g = new THREE.Group();
  const colorByPet: Record<string, { primary: number; glow: number }> = {
    pet_starlight_fox: { primary: 0xf472b6, glow: 0xfbcfe8 },
    pet_crystal_owl: { primary: 0x38bdf8, glow: 0xbae6fd },
    pet_aurora_deer: { primary: 0x2dd4bf, glow: 0x99f6e4 },
    pet_phoenix_chick: { primary: 0xfb923c, glow: 0xfef08a },
    pet_celestial_dragon: { primary: 0xfacc15, glow: 0xf43f5e },
  };
  const pal = colorByPet[petId] ?? colorByPet.pet_starlight_fox;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: pal.primary,
    emissive: pal.primary,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.4,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: pal.glow,
    emissive: pal.glow,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.2,
  });

  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), bodyMat);
  body.scale.set(1, 0.85, 1.35);
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), glowMat);
  head.position.set(0, 0.15, 0.22);
  g.add(head);

  const wingGeo = new THREE.ConeGeometry(0.11, 0.42, 4);
  const leftWing = new THREE.Mesh(wingGeo, glowMat);
  leftWing.position.set(-0.26, 0.1, 0);
  leftWing.rotation.z = Math.PI * 0.42;
  leftWing.name = 'petWingL';
  g.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, glowMat);
  rightWing.position.set(0.26, 0.1, 0);
  rightWing.rotation.z = -Math.PI * 0.42;
  rightWing.name = 'petWingR';
  g.add(rightWing);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 5), bodyMat);
  tail.position.set(0, 0.05, -0.35);
  tail.rotation.x = -Math.PI * 0.45;
  g.add(tail);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), glowMat);
  halo.position.set(0, 0.36, 0.22);
  halo.rotation.x = Math.PI / 2;
  g.add(halo);

  return g;
}

function buildIslandBase(radius: number, mats: SharedMats, anim: AnimRefs): THREE.Group {
  const root = new THREE.Group();
  const underSpire = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.9, radius * 1.12, 9), mats.rock);
  underSpire.position.y = -radius * 0.62;
  underSpire.rotation.x = Math.PI;
  root.add(underSpire);

  const midRock = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 0.78, 0.72, 12), mats.rock);
  midRock.position.y = -0.36;
  root.add(midRock);

  const topMeadow = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.95, 0.34, 28), mats.grass);
  topMeadow.position.y = 0.12;
  topMeadow.receiveShadow = true;
  root.add(topMeadow);

  // Soft floating under-clouds
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const sat = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.12, 0), mats.rock);
    sat.position.set(Math.cos(ang) * (radius + 0.9), -0.55 + (i % 2) * 0.4, Math.sin(ang) * (radius + 0.9));
    root.add(sat);
    anim.satelliteRocks.push(sat);
  }
  return root;
}

function buildLantern(mats: SharedMats): THREE.Mesh {
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.22, 8), mats.lanternGlow);
  return lantern;
}

function buildWaterfallCascade(x: number, z: number, rotY: number, mats: SharedMats, anim: AnimRefs): THREE.Group {
  const wf = new THREE.Group();
  const topPool = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16), mats.water);
  topPool.position.set(0, 0.02, -0.3);
  const stream = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.25, 0.14), mats.water);
  stream.position.set(0, -1.05, 0.1);
  stream.rotation.x = -0.1;
  anim.waterfallStreams.push(stream);
  const mist = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.55,
      roughness: 0.9,
    })
  );
  mist.scale.set(1.4, 0.45, 1.1);
  mist.position.set(0, -2.05, 0.22);
  wf.add(topPool, stream, mist);
  wf.position.set(x, 0.29, z);
  wf.rotation.y = rotY;
  return wf;
}

// ─── Modular Level 1–10 Builders ────────────────────────────────────────────

function buildStage1SeedlingIsle(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildIslandBase(2.45, mats, anim);
  const groundY = 0.29;

  // Wooden bench + Couple Avatars
  const bench = buildWoodenBench(mats);
  bench.position.set(-0.2, groundY, 0.55);
  root.add(bench);

  const couple = buildCoupleAvatars(mats);
  couple.position.set(-0.2, groundY + 0.01, 0.72);
  root.add(couple);

  // Small Love Tree Sapling (back-left)
  const tree = buildLoveTree(treeLv, false, treeUnlocked, mats);
  tree.position.set(-1.15, groundY, -0.75);
  anim.loveTreeGroup = tree;
  root.add(tree);

  // Center modest Heart Stone
  const heart = new THREE.Mesh(buildHeartShapeGeometry(0.7, 0.12), mats.accent);
  heart.position.set(0.85, groundY + 0.35, -0.45);
  anim.heartCore = heart;
  root.add(heart);

  return root;
}

function buildStage2GrowingIsle(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildIslandBase(2.75, mats, anim);
  const groundY = 0.29;

  // Stepping stone path
  for (let i = 0; i < 4; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.04, 8), mats.marble);
    stone.position.set(-0.5 + i * 0.42, groundY + 0.015, 0.9 - i * 0.22);
    root.add(stone);
  }

  // Garden flower clusters around rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), mats.sakura);
    bush.position.set(Math.cos(a) * 2.15, groundY + 0.08, Math.sin(a) * 2.15);
    root.add(bush);
  }

  // Flourishing Love Tree + Sakura Arch
  const tree = buildLoveTree(treeLv + 1, false, treeUnlocked, mats);
  tree.position.set(-1.35, groundY, -0.65);
  anim.loveTreeGroup = tree;
  root.add(tree);

  const couple = buildCoupleAvatars(mats);
  couple.position.set(0.15, groundY, 0.55);
  root.add(couple);

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.16, 12), mats.marble);
  ped.position.set(0.15, groundY + 0.08, -0.65);
  const heart = new THREE.Mesh(buildHeartShapeGeometry(0.78, 0.12), mats.accent);
  heart.position.set(0.15, groundY + 0.62, -0.65);
  anim.heartCore = heart;
  root.add(ped, heart);

  return root;
}

function buildStage3BlossomGarden(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildIslandBase(3.0, mats, anim);
  const groundY = 0.29;

  // Grand Pink Cherry Blossom Tree
  const tree = buildLoveTree(treeLv + 2, true, treeUnlocked, mats);
  tree.position.set(-1.45, groundY, -0.72);
  anim.loveTreeGroup = tree;
  root.add(tree);

  // Heart-Shaped Glowing Pond (right front)
  const pondGeo = buildHeartShapeGeometry(1.65, 0.06);
  const pond = new THREE.Mesh(pondGeo, mats.water);
  pond.position.set(1.05, groundY + 0.02, 0.72);
  root.add(pond);

  const bench = buildWoodenBench(mats);
  bench.position.set(-0.25, groundY, 0.85);
  bench.rotation.y = 0.25;
  const couple = buildCoupleAvatars(mats);
  couple.position.set(-0.25, groundY, 1.05);
  root.add(bench, couple);

  const heart = new THREE.Mesh(buildHeartShapeGeometry(0.85, 0.14), mats.accent);
  heart.position.set(0.1, groundY + 0.75, -0.75);
  anim.heartCore = heart;
  root.add(heart);

  return root;
}

function buildStage4DreamGarden(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildStage3BlossomGarden(mats, anim, treeLv, treeUnlocked);
  const groundY = 0.29;

  // Arched romantic garden bridge spanning pond
  const bridge = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 6, 16, Math.PI), mats.wood);
  deck.scale.set(1, 0.55, 2.2);
  deck.position.y = 0.04;
  const railL = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.025, 6, 16, Math.PI), mats.gold);
  railL.scale.set(1, 0.62, 1);
  railL.position.set(0, 0.18, 0.16);
  const railR = railL.clone();
  railR.position.z = -0.16;
  bridge.add(deck, railL, railR);
  bridge.position.set(1.05, groundY, 0.72);
  bridge.rotation.y = -0.45;
  root.add(bridge);

  // Floating Sky-Lanterns
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lan = buildLantern(mats);
    lan.position.set(Math.cos(a) * 2.45, 1.65 + (i % 3) * 0.35, Math.sin(a) * 2.45);
    root.add(lan);
    anim.lanterns.push(lan);
  }
  return root;
}

function buildStage5CrystalIsland(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildStage4DreamGarden(mats, anim, treeLv, treeUnlocked);
  const groundY = 0.29;

  // Translucent Perimeter Crystal Spires
  const crystalPositions: Array<[number, number, number, number]> = [
    [-2.2, 0.6, 0.85, 1.2],
    [-1.95, 1.35, 0.65, 0.95],
    [2.1, -0.75, 0.9, 1.3],
    [1.8, -1.4, 0.6, 0.85],
    [0.2, -2.25, 0.8, 1.4],
  ];
  crystalPositions.forEach(([x, z, rScale, h], idx) => {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24 * rScale, h, 5), mats.crystal);
    spire.position.set(x, groundY + h * 0.45, z);
    spire.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.18;
    root.add(spire);
  });

  // Luminous Waterfall Cascade pouring off island edge
  root.add(buildWaterfallCascade(2.55, 0.9, Math.PI * 0.32, mats, anim));
  return root;
}

function buildStage6StarlightVilla(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildIslandBase(3.15, mats, anim);
  const groundY = 0.29;

  // Multi-floor Romantic Villa (center-back)
  const villa = new THREE.Group();
  const baseFloor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.82, 1.25), mats.marble);
  baseFloor.position.y = 0.41;
  const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.68, 1.05), mats.marble);
  upperFloor.position.y = 1.15;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.68, 4), mats.roof);
  roof.position.y = 1.82;
  roof.rotation.y = Math.PI / 4;
  // Balcony & glowing windows
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.36), mats.gold);
  balcony.position.set(0, 0.82, 0.68);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.06), mats.lanternGlow);
  door.position.set(0, 0.26, 0.63);
  const winL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.06), mats.lanternGlow);
  winL.position.set(-0.46, 0.44, 0.63);
  const winR = winL.clone();
  winR.position.x = 0.46;
  villa.add(baseFloor, upperFloor, roof, balcony, door, winL, winR);
  villa.position.set(0, groundY, -0.85);
  root.add(villa);

  // Love Tree + Couple + Waterfall
  const tree = buildLoveTree(treeLv + 2, true, treeUnlocked, mats);
  tree.position.set(-1.95, groundY, 0.2);
  anim.loveTreeGroup = tree;
  root.add(tree);

  const couple = buildCoupleAvatars(mats);
  couple.position.set(0, groundY, 0.72);
  root.add(couple);
  root.add(buildWaterfallCascade(2.65, 1.05, Math.PI * 0.32, mats, anim));

  const heart = new THREE.Mesh(buildHeartShapeGeometry(0.7, 0.12), mats.accent);
  heart.position.set(0, groundY + 2.45, -0.85);
  anim.heartCore = heart;
  root.add(heart);

  return root;
}

function buildStage7MoonlightRealm(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildStage6StarlightVilla(mats, anim, treeLv, treeUnlocked);
  const groundY = 0.29;

  // Towering Crescent Moon Halo behind villa
  const moonGroup = new THREE.Group();
  const outerCrescent = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 10, 40, Math.PI * 1.25), mats.gold);
  outerCrescent.rotation.z = Math.PI * 0.25;
  moonGroup.position.set(0, groundY + 2.15, -1.85);
  moonGroup.add(outerCrescent);
  root.add(moonGroup);

  // Lotus Astrolabe Rings
  const astro = new THREE.Group();
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.045, 10, 48), mats.gold);
  ringA.rotation.x = Math.PI * 0.38;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.035, 10, 48), mats.crystal);
  ringB.rotation.y = Math.PI * 0.35;
  ringB.rotation.x = -Math.PI * 0.25;
  astro.position.y = 1.75;
  astro.add(ringA, ringB);
  anim.astrolabeGroup = astro;
  root.add(astro);

  return root;
}

function buildStage8RoyalParadise(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildIslandBase(3.25, mats, anim);
  const groundY = 0.29;

  // Gilded Marble Courtyard & Crimson Carpet
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.22, 16), mats.marble);
  dais.position.set(0, groundY + 0.11, -0.55);
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.025, 2.35), mats.crimson);
  carpet.position.set(0, groundY + 0.02, 0.5);
  root.add(dais, carpet);

  // Colonnade Marble Pillars with golden capitals
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1.45 : 1.45;
    const zPos = -1.2 + (i % 3) * 1.15;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.75, 10), mats.marble);
    col.position.set(side, groundY + 0.875, zPos);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), mats.gold);
    orb.position.set(side, groundY + 1.85, zPos);
    root.add(col, orb);
  }

  // Twin-Seat Golden Royal Couple Throne
  const throne = new THREE.Group();
  const baseSeat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.52), mats.gold);
  baseSeat.position.y = 0.14;
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 0.42), mats.crimson);
  cushion.position.y = 0.31;
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.88, 0.12), mats.gold);
  backrest.position.set(0, 0.65, -0.2);
  const crownTop = new THREE.Mesh(buildHeartShapeGeometry(0.45, 0.09), mats.accent);
  crownTop.position.set(0, 1.24, -0.2);
  throne.add(baseSeat, cushion, backrest, crownTop);
  throne.position.set(0, groundY + 0.22, -0.65);
  root.add(throne);

  const couple = buildCoupleAvatars(mats);
  couple.position.set(0, groundY + 0.22, -0.15);
  root.add(couple);

  const tree = buildLoveTree(treeLv + 2, true, treeUnlocked, mats);
  tree.position.set(-2.2, groundY, 0.35);
  anim.loveTreeGroup = tree;
  root.add(tree);

  const heart = new THREE.Mesh(buildHeartShapeGeometry(0.75, 0.12), mats.accent);
  heart.position.set(0, groundY + 2.05, -0.65);
  anim.heartCore = heart;
  root.add(heart);

  root.add(buildWaterfallCascade(2.75, 1.0, Math.PI * 0.32, mats, anim));
  return root;
}

function buildStage9EternalKingdom(mats: SharedMats, anim: AnimRefs, treeLv: number, treeUnlocked: boolean): THREE.Group {
  const root = buildStage8RoyalParadise(mats, anim, treeLv, treeUnlocked);
  const groundY = 0.29;

  // 4 Castle Citadel Corner Spires with conical golden roofs
  const corners: Array<[number, number]> = [
    [-1.75, -1.55],
    [1.75, -1.55],
    [-2.05, 1.15],
    [2.05, 1.15],
  ];
  corners.forEach(([x, z]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.05, 10), mats.marble);
    tower.position.set(x, groundY + 1.025, z);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.72, 8), mats.gold);
    roof.position.set(x, groundY + 2.4, z);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 4), mats.crimson);
    flag.position.set(x, groundY + 2.9, z);
    root.add(tower, roof, flag);
  });

  // Giant Spinning Astral Ring Halo
  const ringHalo = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.095, 12, 48), mats.gold);
  ringHalo.position.y = 3.25;
  ringHalo.rotation.x = Math.PI * 0.44;
  anim.ringHalo = ringHalo;
  root.add(ringHalo);

  return root;
}

export const CpSoulRealmIsland3D: React.FC<CpSoulRealmIsland3DProps> = ({
  level,
  stageName,
  islandTheme,
  equippedPetId,
  equippedDecorIds,
  partnerNames,
  loveTreeLevel = 1,
  loveTreeUnlocked = false,
  waterBurstTick = 0,
  feedBurstTick = 0,
  evolutionTransitionTick = 0,
  isPreviewMode = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isLoadingPalace, setIsLoadingPalace] = useState(level >= 10);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const isUserDraggingRef = useRef(false);
  const resetTweenActiveRef = useRef(false);

  // Burst animation timers tracked in refs so React updates never tear down WebGL
  const waterBurstUntilRef = useRef<number>(0);
  const feedBurstUntilRef = useRef<number>(0);
  const evolutionStartRef = useRef<number>(0);

  useEffect(() => {
    if (waterBurstTick > 0) waterBurstUntilRef.current = performance.now() + 1800;
  }, [waterBurstTick]);

  useEffect(() => {
    if (feedBurstTick > 0) feedBurstUntilRef.current = performance.now() + 1800;
  }, [feedBurstTick]);

  useEffect(() => {
    if (evolutionTransitionTick > 0) evolutionStartRef.current = performance.now();
  }, [evolutionTransitionTick]);

  const decorKey = equippedDecorIds.slice().sort().join(',');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const clampedLv = Math.max(1, Math.min(10, Math.floor(level || 1)));
    const isLevel10 = clampedLv === 10;
    setIsLoadingPalace(isLevel10);

    const palette = THEME_PALETTES[islandTheme] ?? THEME_PALETTES.celestial_meadow;
    const width = Math.max(260, container.clientWidth || 360);
    const height = Math.max(240, container.clientHeight || 290);

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) || '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setIsLoadingPalace(false);
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isLevel10 ? 1.18 : 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    // Prevent accidental page scrolling while finger-dragging inside 3D viewer on Android/iOS
    const preventTouchScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    renderer.domElement.addEventListener('touchmove', preventTouchScroll, { passive: false });

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setIsLoadingPalace(false);
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isLevel10 ? 0x0b0720 : palette.skyTop);
    scene.fog = new THREE.FogExp2(isLevel10 ? 0x160b34 : palette.fogColor, isLevel10 ? 0.022 : 0.042);

    // Mandatory studio environment reflection
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const defaultCamPos = isLevel10 ? new THREE.Vector3(0, 4.35, 10.6) : new THREE.Vector3(0, 4.9, 9.4);
    const defaultTarget = isLevel10 ? new THREE.Vector3(0, 1.45, 0) : new THREE.Vector3(0, 0.85, 0);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.rotateSpeed = 0.85;
    controls.minDistance = isLevel10 ? 6.0 : 5.2;
    controls.maxDistance = isLevel10 ? 16.5 : 14.5;
    controls.minPolarAngle = isLevel10 ? 0.22 : 0.35;
    controls.maxPolarAngle = isLevel10 ? Math.PI * 0.65 : Math.PI * 0.56;
    controls.target.copy(defaultTarget);
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = isLevel10 ? 0.55 : 0.65;
    controlsRef.current = controls;

    let resumeOrbitTimerId = 0;
    const handleControlsStart = () => {
      isUserDraggingRef.current = true;
      resetTweenActiveRef.current = false;
      window.clearTimeout(resumeOrbitTimerId);
      controls.autoRotate = false;
    };
    const handleControlsEnd = () => {
      window.clearTimeout(resumeOrbitTimerId);
      resumeOrbitTimerId = window.setTimeout(() => {
        isUserDraggingRef.current = false;
      }, 950);
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('end', handleControlsEnd);

    // Warm/cool 3-point celestial lighting rig (<= 3 shadow casters)
    const hemi = new THREE.HemisphereLight(
      isLevel10 ? 0xfce7f3 : 0xffe9f6,
      isLevel10 ? 0x1e1142 : 0x1b2448,
      isLevel10 ? 1.15 : 0.95
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, isLevel10 ? 2.35 : 2.2);
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.camera.left = -6.5;
      keyLight.shadow.camera.right = 6.5;
      keyLight.shadow.camera.top = 6.5;
      keyLight.shadow.camera.bottom = -6.5;
    }
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(isLevel10 ? 0xc084fc : palette.emissiveColor, 2.8, 22);
    rimLight.position.set(-5.2, 3.8, -5.2);
    scene.add(rimLight);

    const mats: SharedMats = {
      rock: new THREE.MeshStandardMaterial({ color: palette.rockColor, roughness: 0.85, metalness: 0.12, flatShading: true }),
      grass: new THREE.MeshStandardMaterial({ color: palette.grassColor, roughness: 0.68, metalness: 0.06 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.82, metalness: 0.05 }),
      leafGreen: new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.58, metalness: 0.05 }),
      sakura: new THREE.MeshStandardMaterial({
        color: 0xf9a8d4,
        emissive: 0xf472b6,
        emissiveIntensity: 0.2,
        roughness: 0.5,
      }),
      accent: new THREE.MeshStandardMaterial({
        color: palette.accentColor,
        emissive: palette.accentColor,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.45,
      }),
      crystal: new THREE.MeshPhysicalMaterial({
        color: palette.emissiveColor,
        emissive: palette.emissiveColor,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.2,
        clearcoat: 1,
        transmission: isSoftwareGl ? 0 : 0.78,
        transparent: true,
        opacity: isSoftwareGl ? 0.78 : 1,
        ior: 1.65,
      }),
      marble: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.2 }),
      gold: new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0x92400e,
        emissiveIntensity: 0.25,
        roughness: 0.18,
        metalness: 0.9,
      }),
      water: new THREE.MeshStandardMaterial({
        color: palette.waterColor,
        emissive: palette.waterColor,
        emissiveIntensity: 0.4,
        roughness: 0.1,
        metalness: 0.65,
        transparent: true,
        opacity: 0.88,
      }),
      crimson: new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45, metalness: 0.15 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.38, metalness: 0.3 }),
      lanternGlow: new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      }),
    };

    const anim: AnimRefs = {
      satelliteRocks: [],
      lanterns: [],
      waterfallStreams: [],
      petBaseRadius: 2.35,
      disposables: [],
    };

    // Ambient Starlight Dust Particles (Levels 1-9; Level 10 provides full night-sky twinkling stars & fireflies)
    const starCount = isSoftwareGl ? 60 : 140;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 2.6 + Math.random() * 5.2;
      const theta = Math.random() * Math.PI * 2;
      starPositions[i * 3] = Math.cos(theta) * r;
      starPositions[i * 3 + 1] = -1.0 + Math.random() * 6.2;
      starPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: palette.accentColor,
      size: 0.085,
      transparent: true,
      opacity: isLevel10 ? 0.35 : 0.85,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(260, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let islandRoot: THREE.Group | null = null;
    let burstMeshes: THREE.Mesh[] = [];
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.95,
    });
    const clock = new THREE.Clock();

    const attachSharedExtrasAndStartLoop = (builtRoot: THREE.Group) => {
      if (disposed) return;
      islandRoot = builtRoot;

      // Add equipped optional user decorations that aren't already implied by stage
      const decorSet = new Set(equippedDecorIds);
      if (decorSet.has('decor_floating_crystals') && !anim.monolithGroup && !isLevel10) {
        const monolithGroup = new THREE.Group();
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.crystal);
          shard.scale.set(0.6, 1.85, 0.6);
          shard.position.set(Math.cos(a) * 3.3, 1.45, Math.sin(a) * 3.3);
          monolithGroup.add(shard);
        }
        anim.monolithGroup = monolithGroup;
        builtRoot.add(monolithGroup);
      }

      // Equipped Companion Pet (available from Lv.3+)
      if (equippedPetId) {
        const pet = buildCompanionPetGroup(equippedPetId);
        pet.position.set(anim.petBaseRadius, 1.85, 0);
        anim.petGroup = pet;
        builtRoot.add(pet);
      }

      // Transient Action Burst Particle Pool (Water droplets / Feed hearts)
      const burstCount = 18;
      const burstGroup = new THREE.Group();
      const dropGeo = new THREE.SphereGeometry(0.06, 8, 8);
      burstMeshes = [];
      for (let i = 0; i < burstCount; i++) {
        const m = new THREE.Mesh(dropGeo, dropMat);
        m.visible = false;
        burstGroup.add(m);
        burstMeshes.push(m);
      }
      builtRoot.add(burstGroup);

      scene.add(builtRoot);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      setIsLoadingPalace(false);
    };

    if (isLevel10) {
      // Lazy-load Level 10 Celestial Couple Palace 3D asset builder on demand
      void import('./CpSoulRealmLevel10Palace')
        .then(({ buildLevel10CelestialCouplePalace }) => {
          if (disposed) return;
          const built = buildLevel10CelestialCouplePalace({
            mats,
            anim,
            treeLv: loveTreeLevel,
            treeUnlocked: loveTreeUnlocked,
            isSoftwareGl,
            maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
            buildLoveTree,
          });
          attachSharedExtrasAndStartLoop(built);
        })
        .catch(() => {
          if (disposed) return;
          // Graceful fallback if chunk load fails
          attachSharedExtrasAndStartLoop(buildStage9EternalKingdom(mats, anim, loveTreeLevel, loveTreeUnlocked));
        });
    } else {
      let built: THREE.Group;
      switch (clampedLv) {
        case 1:
          built = buildStage1SeedlingIsle(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 2:
          built = buildStage2GrowingIsle(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 3:
          built = buildStage3BlossomGarden(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 4:
          built = buildStage4DreamGarden(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 5:
          built = buildStage5CrystalIsland(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 6:
          built = buildStage6StarlightVilla(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 7:
          built = buildStage7MoonlightRealm(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        case 8:
          built = buildStage8RoyalParadise(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
        default:
          built = buildStage9EternalKingdom(mats, anim, loveTreeLevel, loveTreeUnlocked);
          break;
      }
      attachSharedExtrasAndStartLoop(built);
    }

    function afterDraw(cb: () => void) {
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const state = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (state === gl2.UNSIGNALED) {
            timerId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          }
        };
        timerId = window.setTimeout(poll, 5);
      } else {
        timerId = window.setTimeout(cb, 80);
      }
    }

    const animateFrame = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();
      const nowMs = performance.now();

      // Smooth damped camera reset when Reset View was clicked
      if (resetTweenActiveRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, defaultCamPos.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, defaultCamPos.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, defaultCamPos.z, 6.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, defaultTarget.x, 6.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, defaultTarget.y, 6.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, defaultTarget.z, 6.5, dt);
        if (camera.position.distanceTo(defaultCamPos) < 0.04) {
          camera.position.copy(defaultCamPos);
          controls.target.copy(defaultTarget);
          resetTweenActiveRef.current = false;
        }
      }

      controls.autoRotate = autoRotateRef.current && !isUserDraggingRef.current && !resetTweenActiveRef.current;
      controls.update();

      if (islandRoot) {
        // Evolution spring scale pulse
        const evoElapsed = nowMs - evolutionStartRef.current;
        if (evolutionStartRef.current > 0 && evoElapsed < 1400) {
          const p = evoElapsed / 1400;
          const pulse = 0.84 + 0.16 * (1 - Math.exp(-5 * p) * Math.cos(p * 9));
          islandRoot.scale.setScalar(pulse);
        } else {
          islandRoot.scale.setScalar(1);
        }

        islandRoot.position.y = Math.sin(t * 0.9) * (isLevel10 ? 0.14 : 0.11);
      }

      if (anim.heartCore) {
        anim.heartCore.rotation.y = t * 1.1;
      }

      anim.satelliteRocks.forEach((sat, idx) => {
        sat.position.y = -0.55 + (idx % 2) * 0.4 + Math.sin(t * 1.2 + idx * 1.4) * 0.14;
        sat.rotation.y = t * 0.25;
      });

      anim.lanterns.forEach((l, idx) => {
        if (isLevel10) {
          l.rotation.y = t * 0.9 + idx;
        } else {
          l.position.y = 1.65 + (idx % 3) * 0.35 + Math.sin(t * 1.5 + idx) * 0.12;
        }
      });

      if (!isLevel10) {
        anim.waterfallStreams.forEach((wf, idx) => {
          if (!Array.isArray(wf.material) && 'emissiveIntensity' in wf.material) {
            (wf.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.35 + Math.sin(t * 4.5 + idx) * 0.15;
          }
        });
      }

      if (anim.monolithGroup) anim.monolithGroup.rotation.y = t * 0.32;
      if (anim.astrolabeGroup) {
        anim.astrolabeGroup.rotation.y = -t * 0.28;
        anim.astrolabeGroup.rotation.z = Math.sin(t * 0.4) * 0.12;
      }
      if (anim.ringHalo) anim.ringHalo.rotation.z = t * 0.55;

      if (anim.level10Updater) {
        anim.level10Updater(t, dt);
      }

      const waterActive = nowMs < waterBurstUntilRef.current;
      const feedActive = nowMs < feedBurstUntilRef.current;

      if (anim.loveTreeGroup && waterActive) {
        const sway = Math.sin(t * 10) * 0.05;
        anim.loveTreeGroup.rotation.z = sway;
      } else if (anim.loveTreeGroup) {
        anim.loveTreeGroup.rotation.z = 0;
      }

      if (anim.petGroup) {
        const speedBoost = feedActive ? 2.4 : 0.85;
        const orbitAngle = t * speedBoost;
        const hop = feedActive ? Math.abs(Math.sin(t * 8)) * 0.45 : Math.sin(t * 2.6) * 0.22;
        anim.petGroup.position.set(
          Math.cos(orbitAngle) * anim.petBaseRadius,
          (isLevel10 ? 2.25 : 1.78) + hop,
          Math.sin(orbitAngle) * anim.petBaseRadius
        );
        anim.petGroup.rotation.y = -orbitAngle;
        const wl = anim.petGroup.getObjectByName('petWingL');
        const wr = anim.petGroup.getObjectByName('petWingR');
        if (wl && wr) {
          const flap = Math.sin(t * (feedActive ? 14 : 8)) * 0.28;
          wl.rotation.z = Math.PI * 0.42 + flap;
          wr.rotation.z = -Math.PI * 0.42 - flap;
        }
      }

      // Transient burst droplets around Love Tree or Pet
      if ((waterActive || feedActive) && burstMeshes.length > 0) {
        dropMat.color.setHex(waterActive ? 0x38bdf8 : 0xfbbf24);
        dropMat.emissive.setHex(waterActive ? 0x38bdf8 : 0xf59e0b);
        const anchor = waterActive && anim.loveTreeGroup ? anim.loveTreeGroup.position : anim.petGroup?.position;
        const ax = anchor?.x ?? 0;
        const ay = (anchor?.y ?? 1.2) + 0.4;
        const az = anchor?.z ?? 0;
        const bLen = burstMeshes.length;
        burstMeshes.forEach((m, idx) => {
          m.visible = true;
          const phase = (t * 1.8 + idx / bLen) % 1;
          const ang = idx * 0.8 + t * 2;
          m.position.set(
            ax + Math.cos(ang) * (0.25 + phase * 0.55),
            ay + phase * 1.25,
            az + Math.sin(ang) * (0.25 + phase * 0.55)
          );
          m.scale.setScalar(1 - phase * 0.65);
        });
      } else {
        burstMeshes.forEach((m) => {
          if (m.visible) m.visible = false;
        });
      }

      stars.rotation.y = t * 0.06;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => {
          if (!disposed) rafId = window.requestAnimationFrame(animateFrame);
        });
      } else {
        rafId = window.requestAnimationFrame(animateFrame);
      }
    };

    rafId = window.requestAnimationFrame(animateFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.clearTimeout(resumeOrbitTimerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('end', handleControlsEnd);
      renderer.domElement.removeEventListener('touchmove', preventTouchScroll);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      dropMat.dispose();
      anim.disposables?.forEach((d) => d.dispose());
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
    };
  }, [level, islandTheme, equippedPetId, decorKey, loveTreeLevel, loveTreeUnlocked]);

  const handleResetCamera = () => {
    resetTweenActiveRef.current = true;
  };

  const isLevel10 = Math.max(1, Math.min(10, Math.floor(level || 1))) === 10;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-amber-400/25 bg-[#110B28] shadow-2xl">
      {webglFailed ? (
        <div className="flex h-[315px] flex-col items-center justify-center bg-gradient-to-b from-[#23124A] to-[#100B24] p-6 text-center text-white sm:h-[370px]">
          <Sparkles className="h-10 w-10 text-amber-300" />
          <p className="mt-2 text-sm font-black">
            Level {level} · {stageName}
          </p>
          <p className="mt-1 text-xs text-slate-300">
            3D WebGL preview paused on this device. All Soul-Realm progression &amp; rewards remain active!
          </p>
        </div>
      ) : (
        <div
          ref={mountRef}
          className="h-[315px] w-full select-none overscroll-contain touch-none sm:h-[370px]"
        />
      )}

      {/* Lazy-Loading Indicator for Level 10 Celestial Couple Palace */}
      {isLevel10 && isLoadingPalace && !webglFailed && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0b0720]/85 text-center text-white">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-amber-300/30 border-t-amber-300" />
          <p className="mt-2.5 text-xs font-black tracking-wide text-amber-200">
            Loading Celestial Couple Palace…
          </p>
          <p className="mt-0.5 text-[10px] text-purple-200/75">
            Preparing 360° 3D floating island
          </p>
        </div>
      )}

      {/* Minimal Top-Left Stage Badge (solid rgba surface, no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-pink-300/35 bg-[#0b1024]/90 px-3 py-1.5 text-white">
        <p className="text-[10px] font-black uppercase tracking-wider text-pink-300">
          {isPreviewMode ? `Stage Preview · Lv.${level}` : `3D Soul-Realm · Lv.${level}`}
        </p>
        <p className="text-xs font-extrabold">{stageName}</p>
      </div>

      {/* Minimal Bottom-Right Controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className="rounded-xl border border-white/15 bg-[#0b1024]/90 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:text-white"
        >
          {autoRotate ? 'Pause Orbit' : 'Resume Orbit'}
        </button>
        <button
          type="button"
          onClick={handleResetCamera}
          className="flex h-7 items-center gap-1 rounded-xl border border-white/15 bg-[#0b1024]/90 px-2 text-[10px] font-bold text-slate-200 hover:text-white"
          title="Reset 3D camera"
          aria-label="Reset 3D camera"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset View</span>
        </button>
      </div>

      {/* Bottom-Left Couple Label */}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-white/10 bg-[#0b1024]/90 px-2.5 py-1 text-[10px] font-bold text-pink-100">
        {partnerNames[0]} &amp; {partnerNames[1]} · Drag to Orbit
      </div>
    </div>
  );
};
