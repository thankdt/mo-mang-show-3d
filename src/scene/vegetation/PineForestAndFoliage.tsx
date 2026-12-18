import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import {
  createBotanicalShaderMaterial,
  createHangingVineGeometry,
  FOLIAGE_WIND_UNIFORM,
} from '@/scene/materials/foliageShader';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';

function createRng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

function buildPineTrunk(
  height: number,
  baseRadius: number,
  seed: number,
  leanBiasX = 0,
  leanBiasZ = 0
) {
  const rnd = createRng(seed);
  const trunkPts: THREE.Vector3[] = [];
  const segs = 14;
  const leanX = (rnd() - 0.5) * 0.14 + leanBiasX;
  const leanZ = (rnd() - 0.5) * 0.14 + leanBiasZ;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const swayX = Math.sin(t * Math.PI * 1.15 + seed) * 0.055 * t + leanX * t * t;
    const swayZ = Math.cos(t * Math.PI * 1.1 + seed) * 0.055 * t + leanZ * t * t;
    trunkPts.push(new THREE.Vector3(swayX, t * height, swayZ));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);

  const radialSegs = 12;
  const heightSegs = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= heightSegs; j++) {
    const v = j / heightSegs;
    const center = trunkCurve.getPoint(v);
    const rootFlare = v < 0.12 ? Math.pow((0.12 - v) / 0.12, 2) * baseRadius * 0.35 : 0;
    const r = Math.max(0.055, baseRadius * (1 - v * 0.52) + rootFlare);
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const ang = u * Math.PI * 2;
      const gnarl = 1 + Math.sin(ang * 3 + v * 11 + seed) * 0.055;
      positions.push(
        center.x + Math.cos(ang) * r * gnarl,
        center.y,
        center.z + Math.sin(ang) * r * gnarl
      );
      uvs.push(u * 2, v * 6);
    }
  }
  const rowStride = radialSegs + 1;
  for (let j = 0; j < heightSegs; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * rowStride + i;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const trunkGeo = new THREE.BufferGeometry();
  trunkGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trunkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trunkGeo.setIndex(indices);
  trunkGeo.computeVertexNormals();

  return { trunkGeo, trunkCurve };
}

interface BranchSpec {
  geo: THREE.BufferGeometry;
  curveWorld: THREE.QuadraticBezierCurve3;
  startWorld: THREE.Vector3;
  midWorld: THREE.Vector3;
  tipWorld: THREE.Vector3;
}

/**
 * Builds a naturally tapering, gracefully curved organic pine limb (never uniform straight pipes!)
 */
function buildTaperedBranchGeo(
  curve: THREE.QuadraticBezierCurve3,
  startR: number,
  endR: number
) {
  const segs = 10;
  const radSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const frames = curve.computeFrenetFrames(segs, false);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const r = THREE.MathUtils.lerp(startR, endR, t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const a = u * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      positions.push(
        p.x + r * (cosA * N.x + sinA * B.x),
        p.y + r * (cosA * N.y + sinA * B.y),
        p.z + r * (cosA * N.z + sinA * B.z)
      );
      uvs.push(u, t * 3);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Generates organic multi-tiered pine boughs:
 * - Center Stage Hero Pine: 18 lush radial spreading boughs strictly ABOVE the Ø9.3m glass skylight
 *   (world y = 5.2m..10.5m) so dark pine needles & ~550 starry lights shine right down through the glass!
 * - Left Cliffside Pine (`pine-stage-left-arch`): 14 organic sprawling tapering branches from world
 *   y = 1.6m up to y = 9.8m sweeping gracefully over the misty left chasm & framing the upper-left stage
 *   without EVER obstructing the "TAM ĐẢO" sign, stage, or A3–A6/E7–E12 sightlines!
 */
function buildHeroPineBranches(
  origin: THREE.Vector3,
  trunkCurve: THREE.CatmullRomCurve3,
  isCenterHero: boolean
): BranchSpec[] {
  const branches: BranchSpec[] = [];
  const configs: Array<{
    hFrac: number;
    dx: number;
    dy: number;
    dz: number;
    r: number;
    archLift?: number;
  }> = [];

  if (isCenterHero) {
    // 18 lush spreading boughs in 3 staggered radial tiers right above the Ø9.3m glass skylight (y = 5.05m -> boughs y = 5.2m..10.5m!)
    const tierDefs = [
      { count: 6, hBase: 0.39, hJitter: 0.036, reachMin: 4.65, reachSpan: 1.05, dy: 0.56, r: 0.068, angOff: 0.14 },
      { count: 6, hBase: 0.54, hJitter: 0.048, reachMin: 3.75, reachSpan: 0.95, dy: 0.98, r: 0.056, angOff: 0.62 },
      { count: 6, hBase: 0.70, hJitter: 0.068, reachMin: 2.25, reachSpan: 0.90, dy: 0.92, r: 0.042, angOff: 0.34 },
    ];
    for (const td of tierDefs) {
      for (let i = 0; i < td.count; i++) {
        const ang = (i / td.count) * Math.PI * 2 + td.angOff + (i % 2 === 0 ? 0.08 : -0.07);
        const reach = td.reachMin + ((i * 5) % 4) * (td.reachSpan / 3);
        const hFrac = Math.min(0.89, td.hBase + (i % 3) * (td.hJitter * 0.5));
        configs.push({
          hFrac,
          dx: Math.cos(ang) * reach,
          dy: td.dy + (i % 2) * 0.22,
          dz: Math.sin(ang) * reach,
          r: td.r,
          archLift: 0.68,
        });
      }
    }
  } else {
    // 14 organic sprawling tapering limbs from world y = 1.60m (hFrac 0.305) up to y = 9.8m (hFrac 0.955)!
    // Lower limbs (1..6) reach out West & North-West over the misty cliff chasm (100% clear of stage, sign & A3 sightlines!).
    // Upper limbs (7..14) rise high above y = 5.1m to arch gracefully over the misty chasm & upper-left skylight rim!
    configs.push(
      { hFrac: 0.425, dx: -4.4, dy: 0.95, dz: -0.95, r: 0.068, archLift: 0.68 }, // raised cleanly above A6 sightlines!
      { hFrac: 0.465, dx: -4.85, dy: 1.05, dz: 0.62, r: 0.065, archLift: 0.68 },
      { hFrac: 0.495, dx: -3.85, dy: 1.15, dz: -2.45, r: 0.063, archLift: 0.7 },
      { hFrac: 0.455, dx: -5.45, dy: 1.25, dz: -0.18, r: 0.064, archLift: 0.7 }, // world y ~ 3.37m -> 4.5m
      { hFrac: 0.505, dx: -4.35, dy: 1.32, dz: 1.32, r: 0.06, archLift: 0.72 }, // world y ~ 3.96m -> 5.2m
      { hFrac: 0.555, dx: -3.45, dy: 1.35, dz: -2.95, r: 0.058, archLift: 0.7 }, // world y ~ 4.55m -> 5.8m
      { hFrac: 0.605, dx: 2.15, dy: 1.48, dz: -1.15, r: 0.055, archLift: 0.76 }, // world y ~ 5.14m -> 6.5m (clears glass rim!)
      { hFrac: 0.655, dx: -5.05, dy: 1.45, dz: 0.62, r: 0.053, archLift: 0.74 }, // world y ~ 5.73m -> 7.1m
      { hFrac: 0.705, dx: 3.05, dy: 1.56, dz: 0.52, r: 0.05, archLift: 0.78 }, // world y ~ 6.32m -> 7.8m (frames skylight left!)
      { hFrac: 0.755, dx: -4.05, dy: 1.48, dz: -2.35, r: 0.047, archLift: 0.75 }, // world y ~ 6.91m -> 8.3m
      { hFrac: 0.805, dx: -3.55, dy: 1.42, dz: 1.68, r: 0.044, archLift: 0.74 }, // world y ~ 7.50m -> 8.8m
      { hFrac: 0.855, dx: 2.55, dy: 1.35, dz: -1.48, r: 0.041, archLift: 0.76 }, // world y ~ 8.09m -> 9.3m
      { hFrac: 0.905, dx: -2.65, dy: 1.12, dz: -0.55, r: 0.036, archLift: 0.74 }, // world y ~ 8.68m -> 9.7m
      { hFrac: 0.955, dx: 1.85, dy: 0.85, dz: 0.78, r: 0.032, archLift: 0.72 } // world y ~ 9.27m -> 10.0m
    );
  }

  for (const b of configs) {
    const startLocal = trunkCurve.getPoint(b.hFrac);
    const lift = b.archLift ?? 0.74;
    const midLocal = new THREE.Vector3(
      startLocal.x + b.dx * 0.48,
      startLocal.y + b.dy * lift,
      startLocal.z + b.dz * 0.48
    );
    const endLocal = new THREE.Vector3(
      startLocal.x + b.dx,
      startLocal.y + b.dy * 0.92,
      startLocal.z + b.dz
    );
    const curveLocal = new THREE.QuadraticBezierCurve3(startLocal, midLocal, endLocal);
    const geo = buildTaperedBranchGeo(curveLocal, b.r, b.r * 0.22);

    const startWorld = startLocal.clone().add(origin);
    const midWorld = midLocal.clone().add(origin);
    const tipWorld = endLocal.clone().add(origin);
    const curveWorld = new THREE.QuadraticBezierCurve3(startWorld, midWorld, tipWorld);

    branches.push({
      geo,
      curveWorld,
      startWorld,
      midWorld,
      tipWorld,
    });
  }
  return branches;
}

/**
 * V7.0 PHOTOREALISTIC TAM ĐẢO PINE CANOPIES, DENSE EAVE GARLANDS & STARRY FAIRY LIGHTS:
 * - Center hero pine rises directly through circular stage & Ø8.6m glass skylight:
 *   • Lower 2.55m tightly wrapped in hundreds of tiny warm-white micro-LED fairy lights
 *   • Upper under-canopy trunk (2.55m–4.85m) wrapped in thick dark evergreen pine garland
 *   • Above glass skylight (5.65m–11.2m): 18 lush spreading pine boughs sparkling with ~550 crisp
 *     warm-white starry fairy lights + soft bokeh halos shining right down through the glass roof!
 * - Left cliffside pine (`pine-stage-left-arch`): 14 sprawling tapering pine branches from y = 1.6m to 9.8m
 *   reaching organically over the misty left chasm, dressed in feathery pine foliage & hundreds of starry lights!
 * - Dense 3D evergreen pine garlands + warm twinkling fairy lights wrapping front eaves of Zone D, Zone E0,
 *   Left Bar / A4–A5 roof edge & Left Wing E7–E12!
 */
export const PineForestAndFoliage = memo(function PineForestAndFoliage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const barkNormalScale = useMemo(() => new THREE.Vector2(1.4, 1.4), []);

  const heroTreeData = useMemo(() => {
    return VENUE_CONFIG.heroPines.map((p, idx) => {
      const leanX = p.id === 'pine-stage-left-arch' ? -0.32 : 0;
      const leanZ = p.id === 'pine-stage-left-arch' ? 0.1 : 0;
      const built = buildPineTrunk(p.height, p.trunkRadius, 1200 + idx * 331, leanX, leanZ);
      const origin = new THREE.Vector3(p.x, p.y, p.z);
      const branches = p.isStageTree
        ? buildHeroPineBranches(origin, built.trunkCurve, p.id === 'pine-stage-hero')
        : [];
      return {
        spec: p,
        ...built,
        branches,
      };
    });
  }, []);

  // 3-plane radial pine bough cluster (eliminates flat geometric X-card look from every angle!)
  const frondClusterGeo = useMemo(() => {
    const planes = [0, Math.PI / 3, (Math.PI * 2) / 3].map((ry, idx) => {
      const g = new THREE.PlaneGeometry(1.36, 1.22);
      g.rotateX(-Math.PI * (0.18 + (idx % 2) * 0.14));
      g.rotateY(ry);
      return g;
    });
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vertOffset = 0;
    for (const g of planes) {
      positions.push(...(g.attributes.position.array as Float32Array));
      normals.push(...(g.attributes.normal.array as Float32Array));
      uvs.push(...(g.attributes.uv.array as Float32Array));
      indices.push(...Array.from(g.index!.array).map((v) => v + vertOffset));
      vertOffset += g.attributes.position.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    merged.setIndex(indices);
    return merged;
  }, []);

  // Lush Deep Alpine Pine Foliage (Hero Pine Canopies + Trunk Collar + Dense 3D Eave Pine Garlands in ONE draw call!)
  const foliageInstances = useMemo(() => {
    const list: Array<{ pos: THREE.Vector3; scale: number; yaw: number; pitch: number; tint: string }> = [];
    const pineTints = isDay
      ? ['#3A6B36', '#2F5C2E', '#487C3E', '#275028']
      : ['#2B5022', '#23421C', '#365E29', '#1D3918'];
    const garlandTints = isDay
      ? ['#386E34', '#46803E', '#2D5C2B', '#508B44']
      : ['#2F5A24', '#3A6B2C', '#254A1D', '#437632'];
    const rnd = createRng(7777);
    let idx = 0;

    for (const tree of heroTreeData) {
      if (tree.spec.isStageTree) {
        const isCenter = tree.spec.id === 'pine-stage-hero';
        const perBranch = graphicsQuality === 'MOBILE' ? 9 : isCenter ? 12 : 11;
        for (const br of tree.branches) {
          for (let k = 0; k < perBranch; k++) {
            const u = 0.2 + (k / Math.max(1, perBranch - 1)) * 0.84;
            const center = br.curveWorld.getPoint(Math.min(1, u));
            // Keep center hero pine foliage cleanly ABOVE the Ø9.3m circular glass roof (y = 5.05m) inside skylight radius!
            let py = center.y + (rnd() - 0.3) * 0.48;
            const canopyY = VENUE_CONFIG.stageCanopyHeight;
            const canopyClearR = VENUE_CONFIG.stageCanopyRadius + 0.18;
            if (isCenter && Math.hypot(center.x, center.z - VENUE_CONFIG.stageCenter.z) < canopyClearR) {
              py = Math.max(canopyY + 0.22, py);
            }
            list.push({
              pos: new THREE.Vector3(
                center.x + (rnd() - 0.5) * 0.82,
                py,
                center.z + (rnd() - 0.5) * 0.82
              ),
              scale: (0.7 + Math.sin(Math.min(1, u) * Math.PI) * 0.46) * (0.86 + rnd() * 0.3),
              yaw: rnd() * Math.PI * 2,
              pitch: (rnd() - 0.5) * 0.42,
              tint: pineTints[idx++ % pineTints.length],
            });
          }
        }
        // Organic conifer crown cluster capping upper trunk so top never pokes out like a bare pole
        const crownClusters = graphicsQuality === 'MOBILE' ? 8 : 10;
        for (let c = 0; c < crownClusters; c++) {
          const hFrac = 0.7 + (c / crownClusters) * 0.3;
          const pt = tree.trunkCurve.getPoint(Math.min(0.99, hFrac));
          const ang = c * 1.9;
          const spread = (1 - (hFrac - 0.7) / 0.32) * 0.95;
          list.push({
            pos: new THREE.Vector3(
              tree.spec.x + pt.x + Math.cos(ang) * spread,
              tree.spec.y + pt.y,
              tree.spec.z + pt.z + Math.sin(ang) * spread
            ),
            scale: 0.76 + rnd() * 0.38,
            yaw: ang,
            pitch: (rnd() - 0.5) * 0.25,
            tint: pineTints[idx++ % pineTints.length],
          });
        }
        // Center hero pine: bushy dark evergreen pine garland collar from 2.35m up to glass skylight (~3.92m local)
        if (isCenter) {
          const collarCount = graphicsQuality === 'MOBILE' ? 28 : 36;
          const startFrac = tree.spec.fairyWrapHeight / tree.spec.height;
          const endFrac = Math.max(
            startFrac + 0.06,
            (VENUE_CONFIG.stageCanopyHeight - 0.09 - tree.spec.y) / tree.spec.height
          );
          for (let c = 0; c < collarCount; c++) {
            const hFrac = startFrac + (c / Math.max(1, collarCount - 1)) * (endFrac - startFrac);
            const pt = tree.trunkCurve.getPoint(hFrac);
            const ang = c * 1.38;
            list.push({
              pos: new THREE.Vector3(
                tree.spec.x + pt.x + Math.cos(ang) * 0.055,
                tree.spec.y + pt.y,
                tree.spec.z + pt.z + Math.sin(ang) * 0.055
              ),
              scale: 0.18 + (c % 3) * 0.03,
              yaw: ang,
              pitch: 0.24,
              tint: pineTints[idx++ % pineTints.length],
            });
          }
        }
      } else {
        // Realistic tapered multi-tiered highland Tam Đảo pine silhouette
        const tiers = graphicsQuality === 'MOBILE' ? 5 : 6;
        for (let tIdx = 0; tIdx < tiers; tIdx++) {
          const hFrac = 0.42 + (tIdx / (tiers - 1)) * 0.54;
          const pt = tree.trunkCurve.getPoint(hFrac);
          const perTier = tIdx === tiers - 1 ? 1 : 3;
          const tierRad = (1 - tIdx / tiers) * 1.15;
          for (let k = 0; k < perTier; k++) {
            const ang = (k / perTier) * Math.PI * 2 + tIdx * 1.1 + rnd() * 0.35;
            list.push({
              pos: new THREE.Vector3(
                tree.spec.x + pt.x + Math.cos(ang) * tierRad,
                tree.spec.y + pt.y,
                tree.spec.z + pt.z + Math.sin(ang) * tierRad
              ),
              scale: (0.72 + (1 - tIdx / tiers) * 0.55) * (0.9 + rnd() * 0.2),
              yaw: ang,
              pitch: -0.18 + (rnd() - 0.5) * 0.16,
              tint: pineTints[idx++ % pineTints.length],
            });
          }
        }
      }
    }

    // === DENSE 3D EVERGREEN PINE GARLANDS WRAPPING FRONT EAVES OF ZONE E0, ZONE D, AND LEFT BAR / A4–A5 ===
    const addEavePineGarland = (
      start: [number, number],
      end: [number, number],
      y: number,
      spacing: number,
      baseScale = 0.34
    ) => {
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const len = Math.hypot(dx, dz);
      const step = graphicsQuality === 'MOBILE' ? spacing * 1.15 : spacing;
      const count = Math.max(4, Math.floor(len / step));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        list.push({
          pos: new THREE.Vector3(
            start[0] + dx * t + (rnd() - 0.5) * 0.08,
            y + (rnd() - 0.5) * 0.09,
            start[1] + dz * t + (rnd() - 0.5) * 0.08
          ),
          scale: baseScale + rnd() * 0.11,
          yaw: rnd() * Math.PI * 2,
          pitch: (rnd() - 0.5) * 0.55,
          tint: garlandTints[idx++ % garlandTints.length],
        });
      }
    };

    // Zone E0 front eave (Floor 2 center balcony edge above Zone B) + E0–E5 upper pleated awning front beam
    addEavePineGarland([-9.45, 5.26], [10.05, 5.26], 4.86, 0.36, 0.36);
    addEavePineGarland([-9.45, 5.34], [10.05, 5.34], 9.17, 0.56, 0.28);
    // Zone D front eave (Right balcony edge above A7–A9 / Mơ Màng Coffee) + upper awning front beam (trimmed cleanly at z = -13.80!)
    addEavePineGarland([7.88, -13.8], [7.88, 2.35], 3.94, 0.36, 0.36);
    addEavePineGarland([7.82, -13.8], [7.82, 0.4], 9.4, 0.52, 0.3);
    // Left Bar / A4–A5 roof edge (B5–B6 balcony front eave above Bar) + Left Wing E7–E12 front & North rim
    addEavePineGarland([-12.68, -0.1], [-5.88, -0.1], 2.38, 0.34, 0.34);
    addEavePineGarland([-13.48, -2.6], [-13.48, 9.65], 5.97, 0.36, 0.36);
    addEavePineGarland([-20.1, -2.68], [-13.45, -2.68], 5.99, 0.36, 0.38);
    // Lush warm-lit greenery rim bordering A1–A2 front stepped terrace & Bar overhang front lip
    addEavePineGarland([-4.9, -0.45], [6.2, -0.45], 0.26, 0.48, 0.28);
    addEavePineGarland([-13.1, -1.64], [-5.9, -1.64], 2.52, 0.38, 0.32);

    return list;
  }, [heroTreeData, graphicsQuality, isDay]);

  const foliageMeshRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = foliageMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    foliageInstances.forEach((f, i) => {
      dummy.position.copy(f.pos);
      dummy.rotation.set(f.pitch, f.yaw, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(f.tint);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [foliageInstances]);

  // Lush Deep Evergreen Balcony Hanging Ivy Garlands along upper deck fascia edges (Photos 2–12!)
  const ivyInstances = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number]; tint: string }> = [];
    const rnd = createRng(5555);
    const greens = isDay
      ? ['#4C8842', '#5C984C', '#3E7436', '#66A452']
      : ['#447C34', '#528E3C', '#386A2B', '#5C9844'];

    const addLineIvy = (
      start: [number, number],
      end: [number, number],
      y: number,
      count: number,
      heightScale = 0.46
    ) => {
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const totalLen = Math.hypot(dx, dz);
      const rotY = -Math.atan2(dz, dx);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const panelW = (totalLen / count) * 1.28;
        const panelH = heightScale + rnd() * 0.2;
        items.push({
          pos: [start[0] + dx * t, y - panelH * 0.42, start[1] + dz * t],
          rotY,
          scale: [panelW, panelH, 1],
          tint: greens[Math.floor(rnd() * greens.length)],
        });
      }
    };

    const mul = graphicsQuality === 'MOBILE' ? 0.85 : 1.0;
    addLineIvy([-9.45, 5.29], [10.05, 5.29], 4.86, Math.round(24 * mul), 0.46);
    addLineIvy([7.9, -13.8], [7.9, 2.35], 3.94, Math.round(22 * mul), 0.52);
    addLineIvy([-12.68, -0.1], [-5.88, -0.1], 2.4, Math.round(12 * mul), 0.38);
    addLineIvy([-13.1, -1.66], [-5.9, -1.66], 2.5, Math.round(12 * mul), 0.36);
    addLineIvy([-13.52, -2.6], [-13.52, 9.6], 5.99, Math.round(16 * mul), 0.28);
    addLineIvy([-20.1, -2.7], [-13.45, -2.7], 5.99, Math.round(11 * mul), 0.34);
    addLineIvy([-4.9, -0.46], [6.2, -0.46], 0.48, Math.round(16 * mul), 0.36);

    return items;
  }, [graphicsQuality, isDay]);

  const ivyRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ivyRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    ivyInstances.forEach((it, i) => {
      dummy.position.set(...it.pos);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(...it.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(it.tint);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [ivyInstances]);

  const { fairyBulbs, dayEdisonBulbs, bokehHalos, cableGeos, dropCords } = useMemo(() => {
    const bulbs: Array<{ pos: THREE.Vector3; radius: number; warmShift: number; starryWhite?: boolean }> = [];
    const dayEdison: Array<{ pos: THREE.Vector3; scale: number }> = [];
    const halos: Array<{ pos: THREE.Vector3; size: number; phase: number; warmShift: number }> = [];
    const cables: THREE.TubeGeometry[] = [];
    const cords: Array<{ x: number; y: number; z: number; len: number }> = [];
    const rnd = createRng(2026);
    const stepMul = graphicsQuality === 'MOBILE' ? 1.25 : 1;

    const pushBulb = (
      pos: THREE.Vector3,
      radius: number,
      haloScale = 0,
      starryWhite = false
    ) => {
      const warmShift = starryWhite ? 0.55 + rnd() * 0.45 : rnd();
      bulbs.push({ pos, radius, warmShift, starryWhite });
      if (haloScale > 0) {
        halos.push({ pos, size: haloScale, phase: rnd() * Math.PI * 2, warmShift });
      }
    };

    // 1. Dense Sparkling Micro-LED Fairy Light Spiral on Lower Center Stage Pine Trunk (0m–2.55m — Photos 2, 3, 4, 9, 10!)
    const centerPine = heroTreeData[0];
    if (centerPine) {
      const p = centerPine.spec;
      const turns = 26;
      const ptsPerTurn = 14;
      const total = Math.floor((turns * ptsPerTurn) / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const hFrac = (t * p.fairyWrapHeight) / p.height;
        const center = centerPine.trunkCurve.getPoint(Math.min(0.45, hFrac));
        const r = Math.max(0.14, p.trunkRadius * (1 - hFrac * 0.3) + 0.025);
        const ang = t * turns * Math.PI * 2 + Math.sin(t * 36) * 0.12;
        const pos = new THREE.Vector3(
          p.x + center.x + Math.cos(ang) * r,
          p.y + center.y + (rnd() - 0.5) * 0.03,
          p.z + center.z + Math.sin(ang) * r
        );
        pushBulb(pos, 0.015 + rnd() * 0.006, i % 4 === 0 ? 0.16 : 0, true);
      }
    }

    // 2. Center Stage Hero Pine Canopy (~550 Crisp Warm-White Starry Fairy Lights + Soft Bokeh Halos
    //    shining directly DOWN THROUGH the Ø9.3m circular glass skylight from y = 5.2m..10.5m world!)
    if (centerPine) {
      const canopyY = VENUE_CONFIG.stageCanopyHeight;
      const canopyR = VENUE_CONFIG.stageCanopyRadius;
      const stageZ = VENUE_CONFIG.stageCenter.z;
      for (const br of centerPine.branches) {
        const fairyPerBranch = Math.floor(26 / stepMul);
        for (let k = 0; k < fairyPerBranch; k++) {
          const u = 0.14 + (k / Math.max(1, fairyPerBranch - 1)) * 0.9 + (rnd() - 0.5) * 0.06;
          const pt = br.curveWorld.getPoint(THREE.MathUtils.clamp(u, 0.08, 1.0));
          const px = pt.x + (rnd() - 0.5) * 1.1;
          const pz = pt.z + (rnd() - 0.5) * 1.1;
          // Keep starry canopy bulbs cleanly above the glass skylight (y = 5.05m -> >= 5.20m) so they gleam DOWN THROUGH the glass!
          const insideGlass = Math.hypot(px, pz - stageZ) < canopyR + 0.15;
          const rawY = pt.y + (rnd() - 0.42) * 0.65;
          const py = insideGlass
            ? THREE.MathUtils.clamp(rawY, canopyY + 0.15, 10.6)
            : THREE.MathUtils.clamp(rawY, canopyY + 0.05, 10.6);
          const isStarBulb = k % 3 === 0;
          pushBulb(
            new THREE.Vector3(px, py, pz),
            isStarBulb ? 0.022 : 0.015 + rnd() * 0.004,
            isStarBulb ? 0.16 + rnd() * 0.06 : 0.095 + rnd() * 0.035,
            true
          );
        }
      }
      // Additional inner-canopy starry warm-white twig cluster suspended above the skylight around the relocated stage pine
      const innerStarCount = Math.floor(135 / stepMul);
      for (let i = 0; i < innerStarCount; i++) {
        const ang = rnd() * Math.PI * 2;
        const rad = 0.45 + Math.sqrt(rnd()) * (canopyR - 0.15);
        const py = canopyY + 0.17 + rnd() * 5.25;
        const px = centerPine.spec.x * 0.5 + Math.cos(ang) * rad;
        const pz = stageZ + 0.25 + Math.sin(ang) * rad;
        const isBrightStar = i % 2 === 0;
        pushBulb(
          new THREE.Vector3(px, py, pz),
          isBrightStar ? 0.022 : 0.014,
          isBrightStar ? 0.15 + rnd() * 0.05 : 0.09,
          true
        );
      }
    }

    // 2b. Left Cliffside Pine (`pine-stage-left-arch`): Hundreds of Crisp Warm-White Starry Fairy Lights
    //     nestled organically RIGHT ALONG the 14 sprawling pine boughs & twigs (ZERO dangling vertical lines!)
    const leftPine = heroTreeData[1];
    if (leftPine) {
      for (const br of leftPine.branches) {
        const fairyPerBranch = Math.floor(42 / stepMul);
        const limbDir = br.tipWorld.clone().sub(br.startWorld).normalize();
        const sideDir = new THREE.Vector3(-limbDir.z, 0, limbDir.x).normalize();

        for (let k = 0; k < fairyPerBranch; k++) {
          const u = 0.12 + (k / Math.max(1, fairyPerBranch - 1)) * 0.92 + (rnd() - 0.5) * 0.05;
          const pt = br.curveWorld.getPoint(THREE.MathUtils.clamp(u, 0.06, 1.0));
          // Organic lateral pine twig spread hugging the branch contour
          const twigOffset = (rnd() - 0.5) * (0.45 + u * 0.95);
          const vertOffset = (rnd() - 0.42) * (0.36 + u * 0.32);
          const pos = new THREE.Vector3(
            pt.x + sideDir.x * twigOffset + (rnd() - 0.5) * 0.22,
            pt.y + vertOffset,
            pt.z + sideDir.z * twigOffset + (rnd() - 0.5) * 0.22
          );
          const isStarBulb = k % 3 === 0;
          pushBulb(
            pos,
            isStarBulb ? 0.021 : 0.014 + rnd() * 0.004,
            isStarBulb ? 0.15 + rnd() * 0.05 : 0.09 + rnd() * 0.03,
            true
          );
        }
      }
    }

    // 3. Dense Glowing Spiral Golden Fairy Wraps on ALL Courtyard, Gallery & Mezzanine Support Columns!
    const wrappedCols: Array<{ x: number; y: number; z: number; radius: number; height: number }> = [
      ...VENUE_CONFIG.structuralColumns,
      // Zone B / E0 outer flank gallery columns (glowing golden pillars framing center courtyard with 0% B1–B4 blockage!)
      { x: -8.85, y: 1.25, z: 5.42, radius: 0.13, height: 3.55 },
      { x: 8.85, y: 1.25, z: 5.42, radius: 0.13, height: 3.55 },
      // Zone E0–E5 front awning flank posts + B7/E7 outer flank pillar (zero mid-span blockage!)
      { x: -9.42, y: 4.95, z: 5.38, radius: 0.11, height: 4.2 },
      { x: 10.02, y: 4.95, z: 5.38, radius: 0.11, height: 4.2 },
      { x: -17.2, y: 3.07, z: -2.95, radius: 0.13, height: 2.88 },
    ];
    for (const col of wrappedCols) {
      const total = Math.floor(54 / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const ang = t * 15 * Math.PI * 2;
        const pos = new THREE.Vector3(
          col.x + Math.cos(ang) * (col.radius + 0.032),
          col.y + t * Math.min(3.75, col.height - 0.1),
          col.z + Math.sin(ang) * (col.radius + 0.032)
        );
        pushBulb(pos, 0.017, i % 4 === 0 ? 0.11 : 0);
      }
    }

    // 3b. Warm Twinkling Fairy Lights Spiraled Through the Dense Front Eave Pine Garlands
    //     (Zone E0, Zone D balcony + awning front edge, and Left Bar / A4–A5 roof edge!)
    const addGarlandFairyWrap = (
      start: [number, number],
      end: [number, number],
      y: number,
      countDesktop: number,
      radius = 0.16
    ) => {
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const len = Math.hypot(dx, dz);
      const nx = -dz / Math.max(0.001, len);
      const nz = dx / Math.max(0.001, len);
      const count = Math.floor(countDesktop / stepMul);
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1);
        const twist = t * (len * 1.4) * Math.PI;
        const offN = Math.cos(twist) * radius + (rnd() - 0.5) * 0.06;
        const offY = Math.sin(twist) * radius * 0.78 + (rnd() - 0.5) * 0.05;
        const pos = new THREE.Vector3(
          start[0] + dx * t + nx * offN,
          y + offY,
          start[1] + dz * t + nz * offN
        );
        const isBright = i % 4 === 0;
        pushBulb(pos, isBright ? 0.019 : 0.014, isBright ? 0.21 : i % 2 === 0 ? 0.14 : 0);
      }
    };

    // Zone E0 front eave + E0–E5 upper pleated awning front beam garland lights
    addGarlandFairyWrap([-9.45, 5.25], [10.05, 5.25], 4.86, 98, 0.16);
    addGarlandFairyWrap([-9.45, 5.32], [10.05, 5.32], 9.17, 52, 0.14);
    // Zone D front balcony eave + Zone D upper pleated awning front eave garland lights
    addGarlandFairyWrap([7.86, -13.8], [7.86, 2.35], 3.94, 88, 0.16);
    addGarlandFairyWrap([7.8, -13.8], [7.8, 0.4], 9.4, 44, 0.14);
    // Left Bar / A4–A5 roof edge + Left Wing E7–E12 eave garland lights
    addGarlandFairyWrap([-12.68, -0.11], [-5.88, -0.11], 2.38, 48, 0.15);
    addGarlandFairyWrap([-13.46, -2.5], [-13.46, 9.6], 5.97, 56, 0.15);

    // 4. Shimmering Vertical Icicle Fairy-Light Curtains across Zone B Front Beam & Wing Eaves
    const addIcicleCurtain = (
      start: [number, number],
      end: [number, number],
      topY: number,
      strandsCount: number,
      maxDrop: number
    ) => {
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const count = Math.floor(strandsCount / stepMul);
      for (let s = 0; s < count; s++) {
        const t = (s + 0.5) / count;
        const sx = start[0] + dx * t;
        const sz = start[1] + dz * t;
        const dropLen = maxDrop * (0.42 + ((s * 37) % 10) / 14);
        const beads = Math.max(3, Math.round(dropLen / 0.14));
        for (let b = 0; b < beads; b++) {
          const pos = new THREE.Vector3(sx, topY - b * 0.14, sz);
          pushBulb(pos, 0.015, b === beads - 1 && s % 3 === 0 ? 0.18 : 0);
        }
      }
    };
    addIcicleCurtain([-8.8, 5.32], [9.6, 5.32], 4.82, 148, 1.02);
    addIcicleCurtain([7.92, -13.8], [7.92, 2.0], 3.9, 78, 0.7);
    addIcicleCurtain([-12.65, -0.05], [-5.9, -0.05], 2.34, 54, 0.64);
    addIcicleCurtain([-13.55, 0.1], [-13.55, 9.4], 5.91, 48, 0.36);

    // Criss-crossing cozy warm fairy canopy directly beneath D-deck over A7-A9 Mơ Màng Coffee!
    const coffeeStrings = graphicsQuality === 'MOBILE' ? 6 : 7;
    for (let r = 0; r < coffeeStrings; r++) {
      const z = -13.6 + (r / (coffeeStrings - 1)) * 12.8;
      const bulbsPerLine = Math.floor(11 / stepMul);
      for (let b = 0; b < bulbsPerLine; b++) {
        const t = b / Math.max(1, bulbsPerLine - 1);
        const x = 4.6 + t * 3.3;
        const sag = Math.sin(t * Math.PI) * 0.22;
        pushBulb(new THREE.Vector3(x, 3.68 - sag, z), 0.018, b % 3 === 0 ? 0.18 : 0);
      }
    }

    // 5. Delicate Overhead Festoon String Lights anchored cleanly to the relocated Stage Pine & Left Cliff Pine!
    const stagePineSpec = VENUE_CONFIG.heroPines[0];
    const centerApex = new THREE.Vector3(stagePineSpec.x, 9.1, stagePineSpec.z);
    const leftApex = new THREE.Vector3(-6.95, 10.1, -16.85);
    const strands: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      [centerApex, new THREE.Vector3(17.8, 11.3, -14.4), 0.72],
      [centerApex, new THREE.Vector3(17.8, 11.3, -7.2), 0.82],
      [centerApex, new THREE.Vector3(17.8, 11.3, 0.0), 0.88],
      [centerApex, new THREE.Vector3(9.8, 9.25, 5.36), 0.72],
      [centerApex, new THREE.Vector3(0.4, 9.25, 5.36), 0.78],
      [leftApex, new THREE.Vector3(-9.3, 9.25, 5.36), 0.72],
      [leftApex, new THREE.Vector3(-20.6, 12.8, 9.6), 0.85],
      [leftApex, new THREE.Vector3(-20.6, 12.8, 0.0), 0.75],
      [new THREE.Vector3(17.8, 11.3, -14.4), new THREE.Vector3(17.8, 11.3, -7.2), 0.38],
      [new THREE.Vector3(17.8, 11.3, -7.2), new THREE.Vector3(17.8, 11.3, 0.0), 0.38],
      [new THREE.Vector3(17.8, 11.3, 0.0), new THREE.Vector3(10.0, 11.65, 12.68), 0.45],
      [new THREE.Vector3(10.0, 11.65, 12.68), new THREE.Vector3(0.4, 11.65, 12.68), 0.35],
      [new THREE.Vector3(0.4, 11.65, 12.68), new THREE.Vector3(-9.3, 11.65, 12.68), 0.35],
      [new THREE.Vector3(-9.3, 11.65, 12.68), new THREE.Vector3(-20.6, 12.8, 9.6), 0.48],
      [new THREE.Vector3(-20.6, 12.8, 9.6), new THREE.Vector3(-20.6, 12.8, 0.0), 0.42],
      // Lush mid-height warm Edison festoon garlands crisscrossing the central courtyard above sightlines!
      [new THREE.Vector3(7.9, 9.2, -10.5), new THREE.Vector3(-13.2, 9.1, -1.6), 1.05],
      [new THREE.Vector3(7.9, 9.2, -5.2), new THREE.Vector3(-13.2, 9.2, 3.2), 1.15],
      [new THREE.Vector3(7.9, 9.2, 0.2), new THREE.Vector3(-9.1, 9.15, 5.34), 0.95],
      [new THREE.Vector3(-13.2, 8.4, -0.8), new THREE.Vector3(9.4, 8.55, 5.34), 1.05],
      [new THREE.Vector3(stagePineSpec.x, 7.9, stagePineSpec.z), new THREE.Vector3(7.9, 8.4, -3.2), 0.85],
      [new THREE.Vector3(stagePineSpec.x, 7.9, stagePineSpec.z), new THREE.Vector3(-12.6, 8.0, -0.5), 0.85],
    ];

    for (const [p0, p1, sag] of strands) {
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      cables.push(new THREE.TubeGeometry(curve, 16, 0.008, 4, false));

      const len = p0.distanceTo(p1);
      const count = Math.max(6, Math.floor((len * 1.15) / stepMul));
      for (let i = 1; i < count; i++) {
        const pt = curve.getPoint(i / count);
        const bulbPos = new THREE.Vector3(pt.x, pt.y - 0.04, pt.z);
        pushBulb(bulbPos, 0.022, i % 2 === 0 ? 0.14 : 0.1);
        dayEdison.push({ pos: bulbPos, scale: 1.05 });
      }
    }

    return { fairyBulbs: bulbs, dayEdisonBulbs: dayEdison, bokehHalos: halos, cableGeos: cables, dropCords: cords };
  }, [heroTreeData, graphicsQuality]);

  // Core physical glowing micro-bulb instances (remount-safe with isDay in deps!)
  const bulbsRef = useRef<THREE.InstancedMesh>(null);
  const dayEdisonRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const dayMesh = dayEdisonRef.current;
    if (dayMesh && isDay) {
      const dummy = new THREE.Object3D();
      dayEdisonBulbs.forEach((b, i) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        dayMesh.setMatrixAt(i, dummy.matrix);
      });
      dayMesh.instanceMatrix.needsUpdate = true;
    }

    const mesh = bulbsRef.current;
    if (!mesh || isDay) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    fairyBulbs.forEach((b, i) => {
      dummy.position.copy(b.pos);
      dummy.scale.setScalar(b.radius / 0.028);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (b.starryWhite) {
        // Crisp warm-white starry champagne canopy lights matching Photos 1–6, 8, 11!
        color.setHSL(0.105 + b.warmShift * 0.02, 0.62, 0.84 + b.warmShift * 0.13);
      } else {
        // Warm honey-gold eave garlands, icicles & Edison festoons
        color.setHSL(0.095 + b.warmShift * 0.03, 0.86, 0.74 + b.warmShift * 0.18);
      }
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fairyBulbs, dayEdisonBulbs, isDay]);

  // Single-draw-call subtle jewel-like photographic Bokeh Starburst Halos!
  const bokehGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const phases = new Float32Array(bokehHalos.length);
    const tints = new Float32Array(bokehHalos.length);
    bokehHalos.forEach((h, i) => {
      phases[i] = h.phase;
      tints[i] = h.warmShift;
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1));
    return geo;
  }, [bokehHalos]);

  const bokehMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0.64 },
        },
        vertexShader: `
          attribute float aPhase;
          attribute float aTint;
          uniform float uTime;
          varying vec2 vUv;
          varying float vTwinkle;
          varying float vTint;
          void main() {
            vUv = uv;
            vTint = aTint;
            vTwinkle = 0.58 + 0.42 * sin(uTime * 3.15 + aPhase);
            vec3 center = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            float sz = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2])) * (0.90 + 0.18 * vTwinkle);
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
          varying float vTint;
          void main() {
            vec2 p = vUv - vec2(0.5);
            float d = length(p) * 2.0;
            if (d > 1.0) discard;
            float core = exp(-d * d * 42.0);
            float halo = exp(-d * d * 12.5) * 0.38;
            float star = (exp(-abs(p.x) * 44.0) * exp(-abs(p.y) * 6.8) + exp(-abs(p.y) * 44.0) * exp(-abs(p.x) * 6.8)) * 0.44;
            float intensity = (core + halo + star) * (1.0 - smoothstep(0.72, 1.0, d));
            vec3 warmAmber = mix(vec3(1.0, 0.72, 0.24), vec3(1.0, 0.93, 0.72), vTint);
            vec3 col = mix(warmAmber, vec3(1.0, 0.98, 0.90), clamp(core * 1.15, 0.0, 1.0));
            gl_FragColor = vec4(col, intensity * vTwinkle * uOpacity);
          }
        `,
      }),
    []
  );

  const bokehRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = bokehRef.current;
    if (!mesh || isDay) return;
    const dummy = new THREE.Object3D();
    bokehHalos.forEach((h, i) => {
      dummy.position.copy(h.pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(h.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [bokehHalos, isDay]);

  const hangingVineGeo = useMemo(() => createHangingVineGeometry(1, 1), []);

  const canopyFoliageMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.pineFoliageMap,
        color: '#FFFFFF',
        mode: 'canopy',
        isDay,
        alphaTest: 0.34,
        windStrength: 0.048,
        sssIntensity: isDay ? 0.26 : 0.38,
        sssColor: '#98B646',
      }),
    [textures.pineFoliageMap, isDay]
  );

  const hangingIvyMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.hangingIvyMap,
        color: '#FFFFFF',
        mode: 'hanging',
        isDay,
        alphaTest: 0.34,
        windStrength: 0.042,
        sssIntensity: isDay ? 0.28 : 0.44,
        sssColor: '#A4C04E',
      }),
    [textures.hangingIvyMap, isDay]
  );

  useEffect(() => {
    return () => {
      frondClusterGeo.dispose();
      hangingVineGeo.dispose();
      bokehMat.dispose();
      canopyFoliageMat.dispose();
      hangingIvyMat.dispose();
      heroTreeData.forEach((t) => {
        t.trunkGeo.dispose();
        t.branches.forEach((b) => b.geo.dispose());
      });
    };
  }, [frondClusterGeo, hangingVineGeo, bokehMat, canopyFoliageMat, hangingIvyMat, heroTreeData]);

  useEffect(() => {
    return () => {
      bokehGeo.dispose();
    };
  }, [bokehGeo]);

  const mergedTreeGeos = useMemo(() => {
    const trunkParts = heroTreeData.map((tree) =>
      placeGeo(tree.trunkGeo.clone(), [tree.spec.x, tree.spec.y, tree.spec.z])
    );
    const branchParts: THREE.BufferGeometry[] = [];
    for (const tree of heroTreeData) {
      for (const br of tree.branches) {
        branchParts.push(placeGeo(br.geo.clone(), [tree.spec.x, tree.spec.y, tree.spec.z]));
      }
    }
    return {
      trunks: mergeStaticGeos(trunkParts),
      branches: mergeStaticGeos(branchParts),
    };
  }, [heroTreeData]);

  const mergedCablesGeo = useMemo(
    () => mergeStaticGeos(cableGeos.map((cg) => cg.clone())),
    [cableGeos]
  );

  useEffect(() => {
    return () => {
      mergedTreeGeos.trunks.dispose();
      mergedTreeGeos.branches.dispose();
    };
  }, [mergedTreeGeos]);

  useEffect(() => {
    return () => {
      mergedCablesGeo.dispose();
    };
  }, [mergedCablesGeo]);

  useFrame((state, delta) => {
    FOLIAGE_WIND_UNIFORM.value = state.clock.elapsedTime;
    bokehMat.uniforms.uTime.value = state.clock.elapsedTime;
    const targetOp = isDay ? 0.0 : lightingMood === 'night' ? 0.78 : 0.62;
    bokehMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      bokehMat.uniforms.uOpacity.value,
      targetOp,
      Math.min(1, delta * 3.0)
    );
  });

  return (
    <group name="PineForestAndFoliageV70">
      {/* Batched Hero Pine Trunks & 32 Organic Tapering Pine Branches (2 draw calls instead of 40!) */}
      <mesh geometry={mergedTreeGeos.trunks} castShadow receiveShadow>
        <meshStandardMaterial
          map={textures.barkMap}
          normalMap={textures.barkNormal}
          normalScale={barkNormalScale}
          roughnessMap={textures.barkRoughness}
          roughness={0.94}
          color={isDay ? '#5D4634' : '#3C2D22'}
        />
      </mesh>
      <mesh geometry={mergedTreeGeos.branches} castShadow>
        <meshStandardMaterial
          map={textures.barkMap}
          roughness={0.94}
          color={isDay ? '#4E3929' : '#2D221A'}
        />
      </mesh>

      {/* Volumetric SSS & Wind-Sway Alpine Pine Needles, Under-Canopy Collar & Eave Garlands */}
      {foliageInstances.length > 0 && (
        <instancedMesh
          ref={foliageMeshRef}
          args={[frondClusterGeo, undefined, foliageInstances.length]}
          material={canopyFoliageMat}
          frustumCulled={false}
          receiveShadow
        />
      )}

      {/* Balcony Volumetric SSS & Wind-Sway 3D Ruffled Hanging Ivy Cascades */}
      <instancedMesh
        ref={ivyRef}
        args={[hangingVineGeo, undefined, ivyInstances.length]}
        material={hangingIvyMat}
        frustumCulled={false}
        receiveShadow
      />

      {/* Batched 21 Overhead Festoon Cables (1 draw call instead of 21!) */}
      <mesh geometry={mergedCablesGeo}>
        <meshBasicMaterial color="#12141A" transparent opacity={0.58} />
      </mesh>
      {dropCords.map((c, idx) => (
        <mesh key={`cord-${idx}`} position={[c.x, c.y, c.z]}>
          <cylinderGeometry args={[0.004, 0.004, c.len, 4]} />
          <meshBasicMaterial color="#12141A" transparent opacity={0.62} />
        </mesh>
      ))}

      {/* Subtle Warm Overhead Edison Festoon Bulbs glimmering softly inside the shady pine canopy in Daytime (Daytime Photo!) */}
      {isDay && dayEdisonBulbs.length > 0 && (
        <instancedMesh
          ref={dayEdisonRef}
          args={[undefined, undefined, dayEdisonBulbs.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.032, 6, 6]} />
          <meshStandardMaterial
            color="#FFF7DC"
            emissive="#FFD47C"
            emissiveIntensity={1.15}
            roughness={0.3}
            toneMapped
          />
        </instancedMesh>
      )}

      {/* Physical Crisp Glowing Micro-Bulb Cores (hidden in crisp daylight so zero floating white dots clutter sky!) */}
      {!isDay && (
        <instancedMesh
          ref={bulbsRef}
          args={[undefined, undefined, fairyBulbs.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.028, 6, 6]} />
          <meshStandardMaterial
            color="#FFFDF4"
            emissive="#FFD076"
            emissiveIntensity={cfg.fairyEmissiveIntensity}
            roughness={0.45}
            toneMapped={false}
          />
        </instancedMesh>
      )}

      {/* Single-Draw-Call Instanced Jewel-Like Photographic Bokeh Halos */}
      {!isDay && bokehHalos.length > 0 && (
        <instancedMesh
          ref={bokehRef}
          args={[bokehGeo, bokehMat, bokehHalos.length]}
          frustumCulled={false}
        />
      )}
    </group>
  );
});
