import { useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

/**
 * Generates a true-scale organic S-wave wooden step slab + radiant warm golden LED front contour
 */
function createWaveStep(
  zBase: number,
  depth: number,
  halfWidth: number,
  thickness: number,
  phase: number,
  amp: number
) {
  const segs = 36;
  const shape = new THREE.Shape();
  const ledPts: THREE.Vector3[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = -halfWidth + t * halfWidth * 2;
    const wave =
      Math.sin(t * Math.PI * 3.0 + phase) * amp +
      Math.cos(t * Math.PI * 1.5) * (amp * 0.45);
    const zFront = zBase + wave;
    if (i === 0) shape.moveTo(x, -zFront);
    else shape.lineTo(x, -zFront);
    ledPts.push(new THREE.Vector3(x, thickness - 0.015, zFront + 0.02));
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const x = -halfWidth + t * halfWidth * 2;
    const zBack = zBase - depth;
    shape.lineTo(x, -zBack);
  }
  shape.closePath();

  const slabGeo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: segs,
  });
  slabGeo.rotateX(-Math.PI / 2);

  const pos = slabGeo.attributes.position;
  const uv = slabGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.3, pos.getZ(i) * 0.3);
  }
  uv.needsUpdate = true;

  const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 44, 0.022, 6, false);
  return { slabGeo, ledGeo };
}

function HangingCloudLamp({
  position,
  scale = 1,
  isDay,
}: {
  position: [number, number, number];
  scale?: number;
  isDay: boolean;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.48, 4]} />
        <meshBasicMaterial color="#94A3B8" />
      </mesh>
      <group scale={scale}>
        {[
          [0, 0, 0, 0.17],
          [-0.13, -0.025, 0.03, 0.12],
          [0.14, -0.02, -0.02, 0.13],
          [0.035, 0.08, 0.02, 0.11],
          [-0.06, 0.07, -0.03, 0.1],
        ].map(([cx, cy, cz, r], i) => (
          <mesh key={i} position={[cx, cy, cz]}>
            <sphereGeometry args={[r, 10, 8]} />
            <meshStandardMaterial
              color="#FFF9EB"
              emissive={isDay ? '#000000' : '#FFE099'}
              emissiveIntensity={isDay ? 0.0 : 1.45}
              roughness={0.65}
              toneMapped={isDay}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function VintageWhiteLampPost({
  position,
  rotY = 0,
  isDay,
}: {
  position: [number, number, number];
  rotY?: number;
  isDay: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 1.3, 0]} castShadow>
        <boxGeometry args={[0.09, 2.6, 0.09]} />
        <meshStandardMaterial color="#F1EFEA" roughness={0.55} />
      </mesh>
      <mesh position={[0.28, 2.42, 0]}>
        <boxGeometry args={[0.64, 0.07, 0.07]} />
        <meshStandardMaterial color="#F1EFEA" roughness={0.55} />
      </mesh>
      <mesh position={[0.52, 2.25, 0]}>
        <coneGeometry args={[0.21, 0.14, 16, 1, true]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.52, 2.18, 0]}>
        <sphereGeometry args={[0.068, 8, 8]} />
        <meshStandardMaterial
          color="#FFF7DC"
          emissive={isDay ? '#000000' : '#FFCA64'}
          emissiveIntensity={isDay ? 0 : 3.0}
          toneMapped={isDay}
        />
      </mesh>
    </group>
  );
}

function StageFloralStand({
  position,
  rotY = 0,
  isDay,
  hydrangeaMap,
}: {
  position: [number, number, number];
  rotY?: number;
  isDay: boolean;
  hydrangeaMap: THREE.Texture;
}) {
  // Multi-tiered botanical hydrangea floral column with subtle warm fairy micro-sparkles (zero stretched spheres!)
  const tiers = [
    { y: 0.48, w: 0.92, h: 0.88, rot: 0.0 },
    { y: 0.96, w: 0.82, h: 0.84, rot: 0.65 },
    { y: 1.46, w: 0.72, h: 0.78, rot: 1.2 },
    { y: 1.92, w: 0.56, h: 0.66, rot: 0.35 },
  ];
  const sparkles: Array<[number, number, number]> = [
    [-0.18, 0.72, 0.24],
    [0.2, 1.12, 0.22],
    [-0.14, 1.54, 0.18],
    [0.14, 1.88, 0.14],
    [0.0, 0.42, 0.28],
    [0.24, 0.64, -0.14],
  ];

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Forged dark iron base & botanical stem */}
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.22, 0.32, 12]} />
        <meshStandardMaterial color="#1B1E24" roughness={0.62} metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.022, 0.028, 1.9, 6]} />
        <meshStandardMaterial color="#1A1D22" roughness={0.55} metalness={0.5} />
      </mesh>
      {tiers.map((t, idx) => (
        <group key={idx} position={[0, t.y, 0]} rotation={[0, t.rot, 0]}>
          <mesh>
            <planeGeometry args={[t.w, t.h]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.32}
              side={THREE.DoubleSide}
              roughness={0.86}
              color={isDay ? '#F3ECEE' : '#E2C9D6'}
              emissive={isDay ? '#000000' : '#4E2A3C'}
              emissiveIntensity={isDay ? 0 : 0.22}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[t.w, t.h]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.32}
              side={THREE.DoubleSide}
              roughness={0.86}
              color={isDay ? '#F3ECEE' : '#DEC3D2'}
              emissive={isDay ? '#000000' : '#4E2A3C'}
              emissiveIntensity={isDay ? 0 : 0.22}
            />
          </mesh>
        </group>
      ))}
      {!isDay &&
        sparkles.map((sp, i) => (
          <mesh key={i} position={sp}>
            <sphereGeometry args={[0.018, 6, 6]} />
            <meshStandardMaterial
              color="#FFF4D2"
              emissive="#FFB94A"
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>
        ))}
    </group>
  );
}

function StageBandInstruments() {
  const chromeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#D4D9E2', roughness: 0.22, metalness: 0.88 }),
    []
  );
  const brassMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#D9A74A', roughness: 0.26, metalness: 0.85 }),
    []
  );
  const drumShellMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#5E1A26', roughness: 0.28, metalness: 0.3 }),
    []
  );
  const drumHeadMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#F1EDE3', roughness: 0.55, metalness: 0.05 }),
    []
  );
  const darkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#14171D', roughness: 0.48, metalness: 0.55 }),
    []
  );

  const guitarBody = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.24);
    s.bezierCurveTo(0.22, -0.24, 0.23, -0.02, 0.12, 0.04);
    s.bezierCurveTo(0.18, 0.12, 0.16, 0.24, 0, 0.25);
    s.bezierCurveTo(-0.16, 0.24, -0.18, 0.12, -0.12, 0.04);
    s.bezierCurveTo(-0.23, -0.02, -0.22, -0.24, 0, -0.24);
    return s;
  }, []);

  return (
    <group name="StageBandInstruments">
      {/* Acoustic Drum Kit sized cleanly inside Ø7.20m stage */}
      <group position={[-1.25, 0.0, -1.05]} rotation={[0, 0.15, 0]}>
        <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={drumShellMat} castShadow>
          <cylinderGeometry args={[0.31, 0.31, 0.42, 24]} />
        </mesh>
        <mesh position={[0, 0.34, 0.215]} rotation={[Math.PI / 2, 0, 0]} material={drumHeadMat}>
          <cylinderGeometry args={[0.29, 0.29, 0.02, 24]} />
        </mesh>
        <mesh position={[-0.17, 0.74, 0.02]} rotation={[0.32, 0, 0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.13, 0.13, 0.18, 18]} />
        </mesh>
        <mesh position={[0.17, 0.72, 0.02]} rotation={[0.32, 0, -0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.15, 0.15, 0.2, 18]} />
        </mesh>
        <mesh position={[0.48, 0.45, -0.1]} material={drumShellMat}>
          <cylinderGeometry args={[0.19, 0.19, 0.38, 18]} />
        </mesh>
        {[
          [-0.64, 0.92, -0.05, 0.17],
          [-0.48, 1.24, 0.16, 0.22],
          [0.58, 1.18, 0.12, 0.25],
        ].map(([cx, cy, cz, r], i) => (
          <group key={i}>
            <mesh position={[cx, cy / 2, cz]} material={chromeMat}>
              <cylinderGeometry args={[0.011, 0.013, cy, 8]} />
            </mesh>
            <mesh position={[cx, cy, cz]} rotation={[0.16, 0, i === 2 ? -0.18 : 0.14]} material={brassMat}>
              <cylinderGeometry args={[r, r * 1.02, 0.011, 20]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Stage Keyboard / Piano on X-Stand */}
      <group position={[1.5, 0.0, -0.45]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 0.76, 0]} material={darkMat} castShadow>
          <boxGeometry args={[1.32, 0.1, 0.36]} />
        </mesh>
        <mesh position={[0, 0.82, 0.05]}>
          <boxGeometry args={[1.18, 0.02, 0.15]} />
          <meshStandardMaterial color="#F8F7F2" roughness={0.25} />
        </mesh>
        {[-0.42, 0.42].map((kx, idx) => (
          <group key={idx}>
            <mesh position={[kx, 0.38, 0]} rotation={[0, 0, 0.42]} material={chromeMat}>
              <boxGeometry args={[0.028, 0.86, 0.028]} />
            </mesh>
            <mesh position={[kx, 0.38, 0]} rotation={[0, 0, -0.42]} material={chromeMat}>
              <boxGeometry args={[0.028, 0.86, 0.028]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Sculpted Acoustic Guitars on Stands */}
      {[
        { pos: [-1.85, 0.0, 0.32] as [number, number, number], rotY: 0.35, col: '#B86A2E' },
        { pos: [1.9, 0.0, 0.48] as [number, number, number], rotY: -0.45, col: '#D49446' },
      ].map((g, idx) => (
        <group key={idx} position={g.pos} rotation={[0, g.rotY, 0]}>
          <mesh position={[0, 0.24, -0.09]} rotation={[0.35, 0, 0]} material={darkMat}>
            <boxGeometry args={[0.25, 0.46, 0.02]} />
          </mesh>
          <group position={[0, 0.36, 0.02]} rotation={[-0.18, 0, 0]}>
            <mesh position={[0, 0, -0.045]} castShadow>
              <extrudeGeometry
                args={[
                  guitarBody,
                  { depth: 0.085, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 },
                ]}
              />
              <meshStandardMaterial color={g.col} roughness={0.34} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.06, 0.052]}>
              <circleGeometry args={[0.05, 16]} />
              <meshStandardMaterial color="#18100A" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.45, 0.015]}>
              <boxGeometry args={[0.046, 0.44, 0.022]} />
              <meshStandardMaterial color="#3A2213" roughness={0.48} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Vocal Mic Stands */}
      {[
        [-0.82, 0, 0.88],
        [0.82, 0, 0.88],
        [-1.55, 0, -0.22],
      ].map(([mx, my, mz], i) => (
        <group key={i} position={[mx, my, mz]}>
          <mesh position={[0, 0.02, 0]} material={darkMat}>
            <cylinderGeometry args={[0.12, 0.14, 0.04, 12]} />
          </mesh>
          <mesh position={[0, 0.72, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.01, 0.013, 1.4, 8]} />
          </mesh>
          <mesh position={[0, 1.44, 0.11]} rotation={[1.15, 0, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.007, 0.007, 0.42, 6]} />
          </mesh>
          <mesh position={[0, 1.52, 0.29]} material={chromeMat}>
            <sphereGeometry args={[0.028, 10, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * V4.1 TRUE-SCALE 1:1 MƠ MÀNG SHOW STAGE:
 * - True Ø7.20m (R = 3.60m) circular wooden stage deck (1:2 ratio vs 14.2m Wing D grandstand!)
 * - Compact front apron + 5 realistic human-step S-wave golden LED stairs (depth 1.90m total!)
 * - Ultra-clear Ø8.60m (R = 4.30m) circular glass canopy at y = 5.65m with 12 delicate cloud pendants
 * - Open twilight mountain cliff backdrop behind floating "Mơ Màng Show" neon sign!
 */
export function CurvedStage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const { scene: monitorScene } = useGLTF(assetUrl('models/stage-monitor.glb'));
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const signTexture = useStageSignTexture(['Mơ Màng', 'Show'], 1024, 420);
  const tamDaoSignTex = useStageSignTexture(['TAM ĐẢO', 'Music in the mist'], 768, 256);

  // Subtle cinematic stage wash (soft cobalt-violet rear concert glow blending into warm amber front!)
  const goboTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    // Cool indigo-violet rear concert wash matching target reference stage deck
    const backWash = ctx.createRadialGradient(210, 175, 16, 230, 195, 225);
    backWash.addColorStop(0, 'rgba(116, 98, 255, 0.34)');
    backWash.addColorStop(0.55, 'rgba(84, 118, 255, 0.16)');
    backWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = backWash;
    ctx.fillRect(0, 0, 512, 512);

    // Warm golden front tungsten pool around curved stairs & center mic
    const frontWarm = ctx.createRadialGradient(265, 340, 14, 265, 340, 210);
    frontWarm.addColorStop(0, 'rgba(255, 184, 86, 0.26)');
    frontWarm.addColorStop(0.6, 'rgba(255, 158, 62, 0.10)');
    frontWarm.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = frontWarm;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  const S = VENUE_CONFIG.stageCenter;
  const R = VENUE_CONFIG.stageRadius; // 3.60m!
  const canopyY = VENUE_CONFIG.stageCanopyHeight - S.y; // 4.83m local -> 5.65m world!
  const canopyR = VENUE_CONFIG.stageCanopyRadius; // 4.30m!

  // Spacious Lower Wooden Fore-Stage Apron (2.10m open landing in front of round stage drum!)
  // + 5 Sweeping Golden S-Wave Stairs descending cleanly from zLocal=5.70 (zWorld=-6.10) to zLocal=8.10 (zWorld=-3.70)!
  const foreApron = useMemo(() => {
    return createWaveStep(5.70, 5.70, 4.15, 0.22, 0.28, 0.16);
  }, []);

  const waveSteps = useMemo(() => {
    return [
      { y: -0.34, ...createWaveStep(6.18, 0.85, 4.25, 0.12, 0.42, 0.22) },
      { y: -0.46, ...createWaveStep(6.66, 0.72, 4.42, 0.12, 0.56, 0.26) },
      { y: -0.58, ...createWaveStep(7.14, 0.72, 4.60, 0.12, 0.70, 0.29) },
      { y: -0.70, ...createWaveStep(7.62, 0.72, 4.78, 0.12, 0.84, 0.32) },
      { y: -0.82, ...createWaveStep(8.10, 0.72, 4.96, 0.12, 0.98, 0.34) },
    ];
  }, []);

  const rearLedRailGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * 1.12 + (i / segs) * Math.PI * 0.76;
      pts.push(new THREE.Vector3(Math.cos(a) * (R - 0.08), 0.88, Math.sin(a) * (R - 0.08)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.024, 6, false);
  }, [R]);

  const canopyRig = useMemo(() => {
    const spokeAngles = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);
    const cableGeos = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(a) * (canopyR - 0.1), canopyY + 0.04, Math.sin(a) * (canopyR - 0.1));
      const p1 = new THREE.Vector3(0.08, canopyY + 0.72, 0.7);
      return new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 2, 0.008, 4, false);
    });
    return { spokeAngles, cableGeos };
  }, [canopyR, canopyY]);

  const clouds = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; scale: number }> = [];
    for (let i = 0; i < 12; i++) {
      const ang = i * 2.39996;
      const rad = 1.05 + (i % 4) * 0.78;
      const y = canopyY - 0.36 - (i % 3) * 0.14;
      arr.push({
        pos: [Math.cos(ang) * rad, y, Math.sin(ang) * rad],
        scale: 0.62 + (i % 3) * 0.14,
      });
    }
    return arr;
  }, [canopyY]);

  const monitors = useMemo(() => {
    return [
      { pos: [-1.85, -0.21, 4.45] as [number, number, number], rotY: 0.32, clone: monitorScene.clone(true) },
      { pos: [0.0, -0.21, 4.68] as [number, number, number], rotY: 0.0, clone: monitorScene.clone(true) },
      { pos: [1.85, -0.21, 4.42] as [number, number, number], rotY: -0.35, clone: monitorScene.clone(true) },
    ];
  }, [monitorScene]);

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.42, metalness: 0.8 }),
    []
  );

  return (
    <group name="CurvedStageV41" position={[S.x, S.y, S.z]}>
      {/* === TRUE-SCALE Ø7.20m CIRCULAR OILED-TEAK WOODEN STAGE DECK === */}
      <mesh position={[0, -0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R, R + 0.08, 0.32, 56]} />
        <meshStandardMaterial
          map={textures.woodMap}
          normalMap={textures.woodNormal}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          roughnessMap={textures.woodRoughness}
          roughness={0.36}
          metalness={0.07}
          color={isDay ? '#C8986A' : '#9E734E'}
        />
      </mesh>
      <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.022, 0.018, 6, 64]} />
        <meshStandardMaterial
          color="#FFD98E"
          emissive="#FFA93B"
          emissiveIntensity={cfg.ledStripIntensity * 0.95}
          toneMapped={isDay}
        />
      </mesh>
      <mesh position={[0, -0.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.088, 0.016, 6, 64]} />
        <meshStandardMaterial
          color="#FFD98E"
          emissive="#FFA93B"
          emissiveIntensity={cfg.ledStripIntensity * 0.82}
          toneMapped={isDay}
        />
      </mesh>

      {!isDay && (
        <mesh position={[0, 0.008, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[R - 0.12, 48]} />
          <meshBasicMaterial
            map={goboTexture}
            transparent
            opacity={lightingMood === 'night' ? 0.92 : 0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Spacious Lower Wooden Fore-Stage Terrace Apron (true 2.10m flat landing in front of stage drum!) */}
      <group position={[0, -0.22, 0]}>
        <mesh geometry={foreApron.slabGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={textures.woodMap}
            normalMap={textures.woodNormal}
            normalScale={new THREE.Vector2(0.75, 0.75)}
            roughnessMap={textures.woodRoughness}
            color="#8F6541"
            roughness={0.44}
            metalness={0.05}
          />
        </mesh>
        <mesh geometry={foreApron.ledGeo}>
          <meshStandardMaterial
            color="#FFD98E"
            emissive="#FFA638"
            emissiveIntensity={cfg.ledStripIntensity}
            toneMapped={isDay}
          />
        </mesh>
      </group>

      {/* Architectural Vertical Slatted-Timber Foundation beneath Cantilevered Stage & Fore-Deck */}
      <mesh position={[0, -2.4, -0.25]} receiveShadow>
        <cylinderGeometry args={[R + 0.45, R + 0.68, 4.2, 40]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          normalScale={new THREE.Vector2(1.1, 1.1)}
          roughnessMap={textures.slattedWoodRoughness}
          color="#8C6444"
          roughness={0.76}
        />
      </mesh>
      <mesh position={[0, -1.65, 3.2]} receiveShadow>
        <boxGeometry args={[8.1, 2.8, 5.2]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          roughnessMap={textures.slattedWoodRoughness}
          color="#785437"
          roughness={0.8}
        />
      </mesh>

      {/* === 5 TRUE-SCALE HUMAN-STEP GOLDEN S-WAVE STAIRS === */}
      {waveSteps.map((st, idx) => (
        <group key={idx} position={[0, st.y, 0]}>
          <mesh geometry={st.slabGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.woodMap}
              normalMap={textures.woodNormal}
              normalScale={new THREE.Vector2(0.75, 0.75)}
              roughnessMap={textures.woodRoughness}
              roughness={0.40}
              metalness={0.06}
              color="#A5774D"
            />
          </mesh>
          <mesh geometry={st.ledGeo}>
            <meshStandardMaterial
              color="#FFD98E"
              emissive="#FFA638"
              emissiveIntensity={cfg.ledStripIntensity}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}

      {/* === FRONT FERNS + DELICATE WARM MICRO-SPARKLE REEDS (Natural Ceramic Planters) === */}
      {Array.from({ length: 9 }).map((_, i) => {
        const x = -1.68 + i * 0.42;
        const z = Math.sqrt(Math.max(1, R * R - x * x)) + 0.14;
        const reedH = 0.48 + ((i * 7) % 3) * 0.08;
        return (
          <group key={i} position={[x, -0.17, z]}>
            <mesh position={[0, 0.085, 0]} castShadow>
              <cylinderGeometry args={[0.095, 0.072, 0.17, 12]} />
              <meshStandardMaterial color="#252220" roughness={0.68} />
            </mesh>
            <mesh position={[0, 0.24, 0]} rotation={[0, i * 0.7, 0]}>
              <planeGeometry args={[0.38, 0.30]} />
              <meshStandardMaterial
                map={textures.pineFoliageMap}
                color="#4A8642"
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.86}
              />
            </mesh>
            <mesh position={[0, 0.24, 0]} rotation={[0, i * 0.7 + Math.PI / 2, 0]}>
              <planeGeometry args={[0.38, 0.30]} />
              <meshStandardMaterial
                map={textures.pineFoliageMap}
                color="#3E7437"
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.86}
              />
            </mesh>
            <mesh position={[0, reedH * 0.5 + 0.1, 0]}>
              <cylinderGeometry args={[0.003, 0.004, reedH, 4]} />
              <meshBasicMaterial color="#94A3B8" transparent opacity={0.48} />
            </mesh>
            {!isDay && (
              <mesh position={[0, reedH + 0.1, 0]}>
                <sphereGeometry args={[0.02, 6, 6]} />
                <meshStandardMaterial
                  color="#FFF2CC"
                  emissive="#FFB74D"
                  emissiveIntensity={2.1}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 2 White Wooden Vintage Lamp Posts flanking the fore-deck & wavy steps (exact match to gallery-05!) */}
      <VintageWhiteLampPost position={[-4.15, -0.22, 5.15]} rotY={0.45} isDay={isDay} />
      <VintageWhiteLampPost position={[4.45, -0.82, 6.25]} rotY={-2.55} isDay={isDay} />

      {/* === TRUE-SCALE Ø8.60m ULTRA-CLEAR CIRCULAR GLASS CANOPY === */}
      <group name="CircularGlassCanopy">
        <mesh position={[0, canopyY, 0]}>
          <cylinderGeometry args={[canopyR, canopyR, 0.03, 48]} />
          <meshPhysicalMaterial
            color="#E0F0FF"
            roughness={0.08}
            metalness={0.08}
            transparent
            opacity={isDay ? 0.18 : 0.11}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, canopyY, 0]} rotation={[Math.PI / 2, 0, 0]} material={steelMat}>
          <torusGeometry args={[canopyR, 0.045, 8, 64]} />
        </mesh>
        <mesh position={[0, canopyY - 0.025, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[canopyR + 0.035, 0.034, 8, 64]} />
          <meshStandardMaterial
            color="#FFF5CF"
            emissive="#FFC456"
            emissiveIntensity={isDay ? 0 : 3.2}
            toneMapped={isDay}
          />
        </mesh>
        {canopyRig.spokeAngles.map((a, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(a) * (canopyR * 0.5), canopyY - 0.02, Math.sin(a) * (canopyR * 0.5)]}
            rotation={[0, -a, 0]}
            material={steelMat}
          >
            <boxGeometry args={[canopyR, 0.038, 0.035]} />
          </mesh>
        ))}
        <mesh position={[0, canopyY - 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={steelMat}>
          <torusGeometry args={[canopyR * 0.54, 0.03, 6, 40]} />
        </mesh>
        {canopyRig.cableGeos.map((geo, idx) => (
          <mesh key={idx} geometry={geo}>
            <meshBasicMaterial color="#94A3B8" transparent opacity={0.6} />
          </mesh>
        ))}

        {clouds.map((c, idx) => (
          <HangingCloudLamp key={idx} position={c.pos} scale={c.scale} isDay={isDay} />
        ))}
        <mesh position={[0.75, canopyY - 0.58, 0.18]}>
          <icosahedronGeometry args={[0.16, 2]} />
          <meshStandardMaterial
            color="#F8FAFC"
            roughness={0.08}
            metalness={0.95}
            emissive={isDay ? '#000000' : '#93C5FD'}
            emissiveIntensity={isDay ? 0 : 0.8}
          />
        </mesh>

        {/* Sleek Compact Suspended L-Acoustics Line-Arrays tucked neatly at canopy rim */}
        {[
          [-3.55, canopyY - 0.78, 1.05, 0.28],
          [3.55, canopyY - 0.78, 1.05, -0.28],
        ].map(([sx, sy, sz, ry], idx) => (
          <group key={idx} position={[sx, sy, sz]} rotation={[0.16, ry, 0]}>
            {[0, 0.2, 0.4].map((dy, k) => (
              <mesh key={k} position={[0, dy - 0.2, k * 0.028]} castShadow>
                <boxGeometry args={[0.46, 0.17, 0.32]} />
                <meshStandardMaterial color="#12151C" roughness={0.5} metalness={0.4} />
              </mesh>
            ))}
            <mesh position={[0, 0.46, 0]} material={steelMat}>
              <cylinderGeometry args={[0.016, 0.016, 0.42, 6]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* === OPEN-AIR CLIFFSIDE BACKDROP (PURE TAM ĐẢO TWILIGHT VALLEY BEHIND!) === */}
      <group name="OpenValleyBackdrop">
        <mesh geometry={rearLedRailGeo}>
          <meshStandardMaterial
            color="#FFF4D4"
            emissive="#FFCB6B"
            emissiveIntensity={isDay ? 0 : 2.2}
            toneMapped={isDay}
          />
        </mesh>

        <group position={[0, 0, -2.95]}>
          <mesh position={[-2.2, 1.65, 0]} material={steelMat}>
            <cylinderGeometry args={[0.028, 0.032, 3.3, 6]} />
          </mesh>
          <mesh position={[2.2, 1.65, 0]} material={steelMat}>
            <cylinderGeometry args={[0.028, 0.032, 3.3, 6]} />
          </mesh>
          <mesh position={[0, 2.15, 0.06]}>
            <planeGeometry args={[4.4, 1.82]} />
            <meshStandardMaterial
              map={signTexture}
              emissiveMap={signTexture}
              emissive="#FFC45A"
              emissiveIntensity={isDay ? 0.55 : 2.8}
              transparent
              alphaTest={0.04}
              side={THREE.DoubleSide}
              toneMapped={isDay}
            />
          </mesh>

          {/* Slim Rear Overhead Lighting Bar + Compact LED Stage Fixtures (ZERO primitive cones!) */}
          <mesh position={[0, 3.74, 0.08]} material={steelMat}>
            <boxGeometry args={[4.6, 0.045, 0.045]} />
          </mesh>
          {[-2.0, -1.0, 0, 1.0, 2.0].map((lx, idx) => {
            const col = idx % 3 === 0 ? '#5B8CFF' : idx % 3 === 1 ? '#8B7BFF' : '#FFD180';
            return (
              <group key={idx} position={[lx, 3.66, 0.14]} rotation={[0.42, 0, 0]}>
                <mesh material={steelMat}>
                  <cylinderGeometry args={[0.068, 0.085, 0.18, 10]} />
                </mesh>
                <mesh position={[0, -0.092, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.062, 12]} />
                  <meshStandardMaterial
                    color={col}
                    emissive={col}
                    emissiveIntensity={isDay ? 0.1 : 2.35}
                    toneMapped={isDay}
                  />
                </mesh>
              </group>
            );
          })}

          {/* Multi-layered Botanical Floral Arches flanking the Mơ Màng Show sign (replaces plastic lotus spheres!) */}
          <StageFloralStand position={[-2.35, 0.0, 0.36]} rotY={0.35} isDay={isDay} hydrangeaMap={textures.hydrangeaMap} />
          <StageFloralStand position={[2.35, 0.0, 0.36]} rotY={-0.35} isDay={isDay} hydrangeaMap={textures.hydrangeaMap} />
        </group>
      </group>

      {/* Left Cliff Illuminated "TAM ĐẢO — Music in the mist" Sign */}
      <mesh position={[-4.65, 1.65, -1.55]} rotation={[0, 0.48, 0]}>
        <planeGeometry args={[2.8, 0.96]} />
        <meshStandardMaterial
          map={tamDaoSignTex}
          emissiveMap={tamDaoSignTex}
          emissive="#FFF3D1"
          emissiveIntensity={isDay ? 0.4 : 2.3}
          transparent
          alphaTest={0.05}
          side={THREE.DoubleSide}
          toneMapped={isDay}
        />
      </mesh>

      {/* Lush Pastel Pink/Blue Hydrangea Cliff Border along Stage Left Parapet */}
      {[-3.6, -3.0, -2.4, -1.8].map((hx, idx) => (
        <group key={idx} position={[hx, 0.24, 2.05 - idx * 0.4]} rotation={[0, 0.4 + idx * 0.4, 0]}>
          <mesh>
            <planeGeometry args={[0.92, 0.76]} />
            <meshStandardMaterial
              map={textures.hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.82}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.92, 0.76]} />
            <meshStandardMaterial
              map={textures.hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.82}
            />
          </mesh>
        </group>
      ))}

      {monitors.map((m, idx) => (
        <primitive key={idx} object={m.clone} position={m.pos} rotation={[0, m.rotY, 0]} scale={0.72} />
      ))}
      <StageBandInstruments />
    </group>
  );
}

useGLTF.preload(assetUrl('models/stage-monitor.glb'));
