import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import {
  createBotanicalShaderMaterial,
  createBotanicalSprayGeometry,
  createCurvedFrondBladeGeometry,
  createPottedFernClusterGeometry,
  getPottedFernTexture,
} from '@/scene/materials/foliageShader';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * Procedural high-resolution glowing turquoise-cyan circular medallion lightbox texture:
 * "Mơ Màng / Coffee & Acoustic" — reproducing the exact iconic round glowing turquoise hanging
 * sign with twin red festive ribbons beneath the Left Bar timber eave in Photo 7!
 */
function createCircularMedallionTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;
  const rad = 244;

  // Clip to clean circular lightbox face
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.clip();

  // Luminous turquoise-cyan-aquamarine gradient (matches Photo 7 backlit acrylic disc!)
  const bg = ctx.createRadialGradient(cx, cy - 26, 22, cx, cy, rad);
  bg.addColorStop(0.0, '#7CF5E2');
  bg.addColorStop(0.38, '#2CD3D8');
  bg.addColorStop(0.76, '#159EC4');
  bg.addColorStop(1.0, '#0C658C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Delicate inner decorative acoustic ring
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 18, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(232, 255, 252, 0.58)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Decorative mini crescent / musical swirl above title
  ctx.beginPath();
  ctx.arc(cx, 118, 22, 0.25 * Math.PI, 1.65 * Math.PI);
  ctx.strokeStyle = 'rgba(18, 44, 58, 0.85)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Primary calligraphic script: "Mơ Màng"
  ctx.font = 'italic 700 94px "Cormorant Garamond", Georgia, serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(235, 255, 252, 0.72)';
  ctx.strokeText('Mơ Màng', cx, 228);
  ctx.fillStyle = '#0F2A38';
  ctx.fillText('Mơ Màng', cx, 228);

  // Subtle decorative divider wave
  ctx.beginPath();
  ctx.moveTo(cx - 115, 286);
  ctx.quadraticCurveTo(cx, 272, cx + 115, 286);
  ctx.strokeStyle = 'rgba(15, 42, 56, 0.78)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Secondary subtitle: "Coffee & Acoustic"
  ctx.font = '700 44px "Cormorant Garamond", Georgia, serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(235, 255, 252, 0.72)';
  ctx.strokeText('Coffee & Acoustic', cx, 336);
  ctx.fillStyle = '#0B2330';
  ctx.fillText('Coffee & Acoustic', cx, 336);

  // Subtle top glass reflection sheen
  const sheen = ctx.createLinearGradient(0, 20, 0, 175);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 185);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a fluttering 3D curved swallowtail crimson ribbon streamer geometry for the hanging medallion sign.
 */
function createRibbonStreamerGeometry(width: number, length: number, curvePhase: number): THREE.BufferGeometry {
  const segsY = 10;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segsY; i++) {
    const t = i / segsY;
    const y = -t * length;
    const zWave = Math.sin(t * Math.PI * 1.45 + curvePhase) * 0.032 * t;
    const xSway = Math.sin(t * Math.PI * 0.85 + curvePhase) * 0.018 * t;
    const halfW = width * (0.5 + 0.16 * t);
    positions.push(xSway - halfW, y, zWave);
    positions.push(xSway, y + (i === segsY ? 0.055 : 0), zWave); // swallowtail V-notch at bottom tip!
    positions.push(xSway + halfW, y, zWave);
  }
  for (let i = 0; i < segsY; i++) {
    const row = i * 3;
    const next = (i + 1) * 3;
    indices.push(row, next, row + 1, row + 1, next, next + 1);
    indices.push(row + 1, next + 1, row + 2, row + 2, next + 1, next + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Iconic Glowing Turquoise-Cyan Circular "Mơ Màng Coffee & Acoustic" Hanging Medallion Sign
 * with Twin Crimson-Red Festive Ribbon Streamers hanging beneath the Left Bar timber eave (Photo 7!).
 */
function CircularCafeMedallionSign({
  position,
  rotationY = -0.32,
  isDay,
}: {
  position: [number, number, number];
  rotationY?: number;
  isDay: boolean;
}) {
  const medallionTex = useMemo(() => createCircularMedallionTexture(), []);
  const ribbonLeftGeo = useMemo(() => createRibbonStreamerGeometry(0.115, 0.5, 0.25), []);
  const ribbonRightGeo = useMemo(() => createRibbonStreamerGeometry(0.11, 0.44, 1.55), []);

  useEffect(() => {
    return () => {
      medallionTex.dispose();
      ribbonLeftGeo.dispose();
      ribbonRightGeo.dispose();
    };
  }, [medallionTex, ribbonLeftGeo, ribbonRightGeo]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="CircularCafeMedallionSign">
      {/* Twin slim dark steel hanger rods connecting sign cleanly up to overhanging timber eave */}
      {[-0.14, 0.14].map((rx, idx) => (
        <mesh key={idx} position={[rx, 0.44, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.28, 6]} />
          <meshStandardMaterial color="#181C24" roughness={0.44} metalness={0.78} />
        </mesh>
      ))}
      {/* Circular dark charcoal metal lightbox bezel housing */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.355, 0.355, 0.068, 28]} />
        <meshStandardMaterial color="#171B22" roughness={0.42} metalness={0.76} />
      </mesh>
      {/* Front & Back Glowing Turquoise-Cyan Acrylic Faces (Dual-Sided!) */}
      <mesh position={[0, 0, 0.036]}>
        <circleGeometry args={[0.335, 32]} />
        <meshStandardMaterial
          map={medallionTex}
          emissiveMap={medallionTex}
          emissive="#4BE8DF"
          emissiveIntensity={isDay ? 0.18 : 1.08}
          roughness={0.28}
          toneMapped
        />
      </mesh>
      <mesh position={[0, 0, -0.036]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[0.335, 32]} />
        <meshStandardMaterial
          map={medallionTex}
          emissiveMap={medallionTex}
          emissive="#4BE8DF"
          emissiveIntensity={isDay ? 0.18 : 1.08}
          roughness={0.28}
          toneMapped
        />
      </mesh>
      {/* Subtle Turquoise Ambient Halo Glow at Night (Dual-Sided!) */}
      {!isDay && (
        <>
          <mesh position={[0, 0, 0.044]}>
            <circleGeometry args={[0.42, 24]} />
            <meshBasicMaterial color="#38DFD8" transparent opacity={0.14} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0, -0.044]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[0.42, 24]} />
            <meshBasicMaterial color="#38DFD8" transparent opacity={0.14} depthWrite={false} />
          </mesh>
        </>
      )}
      {/* Twin Festive Crimson-Red Satin Ribbon Streamers + Bow Knot at Base of Sign (Photo 7!) */}
      <group position={[0, -0.34, 0]}>
        {/* Sculpted festive red ribbon bow center + dual-sided loops */}
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.085, 0.065, 0.085]} />
          <meshStandardMaterial color="#B9182C" roughness={0.56} />
        </mesh>
        {[-0.02, 0.02].map((bz, bIdx) => (
          <group key={bIdx} position={[0, 0, bz]}>
            <mesh position={[-0.085, 0.02, 0]} rotation={[0, 0, 0.28]}>
              <boxGeometry args={[0.13, 0.065, 0.022]} />
              <meshStandardMaterial color="#C81D32" roughness={0.58} />
            </mesh>
            <mesh position={[0.085, 0.02, 0]} rotation={[0, 0, -0.28]}>
              <boxGeometry args={[0.13, 0.065, 0.022]} />
              <meshStandardMaterial color="#C81D32" roughness={0.58} />
            </mesh>
          </group>
        ))}
        {/* Left & Right Swallowtail Crimson Streamer Tails */}
        <mesh geometry={ribbonLeftGeo} position={[-0.045, -0.01, 0.012]} rotation={[0, 0.12, -0.14]} castShadow>
          <meshStandardMaterial
            color="#C91D32"
            emissive={isDay ? '#000000' : '#4A0812'}
            emissiveIntensity={isDay ? 0 : 0.25}
            roughness={0.58}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={ribbonRightGeo} position={[0.055, -0.01, -0.01]} rotation={[0, -0.16, 0.13]} castShadow>
          <meshStandardMaterial
            color="#B8192C"
            emissive={isDay ? '#000000' : '#420710'}
            emissiveIntensity={isDay ? 0 : 0.24}
            roughness={0.58}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Modular Lush Potted Alpine Fern & Dwarf Cypress Planter framing Ticket Booth,
 * Staircases, Bar Counter Base & Walkway Corners (Photos 3, 4, 5, 6, 7, 11!).
 */
function AlpinePlanter({
  position,
  variant = 'fern',
  scale = 1.0,
  rotY = 0,
  fernGeo,
  cypressBoughGeo,
  pineMat,
  fernMat,
  isDay,
}: {
  position: [number, number, number];
  variant?: 'fern' | 'cypress';
  scale?: number;
  rotY?: number;
  fernGeo: THREE.BufferGeometry;
  cypressBoughGeo: THREE.BufferGeometry;
  pineMat: THREE.MeshStandardMaterial;
  fernMat: THREE.MeshStandardMaterial;
  isDay: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]} scale={scale}>
      {/* Rustic dark charcoal / woven planter pot */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.21, 0.16, 0.32, 10]} />
        <meshStandardMaterial color={variant === 'fern' ? '#362D25' : '#26221E'} roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.31, 0]}>
        <cylinderGeometry args={[0.225, 0.215, 0.04, 10]} />
        <meshStandardMaterial color="#241D17" roughness={0.84} />
      </mesh>
      {/* Rich dark potting soil cap inside pot rim */}
      <mesh position={[0, 0.305, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.195, 10]} />
        <meshStandardMaterial color="#1D1610" roughness={0.96} />
      </mesh>
      {variant === 'cypress' ? (
        <group>
          {/* Slim recessed inner spruce stem + 15 spiraling arched 3D botanical cypress boughs (ZERO toy cone!) */}
          <mesh position={[0, 0.56, 0]}>
            <coneGeometry args={[0.11, 0.58, 7]} />
            <meshStandardMaterial color={isDay ? '#1E3F1E' : '#102212'} roughness={0.95} />
          </mesh>
          {Array.from({ length: 15 }).map((_, i) => {
            const t = i / 14;
            const bScale = (1 - t * 0.64) * 0.84;
            return (
              <mesh
                key={i}
                position={[0, 0.31 + t * 0.56, 0]}
                rotation={[0.32 - t * 0.14, i * 1.62, 0]}
                scale={[bScale, bScale * 0.92, bScale]}
                geometry={cypressBoughGeo}
                material={pineMat}
              />
            );
          })}
        </group>
      ) : (
        /* Lush 8-frond radial 3D curved Boston fern rosette with clean alpha margins, SSS & breeze shader! */
        <mesh position={[0, 0.29, 0]} geometry={fernGeo} material={fernMat} />
      )}
    </group>
  );
}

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
  const slopeLen = Math.hypot(horizLen, dy);
  const yaw = Math.atan2(dx, dz);
  const slopePitch = Math.atan2(-dy, horizLen);
  const stepDepth = horizLen / steps;
  const stepRise = dy / steps;

  return (
    <group position={start} rotation={[0, yaw, 0]}>
      {/* Twin Heavy Dark-Steel Inclined Side Stringers + Solid Timber Under-Soffit (Zero Floating Stair Treads!) */}
      {[-width * 0.49, width * 0.49].map((sx, idx) => (
        <mesh
          key={`stringer-${idx}`}
          position={[sx, dy * 0.5 - 0.14, horizLen * 0.5]}
          rotation={[slopePitch, 0, 0]}
          castShadow
        >
          <boxGeometry args={[0.08, 0.24, slopeLen + 0.18]} />
          <meshStandardMaterial color="#161A22" roughness={0.46} metalness={0.78} />
        </mesh>
      ))}
      <mesh
        position={[0, dy * 0.5 - 0.14, horizLen * 0.5]}
        rotation={[slopePitch, 0, 0]}
        receiveShadow
      >
        <boxGeometry args={[width - 0.04, 0.16, slopeLen + 0.08]} />
        <meshStandardMaterial color="#3B2718" roughness={0.82} />
      </mesh>
      {/* Grounded Mid-Span & Top Vertical Dark-Steel Support Columns under Elevated Stair Runs */}
      {dy > 1.4 &&
        [0.45, 0.88].map((frac, idx) => {
          const topY = frac * dy - 0.16;
          const colH = topY + start[1] + 0.35;
          if (colH < 0.35) return null;
          return (
            <group key={`stair-col-${idx}`}>
              {[-width * 0.46, width * 0.46].map((sx, sIdx) => (
                <mesh key={sIdx} position={[sx, topY - colH * 0.5, frac * horizLen]} castShadow>
                  <boxGeometry args={[0.1, colH, 0.1]} />
                  <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
                </mesh>
              ))}
            </group>
          );
        })}
      {Array.from({ length: steps }).map((_, i) => {
        const y = (i + 0.5) * stepRise;
        const z = (i + 0.5) * stepDepth;
        return (
          <group key={i} position={[0, y, z]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[width, Math.max(0.08, stepRise + 0.02), stepDepth + 0.05]} />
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
        <group key={idx}>
          <mesh
            position={[rx, dy / 2 + 0.85, horizLen / 2]}
            rotation={[slopePitch, 0, 0]}
          >
            <boxGeometry args={[0.04, 0.04, slopeLen + 0.2]} />
            <meshStandardMaterial color="#1F242D" roughness={0.4} metalness={0.78} />
          </mesh>
          {/* Vertical steel baluster posts grounding the handrail cleanly to the treads */}
          {[0.08, 0.5, 0.92].map((frac, pIdx) => (
            <mesh
              key={pIdx}
              position={[rx, frac * dy + 0.43, frac * horizLen]}
            >
              <boxGeometry args={[0.032, 0.86, 0.032]} />
              <meshStandardMaterial color="#1A1E26" roughness={0.44} metalness={0.76} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/**
 * V4.1 True-Scale Structural Columns, Illuminated Staircases, Ground-Left Bar Pavilion,
 * Ticket Check-in Desk & Cliffside Hydrangeas aligned 1:1 with V4.1 decks!
 */
export const StructuralAndFacilities = memo(function StructuralAndFacilities() {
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

  // Shared 3D curved botanical geometries & volumetric SSS + breeze shaders for ALL Bar/Row planters, columns & perimeter beds!
  const pottedFernGeo = useMemo(() => createPottedFernClusterGeometry(0.56, 0.46), []);
  const cypressBoughGeo = useMemo(() => createCurvedFrondBladeGeometry(0.68, 0.42, 0.14), []);
  const colGarlandGeo = useMemo(() => createCurvedFrondBladeGeometry(0.36, 0.3, 0.08), []);
  const perimeterHydrangeaGeo = useMemo(() => createBotanicalSprayGeometry(1.02, 0.8), []);

  const planterPineMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.pineFoliageMap,
        color: isDay ? '#447A3C' : '#35602E',
        mode: 'upright',
        isDay,
        alphaTest: 0.3,
        windStrength: 0.022,
        sssIntensity: isDay ? 0.25 : 0.38,
        sssColor: '#96B244',
      }),
    [textures.pineFoliageMap, isDay]
  );

  const planterFernMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: getPottedFernTexture(),
        color: isDay ? '#5A8E44' : '#4E7E3A',
        mode: 'upright',
        isDay,
        alphaTest: 0.28,
        windStrength: 0.026,
        sssIntensity: isDay ? 0.28 : 0.44,
        sssColor: '#A2BE4C',
      }),
    [isDay]
  );

  const perimeterHydrangeaMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.hydrangeaMap,
        color: isDay ? '#F4F0F2' : '#D0C4D4',
        mode: 'upright',
        isDay,
        alphaTest: 0.3,
        windStrength: 0.02,
        sssIntensity: isDay ? 0.2 : 0.32,
        sssColor: '#B898C8',
      }),
    [textures.hydrangeaMap, isDay]
  );

  useEffect(() => {
    return () => {
      steelMat.dispose();
      pottedFernGeo.dispose();
      cypressBoughGeo.dispose();
      colGarlandGeo.dispose();
      perimeterHydrangeaGeo.dispose();
      planterPineMat.dispose();
      planterFernMat.dispose();
      perimeterHydrangeaMat.dispose();
    };
  }, [
    steelMat,
    pottedFernGeo,
    cypressBoughGeo,
    colGarlandGeo,
    perimeterHydrangeaGeo,
    planterPineMat,
    planterFernMat,
    perimeterHydrangeaMat,
  ]);

  // Lush potted alpine cypress & fern planters framing Ticket Booth, Staircases & Walkway Corners (zero sightline block!)
  const architecturalPlanters = useMemo(
    () => [
      // Ticket Check-in Desk flanking planters (tucked East clear of B1-B4 sightline!)
      { pos: [6.58, 0.02, 2.75] as [number, number, number], variant: 'cypress' as const, scale: 1.0, rotY: 0.4 },
      { pos: [8.88, 0.02, 2.05] as [number, number, number], variant: 'fern' as const, scale: 1.05, rotY: 1.1 },
      // Staircase foot & landing planters
      { pos: [-6.58, 0.02, 0.35] as [number, number, number], variant: 'fern' as const, scale: 0.95, rotY: 0.3 },
      { pos: [-8.18, 0.02, 0.35] as [number, number, number], variant: 'cypress' as const, scale: 0.92, rotY: 0.9 },
      { pos: [7.88, 0.02, 3.05] as [number, number, number], variant: 'fern' as const, scale: 1.0, rotY: 1.8 },
      { pos: [9.62, 0.02, 3.05] as [number, number, number], variant: 'cypress' as const, scale: 1.05, rotY: 2.2 },
      { pos: [-12.35, 0.02, -0.98] as [number, number, number], variant: 'fern' as const, scale: 1.0, rotY: 0.7 },
      { pos: [-14.12, 0.02, -0.78] as [number, number, number], variant: 'cypress' as const, scale: 0.95, rotY: 1.5 },
      // Promenade & A1-A2 curved walkway corners + stage stair flanks (Photos 3, 4, 5, 6, 11!)
      { pos: [6.55, 0.02, -0.25] as [number, number, number], variant: 'fern' as const, scale: 1.1, rotY: 0.5 },
      { pos: [-5.05, 0.02, -0.35] as [number, number, number], variant: 'fern' as const, scale: 1.02, rotY: 2.0 },
      { pos: [5.25, 0.02, -3.95] as [number, number, number], variant: 'cypress' as const, scale: 1.08, rotY: 0.2 },
      { pos: [-5.25, 0.02, -2.95] as [number, number, number], variant: 'cypress' as const, scale: 1.04, rotY: 1.3 },
    ],
    []
  );

  // Foreground structural steel columns wrapped in cozy dark evergreen garland & fairy glints (GPU-instanced -> 2 draw calls!)
  const columnGarlandData = useMemo(() => {
    const wrappedIds = new Set(['col-b-left', 'col-b-right', 'col-d-front-n', 'col-d-front-s', 'col-w-bar-1', 'col-w-bar-2']);
    const fronds: Array<{ pos: [number, number, number]; rotY: number }> = [];
    const glints: Array<[number, number, number]> = [];
    for (const col of VENUE_CONFIG.structuralColumns) {
      if (!wrappedIds.has(col.id)) continue;
      const count = Math.max(6, Math.round(col.height * 2.2));
      for (let gIdx = 0; gIdx < count; gIdx++) {
        const t = (gIdx + 0.5) / count;
        const gy = col.y + 0.35 + t * (col.height - 0.55);
        const ang = gIdx * 1.15;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const r = col.radius + 0.03;
        fronds.push({ pos: [col.x + ca * r, gy, col.z - sa * r], rotY: ang });
        if (gIdx % 2 === 0) {
          const r2 = col.radius + 0.07;
          glints.push([col.x + ca * r2 + sa * 0.04, gy + 0.04, col.z - sa * r2 + ca * 0.04]);
        }
      }
    }
    return { fronds, glints };
  }, []);

  const colGarlandFrondRef = useRef<THREE.InstancedMesh>(null);
  const colGarlandGlintRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (colGarlandFrondRef.current) {
      columnGarlandData.fronds.forEach((f, i) => {
        dummy.position.set(...f.pos);
        dummy.rotation.set(0.2, f.rotY, 0.35);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        colGarlandFrondRef.current!.setMatrixAt(i, dummy.matrix);
      });
      colGarlandFrondRef.current.instanceMatrix.needsUpdate = true;
    }
    if (colGarlandGlintRef.current && !isDay) {
      columnGarlandData.glints.forEach((p, i) => {
        dummy.position.set(...p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        colGarlandGlintRef.current!.setMatrixAt(i, dummy.matrix);
      });
      colGarlandGlintRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [columnGarlandData, isDay]);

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
      {/* GPU-Instanced Column Pine Garland Spirals with 3D Curved Fronds & Volumetric Botanical Shader (2 draw calls!) */}
      <instancedMesh
        ref={colGarlandFrondRef}
        args={[colGarlandGeo, undefined, columnGarlandData.fronds.length]}
        material={planterPineMat}
        frustumCulled={false}
      />
      {!isDay && (
        <instancedMesh
          ref={colGarlandGlintRef}
          args={[undefined, undefined, columnGarlandData.glints.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.014, 6, 6]} />
          <meshStandardMaterial
            color="#FFF5D8"
            emissive="#FFBE4E"
            emissiveIntensity={1.95}
            toneMapped={false}
          />
        </instancedMesh>
      )}

      {/* Structural Steel Cross-Bracing between Rear & Side Column Bays for Authentic Timber-Steel Rigidity */}
      <group name="StructuralCrossBracing">
        <mesh position={[0.3, 2.42, 12.2]} rotation={[0, 0, 0.36]} material={steelMat}>
          <boxGeometry args={[12.8, 0.065, 0.065]} />
        </mesh>
        <mesh position={[0.3, 2.42, 12.2]} rotation={[0, 0, -0.36]} material={steelMat}>
          <boxGeometry args={[12.8, 0.065, 0.065]} />
        </mesh>
      </group>

      {/* Slim Rear Perimeter Light Poles behind back rows (holding open-sky festoon strings!) */}
      {[
        [17.8, 8.18, -14.4],
        [17.8, 8.18, -7.2],
        [17.8, 8.18, 0.0],
        [-9.2, 7.4, 12.6],
        [0.4, 7.4, 12.6],
        [10.0, 7.4, 12.6],
        [-20.6, 8.98, 0.0],
        [-20.6, 8.98, 9.6],
      ].map(([px, py, pz], idx) => (
        <mesh key={`pole-${idx}`} position={[px, py + 1.45, pz]} material={steelMat}>
          <cylinderGeometry args={[0.045, 0.055, 2.9, 6]} />
        </mesh>
      ))}

      {/* Illuminated Staircases connecting true-scale floors */}
      <IlluminatedStaircase
        start={[-7.35, 0.05, 0.6]}
        end={[-7.35, 1.3, 5.4]}
        width={1.25}
        steps={9}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[8.8, 0.05, 3.3]}
        end={[8.8, 4.55, 6.4]}
        width={1.35}
        steps={16}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[10.5, 1.4, 5.6]}
        end={[10.5, 4.95, 10.6]}
        width={1.35}
        steps={15}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[-13.3, 0.05, -0.6]}
        end={[-13.3, 3.18, 3.4]}
        width={1.25}
        steps={13}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <IlluminatedStaircase
        start={[-16.4, 3.18, 6.8]}
        end={[-16.4, 6.08, 10.4]}
        width={1.25}
        steps={13}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* Ground-Left Café Bar ("Mơ Màng Coffee & Acoustic" + Sloped Timber Overhanging Roof + Iconic Turquoise Medallion Sign — Photos 5, 6, 7, 8!) */}
      <group name="CafeBarPavilion" position={[-9.6, 0.0, 1.3]}>
        <mesh position={[0.1, 0.05, -0.65]} receiveShadow>
          <boxGeometry args={[7.4, 0.12, 4.1]} />
          <meshStandardMaterial
            map={textures.woodMap}
            normalMap={textures.woodNormal}
            roughnessMap={textures.woodRoughness}
            color="#68472D"
            roughness={0.68}
          />
        </mesh>
        {/* Warm Planked Timber Ceiling Soffit under B5-B6 Balcony (z = -0.1..2.8) */}
        <mesh position={[0.25, 2.24, 0.05]}>
          <boxGeometry args={[6.9, 0.08, 2.8]} />
          <meshStandardMaterial
            map={textures.woodMap}
            normalMap={textures.woodNormal}
            color="#8F6741"
            roughness={0.54}
          />
        </mesh>

        {/* SLOPED WARM TIMBER-PLANK OVERHANGING SOFFIT ROOF over Left Bar & A4-A5 Promenade (lowered -0.36m so B7-B12 has 100% open stage sightline!) */}
        <group name="LeftBarTimberOverhangRoof" position={[0, -0.36, 0]}>
          {/* Sloped warm-timber planked ceiling underside extending smoothly from B5-B6 fascia (z=-0.05, y=3.04) out to front eave (z=-1.62, y=2.82) */}
          <mesh position={[0.1, 2.93, -2.14]} rotation={[-0.14, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[7.4, 0.075, 1.66]} />
            <meshStandardMaterial
              map={textures.woodMap}
              normalMap={textures.woodNormal}
              color="#9C7146"
              roughness={0.52}
            />
          </mesh>
          {/* Warm architectural ribbed-cedar timber roof cap + glowing front cornice LED trim on top of overhang */}
          <mesh position={[0.1, 2.99, -2.14]} rotation={[-0.14, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[7.48, 0.05, 1.72]} />
            <meshStandardMaterial
              map={textures.slattedWoodMap}
              normalMap={textures.slattedWoodNormal}
              roughnessMap={textures.slattedWoodRoughness}
              color={isDay ? '#8C6440' : '#765132'}
              roughness={0.58}
            />
          </mesh>
          <mesh position={[0.1, 2.86, -2.99]}>
            <boxGeometry args={[7.5, 0.028, 0.028]} />
            <meshStandardMaterial
              color="#FFEBC0"
              emissive="#FFB848"
              emissiveIntensity={isDay ? 0.1 : cfg.ledStripIntensity * 0.92}
              toneMapped={isDay}
            />
          </mesh>
          {/* Continuous Dark Steel Outer Eave Fascia Gutter Beam */}
          <mesh position={[0.1, 2.82, -2.94]} castShadow>
            <boxGeometry args={[7.5, 0.14, 0.11]} />
            <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
          </mesh>
          {/* 7 Exposed Dark Steel Roof Rafters supporting the Sloped Timber Soffit */}
          {Array.from({ length: 7 }).map((_, rIdx) => {
            const rx = -3.45 + (rIdx / 6) * 7.1;
            return (
              <mesh
                key={`bar-rafter-${rIdx}`}
                position={[rx, 2.87, -2.14]}
                rotation={[-0.14, 0, 0]}
                material={steelMat}
              >
                <boxGeometry args={[0.075, 0.09, 1.64]} />
              </mesh>
            );
          })}
          {/* Grounded Perimeter Dark-Steel Eave Support Columns + Diagonal Knee Braces (Clear of Stairs & Seats!) */}
          {[-2.95, 3.25].map((cx, cIdx) => (
            <group key={`bar-eave-col-${cIdx}`} position={[cx, 0.36, -2.72]}>
              <mesh position={[0, 1.23, 0]} material={steelMat} castShadow>
                <boxGeometry args={[0.11, 2.46, 0.11]} />
              </mesh>
              <mesh position={[0, 0.06, 0]} material={steelMat}>
                <boxGeometry args={[0.22, 0.12, 0.22]} />
              </mesh>
              {/* Diagonal steel knee brace tying eave post back into rafter */}
              <mesh position={[0, 2.19, 0.35]} rotation={[0.78, 0, 0]} material={steelMat}>
                <boxGeometry args={[0.065, 0.85, 0.065]} />
              </mesh>
            </group>
          ))}
          {/* 6 Sleek Warm Vintage Edison Pendant Bulbs lined neatly beneath the Overhanging Timber Eave */}
          {[-2.9, -1.72, -0.54, 0.64, 1.82, 3.0].map((bx, bIdx) => (
            <group key={`eave-edison-${bIdx}`} position={[bx, 2.66, -2.62]}>
              <mesh position={[0, 0.11, 0]}>
                <cylinderGeometry args={[0.003, 0.003, 0.22, 4]} />
                <meshBasicMaterial color="#171A20" />
              </mesh>
              <mesh position={[0, 0.032, 0]}>
                <cylinderGeometry args={[0.016, 0.02, 0.04, 8]} />
                <meshStandardMaterial color="#241E19" roughness={0.44} metalness={0.72} />
              </mesh>
              <mesh scale={[1, 1.25, 1]}>
                <sphereGeometry args={[0.036, 12, 10]} />
                <meshStandardMaterial
                  color={isDay ? '#EDE4CE' : '#FFF8E0'}
                  emissive={isDay ? '#000000' : '#FFC65C'}
                  emissiveIntensity={isDay ? 0 : 2.1}
                  toneMapped={isDay}
                />
              </mesh>
            </group>
          ))}
          {/* ICONIC GLOWING TURQUOISE-CYAN CIRCULAR "Mơ Màng Coffee & Acoustic" MEDALLION SIGN + TWIN RED RIBBONS (Photo 7!) */}
          <CircularCafeMedallionSign position={[2.82, 2.26, -2.84]} rotationY={-0.36} isDay={isDay} />
        </group>

        {/* Slatted-Timber Side Framing Screens giving the Bar Pavilion true Alpine Cabin Enclosure */}
        {[-3.08, 3.08].map((wx, wIdx) => (
          <mesh key={`bar-side-${wIdx}`} position={[wx, 1.15, 0.12]} castShadow receiveShadow>
            <boxGeometry args={[0.16, 2.24, 2.1]} />
            <meshStandardMaterial
              map={textures.slattedWoodMap}
              normalMap={textures.slattedWoodNormal}
              roughnessMap={textures.slattedWoodRoughness}
              color="#593B24"
              roughness={0.76}
            />
          </mesh>
        ))}

        {/* Vertical Slatted-Timber Front Bar Counter */}
        <mesh position={[0, 0.58, -0.88]} castShadow receiveShadow>
          <boxGeometry args={[5.8, 1.08, 0.7]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            normalScale={new THREE.Vector2(1.1, 1.1)}
            roughnessMap={textures.slattedWoodRoughness}
            color="#7A5434"
            roughness={0.7}
          />
        </mesh>
        <mesh position={[0, 1.15, -0.88]} castShadow>
          <boxGeometry args={[6.0, 0.08, 0.9]} />
          <meshStandardMaterial
            map={textures.woodMap}
            roughnessMap={textures.woodRoughness}
            color="#8F6540"
            roughness={0.34}
          />
        </mesh>
        <mesh position={[0, 1.08, -1.28]}>
          <boxGeometry args={[5.75, 0.022, 0.022]} />
          <meshStandardMaterial
            color="#FFE8B6"
            emissive="#FFB242"
            emissiveIntensity={cfg.ledStripIntensity * 0.88}
            toneMapped={isDay}
          />
        </mesh>

        {/* Lush Continuous Row of 7 Multi-Frond Potted Green Ferns along the Bar Counter Base (Photos 6 & 7!) */}
        {[-2.62, -1.75, -0.88, 0.0, 0.88, 1.75, 2.62].map((fx, i) => (
          <AlpinePlanter
            key={`bar-fern-${i}`}
            position={[fx, 0.1, -1.4]}
            variant="fern"
            scale={0.86 + (i % 3) * 0.08}
            rotY={i * 0.75}
            fernGeo={pottedFernGeo}
            cypressBoughGeo={cypressBoughGeo}
            pineMat={planterPineMat}
            fernMat={planterFernMat}
            isDay={isDay}
          />
        ))}

        {/* Cozy Dark-Timber & Recessed Warm Glass Alpine Bar Back Wall */}
        <mesh position={[0, 1.18, 1.08]} castShadow>
          <boxGeometry args={[5.8, 2.26, 0.22]} />
          <meshStandardMaterial
            map={textures.cafeInteriorMap}
            emissiveMap={textures.cafeInteriorMap}
            emissive={isDay ? '#000000' : '#FFAD4A'}
            emissiveIntensity={isDay ? 0 : 0.48}
            roughness={0.48}
          />
        </mesh>
        {/* Hanging Warm Vintage Glass Globe Pendants along Bar Front (Photo 8!) */}
        {[-1.95, -0.65, 0.65, 1.95].map((px, i) => (
          <group key={`bar-lamp-${i}`} position={[px, 1.98, -0.92]}>
            <mesh position={[0, 0.14, 0]}>
              <cylinderGeometry args={[0.004, 0.004, 0.28, 4]} />
              <meshBasicMaterial color="#181B20" />
            </mesh>
            <mesh>
              <sphereGeometry args={[0.068, 10, 10]} />
              <meshStandardMaterial
                color="#FFF8E2"
                emissive={isDay ? '#000000' : '#FFCC66'}
                emissiveIntensity={isDay ? 0 : 2.35}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
        {[0.92, 1.54, 2.1].map((sy, idx) => (
          <group key={idx} position={[0, sy, 0.85]}>
            <mesh>
              <boxGeometry args={[5.3, 0.045, 0.32]} />
              <meshStandardMaterial color="#6D492B" roughness={0.56} />
            </mesh>
            <mesh position={[0, 0.042, 0.12]}>
              <boxGeometry args={[5.1, 0.018, 0.018]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFB84A"
                emissiveIntensity={cfg.ledStripIntensity * 0.78}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
        {Array.from({ length: 14 }).map((_, i) => (
          <mesh key={i} position={[-2.1 + i * 0.32, 1.72 + (i % 2) * 0.03, 0.82]}>
            <cylinderGeometry args={[0.032, 0.04, 0.26 + (i % 3) * 0.04, 8]} />
            <meshStandardMaterial
              color={i % 3 === 0 ? '#B45309' : i % 3 === 1 ? '#166534' : '#D97706'}
              roughness={0.22}
              metalness={0.18}
              emissive="#D97706"
              emissiveIntensity={isDay ? 0.0 : 0.22}
            />
          </mesh>
        ))}
        {/* Detailed Commercial Dark-Steel & Brushed-Chrome Espresso Machine + Ceramic Cups (replaces plain grey cube!) */}
        <group position={[-1.45, 1.19, -0.82]}>
          {/* Matte Dark Charcoal Chassis */}
          <mesh position={[0, 0.22, 0.04]} castShadow>
            <boxGeometry args={[0.72, 0.42, 0.38]} />
            <meshStandardMaterial color="#1A1E26" roughness={0.38} metalness={0.68} />
          </mesh>
          {/* Brushed Stainless Front Brew Fascia & Cup Warmer Top */}
          <mesh position={[0, 0.34, -0.155]}>
            <boxGeometry args={[0.68, 0.16, 0.04]} />
            <meshStandardMaterial color="#C8D0DA" roughness={0.24} metalness={0.86} />
          </mesh>
          <mesh position={[0, 0.03, -0.17]}>
            <boxGeometry args={[0.68, 0.05, 0.12]} />
            <meshStandardMaterial color="#AAB4C0" roughness={0.28} metalness={0.84} />
          </mesh>
          {/* Dual Chrome Espresso Groupheads */}
          {[-0.18, 0.18].map((gx, gIdx) => (
            <mesh key={gIdx} position={[gx, 0.24, -0.18]}>
              <cylinderGeometry args={[0.038, 0.032, 0.07, 10]} />
              <meshStandardMaterial color="#D6DCE4" roughness={0.2} metalness={0.9} />
            </mesh>
          ))}
          {/* Warm Amber Machine Status Indicator + Stacked White Espresso Cups on Top */}
          <mesh position={[0.28, 0.36, -0.178]}>
            <sphereGeometry args={[0.01, 6, 6]} />
            <meshStandardMaterial
              color="#FFD984"
              emissive={isDay ? '#000000' : '#FFA938'}
              emissiveIntensity={isDay ? 0 : 1.8}
              toneMapped={isDay}
            />
          </mesh>
          {[-0.22, -0.1, 0.02, 0.14].map((cx, cIdx) => (
            <mesh key={cIdx} position={[cx, 0.47, 0.04]}>
              <cylinderGeometry args={[0.036, 0.028, 0.075, 10]} />
              <meshStandardMaterial color="#EDE8DC" roughness={0.36} metalness={0.05} />
            </mesh>
          ))}
        </group>
        <mesh position={[0, 2.12, -1.32]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.5, 0.72]} />
          <meshStandardMaterial
            map={cafeSignTex}
            emissiveMap={cafeSignTex}
            emissive="#FFC664"
            emissiveIntensity={isDay ? 0.35 : 1.38}
            transparent
            alphaTest={0.05}
            toneMapped
          />
        </mesh>
      </group>

      {/* Check-in Ticket Desk at East Promenade Entrance (Tucked East so B1–B4 & B4-21 have 100% clear stage sightline!) */}
      <group name="TicketBooth" position={[7.75, 0.0, 2.45]} rotation={[0, -0.45, 0]}>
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
        {/* Warm Check-in Desk Tabletop Lantern & Recessed Counter Glow */}
        <mesh position={[0, 1.04, 0.41]}>
          <boxGeometry args={[1.88, 0.018, 0.018]} />
          <meshStandardMaterial
            color="#FFE8B6"
            emissive="#FFB242"
            emissiveIntensity={cfg.ledStripIntensity * 0.8}
            toneMapped={isDay}
          />
        </mesh>
        <group position={[0.68, 1.15, 0.12]}>
          <mesh position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.055, 0.065, 0.16, 10]} />
            <meshStandardMaterial color="#241D17" roughness={0.48} metalness={0.62} />
          </mesh>
          <mesh position={[0, 0.1, 0]}>
            <sphereGeometry args={[0.032, 8, 8]} />
            <meshStandardMaterial
              color={isDay ? '#F0E4C8' : '#FFF4CC'}
              emissive={isDay ? '#000000' : '#FFB347'}
              emissiveIntensity={isDay ? 0 : 2.1}
              toneMapped={isDay}
            />
          </mesh>
        </group>
        {/* Grounded Dual-Sided Framed Timber Signboard on Dark Steel Stanchions (Never Floating, Never Mirrored!) */}
        {[-0.82, 0.82].map((sx, sIdx) => (
          <mesh key={sIdx} position={[sx, 1.66, 0]} material={steelMat}>
            <cylinderGeometry args={[0.018, 0.02, 1.12, 8]} />
          </mesh>
        ))}
        <mesh position={[0, 2.15, 0]} castShadow>
          <boxGeometry args={[1.92, 0.56, 0.045]} />
          <meshStandardMaterial color="#241911" roughness={0.68} metalness={0.12} />
        </mesh>
        <mesh position={[0, 2.15, 0.026]}>
          <planeGeometry args={[1.85, 0.52]} />
          <meshStandardMaterial
            map={ticketSignTex}
            emissiveMap={ticketSignTex}
            emissive="#FFC664"
            emissiveIntensity={isDay ? 0.3 : 1.32}
            transparent
            alphaTest={0.05}
            side={THREE.FrontSide}
            toneMapped
          />
        </mesh>
        <mesh position={[0, 2.15, -0.026]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.85, 0.52]} />
          <meshStandardMaterial
            map={ticketSignTex}
            emissiveMap={ticketSignTex}
            emissive="#FFC664"
            emissiveIntensity={isDay ? 0.3 : 1.32}
            transparent
            alphaTest={0.05}
            side={THREE.FrontSide}
            toneMapped
          />
        </mesh>
      </group>

      <group name="ArchitecturalPlanters">
        {architecturalPlanters.map((p, idx) => (
          <AlpinePlanter
            key={`planter-${idx}`}
            position={p.pos}
            variant={p.variant}
            scale={p.scale}
            rotY={p.rotY}
            fernGeo={pottedFernGeo}
            cypressBoughGeo={cypressBoughGeo}
            pineMat={planterPineMat}
            fernMat={planterFernMat}
            isDay={isDay}
          />
        ))}
      </group>

      <group name="PerimeterBotanicals">
        {perimeterHydrangeas.map((h, idx) => (
          <mesh
            key={idx}
            position={[h.pos[0], h.pos[1] - 0.36 * h.s, h.pos[2]]}
            rotation={[0, h.rotY, 0]}
            scale={h.s}
            geometry={perimeterHydrangeaGeo}
            material={perimeterHydrangeaMat}
          />
        ))}
      </group>
    </group>
  );
});
