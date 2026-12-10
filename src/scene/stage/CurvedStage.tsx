import { useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

/**
 * Helper: Creates an extruded circular-arc curved platform slab
 */
function createArcSlabGeometry(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  thickness: number,
  segments = 36
) {
  const shape = new THREE.Shape();
  const step = (endAngle - startAngle) / segments;
  for (let i = 0; i <= segments; i++) {
    const a = startAngle + i * step;
    const x = Math.cos(a) * outerR;
    const y = -Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startAngle + i * step;
    const x = Math.cos(a) * innerR;
    const y = -Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
    curveSegments: segments,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Botanical Alpha-Masked Hydrangea & Rose Stage Column (replaces blocky balloon spheres!)
 */
function StageFloralColumn({
  position,
  scale = 1,
  hydrangeaMap,
}: {
  position: [number, number, number];
  scale?: number;
  hydrangeaMap: THREE.Texture;
}) {
  const tiers = [
    { y: 0.72, s: 1.02, rotY: 0.1 },
    { y: 1.42, s: 0.88, rotY: 0.85 },
    { y: 2.05, s: 0.72, rotY: 1.55 },
    { y: 2.55, s: 0.54, rotY: 2.2 },
  ];

  return (
    <group position={position} scale={scale}>
      {/* Dark matte pedestal planter pot */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.28, 0.22, 0.48, 12]} />
        <meshStandardMaterial color="#231D18" roughness={0.78} />
      </mesh>
      {/* Internal foliage support core */}
      <mesh position={[0, 1.45, 0]}>
        <cylinderGeometry args={[0.06, 0.16, 2.35, 8]} />
        <meshStandardMaterial color="#1B3C22" roughness={0.92} />
      </mesh>
      {/* Multi-layered crossed alpha-masked hydrangea botanical clusters */}
      {tiers.map((t, idx) => (
        <group key={idx} position={[0, t.y, 0]} rotation={[0, t.rotY, 0]} scale={t.s}>
          <mesh>
            <planeGeometry args={[1.05, 1.05]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.78}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 3, 0]}>
            <planeGeometry args={[1.05, 1.05]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.78}
            />
          </mesh>
          <mesh rotation={[0, (Math.PI * 2) / 3, 0]}>
            <planeGeometry args={[1.05, 1.05]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.34}
              side={THREE.DoubleSide}
              roughness={0.78}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Full Live Acoustic Band Rig: Drum Kit, Stage Keyboard/Piano, Guitars on Stands, Mic & Music Stands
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
    () => new THREE.MeshStandardMaterial({ color: '#6E1E2B', roughness: 0.28, metalness: 0.3 }),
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

  return (
    <group name="StageBandInstruments">
      {/* === ACOUSTIC DRUM KIT (center-back left of tree) === */}
      <group position={[-1.4, 0.0, -1.25]} rotation={[0, 0.35, 0]}>
        {/* Kick drum */}
        <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} material={drumShellMat} castShadow>
          <cylinderGeometry args={[0.34, 0.34, 0.44, 24]} />
        </mesh>
        <mesh position={[0, 0.36, 0.225]} rotation={[Math.PI / 2, 0, 0]} material={drumHeadMat}>
          <cylinderGeometry args={[0.32, 0.32, 0.02, 24]} />
        </mesh>
        {/* Rack toms */}
        <mesh position={[-0.18, 0.78, 0.02]} rotation={[0.32, 0, 0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.14, 0.14, 0.20, 18]} />
        </mesh>
        <mesh position={[0.18, 0.76, 0.02]} rotation={[0.32, 0, -0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.16, 0.16, 0.22, 18]} />
        </mesh>
        {/* Floor tom */}
        <mesh position={[0.52, 0.48, -0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.21, 0.21, 0.42, 18]} />
        </mesh>
        {/* Snare drum + stand */}
        <mesh position={[-0.45, 0.62, -0.16]} material={chromeMat}>
          <cylinderGeometry args={[0.17, 0.17, 0.13, 18]} />
        </mesh>
        <mesh position={[-0.45, 0.31, -0.16]} material={chromeMat}>
          <cylinderGeometry args={[0.015, 0.015, 0.62, 8]} />
        </mesh>
        {/* Brass Cymbals + Stands (Hi-hat, Crash, Ride) */}
        {[
          [-0.72, 0.96, -0.05, 0.18],
          [-0.55, 1.32, 0.18, 0.24],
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
        {/* Drum throne */}
        <mesh position={[0, 0.46, -0.58]} material={darkMat}>
          <cylinderGeometry args={[0.17, 0.17, 0.08, 16]} />
        </mesh>
        <mesh position={[0, 0.23, -0.58]} material={chromeMat}>
          <cylinderGeometry args={[0.018, 0.022, 0.46, 8]} />
        </mesh>
      </group>

      {/* === STAGE PIANO / KEYBOARD ON X-STAND (right wing of stage) === */}
      <group position={[-0.75, 0.0, 2.05]} rotation={[0, 1.15, 0]}>
        {/* Keyboard body */}
        <mesh position={[0, 0.78, 0]} material={darkMat} castShadow>
          <boxGeometry args={[1.38, 0.11, 0.38]} />
        </mesh>
        {/* White & black piano keys strip */}
        <mesh position={[0, 0.84, 0.06]}>
          <boxGeometry args={[1.24, 0.02, 0.16]} />
          <meshStandardMaterial color="#F8F7F2" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.855, 0.01]} material={darkMat}>
          <boxGeometry args={[1.18, 0.018, 0.075]} />
        </mesh>
        {/* X-stand legs */}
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
        {/* Bench */}
        <mesh position={[0, 0.46, 0.48]} material={darkMat}>
          <boxGeometry args={[0.62, 0.08, 0.32]} />
        </mesh>
      </group>

      {/* === SCULPTED FIGURE-8 ACOUSTIC GUITARS ON A-FRAME STANDS === */}
      {[
        { pos: [0.35, 0.0, -2.05] as [number, number, number], rotY: 1.15, col: '#B86A2E' },
        { pos: [0.85, 0.0, -1.65] as [number, number, number], rotY: 0.95, col: '#D49446' },
      ].map((g, idx) => {
        const bodyShape = new THREE.Shape();
        bodyShape.moveTo(0, -0.24);
        bodyShape.bezierCurveTo(0.22, -0.24, 0.23, -0.02, 0.12, 0.04);
        bodyShape.bezierCurveTo(0.18, 0.12, 0.16, 0.24, 0, 0.25);
        bodyShape.bezierCurveTo(-0.16, 0.24, -0.18, 0.12, -0.12, 0.04);
        bodyShape.bezierCurveTo(-0.23, -0.02, -0.22, -0.24, 0, -0.24);
        return (
          <group key={idx} position={g.pos} rotation={[0, g.rotY, 0]}>
            {/* A-frame dark stand */}
            <mesh position={[0, 0.24, -0.09]} rotation={[0.35, 0, 0]} material={darkMat}>
              <boxGeometry args={[0.26, 0.48, 0.02]} />
            </mesh>
            <group position={[0, 0.36, 0.02]} rotation={[-0.18, 0, 0]}>
              {/* Extruded dreadnought spruce body */}
              <mesh position={[0, 0, -0.045]} castShadow>
                <extrudeGeometry
                  args={[
                    bodyShape,
                    { depth: 0.09, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 },
                  ]}
                />
                <meshStandardMaterial color={g.col} roughness={0.34} metalness={0.08} />
              </mesh>
              {/* Dark acoustic rosette soundhole */}
              <mesh position={[0, 0.06, 0.056]}>
                <circleGeometry args={[0.052, 16]} />
                <meshStandardMaterial color="#18100A" roughness={0.9} />
              </mesh>
              {/* Rosewood bridge */}
              <mesh position={[0, -0.08, 0.056]}>
                <boxGeometry args={[0.12, 0.028, 0.014]} />
                <meshStandardMaterial color="#2C180E" roughness={0.6} />
              </mesh>
              {/* Fretboard neck & headstock */}
              <mesh position={[0, 0.46, 0.015]}>
                <boxGeometry args={[0.048, 0.46, 0.024]} />
                <meshStandardMaterial color="#3A2213" roughness={0.48} />
              </mesh>
              <mesh position={[0, 0.72, 0.012]} rotation={[0.14, 0, 0]}>
                <boxGeometry args={[0.072, 0.13, 0.022]} />
                <meshStandardMaterial color="#25160D" roughness={0.45} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* === 4 VOCAL BOOM MICROPHONE STANDS + 2 MUSIC STANDS === */}
      {[
        [1.9, 0.0, 0.45, 0.15],
        [1.5, 0.0, -0.85, -0.2],
        [1.1, 0.0, 1.55, 0.45],
        [0.1, 0.0, -0.05, 0.1],
      ].map(([mx, my, mz, rotY], i) => (
        <group key={i} position={[mx, my, mz]} rotation={[0, rotY, 0]}>
          <mesh position={[0, 0.02, 0]} material={darkMat}>
            <cylinderGeometry args={[0.14, 0.16, 0.04, 12]} />
          </mesh>
          <mesh position={[0, 0.76, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.012, 0.015, 1.48, 8]} />
          </mesh>
          {/* Boom arm */}
          <mesh position={[0.12, 1.48, 0]} rotation={[0, 0, -1.15]} material={chromeMat}>
            <cylinderGeometry args={[0.008, 0.008, 0.46, 6]} />
          </mesh>
          {/* Mic capsule */}
          <mesh position={[0.31, 1.58, 0]} material={chromeMat}>
            <sphereGeometry args={[0.032, 10, 10]} />
          </mesh>
        </group>
      ))}

      {/* 2 Sheet Music Stands */}
      {[
        [1.45, 0.0, 0.95, 0.4],
        [1.15, 0.0, -1.35, -0.35],
      ].map(([x, y, z, rotY], i) => (
        <group key={i} position={[x, y, z]} rotation={[0, rotY, 0]}>
          <mesh position={[0, 0.56, 0]} material={darkMat}>
            <cylinderGeometry args={[0.014, 0.018, 1.12, 8]} />
          </mesh>
          <mesh position={[0, 1.14, 0]} rotation={[-0.45, 0, 0]} material={darkMat}>
            <boxGeometry args={[0.42, 0.28, 0.016]} />
          </mesh>
          <mesh position={[0, 1.15, 0.012]} rotation={[-0.45, 0, 0]}>
            <planeGeometry args={[0.36, 0.22]} />
            <meshStandardMaterial color="#F5EFE2" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Dual Standing L-Acoustics Main PA Speaker Stacks */}
      {[
        [-2.3, 0, -3.55, 0.35],
        [-1.85, 0, 3.65, -0.25],
      ].map(([px, py, pz, ry], i) => (
        <group key={i} position={[px, py, pz]} rotation={[0, ry, 0]}>
          {/* Subwoofer */}
          <mesh position={[0, 0.42, 0]} material={darkMat} castShadow>
            <boxGeometry args={[0.72, 0.84, 0.68]} />
          </mesh>
          {/* Pole */}
          <mesh position={[0, 1.15, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
          </mesh>
          {/* Top line-array cabinet */}
          <mesh position={[0, 1.72, 0]} material={darkMat} castShadow>
            <boxGeometry args={[0.56, 0.72, 0.48]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Curved Wooden Stage ("Sân khấu Mơ Màng Show") with 5 LED-lit curved front steps,
 * glowing calligraphic sign, floral towers, L-Acoustics GLB monitors, lighting truss & band rig.
 */
export function CurvedStage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const { scene: monitorScene } = useGLTF(assetUrl('models/stage-monitor.glb'));

  const signTexture = useStageSignTexture(['Mơ Màng', 'Show'], 1024, 420);
  const cfg = LIGHTING_CONFIGS[lightingMood];

  const S = VENUE_CONFIG.stageCenter;
  const baseR = VENUE_CONFIG.stageRadius;

  // Main curved stage deck (semi-circular forward bulge + rear backstage apron)
  const stageDeckGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const segs = 48;
    const startA = -Math.PI * 0.68;
    const endA = Math.PI * 0.72;
    for (let i = 0; i <= segs; i++) {
      const a = startA + ((endA - startA) * i) / segs;
      const x = Math.cos(a) * baseR;
      const y = -Math.sin(a) * baseR;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.lineTo(-3.9, 3.6);
    shape.lineTo(-3.9, -3.7);
    shape.closePath();

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.025,
      bevelSegments: 2,
      curveSegments: 48,
    });
    g.rotateX(-Math.PI / 2);
    // Normalize UVs so wood planks scale cleanly across the curved deck
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.22, pos.getZ(i) * 0.22);
    }
    uv.needsUpdate = true;
    return g;
  }, [baseR]);

  // 5 concentric curved wooden front steps + warm amber underside LED strips
  const steps = useMemo(() => {
    const arr = [];
    for (let i = 0; i < VENUE_CONFIG.stageSteps; i++) {
      const inner = baseR - 0.12 + i * VENUE_CONFIG.stageStepDepth;
      const outer = inner + VENUE_CONFIG.stageStepDepth + 0.06;
      const yTop = -0.18 - i * VENUE_CONFIG.stageStepHeight;
      arr.push({
        index: i,
        slabGeo: createArcSlabGeometry(inner, outer, -0.95, 1.15, 0.16, 40),
        ledRadius: outer + 0.015,
        yTop,
      });
    }
    return arr;
  }, [baseR]);

  // Curved glowing amber LED strip geometry helper
  const makeLedArc = (r: number) => {
    const pts: THREE.Vector3[] = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const a = -0.94 + ((1.14 - -0.94) * i) / segs;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 42, 0.022, 6, false);
  };

  const stepLedGeos = useMemo(() => steps.map((st) => makeLedArc(st.ledRadius)), [steps]);

  // Clone 5 L-Acoustics wedge floor monitors along the curved front lip
  const monitors = useMemo(() => {
    const angles = [-0.62, -0.25, 0.12, 0.48, 0.82];
    return angles.map((a) => ({
      pos: [Math.cos(a) * (baseR - 0.58), 0.24, Math.sin(a) * (baseR - 0.58)] as [number, number, number],
      rotY: -a - Math.PI / 2,
      clone: monitorScene.clone(true),
    }));
  }, [monitorScene, baseR]);

  return (
    <group name="CurvedStage" position={[S.x, S.y - 0.24, S.z]}>
      {/* Main Warm Wooden Stage Platform */}
      <mesh geometry={stageDeckGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={textures.woodMap}
          normalMap={textures.woodNormal}
          normalScale={new THREE.Vector2(0.7, 0.7)}
          roughnessMap={textures.woodRoughness}
          roughness={0.56}
          metalness={0.04}
          color="#DDA974"
        />
      </mesh>

      {/* Under-stage architectural sub-structure (visible along cliff side) */}
      <mesh position={[-0.6, -1.8, 0]} receiveShadow>
        <cylinderGeometry args={[baseR + 0.6, baseR + 1.2, 3.2, 32]} />
        <meshStandardMaterial color="#1A1C22" roughness={0.88} />
      </mesh>

      {/* 5 Concentric Curved Wooden Steps + Glowing Warm LED Strips */}
      {steps.map((st, idx) => (
        <group key={st.index}>
          <mesh geometry={st.slabGeo} position={[0, st.yTop, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.woodMap}
              normalMap={textures.woodNormal}
              roughnessMap={textures.woodRoughness}
              roughness={0.58}
              color="#CC9662"
            />
          </mesh>
          <mesh geometry={stepLedGeos[idx]} position={[0, st.yTop + 0.14, 0]}>
            <meshStandardMaterial
              color="#FFD584"
              emissive="#FFB340"
              emissiveIntensity={cfg.ledStripIntensity}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Stage Backdrop Wall & Glowing "Mơ Màng Show" Signage */}
      <group position={[-3.35, 0.24, -0.1]} rotation={[0, 0.22, 0]}>
        {/* Dark vertical slatted timber backdrop */}
        <mesh position={[0, 2.25, 0]} receiveShadow>
          <boxGeometry args={[0.26, 4.5, 7.2]} />
          <meshStandardMaterial color="#111622" roughness={0.82} metalness={0.18} />
        </mesh>
        {/* Glowing Backlit Calligraphic Sign Plane */}
        <mesh position={[0.16, 2.55, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[5.4, 2.25]} />
          <meshStandardMaterial
            map={signTexture}
            emissiveMap={signTexture}
            emissive="#FFC668"
            emissiveIntensity={lightingMood === 'day' ? 0.65 : 2.35}
            transparent
            alphaTest={0.04}
            toneMapped={false}
          />
        </mesh>

        {/* Stage Overhead Concert Lighting Truss */}
        <mesh position={[0.45, 4.45, 0]}>
          <boxGeometry args={[0.24, 0.24, 7.6]} />
          <meshStandardMaterial color="#181D26" roughness={0.42} metalness={0.78} />
        </mesh>
        {/* Left & Right Truss Upright Towers */}
        <mesh position={[0.35, 2.22, -3.65]}>
          <boxGeometry args={[0.22, 4.45, 0.22]} />
          <meshStandardMaterial color="#181D26" roughness={0.42} metalness={0.78} />
        </mesh>
        <mesh position={[0.35, 2.22, 3.65]}>
          <boxGeometry args={[0.22, 4.45, 0.22]} />
          <meshStandardMaterial color="#181D26" roughness={0.42} metalness={0.78} />
        </mesh>

        {/* Theatrical Blue / Violet / Magenta Par-Can Wash Fixtures */}
        {[-2.8, -1.8, -0.8, 0.2, 1.2, 2.2, 3.0].map((lz, idx) => {
          const beamColor =
            idx % 3 === 0 ? '#5B7CFF' : idx % 3 === 1 ? '#A855F7' : '#FFAE42';
          return (
            <group key={idx} position={[0.62, 4.25, lz]}>
              <mesh rotation={[0, 0, -0.45]}>
                <cylinderGeometry args={[0.09, 0.12, 0.24, 10]} />
                <meshStandardMaterial color="#12151B" roughness={0.4} metalness={0.7} />
              </mesh>
              <mesh position={[0.1, -0.05, 0]}>
                <sphereGeometry args={[0.085, 8, 8]} />
                <meshStandardMaterial
                  color={beamColor}
                  emissive={beamColor}
                  emissiveIntensity={lightingMood === 'day' ? 0.35 : 3.2}
                  toneMapped={false}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Lush Stage Left & Right Botanical Hydrangea Towers */}
      <StageFloralColumn position={[-2.6, 0.24, 2.85]} scale={1.12} hydrangeaMap={textures.hydrangeaMap} />
      <StageFloralColumn position={[-2.5, 0.24, -2.55]} scale={1.06} hydrangeaMap={textures.hydrangeaMap} />
      <StageFloralColumn position={[-1.4, 0.24, -3.55]} scale={0.86} hydrangeaMap={textures.hydrangeaMap} />

      {/* 5 Real GLB L-Acoustics Wedge Monitors along Curved Stage Lip (sleek authentic scale) */}
      {monitors.map((m, idx) => (
        <primitive key={idx} object={m.clone} position={m.pos} rotation={[0, m.rotY, 0]} scale={0.78} />
      ))}

      {/* Acoustic Drum Kit, Keyboard, Guitars, Microphones, Music Stands & PA Stacks */}
      <group position={[0, 0.24, 0]}>
        <StageBandInstruments />
      </group>
    </group>
  );
}

useGLTF.preload(assetUrl('models/stage-monitor.glb'));
