import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { ALL_SEATS } from '@/data/seatsData';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

/**
 * Slim Crystal-Clear Tempered Glass Balcony Railing + Warm Gold LED Fascia Ribbon
 * Keeps 100% of upper back-row sightlines crisp and unobstructed!
 */
function GlassBalconyRail({
  start,
  end,
  y,
  height = 0.72,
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
      {/* Crystal-Clear Tempered Glass Panel */}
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
      {/* Ultra-slim timber top cap */}
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[len, 0.036, 0.055]} />
        <meshStandardMaterial color="#3B2B1E" roughness={0.48} metalness={0.2} />
      </mesh>
      {/* Brilliant Warm Golden LED Floor-Edge Ribbon */}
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
 * V3.1 REAL OPEN-AIR 3-WING STEEP AMPHITHEATER ARCHITECTURE
 * - ZERO opaque overhead tarps blocking 360° / top-down views!
 * - Lofty B1–B4 & B7–B12 galleries (tall 2.5m–3.6m clear openings -> ZERO ceiling clipping even from very back B4!)
 * - Steep stadium rakes on D3–D10 (+0.52m/row), E0–E5 (+0.48m/row), E7–E12 (+0.50m/row), and C (+0.28m/col)
 *   so EVERY SINGLE BACK-ROW SEAT sees 100% of the entire circular wooden stage, band & neon sign below!
 */
export function AmphitheaterTiers() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const { scene: tableScene } = useGLTF(assetUrl('models/drink-table.glb'));
  const { scene: lanternScene } = useGLTF(assetUrl('models/paper-lantern.glb'));
  const coffeeWallTex = useStageSignTexture(['Mơ Màng Coffee', 'Tam Đảo • Acoustic'], 768, 256);

  // Extract drink-table.glb geometry parts for 1-draw-call InstancedMesh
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

  // Small round black pedestal drink tables placed cleanly between seat pairs in D3-D10 and E0-E1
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
        if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) > 1.2) continue;
        const mx = (a.position.x + b.position.x) * 0.5;
        const mz = (a.position.z + b.position.z) * 0.5;
        const fwdX = Math.sin(a.yaw) * 0.3;
        const fwdZ = Math.cos(a.yaw) * 0.3;
        list.push({ x: mx + fwdX, y: a.position.y, z: mz + fwdZ });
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

  // Hanging colorful paper lanterns tucked HIGH under the lofty B1-B3 ceiling (y = 4.42m — zero stage view block!)
  const paperLanterns = useMemo(() => {
    const palette = ['#F97316', '#06B6D4', '#FFF7ED', '#FB923C', '#38BDF8', '#FFFFFF'];
    const items: Array<{ pos: [number, number, number]; clone: THREE.Object3D }> = [];
    const zRows = [4.35, 5.45, 6.55];
    const cols = graphicsQuality === 'MOBILE' ? 5 : 8;
    let idx = 0;
    for (const z of zRows) {
      for (let i = 0; i < cols; i++) {
        const x = -5.2 + (i / (cols - 1)) * 11.2;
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
        items.push({ pos: [x, 4.4 + (idx % 2) * 0.08, z], clone });
      }
    }
    return items;
  }, [lanternScene, graphicsQuality, isDay]);

  // Center Lưới Võng plush beanbags (between A2 and B1)
  const centerBeanbags = useMemo(() => {
    const colors = ['#EAB308', '#EF4444', '#F59E0B', '#38BDF8', '#EC4899', '#F43F5E', '#EAB308', '#A855F7'];
    return colors.map((col, idx) => ({
      pos: [-3.8 + (idx / (colors.length - 1)) * 9.0, 1.15, 2.75] as [number, number, number],
      col,
    }));
  }, []);

  const woodProps = {
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.woodRoughness,
    roughness: 0.58,
    metalness: 0.04,
  };

  const concreteProps = {
    map: textures.concreteMap,
    normalMap: textures.concreteNormal,
    roughnessMap: textures.concreteRoughness,
    roughness: 0.68,
    metalness: 0.05,
  };

  return (
    <group name="AmphitheaterTiersV31">
      {/* ====================================================================
          1. MAIN HORIZONTAL PROMENADE ("LỐI ĐI") & STEPPING STONES (Photo 2620)
         ==================================================================== */}
      <mesh position={[-0.6, -0.15, -1.6]} receiveShadow>
        <boxGeometry args={[26.5, 0.3, 3.2]} />
        <meshStandardMaterial {...concreteProps} color="#585E68" />
      </mesh>
      {Array.from({ length: 14 }).map((_, i) => (
        <mesh key={i} position={[-6.8 + i * 1.02, 0.02, -1.45]} receiveShadow>
          <boxGeometry args={[0.45, 0.04, 1.15]} />
          <meshStandardMaterial color="#9BA0AA" roughness={0.74} />
        </mesh>
      ))}

      {/* ====================================================================
          2. CENTER WING (+Z): A1-A2 -> LƯỚI VÕNG -> LOFTY B1-B4 -> OPEN-AIR STEEP E0-E5
         ==================================================================== */}
      {[
        { z: -0.15, y: 0.25, w: 12.2, d: 0.85 },
        { z: 0.65, y: 0.48, w: 12.2, d: 0.85 },
        { z: 1.42, y: 0.72, w: 11.4, d: 0.85 },
      ].map((step, i) => (
        <group key={i}>
          <mesh position={[1.1, step.y * 0.5, step.z]} castShadow receiveShadow>
            <boxGeometry args={[step.w, step.y, step.d]} />
            <meshStandardMaterial {...woodProps} color="#A4764C" />
          </mesh>
          <mesh position={[1.1, step.y - 0.02, step.z - step.d * 0.5 - 0.01]}>
            <boxGeometry args={[step.w, 0.03, 0.03]} />
            <meshStandardMaterial
              color="#FFE6A8"
              emissive="#FFB840"
              emissiveIntensity={cfg.ledStripIntensity}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}

      {/* CENTER LƯỚI VÕNG DECK */}
      <group position={[0.7, 1.04, 2.72]}>
        <mesh position={[0, -0.08, -0.82]} castShadow>
          <boxGeometry args={[10.8, 0.16, 0.16]} />
          <meshStandardMaterial color="#1C2026" roughness={0.6} metalness={0.5} />
        </mesh>
        <mesh position={[0, -0.08, 0.82]} castShadow>
          <boxGeometry args={[10.8, 0.16, 0.16]} />
          <meshStandardMaterial color="#1C2026" roughness={0.6} metalness={0.5} />
        </mesh>
        {[-4.2, -2.1, 0, 2.1, 4.2].map((jx, idx) => (
          <mesh key={idx} position={[jx, -0.04, 0]}>
            <boxGeometry args={[0.14, 0.12, 1.65]} />
            <meshStandardMaterial color="#3B2B1E" roughness={0.75} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[10.6, 1.62]} />
          <meshStandardMaterial
            map={textures.hammockNetMap}
            transparent
            alphaTest={0.22}
            side={THREE.DoubleSide}
            roughness={0.88}
          />
        </mesh>
      </group>
      {centerBeanbags.map((bb, idx) => (
        <mesh key={idx} position={bb.pos} scale={[1.18, 0.58, 1.24]} castShadow>
          <sphereGeometry args={[0.42, 14, 10]} />
          <meshStandardMaterial color={bb.col} roughness={0.88} />
        </mesh>
      ))}

      {/* LOFTY B1–B3 & B4 COVERED GROUND GALLERY (Steeply raked B1:1.32 -> B4:2.45m, Lofty 4.95m ceiling!) */}
      <mesh position={[0.2, 0.66, 4.15]} receiveShadow>
        <boxGeometry args={[17.2, 1.32, 0.98]} />
        <meshStandardMaterial {...woodProps} color="#926946" />
      </mesh>
      <mesh position={[0.2, 0.79, 5.1]} receiveShadow>
        <boxGeometry args={[17.2, 1.58, 0.98]} />
        <meshStandardMaterial {...woodProps} color="#966D49" />
      </mesh>
      <mesh position={[0.2, 0.92, 6.05]} receiveShadow>
        <boxGeometry args={[17.2, 1.84, 0.98]} />
        <meshStandardMaterial {...woodProps} color="#9B714C" />
      </mesh>
      {/* B4 Stepped Wooden Lounge Bench (y = 2.15m & 2.45m) */}
      <mesh position={[0.9, 1.94, 7.45]} castShadow receiveShadow>
        <boxGeometry args={[12.4, 0.42, 0.98]} />
        <meshStandardMaterial {...woodProps} color="#BC8755" />
      </mesh>
      <mesh position={[0.9, 2.24, 8.38]} castShadow receiveShadow>
        <boxGeometry args={[12.4, 0.42, 0.98]} />
        <meshStandardMaterial {...woodProps} color="#C28D5B" />
      </mesh>
      <mesh position={[0.9, 2.13, 6.96]}>
        <boxGeometry args={[12.4, 0.032, 0.032]} />
        <meshStandardMaterial color="#FFE6A8" emissive="#FFB53F" emissiveIntensity={cfg.ledStripIntensity} toneMapped={isDay} />
      </mesh>
      {/* Tropical Botanical Back Wall behind B4 (taller for lofty 4.95m ceiling!) */}
      <mesh position={[0.9, 3.65, 9.18]}>
        <planeGeometry args={[14.2, 2.6]} />
        <meshStandardMaterial map={textures.tropicalMuralMap} roughness={0.86} />
      </mesh>
      {/* FOH Sound Mixer & Lighting Console Desk inside B1-B3 Right Wing */}
      <group position={[6.15, 1.58, 4.9]} rotation={[0, -0.12, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[1.65, 0.84, 0.78]} />
          <meshStandardMaterial color="#151820" roughness={0.55} metalness={0.4} />
        </mesh>
        <mesh position={[-0.36, 0.94, 0.02]} rotation={[-0.45, 0, 0]}>
          <boxGeometry args={[0.52, 0.34, 0.04]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0EA5E9"
            emissiveIntensity={isDay ? 0.3 : 1.5}
            toneMapped={isDay}
          />
        </mesh>
        <mesh position={[0.38, 0.86, 0.06]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.68, 0.05, 0.46]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.4} metalness={0.5} />
        </mesh>
      </group>
      {/* Colorful Hanging Paper Lanterns tucked high at y = 4.4m under E0-E5 ceiling */}
      {paperLanterns.map((l, idx) => (
        <primitive key={idx} object={l.clone} position={l.pos} scale={0.9} />
      ))}

      {/* === FLOOR 2 OPEN-AIR STEEP CENTER GRANDSTAND E0–E5 (y = 5.05m -> 7.45m, +0.48m/row, ZERO TARP!) === */}
      <mesh position={[0.4, 4.93, 6.6]} castShadow receiveShadow>
        <boxGeometry args={[19.2, 0.24, 6.0]} />
        <meshStandardMaterial {...concreteProps} color="#5E5B56" />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((rIdx) => {
        const z = 4.12 + rIdx * 0.86;
        const y = 5.05 + rIdx * 0.48;
        return (
          <group key={rIdx}>
            <mesh position={[0.4, y - 0.24, z]} castShadow receiveShadow>
              <boxGeometry args={[18.8, 0.48, 0.88]} />
              <meshStandardMaterial {...woodProps} color="#B88454" />
            </mesh>
            <mesh position={[0.4, y - 0.02, z - 0.44]}>
              <boxGeometry args={[18.8, 0.032, 0.032]} />
              <meshStandardMaterial
                color="#FFF5D9"
                emissive="#FFD17A"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[-8.9, 3.68]}
        end={[9.7, 3.68]}
        y={5.05}
        height={0.7}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* ====================================================================
          3. RIGHT WING (+X): A7-A9 + Mơ Màng Coffee -> OPEN-AIR STEEP D3-D10 & C!
         ==================================================================== */}
      <mesh position={[6.35, 0.16, -6.4]} receiveShadow>
        <boxGeometry args={[3.2, 0.32, 8.2]} />
        <meshStandardMaterial {...woodProps} color="#926945" />
      </mesh>
      {/* Mơ Màng Coffee Back Wall on Ground Right (cleanly sized, unclipped!) */}
      <mesh position={[7.85, 2.05, -3.5]} rotation={[0, -Math.PI / 2, 0]}>
        <boxGeometry args={[6.4, 3.9, 0.18]} />
        <meshStandardMaterial color="#2D2016" roughness={0.82} />
      </mesh>
      <mesh position={[7.74, 2.55, -3.5]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[4.4, 1.35]} />
        <meshStandardMaterial
          map={coffeeWallTex}
          emissiveMap={coffeeWallTex}
          emissive="#FFCF78"
          emissiveIntensity={isDay ? 0.35 : 1.95}
          transparent
          alphaTest={0.05}
          toneMapped={isDay}
        />
      </mesh>

      {/* === FLOOR 2–3 RIGHT STEEP OPEN-AIR BLEACHERS D3–D10 (y = 4.25m -> 7.89m, +0.52m/row, ZERO TARP!) === */}
      <mesh position={[11.2, 4.08, -4.6]} castShadow receiveShadow>
        <boxGeometry args={[8.0, 0.24, 14.2]} />
        <meshStandardMaterial {...woodProps} color="#825C3B" />
      </mesh>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((rIdx) => {
        const x = 8.15 + rIdx * 0.86;
        const y = 4.25 + rIdx * 0.52;
        return (
          <group key={rIdx}>
            <mesh position={[x, y - 0.26, -5.0]} castShadow receiveShadow>
              <boxGeometry args={[0.88, 0.52, 13.0]} />
              <meshStandardMaterial {...woodProps} color="#BC8855" />
            </mesh>
            <mesh position={[x - 0.44, y - 0.02, -5.0]}>
              <boxGeometry args={[0.032, 0.032, 13.0]} />
              <meshStandardMaterial
                color="#FFE6A8"
                emissive="#FFB53F"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      {/* Crystal-clear glass rail along D3 (zero vertical posts obstructing stage!) */}
      <GlassBalconyRail
        start={[7.45, -11.4]}
        end={[7.45, 2.2]}
        y={4.2}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* === OPEN-AIR UPPER TERRACE C (y = 4.35m -> 5.19m, +0.28m/col, ZERO POSTS!) === */}
      {[0, 1, 2, 3].map((cCol) => {
        const x = 7.9 + cCol * 0.78;
        const y = 4.35 + cCol * 0.28;
        return (
          <group key={cCol}>
            <mesh position={[x, y - 0.14, -12.4]} castShadow receiveShadow>
              <boxGeometry args={[0.8, 0.28, 3.8]} />
              <meshStandardMaterial {...woodProps} color="#B38255" />
            </mesh>
            <mesh position={[x - 0.4, y - 0.015, -12.4]}>
              <boxGeometry args={[0.028, 0.028, 3.8]} />
              <meshStandardMaterial
                color="#FFE6A8"
                emissive="#FFB53F"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[7.45, -14.2]}
        end={[7.45, -10.6]}
        y={4.35}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* ====================================================================
          4. LEFT CLIFF WING (-X): A3 NET + A4-A5 + A6 -> LOFTY B5-B12 -> OPEN-AIR STEEP E7-E12!
         ==================================================================== */}
      <group position={[-9.5, 0.34, -7.45]}>
        <mesh position={[0, -0.06, -0.95]}>
          <boxGeometry args={[8.6, 0.14, 0.14]} />
          <meshStandardMaterial color="#181C22" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh position={[0, -0.06, 0.95]}>
          <boxGeometry args={[8.6, 0.14, 0.14]} />
          <meshStandardMaterial color="#181C22" roughness={0.5} metalness={0.7} />
        </mesh>
        {[-3.6, -1.8, 0, 1.8, 3.6].map((jx, idx) => (
          <mesh key={idx} position={[jx, -0.05, 0]}>
            <boxGeometry args={[0.12, 0.12, 1.9]} />
            <meshStandardMaterial color="#1E232C" roughness={0.5} metalness={0.7} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[8.4, 1.88]} />
          <meshStandardMaterial
            map={textures.hammockNetMap}
            transparent
            alphaTest={0.2}
            side={THREE.DoubleSide}
            roughness={0.86}
          />
        </mesh>
      </group>

      <mesh position={[-9.5, 0.18, -4.5]} receiveShadow>
        <boxGeometry args={[9.8, 0.36, 4.1]} />
        <meshStandardMaterial {...woodProps} color="#966C46" />
      </mesh>
      <mesh position={[-15.6, 1.38, -5.3]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.24, 5.4]} />
        <meshStandardMaterial {...woodProps} color="#9E734D" />
      </mesh>

      {/* FLOOR 2 B5–B6 BALCONY ABOVE QUẦY BAR */}
      <mesh position={[-8.8, 2.84, 1.25]} castShadow receiveShadow>
        <boxGeometry args={[6.0, 0.22, 2.6]} />
        <meshStandardMaterial {...woodProps} color="#A4774E" />
      </mesh>
      <GlassBalconyRail
        start={[-11.8, 0.0]}
        end={[-5.8, 0.0]}
        y={2.95}
        height={0.74}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* FLOOR 2 LOFTY LEFT GALLERY B7–B12 (y = 2.85 -> 3.95m, tall 5.65m ceiling!) */}
      <mesh position={[-14.2, 2.74, 1.5]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 0.22, 8.4]} />
        <meshStandardMaterial {...concreteProps} color="#74716C" />
      </mesh>
      {[1, 2, 3, 4, 5].map((rIdx) => (
        <mesh key={rIdx} position={[-12.2 - rIdx * 0.8, 2.85 + rIdx * 0.22 - 0.11, 1.5]} receiveShadow>
          <boxGeometry args={[0.82, 0.22, 8.2]} />
          <meshStandardMaterial {...woodProps} color="#A67A52" />
        </mesh>
      ))}
      <mesh position={[-14.3, 5.63, 2.6]} castShadow receiveShadow>
        <boxGeometry args={[5.8, 0.22, 10.6]} />
        <meshStandardMaterial color="#1A1F28" roughness={0.62} metalness={0.55} />
      </mesh>
      <GlassBalconyRail
        start={[-11.55, -2.6]}
        end={[-11.55, 5.6]}
        y={2.85}
        height={0.74}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <GlassBalconyRail
        start={[-16.9, -2.6]}
        end={[-11.55, -2.6]}
        y={2.85}
        height={0.74}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* === FLOOR 3 OPEN-AIR STEEP LEFT GRANDSTAND E7–E12 (y = 5.75m -> 8.25m, +0.50m/row, ZERO TARP!) === */}
      {[0, 1, 2, 3, 4, 5].map((rIdx) => {
        const x = -12.3 - rIdx * 0.85;
        const y = 5.75 + rIdx * 0.5;
        return (
          <group key={rIdx}>
            <mesh position={[x, y - 0.25, 3.3]} castShadow receiveShadow>
              <boxGeometry args={[0.86, 0.5, 9.0]} />
              <meshStandardMaterial {...woodProps} color="#BC8855" />
            </mesh>
            <mesh position={[x + 0.43, y - 0.02, 3.3]}>
              <boxGeometry args={[0.032, 0.032, 9.0]} />
              <meshStandardMaterial
                color="#FFE6A8"
                emissive="#FFB53F"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[-11.82, -1.2]}
        end={[-11.82, 7.8]}
        y={5.75}
        height={0.7}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* === INSTANCED ROUND BLACK PEDESTAL DRINK TABLES (D3–D10, E0–E1) === */}
      {tableGeo.map((geom, partIdx) => (
        <instancedMesh
          key={partIdx}
          ref={(el) => {
            tableInstRefs.current[partIdx] = el;
          }}
          args={[geom, undefined, drinkTablePositions.length]}
        >
          <meshStandardMaterial color="#171B22" roughness={0.42} metalness={0.68} />
        </instancedMesh>
      ))}
    </group>
  );
}

useGLTF.preload(assetUrl('models/drink-table.glb'));
useGLTF.preload(assetUrl('models/paper-lantern.glb'));
