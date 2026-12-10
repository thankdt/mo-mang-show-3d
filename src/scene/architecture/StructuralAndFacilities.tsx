import { useMemo } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

const S = VENUE_CONFIG.stageCenter;

/**
 * Illuminated Staircase Component (Cầu thang kết nối giữa các tầng)
 */
function IlluminatedStaircase({
  start,
  end,
  width = 1.35,
  steps = 11,
  ledIntensity = 2.0,
}: {
  start: [number, number, number];
  end: [number, number, number];
  width?: number;
  steps?: number;
  ledIntensity?: number;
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
            {/* Wooden/Concrete Tread */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[width, Math.max(0.08, stepRise), stepDepth + 0.04]} />
              <meshStandardMaterial color="#6D5037" roughness={0.72} />
            </mesh>
            {/* Glowing Warm Under-Nosing LED Strip */}
            <mesh position={[0, stepRise * 0.44, -stepDepth * 0.48]}>
              <boxGeometry args={[width * 0.92, 0.025, 0.025]} />
              <meshStandardMaterial
                color="#FFE1A0"
                emissive="#FFB23F"
                emissiveIntensity={ledIntensity}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}
      {/* Left & Right Steel Stringers / Handrails */}
      {[-width / 2 - 0.04, width / 2 + 0.04].map((rx, idx) => (
        <mesh
          key={idx}
          position={[rx, dy / 2 + 0.92, horizLen / 2]}
          rotation={[Math.atan2(-dy, horizLen), 0, 0]}
        >
          <boxGeometry args={[0.045, 0.045, Math.hypot(horizLen, dy) + 0.2]} />
          <meshStandardMaterial color="#1F242D" roughness={0.4} metalness={0.78} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Curved Metal Balcony Railing Segment
 */
function CurvedRailing({
  radius,
  y,
  startTheta,
  endTheta,
  height = 0.96,
  postCount = 12,
}: {
  radius: number;
  y: number;
  startTheta: number;
  endTheta: number;
  height?: number;
  postCount?: number;
}) {
  const { topRailGeo, midRailGeo, posts } = useMemo(() => {
    const ptsTop: THREE.Vector3[] = [];
    const ptsMid: THREE.Vector3[] = [];
    const pArr: Array<[number, number, number]> = [];
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const a = startTheta + ((endTheta - startTheta) * i) / segs;
      const x = S.x + Math.cos(a) * radius;
      const z = S.z + Math.sin(a) * radius;
      ptsTop.push(new THREE.Vector3(x, y + height, z));
      ptsMid.push(new THREE.Vector3(x, y + height * 0.5, z));
    }
    for (let i = 0; i <= postCount; i++) {
      const a = startTheta + ((endTheta - startTheta) * i) / postCount;
      pArr.push([S.x + Math.cos(a) * radius, y + height / 2, S.z + Math.sin(a) * radius]);
    }
    return {
      topRailGeo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsTop), segs, 0.032, 6, false),
      midRailGeo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsMid), segs, 0.018, 6, false),
      posts: pArr,
    };
  }, [radius, y, startTheta, endTheta, height, postCount]);

  return (
    <group>
      <mesh geometry={topRailGeo}>
        <meshStandardMaterial color="#232832" roughness={0.4} metalness={0.78} />
      </mesh>
      <mesh geometry={midRailGeo}>
        <meshStandardMaterial color="#1D222B" roughness={0.45} metalness={0.75} />
      </mesh>
      {posts.map((pos, idx) => (
        <mesh key={idx} position={pos}>
          <cylinderGeometry args={[0.022, 0.024, height, 6]} />
          <meshStandardMaterial color="#1D222B" roughness={0.45} metalness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Structural Steel Columns, Railings, Illuminated Staircases, Café Bar Pavilion,
 * Ticket Check-in Desk ("Quầy vé") & Foreground Cliff Planter Deck.
 */
export function StructuralAndFacilities() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const cafeSignTex = useStageSignTexture(['Mơ Màng Cafe & Bar'], 512, 160);
  const ticketSignTex = useStageSignTexture(['QUẦY VÉ'], 384, 128);

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1B2029', roughness: 0.44, metalness: 0.78 }),
    []
  );

  // Foreground Alpha-Masked Hydrangea Botanical Clusters along cliff railing (replaces smooth spheres!)
  const foregroundHydrangeas = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; rotY: number; s: number }> = [];
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      arr.push({
        pos: [-11.5 + t * 8.4, 1.18 + (i % 2) * 0.08, 5.25 + Math.sin(t * 2.4) * 0.95],
        rotY: -0.14 + (i % 3) * 0.52,
        s: 0.92 + (i % 3) * 0.14,
      });
    }
    return arr;
  }, []);

  return (
    <group name="StructuralAndFacilities">
      {/* === H-BEAM STRUCTURAL STEEL COLUMNS (aligned to VENUE_CONFIG.structuralColumns) === */}
      {VENUE_CONFIG.structuralColumns.map((col) => (
        <group key={col.id} position={[col.x, col.y, col.z]}>
          <mesh position={[0, col.height / 2, 0]} material={steelMat} castShadow>
            <boxGeometry args={[col.radius * 2, col.height, col.radius * 2]} />
          </mesh>
          {/* Steel base footplate */}
          <mesh position={[0, 0.06, 0]} material={steelMat}>
            <boxGeometry args={[col.radius * 3.1, 0.12, col.radius * 3.1]} />
          </mesh>
        </group>
      ))}

      {/* === STEEL ROOF TRUSSES OVER KHU C & KHU D PERGOLA === */}
      {[-0.45, -0.28, -0.10, 0.08, 0.26].map((theta, idx) => {
        const x1 = S.x + Math.cos(theta) * 24.6;
        const z1 = S.z + Math.sin(theta) * 24.6;
        const x2 = S.x + Math.cos(theta) * 28.8;
        const z2 = S.z + Math.sin(theta) * 28.8;
        const midX = (x1 + x2) / 2;
        const midZ = (z1 + z2) / 2;
        const len = Math.hypot(x2 - x1, z2 - z1);
        return (
          <mesh
            key={idx}
            position={[midX, 12.08, midZ]}
            rotation={[0, -theta, 0.12]}
            material={steelMat}
          >
            <boxGeometry args={[len, 0.16, 0.13]} />
          </mesh>
        );
      })}

      {/* Pergola Overhead Steel Beams for D1-D10 Awning (cleanly capped to awning height) */}
      {[-0.60, -0.40, -0.20, 0.01].map((theta, idx) => {
        const rMid = 21.2;
        return (
          <group key={idx}>
            <mesh
              position={[S.x + Math.cos(theta) * rMid, 9.45, S.z + Math.sin(theta) * rMid]}
              rotation={[0, -theta, 0.28]}
              material={steelMat}
            >
              <boxGeometry args={[7.4, 0.12, 0.11]} />
            </mesh>
            {/* Front & rear upright steel posts cleanly meeting pergola beam */}
            <mesh
              position={[S.x + Math.cos(theta) * 17.6, 6.75, S.z + Math.sin(theta) * 17.6]}
              material={steelMat}
            >
              <boxGeometry args={[0.12, 3.2, 0.12]} />
            </mesh>
            <mesh
              position={[S.x + Math.cos(theta) * 24.7, 9.55, S.z + Math.sin(theta) * 24.7]}
              material={steelMat}
            >
              <boxGeometry args={[0.12, 2.1, 0.12]} />
            </mesh>
          </group>
        );
      })}

      {/* === ILLUMINATED STAIRCASES ("CẦU THANG") CONNECTING EVERY TIER === */}
      {/* 1. Left Staircase ascending from courtyard to A3 & A6 */}
      <IlluminatedStaircase
        start={[-4.2, 0.25, -8.5]}
        end={[-1.4, 2.55, -11.4]}
        width={1.25}
        steps={10}
        ledIntensity={cfg.ledStripIntensity}
      />
      {/* 2. Front-right Illuminated Fairy Staircase ascending beside Bar to B5-B6 */}
      <IlluminatedStaircase
        start={[2.2, 0.05, 6.4]}
        end={[3.2, 2.88, 7.6]}
        width={1.35}
        steps={12}
        ledIntensity={cfg.ledStripIntensity}
      />
      {/* 3. Right Flank Main Staircase connecting B -> E0-E5 -> E7-E12 */}
      <IlluminatedStaircase
        start={[6.8, 1.56, 6.2]}
        end={[10.8, 3.35, 8.4]}
        width={1.4}
        steps={9}
        ledIntensity={cfg.ledStripIntensity}
      />
      <IlluminatedStaircase
        start={[11.2, 3.55, 7.8]}
        end={[14.8, 6.40, 9.2]}
        width={1.4}
        steps={12}
        ledIntensity={cfg.ledStripIntensity}
      />
      {/* 4. Left-Mid Staircase ascending along D1-D10 flank up to C */}
      <IlluminatedStaircase
        start={[5.4, 2.85, -11.2]}
        end={[12.8, 7.95, -14.2]}
        width={1.35}
        steps={18}
        ledIntensity={cfg.ledStripIntensity}
      />

      {/* === BALCONY & SAFETY RAILINGS === */}
      <CurvedRailing radius={10.88} y={2.55} startTheta={-1.08} endTheta={-0.52} postCount={9} />
      <CurvedRailing radius={11.88} y={2.88} startTheta={0.61} endTheta={0.91} postCount={7} />
      <CurvedRailing radius={11.82} y={2.15} startTheta={-0.49} endTheta={0.18} postCount={12} />
      <CurvedRailing radius={16.05} y={3.30} startTheta={0.04} endTheta={0.63} postCount={12} />
      <CurvedRailing radius={17.32} y={5.25} startTheta={-0.64} endTheta={0.04} postCount={12} />
      <CurvedRailing radius={25.26} y={8.90} startTheta={-0.47} endTheta={0.37} postCount={14} />

      {/* === FOREGROUND-RIGHT CAFÉ BAR COUNTER & PAVILION ("QUẦY BAR" — exact from target-ui-night.png!) === */}
      <group name="CafeBarPavilion" position={[3.2, 0.0, 9.4]} rotation={[0, -0.52, 0]}>
        {/* Wooden Bar Platform Deck */}
        <mesh position={[0, -0.1, 0]} receiveShadow>
          <boxGeometry args={[6.4, 0.22, 3.4]} />
          <meshStandardMaterial
            map={textures.woodMap}
            roughnessMap={textures.woodRoughness}
            color="#8F633F"
            roughness={0.64}
          />
        </mesh>
        {/* Dark Slatted Wood Bar Counter Body */}
        <mesh position={[0, 0.56, -0.95]} castShadow receiveShadow>
          <boxGeometry args={[5.4, 1.12, 0.72]} />
          <meshStandardMaterial color="#1F1915" roughness={0.72} />
        </mesh>
        {/* Warm Timber Bar Countertop */}
        <mesh position={[0, 1.15, -0.95]} castShadow>
          <boxGeometry args={[5.55, 0.08, 0.92]} />
          <meshStandardMaterial
            map={textures.woodMap}
            color="#C9925A"
            roughness={0.42}
          />
        </mesh>
        {/* Glowing Warm Amber Under-Counter LED Strip */}
        <mesh position={[0, 1.08, -1.35]}>
          <boxGeometry args={[5.35, 0.035, 0.035]} />
          <meshStandardMaterial
            color="#FFE09C"
            emissive="#FFB13C"
            emissiveIntensity={cfg.ledStripIntensity * 1.15}
            toneMapped={false}
          />
        </mesh>

        {/* Illuminated Back Bar Shelving, Espresso Machine & Glowing Bottles */}
        <mesh position={[0, 1.35, 1.12]} castShadow>
          <boxGeometry args={[5.4, 2.7, 0.35]} />
          <meshStandardMaterial color="#181310" roughness={0.82} />
        </mesh>
        {[0.95, 1.62, 2.22].map((sy, idx) => (
          <group key={idx} position={[0, sy, 0.85]}>
            <mesh>
              <boxGeometry args={[5.0, 0.05, 0.36]} />
              <meshStandardMaterial color="#7D5432" roughness={0.55} />
            </mesh>
            {/* Warm shelf LED backlight */}
            <mesh position={[0, 0.05, 0.14]}>
              <boxGeometry args={[4.8, 0.025, 0.025]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFB84A"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
        {/* Decorative illuminated glassware & bottles on shelves */}
        {Array.from({ length: 14 }).map((_, i) => (
          <mesh key={i} position={[-2.1 + i * 0.32, 1.82 + (i % 2) * 0.04, 0.82]}>
            <cylinderGeometry args={[0.035, 0.042, 0.28 + (i % 3) * 0.05, 8]} />
            <meshStandardMaterial
              color={i % 3 === 0 ? '#D97706' : i % 3 === 1 ? '#15803D' : '#F59E0B'}
              roughness={0.18}
              metalness={0.15}
              emissive="#F59E0B"
              emissiveIntensity={lightingMood === 'day' ? 0.0 : 0.32}
            />
          </mesh>
        ))}
        {/* Commercial Chrome Espresso Machine on counter */}
        <mesh position={[-1.4, 1.42, -0.82]}>
          <boxGeometry args={[0.78, 0.46, 0.48]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.85} />
        </mesh>

        {/* Bar Canopy Overhead + Rustic Thatch/Wood Roof Eave */}
        <mesh position={[0, 2.95, 0.05]} rotation={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[6.1, 0.22, 3.6]} />
          <meshStandardMaterial color="#4A3522" roughness={0.92} />
        </mesh>
        {/* Glowing "Mơ Màng Cafe & Bar" Fascia Sign */}
        <mesh position={[0, 2.72, -1.78]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.8, 0.82]} />
          <meshStandardMaterial
            map={cafeSignTex}
            emissiveMap={cafeSignTex}
            emissive="#FFCA6E"
            emissiveIntensity={lightingMood === 'day' ? 0.4 : 1.8}
            transparent
            alphaTest={0.05}
            toneMapped={false}
          />
        </mesh>
        {/* Corner Steel Support Columns */}
        {[
          [-2.75, 1.48, -1.3],
          [2.75, 1.48, -1.3],
          [-2.75, 1.48, 1.2],
          [2.75, 1.48, 1.2],
        ].map(([cx, cy, cz], i) => (
          <mesh key={i} position={[cx, cy, cz]} material={steelMat}>
            <boxGeometry args={[0.14, 2.96, 0.14]} />
          </mesh>
        ))}
      </group>

      {/* === TICKET CHECK-IN DESK ("QUẦY VÉ") AT MAIN ENTRANCE === */}
      <group name="TicketBooth" position={[-2.4, 0.0, 11.4]} rotation={[0, 0.28, 0]}>
        <mesh position={[0, 0.56, 0]} castShadow>
          <boxGeometry args={[2.2, 1.12, 0.85]} />
          <meshStandardMaterial color="#231D19" roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[2.35, 0.08, 0.98]} />
          <meshStandardMaterial color="#C89158" roughness={0.45} />
        </mesh>
        {/* White Wooden Entrance Pergola Arch (seen foreground center-bottom of target-ui-night.png!) */}
        <mesh position={[-1.05, 1.42, 0]}>
          <boxGeometry args={[0.12, 2.85, 0.12]} />
          <meshStandardMaterial color="#ECEAE4" roughness={0.58} />
        </mesh>
        <mesh position={[1.05, 1.42, 0]}>
          <boxGeometry args={[0.12, 2.85, 0.12]} />
          <meshStandardMaterial color="#ECEAE4" roughness={0.58} />
        </mesh>
        <mesh position={[0, 2.75, 0]}>
          <boxGeometry args={[2.35, 0.14, 0.16]} />
          <meshStandardMaterial color="#ECEAE4" roughness={0.58} />
        </mesh>
        <mesh position={[0, 2.48, 0.1]}>
          <planeGeometry args={[1.65, 0.55]} />
          <meshStandardMaterial
            map={ticketSignTex}
            emissiveMap={ticketSignTex}
            emissive="#FFCA6E"
            emissiveIntensity={lightingMood === 'day' ? 0.3 : 1.6}
            transparent
            alphaTest={0.05}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* === FOREGROUND LEFT CLIFF PLANTER WALL + HYDRANGEAS (EXACT FROM TARGET VISUAL!) === */}
      <group name="ForegroundCliffPlanter">
        {/* Vertical Slatted Timber Retaining Facade */}
        <mesh position={[-7.6, -0.35, 5.45]} rotation={[0, -0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[9.4, 2.1, 0.92]} />
          <meshStandardMaterial
            map={textures.woodMap}
            color="#734E2E"
            roughness={0.76}
          />
        </mesh>
        {/* Lush Foliage Bed */}
        <mesh position={[-7.6, 0.78, 5.45]} rotation={[0, -0.14, 0]}>
          <boxGeometry args={[9.2, 0.32, 0.84]} />
          <meshStandardMaterial color="#1F4A24" roughness={0.92} />
        </mesh>
        {/* Multi-layered Alpha-Masked Hydrangea Botanical Clusters (ZERO balloon spheres!) */}
        {foregroundHydrangeas.map((h, idx) => (
          <group key={idx} position={h.pos} rotation={[0, h.rotY, 0]} scale={h.s}>
            <mesh>
              <planeGeometry args={[1.15, 0.92]} />
              <meshStandardMaterial
                map={textures.hydrangeaMap}
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.82}
              />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[1.15, 0.92]} />
              <meshStandardMaterial
                map={textures.hydrangeaMap}
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.82}
              />
            </mesh>
          </group>
        ))}
        {/* Dark Metal Cliff Guardrail */}
        <mesh position={[-2.9, 0.32, 6.95]} rotation={[0, -0.14, 0]} material={steelMat}>
          <boxGeometry args={[4.4, 0.95, 0.06]} />
        </mesh>
      </group>
    </group>
  );
}
