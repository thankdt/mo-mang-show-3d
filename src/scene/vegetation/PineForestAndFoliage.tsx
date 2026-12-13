import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

function createRng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

/**
 * Builds a realistic organic rough-barked Tam Đảo Pine trunk.
 * Strictly omits overhead foliage canopies on the Stage Hero Pine so 360° & top-down views
 * show 100% of the open amphitheater, stage & all 868 seats without leaf blockage!
 */
function buildPineTrunk(height: number, baseRadius: number, seed: number) {
  const rnd = createRng(seed);
  const trunkPts: THREE.Vector3[] = [];
  const segs = 10;
  const leanX = (rnd() - 0.5) * 0.22;
  const leanZ = (rnd() - 0.5) * 0.22;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const swayX = Math.sin(t * Math.PI * 1.2 + seed) * 0.08 * t + leanX * t * t;
    const swayZ = Math.cos(t * Math.PI * 1.1 + seed) * 0.07 * t + leanZ * t * t;
    trunkPts.push(new THREE.Vector3(swayX, t * height, swayZ));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);

  const radialSegs = 12;
  const heightSegs = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= heightSegs; j++) {
    const v = j / heightSegs;
    const center = trunkCurve.getPoint(v);
    const rootFlare = v < 0.14 ? Math.pow((0.14 - v) / 0.14, 2) * baseRadius * 0.45 : 0;
    const r = Math.max(0.09, baseRadius * (1 - v * 0.42) + rootFlare);
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const ang = u * Math.PI * 2;
      const gnarl = 1 + Math.sin(ang * 3 + v * 9 + seed) * 0.05;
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

  return { trunkGeo, trunkCurve };
}

/**
 * V3.1 OPEN-SKY LUMINOUS FAIRY LIGHT & BALCONY GREENERY SYSTEM:
 * - ZERO overhanging upper tree canopies blocking 360° / top-down views!
 * - Iconic fairy-wrapped living Stage Pine trunk (32 dense golden spiral coils!)
 * - Low cliffside valley pine tops far below the stage rim framing the Tam Đảo drop-off
 * - Lush cascading emerald balcony ivy ribbons along E0, D3, B5-B6 & E7 eaves
 * - SIGNATURE LIQUID-GOLD ICICLE LIGHT CURTAINS (rèm đèn thác vàng — exact from official photos 2625, 2639, 2644!)
 * - High open-sky radial Edison bulb festoon strings crisscrossing gracefully above the entire bowl!
 */
export function PineForestAndFoliage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const heroTreeData = useMemo(() => {
    return VENUE_CONFIG.heroPines.map((p, idx) => ({
      spec: p,
      ...buildPineTrunk(p.height, p.trunkRadius, 1200 + idx * 331),
    }));
  }, []);

  // Crossed dual-card alpha foliage cluster used ONLY for deep below-cliff valley pines (y <= 1.2m — NEVER above venue!)
  const frondClusterGeo = useMemo(() => {
    const g1 = new THREE.PlaneGeometry(1.45, 1.35);
    g1.rotateX(-Math.PI * 0.32);
    const g2 = new THREE.PlaneGeometry(1.45, 1.35);
    g2.rotateY(Math.PI * 0.5);
    g2.rotateX(-Math.PI * 0.32);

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

  // Only low cliffside valley pine boughs (strictly below stage rim y <= 1.4m, ZERO overhead canopy!)
  const valleyFoliageInstances = useMemo(() => {
    const list: Array<{ pos: THREE.Vector3; scale: number; yaw: number; pitch: number; tint: string }> = [];
    const pineTints = ['#3D7844', '#316538', '#4A894D', '#2D5C34'];
    const rnd = createRng(7777);
    let idx = 0;

    for (const tree of heroTreeData) {
      if (tree.spec.isStageTree) continue; // ZERO foliage canopy on Stage Hero Pine!
      const topY = tree.spec.y + tree.spec.height;
      const count = graphicsQuality === 'MOBILE' ? 4 : 8;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + rnd() * 0.4;
        const rad = 0.6 + rnd() * 1.9;
        list.push({
          pos: new THREE.Vector3(
            tree.spec.x + Math.cos(ang) * rad,
            topY - 1.6 + rnd() * 1.4,
            tree.spec.z + Math.sin(ang) * rad
          ),
          scale: 1.55 + rnd() * 0.7,
          yaw: ang,
          pitch: -0.25,
          tint: pineTints[idx++ % pineTints.length],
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
    valleyFoliageInstances.forEach((f, i) => {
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
  }, [valleyFoliageInstances]);

  // === LUSH WARM-UPLIT BALCONY GREENERY RIBBONS (aligned to V3.1 lofty deck eaves!) ===
  const ivyInstances = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number]; tint: string }> = [];
    const rnd = createRng(5555);
    const greens = ['#7BC66F', '#8ED37E', '#67B35F', '#95D984', '#72BE6A'];

    const addLineIvy = (
      start: [number, number],
      end: [number, number],
      y: number,
      count: number,
      heightScale = 0.52
    ) => {
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const totalLen = Math.hypot(dx, dz);
      const rotY = -Math.atan2(dz, dx);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const panelW = (totalLen / count) * 1.2;
        const panelH = heightScale + rnd() * 0.22;
        items.push({
          pos: [start[0] + dx * t, y - panelH * 0.44, start[1] + dz * t],
          rotY,
          scale: [panelW, panelH, 1],
          tint: greens[Math.floor(rnd() * greens.length)],
        });
      }
    };

    const mul = graphicsQuality === 'MOBILE' ? 0.65 : 1.0;
    addLineIvy([-8.8, 3.62], [9.6, 3.62], 4.98, Math.round(16 * mul), 0.52); // E0 fascia above B1-B3
    addLineIvy([7.38, -11.2], [7.38, 2.0], 4.14, Math.round(13 * mul), 0.5); // D3 front fascia above Mơ Màng Coffee
    addLineIvy([-11.7, -0.04], [-5.8, -0.04], 2.92, Math.round(7 * mul), 0.45); // B5-B6 bar balcony edge
    addLineIvy([-11.75, -1.1], [-11.75, 7.6], 5.7, Math.round(10 * mul), 0.48); // E7 fascia above B7-B12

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

  // === ALL SPARKLING FAIRY LIGHTS: SPIRAL TRUNK + LIQUID-GOLD ICICLE CURTAINS + HIGH FESTOONS ===
  const { fairyBulbs, cableGeos } = useMemo(() => {
    const bulbs: Array<{ pos: THREE.Vector3; radius: number; warmShift: number }> = [];
    const cables: THREE.TubeGeometry[] = [];
    const rnd = createRng(2026);
    const stepMul = graphicsQuality === 'MOBILE' ? 2 : 1;

    // 1. Dense Radiant Golden Spiral Wrap around the Iconic Living Stage Hero Pine Trunk
    const stageTree = heroTreeData[0];
    if (stageTree) {
      const p = stageTree.spec;
      const turns = 32;
      const ptsPerTurn = 16;
      const total = Math.floor((turns * ptsPerTurn) / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const hFrac = (t * p.fairyWrapHeight) / p.height;
        const center = stageTree.trunkCurve.getPoint(Math.min(0.95, hFrac));
        const r = Math.max(0.12, p.trunkRadius * (1 - hFrac * 0.4) + 0.042);
        const ang = t * turns * Math.PI * 2;
        bulbs.push({
          pos: new THREE.Vector3(
            p.x + center.x + Math.cos(ang) * r,
            p.y + center.y,
            p.z + center.z + Math.sin(ang) * r
          ),
          radius: 0.036,
          warmShift: rnd(),
        });
      }
    }

    // 2. Spiral Fairy Wraps on lower courtyard support columns (strictly below Floor 2!)
    const wrappedCols = VENUE_CONFIG.structuralColumns.slice(0, 6);
    for (const col of wrappedCols) {
      const total = Math.floor(42 / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const ang = t * 11 * Math.PI * 2;
        bulbs.push({
          pos: new THREE.Vector3(
            col.x + Math.cos(ang) * (col.radius + 0.04),
            col.y + t * Math.min(3.8, col.height - 0.15),
            col.z + Math.sin(ang) * (col.radius + 0.04)
          ),
          radius: 0.032,
          warmShift: rnd(),
        });
      }
    }

    // 3. SIGNATURE SHIMMERING GOLDEN ICICLE LIGHT CURTAINS ("Rèm đèn thác vàng" — exact from photos 2625, 2639, 2644!)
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
        const dropLen = maxDrop * (0.45 + ((s * 37) % 10) / 16);
        const beads = Math.max(2, Math.round(dropLen / 0.18));
        for (let b = 0; b < beads; b++) {
          bulbs.push({
            pos: new THREE.Vector3(sx, topY - b * 0.17, sz),
            radius: 0.028,
            warmShift: rnd(),
          });
        }
      }
    };
    // Waterfall golden icicles along E0 eaves (above B1-B3 entrance!), D3 eaves (above Coffee), & E7 eaves!
    addIcicleCurtain([-8.5, 3.65], [9.4, 3.65], 4.88, 56, 0.72);
    addIcicleCurtain([7.38, -10.8], [7.38, 1.8], 4.06, 38, 0.62);
    addIcicleCurtain([-11.75, -1.0], [-11.75, 7.4], 5.62, 26, 0.58);

    // 4. Open-Sky High Radial Edison Bulb Festoon Strings crisscrossing gracefully above the entire bowl!
    const strands: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      // Radiating high from circular canopy crest to rear perimeter poles (y = 7.4..10.6m — 100% unobstructed!)
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(15.2, 10.6, -10.8), 0.85],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(15.2, 10.6, -4.8), 0.95],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(15.2, 10.6, 1.2), 1.0],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(9.4, 10.2, 9.4), 1.1],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(0.4, 10.2, 9.4), 1.15],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(-8.6, 10.2, 9.4), 1.1],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(-17.2, 10.8, 7.4), 1.1],
      [new THREE.Vector3(0.1, 7.1, -6.35), new THREE.Vector3(-17.2, 10.8, -0.8), 0.95],
      // Perimeter sky-ring festoons connecting rear poles around the entire U-amphitheater
      [new THREE.Vector3(15.2, 10.6, -10.8), new THREE.Vector3(15.2, 10.6, -4.8), 0.45],
      [new THREE.Vector3(15.2, 10.6, -4.8), new THREE.Vector3(15.2, 10.6, 1.2), 0.45],
      [new THREE.Vector3(15.2, 10.6, 1.2), new THREE.Vector3(9.4, 10.2, 9.4), 0.65],
      [new THREE.Vector3(9.4, 10.2, 9.4), new THREE.Vector3(0.4, 10.2, 9.4), 0.55],
      [new THREE.Vector3(0.4, 10.2, 9.4), new THREE.Vector3(-8.6, 10.2, 9.4), 0.55],
      [new THREE.Vector3(-8.6, 10.2, 9.4), new THREE.Vector3(-17.2, 10.8, 7.4), 0.6],
      [new THREE.Vector3(-17.2, 10.8, 7.4), new THREE.Vector3(-17.2, 10.8, -0.8), 0.5],
    ];

    for (const [p0, p1, sag] of strands) {
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      cables.push(new THREE.TubeGeometry(curve, 16, 0.01, 4, false));

      const len = p0.distanceTo(p1);
      const count = Math.max(6, Math.floor((len * 1.45) / stepMul));
      for (let i = 1; i < count; i++) {
        const pt = curve.getPoint(i / count);
        bulbs.push({
          pos: new THREE.Vector3(pt.x, pt.y - 0.04, pt.z),
          radius: 0.048,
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
      color.setHSL(0.095 + b.warmShift * 0.032, 0.96, 0.72 + b.warmShift * 0.16);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fairyBulbs]);

  return (
    <group name="PineForestAndFoliageV31">
      {/* === ICONIC LIVING STAGE PINE TRUNK + DEEP VALLEY CLIFF PINE TRUNKS === */}
      {heroTreeData.map((tree) => (
        <group key={tree.spec.id} position={[tree.spec.x, tree.spec.y, tree.spec.z]}>
          <mesh geometry={tree.trunkGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.barkMap}
              normalMap={textures.barkNormal}
              normalScale={new THREE.Vector2(1.15, 1.15)}
              roughnessMap={textures.barkRoughness}
              roughness={0.92}
              color="#7E644C"
            />
          </mesh>
        </group>
      ))}

      {/* === LOW BELOW-RIM VALLEY PINE TOPS ONLY (ZERO UPPER CANOPY OBSTRUCTION!) === */}
      {valleyFoliageInstances.length > 0 && (
        <instancedMesh
          ref={foliageMeshRef}
          args={[frondClusterGeo, undefined, valleyFoliageInstances.length]}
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
      )}

      {/* === WARM-UPLIT BALCONY GREENERY RIBBONS === */}
      <instancedMesh ref={ivyRef} args={[undefined, undefined, ivyInstances.length]} receiveShadow>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial
          map={textures.hangingIvyMap}
          alphaTest={0.32}
          side={THREE.DoubleSide}
          roughness={0.84}
          emissive={isDay ? '#000000' : '#2C5926'}
          emissiveIntensity={isDay ? 0 : 0.35}
          metalness={0.0}
        />
      </instancedMesh>

      {/* === OPEN-SKY FESTOON CABLES === */}
      {cableGeos.map((cg, idx) => (
        <mesh key={idx} geometry={cg}>
          <meshBasicMaterial color="#16181E" transparent opacity={0.65} />
        </mesh>
      ))}

      {/* === 1,500+ INSTANCED WARM GOLDEN FAIRY & ICICLE CURTAIN BULBS === */}
      <instancedMesh ref={bulbsRef} args={[undefined, undefined, fairyBulbs.length]} frustumCulled={false}>
        <sphereGeometry args={[0.046, 6, 6]} />
        <meshStandardMaterial
          color={isDay ? '#BCC6D4' : '#FFF6D6'}
          emissive={isDay ? '#000000' : '#FFC04D'}
          emissiveIntensity={cfg.fairyEmissiveIntensity}
          roughness={isDay ? 0.3 : 0.55}
          toneMapped={isDay}
        />
      </instancedMesh>
    </group>
  );
}
