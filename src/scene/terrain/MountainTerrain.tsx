import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createSeededRng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

/**
 * Continuous Tam Đảo hillside elevation shared by terrain mesh, surrounding conifer forest,
 * and valley town clusters:
 * - Stays strictly below all venue decks/stairs/promenade inside the built amphitheater
 * - Rises naturally behind Zone D (+X), Zone C (+X/-Z), Zone E (+Z), and Left Wing E7–E12 (-X/+Z)
 * - Drops sharply into the misty cliff abyss to the North (-Z) and West (-X)
 */
function getTerrainHeight(x: number, z: number): number {
  const baseBowl =
    -1.6 +
    smoothstep(-8, 13, z) * 1.35 +
    smoothstep(6, 18.2, x) * 2.4;

  // Steep North valley drop-off behind extended stage (-Z < -18.8); keep eastern flank behind Zone C/D higher
  const northDropFactor = smoothstep(-17.4, -20.0, z);
  const eastRidgeHold = smoothstep(11.5, 22.0, x);
  const northDropDepth = Math.max(0, -18.6 - z) * (0.6 - eastRidgeHold * 0.34);

  // Steep West cliff drop-off below A3/A6 (-X < -19.2 & z < 0)
  const westDropZMask = 1.0 - smoothstep(-2.8, 2.2, z);
  const westDropDepth = Math.max(0, -19.2 - x) * 0.54 * westDropZMask;

  // Rising East hillside behind Zone D (x > 18) & North-East behind Zone C
  const eastRiseMask = 1.0 - smoothstep(-18.0, -32.0, z) * 0.65;
  const eastRise =
    smoothstep(17.2, 20.5, x) * 3.0 * eastRiseMask +
    Math.max(0, x - 18.2) * 0.36 * eastRiseMask;

  // Rising South hillside behind Zone E0–E5 (z > 13.5)
  const southRise =
    smoothstep(12.6, 15.6, z) * 3.6 +
    Math.max(0, z - 13.8) * 0.34;

  // Rising South-West hillside behind Left Wing E7–E12 (x < -21, z > 0.5)
  const swZMask = smoothstep(-1.2, 4.5, z);
  const swRise =
    smoothstep(-20.4, -23.5, x) * 4.2 * swZMask +
    Math.max(0, -21.5 - x) * 0.3 * swZMask;

  // Organic mountain slope undulation outside the built venue bowl
  const outerMask = Math.max(
    smoothstep(16, 22, x),
    smoothstep(12, 17, z),
    smoothstep(-18, -24, x),
    smoothstep(-14, -20, z)
  );
  const undulation =
    (Math.sin(x * 0.11 + z * 0.08) * 1.15 + Math.cos(x * 0.07 - z * 0.13) * 0.85) * outerMask;

  return (
    baseBowl -
    northDropDepth * northDropFactor -
    westDropDepth +
    eastRise +
    southRise +
    swRise +
    undulation
  );
}

/**
 * Strict spatial clearance guard ensuring ZERO surrounding conifer trees ever overlap
 * any seating deck, stage, awning, staircase, or audience sightline!
 */
function isInsideVenueClearance(x: number, z: number): boolean {
  // Stage + Extended Fore-Stage + Promenade + Center A/B/D/E bowl (generous margin so ZERO tree crowns encroach on Zone E / E7–E12!)
  if (x > -16.5 && x < 21.0 && z > -21.2 && z < 18.0) return true;
  // Keep panoramic north valley sightline right behind extended stage clean of pointy background cones!
  if (x > -13.5 && x < 12.0 && z > -36.0 && z <= -18.0) return true;
  // Upper Terrace Zone C (north-east) + Zone C sightline corridor
  if (x > 6.8 && x < 14.5 && z > -20.5 && z < -13.0) return true;
  // Left Wing: A3 hammock net, A4–A6, B5–B12, E7–E12 (extra 4.5m crown buffer so ZERO dark pine crowns block Zone E / E7–E12 orbit views!)
  if (x > -26.5 && x < -4.0 && z > -16.0 && z < 15.5) return true;
  // Immediate west cliff overlook corridor right in front of A3 & A6 so view into mist stays open
  if (x > -25.0 && x < -14.0 && z > -21.5 && z <= -12.0) return true;
  // Keep space around hero left cliffside pine (-6.35, -15.45)
  if (Math.hypot(x + 6.35, z + 15.45) < 5.2) return true;
  return false;
}

/**
 * Generates a 360° undulating panoramic mountain ridge band so there are NEVER hard
 * rectangular cutoffs from any orbit angle — including a signature Tam Đảo peak
 * rising cleanly behind the stage (-Z) just like real-life venue photography.
 */
function buildPanoramicRidgeGeometry(
  radius: number,
  baseY: number,
  avgHeight: number,
  seed: number,
  includeHeroPeak = false
) {
  const segs = 192;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const angle = u * Math.PI * 2;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius; // angle 0 = -Z (directly behind stage!)

    const wave =
      0.56 +
      0.2 * Math.sin(angle * 3.0 + seed) +
      0.13 * Math.cos(angle * 6.0 + seed * 1.7) +
      0.07 * Math.sin(angle * 11.0 + seed * 2.9) +
      0.045 * Math.cos(angle * 19.0 + seed * 0.8) +
      0.025 * Math.sin(angle * 31.0 + seed * 1.3);

    // Subtle iconic Tam Đảo rounded mountain ridge rising gently behind the stage (-Z)
    const distFromNorth = Math.min(angle, Math.PI * 2 - angle);
    const heroPeak = includeHeroPeak
      ? Math.exp(-Math.pow((distFromNorth - 0.04) / 0.17, 2)) * (avgHeight * 0.42)
      : 0;

    // Gentle valley amphitheater framing on all sides without jagged spikes
    const valleyEmphasis = 0.74 + 0.24 * Math.cos(angle + 0.35);
    const topY = baseY + avgHeight * wave * valleyEmphasis + heroPeak;
    const bottomY = baseY - 38;

    positions.push(x, bottomY, z);
    uvs.push(u, 0);

    positions.push(x, topY, z);
    uvs.push(u, 1);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Unit-height tapered highland pine trunk BufferGeometry (1 draw call for entire forest).
 */
function buildConiferTrunkGeometry() {
  const radialSegs = 6;
  const heightSegs = 4;
  const positions: number[] = [];
  const indices: number[] = [];
  const trunkTopY = 0.74;

  for (let j = 0; j <= heightSegs; j++) {
    const v = j / heightSegs;
    const y = v * trunkTopY;
    const r = THREE.MathUtils.lerp(1.0, 0.2, v);
    const bendX = Math.sin(v * Math.PI) * 0.18;
    const bendZ = Math.cos(v * Math.PI * 0.8) * 0.12 - 0.12;
    for (let i = 0; i <= radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      positions.push(bendX + Math.cos(a) * r, y, bendZ + Math.sin(a) * r);
    }
  }
  const stride = radialSegs + 1;
  for (let j = 0; j < heightSegs; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic multi-tier botanical Tam Đảo highland pine crown BufferGeometry using radial feathered
 * alpha-masked pine bough cards + soft dome vertex normals + baked AO (eliminates blocky low-poly cones
 * completely in bright daylight while still rendering all 106 trees in ONE single GPU draw call!).
 */
function buildConiferCrownGeometry() {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vIdx = 0;

  const pushCard = (
    cx: number,
    cy: number,
    cz: number,
    ux: number,
    uy: number,
    uz: number,
    vx: number,
    vy: number,
    vz: number,
    aoBottom: number,
    aoTop: number
  ) => {
    const corners = [
      { su: -1, sv: -1, u: 0, v: 0, ao: aoBottom },
      { su: 1, sv: -1, u: 1, v: 0, ao: aoBottom },
      { su: 1, sv: 1, u: 1, v: 1, ao: aoTop },
      { su: -1, sv: 1, u: 0, v: 1, ao: aoTop },
    ];
    for (const c of corners) {
      const px = cx + ux * c.su + vx * c.sv;
      const py = cy + uy * c.su + vy * c.sv;
      const pz = cz + uz * c.su + vz * c.sv;
      positions.push(px, py, pz);
      // Smooth outward-and-upward botanical dome normal so low morning sunlight models foliage volume softly!
      const nLen = Math.hypot(px, (py - 0.35) * 0.85 + 0.38, pz) || 1;
      normals.push(px / nLen, ((py - 0.35) * 0.85 + 0.38) / nLen, pz / nLen);
      uvs.push(c.u, c.v);
      colors.push(c.ao * 0.96, c.ao * 1.04, c.ao * 0.92);
    }
    indices.push(vIdx, vIdx + 1, vIdx + 2, vIdx, vIdx + 2, vIdx + 3);
    vIdx += 4;
  };

  // 7 staggered tiers of gently drooping feathery highland pine boughs spiraling up the trunk
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const frac = t / (tiers - 1);
    const yTier = 0.25 + frac * 0.67;
    // Natural irregular alpine pine silhouette (broad breezy lower boughs tapering to a soft tufted top)
    const tierRad = (1.12 - frac * 0.68) * (0.92 + 0.14 * Math.sin(t * 2.1));
    const cardsInTier = t >= 5 ? 3 : 4;
    const baseAngle = t * 1.24;

    for (let k = 0; k < cardsInTier; k++) {
      const a = baseAngle + (k / cardsInTier) * Math.PI * 2 + ((t + k) % 2 === 0 ? 0.16 : -0.14);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Tangential axis (horizontal width of pine bough frond)
      const tx = -sa;
      const tz = ca;
      const halfW = tierRad * (0.68 + ((t + k) % 3) * 0.08);
      const halfH = 0.095 + (1 - frac) * 0.04;
      const reach = tierRad * (0.44 + ((k * 3 + t) % 2) * 0.12);
      const droop = -0.032 - (1 - frac) * 0.025;
      const tiltOut = 0.42 * halfW;

      // 1. Gently pitched outward-sloping horizontal pine bough frond
      pushCard(
        ca * reach,
        yTier + droop * 0.5,
        sa * reach,
        tx * halfW,
        0,
        tz * halfW,
        -ca * tiltOut,
        halfH,
        -sa * tiltOut,
        0.52 + frac * 0.34,
        0.78 + frac * 0.32
      );

      // 2. Intersecting vertical-angled bough tuft for lush 3D volume from low eye-level angles!
      if (k % 2 === 0) {
        const perpW = tierRad * 0.56;
        pushCard(
          ca * (reach * 0.72),
          yTier + 0.018,
          sa * (reach * 0.72),
          ca * perpW,
          droop * 0.55,
          sa * perpW,
          tx * 0.06,
          halfH * 1.12,
          tz * 0.06,
          0.56 + frac * 0.3,
          0.84 + frac * 0.28
        );
      }
    }
  }

  // Soft feathery 3-card crown apex tuft (zero pointy triangle spike!)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI + 0.35;
    pushCard(
      0,
      0.935,
      0,
      Math.cos(a) * 0.46,
      0,
      Math.sin(a) * 0.46,
      0,
      0.105,
      0,
      0.82,
      1.08
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Soft organic sea-of-clouds CanvasTexture (no harsh rectangular plane edges!)
 */
function createCloudSeaTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const rnd = createSeededRng(424242);
  for (let i = 0; i < 64; i++) {
    const x = 90 + rnd() * 332;
    const y = 90 + rnd() * 332;
    const r = 42 + rnd() * 88;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const a = 0.08 + rnd() * 0.14;
    g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
    g.addColorStop(0.55, `rgba(255, 255, 255, ${a * 0.45})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smooth circular edge vignette so the cloud layer dissolves seamlessly into mist
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(256, 256, 70, 256, 256, 250);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.65, 'rgba(255,255,255,0.65)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Wispy horizontal Tam Đảo mountain mist veil texture (layered soft cloud puffs with 0% edge alpha!).
 */
function createMistBankTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  const rnd = createSeededRng(88421);
  for (let i = 0; i < 42; i++) {
    const x = 68 + rnd() * 376;
    const y = 52 + rnd() * 152;
    const rx = 56 + rnd() * 98;
    const ry = 28 + rnd() * 54;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    const a = 0.08 + rnd() * 0.13;
    g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
    g.addColorStop(0.5, `rgba(255, 255, 255, ${a * 0.42})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Elliptical zero-seam alpha feathering
  ctx.globalCompositeOperation = 'destination-in';
  ctx.save();
  ctx.translate(256, 128);
  ctx.scale(1, 0.5);
  const mask = ctx.createRadialGradient(0, 0, 32, 0, 0, 248);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.58, 'rgba(255,255,255,0.68)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(-256, -256, 512, 512);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ForestTreeSpec {
  x: number;
  y: number;
  z: number;
  height: number;
  crownRadius: number;
  trunkRadius: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  shade: number;
  warmth: number;
}

interface ChaletSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  roofH: number;
  rotY: number;
  tint: string;
}

interface WindowStripSpec {
  pos: [number, number, number];
  rotY: number;
  scale: [number, number, number];
  color: string;
}

/**
 * Tam Đảo Mountain Valley Terrain, Procedural Sunset/Twilight Volumetric Sky Dome,
 * 360° Layered Mountain Ridges, Instanced Surrounding Conifer Forest (~106 trees in 2 draw calls),
 * Volumetric Drifting Mountain Mist Banks & Hillside Homestay Village with Glowing Overlook Arches!
 */
export const MountainTerrain = memo(function MountainTerrain() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);

  const valleyLightsRef = useRef<THREE.InstancedMesh>(null);
  const forestTrunksRef = useRef<THREE.InstancedMesh>(null);
  const forestCrownsRef = useRef<THREE.InstancedMesh>(null);
  const chaletBodiesRef = useRef<THREE.InstancedMesh>(null);
  const chaletRoofsRef = useRef<THREE.InstancedMesh>(null);
  const chaletWindowsRef = useRef<THREE.InstancedMesh>(null);
  const streetLampsRef = useRef<THREE.InstancedMesh>(null);
  const cloudLayerARef = useRef<THREE.Mesh>(null);
  const cloudLayerBRef = useRef<THREE.Mesh>(null);
  const cliffMistGroupRef = useRef<THREE.Group>(null);

  const cloudSeaTexture = useMemo(() => createCloudSeaTexture(), []);
  const mistBankTexture = useMemo(() => createMistBankTexture(), []);
  const coniferTrunkGeo = useMemo(() => buildConiferTrunkGeometry(), []);
  const coniferCrownGeo = useMemo(() => buildConiferCrownGeometry(), []);

  // === SURROUNDING TAM ĐẢO CONIFER FOREST (~106 desktop / ~96 mobile — strictly 2 draw calls!) ===
  const forestTrees = useMemo<ForestTreeSpec[]>(() => {
    const rnd = createSeededRng(202607);
    const list: ForestTreeSpec[] = [];

    const addZoneTrees = (
      targetCount: number,
      xMin: number,
      xMax: number,
      zMin: number,
      zMax: number,
      hMin: number,
      hMax: number,
      minSpacing = 2.45,
      yOffsetBias = 0
    ) => {
      let placed = 0;
      let attempts = 0;
      while (placed < targetCount && attempts < targetCount * 18) {
        attempts++;
        const x = xMin + rnd() * (xMax - xMin);
        const z = zMin + rnd() * (zMax - zMin);
        if (isInsideVenueClearance(x, z)) continue;

        let tooClose = false;
        for (let i = 0; i < list.length; i++) {
          const dx = list[i].x - x;
          const dz = list[i].z - z;
          if (dx * dx + dz * dz < minSpacing * minSpacing) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const groundY = getTerrainHeight(x, z) + yOffsetBias;
        let height = hMin + rnd() * (hMax - hMin);
        // Keep central north valley right behind stage slightly lower so iconic distant Tam Đảo peak shines cleanly!
        if (z < -18 && Math.abs(x) < 5.2 && z > -26) {
          height = Math.min(height, 10.2);
        }
        const crownRadius = (2.15 + rnd() * 1.15) * (height / 13.0);
        const trunkRadius = 0.16 + rnd() * 0.1;

        list.push({
          x,
          y: groundY - 0.55, // firmly rooted into slope
          z,
          height,
          crownRadius,
          trunkRadius,
          rotY: rnd() * Math.PI * 2,
          tiltX: (rnd() - 0.5) * 0.06,
          tiltZ: (rnd() - 0.5) * 0.06,
          shade: 0.76 + rnd() * 0.42,
          warmth: rnd(),
        });
        placed++;
      }
    };

    const isMobile = graphicsQuality === 'MOBILE';
    // 1. Behind Zone D (+X hillside right behind orange awning & D3–D10)
    addZoneTrees(isMobile ? 25 : 28, 19.0, 36.0, -22.0, 12.0, 11.5, 17.5, 2.65);
    // 2. Behind Zone C (North-East ridge behind C upper terrace)
    addZoneTrees(isMobile ? 12 : 14, 12.8, 28.0, -28.0, -16.0, 11.0, 16.5, 2.6);
    // 3. Behind Zone E (South hillside behind E0–E5 + curving SE to seamlessly join Zone D forest!)
    addZoneTrees(isMobile ? 24 : 26, -24.0, 20.0, 14.8, 30.0, 11.5, 17.5, 2.75);
    // 4. Behind Left Wing E7–E12 & B7–B12 (South-West mountain slope)
    addZoneTrees(isMobile ? 14 : 16, -32.0, -22.0, -3.8, 18.0, 11.5, 16.8, 2.6);
    // 5. Left Cliff Slope (rising majestically out of misty west cliff below A3/A6!)
    addZoneTrees(isMobile ? 10 : 11, -34.0, -15.5, -26.0, 1.8, 9.5, 14.5, 2.9, -0.4);
    // 6. North Cliff Slope (rising out of the deep north valley slope behind stage!)
    addZoneTrees(isMobile ? 11 : 11, -18.0, 18.0, -34.0, -19.2, 9.5, 14.8, 2.85, -0.35);

    return list;
  }, [graphicsQuality]);

  useEffect(() => {
    const trunkMesh = forestTrunksRef.current;
    const crownMesh = forestCrownsRef.current;
    if (!trunkMesh || !crownMesh) return;

    const dummy = new THREE.Object3D();
    const crownColor = new THREE.Color();
    const trunkColor = new THREE.Color();

    forestTrees.forEach((tr, i) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(tr.tiltX, tr.rotY, tr.tiltZ);
      dummy.scale.set(tr.trunkRadius, tr.height, tr.trunkRadius);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);
      trunkColor.setRGB(
        0.85 + tr.warmth * 0.25,
        0.82 + tr.warmth * 0.22,
        0.78 + tr.warmth * 0.2
      );
      trunkMesh.setColorAt(i, trunkColor);

      dummy.scale.set(tr.crownRadius, tr.height, tr.crownRadius);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(i, dummy.matrix);
      // Subtle per-tree organic foliage variation (multiplied with mood material color + vertex AO!)
      crownColor.setRGB(
        tr.shade * (0.9 + tr.warmth * 0.16),
        tr.shade * (0.96 + (1 - tr.warmth) * 0.14),
        tr.shade * (0.88 + (1 - tr.warmth) * 0.18)
      );
      crownMesh.setColorAt(i, crownColor);
    });

    trunkMesh.instanceMatrix.needsUpdate = true;
    if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
  }, [forestTrees]);

  // === VOLUMETRIC DRIFTING TAM ĐẢO MOUNTAIN MIST BANKS ("Sương Mù" — Left Cliff & Stage Valley) ===
  const mistBanks = useMemo(
    () => [
      // Left cliff mist banks (x = -14..-28, y = -3..7, z = -18..4)
      { pos: [-14.8, 1.8, -15.6] as [number, number, number], rotY: 0.44, scale: [18.5, 8.8, 1] as [number, number, number], kind: 'stage-blue' as const, phase: 0.0, drift: 1.5, speed: 0.085 },
      { pos: [-17.6, 4.4, -12.8] as [number, number, number], rotY: 0.72, scale: [19.0, 9.2, 1] as [number, number, number], kind: 'stage-blue' as const, phase: 1.1, drift: 1.7, speed: 0.075 },
      { pos: [-21.5, 0.4, -16.2] as [number, number, number], rotY: 0.56, scale: [23.0, 10.6, 1] as [number, number, number], kind: 'slate' as const, phase: 2.0, drift: 2.1, speed: 0.068 },
      { pos: [-19.4, 2.8, -5.8] as [number, number, number], rotY: 1.28, scale: [19.5, 9.0, 1] as [number, number, number], kind: 'slate' as const, phase: 2.8, drift: 1.4, speed: 0.09 },
      { pos: [-24.5, 5.8, -8.5] as [number, number, number], rotY: 1.05, scale: [22.0, 10.2, 1] as [number, number, number], kind: 'soft' as const, phase: 3.5, drift: 2.2, speed: 0.065 },
      { pos: [-26.2, -1.8, -14.2] as [number, number, number], rotY: 0.82, scale: [26.0, 11.4, 1] as [number, number, number], kind: 'slate' as const, phase: 4.3, drift: 2.4, speed: 0.06 },
      { pos: [-22.8, 1.5, 2.2] as [number, number, number], rotY: 1.42, scale: [18.0, 8.2, 1] as [number, number, number], kind: 'soft' as const, phase: 5.1, drift: 1.6, speed: 0.078 },
      { pos: [-15.8, -2.6, -11.5] as [number, number, number], rotY: 0.96, scale: [21.0, 9.6, 1] as [number, number, number], kind: 'stage-blue' as const, phase: 5.8, drift: 1.8, speed: 0.072 },
      // Behind-stage valley mist banks (z = -18..-34, y = -5..6)
      { pos: [-10.5, 2.2, -21.2] as [number, number, number], rotY: 0.22, scale: [24.0, 10.8, 1] as [number, number, number], kind: 'stage-blue' as const, phase: 0.6, drift: 2.0, speed: 0.07 },
      { pos: [0.5, 3.6, -23.8] as [number, number, number], rotY: 0.04, scale: [27.0, 11.6, 1] as [number, number, number], kind: 'soft' as const, phase: 1.7, drift: 2.5, speed: 0.062 },
      { pos: [11.2, 1.8, -22.4] as [number, number, number], rotY: -0.26, scale: [23.0, 10.0, 1] as [number, number, number], kind: 'warm-edge' as const, phase: 2.6, drift: 1.9, speed: 0.074 },
      { pos: [-13.0, -3.6, -27.5] as [number, number, number], rotY: 0.34, scale: [30.0, 12.8, 1] as [number, number, number], kind: 'slate' as const, phase: 3.9, drift: 2.8, speed: 0.055 },
      { pos: [2.5, -4.4, -31.0] as [number, number, number], rotY: -0.08, scale: [34.0, 13.5, 1] as [number, number, number], kind: 'slate' as const, phase: 4.8, drift: 3.1, speed: 0.05 },
      { pos: [14.5, 4.8, -28.5] as [number, number, number], rotY: -0.32, scale: [26.0, 11.0, 1] as [number, number, number], kind: 'soft' as const, phase: 5.5, drift: 2.3, speed: 0.064 },
    ],
    []
  );

  // === REALISTIC TAM ĐẢO HILLSIDE TOWN / HOMESTAY VILLAGE CLUSTERS BELOW LEFT & NORTH CLIFF ===
  // (y = -11..-22, x = -22..-58, z = -12..-52 — matching Photo 6 bottom-left!)
  const { chalets, chaletWindows, streetLamps } = useMemo(() => {
    const rnd = createSeededRng(73915);
    const chaletList: ChaletSpec[] = [];
    const windowList: WindowStripSpec[] = [];
    const lampList: Array<{ pos: [number, number, number]; scale: number; phase: number; warmth: number }> = [];

    // 4 terraced Tam Đảo hillside homestay clusters clinging to the misty west & north-west cliff
    const clusters = [
      { cx: -27.5, cz: -17.5, cy: -12.6, spreadX: 6.5, spreadZ: 6.2, count: 9, yaw: 0.62 },
      { cx: -37.0, cz: -26.5, cy: -15.6, spreadX: 9.0, spreadZ: 8.5, count: 10, yaw: 0.54 },
      { cx: -48.5, cz: -36.0, cy: -19.2, spreadX: 10.5, spreadZ: 10.0, count: 9, yaw: 0.48 },
      { cx: -32.0, cz: -43.0, cy: -17.8, spreadX: 11.0, spreadZ: 9.0, count: 8, yaw: 0.24 },
    ];

    const chaletTints = ['#D8DCE6', '#E4E6EE', '#CCD2DF', '#EAECEF', '#D4DBE6'];
    const winColors = ['#FFE2A0', '#FFD27A', '#FFF2CC', '#FFBD5E', '#BCEBFF'];

    for (const cl of clusters) {
      for (let i = 0; i < cl.count; i++) {
        const x = THREE.MathUtils.clamp(cl.cx + (rnd() - 0.5) * cl.spreadX * 2, -57.5, -22.2);
        const z = THREE.MathUtils.clamp(cl.cz + (rnd() - 0.5) * cl.spreadZ * 2, -51.5, -12.2);
        const y = THREE.MathUtils.clamp(cl.cy + (rnd() - 0.5) * 3.4, -21.8, -11.2);
        const w = 1.9 + rnd() * 2.4;
        const h = 1.45 + rnd() * 1.9;
        const d = 1.5 + rnd() * 1.6;
        const roofH = 0.75 + rnd() * 0.95;
        const rotY = cl.yaw + (rnd() - 0.5) * 0.45;

        chaletList.push({
          x,
          y,
          z,
          w,
          h,
          d,
          roofH,
          rotY,
          tint: chaletTints[Math.floor(rnd() * chaletTints.length)],
        });

        // 2 glowing warm window / balcony light strips on the audience-facing side of each chalet
        const strips = rnd() > 0.3 ? 2 : 1;
        const fwdX = Math.sin(rotY);
        const fwdZ = Math.cos(rotY);
        const rightX = Math.cos(rotY);
        const rightZ = -Math.sin(rotY);
        for (let sIdx = 0; sIdx < strips; sIdx++) {
          const levelY = y + h * (0.34 + sIdx * 0.36);
          const lat = (rnd() - 0.5) * w * 0.14;
          const out = d * 0.52;
          windowList.push({
            pos: [x + fwdX * out + rightX * lat, levelY, z + fwdZ * out + rightZ * lat],
            rotY,
            scale: [w * (0.58 + rnd() * 0.24), 0.14 + rnd() * 0.08, 0.06],
            color: winColors[Math.floor(rnd() * winColors.length)],
          });
        }
      }
    }

    // 2 sinuous Tam Đảo hillside street-lamp ribbons curving through the misty village roads
    const roadPaths = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-22.5, -11.6, -13.2),
        new THREE.Vector3(-27.8, -13.1, -18.8),
        new THREE.Vector3(-34.6, -15.4, -24.5),
        new THREE.Vector3(-42.5, -17.8, -32.2),
        new THREE.Vector3(-51.8, -20.5, -41.5),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-24.2, -14.2, -26.0),
        new THREE.Vector3(-31.5, -16.4, -33.5),
        new THREE.Vector3(-39.2, -18.4, -41.8),
        new THREE.Vector3(-47.5, -21.0, -49.5),
      ]),
    ];

    const perRoad = graphicsQuality === 'MOBILE' ? 16 : 26;
    for (const curve of roadPaths) {
      for (let i = 0; i < perRoad; i++) {
        const t = i / (perRoad - 1);
        const pt = curve.getPoint(t);
        lampList.push({
          pos: [
            pt.x + (rnd() - 0.5) * 0.45,
            pt.y + 0.36 + (rnd() - 0.5) * 0.18,
            pt.z + (rnd() - 0.5) * 0.45,
          ],
          scale: 0.72 + rnd() * 0.42,
          phase: rnd() * Math.PI * 2,
          warmth: rnd(),
        });
      }
    }

    return { chalets: chaletList, chaletWindows: windowList, streetLamps: lampList };
  }, [graphicsQuality]);

  // Populate chalet silhouette bodies + pitched roofs (always mounted across all lighting moods)
  useEffect(() => {
    const bodyMesh = chaletBodiesRef.current;
    const roofMesh = chaletRoofsRef.current;
    if (!bodyMesh || !roofMesh) return;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    chalets.forEach((ch, i) => {
      // Extend body slightly down into cliff slope so chalets look solidly terraced, never floating!
      const foundationDrop = 2.4;
      const totalH = ch.h + foundationDrop;
      dummy.position.set(ch.x, ch.y + ch.h * 0.5 - foundationDrop * 0.5, ch.z);
      dummy.rotation.set(0, ch.rotY, 0);
      dummy.scale.set(ch.w, totalH, ch.d);
      dummy.updateMatrix();
      bodyMesh.setMatrixAt(i, dummy.matrix);
      col.set(ch.tint);
      bodyMesh.setColorAt(i, col);

      // Pitched alpine chalet roof pyramid
      dummy.position.set(ch.x, ch.y + ch.h + ch.roofH * 0.5, ch.z);
      dummy.rotation.set(0, ch.rotY + Math.PI / 4, 0);
      dummy.scale.set(ch.w * 0.84, ch.roofH, ch.d * 0.84);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(i, dummy.matrix);
    });
    bodyMesh.instanceMatrix.needsUpdate = true;
    if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    roofMesh.instanceMatrix.needsUpdate = true;
  }, [chalets]);

  // Distant warm glowing Tam Đảo valley town & homestay lights below the cliff
  const valleyCount = graphicsQuality === 'MOBILE' ? 160 : 420;
  const valleyOpacity = LIGHTING_CONFIGS[lightingMood].valleyLightsOpacity;
  const showValleyLights = valleyOpacity > 0.02;

  // Populate glowing chalet window strips & street-lamp ribbons (remount-safe on showValleyLights!)
  useEffect(() => {
    const winMesh = chaletWindowsRef.current;
    const lampMesh = streetLampsRef.current;
    if (!showValleyLights) return;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    if (winMesh) {
      chaletWindows.forEach((w, i) => {
        dummy.position.set(...w.pos);
        dummy.rotation.set(0, w.rotY, 0);
        dummy.scale.set(...w.scale);
        dummy.updateMatrix();
        winMesh.setMatrixAt(i, dummy.matrix);
        col.set(w.color);
        winMesh.setColorAt(i, col);
      });
      winMesh.instanceMatrix.needsUpdate = true;
      if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
    }

    if (lampMesh) {
      streetLamps.forEach((lp, i) => {
        dummy.position.set(...lp.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(lp.scale);
        dummy.updateMatrix();
        lampMesh.setMatrixAt(i, dummy.matrix);
      });
      lampMesh.instanceMatrix.needsUpdate = true;
    }
  }, [chaletWindows, streetLamps, showValleyLights]);

  const streetLampGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const phases = new Float32Array(streetLamps.length);
    const warmths = new Float32Array(streetLamps.length);
    streetLamps.forEach((lp, i) => {
      phases[i] = lp.phase;
      warmths[i] = lp.warmth;
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    geo.setAttribute('aWarmth', new THREE.InstancedBufferAttribute(warmths, 1));
    return geo;
  }, [streetLamps]);

  const streetLampMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0.85 },
        },
        vertexShader: `
          attribute float aPhase;
          attribute float aWarmth;
          uniform float uTime;
          varying vec2 vUv;
          varying float vTwinkle;
          varying float vWarmth;
          void main() {
            vUv = uv;
            vWarmth = aWarmth;
            vTwinkle = 0.68 + 0.32 * sin(uTime * 2.1 + aPhase);
            vec3 center = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            float sz = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2])) * (0.92 + 0.12 * vTwinkle);
            vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
            vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vec3 worldPos = center + (camRight * position.x + camUp * position.y) * sz;
            gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying vec2 vUv;
          varying float vTwinkle;
          varying float vWarmth;
          void main() {
            float d = length(vUv - vec2(0.5)) * 2.0;
            if (d > 1.0) discard;
            float core = exp(-d * d * 18.0);
            float glow = exp(-d * d * 4.2) * 0.55;
            vec3 col = mix(vec3(1.0, 0.72, 0.30), vec3(1.0, 0.91, 0.66), vWarmth);
            col = mix(col, vec3(1.0, 0.98, 0.90), clamp(core, 0.0, 1.0));
            gl_FragColor = vec4(col, (core + glow) * vTwinkle * uOpacity);
          }
        `,
      }),
    []
  );

  const skyUniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(LIGHTING_CONFIGS.sunset.skyTop) },
      uMid: { value: new THREE.Color(LIGHTING_CONFIGS.sunset.skyMid) },
      uBottom: { value: new THREE.Color(LIGHTING_CONFIGS.sunset.skyBottom) },
      uSunsetWeight: { value: 1.0 },
      uNightWeight: { value: 0.0 },
      uDayWeight: { value: 0.0 },
      uTime: { value: 0.0 },
    }),
    []
  );

  const starUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.35 },
    }),
    []
  );

  const ridgeUniforms = useMemo(
    () => [
      {
        uPeakColor: { value: new THREE.Color('#273558') },
        uMistColor: { value: new THREE.Color('#8A86A8') },
      },
      {
        uPeakColor: { value: new THREE.Color('#4A5C88') },
        uMistColor: { value: new THREE.Color('#B599B2') },
      },
      {
        uPeakColor: { value: new THREE.Color('#697CA6') },
        uMistColor: { value: new THREE.Color('#E3B6A6') },
      },
    ],
    []
  );

  const targetTop = useMemo(() => new THREE.Color(), []);
  const targetMid = useMemo(() => new THREE.Color(), []);
  const targetBottom = useMemo(() => new THREE.Color(), []);
  const tmpA = useMemo(() => new THREE.Color(), []);
  const tmpB = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const cfg = LIGHTING_CONFIGS[lightingMood];
    const t = Math.min(1, delta * 2.6);
    const elapsed = state.clock.elapsedTime;

    targetTop.set(cfg.skyTop);
    targetMid.set(cfg.skyMid);
    targetBottom.set(cfg.skyBottom);
    skyUniforms.uTop.value.lerp(targetTop, t);
    skyUniforms.uMid.value.lerp(targetMid, t);
    skyUniforms.uBottom.value.lerp(targetBottom, t);
    skyUniforms.uSunsetWeight.value = THREE.MathUtils.lerp(
      skyUniforms.uSunsetWeight.value,
      lightingMood === 'sunset' ? 1 : 0,
      t
    );
    skyUniforms.uNightWeight.value = THREE.MathUtils.lerp(
      skyUniforms.uNightWeight.value,
      lightingMood === 'night' ? 1 : 0,
      t
    );
    skyUniforms.uDayWeight.value = THREE.MathUtils.lerp(
      skyUniforms.uDayWeight.value,
      lightingMood === 'day' ? 1 : 0,
      t
    );
    skyUniforms.uTime.value = elapsed;

    starUniforms.uTime.value = elapsed;
    starUniforms.uOpacity.value = THREE.MathUtils.lerp(
      starUniforms.uOpacity.value,
      cfg.starsOpacity,
      t
    );
    streetLampMat.uniforms.uTime.value = elapsed;
    streetLampMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      streetLampMat.uniforms.uOpacity.value,
      cfg.valleyLightsOpacity * 0.88,
      t
    );

    // Smooth atmospheric color targets for the 3 panoramic Tam Đảo mountain ridge layers
    const ridgePalette =
      lightingMood === 'sunset'
        ? [
            ['#1C2B42', '#7C87AB'],
            ['#475C85', '#B9A3BC'],
            ['#6E82AB', '#E8BBA5'],
          ]
        : lightingMood === 'day'
          ? [
              ['#3D6550', '#CFE0E8'],
              ['#5D859B', '#E7E9E6'],
              ['#8EAAC0', '#FAECD8'],
            ]
          : [
              ['#0D1B35', '#1C3562'],
              ['#122548', '#244172'],
              ['#18305A', '#2E5084'],
            ];

    ridgePalette.forEach(([peakHex, mistHex], idx) => {
      tmpA.set(peakHex);
      tmpB.set(mistHex);
      ridgeUniforms[idx].uPeakColor.value.lerp(tmpA, t);
      ridgeUniforms[idx].uMistColor.value.lerp(tmpB, t);
    });

    // Gentle drift for the Tam Đảo sea of clouds & volumetric cliffside mountain mist banks
    if (cloudLayerARef.current) {
      cloudLayerARef.current.position.x = -12 + Math.sin(elapsed * 0.04) * 5.5;
    }
    if (cloudLayerBRef.current) {
      cloudLayerBRef.current.position.x = 6 + Math.cos(elapsed * 0.032) * 6.5;
    }
    if (cliffMistGroupRef.current) {
      cliffMistGroupRef.current.children.forEach((child, idx) => {
        const spec = mistBanks[idx];
        if (!spec) return;
        child.position.x = spec.pos[0] + Math.sin(elapsed * spec.speed + spec.phase) * spec.drift;
        child.position.y = spec.pos[1] + Math.cos(elapsed * (spec.speed * 0.85) + spec.phase) * 0.42;
        child.position.z = spec.pos[2] + Math.sin(elapsed * (spec.speed * 0.65) + spec.phase * 1.3) * (spec.drift * 0.45);
      });
    }
    // Animate occasional delicate shooting stars across the starry Tam Đảo night sky
    if (shootingStarGroupRef.current && lightingMood === 'night') {
      shootingStarGroupRef.current.children.forEach((child, idx) => {
        const st = shootingStars[idx];
        if (!st) return;
        const cycle = (elapsed + st.offset) % st.period;
        if (cycle < st.dur) {
          const u = cycle / st.dur;
          child.visible = true;
          child.position.copy(st.start).addScaledVector(st.dir, u);
          const fade = Math.sin(u * Math.PI);
          child.scale.set(0.35 + fade * 0.65, 1, 1);
          const mesh = child as THREE.Mesh;
          if (mesh.material instanceof THREE.MeshBasicMaterial) {
            mesh.material.opacity = fade * 0.88;
          }
        } else {
          child.visible = false;
        }
      });
    }
  });

  // Smooth continuous hillside terrain matching getTerrainHeight(x, z)
  const terrainGeometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(190, 190, 80, 80);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getTerrainHeight(x, z));
    }
    geom.computeVertexNormals();
    return geom;
  }, []);

  // 3 Seamless 360° Panoramic Tam Đảo Mountain Ridges
  const mountainRings = useMemo(
    () => [
      buildPanoramicRidgeGeometry(88, -11.5, 15.5, 0.7, true),
      buildPanoramicRidgeGeometry(118, -10.5, 22.0, 2.3, false),
      buildPanoramicRidgeGeometry(146, -8.5, 27.0, 4.1, false),
    ],
    []
  );

  // Soft twinkling starfield with per-star phase, size & jewel color tint (1,400 sparkling stars in Night!)
  const starsGeometry = useMemo(() => {
    const count = graphicsQuality === 'MOBILE' ? 480 : 1400;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const tints = new Float32Array(count);
    const rnd = createSeededRng(9001);
    for (let i = 0; i < count; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(0.06 + rnd() * 0.94);
      const r = 148;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      // Mix of crisp pinpoint stardust + occasional bright jewel-like 4-point beacon stars!
      const isHeroStar = i % 19 === 0;
      scales[i] = isHeroStar ? 5.2 + rnd() * 4.4 : 1.5 + Math.pow(rnd(), 2.0) * 4.6;
      phases[i] = rnd() * Math.PI * 2;
      tints[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    g.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));
    return g;
  }, [graphicsQuality]);

  // Occasional delicate Shooting Stars ("Sao băng") streaking gracefully across the starry Tam Đảo night sky!
  const shootingStarGroupRef = useRef<THREE.Group>(null);
  const shootingStars = useMemo(
    () => [
      { start: new THREE.Vector3(-42, 48, -112), dir: new THREE.Vector3(24, -14, -4), period: 9.5, offset: 1.5, dur: 1.35 },
      { start: new THREE.Vector3(38, 54, -108), dir: new THREE.Vector3(-26, -15, -3), period: 13.0, offset: 6.2, dur: 1.45 },
      { start: new THREE.Vector3(-12, 62, -118), dir: new THREE.Vector3(18, -18, 2), period: 16.5, offset: 11.4, dur: 1.25 },
    ],
    []
  );

  useEffect(() => {
    const mesh = valleyLightsRef.current;
    if (!mesh || !showValleyLights) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const rnd = createSeededRng(31415);
    const palette = ['#FFE09E', '#FFF4D4', '#FFB34D', '#FFCC70', '#A5F3FC', '#FDE68A'];
    for (let i = 0; i < valleyCount; i++) {
      const onWest = i % 3 === 0;
      const x = onWest ? -25 - rnd() * 62 : (rnd() - 0.5) * 124;
      const z = onWest ? -62 + rnd() * 72 : -23 - rnd() * 76;
      const y = -10.5 - rnd() * 14;
      dummy.position.set(x, y, z);
      const sc = 0.14 + Math.pow(rnd(), 1.6) * 0.42;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(palette[Math.floor(rnd() * palette.length)]);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [valleyCount, showValleyLights]);

  useEffect(() => {
    return () => {
      cloudSeaTexture.dispose();
      mistBankTexture.dispose();
      coniferTrunkGeo.dispose();
      coniferCrownGeo.dispose();
      streetLampMat.dispose();
      terrainGeometry.dispose();
      mountainRings.forEach((g) => g.dispose());
    };
  }, [
    cloudSeaTexture,
    mistBankTexture,
    coniferTrunkGeo,
    coniferCrownGeo,
    streetLampMat,
    terrainGeometry,
    mountainRings,
  ]);

  useEffect(() => {
    return () => {
      starsGeometry.dispose();
    };
  }, [starsGeometry]);

  useEffect(() => {
    return () => {
      streetLampGeo.dispose();
    };
  }, [streetLampGeo]);

  const forestCrownMoodColor =
    lightingMood === 'day' ? '#4C7C42' : lightingMood === 'sunset' ? '#243A26' : '#192E22';
  const forestTrunkMoodColor =
    lightingMood === 'day' ? '#634A36' : lightingMood === 'sunset' ? '#2E2118' : '#1C1612';

  return (
    <group name="MountainTerrainAndSky">
      {/* === PROCEDURAL TAM ĐẢO SKY DOME WITH BACKLIT TWILIGHT / SUNSET CLOUDS === */}
      <mesh scale={[-1, 1, 1]} frustumCulled={false}>
        <sphereGeometry args={[162, 48, 32]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={`
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `}
          fragmentShader={`
            uniform vec3 uTop;
            uniform vec3 uMid;
            uniform vec3 uBottom;
            uniform float uSunsetWeight;
            uniform float uNightWeight;
            uniform float uDayWeight;
            uniform float uTime;
            varying vec3 vWorldPos;

            float hash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }

            float noise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              float a = hash(i);
              float b = hash(i + vec2(1.0, 0.0));
              float c = hash(i + vec2(0.0, 1.0));
              float d = hash(i + vec2(1.0, 1.0));
              return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
            }

            float fbm(vec2 p) {
              float v = 0.0;
              float a = 0.5;
              mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
              for (int i = 0; i < 4; i++) {
                v += a * noise(p);
                p = rot * p * 2.04 + vec2(1.7, 9.2);
                a *= 0.5;
              }
              return v;
            }

            void main() {
              vec3 dir = normalize(vWorldPos);
              float h = dir.y;

              vec3 col;
              if (h >= 0.0) {
                float tMid = smoothstep(0.0, 0.24, h);
                float tTop = pow(clamp(h, 0.0001, 1.0), 0.58);
                col = mix(uBottom, uMid, tMid);
                col = mix(col, uTop, tTop);
              } else {
                col = mix(uBottom, uMid * 0.55, clamp(-h * 2.8, 0.0, 1.0));
              }

              vec2 cloudUV = dir.xz / (max(h, 0.03) + 0.20);
              vec2 drift = vec2(uTime * 0.008, uTime * 0.003);
              float n1 = fbm(cloudUV * vec2(0.55, 1.45) + drift);
              float n2 = fbm(cloudUV * vec2(1.25, 2.8) - drift * 1.4 + vec2(n1 * 0.7));
              float cloudMask = smoothstep(0.36, 0.76, n1 * 0.62 + n2 * 0.45);
              float cloudBand = smoothstep(0.01, 0.12, h) * (1.0 - smoothstep(0.32, 0.72, h));

              vec3 sunDir = normalize(vec3(-0.18, 0.075, -0.98));
              float sunDot = max(0.0001, dot(dir, sunDir));
              float horizonGlow = exp(-abs(h - 0.055) * 11.5);

              if (uSunsetWeight > 0.01) {
                vec3 horizonGold = vec3(1.0, 0.84, 0.56) * pow(sunDot, 2.2) * horizonGlow * 0.68;
                vec3 cloudLit = mix(vec3(0.95, 0.39, 0.58), vec3(1.0, 0.74, 0.50), smoothstep(0.18, 0.92, sunDot));
                cloudLit = mix(cloudLit, vec3(1.0, 0.90, 0.68), smoothstep(0.24, 0.04, h) * 0.68);
                vec3 cloudFinal = mix(vec3(0.30, 0.34, 0.64), cloudLit, smoothstep(0.30, 0.78, n2));

                vec3 sunsetCol = col + horizonGold;
                sunsetCol = mix(sunsetCol, cloudFinal, cloudMask * cloudBand * 0.82);
                float mistBand = exp(-abs(h - 0.005) * 18.0);
                sunsetCol = mix(sunsetCol, vec3(0.76, 0.74, 0.88), mistBand * 0.34 * (1.0 - sunDot * 0.35));
                col = mix(col, sunsetCol, uSunsetWeight);
              }

              if (uNightWeight > 0.01) {
                // Dreamy Starry Alpine Night: Deep Sapphire-Indigo Sky, Soft Milky Way Ribbon, Glowing Moon & Silver-Blue Clouds!
                float northRim = smoothstep(0.05, 0.95, -dir.z) * exp(-abs(h - 0.04) * 8.0);
                vec3 nightCol = col + vec3(0.11, 0.21, 0.42) * northRim;

                // Subtle Luminous Milky Way Nebula Band arching gracefully above the Tam Đảo mountains
                float mwCoord = dir.x * 0.58 + dir.y * 0.66 - dir.z * 0.48;
                float mwBand = exp(-mwCoord * mwCoord * 16.0) * smoothstep(0.08, 0.42, h);
                float mwDust = fbm(dir.xz * 3.4 + vec2(dir.y * 2.2, 1.3));
                float mwClump = smoothstep(0.32, 0.82, mwDust);
                vec3 mwColor = mix(vec3(0.16, 0.22, 0.48), vec3(0.38, 0.34, 0.62), mwClump);
                nightCol += mwColor * mwBand * (0.28 + 0.55 * mwClump) * 0.58;

                // Soft Luminous Alpine Moon & Dreamy Misty Moon-Ring Halo over the Left-North Peaks!
                vec3 moonDir = normalize(vec3(-0.46, 0.34, -0.82));
                float moonDot = max(0.0001, dot(dir, moonDir));
                float moonHalo = pow(moonDot, 14.0) * 0.28 + pow(moonDot, 95.0) * 0.58;
                float moonDisc = smoothstep(0.9987, 0.99935, moonDot);
                // Delicate crescent shadow offset so the moon reads like a romantic glowing crescent!
                vec3 crescentCutDir = normalize(vec3(-0.435, 0.362, -0.824));
                float cutDot = smoothstep(0.9986, 0.9992, dot(dir, crescentCutDir));
                float crescent = max(0.0, moonDisc - cutDot * 0.82);
                nightCol += vec3(0.70, 0.84, 1.0) * moonHalo + vec3(1.0, 0.97, 0.88) * crescent * 1.45;

                // Moonlit misty clouds drifting softly across the night sky
                vec3 nightCloud = mix(vec3(0.09, 0.17, 0.36), vec3(0.32, 0.46, 0.74), n2 * (0.65 + 0.55 * moonDot));
                nightCol = mix(nightCol, nightCloud, cloudMask * cloudBand * 0.46);
                // Warm Tam Đảo valley town glow reflected softly onto the lower mist horizon
                nightCol += vec3(0.22, 0.14, 0.08) * exp(-abs(h) * 18.0) * 0.65;
                col = mix(col, nightCol, uNightWeight);
              }

              if (uDayWeight > 0.01) {
                // Dreamy "Nắng Sớm Tam Đảo" Golden Morning Sun Disc, Mie Glow, Backlit Cumulus & Pearl Horizon Mist!
                vec3 daySunDir = normalize(vec3(0.42, 0.24, -0.87));
                float daySunDot = max(0.0001, dot(dir, daySunDir));
                float sunHalo = pow(daySunDot, 7.0) * 0.48 + pow(daySunDot, 42.0) * 0.72;
                float sunCore = smoothstep(0.9965, 0.9994, daySunDot) * 1.45;
                float dayHorizon = exp(-abs(h - 0.03) * 10.5);

                vec3 dayCol = col;
                // Warm golden-ivory highland horizon atmospheric scattering (matches daytime Tam Đảo valley mist!)
                dayCol = mix(dayCol, vec3(0.99, 0.93, 0.83), dayHorizon * (0.48 + 0.36 * daySunDot));
                dayCol += vec3(1.0, 0.91, 0.72) * sunHalo + vec3(1.0, 0.98, 0.90) * sunCore;

                // Sculpted sunlit cumulus clouds with warm cream-gold backlit rims & soft sky-blue bellies
                vec3 cloudShadow = mix(vec3(0.76, 0.84, 0.93), vec3(0.94, 0.91, 0.86), daySunDot * 0.65);
                vec3 cloudBright = mix(vec3(0.98, 0.98, 0.99), vec3(1.0, 0.95, 0.84), pow(daySunDot, 2.2));
                vec3 dayCloud = mix(cloudShadow, cloudBright, smoothstep(0.28, 0.76, n2));
                dayCol = mix(dayCol, dayCloud, cloudMask * cloudBand * 0.74);

                col = mix(col, dayCol, uDayWeight);
              }

              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>

      {/* === JEWEL-LIKE TWINKLING 4-POINT STARFIELD (1,400 STARS) + DELICATE SHOOTING STARS === */}
      <points geometry={starsGeometry} frustumCulled={false}>
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={starUniforms}
          vertexShader={`
            attribute float aScale;
            attribute float aPhase;
            attribute float aTint;
            uniform float uTime;
            varying float vTwinkle;
            varying float vTint;
            varying float vIsBig;
            void main() {
              vTint = aTint;
              vIsBig = smoothstep(4.2, 6.2, aScale);
              vTwinkle = 0.46 + 0.54 * (0.5 + 0.5 * sin(uTime * (1.8 + aTint * 2.2) + aPhase));
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = aScale * (235.0 / max(20.0, -mvPos.z)) * (0.86 + 0.22 * vTwinkle);
              gl_Position = projectionMatrix * mvPos;
            }
          `}
          fragmentShader={`
            uniform float uOpacity;
            varying float vTwinkle;
            varying float vTint;
            varying float vIsBig;
            void main() {
              vec2 p = gl_PointCoord - vec2(0.5);
              float d = length(p);
              if (d > 0.5) discard;
              float core = pow(max(1.0 - d * 2.0, 0.0001), 2.1);
              // Crisp diamond 4-point sparkle diffraction spikes on brighter jewel stars!
              float spike = (exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 5.2) + exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 5.2)) * (0.28 + 0.55 * vIsBig);
              float intensity = clamp(core + spike, 0.0, 1.35) * (1.0 - smoothstep(0.38, 0.5, d));
              vec3 cSapphire = vec3(0.76, 0.89, 1.0);
              vec3 cChampagne = vec3(1.0, 0.92, 0.72);
              vec3 cRose = vec3(0.96, 0.84, 1.0);
              vec3 col = vTint < 0.5 ? mix(cSapphire, cChampagne, vTint * 2.0) : mix(cChampagne, cRose, (vTint - 0.5) * 2.0);
              col = mix(col, vec3(1.0, 0.99, 0.96), clamp(core * 0.9, 0.0, 1.0));
              gl_FragColor = vec4(col, intensity * vTwinkle * uOpacity);
            }
          `}
        />
      </points>
      {/* Occasional delicate luminous shooting stars streaking softly across the Tam Đảo sky in Night mode */}
      {lightingMood === 'night' && (
        <group ref={shootingStarGroupRef} name="TamDaoShootingStars">
          {shootingStars.map((st, idx) => {
            const rotZ = Math.atan2(st.dir.y, st.dir.x);
            return (
              <mesh key={idx} position={st.start} rotation={[0, 0, rotZ]} visible={false} frustumCulled={false}>
                <planeGeometry args={[5.8, 0.14]} />
                <meshBasicMaterial
                  color="#FFF9E6"
                  transparent
                  opacity={0}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {/* === CONTINUOUS TAM ĐẢO HILLSIDE TERRAIN === */}
      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial
          color={lightingMood === 'day' ? '#4C7040' : lightingMood === 'sunset' ? '#1E2A1E' : '#141D18'}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>

      {/* === INSTANCED SURROUNDING TAM ĐẢO CONIFER FOREST (~106 TREES — STRICTLY 2 DRAW CALLS!) === */}
      <group name="SurroundingTamDaoPineForest">
        <instancedMesh
          ref={forestTrunksRef}
          args={[coniferTrunkGeo, undefined, forestTrees.length]}
          frustumCulled={false}
          receiveShadow
        >
          <meshStandardMaterial color={forestTrunkMoodColor} roughness={0.95} metalness={0.0} />
        </instancedMesh>
        <instancedMesh
          ref={forestCrownsRef}
          args={[coniferCrownGeo, undefined, forestTrees.length]}
          frustumCulled={false}
          receiveShadow
        >
          <meshStandardMaterial
            map={textures.pineFoliageMap}
            alphaTest={0.32}
            side={THREE.DoubleSide}
            color={forestCrownMoodColor}
            vertexColors
            roughness={0.86}
            metalness={0.0}
          />
        </instancedMesh>
      </group>

      {/* === 360° SEAMLESS LAYERED TAM ĐẢO MOUNTAIN RIDGES WITH SOFT ATMOSPHERIC MIST === */}
      {mountainRings.map((geom, idx) => (
        <mesh key={idx} geometry={geom} frustumCulled={false}>
          <shaderMaterial
            side={THREE.DoubleSide}
            transparent
            depthWrite={idx === 0}
            uniforms={ridgeUniforms[idx]}
            vertexShader={`
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `}
            fragmentShader={`
              uniform vec3 uPeakColor;
              uniform vec3 uMistColor;
              varying vec2 vUv;
              void main() {
                float h = clamp(vUv.y, 0.0, 1.0);
                float treeLine = 0.92 + 0.08 * sin(vUv.x * 160.0) * cos(vUv.x * 58.0);
                vec3 col = mix(uMistColor, uPeakColor * treeLine, smoothstep(0.22, 0.88, h));
                float alpha = smoothstep(0.0, 0.28, h) * ${idx === 0 ? '0.94' : idx === 1 ? '0.80' : '0.62'};
                gl_FragColor = vec4(col, alpha);
              }
            `}
          />
        </mesh>
      ))}

      {/* === VOLUMETRIC DRIFTING TAM ĐẢO MOUNTAIN MIST BANKS ("Sương Mù" — Left Cliff & Stage Valley) === */}
      <group ref={cliffMistGroupRef} name="TamDaoCliffMistBanks">
        {mistBanks.map((m, idx) => {
          const mistCol =
            lightingMood === 'night'
              ? m.kind === 'stage-blue'
                ? '#2E4F82'
                : m.kind === 'warm-edge'
                  ? '#363C4D'
                  : m.kind === 'soft'
                    ? '#283A56'
                    : '#22324A'
              : lightingMood === 'sunset'
                ? m.kind === 'warm-edge'
                  ? '#F0BA9E'
                  : m.kind === 'soft'
                    ? '#E8B2A6'
                    : '#D49FAE'
                : lightingMood === 'day'
                  ? m.kind === 'warm-edge'
                    ? '#FFF4DF'
                    : '#F8F2E8'
                  : '#F2F8FD';
          const mistOp =
            lightingMood === 'night'
              ? m.kind === 'stage-blue'
                ? 0.26
                : 0.21
              : lightingMood === 'sunset'
                ? 0.25
                : 0.28;
          return (
            <mesh key={idx} position={m.pos} rotation={[0, m.rotY, 0]} scale={m.scale}>
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial
                map={mistBankTexture}
                color={mistCol}
                transparent
                opacity={mistOp}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          );
        })}
      </group>

      {/* === DRIFTING TAM ĐẢO SEA OF CLOUDS (BIỂN MÂY THUNG LŨNG) === */}
      <group position={[0, -9.2, -46]}>
        <mesh ref={cloudLayerARef} rotation={[-Math.PI / 2, 0, 0]} position={[-12, 0, 0]}>
          <planeGeometry args={[175, 115]} />
          <meshBasicMaterial
            map={cloudSeaTexture}
            color={
              lightingMood === 'sunset'
                ? '#E6BDCA'
                : lightingMood === 'day'
                  ? '#FFF9EE'
                  : '#223759'
            }
            transparent
            opacity={lightingMood === 'sunset' ? 0.52 : lightingMood === 'day' ? 0.62 : 0.36}
            depthWrite={false}
          />
        </mesh>
        <mesh ref={cloudLayerBRef} rotation={[-Math.PI / 2, 0, 0.35]} position={[6, -2.4, -18]}>
          <planeGeometry args={[195, 130]} />
          <meshBasicMaterial
            map={cloudSeaTexture}
            color={
              lightingMood === 'sunset'
                ? '#F2C3AE'
                : lightingMood === 'day'
                  ? '#FBF1DF'
                  : '#182842'
            }
            transparent
            opacity={lightingMood === 'sunset' ? 0.38 : lightingMood === 'day' ? 0.44 : 0.28}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* === TAM ĐẢO HILLSIDE TOWN / HOMESTAY VILLAGE CLUSTERS BELOW LEFT & NORTH CLIFF (Photo 6 bottom-left!) === */}
      <group name="TamDaoHillsideVillage">
        {/* Instanced Dark Alpine Chalet Silhouettes & Pitched Roofs (grounded into valley slope across all moods) */}
        <instancedMesh ref={chaletBodiesRef} args={[undefined, undefined, chalets.length]} frustumCulled={false}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={lightingMood === 'day' ? '#6D7682' : lightingMood === 'sunset' ? '#242A3A' : '#1A2130'}
            roughness={0.88}
            metalness={0.05}
          />
        </instancedMesh>
        <instancedMesh ref={chaletRoofsRef} args={[undefined, undefined, chalets.length]} frustumCulled={false}>
          <coneGeometry args={[0.92, 1.0, 4]} />
          <meshStandardMaterial
            color={lightingMood === 'day' ? '#584B47' : '#131824'}
            roughness={0.9}
            metalness={0.04}
          />
        </instancedMesh>

        {showValleyLights && (
          <>
            {/* Instanced Warm Glowing Window Strips & Homestay Terrace Light Bands */}
            <instancedMesh
              ref={chaletWindowsRef}
              args={[undefined, undefined, chaletWindows.length]}
              frustumCulled={false}
            >
              <boxGeometry args={[1, 1, 1]} />
              <meshBasicMaterial
                toneMapped={false}
                transparent
                opacity={Math.min(1, valleyOpacity * 0.96)}
              />
            </instancedMesh>

            {/* Winding Warm Twinkling Hillside Street-Lamp Ribbons descending into the misty Tam Đảo valley */}
            <instancedMesh
              ref={streetLampsRef}
              args={[streetLampGeo, streetLampMat, streetLamps.length]}
              frustumCulled={false}
            />

            {/* Primary Iconic Curved Glowing Mountain Overlook Arches below Left Cliff / A3 Net (Photo 6 bottom-left!) */}
            <group position={[-25.6, -12.7, -18.2]} rotation={[0, 0.58, 0]}>
              <mesh position={[0, -1.1, -0.35]}>
                <boxGeometry args={[11.6, 2.2, 2.4]} />
                <meshStandardMaterial color="#141925" roughness={0.9} />
              </mesh>
              {[-4.2, -1.4, 1.4, 4.2].map((ax, i) => (
                <mesh key={i} position={[ax, 0, 0]}>
                  <torusGeometry args={[0.84, 0.065, 6, 18, Math.PI]} />
                  <meshBasicMaterial
                    color={i % 2 === 0 ? '#FFE8B2' : '#C4EEFF'}
                    toneMapped={false}
                    transparent
                    opacity={Math.min(1, valleyOpacity * 0.9)}
                  />
                </mesh>
              ))}
              <mesh position={[0, -0.42, 0.14]}>
                <boxGeometry args={[11.4, 0.09, 0.09]} />
                <meshBasicMaterial
                  color="#FFD884"
                  toneMapped={false}
                  transparent
                  opacity={Math.min(1, valleyOpacity * 0.86)}
                />
              </mesh>
            </group>

            {/* Secondary Deeper Hillside Village Overlook Arches veiled in valley mist */}
            <group position={[-36.8, -16.6, -31.2]} rotation={[0, 0.48, 0]}>
              <mesh position={[0, -1.0, -0.35]}>
                <boxGeometry args={[9.4, 2.0, 2.2]} />
                <meshStandardMaterial color="#121722" roughness={0.9} />
              </mesh>
              {[-2.8, 0.0, 2.8].map((ax, i) => (
                <mesh key={i} position={[ax, 0, 0]}>
                  <torusGeometry args={[0.8, 0.06, 6, 16, Math.PI]} />
                  <meshBasicMaterial
                    color={i === 1 ? '#BCEEFF' : '#FFE09E'}
                    toneMapped={false}
                    transparent
                    opacity={valleyOpacity * 0.58}
                  />
                </mesh>
              ))}
              <mesh position={[0, -0.4, 0.12]}>
                <boxGeometry args={[9.2, 0.08, 0.08]} />
                <meshBasicMaterial
                  color="#FFCC70"
                  toneMapped={false}
                  transparent
                  opacity={valleyOpacity * 0.54}
                />
              </mesh>
            </group>

            {/* Distant Valley Town Bokeh Lights */}
            <instancedMesh
              ref={valleyLightsRef}
              args={[undefined, undefined, valleyCount]}
              frustumCulled={false}
            >
              <sphereGeometry args={[0.28, 6, 6]} />
              <meshBasicMaterial
                toneMapped={false}
                transparent
                opacity={Math.min(1, valleyOpacity * 0.94)}
              />
            </instancedMesh>
          </>
        )}
      </group>
    </group>
  );
});
