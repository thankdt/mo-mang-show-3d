import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { ALL_SEATS } from '@/data/seatsData';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

function GlassBalconyRail({
  start,
  end,
  y,
  height = 0.7,
  ledIntensity = 2.4,
  isDay = false,
}: {
  start: [number, number];
  end: [number, number];
  y: number;
  height?: number;
  ledIntensity?: number;
  isDay?: boolean;
}) {
  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  const len = Math.hypot(dx, dz);
  const midX = (start[0] + end[0]) * 0.5;
  const midZ = (start[1] + end[1]) * 0.5;
  const rotY = -Math.atan2(dz, dx);

  return (
    <group position={[midX, y, midZ]} rotation={[0, rotY, 0]}>
      <mesh position={[0, height * 0.5, 0]}>
        <boxGeometry args={[len, height, 0.022]} />
        <meshPhysicalMaterial
          color="#CFE8FF"
          transparent
          opacity={0.16}
          roughness={0.08}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[len, 0.036, 0.055]} />
        <meshStandardMaterial color="#3B2B1E" roughness={0.48} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.015, 0.04]}>
        <boxGeometry args={[len, 0.034, 0.034]} />
        <meshStandardMaterial
          color="#FFE8B0"
          emissive="#FFBA42"
          emissiveIntensity={ledIntensity}
          toneMapped={isDay}
        />
      </mesh>
    </group>
  );
}

/**
 * V4.1 TRUE-SCALE 1:1 AMPHITHEATER TIERS & DECKS
 * Every single deck riser, promenade width (2.40m), hammock depth (2.35m), row tread (1.05m–1.16m),
 * and elevation matches `seatsData.ts` to the exact centimeter!
 */
export function AmphitheaterTiers() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const { scene: tableScene } = useGLTF(assetUrl('models/drink-table.glb'));
  const { scene: lanternScene } = useGLTF(assetUrl('models/paper-lantern.glb'));
  const { scene: beanbagScene } = useGLTF(assetUrl('models/beanbag-cushion.glb'));
  const coffeeWallTex = useStageSignTexture(['Mơ Màng Coffee • Acoustic'], 960, 180);

  const beanbagGeo = useMemo(() => {
    let geo: THREE.BufferGeometry | null = null;
    beanbagScene.updateMatrixWorld(true);
    beanbagScene.traverse((child) => {
      if (!geo && (child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        geo = g;
      }
    });
    return geo;
  }, [beanbagScene]);

  const tableGeo = useMemo(() => {
    const geos: THREE.BufferGeometry[] = [];
    tableScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const g = m.geometry.clone();
        m.updateWorldMatrix(true, false);
        g.applyMatrix4(m.matrixWorld);
        geos.push(g);
      }
    });
    return geos;
  }, [tableScene]);

  // Round black pedestal drink tables neatly placed between seat pairs in D3-D10 and E0-E1 (fits cleanly in 1.16m pitch!)
  const drinkTablePositions = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number }> = [];
    const byGroup = new Map<string, typeof ALL_SEATS>();
    for (const s of ALL_SEATS) {
      if (
        (s.section === 'D' && !['D1', 'D2'].includes(s.groupCode)) ||
        s.groupCode === 'E0' ||
        s.groupCode === 'E1'
      ) {
        const arr = byGroup.get(s.groupCode) ?? [];
        arr.push(s);
        byGroup.set(s.groupCode, arr);
      }
    }
    for (const [, seats] of byGroup) {
      seats.sort((a, b) => a.seatNumber - b.seatNumber);
      for (let i = 0; i < seats.length - 1; i += 2) {
        const a = seats[i];
        const b = seats[i + 1];
        if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) > 1.0) continue;
        const mx = (a.position.x + b.position.x) * 0.5;
        const mz = (a.position.z + b.position.z) * 0.5;
        const fwdX = Math.sin(a.yaw) * 0.34;
        const fwdZ = Math.cos(a.yaw) * 0.34;
        list.push({ x: mx + fwdX, y: a.position.y, z: mz + fwdZ });
      }
    }
    return list;
  }, []);

  const tableInstRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const tableShadowRef = useRef<THREE.InstancedMesh>(null);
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
    if (tableShadowRef.current) {
      drinkTablePositions.forEach((p, idx) => {
        dummy.position.set(p.x, p.y + 0.008, p.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(0.72, 0.72, 1);
        dummy.updateMatrix();
        tableShadowRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      tableShadowRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [drinkTablePositions, tableGeo]);

  // Hanging colorful paper lanterns tucked high beneath Floor 2 E0-E5 ceiling (y = 4.35m)
  const paperLanterns = useMemo(() => {
    const palette = ['#F97316', '#06B6D4', '#FFF7ED', '#FB923C', '#38BDF8', '#FFFFFF'];
    const items: Array<{ pos: [number, number, number]; clone: THREE.Object3D }> = [];
    const zRows = [6.2, 7.4, 8.6];
    const cols = graphicsQuality === 'MOBILE' ? 5 : 8;
    let idx = 0;
    for (const z of zRows) {
      for (let i = 0; i < cols; i++) {
        const x = -5.4 + (i / (cols - 1)) * 11.8;
        const col = palette[idx++ % palette.length];
        const clone = lanternScene.clone(true);
        clone.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            const m = c as THREE.Mesh;
            if ((m.material as THREE.MeshStandardMaterial).name === 'LanternPaper') {
              m.material = new THREE.MeshStandardMaterial({
                color: col,
                emissive: isDay ? '#000000' : col,
                emissiveIntensity: isDay ? 0.0 : 1.35,
                roughness: 0.7,
                toneMapped: isDay,
              });
            }
          }
        });
        items.push({ pos: [x, 4.35 + (idx % 2) * 0.08, z], clone });
      }
    }
    return items;
  }, [lanternScene, graphicsQuality, isDay]);

  // Center Lưới Võng plush sculpted GLB beanbags in rich matte editorial linen/velvet hues!
  const centerBeanbags = useMemo(() => {
    const colors = ['#B87A2A', '#9E3446', '#B5522F', '#325E75', '#8C3B5E', '#A84A38', '#C28A2E', '#67436B'];
    return colors.map((col, idx) => ({
      pos: [-3.9 + (idx / (colors.length - 1)) * 9.2, 1.06, 4.12 + (idx % 2 === 0 ? -0.14 : 0.14)] as [
        number,
        number,
        number,
      ],
      rotY: Math.PI + ((idx % 3) - 1) * 0.22,
      col,
    }));
  }, []);

  const woodProps = {
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.woodRoughness,
    roughness: 0.44,
    metalness: 0.05,
  };

  const concreteProps = {
    map: textures.concreteMap,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.54,
    metalness: 0.06,
  };

  return (
    <group name="AmphitheaterTiersV41">
      {/* ====================================================================
          1. MAIN FRONT PROMENADE (3.30m CLEAR WALKWAY + STEPPING STONES — Photos 25, 48 & gallery-05!)
         ==================================================================== */}
      <mesh position={[-1.2, -0.15, -2.02]} receiveShadow>
        <boxGeometry args={[32.0, 0.3, 3.65]} />
        <meshStandardMaterial {...concreteProps} color="#585E68" />
      </mesh>
      {Array.from({ length: 16 }).map((_, i) => (
        <mesh key={i} position={[-7.2 + i * 0.96, 0.02, -1.95]} receiveShadow>
          <boxGeometry args={[0.44, 0.04, 1.35]} />
          <meshStandardMaterial {...concreteProps} color="#827D74" roughness={0.62} />
        </mesh>
      ))}

      {/* ====================================================================
          2. CENTER WING (+Z): A1-A2 (1.05m pitch) -> LƯỚI VÕNG (2.35m) -> B1-B4 (1.12m) -> E0-E5 (1.15m)
         ==================================================================== */}
      {[
        { z: 0.15, y: 0.22, x: 0.73, w: 11.2, d: 1.05 },
        { z: 1.2, y: 0.44, x: 0.73, w: 11.2, d: 1.05 },
        { z: 2.25, y: 0.66, x: -0.95, w: 7.8, d: 1.05 },
      ].map((step, i) => (
        <group key={i}>
          <mesh position={[step.x, step.y * 0.5, step.z]} castShadow receiveShadow>
            <boxGeometry args={[step.w, step.y, step.d]} />
            <meshStandardMaterial {...woodProps} color="#8A613E" />
          </mesh>
          <mesh position={[step.x, step.y - 0.02, step.z - step.d * 0.5 - 0.01]}>
            <boxGeometry args={[step.w, 0.024, 0.024]} />
            <meshStandardMaterial
              color="#FFD98E"
              emissive="#FFA638"
              emissiveIntensity={cfg.ledStripIntensity}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}

      {/* CENTER LƯỚI VÕNG DECK (True 2.35m lounging depth!) */}
      <group position={[0.7, 1.04, 4.12]}>
        <mesh position={[0, -0.08, -1.16]} castShadow>
          <boxGeometry args={[10.8, 0.16, 0.16]} />
          <meshStandardMaterial color="#181C22" roughness={0.55} metalness={0.55} />
        </mesh>
        <mesh position={[0, -0.08, 1.16]} castShadow>
          <boxGeometry args={[10.8, 0.16, 0.16]} />
          <meshStandardMaterial color="#181C22" roughness={0.55} metalness={0.55} />
        </mesh>
        {[-4.2, -2.1, 0, 2.1, 4.2].map((jx, idx) => (
          <mesh key={idx} position={[jx, -0.04, 0]}>
            <boxGeometry args={[0.14, 0.12, 2.35]} />
            <meshStandardMaterial color="#2D2016" roughness={0.78} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[10.6, 2.3]} />
          <meshStandardMaterial
            map={textures.hammockNetMap}
            transparent
            alphaTest={0.22}
            side={THREE.DoubleSide}
            roughness={0.88}
          />
        </mesh>
      </group>
      {beanbagGeo &&
        centerBeanbags.map((bb, idx) => (
          <mesh
            key={idx}
            geometry={beanbagGeo}
            position={bb.pos}
            rotation={[0, bb.rotY, 0]}
            scale={[1.18, 1.05, 1.24]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={bb.col} roughness={0.94} metalness={0.0} />
          </mesh>
        ))}

      {/* B1–B3 GALLERY (1.12m row pitch!) + 1.55m Rear Walkway + B4 Stepped Bench (1.15m pitch!) */}
      {[
        { z: 5.95, y: 1.28 },
        { z: 7.07, y: 1.52 },
        { z: 8.19, y: 1.76 },
      ].map((br, idx) => (
        <mesh key={idx} position={[-0.7, br.y * 0.5, br.z]} receiveShadow>
          <boxGeometry args={[17.8, br.y, 1.12]} />
          <meshStandardMaterial {...woodProps} color="#7B5537" />
        </mesh>
      ))}
      {/* Walkway behind B3 (matches "LỐI ĐI" between B3 and B4 on 2778.png!) */}
      <mesh position={[0.4, 0.88, 9.52]} receiveShadow>
        <boxGeometry args={[17.6, 1.76, 1.6]} />
        <meshStandardMaterial {...concreteProps} color="#52565E" />
      </mesh>
      {/* B4 Stepped Wooden Lounge Bench */}
      <mesh position={[0.85, 1.88, 10.55]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 0.4, 1.14]} />
        <meshStandardMaterial {...woodProps} color="#966A43" />
      </mesh>
      <mesh position={[0.85, 2.18, 11.7]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 0.4, 1.16]} />
        <meshStandardMaterial {...woodProps} color="#9E7148" />
      </mesh>
      <mesh position={[0.85, 2.07, 9.98]}>
        <boxGeometry args={[13.2, 0.026, 0.026]} />
        <meshStandardMaterial color="#FFD98E" emissive="#FFA638" emissiveIntensity={cfg.ledStripIntensity} toneMapped={isDay} />
      </mesh>
      <mesh position={[0.85, 3.6, 12.58]}>
        <planeGeometry args={[15.0, 2.6]} />
        <meshStandardMaterial map={textures.tropicalMuralMap} roughness={0.86} />
      </mesh>

      {/* FOH Sound Mixer Desk beside B2 right wing */}
      <group position={[6.95, 1.52, 7.1]} rotation={[0, -0.12, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[1.65, 0.84, 0.78]} />
          <meshStandardMaterial color="#151820" roughness={0.55} metalness={0.4} />
        </mesh>
        <mesh position={[-0.36, 0.94, 0.02]} rotation={[-0.45, 0, 0]}>
          <boxGeometry args={[0.52, 0.34, 0.04]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={isDay ? 0.3 : 1.5} toneMapped={isDay} />
        </mesh>
        <mesh position={[0.38, 0.86, 0.06]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.68, 0.05, 0.46]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.4} metalness={0.5} />
        </mesh>
      </group>

      {paperLanterns.map((l, idx) => (
        <primitive key={idx} object={l.clone} position={l.pos} scale={0.9} />
      ))}

      {/* === FLOOR 2 OPEN-AIR CENTER GRANDSTAND E0–E5 (1.15m pitch × +0.36m rise — Photo 39!) === */}
      <mesh position={[0.3, 4.83, 9.0]} castShadow receiveShadow>
        <boxGeometry args={[20.0, 0.24, 7.4]} />
        <meshStandardMaterial {...concreteProps} color="#4A4946" />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((rIdx) => {
        const z = 5.95 + rIdx * 1.15;
        const y = 4.95 + rIdx * 0.36;
        return (
          <group key={rIdx}>
            <mesh position={[0.3, y - 0.18, z]} castShadow receiveShadow>
              <boxGeometry args={[19.4, 0.36, 1.16]} />
              <meshStandardMaterial {...woodProps} color="#936741" />
            </mesh>
            {/* Dark shadowed riser kickplate crease for crisp architectural step separation */}
            <mesh position={[0.3, y - 0.18, z - 0.585]}>
              <boxGeometry args={[19.4, 0.30, 0.015]} />
              <meshStandardMaterial color="#2A1C11" roughness={0.92} />
            </mesh>
            <mesh position={[0.3, y - 0.02, z - 0.59]}>
              <boxGeometry args={[19.4, 0.025, 0.025]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFB244"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[-9.4, 5.36]}
        end={[10.0, 5.36]}
        y={4.95}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* ====================================================================
          3. RIGHT WING (+X): A7-A9 + Glowing Alpine Glass & Slatted-Timber Mơ Màng Coffee -> D3-D10 & C
         ==================================================================== */}
      <mesh position={[6.25, 0.16, -9.6]} receiveShadow>
        <boxGeometry args={[3.6, 0.32, 9.4]} />
        <meshStandardMaterial {...woodProps} color="#7B5638" />
      </mesh>

      {/* Architectural Mơ Màng Coffee Pavilion Facade (Vertical Timber Slats + Warm Lit Interior Glass Bays!) */}
      <group name="MoMangCoffeeFacade" position={[8.35, 0, -6.8]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Lower vertical slatted-wood wainscot wall */}
        <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
          <boxGeometry args={[7.4, 1.12, 0.24]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            normalScale={new THREE.Vector2(1.0, 1.0)}
            roughnessMap={textures.slattedWoodRoughness}
            color="#966A43"
            roughness={0.72}
          />
        </mesh>
        {/* Solid warm-wood counter ledge along the café glass front */}
        <mesh position={[0, 1.14, 0.12]} castShadow>
          <boxGeometry args={[7.5, 0.07, 0.44]} />
          <meshStandardMaterial {...woodProps} color="#A67649" />
        </mesh>
        {/* Warm recessed backlit alpine cafe glass window showing backlit shelves, bottles & Edison bulbs! */}
        <mesh position={[0, 2.24, -0.02]}>
          <boxGeometry args={[7.2, 2.16, 0.12]} />
          <meshStandardMaterial
            map={textures.cafeInteriorMap}
            emissiveMap={textures.cafeInteriorMap}
            emissive={isDay ? '#000000' : '#FFB862'}
            emissiveIntensity={isDay ? 0 : 1.15}
            roughness={0.18}
            metalness={0.15}
          />
        </mesh>
        {/* Dark steel architectural fascia header + cantilevered timber canopy */}
        <mesh position={[0, 3.52, 0.04]} castShadow>
          <boxGeometry args={[7.6, 0.52, 0.34]} />
          <meshStandardMaterial color="#181C22" roughness={0.55} metalness={0.55} />
        </mesh>
        <mesh position={[0, 3.24, 0.16]}>
          <boxGeometry args={[7.2, 0.026, 0.026]} />
          <meshStandardMaterial
            color="#FFE2A0"
            emissive="#FFAC3E"
            emissiveIntensity={cfg.ledStripIntensity * 0.9}
            toneMapped={isDay}
          />
        </mesh>
        {/* Crisp Glowing "Mơ Màng Coffee • Acoustic" Calligraphy Sign centered cleanly on fascia beam */}
        <mesh position={[0, 3.52, 0.23]}>
          <planeGeometry args={[4.8, 0.72]} />
          <meshStandardMaterial
            map={coffeeWallTex}
            emissiveMap={coffeeWallTex}
            emissive="#FFC664"
            emissiveIntensity={isDay ? 0.3 : 1.75}
            transparent
            alphaTest={0.05}
            toneMapped={isDay}
          />
        </mesh>
      </group>

      {/* FLOOR 2–3 RIGHT OPEN-AIR GRANDSTAND D3–D10 (True 14.2m span × 1.16m row pitch × +0.40m rise!) */}
      <mesh position={[12.75, 3.92, -6.4]} castShadow receiveShadow>
        <boxGeometry args={[9.7, 0.24, 17.6]} />
        <meshStandardMaterial {...woodProps} color="#68482D" />
      </mesh>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((rIdx) => {
        const x = 8.65 + rIdx * 1.16;
        const y = 4.05 + rIdx * 0.4;
        return (
          <group key={rIdx}>
            <mesh position={[x, y - 0.2, -7.2]} castShadow receiveShadow>
              <boxGeometry args={[1.18, 0.4, 15.4]} />
              <meshStandardMaterial {...woodProps} color="#966A43" />
            </mesh>
            {/* Dark recessed riser shadow strip */}
            <mesh position={[x - 0.595, y - 0.2, -7.2]}>
              <boxGeometry args={[0.015, 0.34, 15.4]} />
              <meshStandardMaterial color="#281A10" roughness={0.92} />
            </mesh>
            <mesh position={[x - 0.6, y - 0.02, -7.2]}>
              <boxGeometry args={[0.025, 0.025, 15.4]} />
              <meshStandardMaterial
                color="#FFD98E"
                emissive="#FFA638"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[7.98, -14.9]}
        end={[7.98, 2.5]}
        y={4.02}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* OPEN-AIR UPPER TERRACE C (1.05m pitch × 4.9m wide!) */}
      {[0, 1, 2, 3].map((cCol) => {
        const x = 8.6 + cCol * 1.05;
        const y = 4.1 + cCol * 0.28;
        return (
          <group key={cCol}>
            <mesh position={[x, y - 0.14, -17.1]} castShadow receiveShadow>
              <boxGeometry args={[1.06, 0.28, 4.9]} />
              <meshStandardMaterial {...woodProps} color="#8E6440" />
            </mesh>
            <mesh position={[x - 0.53, y - 0.015, -17.1]}>
              <boxGeometry args={[0.024, 0.024, 4.9]} />
              <meshStandardMaterial
                color="#FFD98E"
                emissive="#FFA638"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[7.98, -19.6]}
        end={[7.98, -14.9]}
        y={4.1}
        height={0.7}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* ====================================================================
          4. LEFT CLIFF WING (-X): A3 (10.6m) + A4-A5 (12.2m) + A6 -> B5-B12 (1.10m) -> E7-E12 (1.12m)
         ==================================================================== */}
      <group position={[-10.3, 0.34, -9.4]}>
        <mesh position={[0, -0.06, -1.08]}>
          <boxGeometry args={[10.6, 0.14, 0.14]} />
          <meshStandardMaterial color="#181C22" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh position={[0, -0.06, 1.08]}>
          <boxGeometry args={[10.6, 0.14, 0.14]} />
          <meshStandardMaterial color="#181C22" roughness={0.5} metalness={0.7} />
        </mesh>
        {[-4.2, -2.1, 0, 2.1, 4.2].map((jx, idx) => (
          <mesh key={idx} position={[jx, -0.05, 0]}>
            <boxGeometry args={[0.12, 0.12, 2.16]} />
            <meshStandardMaterial color="#1E232C" roughness={0.5} metalness={0.7} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[10.4, 2.12]} />
          <meshStandardMaterial
            map={textures.hammockNetMap}
            transparent
            alphaTest={0.2}
            side={THREE.DoubleSide}
            roughness={0.86}
          />
        </mesh>
      </group>

      <mesh position={[-10.3, 0.17, -5.4]} receiveShadow>
        <boxGeometry args={[12.2, 0.34, 4.2]} />
        <meshStandardMaterial {...woodProps} color="#7A5638" />
      </mesh>
      <mesh position={[-17.85, 1.38, -6.45]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 0.24, 6.0]} />
        <meshStandardMaterial {...woodProps} color="#825C3D" />
      </mesh>

      {/* FLOOR 2 B5–B6 BALCONY ABOVE QUẦY BAR */}
      <mesh position={[-9.6, 2.86, 1.3]} castShadow receiveShadow>
        <boxGeometry args={[7.0, 0.22, 2.8]} />
        <meshStandardMaterial {...woodProps} color="#855E3D" />
      </mesh>
      <GlassBalconyRail
        start={[-13.1, -0.05]}
        end={[-6.1, -0.05]}
        y={2.95}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* FLOOR 2 LEFT GALLERY B7–B12 (1.10m pitch × 9.6m wide!) */}
      <mesh position={[-16.8, 2.74, 1.85]} castShadow receiveShadow>
        <boxGeometry args={[6.9, 0.22, 9.8]} />
        <meshStandardMaterial {...concreteProps} color="#585652" />
      </mesh>
      {[1, 2, 3, 4, 5].map((rIdx) => (
        <mesh key={rIdx} position={[-14.0 - rIdx * 1.1, 2.85 + rIdx * 0.24 - 0.12, 1.85]} receiveShadow>
          <boxGeometry args={[1.12, 0.24, 9.6]} />
          <meshStandardMaterial {...woodProps} color="#88613E" />
        </mesh>
      ))}
      <mesh position={[-17.0, 5.63, 3.6]} castShadow receiveShadow>
        <boxGeometry args={[7.2, 0.22, 12.6]} />
        <meshStandardMaterial color="#181C24" roughness={0.58} metalness={0.55} />
      </mesh>
      <GlassBalconyRail
        start={[-13.45, -3.0]}
        end={[-13.45, 6.8]}
        y={2.85}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <GlassBalconyRail
        start={[-20.2, -3.0]}
        end={[-13.45, -3.0]}
        y={2.85}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* FLOOR 3 LEFT HIGH GRANDSTAND E7–E12 (1.12m pitch × +0.38m rise!) */}
      {[0, 1, 2, 3, 4, 5].map((rIdx) => {
        const x = -14.2 - rIdx * 1.12;
        const y = 5.75 + rIdx * 0.38;
        return (
          <group key={rIdx}>
            <mesh position={[x, y - 0.19, 4.85]} castShadow receiveShadow>
              <boxGeometry args={[1.14, 0.38, 9.8]} />
              <meshStandardMaterial {...woodProps} color="#966A43" />
            </mesh>
            <mesh position={[x + 0.575, y - 0.19, 4.85]}>
              <boxGeometry args={[0.015, 0.32, 9.8]} />
              <meshStandardMaterial color="#281A10" roughness={0.92} />
            </mesh>
            <mesh position={[x + 0.58, y - 0.02, 4.85]}>
              <boxGeometry args={[0.025, 0.025, 9.8]} />
              <meshStandardMaterial
                color="#FFD98E"
                emissive="#FFA638"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[-13.62, -0.05]}
        end={[-13.62, 9.75]}
        y={5.75}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* INSTANCED ROUND BLACK PEDESTAL DRINK TABLES + GROUNDING CONTACT SHADOWS */}
      {tableGeo.map((geom, partIdx) => (
        <instancedMesh
          key={partIdx}
          ref={(el) => {
            tableInstRefs.current[partIdx] = el;
          }}
          args={[geom, undefined, drinkTablePositions.length]}
        >
          <meshStandardMaterial color="#15181F" roughness={0.38} metalness={0.72} />
        </instancedMesh>
      ))}
      <instancedMesh
        ref={tableShadowRef}
        args={[undefined, undefined, drinkTablePositions.length]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={textures.contactShadowMap}
          transparent
          opacity={0.58}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
}

useGLTF.preload(assetUrl('models/drink-table.glb'));
useGLTF.preload(assetUrl('models/paper-lantern.glb'));
useGLTF.preload(assetUrl('models/beanbag-cushion.glb'));
