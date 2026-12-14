import { useMemo } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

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
 * V4.1 True-Scale Structural Columns, Illuminated Staircases, Ground-Left Bar Pavilion,
 * Ticket Check-in Desk & Cliffside Hydrangeas aligned 1:1 with V4.1 decks!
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

  const perimeterHydrangeas = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; rotY: number; s: number }> = [];
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      arr.push({
        pos: [-15.2 + t * 9.8, 0.56 + (i % 2) * 0.06, -10.42],
        rotY: i * 0.65,
        s: 0.85 + (i % 3) * 0.12,
      });
    }
    for (let i = 0; i < 4; i++) {
      arr.push({
        pos: [4.55, 0.54, -13.6 + i * 2.2],
        rotY: 0.4 + i * 0.7,
        s: 0.75 + (i % 2) * 0.12,
      });
    }
    return arr;
  }, []);

  return (
    <group name="StructuralAndFacilitiesV41">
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

      {/* Slim Rear Perimeter Light Poles behind back rows (holding open-sky festoon strings!) */}
      {[
        [17.8, 6.85, -14.4],
        [17.8, 6.85, -7.2],
        [17.8, 6.85, 0.0],
        [-9.2, 6.75, 12.6],
        [0.4, 6.75, 12.6],
        [10.0, 6.75, 12.6],
        [-20.6, 7.65, 0.0],
        [-20.6, 7.65, 9.6],
      ].map(([px, py, pz], idx) => (
        <mesh key={`pole-${idx}`} position={[px, py + 1.45, pz]} material={steelMat}>
          <cylinderGeometry args={[0.045, 0.055, 2.9, 6]} />
        </mesh>
      ))}

      {/* Illuminated Staircases connecting true-scale floors */}
      <IlluminatedStaircase
        start={[-5.8, 0.05, 0.6]}
        end={[-5.8, 1.28, 5.4]}
        width={1.25}
        steps={9}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[8.8, 0.05, 3.2]}
        end={[8.8, 4.0, 6.2]}
        width={1.35}
        steps={15}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[10.5, 1.35, 5.6]}
        end={[10.5, 4.95, 10.6]}
        width={1.35}
        steps={15}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[-13.3, 0.05, -0.6]}
        end={[-13.3, 2.85, 3.4]}
        width={1.25}
        steps={12}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[-16.4, 2.85, 6.8]}
        end={[-16.4, 5.75, 10.4]}
        width={1.25}
        steps={13}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* Ground-Left Café Bar ("Mơ Màng Coffee & Acoustic" directly under B5–B6 — Slatted Wood & Warm Backlit Interior!) */}
      <group name="CafeBarPavilion" position={[-9.6, 0.0, 1.3]}>
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <boxGeometry args={[6.6, 0.12, 2.7]} />
          <meshStandardMaterial
            map={textures.woodMap}
            normalMap={textures.woodNormal}
            roughnessMap={textures.woodRoughness}
            color="#7B5638"
            roughness={0.48}
          />
        </mesh>
        {/* Vertical Slatted-Timber Front Bar Counter */}
        <mesh position={[0, 0.58, -0.88]} castShadow receiveShadow>
          <boxGeometry args={[5.6, 1.08, 0.7]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            normalScale={new THREE.Vector2(1.0, 1.0)}
            roughnessMap={textures.slattedWoodRoughness}
            color="#8F633F"
            roughness={0.68}
          />
        </mesh>
        <mesh position={[0, 1.15, -0.88]} castShadow>
          <boxGeometry args={[5.8, 0.08, 0.88]} />
          <meshStandardMaterial
            map={textures.woodMap}
            roughnessMap={textures.woodRoughness}
            color="#A67649"
            roughness={0.34}
          />
        </mesh>
        <mesh position={[0, 1.08, -1.28]}>
          <boxGeometry args={[5.55, 0.026, 0.026]} />
          <meshStandardMaterial
            color="#FFD98E"
            emissive="#FFA638"
            emissiveIntensity={cfg.ledStripIntensity}
            toneMapped={isDay}
          />
        </mesh>

        {/* Warm glowing backlit alpine bar interior backdrop */}
        <mesh position={[0, 1.44, 1.08]} castShadow>
          <boxGeometry args={[5.8, 2.75, 0.22]} />
          <meshStandardMaterial
            map={textures.cafeInteriorMap}
            emissiveMap={textures.cafeInteriorMap}
            emissive={isDay ? '#000000' : '#FFAD4D'}
            emissiveIntensity={isDay ? 0 : 0.92}
            roughness={0.48}
          />
        </mesh>
        {/* Hanging Warm Edison Pendant Globes along Bar Front */}
        {[-1.95, -0.65, 0.65, 1.95].map((px, i) => (
          <group key={`bar-lamp-${i}`} position={[px, 2.38, -0.85]}>
            <mesh position={[0, 0.24, 0]}>
              <cylinderGeometry args={[0.005, 0.005, 0.48, 4]} />
              <meshBasicMaterial color="#181B20" />
            </mesh>
            <mesh>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial
                color="#FFEAC2"
                emissive={isDay ? '#000000' : '#FFB347'}
                emissiveIntensity={isDay ? 0 : 2.1}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
        {[0.92, 1.54, 2.1].map((sy, idx) => (
          <group key={idx} position={[0, sy, 0.85]}>
            <mesh>
              <boxGeometry args={[5.3, 0.045, 0.32]} />
              <meshStandardMaterial color="#875C37" roughness={0.54} />
            </mesh>
            <mesh position={[0, 0.045, 0.12]}>
              <boxGeometry args={[5.1, 0.025, 0.025]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFB84A"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
        {Array.from({ length: 14 }).map((_, i) => (
          <mesh key={i} position={[-2.1 + i * 0.32, 1.72 + (i % 2) * 0.03, 0.82]}>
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
        <mesh position={[-1.45, 1.4, -0.8]}>
          <boxGeometry args={[0.74, 0.44, 0.46]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.85} />
        </mesh>
        <mesh position={[0, 2.48, -1.32]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.6, 0.82]} />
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

      {/* Check-in Ticket Desk at East Promenade Entrance */}
      <group name="TicketBooth" position={[6.8, 0.0, 2.2]} rotation={[0, -0.45, 0]}>
        <mesh position={[0, 0.54, 0]} castShadow>
          <boxGeometry args={[1.95, 1.08, 0.78]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            roughnessMap={textures.slattedWoodRoughness}
            color="#885E3B"
            roughness={0.70}
          />
        </mesh>
        <mesh position={[0, 1.11, 0]}>
          <boxGeometry args={[2.1, 0.07, 0.92]} />
          <meshStandardMaterial map={textures.woodMap} color="#A67649" roughness={0.38} />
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
