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

function buildPineTrunk(height: number, baseRadius: number, seed: number) {
  const rnd = createRng(seed);
  const trunkPts: THREE.Vector3[] = [];
  const segs = 10;
  const leanX = (rnd() - 0.5) * 0.18;
  const leanZ = (rnd() - 0.5) * 0.18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const swayX = Math.sin(t * Math.PI * 1.2 + seed) * 0.06 * t + leanX * t * t;
    const swayZ = Math.cos(t * Math.PI * 1.1 + seed) * 0.06 * t + leanZ * t * t;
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
    const rootFlare = v < 0.14 ? Math.pow((0.14 - v) / 0.14, 2) * baseRadius * 0.42 : 0;
    const r = Math.max(0.08, baseRadius * (1 - v * 0.38) + rootFlare);
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const ang = u * Math.PI * 2;
      const gnarl = 1 + Math.sin(ang * 3 + v * 9 + seed) * 0.048;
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
 * V4.1 TRUE-SCALE FAIRY LIGHTS, LIQUID-GOLD ICICLE CURTAINS & BALCONY GREENERY
 * Zero overhead leaf canopies -> 100% unobstructed 360° & bird's-eye spatial experience!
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

  const valleyFoliageInstances = useMemo(() => {
    const list: Array<{ pos: THREE.Vector3; scale: number; yaw: number; pitch: number; tint: string }> = [];
    const pineTints = ['#3D7844', '#316538', '#4A894D', '#2D5C34'];
    const rnd = createRng(7777);
    let idx = 0;

    for (const tree of heroTreeData) {
      if (tree.spec.isStageTree) continue;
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

  // Balcony greenery ribbons aligned precisely to V4.1 true-scale deck eaves!
  const ivyInstances = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number]; tint: string }> = [];
    const rnd = createRng(5555);
    const greens = ['#5C9A52', '#68A85B', '#4A8442', '#70AE60', '#538F4B'];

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
    addLineIvy([-9.3, 5.32], [9.9, 5.32], 4.88, Math.round(16 * mul), 0.52); // E0 fascia above B1-B3
    addLineIvy([7.92, -14.8], [7.92, 2.2], 3.96, Math.round(14 * mul), 0.5); // D3 front fascia
    addLineIvy([-13.0, -0.08], [-6.2, -0.08], 2.9, Math.round(7 * mul), 0.45); // B5-B6 bar balcony edge
    addLineIvy([-13.55, 0.0], [-13.55, 9.6], 5.68, Math.round(10 * mul), 0.48); // E7 fascia above B7-B12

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

  const { fairyBulbs, cableGeos } = useMemo(() => {
    const bulbs: Array<{ pos: THREE.Vector3; radius: number; warmShift: number }> = [];
    const cables: THREE.TubeGeometry[] = [];
    const rnd = createRng(2026);
    const stepMul = graphicsQuality === 'MOBILE' ? 2 : 1;

    // 1. Dense Radiant Golden Spiral Wrap around the Iconic Living Stage Hero Pine Trunk
    const stageTree = heroTreeData[0];
    if (stageTree) {
      const p = stageTree.spec;
      const turns = 30;
      const ptsPerTurn = 16;
      const total = Math.floor((turns * ptsPerTurn) / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const hFrac = (t * p.fairyWrapHeight) / p.height;
        const center = stageTree.trunkCurve.getPoint(Math.min(0.95, hFrac));
        const r = Math.max(0.11, p.trunkRadius * (1 - hFrac * 0.36) + 0.038);
        const ang = t * turns * Math.PI * 2;
        bulbs.push({
          pos: new THREE.Vector3(
            p.x + center.x + Math.cos(ang) * r,
            p.y + center.y,
            p.z + center.z + Math.sin(ang) * r
          ),
          radius: 0.032,
          warmShift: rnd(),
        });
      }
    }

    // 2. Spiral Fairy Wraps on lower courtyard support columns
    const wrappedCols = VENUE_CONFIG.structuralColumns.slice(0, 6);
    for (const col of wrappedCols) {
      const total = Math.floor(42 / stepMul);
      for (let i = 0; i < total; i++) {
        const t = i / total;
        const ang = t * 11 * Math.PI * 2;
        bulbs.push({
          pos: new THREE.Vector3(
            col.x + Math.cos(ang) * (col.radius + 0.04),
            col.y + t * Math.min(3.7, col.height - 0.15),
            col.z + Math.sin(ang) * (col.radius + 0.04)
          ),
          radius: 0.03,
          warmShift: rnd(),
        });
      }
    }

    // 3. Liquid-Gold Icicle Light Curtains along true-scale eaves!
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
            radius: 0.026,
            warmShift: rnd(),
          });
        }
      }
    };
    addIcicleCurtain([-9.1, 5.34], [9.8, 5.34], 4.8, 58, 0.72);
    addIcicleCurtain([7.92, -14.4], [7.92, 2.0], 3.9, 44, 0.62);
    addIcicleCurtain([-13.55, 0.1], [-13.55, 9.4], 5.6, 28, 0.58);

    // 4. Open-Sky High Radial Edison Festoon Strings anchored to true-scale rear poles & stage hero pine!
    const apex = new THREE.Vector3(0.08, 6.45, -11.1);
    const strands: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      [apex, new THREE.Vector3(17.8, 9.7, -14.4), 0.9],
      [apex, new THREE.Vector3(17.8, 9.7, -7.2), 1.0],
      [apex, new THREE.Vector3(17.8, 9.7, 0.0), 1.1],
      [apex, new THREE.Vector3(10.0, 9.6, 12.6), 1.25],
      [apex, new THREE.Vector3(0.4, 9.6, 12.6), 1.3],
      [apex, new THREE.Vector3(-9.2, 9.6, 12.6), 1.25],
      [apex, new THREE.Vector3(-20.6, 10.4, 9.6), 1.25],
      [apex, new THREE.Vector3(-20.6, 10.4, 0.0), 1.05],
      [new THREE.Vector3(17.8, 9.7, -14.4), new THREE.Vector3(17.8, 9.7, -7.2), 0.45],
      [new THREE.Vector3(17.8, 9.7, -7.2), new THREE.Vector3(17.8, 9.7, 0.0), 0.45],
      [new THREE.Vector3(17.8, 9.7, 0.0), new THREE.Vector3(10.0, 9.6, 12.6), 0.7],
      [new THREE.Vector3(10.0, 9.6, 12.6), new THREE.Vector3(0.4, 9.6, 12.6), 0.55],
      [new THREE.Vector3(0.4, 9.6, 12.6), new THREE.Vector3(-9.2, 9.6, 12.6), 0.55],
      [new THREE.Vector3(-9.2, 9.6, 12.6), new THREE.Vector3(-20.6, 10.4, 9.6), 0.65],
      [new THREE.Vector3(-20.6, 10.4, 9.6), new THREE.Vector3(-20.6, 10.4, 0.0), 0.5],
    ];

    for (const [p0, p1, sag] of strands) {
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      cables.push(new THREE.TubeGeometry(curve, 16, 0.01, 4, false));

      const len = p0.distanceTo(p1);
      const count = Math.max(6, Math.floor((len * 1.35) / stepMul));
      for (let i = 1; i < count; i++) {
        const pt = curve.getPoint(i / count);
        bulbs.push({
          pos: new THREE.Vector3(pt.x, pt.y - 0.036, pt.z),
          radius: 0.036,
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
      color.setHSL(0.088 + b.warmShift * 0.028, 0.96, 0.68 + b.warmShift * 0.14);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fairyBulbs]);

  return (
    <group name="PineForestAndFoliageV41">
      {heroTreeData.map((tree) => (
        <group key={tree.spec.id} position={[tree.spec.x, tree.spec.y, tree.spec.z]}>
          <mesh geometry={tree.trunkGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.barkMap}
              normalMap={textures.barkNormal}
              normalScale={new THREE.Vector2(1.4, 1.4)}
              roughnessMap={textures.barkRoughness}
              roughness={0.94}
              color="#684E3A"
            />
          </mesh>
        </group>
      ))}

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

      <instancedMesh ref={ivyRef} args={[undefined, undefined, ivyInstances.length]} receiveShadow>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial
          map={textures.hangingIvyMap}
          alphaTest={0.32}
          side={THREE.DoubleSide}
          roughness={0.86}
          emissive={isDay ? '#000000' : '#1E3F1A'}
          emissiveIntensity={isDay ? 0 : 0.16}
          metalness={0.0}
        />
      </instancedMesh>

      {cableGeos.map((cg, idx) => (
        <mesh key={idx} geometry={cg}>
          <meshBasicMaterial color="#16181E" transparent opacity={0.65} />
        </mesh>
      ))}

      <instancedMesh ref={bulbsRef} args={[undefined, undefined, fairyBulbs.length]} frustumCulled={false}>
        <sphereGeometry args={[0.040, 6, 6]} />
        <meshStandardMaterial
          color={isDay ? '#BCC6D4' : '#FFEBC4'}
          emissive={isDay ? '#000000' : '#FFB03B'}
          emissiveIntensity={cfg.fairyEmissiveIntensity}
          roughness={isDay ? 0.3 : 0.55}
          toneMapped={isDay}
        />
      </instancedMesh>
    </group>
  );
}
