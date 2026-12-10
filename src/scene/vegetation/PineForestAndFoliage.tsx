import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

const S = VENUE_CONFIG.stageCenter;

/**
 * Deterministic PRNG so trees, foliage clusters, and fairy lights stay 100% consistent across frames
 */
function createRng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

/**
 * Builds a single gnarled organic Tam Đảo Pine trunk + asymmetrical woody branch network
 * (ZERO cones — genuine botanical trunk & branching skeleton!)
 */
function buildPineSkeleton(
  height: number,
  baseRadius: number,
  canopySpread: number,
  seed: number
) {
  const rnd = createRng(seed);

  // Sinuous slightly leaning pine trunk centerline
  const trunkPts: THREE.Vector3[] = [];
  const segs = 10;
  const leanX = (rnd() - 0.5) * 0.55;
  const leanZ = (rnd() - 0.5) * 0.55;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const swayX = Math.sin(t * Math.PI * 1.4 + seed) * 0.16 * t + leanX * t * t;
    const swayZ = Math.cos(t * Math.PI * 1.2 + seed) * 0.14 * t + leanZ * t * t;
    trunkPts.push(new THREE.Vector3(swayX, t * height, swayZ));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);

  // Tapered flared-root trunk mesh via custom radial sweep along curve
  const radialSegs = 10;
  const heightSegs = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= heightSegs; j++) {
    const v = j / heightSegs;
    const center = trunkCurve.getPoint(v);
    const rootFlare = v < 0.12 ? Math.pow((0.12 - v) / 0.12, 2) * baseRadius * 0.55 : 0;
    const r = Math.max(0.055, baseRadius * (1 - v * 0.78) + rootFlare);
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const ang = u * Math.PI * 2;
      const gnarl = 1 + Math.sin(ang * 3 + v * 9 + seed) * 0.06;
      positions.push(
        center.x + Math.cos(ang) * r * gnarl,
        center.y,
        center.z + Math.sin(ang) * r * gnarl
      );
      uvs.push(u * 2, v * 5);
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

  // Generate organic radiating pine boughs & needle pad anchor points
  const branchGeos: THREE.TubeGeometry[] = [];
  const foliageAnchors: Array<{ pos: THREE.Vector3; scale: number; yaw: number; pitch: number }> = [];
  const canopyBulbs: THREE.Vector3[] = [];

  const branchCount = 12;
  for (let b = 0; b < branchCount; b++) {
    const tHeight = 0.48 + (b / (branchCount - 1)) * 0.49;
    const origin = trunkCurve.getPoint(tHeight);
    const azim = b * 2.39996 + rnd() * 0.45; // golden-angle asymmetric natural distribution
    const reach = canopySpread * (0.48 + (1 - Math.abs(tHeight - 0.72) * 1.4) * 0.52) * (0.8 + rnd() * 0.3);
    const droop = -0.1 + (tHeight - 0.55) * 0.85;

    const mid = new THREE.Vector3(
      origin.x + Math.cos(azim) * reach * 0.52,
      origin.y + droop * 0.35 + 0.15,
      origin.z + Math.sin(azim) * reach * 0.52
    );
    const tip = new THREE.Vector3(
      origin.x + Math.cos(azim + (rnd() - 0.5) * 0.3) * reach,
      origin.y + droop + 0.35 + rnd() * 0.45,
      origin.z + Math.sin(azim + (rnd() - 0.5) * 0.3) * reach
    );

    const bCurve = new THREE.CatmullRomCurve3([origin, mid, tip]);
    const bRad = Math.max(0.032, baseRadius * (0.28 - tHeight * 0.14));
    branchGeos.push(new THREE.TubeGeometry(bCurve, 6, bRad, 5, false));

    // Attach 5 overlapping feathery pine-needle bough planes along outer half of each limb
    const frondCount = 5;
    for (let f = 0; f < frondCount; f++) {
      const ft = 0.42 + (f / (frondCount - 1)) * 0.58;
      const fp = bCurve.getPoint(ft);
      foliageAnchors.push({
        pos: new THREE.Vector3(
          fp.x + (rnd() - 0.5) * 0.65,
          fp.y + 0.18 + (rnd() - 0.3) * 0.45,
          fp.z + (rnd() - 0.5) * 0.65
        ),
        scale: 1.35 + (1 - tHeight * 0.35) * 1.15 + rnd() * 0.55,
        yaw: azim + (rnd() - 0.5) * 1.8,
        pitch: -0.35 + (rnd() - 0.5) * 0.55,
      });

      if (f >= 1) {
        canopyBulbs.push(
          new THREE.Vector3(
            fp.x + (rnd() - 0.5) * 0.35,
            fp.y - 0.12 - rnd() * 0.25,
            fp.z + (rnd() - 0.5) * 0.35
          )
        );
      }
    }
  }

  // Crown top pine needle cluster
  const crown = trunkCurve.getPoint(0.98);
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2;
    foliageAnchors.push({
      pos: new THREE.Vector3(
        crown.x + Math.cos(a) * 0.75,
        crown.y + 0.1 + rnd() * 0.55,
        crown.z + Math.sin(a) * 0.75
      ),
      scale: 1.45 + rnd() * 0.55,
      yaw: a,
      pitch: -0.25,
    });
  }

  return { trunkGeo, trunkCurve, branchGeos, foliageAnchors, canopyBulbs };
}

/**
 * Hero Tam Đảo Pine Trees (alpha-masked needle fronds), Spiral Trunk Fairy Lights,
 * Criss-Crossing Overhead Festoon String Lights (1,100+ bulbs in 1 draw call!),
 * Cascading Balcony Ivy Vines & Background Hillside Forest.
 */
export function PineForestAndFoliage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];

  // Build organic skeletons for all 5 hero venue pine trees
  const heroTreeData = useMemo(() => {
    return VENUE_CONFIG.heroPines.map((p, idx) => ({
      spec: p,
      ...buildPineSkeleton(p.height, p.trunkRadius, p.canopySpread, 1200 + idx * 331),
    }));
  }, []);

  // Build crossed dual-card alpha foliage cluster geometry (so every bough has lush 3D volume from all angles!)
  const frondClusterGeo = useMemo(() => {
    const g1 = new THREE.PlaneGeometry(1.55, 1.45);
    g1.rotateX(-Math.PI * 0.32);
    const g2 = new THREE.PlaneGeometry(1.55, 1.45);
    g2.rotateY(Math.PI * 0.5);
    g2.rotateX(-Math.PI * 0.32);

    // Merge g1 + g2 cleanly into one BufferGeometry
    const pos1 = g1.attributes.position.array as Float32Array;
    const pos2 = g2.attributes.position.array as Float32Array;
    const uv1 = g1.attributes.uv.array as Float32Array;
    const uv2 = g2.attributes.uv.array as Float32Array;
    const n1 = g1.attributes.normal.array as Float32Array;
    const n2 = g2.attributes.normal.array as Float32Array;
    const i1 = Array.from(g1.index!.array);
    const i2 = Array.from(g2.index!.array).map((v) => v + pos1.length / 3);

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute([...pos1, ...pos2], 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute([...n1, ...n2], 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute([...uv1, ...uv2], 2));
    merged.setIndex([...i1, ...i2]);
    return merged;
  }, []);

  // Flatten all hero pine foliage bough transforms + distant mountain forest boughs into ONE InstancedMesh!
  const foliageInstances = useMemo(() => {
    const list: Array<{ pos: THREE.Vector3; scale: number; yaw: number; pitch: number; tint: string }> = [];
    const pineTints = ['#4D884F', '#3E7541', '#5D9955', '#396E3C', '#68A35A'];
    let idx = 0;

    for (const tree of heroTreeData) {
      const stride = graphicsQuality === 'MOBILE' ? 2 : 1;
      for (let i = 0; i < tree.foliageAnchors.length; i += stride) {
        const a = tree.foliageAnchors[i];
        list.push({
          pos: new THREE.Vector3(tree.spec.x + a.pos.x, tree.spec.y + a.pos.y, tree.spec.z + a.pos.z),
          scale: a.scale,
          yaw: a.yaw,
          pitch: a.pitch,
          tint: pineTints[idx++ % pineTints.length],
        });
      }
    }

    // Add lush hillside background pine silhouettes framing the upper ridge & cliff flanks
    const rnd = createRng(7777);
    const bgTreeCount = graphicsQuality === 'MOBILE' ? 14 : 32;
    for (let t = 0; t < bgTreeCount; t++) {
      const ang = -1.35 + (t / (bgTreeCount - 1)) * 2.55;
      const dist = 31 + rnd() * 14;
      const bx = S.x + Math.cos(ang) * dist;
      const bz = S.z + Math.sin(ang) * dist;
      const by = 8.2 + (dist - 31) * 0.25 + rnd() * 2.5;
      for (let k = 0; k < 3; k++) {
        list.push({
          pos: new THREE.Vector3(
            bx + (rnd() - 0.5) * 2.2,
            by + 3.0 + k * 2.2,
            bz + (rnd() - 0.5) * 2.2
          ),
          scale: 2.8 + rnd() * 1.4,
          yaw: rnd() * Math.PI * 2,
          pitch: -0.15,
          tint: pineTints[(idx++ + k) % pineTints.length],
        });
      }
    }

    return list;
  }, [heroTreeData, graphicsQuality]);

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

  // === CASCADING ALPHA-MASKED BALCONY IVY CURTAINS (Replaces lumpy dodecahedron blobs!) ===
  const ivyInstances = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number]; tint: string }> = [];
    const rnd = createRng(5555);
    const greens = ['#72B86A', '#82C474', '#5FA659', '#8DCD7C', '#67AE61'];

    const addArcIvy = (r: number, y: number, a0: number, a1: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1);
        const a = a0 + (a1 - a0) * t;
        const arcLen = Math.abs(a1 - a0) * r;
        const panelW = (arcLen / Math.max(1, count - 1)) * 1.28;
        const panelH = 0.72 + rnd() * 0.34;
        items.push({
          pos: [S.x + Math.cos(a) * r, y - panelH * 0.42, S.z + Math.sin(a) * r],
          rotY: -a - Math.PI / 2,
          scale: [panelW, panelH, 1],
          tint: greens[Math.floor(rnd() * greens.length)],
        });
      }
    };

    const mul = graphicsQuality === 'MOBILE' ? 0.65 : 1.0;
    addArcIvy(11.62, 4.35, -0.50, 0.20, Math.round(14 * mul)); // B7-B12 overhanging ivy curtain
    addArcIvy(15.96, 3.30, 0.05, 0.62, Math.round(14 * mul)); // E0 front balcony ivy curtain
    addArcIvy(11.86, 2.88, 0.61, 0.90, Math.round(7 * mul)); // B5-B6 bar balcony ivy
    addArcIvy(10.84, 2.55, -1.07, -0.53, Math.round(8 * mul)); // A6 upper terrace ivy
    addArcIvy(17.28, 5.25, -0.63, 0.04, Math.round(13 * mul)); // D1 front ivy edge
    addArcIvy(7.42, 1.15, -1.02, -0.51, Math.round(7 * mul)); // A3 hammock ivy

    return items;
  }, [graphicsQuality]);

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

  // === ALL FAIRY LIGHT BULBS & CATENARY STRING CABLES (1 InstancedMesh for 1,100+ glowing bulbs!!) ===
  const { fairyBulbs, cableGeos } = useMemo(() => {
    const bulbs: Array<{ pos: THREE.Vector3; radius: number; warmShift: number }> = [];
    const cables: THREE.TubeGeometry[] = [];
    const rnd = createRng(2026);
    const stepMul = graphicsQuality === 'MOBILE' ? 2 : 1;

    // 1. Dense Golden Spiral Fairy Wraps around Hero Pines (especially Stage Pine #1!)
    for (const tree of heroTreeData) {
      const p = tree.spec;
      const turns = p.isStageTree ? 26 : 14;
      const ptsPerTurn = p.isStageTree ? 14 : 8;
      const total = Math.floor((turns * ptsPerTurn) / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const hFrac = (t * p.fairyWrapHeight) / p.height;
        const center = tree.trunkCurve.getPoint(Math.min(0.95, hFrac));
        const r = Math.max(0.11, p.trunkRadius * (1 - hFrac * 0.72) + 0.045);
        const ang = t * turns * Math.PI * 2;
        bulbs.push({
          pos: new THREE.Vector3(
            p.x + center.x + Math.cos(ang) * r,
            p.y + center.y,
            p.z + center.z + Math.sin(ang) * r
          ),
          radius: p.isStageTree ? 0.036 : 0.032,
          warmShift: rnd(),
        });
      }
      // Canopy fairy sparkle lights dangling in pine boughs
      for (let i = 0; i < tree.canopyBulbs.length; i += stepMul) {
        const b = tree.canopyBulbs[i];
        bulbs.push({
          pos: new THREE.Vector3(p.x + b.x, p.y + b.y, p.z + b.z),
          radius: 0.048,
          warmShift: rnd(),
        });
      }
    }

    // 2. Spiral Fairy Wraps on key foreground structural columns (exact from target-ui-night.png!)
    const wrappedCols = VENUE_CONFIG.structuralColumns.slice(0, 4);
    for (const col of wrappedCols) {
      const total = Math.floor(44 / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const ang = t * 12 * Math.PI * 2;
        bulbs.push({
          pos: new THREE.Vector3(
            col.x + Math.cos(ang) * (col.radius + 0.05),
            col.y + t * 3.4,
            col.z + Math.sin(ang) * (col.radius + 0.05)
          ),
          radius: 0.032,
          warmShift: rnd(),
        });
      }
    }

    // 3. Criss-Crossing Overhead Festoon String Lights spanning the entire amphitheater sky!
    const strands: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      // From Stage Hero Pine radiating to B, D, E, Bar & A6
      [new THREE.Vector3(-5.35, 7.6, -1.45), new THREE.Vector3(5.2, 5.3, -4.8), 1.1],
      [new THREE.Vector3(-5.35, 7.9, -1.45), new THREE.Vector3(6.4, 5.2, -0.6), 1.2],
      [new THREE.Vector3(-5.35, 7.5, -1.45), new THREE.Vector3(5.1, 4.9, 3.6), 1.05],
      [new THREE.Vector3(-5.35, 6.8, -1.45), new THREE.Vector3(2.8, 3.6, 8.2), 1.0],
      [new THREE.Vector3(-5.35, 8.2, -1.45), new THREE.Vector3(2.3, 5.4, -8.3), 1.15],
      [new THREE.Vector3(-5.35, 7.2, -1.45), new THREE.Vector3(-4.2, 5.2, -9.8), 0.9],
      // Upper spans from mid-tier to D & E grandstands
      [new THREE.Vector3(5.2, 5.4, -4.8), new THREE.Vector3(10.2, 8.4, -5.4), 0.85],
      [new THREE.Vector3(6.4, 5.3, -0.6), new THREE.Vector3(11.8, 8.2, 0.5), 0.85],
      [new THREE.Vector3(5.1, 5.0, 3.6), new THREE.Vector3(10.6, 7.8, 5.8), 0.8],
      // Cross-amphitheater canopy festoons
      [new THREE.Vector3(2.3, 5.5, -8.3), new THREE.Vector3(5.2, 5.3, -4.8), 0.55],
      [new THREE.Vector3(5.2, 5.3, -4.8), new THREE.Vector3(6.4, 5.2, -0.6), 0.5],
      [new THREE.Vector3(6.4, 5.2, -0.6), new THREE.Vector3(5.1, 5.0, 3.6), 0.5],
      [new THREE.Vector3(5.1, 5.0, 3.6), new THREE.Vector3(3.2, 4.2, 9.2), 0.6],
      // Stage pine to valley pine glow strand
      [new THREE.Vector3(-5.35, 7.4, -1.45), new THREE.Vector3(-12.2, 6.2, 3.8), 0.95],
    ];

    for (const [p0, p1, sag] of strands) {
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      cables.push(new THREE.TubeGeometry(curve, 16, 0.012, 4, false));

      const len = p0.distanceTo(p1);
      const count = Math.max(6, Math.floor((len * 1.65) / stepMul));
      for (let i = 1; i < count; i++) {
        const pt = curve.getPoint(i / count);
        bulbs.push({
          pos: new THREE.Vector3(pt.x, pt.y - 0.04, pt.z),
          radius: 0.046,
          warmShift: rnd(),
        });
      }
    }

    return { fairyBulbs: bulbs, cableGeos: cables };
  }, [heroTreeData, graphicsQuality]);

  const bulbsRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = bulbsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    fairyBulbs.forEach((b, i) => {
      dummy.position.copy(b.pos);
      dummy.scale.setScalar(b.radius / 0.045);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Warm champagne to honey-amber filament variance
      color.setHSL(0.095 + b.warmShift * 0.032, 0.95, 0.68 + b.warmShift * 0.16);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fairyBulbs]);

  return (
    <group name="PineForestAndFoliage">
      {/* === HERO TAM ĐẢO PINE TRUNKS & GNARLED WOODY BRANCHES === */}
      {heroTreeData.map((tree) => (
        <group key={tree.spec.id} position={[tree.spec.x, tree.spec.y, tree.spec.z]}>
          <mesh geometry={tree.trunkGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.barkMap}
              normalMap={textures.barkNormal}
              normalScale={new THREE.Vector2(1.15, 1.15)}
              roughnessMap={textures.barkRoughness}
              roughness={0.92}
              color="#7A614A"
            />
          </mesh>
          {tree.branchGeos.map((bg, bIdx) => (
            <mesh key={bIdx} geometry={bg} castShadow>
              <meshStandardMaterial
                map={textures.barkMap}
                roughness={0.92}
                color="#5C4837"
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* === INSTANCED ALPHA-MASKED PINE NEEDLE BOUGH CANOPIES (ZERO CONES!) === */}
      <instancedMesh
        ref={foliageMeshRef}
        args={[frondClusterGeo, undefined, foliageInstances.length]}
        castShadow={graphicsQuality === 'ULTRA'}
        receiveShadow
      >
        <meshStandardMaterial
          map={textures.pineFoliageMap}
          alphaTest={0.32}
          side={THREE.DoubleSide}
          roughness={0.86}
          metalness={0.02}
        />
      </instancedMesh>

      {/* === CASCADING ALPHA-MASKED BALCONY IVY CURTAINS === */}
      <instancedMesh
        ref={ivyRef}
        args={[undefined, undefined, ivyInstances.length]}
        receiveShadow
      >
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial
          map={textures.hangingIvyMap}
          alphaTest={0.32}
          side={THREE.DoubleSide}
          roughness={0.88}
          metalness={0.0}
        />
      </instancedMesh>

      {/* === FESTOON STRING CABLES === */}
      {cableGeos.map((cg, idx) => (
        <mesh key={idx} geometry={cg}>
          <meshBasicMaterial color="#16181E" />
        </mesh>
      ))}

      {/* === 1,100+ INSTANCED WARM GOLDEN FAIRY LIGHT BULBS (OFF IN DAYTIME!) === */}
      <instancedMesh
        ref={bulbsRef}
        args={[undefined, undefined, fairyBulbs.length]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.046, 6, 6]} />
        <meshStandardMaterial
          color={lightingMood === 'day' ? '#BCC6D4' : '#FFF3D1'}
          emissive={lightingMood === 'day' ? '#000000' : '#FFB945'}
          emissiveIntensity={cfg.fairyEmissiveIntensity}
          roughness={lightingMood === 'day' ? 0.3 : 0.6}
          toneMapped={lightingMood === 'day'}
        />
      </instancedMesh>
    </group>
  );
}
