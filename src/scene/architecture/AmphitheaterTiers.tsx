import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { ALL_SEATS } from '@/data/seatsData';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

const S = VENUE_CONFIG.stageCenter;

/**
 * Shared exact polar-arc extruded deck builder matching seat polar coordinates:
 * world (x, z) = (S.x + cos(theta)*r, S.z + sin(theta)*r), top surface at y = thickness
 */
export function createPolarArcGeo(
  innerR: number,
  outerR: number,
  startTheta: number,
  endTheta: number,
  thickness: number,
  segments = 32
) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = startTheta + ((endTheta - startTheta) * i) / segments;
    const x = Math.cos(a) * outerR;
    const y = -Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startTheta + ((endTheta - startTheta) * i) / segments;
    const x = Math.cos(a) * innerR;
    const y = -Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: segments,
  });
  geo.rotateX(-Math.PI / 2);

  // World-scaled planar UVs for clean PBR wood/concrete tiling
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.28, pos.getZ(i) * 0.28);
  }
  uv.needsUpdate = true;
  return geo;
}

export function createArcLedTube(
  radius: number,
  startTheta: number,
  endTheta: number,
  tubeRadius = 0.024,
  segments = 32
) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = startTheta + ((endTheta - startTheta) * i) / segments;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments + 6, tubeRadius, 6, false);
}

/**
 * Multi-level curved amphitheater tiers, hammocks, B4 bench, covered galleries,
 * stepped D & E grandstands, drink tables, hanging paper lanterns, awnings & roof canopy C.
 */
export function AmphitheaterTiers() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];

  const { scene: tableScene } = useGLTF(assetUrl('models/drink-table.glb'));
  const { scene: lanternScene } = useGLTF(assetUrl('models/paper-lantern.glb'));

  // Extract first mesh geometry from drink-table.glb for ultra-fast InstancedMesh
  const tableGeo = useMemo(() => {
    const geometries: THREE.BufferGeometry[] = [];
    tableScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const g = m.geometry.clone();
        m.updateWorldMatrix(true, false);
        g.applyMatrix4(m.matrixWorld);
        geometries.push(g);
      }
    });
    return geometries;
  }, [tableScene]);

  // Compute drink table positions between every pair of seats in D1-D10 and E1-E5!
  const drinkTablePositions = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number }> = [];
    const grouped = new Map<string, typeof ALL_SEATS>();
    for (const seat of ALL_SEATS) {
      if (
        seat.section === 'D' ||
        (seat.section === 'E' && ['E1', 'E2', 'E3', 'E4', 'E5'].includes(seat.groupCode))
      ) {
        const arr = grouped.get(seat.groupCode) ?? [];
        arr.push(seat);
        grouped.set(seat.groupCode, arr);
      }
    }
    for (const [, seats] of grouped) {
      for (let i = 0; i < seats.length - 1; i += 2) {
        const a = seats[i];
        const b = seats[i + 1];
        // Place small round drink table slightly forward between pairs
        const mx = (a.position.x + b.position.x) * 0.5;
        const mz = (a.position.z + b.position.z) * 0.5;
        const dx = S.x - mx;
        const dz = S.z - mz;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        list.push({
          x: mx + (dx / len) * 0.34,
          y: a.position.y,
          z: mz + (dz / len) * 0.34,
        });
      }
    }
    return list;
  }, []);

  const tableInstRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  useEffect(() => {
    const dummy = new THREE.Object3D();
    tableInstRefs.current.forEach((mesh) => {
      if (!mesh) return;
      drinkTablePositions.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }, [drinkTablePositions, tableGeo]);

  // All major curved architectural deck slabs
  const deckGeos = useMemo(() => {
    return {
      // Lower courtyard wooden floor under A1-A2, A7-A9 & main promenade
      courtyardBase: createPolarArcGeo(5.3, 12.2, -0.58, 0.92, 0.32, 44),
      a1Tier: createPolarArcGeo(5.8, 6.82, -0.42, 0.68, 0.08, 36),
      a2Tier: createPolarArcGeo(6.8, 7.86, -0.45, 0.72, 0.24, 36),
      a7Tier: createPolarArcGeo(7.92, 8.96, -0.10, 0.74, 0.42, 32),
      a8Tier: createPolarArcGeo(8.94, 9.96, -0.11, 0.75, 0.60, 32),
      a9Tier: createPolarArcGeo(9.94, 11.0, -0.11, 0.76, 0.78, 32),

      // A4-A5 left-center terraces
      a4Tier: createPolarArcGeo(7.95, 8.95, -0.60, -0.06, 0.64, 24),
      a5Tier: createPolarArcGeo(8.95, 10.05, -0.62, -0.06, 0.84, 24),

      // A3 Hammock wooden frame & net platform (left side behind stage)
      a3DeckFrame: createPolarArcGeo(7.45, 10.45, -1.04, -0.49, 0.22, 24),
      a3NetSurface: createPolarArcGeo(7.72, 10.18, -1.01, -0.52, 0.02, 24),

      // Center Lưới Võng decorative lounge strip between A1-A2 & B1-B3
      centerHammockFrame: createPolarArcGeo(10.9, 12.1, -0.06, 0.56, 0.20, 24),
      centerHammockNet: createPolarArcGeo(11.05, 11.95, -0.04, 0.54, 0.02, 24),

      // A6 high back-left terrace
      a6Deck: createPolarArcGeo(10.85, 13.0, -1.10, -0.52, 0.28, 24),

      // B1-B3 & B4 Covered Ground/Mid Gallery
      b13Floor: createPolarArcGeo(12.0, 15.1, 0.16, 0.66, 0.28, 30),
      b2Step: createPolarArcGeo(13.08, 15.1, 0.16, 0.66, 0.18, 28),
      b3Step: createPolarArcGeo(14.04, 15.1, 0.16, 0.66, 0.18, 28),
      b4BenchLower: createPolarArcGeo(15.05, 16.35, 0.15, 0.67, 0.44, 30),
      b4BenchBack: createPolarArcGeo(16.05, 16.55, 0.15, 0.67, 0.92, 28),
      b14Ceiling: createPolarArcGeo(11.8, 16.5, 0.15, 0.68, 0.18, 30),

      // B5-B6 Balcony above Bar
      b56Deck: createPolarArcGeo(11.9, 14.3, 0.61, 0.92, 0.22, 20),
      b56Roof: createPolarArcGeo(11.7, 14.5, 0.60, 0.93, 0.15, 20),

      // B7-B12 Central Covered Gallery (6 gentle risers)
      b712Slab: createPolarArcGeo(11.75, 17.45, -0.50, 0.20, 0.24, 34),
      b712Roof: createPolarArcGeo(11.55, 17.55, -0.51, 0.21, 0.18, 34),

      // E0-E5 Mid-Upper Gallery
      e05Slab: createPolarArcGeo(16.0, 21.2, 0.04, 0.64, 0.26, 34),
      e0Curb: createPolarArcGeo(16.0, 17.0, 0.04, 0.64, 0.20, 32),

      // Top Roofed Grandstand C (3 stepped rows + dramatic polycarbonate canopy!)
      cTier1: createPolarArcGeo(25.25, 26.25, -0.48, 0.38, 0.42, 36),
      cTier2: createPolarArcGeo(26.22, 27.22, -0.48, 0.38, 0.44, 36),
      cTier3: createPolarArcGeo(27.18, 28.45, -0.48, 0.38, 0.46, 36),
      cCanopyRoof: createPolarArcGeo(24.6, 28.9, -0.50, 0.40, 0.10, 36),
    };
  }, []);

  // Dynamically generate 10 steeply stepped wooden bleacher risers for D1-D10 + LED strips!
  const dSteps = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 10; i++) {
      const inner = 17.28 + i * 0.80;
      const outer = inner + 0.86;
      const y = 5.25 + i * 0.36;
      arr.push({
        i,
        y,
        slab: createPolarArcGeo(inner, outer, -0.65, 0.05, 0.36, 30),
        led: createArcLedTube(inner + 0.02, -0.64, 0.04, 0.022, 28),
      });
    }
    return arr;
  }, []);

  // Dynamically generate 6 stepped risers for E7-E12 + LED strips!
  const eHighSteps = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 6; i++) {
      const inner = 21.08 + i * 0.80;
      const outer = inner + 0.86;
      const y = 5.05 + i * 0.33;
      arr.push({
        i,
        y,
        slab: createPolarArcGeo(inner, outer, 0.05, 0.61, 0.33, 28),
        led: createArcLedTube(inner + 0.02, 0.06, 0.60, 0.022, 26),
      });
    }
    return arr;
  }, []);

  // Continuous golden balcony LED fascia strips (gives that unmistakable layered horizontal glow in target-ui-night.png!)
  const fasciaLeds = useMemo(
    () => [
      { y: 0.23, geo: createArcLedTube(6.8, -0.42, 0.68, 0.024, 34) },
      { y: 0.77, geo: createArcLedTube(9.94, -0.10, 0.74, 0.024, 30) },
      { y: 1.15, geo: createArcLedTube(7.46, -1.03, -0.50, 0.025, 22) }, // A3 hammock front glow
      { y: 2.55, geo: createArcLedTube(10.86, -1.08, -0.53, 0.026, 22) }, // A6 fascia
      { y: 2.25, geo: createArcLedTube(15.08, 0.16, 0.66, 0.026, 28) }, // B4 curved bench amber LED
      { y: 2.88, geo: createArcLedTube(11.92, 0.61, 0.91, 0.025, 18) }, // B5-B6 balcony glow
      { y: 3.30, geo: createArcLedTube(16.02, 0.04, 0.63, 0.028, 32) }, // E0 front fascia glow
      { y: 4.35, geo: createArcLedTube(11.65, -0.50, 0.20, 0.030, 32) }, // B7-B12 canopy beam LED
      { y: 8.90, geo: createArcLedTube(25.25, -0.47, 0.37, 0.032, 34) }, // C grandstand base LED
      { y: 12.15, geo: createArcLedTube(24.72, -0.48, 0.38, 0.028, 34) }, // C roof eave LED
    ],
    []
  );

  // Curved back wall for B1-B4 tropical mural (exact from real video 00:32 & 00:36!)
  const muralWallGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(16.45, 16.45, 2.55, 30, 1, true, Math.PI * 0.5 - 0.67, 0.52);
    return geo;
  }, []);

  // Pleated terracotta-orange retractable fabric awning panels over D1-D10!
  const awningPanels = useMemo(() => {
    const panels = [];
    for (let k = 0; k < 6; k++) {
      const rInner = 18.2 + k * 1.05;
      const rOuter = rInner + 0.96;
      const y = 8.45 + k * 0.36;
      panels.push({
        k,
        y,
        geo: createPolarArcGeo(rInner, rOuter, -0.63, 0.04, 0.04, 24),
      });
    }
    return panels;
  }, []);

  // White arched canopy bows over E1-E5 (straight from real video 00:28!)
  const eCanopyArches = useMemo(() => {
    const arches: THREE.TubeGeometry[] = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      const theta = 0.08 + ((0.58 - 0.08) * i) / (count - 1);
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 10; j++) {
        const t = j / 10;
        const r = 16.7 + t * 4.2;
        const archLift = Math.sin(t * Math.PI) * 0.65;
        const y = 5.4 + t * 0.85 + archLift;
        pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
      }
      arches.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.045, 6, false));
    }
    return arches;
  }, []);

  // Hanging colorful paper lanterns under B1-B3 ceiling (real video 00:36!)
  const paperLanterns = useMemo(() => {
    const palette = ['#F97316', '#06B6D4', '#FFF7ED', '#EF4444', '#FBBF24'];
    const items: Array<{ pos: [number, number, number]; color: string; clone: THREE.Object3D }> = [];
    const rows = [12.9, 14.1, 15.2];
    let idx = 0;
    for (const r of rows) {
      const count = graphicsQuality === 'MOBILE' ? 4 : 7;
      for (let i = 0; i < count; i++) {
        const theta = 0.20 + ((0.60 - 0.20) * i) / (count - 1);
        const col = palette[idx++ % palette.length];
        const clone = lanternScene.clone(true);
        clone.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            const m = c as THREE.Mesh;
            if ((m.material as THREE.MeshStandardMaterial).name === 'LanternPaper') {
              m.material = new THREE.MeshStandardMaterial({
                color: col,
                emissive: col,
                emissiveIntensity: lightingMood === 'day' ? 0.15 : 1.15,
                roughness: 0.72,
                toneMapped: false,
              });
            }
          }
        });
        items.push({
          pos: [Math.cos(theta) * r, 3.85 + (r - 12.9) * 0.14, Math.sin(theta) * r],
          color: col,
          clone,
        });
      }
    }
    return items;
  }, [lanternScene, graphicsQuality, lightingMood]);

  // Decorative center Lưới Võng beanbags (between A1-A2 and B1-B3 — purely visual ambiance matching real video 00:04!)
  const centerBeanbags = useMemo(() => {
    const cols = ['#EC4899', '#F59E0B', '#38BDF8', '#EF4444', '#A855F7', '#FACC15', '#FB923C'];
    return cols.map((col, idx) => {
      const t = idx / (cols.length - 1);
      const theta = 0.0 + t * 0.50;
      const r = 11.45;
      return {
        pos: [Math.cos(theta) * r, 1.32, Math.sin(theta) * r] as [number, number, number],
        col,
      };
    });
  }, []);

  const woodMatProps = {
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.woodRoughness,
    roughness: 0.62,
    metalness: 0.04,
  };

  const concreteMatProps = {
    map: textures.concreteMap,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.68,
    metalness: 0.05,
  };

  return (
    <group name="AmphitheaterTiers" position={[S.x, 0, S.z]}>
      {/* === LOWER AMPHITHEATER COURTYARD & KHU A TIERS === */}
      <mesh geometry={deckGeos.courtyardBase} position={[0, -0.32, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#A67A52" />
      </mesh>
      <mesh geometry={deckGeos.a1Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#B8875B" />
      </mesh>
      <mesh geometry={deckGeos.a2Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#BA8B5E" />
      </mesh>
      <mesh geometry={deckGeos.a7Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#B48458" />
      </mesh>
      <mesh geometry={deckGeos.a8Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#B48458" />
      </mesh>
      <mesh geometry={deckGeos.a9Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#B08156" />
      </mesh>
      <mesh geometry={deckGeos.a4Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#B78A5F" />
      </mesh>
      <mesh geometry={deckGeos.a5Tier} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#B78A5F" />
      </mesh>

      {/* === KHU A3 HAMMOCK LOUNGE DECK (Woven Rope Net!) === */}
      <mesh geometry={deckGeos.a3DeckFrame} position={[0, 0.93, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#6E4C32" />
      </mesh>
      <mesh geometry={deckGeos.a3NetSurface} position={[0, 1.15, 0]} receiveShadow>
        <meshStandardMaterial
          map={textures.hammockNetMap}
          transparent
          alphaTest={0.2}
          side={THREE.DoubleSide}
          roughness={0.85}
        />
      </mesh>

      {/* === CENTER LƯỚI VÕNG STRIP BETWEEN A1-A2 & B1-B3 === */}
      <mesh geometry={deckGeos.centerHammockFrame} position={[0, 1.05, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#5D3E28" />
      </mesh>
      <mesh geometry={deckGeos.centerHammockNet} position={[0, 1.26, 0]}>
        <meshStandardMaterial
          map={textures.hammockNetMap}
          transparent
          alphaTest={0.2}
          side={THREE.DoubleSide}
          roughness={0.85}
        />
      </mesh>
      {centerBeanbags.map((bb, idx) => (
        <mesh key={idx} position={bb.pos} scale={[1.1, 0.58, 1.15]} castShadow>
          <sphereGeometry args={[0.38, 14, 10]} />
          <meshStandardMaterial color={bb.col} roughness={0.88} />
        </mesh>
      ))}

      {/* === KHU A6 UPPER BACK-LEFT OPEN TERRACE === */}
      <mesh geometry={deckGeos.a6Deck} position={[0, 2.27, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#9E734E" />
      </mesh>

      {/* === KHU B1–B4 COVERED GALLERY + CURVED WOOD BENCH + TROPICAL MURAL === */}
      <mesh geometry={deckGeos.b13Floor} position={[0, 1.28, 0]} receiveShadow>
        <meshStandardMaterial {...concreteMatProps} color="#7A7773" />
      </mesh>
      <mesh geometry={deckGeos.b2Step} position={[0, 1.56, 0]} receiveShadow>
        <meshStandardMaterial {...concreteMatProps} color="#7F7B76" />
      </mesh>
      <mesh geometry={deckGeos.b3Step} position={[0, 1.74, 0]} receiveShadow>
        <meshStandardMaterial {...concreteMatProps} color="#827D78" />
      </mesh>
      {/* Curved Wooden Lounge Bench B4 */}
      <mesh geometry={deckGeos.b4BenchLower} position={[0, 1.82, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#C48F59" />
      </mesh>
      <mesh geometry={deckGeos.b4BenchBack} position={[0, 1.82, 0]} receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#A67443" />
      </mesh>
      {/* Warm timber gallery ceiling over B1-B4 */}
      <mesh geometry={deckGeos.b14Ceiling} position={[0, 4.12, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#704B2F" />
      </mesh>
      {/* Tropical Botanical Painted Wall behind B4 */}
      <mesh geometry={muralWallGeo} position={[0, 3.05, 0]}>
        <meshStandardMaterial
          map={textures.tropicalMuralMap}
          side={THREE.BackSide}
          roughness={0.88}
        />
      </mesh>
      {/* Colorful Hanging Paper Lanterns under B1-B3 ceiling */}
      {paperLanterns.map((l, idx) => (
        <primitive key={idx} object={l.clone} position={l.pos} scale={0.92} />
      ))}

      {/* === KHU B5-B6 ELEVATED BALCONY ABOVE BAR === */}
      <mesh geometry={deckGeos.b56Deck} position={[0, 2.66, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#A8794F" />
      </mesh>
      <mesh geometry={deckGeos.b56Roof} position={[0, 5.25, 0]} castShadow>
        <meshStandardMaterial color="#1D222B" roughness={0.62} metalness={0.45} />
      </mesh>

      {/* === KHU B7–B12 CENTRAL COVERED GALLERY (sleek canopy below D1 sightline!) === */}
      <mesh geometry={deckGeos.b712Slab} position={[0, 1.91, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...concreteMatProps} color="#76736E" />
      </mesh>
      {/* Internal stepped wooden risers inside B7-B12 */}
      {[1, 2, 3, 4, 5].map((rIdx) => (
        <mesh
          key={rIdx}
          geometry={createPolarArcGeo(11.9 + rIdx * 0.9, 17.4, -0.48, 0.19, 0.16, 24)}
          position={[0, 2.15 + (rIdx - 1) * 0.16, 0]}
          receiveShadow
        >
          <meshStandardMaterial {...woodMatProps} color="#A77B54" />
        </mesh>
      ))}
      <mesh geometry={deckGeos.b712Roof} position={[0, 4.35, 0]} castShadow>
        <meshStandardMaterial {...woodMatProps} color="#4A3525" roughness={0.78} />
      </mesh>

      {/* === KHU E0–E5 MID-UPPER GALLERY WITH WHITE CURVED CANOPY ARCHES === */}
      <mesh geometry={deckGeos.e05Slab} position={[0, 3.12, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...concreteMatProps} color="#827F7A" />
      </mesh>
      <mesh geometry={deckGeos.e0Curb} position={[0, 3.10, 0]} receiveShadow>
        <meshStandardMaterial {...concreteMatProps} color="#96928C" />
      </mesh>
      {/* Internal E1-E5 terrace steps */}
      {[1, 2, 3, 4].map((idx) => (
        <mesh
          key={idx}
          geometry={createPolarArcGeo(17.1 + idx * 0.8, 21.15, 0.05, 0.63, 0.20, 24)}
          position={[0, 3.55 + (idx - 1) * 0.20, 0]}
          receiveShadow
        >
          <meshStandardMaterial {...woodMatProps} color="#A67A52" />
        </mesh>
      ))}
      {/* Signature White Curved Canopy Arches over E1-E5 */}
      {eCanopyArches.map((geo, idx) => (
        <mesh key={idx} geometry={geo}>
          <meshStandardMaterial color="#E6E9EF" roughness={0.38} metalness={0.45} />
        </mesh>
      ))}

      {/* === KHU D1–D10 STEEPLY STEPPED HILLSIDE WOODEN GRANDSTAND + LED RISERS === */}
      {dSteps.map((st) => (
        <group key={st.i}>
          <mesh geometry={st.slab} position={[0, st.y - 0.34, 0]} castShadow receiveShadow>
            <meshStandardMaterial {...woodMatProps} color="#B48150" />
          </mesh>
          <mesh geometry={st.led} position={[0, st.y - 0.04, 0]}>
            <meshStandardMaterial
              color="#FFE09C"
              emissive="#FFB43B"
              emissiveIntensity={cfg.ledStripIntensity}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Retractable Pleated Terracotta-Orange Fabric Shade Awning over D1-D10 (matte, zero neon glare!) */}
      {awningPanels.map((p) => (
        <mesh key={p.k} geometry={p.geo} position={[0, p.y, 0]} castShadow>
          <meshStandardMaterial
            color="#B54C22"
            roughness={0.94}
            metalness={0.0}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* === KHU E7–E12 HIGH ORANGE-CHAIR TIER === */}
      {eHighSteps.map((st) => (
        <group key={st.i}>
          <mesh geometry={st.slab} position={[0, st.y - 0.33, 0]} castShadow receiveShadow>
            <meshStandardMaterial {...woodMatProps} color="#B07E4E" />
          </mesh>
          <mesh geometry={st.led} position={[0, st.y - 0.04, 0]}>
            <meshStandardMaterial
              color="#FFE09C"
              emissive="#FFB43B"
              emissiveIntensity={cfg.ledStripIntensity}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* === KHU C TOP-MOST ROOFED POLYCARBONATE GRANDSTAND === */}
      <mesh geometry={deckGeos.cTier1} position={[0, 8.48, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#AE7D4E" />
      </mesh>
      <mesh geometry={deckGeos.cTier2} position={[0, 8.91, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#AE7D4E" />
      </mesh>
      <mesh geometry={deckGeos.cTier3} position={[0, 9.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...woodMatProps} color="#AE7D4E" />
      </mesh>
      {/* Translucent Pitched Polycarbonate Canopy Roof over Khu C */}
      <mesh geometry={deckGeos.cCanopyRoof} position={[0, 12.15, 0]} castShadow>
        <meshPhysicalMaterial
          color="#DCE6F2"
          roughness={0.32}
          metalness={0.1}
          transmission={0.22}
          transparent
          opacity={0.76}
          emissive="#FFE3B3"
          emissiveIntensity={lightingMood === 'day' ? 0.0 : 0.2}
        />
      </mesh>

      {/* === CONTINUOUS WARM GOLDEN LED BALCONY FASCIA STRIPS === */}
      {fasciaLeds.map((fl, idx) => (
        <mesh key={idx} geometry={fl.geo} position={[0, fl.y, 0]}>
          <meshStandardMaterial
            color="#FFE09C"
            emissive="#FFAF38"
            emissiveIntensity={cfg.ledStripIntensity}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* === INSTANCED ROUND BLACK PEDESTAL DRINK TABLES (D1-D10 & E1-E5) === */}
      {tableGeo.map((geom, partIdx) => (
        <instancedMesh
          key={partIdx}
          ref={(el) => {
            tableInstRefs.current[partIdx] = el;
          }}
          args={[geom, undefined, drinkTablePositions.length]}
          position={[-S.x, 0, -S.z]}
        >
          <meshStandardMaterial color="#181C23" roughness={0.44} metalness={0.68} />
        </instancedMesh>
      ))}
    </group>
  );
}

useGLTF.preload(assetUrl('models/drink-table.glb'));
useGLTF.preload(assetUrl('models/paper-lantern.glb'));
