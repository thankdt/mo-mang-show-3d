import { useMemo } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * Illuminated Staircase Component (Cầu thang kết nối giữa các tầng)
 */
function IlluminatedStaircase({
  start,
  end,
  width = 1.25,
  steps = 11,
  ledIntensity = 2.4,
  isDay = false,
}: {
  start: [number, number, number];
  end: [number, number, number];
  width?: number;
  steps?: number;
  ledIntensity?: number;
  isDay?: boolean;
}) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horizLen = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const stepDepth = horizLen / steps;
  const stepRise = dy / steps;

  return (
    <group position={start} rotation={[0, yaw, 0]}>
      {Array.from({ length: steps }).map((_, i) => {
        const y = (i + 0.5) * stepRise;
        const z = (i + 0.5) * stepDepth;
        return (
          <group key={i} position={[0, y, z]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[width, Math.max(0.08, stepRise), stepDepth + 0.04]} />
              <meshStandardMaterial color="#78583B" roughness={0.7} />
            </mesh>
            <mesh position={[0, stepRise * 0.44, -stepDepth * 0.48]}>
              <boxGeometry args={[width * 0.92, 0.026, 0.026]} />
              <meshStandardMaterial
                color="#FFE5A6"
                emissive="#FFB53F"
                emissiveIntensity={ledIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      {[-width / 2 - 0.04, width / 2 + 0.04].map((rx, idx) => (
        <mesh
          key={idx}
          position={[rx, dy / 2 + 0.85, horizLen / 2]}
          rotation={[Math.atan2(-dy, horizLen), 0, 0]}
        >
          <boxGeometry args={[0.04, 0.04, Math.hypot(horizLen, dy) + 0.2]} />
          <meshStandardMaterial color="#1F242D" roughness={0.4} metalness={0.78} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * V3.1 Open-Air Structural Support Columns (strictly beneath upper decks — ZERO upper awning posts!),
 * Illuminated Staircases matching V3.1 lofty floors, Ground-Left Mơ Màng Coffee & Acoustic Bar,
 * Ticket Check-in Desk & Lush Cliffside Hydrangea Planters.
 */
export function StructuralAndFacilities() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const cafeSignTex = useStageSignTexture(['Mơ Màng Coffee & Acoustic'], 640, 160);
  const ticketSignTex = useStageSignTexture(['QUẦY VÉ • CHECK-IN'], 512, 128);

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1B2029', roughness: 0.44, metalness: 0.78 }),
    []
  );

  // Botanical hydrangea planters along left cliff perimeter & entrance walkway (zero obstruction!)
  const perimeterHydrangeas = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; rotY: number; s: number }> = [];
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      arr.push({
        pos: [-13.6 + t * 8.2, 0.65 + (i % 2) * 0.08, -8.7],
        rotY: i * 0.65,
        s: 0.85 + (i % 3) * 0.12,
      });
    }
    for (let i = 0; i < 4; i++) {
      arr.push({
        pos: [5.45, 0.58, -9.8 + i * 2.2],
        rotY: 0.4 + i * 0.7,
        s: 0.78 + (i % 2) * 0.14,
      });
    }
    return arr;
  }, []);

  return (
    <group name="StructuralAndFacilitiesV31">
      {/* === 1. SLIM LOAD-BEARING STEEL COLUMNS STRICTLY BENEATH UPPER DECKS (ZERO SKY OBSTRUCTION!) === */}
      {VENUE_CONFIG.structuralColumns.map((col) => (
        <group key={col.id} position={[col.x, col.y, col.z]}>
          <mesh position={[0, col.height / 2, 0]} material={steelMat} castShadow>
            <boxGeometry args={[col.radius * 2, col.height, col.radius * 2]} />
          </mesh>
          <mesh position={[0, 0.06, 0]} material={steelMat}>
            <boxGeometry args={[col.radius * 3.0, 0.12, col.radius * 3.0]} />
          </mesh>
        </group>
      ))}

      {/* === 2. SLIM REAR PERIMETER LIGHT POLES (BEHIND BACK ROWS ONLY — holding high open-air festoon strings!) === */}
      {[
        [15.2, 7.9, -10.8],
        [15.2, 7.9, -4.8],
        [15.2, 7.9, 1.2],
        [-8.6, 7.45, 9.4],
        [0.4, 7.45, 9.4],
        [9.4, 7.45, 9.4],
        [-17.2, 8.25, -0.8],
        [-17.2, 8.25, 7.4],
      ].map(([px, py, pz], idx) => (
        <mesh key={`pole-${idx}`} position={[px, py + 1.45, pz]} material={steelMat}>
          <cylinderGeometry args={[0.045, 0.055, 2.9, 6]} />
        </mesh>
      ))}

      {/* === 3. ILLUMINATED STAIRCASES ("CẦU THANG") CONNECTING EVERY V3.1 FLOOR === */}
      <IlluminatedStaircase
        start={[-5.6, 0.05, 0.5]}
        end={[-5.6, 1.32, 3.7]}
        width={1.25}
        steps={8}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[8.35, 0.05, 1.8]}
        end={[8.35, 4.18, 4.6]}
        width={1.35}
        steps={15}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[9.95, 1.35, 3.8]}
        end={[9.95, 5.05, 8.0]}
        width={1.35}
        steps={15}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[-11.65, 0.05, -0.5]}
        end={[-11.65, 2.85, 3.1]}
        width={1.2}
        steps={12}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[-14.3, 2.85, 5.7]}
        end={[-14.3, 5.75, 8.7]}
        width={1.25}
        steps={13}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* === 4. GROUND-LEFT CAFÉ BAR ("MƠ MÀNG COFFEE & ACOUSTIC" UNDER B5–B6) === */}
      <group name="CafeBarPavilion" position={[-8.8, 0.0, 1.25]}>
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <boxGeometry args={[5.8, 0.12, 2.5]} />
          <meshStandardMaterial
            map={textures.woodMap}
            roughnessMap={textures.woodRoughness}
            color="#966A43"
            roughness={0.62}
          />
        </mesh>
        <mesh position={[0, 0.58, -0.82]} castShadow receiveShadow>
          <boxGeometry args={[5.0, 1.08, 0.68]} />
          <meshStandardMaterial color="#1F1915" roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.15, -0.82]} castShadow>
          <boxGeometry args={[5.18, 0.08, 0.86]} />
          <meshStandardMaterial map={textures.woodMap} color="#CF985F" roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.08, -1.2]}>
          <boxGeometry args={[4.95, 0.032, 0.032]} />
          <meshStandardMaterial
            color="#FFE5A4"
            emissive="#FFB43E"
            emissiveIntensity={cfg.ledStripIntensity * 1.1}
            toneMapped={isDay}
          />
        </mesh>

        <mesh position={[0, 1.4, 1.05]} castShadow>
          <boxGeometry args={[5.2, 2.75, 0.28]} />
          <meshStandardMaterial color="#181310" roughness={0.82} />
        </mesh>
        {[0.92, 1.54, 2.1].map((sy, idx) => (
          <group key={idx} position={[0, sy, 0.8]}>
            <mesh>
              <boxGeometry args={[4.75, 0.045, 0.32]} />
              <meshStandardMaterial color="#875C37" roughness={0.54} />
            </mesh>
            <mesh position={[0, 0.045, 0.12]}>
              <boxGeometry args={[4.55, 0.025, 0.025]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFB84A"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
        {Array.from({ length: 13 }).map((_, i) => (
          <mesh key={i} position={[-1.95 + i * 0.32, 1.72 + (i % 2) * 0.03, 0.78]}>
            <cylinderGeometry args={[0.032, 0.04, 0.26 + (i % 3) * 0.04, 8]} />
            <meshStandardMaterial
              color={i % 3 === 0 ? '#D97706' : i % 3 === 1 ? '#15803D' : '#F59E0B'}
              roughness={0.18}
              metalness={0.15}
              emissive="#F59E0B"
              emissiveIntensity={isDay ? 0.0 : 0.38}
            />
          </mesh>
        ))}
        <mesh position={[-1.35, 1.4, -0.76]}>
          <boxGeometry args={[0.74, 0.44, 0.46]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.85} />
        </mesh>
        <mesh position={[0, 2.48, -1.24]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.4, 0.78]} />
          <meshStandardMaterial
            map={cafeSignTex}
            emissiveMap={cafeSignTex}
            emissive="#FFCE73"
            emissiveIntensity={isDay ? 0.35 : 1.9}
            transparent
            alphaTest={0.05}
            toneMapped={isDay}
          />
        </mesh>
      </group>

      {/* === 5. CHECK-IN TICKET DESK ("QUẦY VÉ") AT EAST PROMENADE ENTRANCE === */}
      <group name="TicketBooth" position={[6.1, 0.0, 2.1]} rotation={[0, -0.45, 0]}>
        <mesh position={[0, 0.54, 0]} castShadow>
          <boxGeometry args={[1.95, 1.08, 0.78]} />
          <meshStandardMaterial color="#231D19" roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.11, 0]}>
          <boxGeometry args={[2.1, 0.07, 0.92]} />
          <meshStandardMaterial color="#CF985F" roughness={0.44} />
        </mesh>
        <mesh position={[0, 2.15, 0]}>
          <planeGeometry args={[1.85, 0.52]} />
          <meshStandardMaterial
            map={ticketSignTex}
            emissiveMap={ticketSignTex}
            emissive="#FFCE73"
            emissiveIntensity={isDay ? 0.3 : 1.7}
            transparent
            alphaTest={0.05}
            side={THREE.DoubleSide}
            toneMapped={isDay}
          />
        </mesh>
      </group>

      {/* === 6. BOTANICAL CLIFF & PROMENADE HYDRANGEA PLANTERS === */}
      <group name="PerimeterBotanicals">
        {perimeterHydrangeas.map((h, idx) => (
          <group key={idx} position={h.pos} rotation={[0, h.rotY, 0]} scale={h.s}>
            <mesh>
              <planeGeometry args={[1.08, 0.86]} />
              <meshStandardMaterial
                map={textures.hydrangeaMap}
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.82}
              />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[1.08, 0.86]} />
              <meshStandardMaterial
                map={textures.hydrangeaMap}
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.82}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
