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
import {
  BarAcousticSign3D,
  CircularMedallionText3D,
  TicketBoothSign3D,
} from '@/scene/components/CrispSign3D';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';

/**
 * Procedural high-resolution glowing turquoise-cyan circular medallion lightbox texture:
 * "Mơ Màng / Coffee & Acoustic" — reproducing the exact iconic round glowing turquoise hanging
 * sign with twin red festive ribbons beneath the Left Bar timber eave in Photo 7!
 */
function createCircularMedallionTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  const cx = 512;
  const cy = 512;
  const rad = 488;

  // Clip to clean circular lightbox face
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.clip();

  // Luminous turquoise-cyan-aquamarine gradient (matches Photo 7 backlit acrylic disc!)
  const bg = ctx.createRadialGradient(cx, cy - 52, 44, cx, cy, rad);
  bg.addColorStop(0.0, '#7CF5E2');
  bg.addColorStop(0.38, '#2CD3D8');
  bg.addColorStop(0.76, '#159EC4');
  bg.addColorStop(1.0, '#0C658C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Delicate inner decorative acoustic ring
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 36, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(232, 255, 252, 0.65)';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Decorative mini crescent / musical swirl above title
  ctx.beginPath();
  ctx.arc(cx, 236, 44, 0.25 * Math.PI, 1.65 * Math.PI);
  ctx.strokeStyle = 'rgba(18, 44, 58, 0.85)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Subtle decorative divider wave (typography rendered separately via CircularMedallionText3D SDF!)
  ctx.beginPath();
  ctx.moveTo(cx - 230, 572);
  ctx.quadraticCurveTo(cx, 544, cx + 230, 572);
  ctx.strokeStyle = 'rgba(15, 42, 56, 0.8)';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Subtle top glass reflection sheen
  const sheen = ctx.createLinearGradient(0, 40, 0, 350);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 1024, 370);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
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
      <CircularMedallionText3D />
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
 * Batched IlluminatedStaircase: merges all wooden treads + soffit (1 draw call),
 * all steel stringers + support columns + handrails + balusters (1 draw call),
 * and all warm step LED tubes (1 draw call) -> 3 draw calls per staircase instead of ~44!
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
  const slopeLen = Math.hypot(horizLen, dy);
  const yaw = Math.atan2(dx, dz);
  const slopePitch = Math.atan2(-dy, horizLen);
  const stepDepth = horizLen / steps;
  const stepRise = dy / steps;

  const { woodGeo, steelGeo, ledGeo, glassGeo } = useMemo(() => {
    const woodParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const ledParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];

    // 1. Twin inclined dark-steel side stringers
    for (const sx of [-width * 0.49, width * 0.49]) {
      steelParts.push(
        placeGeo(
          new THREE.BoxGeometry(0.085, 0.24, slopeLen + 0.18),
          [sx, dy * 0.5 - 0.14, horizLen * 0.5],
          [slopePitch, 0, 0]
        )
      );
    }

    // 2. Solid timber under-soffit + treads & warm LED nosing strips
    woodParts.push(
      placeGeo(
        new THREE.BoxGeometry(width - 0.04, 0.14, slopeLen + 0.08),
        [0, dy * 0.5 - 0.15, horizLen * 0.5],
        [slopePitch, 0, 0]
      )
    );

    for (let i = 0; i < steps; i++) {
      const y = (i + 0.5) * stepRise;
      const z = (i + 0.5) * stepDepth;
      woodParts.push(
        placeGeo(
          new THREE.BoxGeometry(width, Math.max(0.08, stepRise + 0.015), stepDepth + 0.05),
          [0, y, z]
        )
      );
      ledParts.push(
        placeGeo(
          new THREE.BoxGeometry(width * 0.92, 0.024, 0.024),
          [0, y + stepRise * 0.44, z - stepDepth * 0.48]
        )
      );
    }

    // 3. Mid-span & top vertical steel support columns grounded cleanly down to terrain/slab
    if (dy > 1.2) {
      for (const frac of [0.45, 0.92]) {
        const topY = frac * dy - 0.16;
        const colH = topY + start[1] + 0.35;
        if (colH >= 0.35) {
          for (const sx of [-width * 0.46, width * 0.46]) {
            steelParts.push(
              placeGeo(new THREE.BoxGeometry(0.11, colH, 0.11), [sx, topY - colH * 0.5, frac * horizLen])
            );
          }
        }
      }
    }

    // 4. Twin steel handrails + baluster posts + tempered safety glass side balustrades (survey_video_06 & 11!)
    for (const rx of [-width / 2 - 0.04, width / 2 + 0.04]) {
      steelParts.push(
        placeGeo(
          new THREE.BoxGeometry(0.042, 0.042, slopeLen + 0.2),
          [rx, dy / 2 + 0.88, horizLen / 2],
          [slopePitch, 0, 0]
        )
      );
      glassParts.push(
        placeGeo(
          new THREE.BoxGeometry(0.016, 0.72, slopeLen),
          [rx, dy / 2 + 0.48, horizLen / 2],
          [slopePitch, 0, 0]
        )
      );
      for (const frac of [0.06, 0.36, 0.66, 0.94]) {
        steelParts.push(
          placeGeo(new THREE.BoxGeometry(0.036, 0.88, 0.036), [rx, frac * dy + 0.44, frac * horizLen])
        );
      }
    }

    return {
      woodGeo: mergeStaticGeos(woodParts),
      steelGeo: mergeStaticGeos(steelParts),
      ledGeo: mergeStaticGeos(ledParts),
      glassGeo: mergeStaticGeos(glassParts),
    };
  }, [width, steps, dy, horizLen, slopeLen, slopePitch, stepDepth, stepRise, start]);

  useEffect(() => {
    return () => {
      woodGeo.dispose();
      steelGeo.dispose();
      ledGeo.dispose();
      glassGeo.dispose();
    };
  }, [woodGeo, steelGeo, ledGeo, glassGeo]);

  return (
    <group position={start} rotation={[0, yaw, 0]}>
      <mesh geometry={steelGeo} castShadow>
        <meshStandardMaterial color="#181C24" roughness={0.44} metalness={0.8} />
      </mesh>
      <mesh geometry={woodGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#6D5138" roughness={0.68} />
      </mesh>
      <mesh geometry={glassGeo}>
        <meshStandardMaterial
          color="#C2DEFF"
          transparent
          opacity={0.18}
          roughness={0.14}
          metalness={0.12}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={ledGeo}>
        <meshStandardMaterial
          color="#FFE5A6"
          emissive="#FFB53F"
          emissiveIntensity={ledIntensity}
          toneMapped={isDay}
        />
      </mesh>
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

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1B2029', roughness: 0.44, metalness: 0.78 }),
    []
  );

  // Shared 3D curved botanical geometries & volumetric SSS + breeze shaders for ALL Bar/Row planters, columns & perimeter beds!
  const pottedFernGeo = useMemo(() => placeGeo(createPottedFernClusterGeometry(0.56, 0.46), [0, 0.29, 0]), []);
  const cypressClusterGeo = useMemo(() => {
    const blade = createCurvedFrondBladeGeometry(0.68, 0.42, 0.14);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const bScale = (1 - t * 0.64) * 0.84;
      parts.push(
        placeGeo(
          blade.clone(),
          [0, 0.31 + t * 0.56, 0],
          [0.32 - t * 0.14, i * 1.62, 0],
          [bScale, bScale * 0.92, bScale]
        )
      );
    }
    blade.dispose();
    return mergeStaticGeos(parts);
  }, []);
  const planterPotGeo = useMemo(
    () =>
      mergeStaticGeos([
        placeGeo(new THREE.CylinderGeometry(0.21, 0.16, 0.32, 10), [0, 0.16, 0]),
        placeGeo(new THREE.CylinderGeometry(0.225, 0.215, 0.04, 10), [0, 0.31, 0]),
      ]),
    []
  );
  const planterSoilGeo = useMemo(
    () => placeGeo(new THREE.CircleGeometry(0.195, 10), [0, 0.305, 0], [-Math.PI / 2, 0, 0]),
    []
  );
  const cypressCoreGeo = useMemo(
    () => placeGeo(new THREE.ConeGeometry(0.11, 0.58, 7), [0, 0.56, 0]),
    []
  );
  const colGarlandGeo = useMemo(() => createCurvedFrondBladeGeometry(0.36, 0.3, 0.08), []);
  const perimeterHydrangeaGeo = useMemo(() => createBotanicalSprayGeometry(1.02, 0.8), []);

  // Batched structural steel columns + base shoes + cross-bracing + 8 rear light poles (1 draw call instead of 50!)
  const structuralSteelGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const col of VENUE_CONFIG.structuralColumns) {
      parts.push(
        placeGeo(
          new THREE.BoxGeometry(col.radius * 2, col.height, col.radius * 2),
          [col.x, col.y + col.height / 2, col.z]
        )
      );
      parts.push(
        placeGeo(
          new THREE.BoxGeometry(col.radius * 3.0, 0.12, col.radius * 3.0),
          [col.x, col.y + 0.06, col.z]
        )
      );
    }
    // Exterior rear retaining wall X-bracing placed cleanly OUTSIDE behind z = 12.68 wall (never intersecting B4 seats!)
    parts.push(placeGeo(new THREE.BoxGeometry(12.8, 0.065, 0.065), [0.3, 2.42, 12.84], [0, 0, 0.36]));
    parts.push(placeGeo(new THREE.BoxGeometry(12.8, 0.065, 0.065), [0.3, 2.42, 12.84], [0, 0, -0.36]));
    return mergeStaticGeos(parts);
  }, []);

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
      cypressClusterGeo.dispose();
      planterPotGeo.dispose();
      planterSoilGeo.dispose();
      cypressCoreGeo.dispose();
      structuralSteelGeo.dispose();
      colGarlandGeo.dispose();
      perimeterHydrangeaGeo.dispose();
      planterPineMat.dispose();
      planterFernMat.dispose();
      perimeterHydrangeaMat.dispose();
    };
  }, [
    steelMat,
    pottedFernGeo,
    cypressClusterGeo,
    planterPotGeo,
    planterSoilGeo,
    cypressCoreGeo,
    structuralSteelGeo,
    colGarlandGeo,
    perimeterHydrangeaGeo,
    planterPineMat,
    planterFernMat,
    perimeterHydrangeaMat,
  ]);

  // All 19 Potted Alpine Cypress & Boston Fern Planters (12 architectural + 7 bar counter base -> 5 GPU InstancedMeshes instead of 181 meshes!)
  const allPlanters = useMemo(() => {
    const arch = [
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
    ];
    // 7 Bar Counter Base Ferns (local [fx, 0.1, -1.4] inside CafeBarPavilion at [-9.6, 0.0, 1.3])
    const barFerns = [-2.62, -1.75, -0.88, 0.0, 0.88, 1.75, 2.62].map((fx, i) => ({
      pos: [-9.6 + fx, 0.1, 1.3 - 1.4] as [number, number, number],
      variant: 'fern' as const,
      scale: 0.86 + (i % 3) * 0.08,
      rotY: i * 0.75,
    }));
    const list = [...arch, ...barFerns];
    return {
      all: list,
      ferns: list.filter((p) => p.variant === 'fern'),
      cypresses: list.filter((p) => p.variant === 'cypress'),
    };
  }, []);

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
  const planterPotRef = useRef<THREE.InstancedMesh>(null);
  const planterSoilRef = useRef<THREE.InstancedMesh>(null);
  const planterFernRef = useRef<THREE.InstancedMesh>(null);
  const planterCypressCoreRef = useRef<THREE.InstancedMesh>(null);
  const planterCypressRef = useRef<THREE.InstancedMesh>(null);
  const perimHydrangeaRef = useRef<THREE.InstancedMesh>(null);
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

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    if (planterPotRef.current && planterSoilRef.current) {
      allPlanters.all.forEach((p, i) => {
        dummy.position.set(...p.pos);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        planterPotRef.current!.setMatrixAt(i, dummy.matrix);
        planterSoilRef.current!.setMatrixAt(i, dummy.matrix);
        col.set(p.variant === 'fern' ? '#362D25' : '#26221E');
        planterPotRef.current!.setColorAt(i, col);
      });
      planterPotRef.current.instanceMatrix.needsUpdate = true;
      if (planterPotRef.current.instanceColor) planterPotRef.current.instanceColor.needsUpdate = true;
      planterSoilRef.current.instanceMatrix.needsUpdate = true;
    }
    if (planterFernRef.current) {
      allPlanters.ferns.forEach((p, i) => {
        dummy.position.set(...p.pos);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        planterFernRef.current!.setMatrixAt(i, dummy.matrix);
      });
      planterFernRef.current.instanceMatrix.needsUpdate = true;
    }
    if (planterCypressCoreRef.current && planterCypressRef.current) {
      allPlanters.cypresses.forEach((p, i) => {
        dummy.position.set(...p.pos);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        planterCypressCoreRef.current!.setMatrixAt(i, dummy.matrix);
        planterCypressRef.current!.setMatrixAt(i, dummy.matrix);
      });
      planterCypressCoreRef.current.instanceMatrix.needsUpdate = true;
      planterCypressRef.current.instanceMatrix.needsUpdate = true;
    }
    if (perimHydrangeaRef.current) {
      perimeterHydrangeas.forEach((h, i) => {
        dummy.position.set(h.pos[0], h.pos[1] - 0.36 * h.s, h.pos[2]);
        dummy.rotation.set(0, h.rotY, 0);
        dummy.scale.setScalar(h.s);
        dummy.updateMatrix();
        perimHydrangeaRef.current!.setMatrixAt(i, dummy.matrix);
      });
      perimHydrangeaRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [allPlanters, perimeterHydrangeas]);

  return (
    <group name="StructuralAndFacilitiesV41">
      {/* Batched Structural Steel Columns, Base Plates, Cross-Bracing & Rear Light Poles (1 draw call instead of 50!) */}
      <mesh geometry={structuralSteelGeo} material={steelMat} castShadow />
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

      {/* Illuminated Staircases calibrated to exact deck elevations + grounded landings (Zero floating starts or wall clipping!) */}
      {/* 1. West-Center Promenade (0.02m) -> B1 Gallery (1.30m) */}
      <IlluminatedStaircase
        start={[-7.35, 0.02, 0.6]}
        end={[-7.35, 1.3, 5.38]}
        width={1.25}
        steps={9}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      {/* 2. East Exterior 2-Flight Stair Tower (outside E0–E5 flank at x = 10.68!): Promenade (0.02m) -> Zone D Landing (3.92m) -> E0–E5 (4.95m) */}
      <IlluminatedStaircase
        start={[10.68, 0.02, 2.7]}
        end={[10.68, 3.92, 7.15]}
        width={1.38}
        steps={17}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      {/* Grounded Mid-Landing Platform at y = 3.92m bridging East Stair cleanly to Zone D deck & Flight 2 */}
      <group name="EastStairMidLanding">
        <mesh position={[10.68, 3.84, 7.85]} castShadow receiveShadow>
          <boxGeometry args={[1.62, 0.16, 1.55]} />
          <meshStandardMaterial color="#58422E" roughness={0.72} />
        </mesh>
        {/* Connecting Bridge Walkway from East Mid-Landing forward to Zone D / D1 deck (y = 3.92) */}
        <mesh position={[11.4, 3.84, 5.1]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 0.16, 4.4]} />
          <meshStandardMaterial color="#58422E" roughness={0.72} />
        </mesh>
        {[
          [9.94, 7.18],
          [11.42, 7.18],
          [9.94, 8.55],
          [11.42, 8.55],
        ].map(([cx, cz], idx) => (
          <mesh key={`east-land-col-${idx}`} position={[cx, 1.88, cz]} material={steelMat} castShadow>
            <boxGeometry args={[0.12, 3.96, 0.12]} />
          </mesh>
        ))}
      </group>
      <IlluminatedStaircase
        start={[10.68, 3.92, 8.55]}
        end={[10.68, 4.95, 10.85]}
        width={1.35}
        steps={7}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      {/* Top Landing at y = 4.95 connecting East Stair cleanly onto Floor 2 E0–E5 */}
      <mesh position={[10.35, 4.86, 11.45]} castShadow receiveShadow>
        <boxGeometry args={[1.95, 0.18, 1.4]} />
        <meshStandardMaterial color="#58422E" roughness={0.72} />
      </mesh>
      {/* 3. West Promenade (0.02m) -> Floor 2 Left Gallery B7–B12 (3.18m) */}
      <IlluminatedStaircase
        start={[-12.88, 0.02, -0.8]}
        end={[-12.88, 3.18, 3.4]}
        width={1.22}
        steps={14}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      {/* 4. West Floor 2 B7–B12 (3.18m) -> Floor 3 E7–E12 (6.08m) + Grounded Upper Landing */}
      <IlluminatedStaircase
        start={[-15.2, 3.18, 6.75]}
        end={[-15.2, 6.08, 10.25]}
        width={1.25}
        steps={13}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <mesh position={[-15.2, 5.99, 10.75]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.18, 1.15]} />
        <meshStandardMaterial color="#58422E" roughness={0.72} />
      </mesh>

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

        {/* 7 Bar Counter Base Ferns are batched directly into the global allPlanters InstancedMeshes! */}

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
        <BarAcousticSign3D isDay={isDay} />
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
        <TicketBoothSign3D isDay={isDay} />
      </group>

      {/* Batched GPU-Instanced Architectural & Bar Planters + Perimeter Botanicals (6 draw calls instead of 191!) */}
      <group name="ArchitecturalPlantersInstanced">
        <instancedMesh
          ref={planterPotRef}
          args={[planterPotGeo, undefined, allPlanters.all.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#FFFFFF" roughness={0.85} />
        </instancedMesh>
        <instancedMesh
          ref={planterSoilRef}
          args={[planterSoilGeo, undefined, allPlanters.all.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial color="#1D1610" roughness={0.96} />
        </instancedMesh>
        <instancedMesh
          ref={planterFernRef}
          args={[pottedFernGeo, undefined, allPlanters.ferns.length]}
          material={planterFernMat}
          frustumCulled={false}
        />
        <instancedMesh
          ref={planterCypressCoreRef}
          args={[cypressCoreGeo, undefined, allPlanters.cypresses.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial color={isDay ? '#1E3F1E' : '#102212'} roughness={0.95} />
        </instancedMesh>
        <instancedMesh
          ref={planterCypressRef}
          args={[cypressClusterGeo, undefined, allPlanters.cypresses.length]}
          material={planterPineMat}
          frustumCulled={false}
        />
        <instancedMesh
          ref={perimHydrangeaRef}
          args={[perimeterHydrangeaGeo, undefined, perimeterHydrangeas.length]}
          material={perimeterHydrangeaMat}
          frustumCulled={false}
        />
      </group>
    </group>
  );
});
