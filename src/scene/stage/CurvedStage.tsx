import { useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

/**
 * Generates an organic S-wave undulating wooden step slab + radiant warm golden LED front contour
 * directly reproducing the signature golden cascade steps in official photos 2620, 2625, 2677, 2732!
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
    ledPts.push(new THREE.Vector3(x, thickness - 0.015, zFront + 0.025));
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
    uv.setXY(i, pos.getX(i) * 0.28, pos.getZ(i) * 0.28);
  }
  uv.needsUpdate = true;

  const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 44, 0.025, 6, false);
  return { slabGeo, ledGeo };
}

/**
 * Delicate Glowing Fluffy 3D Cloud Pendant Lamp tucked neatly beneath the high clear glass canopy (photos 2732, 2743!)
 */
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
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.56, 4]} />
        <meshBasicMaterial color="#94A3B8" />
      </mesh>
      <group scale={scale}>
        {[
          [0, 0, 0, 0.19],
          [-0.15, -0.03, 0.03, 0.14],
          [0.16, -0.02, -0.02, 0.15],
          [0.04, 0.09, 0.02, 0.13],
          [-0.07, 0.08, -0.03, 0.12],
        ].map(([cx, cy, cz, r], i) => (
          <mesh key={i} position={[cx, cy, cz]}>
            <sphereGeometry args={[r, 10, 8]} />
            <meshStandardMaterial
              color="#FFF9EB"
              emissive={isDay ? '#000000' : '#FFE099'}
              emissiveIntensity={isDay ? 0.0 : 1.5}
              roughness={0.65}
              toneMapped={isDay}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Iconic White Wooden Vintage Lamp Post with Warm Enamel Dome Shade (exact from official photos 2620, 2627, 2739!)
 */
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
      {/* Slim white timber post */}
      <mesh position={[0, 1.35, 0]} castShadow>
        <boxGeometry args={[0.1, 2.7, 0.1]} />
        <meshStandardMaterial color="#F1EFEA" roughness={0.55} />
      </mesh>
      {/* Horizontal bracket arm */}
      <mesh position={[0.32, 2.52, 0]}>
        <boxGeometry args={[0.72, 0.08, 0.08]} />
        <meshStandardMaterial color="#F1EFEA" roughness={0.55} />
      </mesh>
      {/* Enamel vintage dome shade */}
      <mesh position={[0.58, 2.34, 0]}>
        <coneGeometry args={[0.24, 0.16, 16, 1, true]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {/* Glowing warm Edison bulb inside dome */}
      <mesh position={[0.58, 2.26, 0]}>
        <sphereGeometry args={[0.075, 8, 8]} />
        <meshStandardMaterial
          color="#FFF7DC"
          emissive={isDay ? '#000000' : '#FFCA64'}
          emissiveIntensity={isDay ? 0 : 3.2}
          toneMapped={isDay}
        />
      </mesh>
    </group>
  );
}

/**
 * Translucent Glowing Peony / Lotus Floral Sculpture Flanking Stage (photos 2619, 2620, 2641!)
 */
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
    { pos: [0, 0.92, 0] as [number, number, number], rot: [0.15, 0, 0] as [number, number, number], col: '#FBCFE8' },
    { pos: [-0.38, 0.68, 0.08] as [number, number, number], rot: [0.22, 0.35, 0.45] as [number, number, number], col: '#FDE68A' },
    { pos: [0.38, 0.68, 0.08] as [number, number, number], rot: [0.22, -0.35, -0.45] as [number, number, number], col: '#F9A8D4' },
    { pos: [-0.22, 1.24, -0.05] as [number, number, number], rot: [0.1, 0.2, 0.22] as [number, number, number], col: '#E9D5FF' },
    { pos: [0.22, 1.24, -0.05] as [number, number, number], rot: [0.1, -0.2, -0.22] as [number, number, number], col: '#FDE68A' },
  ];
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {petals.map((p, i) => (
        <mesh key={i} position={p.pos} rotation={p.rot} scale={[0.38, 0.72, 0.11]}>
          <sphereGeometry args={[0.52, 12, 10]} />
          <meshStandardMaterial
            color={p.col}
            emissive={isDay ? '#000000' : p.col}
            emissiveIntensity={isDay ? 0 : 0.95}
            roughness={0.5}
            toneMapped={isDay}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Full Live Acoustic Band Rig oriented facing South (+Z) toward audience
 */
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
      {/* Acoustic Drum Kit */}
      <group position={[-1.45, 0.0, -1.25]} rotation={[0, 0.15, 0]}>
        <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} material={drumShellMat} castShadow>
          <cylinderGeometry args={[0.34, 0.34, 0.44, 24]} />
        </mesh>
        <mesh position={[0, 0.36, 0.225]} rotation={[Math.PI / 2, 0, 0]} material={drumHeadMat}>
          <cylinderGeometry args={[0.32, 0.32, 0.02, 24]} />
        </mesh>
        <mesh position={[-0.18, 0.78, 0.02]} rotation={[0.32, 0, 0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.14, 0.14, 0.2, 18]} />
        </mesh>
        <mesh position={[0.18, 0.76, 0.02]} rotation={[0.32, 0, -0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.16, 0.16, 0.22, 18]} />
        </mesh>
        <mesh position={[0.52, 0.48, -0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.21, 0.21, 0.42, 18]} />
        </mesh>
        {[
          [-0.7, 0.96, -0.05, 0.18],
          [-0.52, 1.32, 0.18, 0.24],
          [0.64, 1.24, 0.14, 0.27],
        ].map(([cx, cy, cz, r], i) => (
          <group key={i}>
            <mesh position={[cx, cy / 2, cz]} material={chromeMat}>
              <cylinderGeometry args={[0.012, 0.014, cy, 8]} />
            </mesh>
            <mesh position={[cx, cy, cz]} rotation={[0.16, 0, i === 2 ? -0.18 : 0.14]} material={brassMat}>
              <cylinderGeometry args={[r, r * 1.02, 0.012, 20]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Stage Keyboard / Piano on X-Stand */}
      <group position={[1.85, 0.0, -0.55]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 0.78, 0]} material={darkMat} castShadow>
          <boxGeometry args={[1.38, 0.11, 0.38]} />
        </mesh>
        <mesh position={[0, 0.84, 0.06]}>
          <boxGeometry args={[1.24, 0.02, 0.16]} />
          <meshStandardMaterial color="#F8F7F2" roughness={0.25} />
        </mesh>
        <mesh position={[-0.45, 0.39, 0]} rotation={[0, 0, 0.42]} material={chromeMat}>
          <boxGeometry args={[0.03, 0.88, 0.03]} />
        </mesh>
        <mesh position={[-0.45, 0.39, 0]} rotation={[0, 0, -0.42]} material={chromeMat}>
          <boxGeometry args={[0.03, 0.88, 0.03]} />
        </mesh>
        <mesh position={[0.45, 0.39, 0]} rotation={[0, 0, 0.42]} material={chromeMat}>
          <boxGeometry args={[0.03, 0.88, 0.03]} />
        </mesh>
        <mesh position={[0.45, 0.39, 0]} rotation={[0, 0, -0.42]} material={chromeMat}>
          <boxGeometry args={[0.03, 0.88, 0.03]} />
        </mesh>
      </group>

      {/* Sculpted Acoustic Guitars on Stands */}
      {[
        { pos: [-2.15, 0.0, 0.35] as [number, number, number], rotY: 0.35, col: '#B86A2E' },
        { pos: [2.25, 0.0, 0.55] as [number, number, number], rotY: -0.45, col: '#D49446' },
      ].map((g, idx) => (
        <group key={idx} position={g.pos} rotation={[0, g.rotY, 0]}>
          <mesh position={[0, 0.24, -0.09]} rotation={[0.35, 0, 0]} material={darkMat}>
            <boxGeometry args={[0.26, 0.48, 0.02]} />
          </mesh>
          <group position={[0, 0.36, 0.02]} rotation={[-0.18, 0, 0]}>
            <mesh position={[0, 0, -0.045]} castShadow>
              <extrudeGeometry
                args={[
                  guitarBody,
                  { depth: 0.09, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 },
                ]}
              />
              <meshStandardMaterial color={g.col} roughness={0.34} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.06, 0.056]}>
              <circleGeometry args={[0.052, 16]} />
              <meshStandardMaterial color="#18100A" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.46, 0.015]}>
              <boxGeometry args={[0.048, 0.46, 0.024]} />
              <meshStandardMaterial color="#3A2213" roughness={0.48} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Vocal Mic Stands */}
      {[
        [-0.95, 0, 1.05],
        [0.95, 0, 1.05],
        [-1.85, 0, -0.25],
      ].map(([mx, my, mz], i) => (
        <group key={i} position={[mx, my, mz]}>
          <mesh position={[0, 0.02, 0]} material={darkMat}>
            <cylinderGeometry args={[0.13, 0.15, 0.04, 12]} />
          </mesh>
          <mesh position={[0, 0.74, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.011, 0.014, 1.44, 8]} />
          </mesh>
          <mesh position={[0, 1.48, 0.12]} rotation={[1.15, 0, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.008, 0.008, 0.44, 6]} />
          </mesh>
          <mesh position={[0, 1.56, 0.31]} material={chromeMat}>
            <sphereGeometry args={[0.03, 10, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * V3.1 LUMINOUS OPEN-AIR MƠ MÀNG SHOW STAGE:
 * - ZERO solid rear wall — open straight out to the Tam Đảo cobalt twilight valley & mist!
 * - Floating golden channel-letter "Mơ Màng Show" + curved warm LED cliff rail + pastel floral columns & lotus lamps!
 * - Raised ultra-clear crystal glass circular canopy (y = 6.20m, opacity 0.11) + high tucked clouds + disco ball!
 * - Projected dappled emerald-gold concert gobo floor glow + delicate cyan/magenta concert volumetric beams!
 * - 5 radiant golden S-wave front steps + delicate fern pots with sparkling dandelion starburst reeds + white vintage lamp posts!
 */
export function CurvedStage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const { scene: monitorScene } = useGLTF(assetUrl('models/stage-monitor.glb'));
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const signTexture = useStageSignTexture(['Mơ Màng', 'Show'], 1024, 420);
  const tamDaoSignTex = useStageSignTexture(['TAM ĐẢO', 'Music in the mist'], 768, 256);

  // Procedural radial dappled concert gobo texture (signature polka-leaf bokeh on wood floor from photo 2625 & 2630!)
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

    // Dappled golden & emerald bokeh concert dots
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
  const R = VENUE_CONFIG.stageRadius;
  const canopyY = VENUE_CONFIG.stageCanopyHeight - S.y; // 5.35m local -> 6.20m world!
  const canopyR = VENUE_CONFIG.stageCanopyRadius;

  // 5 Sinuous Organic S-Wave Front Wooden Steps (exact silhouette of photos 2620, 2625, 2677!)
  const waveSteps = useMemo(() => {
    return [
      { y: -0.17, ...createWaveStep(3.95, 1.0, 4.9, 0.17, 0.4, 0.24) },
      { y: -0.34, ...createWaveStep(4.38, 0.8, 5.2, 0.17, 0.55, 0.3) },
      { y: -0.51, ...createWaveStep(4.82, 0.8, 5.4, 0.17, 0.7, 0.35) },
      { y: -0.68, ...createWaveStep(5.26, 0.8, 5.6, 0.17, 0.85, 0.38) },
      { y: -0.85, ...createWaveStep(5.7, 0.8, 5.8, 0.17, 1.0, 0.4) },
    ];
  }, []);

  // Curved Warm-White LED Rear Cliff Parapet Rail around back of open circular stage (photos 2619, 2620!)
  const rearLedRailGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * 1.12 + (i / segs) * Math.PI * 0.76;
      pts.push(new THREE.Vector3(Math.cos(a) * (R - 0.08), 0.92, Math.sin(a) * (R - 0.08)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.026, 6, false);
  }, [R]);

  const canopyRig = useMemo(() => {
    const spokeAngles = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);
    const cableGeos = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(a) * (canopyR - 0.12), canopyY + 0.04, Math.sin(a) * (canopyR - 0.12));
      const p1 = new THREE.Vector3(0.1, canopyY + 0.85, 0.85);
      return new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 2, 0.009, 4, false);
    });
    return { spokeAngles, cableGeos };
  }, [canopyR, canopyY]);

  // 12 Delicate Glowing Floating Cloud Pendants tucked HIGH beneath clear circular canopy (zero stage obstruction!)
  const clouds = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; scale: number }> = [];
    for (let i = 0; i < 12; i++) {
      const ang = i * 2.39996;
      const rad = 1.2 + (i % 4) * 0.88;
      const y = canopyY - 0.42 - (i % 3) * 0.16;
      arr.push({
        pos: [Math.cos(ang) * rad, y, Math.sin(ang) * rad],
        scale: 0.68 + (i % 3) * 0.16,
      });
    }
    return arr;
  }, [canopyY]);

  // 3 L-Acoustics wedge floor monitors along front apron
  const monitors = useMemo(() => {
    return [
      { pos: [-2.15, -0.16, 3.65] as [number, number, number], rotY: 0.35, clone: monitorScene.clone(true) },
      { pos: [0.0, -0.16, 3.85] as [number, number, number], rotY: 0.0, clone: monitorScene.clone(true) },
      { pos: [2.25, -0.16, 3.55] as [number, number, number], rotY: -0.38, clone: monitorScene.clone(true) },
    ];
  }, [monitorScene]);

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.42, metalness: 0.8 }),
    []
  );

  return (
    <group name="CurvedStageV31" position={[S.x, S.y, S.z]}>
      {/* === CIRCULAR UPPER WOODEN STAGE DECK + DUAL WARM LED RIMS (Photos 2619, 2620) === */}
      <mesh position={[0, -0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R, R + 0.1, 0.32, 48]} />
        <meshStandardMaterial
          map={textures.woodMap}
          normalMap={textures.woodNormal}
          roughnessMap={textures.woodRoughness}
          roughness={0.48}
          color={isDay ? '#CFA06E' : '#BA8F69'}
        />
      </mesh>
      {/* Top & bottom glowing warm golden LED rings on circular stage riser */}
      <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.03, 0.025, 6, 64]} />
        <meshStandardMaterial
          color="#FFE3A4"
          emissive="#FFB740"
          emissiveIntensity={cfg.ledStripIntensity}
          toneMapped={isDay}
        />
      </mesh>
      <mesh position={[0, -0.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 0.11, 0.022, 6, 64]} />
        <meshStandardMaterial
          color="#FFE3A4"
          emissive="#FFB740"
          emissiveIntensity={cfg.ledStripIntensity * 0.9}
          toneMapped={isDay}
        />
      </mesh>

      {/* Projected Emerald-Gold Concert Bokeh Gobo Wash on Stage Wood Floor (Night/Sunset!) */}
      {!isDay && (
        <mesh position={[0, 0.012, 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[R - 0.25, 44]} />
          <meshBasicMaterial
            map={goboTexture}
            transparent
            opacity={lightingMood === 'night' ? 0.88 : 0.4}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Lower wooden front apron deck */}
      <mesh position={[0, -0.32, 1.35]} receiveShadow>
        <cylinderGeometry args={[R + 0.85, R + 0.9, 0.28, 44]} />
        <meshStandardMaterial
          map={textures.woodMap}
          roughnessMap={textures.woodRoughness}
          color="#AE8156"
          roughness={0.56}
        />
      </mesh>

      {/* Fluted warm timber cliff foundation underneath cantilevered stage (exact from photo 2620!) */}
      <mesh position={[0, -2.4, -0.5]} receiveShadow>
        <cylinderGeometry args={[R + 0.65, R + 0.9, 4.2, 32]} />
        <meshStandardMaterial map={textures.woodMap} color="#5B3F28" roughness={0.82} />
      </mesh>

      {/* === 5 SIGNATURE SINUOUS GOLDEN S-WAVE FRONT STEPS === */}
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

      {/* === DELICATE FRONT FERNS + SPARKLING DANDELION STARBURST LED REEDS (Photos 2619, 2639!) === */}
      {Array.from({ length: 11 }).map((_, i) => {
        const x = -2.1 + i * 0.42;
        const z = Math.sqrt(Math.max(1, R * R - x * x)) + 0.16;
        const reedH = 0.56 + (i % 3) * 0.1;
        return (
          <group key={i} position={[x, -0.17, z]}>
            {/* Neat compact white ceramic pot */}
            <mesh position={[0, 0.1, 0]}>
              <cylinderGeometry args={[0.095, 0.072, 0.2, 10]} />
              <meshStandardMaterial color="#E6E4DE" roughness={0.55} />
            </mesh>
            {/* Feathery alpha-masked fern tuft (NO plastic tennis ball!) */}
            <mesh position={[0, 0.26, 0]} rotation={[0, i * 0.7, 0]}>
              <planeGeometry args={[0.42, 0.34]} />
              <meshStandardMaterial
                map={textures.pineFoliageMap}
                color="#5CA84F"
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0, 0.26, 0]} rotation={[0, i * 0.7 + Math.PI / 2, 0]}>
              <planeGeometry args={[0.42, 0.34]} />
              <meshStandardMaterial
                map={textures.pineFoliageMap}
                color="#4E9643"
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.85}
              />
            </mesh>
            {/* Ultra-fine dandelion fiber-optic stalk + sparkling starburst LED tip */}
            <mesh position={[0, reedH * 0.5 + 0.12, 0]}>
              <cylinderGeometry args={[0.004, 0.005, reedH, 4]} />
              <meshBasicMaterial color="#CBD5E1" transparent opacity={0.65} />
            </mesh>
            <group position={[0, reedH + 0.12, 0]}>
              <mesh>
                <octahedronGeometry args={[0.055, 1]} />
                <meshStandardMaterial
                  color="#FFFDF5"
                  emissive={isDay ? '#000000' : '#FFE8A3'}
                  emissiveIntensity={isDay ? 0 : 2.8}
                  toneMapped={isDay}
                  wireframe={!isDay}
                />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.025, 6, 6]} />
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

      {/* === 2 ICONIC WHITE TIMBER VINTAGE LAMP POSTS FLANKING THE WAVY STEPS (Photos 2620, 2739!) === */}
      <VintageWhiteLampPost position={[-4.55, -0.82, 3.65]} rotY={0.45} isDay={isDay} />
      <VintageWhiteLampPost position={[4.85, -0.82, 4.15]} rotY={-2.55} isDay={isDay} />

      {/* === ULTRA-CLEAR HIGH CIRCULAR GLASS STAGE CANOPY (y = 6.20m — ZERO SIGHTLINE OBSTRUCTION!) === */}
      <group name="CircularGlassCanopy">
        {/* Crystal-clear glass disc (opacity 0.11 so sky, lights & stage are 100% transparent!) */}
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
        {/* Slim dark structural rim */}
        <mesh position={[0, canopyY, 0]} rotation={[Math.PI / 2, 0, 0]} material={steelMat}>
          <torusGeometry args={[canopyR, 0.05, 8, 64]} />
        </mesh>
        {/* Brilliant Warm Golden Perimeter LED Ring */}
        <mesh position={[0, canopyY - 0.025, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[canopyR + 0.04, 0.036, 8, 64]} />
          <meshStandardMaterial
            color="#FFF5CF"
            emissive="#FFC456"
            emissiveIntensity={isDay ? 0 : 3.2}
            toneMapped={isDay}
          />
        </mesh>
        {/* Slim Radial Spokes */}
        {canopyRig.spokeAngles.map((a, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(a) * (canopyR * 0.5), canopyY - 0.02, Math.sin(a) * (canopyR * 0.5)]}
            rotation={[0, -a, 0]}
            material={steelMat}
          >
            <boxGeometry args={[canopyR, 0.04, 0.038]} />
          </mesh>
        ))}
        <mesh position={[0, canopyY - 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={steelMat}>
          <torusGeometry args={[canopyR * 0.54, 0.032, 6, 40]} />
        </mesh>
        {canopyRig.cableGeos.map((geo, idx) => (
          <mesh key={idx} geometry={geo}>
            <meshBasicMaterial color="#94A3B8" transparent opacity={0.6} />
          </mesh>
        ))}

        {/* 12 Delicate High Cloud Pendants + Central Sparkling Mirror Disco Ball */}
        {clouds.map((c, idx) => (
          <HangingCloudLamp key={idx} position={c.pos} scale={c.scale} isDay={isDay} />
        ))}
        <mesh position={[0.9, canopyY - 0.65, 0.2]}>
          <icosahedronGeometry args={[0.18, 2]} />
          <meshStandardMaterial
            color="#F8FAFC"
            roughness={0.08}
            metalness={0.95}
            emissive={isDay ? '#000000' : '#93C5FD'}
            emissiveIntensity={isDay ? 0 : 0.8}
          />
        </mesh>

        {/* Sleek Compact Suspended L-Acoustics Line-Arrays tucked HIGH at outer edges (ZERO view block!) */}
        {[
          [-4.05, canopyY - 0.88, 1.25, 0.28],
          [4.05, canopyY - 0.88, 1.25, -0.28],
        ].map(([sx, sy, sz, ry], idx) => (
          <group key={idx} position={[sx, sy, sz]} rotation={[0.16, ry, 0]}>
            {[0, 0.22, 0.44].map((dy, k) => (
              <mesh key={k} position={[0, dy - 0.22, k * 0.03]} castShadow>
                <boxGeometry args={[0.52, 0.19, 0.36]} />
                <meshStandardMaterial color="#12151C" roughness={0.5} metalness={0.4} />
              </mesh>
            ))}
            <mesh position={[0, 0.52, 0]} material={steelMat}>
              <cylinderGeometry args={[0.018, 0.018, 0.45, 6]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* === OPEN-AIR CLIFFSIDE BACKDROP (NO SOLID BOX WALL — PURE TAM ĐẢO TWILIGHT VALLEY BEHIND!) === */}
      <group name="OpenValleyBackdrop">
        {/* Curved Glowing Warm-LED Rear Cliff Safety Bar (exact from photos 2619 & 2620!) */}
        <mesh geometry={rearLedRailGeo}>
          <meshStandardMaterial
            color="#FFF4D4"
            emissive="#FFCB6B"
            emissiveIntensity={isDay ? 0 : 2.2}
            toneMapped={isDay}
          />
        </mesh>

        {/* Floating Golden Channel-Letter "Mơ Màng Show" Sign suspended cleanly over the valley sky! */}
        <group position={[0, 0, -3.55]}>
          {/* Ultra-slim open dark support poles */}
          <mesh position={[-2.6, 1.8, 0]} material={steelMat}>
            <cylinderGeometry args={[0.03, 0.035, 3.6, 6]} />
          </mesh>
          <mesh position={[2.6, 1.8, 0]} material={steelMat}>
            <cylinderGeometry args={[0.03, 0.035, 3.6, 6]} />
          </mesh>
          {/* Floating Neon "Mơ Màng Show" */}
          <mesh position={[0, 2.38, 0.06]}>
            <planeGeometry args={[5.1, 2.1]} />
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

          {/* Jewel-box Concert Par-Can Lights tucked cleanly along upper rear rim */}
          {[-2.4, -1.2, 0, 1.2, 2.4].map((lx, idx) => {
            const col = idx % 3 === 0 ? '#38BDF8' : idx % 3 === 1 ? '#6366F1' : '#E879F9';
            return (
              <group key={idx} position={[lx, 4.15, 0.15]}>
                <mesh>
                  <sphereGeometry args={[0.09, 8, 8]} />
                  <meshStandardMaterial
                    color={col}
                    emissive={col}
                    emissiveIntensity={isDay ? 0.2 : 3.4}
                    toneMapped={isDay}
                  />
                </mesh>
                {/* Delicate translucent volumetric concert haze cone in night mode! */}
                {!isDay && idx % 2 === 0 && (
                  <mesh position={[0, -2.0, 1.25]} rotation={[0.55, 0, 0]}>
                    <coneGeometry args={[1.35, 4.2, 16, 1, true]} />
                    <meshBasicMaterial
                      color={col}
                      transparent
                      opacity={lightingMood === 'night' ? 0.075 : 0.035}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* Lush Pastel Floral Columns & Giant Glowing Peony/Lotus Floor Lamps flanking sign */}
          <StageLotusAccent position={[-2.95, 0.0, 0.45]} rotY={0.35} isDay={isDay} />
          <StageLotusAccent position={[2.95, 0.0, 0.45]} rotY={-0.35} isDay={isDay} />
          {[-2.45, 2.45].map((fx, i) => (
            <group key={i} position={[fx, 1.35, 0.15]}>
              <mesh>
                <planeGeometry args={[1.25, 2.4]} />
                <meshStandardMaterial
                  map={textures.hydrangeaMap}
                  alphaTest={0.32}
                  side={THREE.DoubleSide}
                  roughness={0.8}
                />
              </mesh>
              <mesh rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[1.25, 2.4]} />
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
      <mesh position={[-5.35, 1.75, -1.85]} rotation={[0, 0.48, 0]}>
        <planeGeometry args={[3.1, 1.05]} />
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

      {/* Lush Pastel Pink/Blue Hydrangea Cliff Border along Stage Left Parapet (Photo 2620!) */}
      {[-4.3, -3.55, -2.85, -2.15].map((hx, idx) => (
        <group key={idx} position={[hx, 0.28, 2.35 - idx * 0.45]} rotation={[0, 0.4 + idx * 0.4, 0]}>
          <mesh>
            <planeGeometry args={[1.05, 0.85]} />
            <meshStandardMaterial
              map={textures.hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.82}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.05, 0.85]} />
            <meshStandardMaterial
              map={textures.hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.82}
            />
          </mesh>
        </group>
      ))}

      {/* 3 Real GLB Wedge Monitors + Live Band Instruments */}
      {monitors.map((m, idx) => (
        <primitive key={idx} object={m.clone} position={m.pos} rotation={[0, m.rotY, 0]} scale={0.78} />
      ))}
      <StageBandInstruments />
    </group>
  );
}

useGLTF.preload(assetUrl('models/stage-monitor.glb'));
