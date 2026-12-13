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

function StageLotusAccent({
  position,
  rotY = 0,
  isDay,
}: {
  position: [number, number, number];
  rotY?: number;
  isDay: boolean;
}) {
  const petals = [
    { pos: [0, 0.85, 0] as [number, number, number], rot: [0.15, 0, 0] as [number, number, number], col: '#FBCFE8' },
    { pos: [-0.34, 0.62, 0.07] as [number, number, number], rot: [0.22, 0.35, 0.45] as [number, number, number], col: '#FDE68A' },
    { pos: [0.34, 0.62, 0.07] as [number, number, number], rot: [0.22, -0.35, -0.45] as [number, number, number], col: '#F9A8D4' },
    { pos: [-0.2, 1.15, -0.05] as [number, number, number], rot: [0.1, 0.2, 0.22] as [number, number, number], col: '#E9D5FF' },
    { pos: [0.2, 1.15, -0.05] as [number, number, number], rot: [0.1, -0.2, -0.22] as [number, number, number], col: '#FDE68A' },
  ];
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {petals.map((p, i) => (
        <mesh key={i} position={p.pos} rotation={p.rot} scale={[0.34, 0.66, 0.1]}>
          <sphereGeometry args={[0.48, 12, 10]} />
          <meshStandardMaterial
            color={p.col}
            emissive={isDay ? '#000000' : p.col}
            emissiveIntensity={isDay ? 0 : 0.92}
            roughness={0.5}
            toneMapped={isDay}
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

  const goboTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);
    const grd = ctx.createRadialGradient(256, 256, 10, 256, 256, 240);
    grd.addColorStop(0, 'rgba(94, 234, 212, 0.24)');
    grd.addColorStop(0.55, 'rgba(56, 189, 248, 0.14)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 512, 512);

    let seed = 4242;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };
    for (let i = 0; i < 65; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * 205;
      const x = 256 + Math.cos(ang) * rad;
      const y = 256 + Math.sin(ang) * rad;
      const r = 6 + rnd() * 14;
      const dg = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col = i % 3 === 0 ? '134, 239, 172' : i % 3 === 1 ? '125, 211, 252' : '253, 224, 71';
      dg.addColorStop(0, `rgba(${col}, 0.55)`);
      dg.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  const S = VENUE_CONFIG.stageCenter;
  const R = VENUE_CONFIG.stageRadius; // 3.60m!
  const canopyY = VENUE_CONFIG.stageCanopyHeight - S.y; // 4.83m local -> 5.65m world!
  const canopyR = VENUE_CONFIG.stageCanopyRadius; // 4.30m!

  // 5 True-Scale Human-Step Organic S-Wave Stairs (each step 0.38m tread × 0.164m rise -> ends at zLocal=5.85 => zWorld=-2.95!)
  const waveSteps = useMemo(() => {
    return [
      { y: -0.164, ...createWaveStep(4.25, 0.85, 3.85, 0.164, 0.4, 0.2) },
      { y: -0.328, ...createWaveStep(4.63, 0.65, 4.05, 0.164, 0.55, 0.24) },
      { y: -0.492, ...createWaveStep(5.01, 0.65, 4.25, 0.164, 0.7, 0.27) },
      { y: -0.656, ...createWaveStep(5.39, 0.65, 4.45, 0.164, 0.85, 0.3) },
      { y: -0.82, ...createWaveStep(5.77, 0.65, 4.65, 0.164, 1.0, 0.32) },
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
      { pos: [-1.8, -0.15, 3.05] as [number, number, number], rotY: 0.35, clone: monitorScene.clone(true) },
      { pos: [0.0, -0.15, 3.22] as [number, number, number], rotY: 0.0, clone: monitorScene.clone(true) },
      { pos: [1.85, -0.15, 3.0] as [number, number, number], rotY: -0.38, clone: monitorScene.clone(true) },
    ];
  }, [monitorScene]);

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.42, metalness: 0.8 }),
    []
  );

  return (
    <group name="CurvedStageV41" position={[S.x, S.y, S.z]}>
      {/* === TRUE-SCALE Ø7.20m CIRCULAR WOODEN STAGE DECK === */}
      <mesh position={[0, -0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R, R + 0.08, 0.32, 48]} />
        <meshStandardMaterial
          map={textures.woodMap}
          normalMap={textures.woodNormal}
          roughnessMap={textures.woodRoughness}
          roughness={0.48}
          color={isDay ? '#CFA06E' : '#BA8F69'}
        />
      </mesh>
      <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.025, 0.022, 6, 64]} />
        <meshStandardMaterial
          color="#FFE3A4"
          emissive="#FFB740"
          emissiveIntensity={cfg.ledStripIntensity}
          toneMapped={isDay}
        />
      </mesh>
      <mesh position={[0, -0.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.09, 0.02, 6, 64]} />
        <meshStandardMaterial
          color="#FFE3A4"
          emissive="#FFB740"
          emissiveIntensity={cfg.ledStripIntensity * 0.9}
          toneMapped={isDay}
        />
      </mesh>

      {!isDay && (
        <mesh position={[0, 0.012, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[R - 0.22, 44]} />
          <meshBasicMaterial
            map={goboTexture}
            transparent
            opacity={lightingMood === 'night' ? 0.88 : 0.4}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Compact Lower Front Apron hugging the stage (NOT an oversized pancake!) */}
      <mesh position={[0, -0.31, 0.72]} receiveShadow>
        <cylinderGeometry args={[R + 0.48, R + 0.52, 0.26, 44]} />
        <meshStandardMaterial
          map={textures.woodMap}
          roughnessMap={textures.woodRoughness}
          color="#AE8156"
          roughness={0.56}
        />
      </mesh>

      {/* Fluted warm timber cliff foundation beneath cantilevered stage */}
      <mesh position={[0, -2.4, -0.35]} receiveShadow>
        <cylinderGeometry args={[R + 0.45, R + 0.7, 4.2, 32]} />
        <meshStandardMaterial map={textures.woodMap} color="#5B3F28" roughness={0.82} />
      </mesh>

      {/* === 5 TRUE-SCALE HUMAN-STEP GOLDEN S-WAVE STAIRS === */}
      {waveSteps.map((st, idx) => (
        <group key={idx} position={[0, st.y, 0]}>
          <mesh geometry={st.slabGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.woodMap}
              normalMap={textures.woodNormal}
              roughnessMap={textures.woodRoughness}
              roughness={0.52}
              color="#CE9862"
            />
          </mesh>
          <mesh geometry={st.ledGeo}>
            <meshStandardMaterial
              color="#FFE7AB"
              emissive="#FFB73F"
              emissiveIntensity={cfg.ledStripIntensity * 1.1}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}

      {/* === FRONT FERNS + SPARKLING DANDELION STARBURST LED REEDS === */}
      {Array.from({ length: 9 }).map((_, i) => {
        const x = -1.68 + i * 0.42;
        const z = Math.sqrt(Math.max(1, R * R - x * x)) + 0.14;
        const reedH = 0.54 + (i % 3) * 0.09;
        return (
          <group key={i} position={[x, -0.17, z]}>
            <mesh position={[0, 0.09, 0]}>
              <cylinderGeometry args={[0.09, 0.068, 0.18, 10]} />
              <meshStandardMaterial color="#E6E4DE" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.24, 0]} rotation={[0, i * 0.7, 0]}>
              <planeGeometry args={[0.38, 0.3]} />
              <meshStandardMaterial
                map={textures.pineFoliageMap}
                color="#5CA84F"
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0, 0.24, 0]} rotation={[0, i * 0.7 + Math.PI / 2, 0]}>
              <planeGeometry args={[0.38, 0.3]} />
              <meshStandardMaterial
                map={textures.pineFoliageMap}
                color="#4E9643"
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0, reedH * 0.5 + 0.1, 0]}>
              <cylinderGeometry args={[0.004, 0.005, reedH, 4]} />
              <meshBasicMaterial color="#CBD5E1" transparent opacity={0.65} />
            </mesh>
            <group position={[0, reedH + 0.1, 0]}>
              <mesh>
                <octahedronGeometry args={[0.05, 1]} />
                <meshStandardMaterial
                  color="#FFFDF5"
                  emissive={isDay ? '#000000' : '#FFE8A3'}
                  emissiveIntensity={isDay ? 0 : 2.8}
                  toneMapped={isDay}
                  wireframe={!isDay}
                />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.022, 6, 6]} />
                <meshStandardMaterial
                  color="#FFFFFF"
                  emissive={isDay ? '#000000' : '#FFF3C4'}
                  emissiveIntensity={isDay ? 0 : 3.2}
                  toneMapped={isDay}
                />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* 2 White Wooden Vintage Lamp Posts flanking the wavy steps */}
      <VintageWhiteLampPost position={[-3.9, -0.8, 3.6]} rotY={0.45} isDay={isDay} />
      <VintageWhiteLampPost position={[4.15, -0.8, 4.1]} rotY={-2.55} isDay={isDay} />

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

          {[-2.1, -1.05, 0, 1.05, 2.1].map((lx, idx) => {
            const col = idx % 3 === 0 ? '#38BDF8' : idx % 3 === 1 ? '#6366F1' : '#E879F9';
            return (
              <group key={idx} position={[lx, 3.72, 0.14]}>
                <mesh>
                  <sphereGeometry args={[0.08, 8, 8]} />
                  <meshStandardMaterial
                    color={col}
                    emissive={col}
                    emissiveIntensity={isDay ? 0.2 : 3.2}
                    toneMapped={isDay}
                  />
                </mesh>
                {!isDay && idx % 2 === 0 && (
                  <mesh position={[0, -1.75, 1.1]} rotation={[0.55, 0, 0]}>
                    <coneGeometry args={[1.15, 3.7, 16, 1, true]} />
                    <meshBasicMaterial
                      color={col}
                      transparent
                      opacity={lightingMood === 'night' ? 0.055 : 0.028}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                )}
              </group>
            );
          })}

          <StageLotusAccent position={[-2.48, 0.0, 0.4]} rotY={0.35} isDay={isDay} />
          <StageLotusAccent position={[2.48, 0.0, 0.4]} rotY={-0.35} isDay={isDay} />
          {[-2.05, 2.05].map((fx, i) => (
            <group key={i} position={[fx, 1.2, 0.12]}>
              <mesh>
                <planeGeometry args={[1.05, 2.05]} />
                <meshStandardMaterial
                  map={textures.hydrangeaMap}
                  alphaTest={0.32}
                  side={THREE.DoubleSide}
                  roughness={0.8}
                />
              </mesh>
              <mesh rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[1.05, 2.05]} />
                <meshStandardMaterial
                  map={textures.hydrangeaMap}
                  alphaTest={0.32}
                  side={THREE.DoubleSide}
                  roughness={0.8}
                />
              </mesh>
            </group>
          ))}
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
