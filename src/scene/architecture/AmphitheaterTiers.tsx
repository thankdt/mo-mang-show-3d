import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { ALL_SEATS } from '@/data/seatsData';
import {
  createBotanicalShaderMaterial,
  createBotanicalSprayGeometry,
  createCurvedFrondBladeGeometry,
  getPottedFernTexture,
} from '@/scene/materials/foliageShader';
import { useStageSignTexture, useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

const WOOD_NORMAL_SCALE = new THREE.Vector2(1.05, 1.05);
const CONCRETE_NORMAL_SCALE = new THREE.Vector2(0.85, 0.85);
const SLAT_NORMAL_SCALE = new THREE.Vector2(1.15, 1.15);
const SLAT_SOFT_NORMAL_SCALE = new THREE.Vector2(1.0, 1.0);

function GlassBalconyRail({
  start,
  end,
  y,
  height = 0.7,
  ledIntensity = 2.0,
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
      <mesh position={[0, height * 0.5, 0]}>
        <boxGeometry args={[len, height, 0.022]} />
        <meshPhysicalMaterial
          color="#C2DEFF"
          transparent
          opacity={0.14}
          roughness={0.2}
          metalness={0.08}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[len, 0.038, 0.058]} />
        <meshStandardMaterial color="#181C23" roughness={0.42} metalness={0.78} />
      </mesh>
      {/* Crisp Slim Warm-White Fascia LED Tube */}
      <mesh position={[0, 0.014, 0.04]}>
        <boxGeometry args={[len, 0.022, 0.022]} />
        <meshStandardMaterial
          color="#FFF2CC"
          emissive="#FFB946"
          emissiveIntensity={ledIntensity * 0.88}
          toneMapped={isDay}
        />
      </mesh>
    </group>
  );
}

/**
 * Procedural ribbed silk/paper lantern texture (horizontal bamboo ribs + glowing warm incandescent inner bulb core!)
 * Directly reproduces the real glowing turquoise-cyan, amber-orange & cream-white lanterns in Photo 10 (Zero flat MS-Paint circles!).
 */
function createRibbedLanternTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Vertical luminous gradient: warm incandescent bulb core at equator fading gently darker toward poles
  const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0.0, '#7A7A7A');
  vGrad.addColorStop(0.18, '#C8C8C8');
  vGrad.addColorStop(0.5, '#FFFFFF');
  vGrad.addColorStop(0.82, '#C6C6C6');
  vGrad.addColorStop(1.0, '#727272');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical rice-paper fiber grain
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.045)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // 16 fine dark horizontal bamboo wire ribs wrapping around the lantern
  const ribs = 16;
  for (let i = 1; i < ribs; i++) {
    const y = (i / ribs) * 256;
    ctx.fillStyle = 'rgba(28, 22, 18, 0.36)';
    ctx.fillRect(0, y - 1.0, 256, 2.0);
    ctx.fillStyle = 'rgba(255, 250, 238, 0.16)';
    ctx.fillRect(0, y + 1.0, 256, 1.0);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * High-Craft Instanced Canopy of 44 Ribbed Glowing Paper Lanterns in Zone B (5 draw calls total vs ~264!).
 * Renders authentic bamboo ribbing, warm internal bulb falloff, dark wire caps & flowing golden-orange twin silk ribbons (Photo 10!).
 */
function ZoneBPaperLanterns({
  graphicsQuality,
  isDay,
}: {
  graphicsQuality: string;
  isDay: boolean;
}) {
  const lanternTex = useMemo(() => createRibbedLanternTexture(), []);

  const globeGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.165, 20, 16);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const rib = 1.0 + Math.sin(y * 118.0) * 0.024;
      pos.setXYZ(i, x * 0.96 * rib, y * 1.02, z * 0.96 * rib);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  const ribbonGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.028, 0.3, 1, 6);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (0.15 - y) / 0.3;
      pos.setZ(i, Math.sin(t * Math.PI * 1.35) * 0.018);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  useEffect(() => {
    return () => {
      lanternTex.dispose();
      globeGeo.dispose();
      ribbonGeo.dispose();
    };
  }, [lanternTex, globeGeo, ribbonGeo]);

  const lanterns = useMemo(() => {
    // Authentic 3-color Photo 10 palette grouped cleanly for per-color glowing emissive InstancedMeshes!
    const items: Array<{ pos: [number, number, number]; scale: number; groupIdx: 0 | 1 | 2; rotY: number }> = [];
    const zRows = graphicsQuality === 'MOBILE' ? [6.0, 7.3, 8.6] : [5.85, 6.75, 7.65, 8.55];
    const cols = graphicsQuality === 'MOBILE' ? 6 : 11;
    let idx = 0;
    for (let r = 0; r < zRows.length; r++) {
      const z = zRows[r];
      for (let i = 0; i < cols; i++) {
        const stagger = (r % 2) * 0.42;
        const x = -5.8 + (i / (cols - 1)) * 12.2 + stagger * 0.35;
        const groupIdx = ((idx + r * 2) % 3) as 0 | 1 | 2; // 0 = Turquoise-Cyan, 1 = Amber-Orange, 2 = Warm Cream-White
        items.push({
          pos: [x, 4.3 + ((idx * 3) % 3) * 0.075, z],
          scale: 0.84 + (idx % 3) * 0.08,
          groupIdx,
          rotY: idx * 0.85,
        });
        idx++;
      }
    }
    return items;
  }, [graphicsQuality]);

  const byColor = useMemo(
    () => [
      lanterns.filter((l) => l.groupIdx === 0),
      lanterns.filter((l) => l.groupIdx === 1),
      lanterns.filter((l) => l.groupIdx === 2),
    ],
    [lanterns]
  );

  const globeCyanRef = useRef<THREE.InstancedMesh>(null);
  const globeAmberRef = useRef<THREE.InstancedMesh>(null);
  const globeWhiteRef = useRef<THREE.InstancedMesh>(null);
  const topCapRef = useRef<THREE.InstancedMesh>(null);
  const botCapRef = useRef<THREE.InstancedMesh>(null);
  const cordRef = useRef<THREE.InstancedMesh>(null);
  const ribbonARef = useRef<THREE.InstancedMesh>(null);
  const ribbonBRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const globeRefs = [globeCyanRef.current, globeAmberRef.current, globeWhiteRef.current];
    byColor.forEach((groupList, gIdx) => {
      const mesh = globeRefs[gIdx];
      if (!mesh) return;
      groupList.forEach((l, i) => {
        dummy.position.set(l.pos[0], l.pos[1], l.pos[2]);
        dummy.rotation.set(0, l.rotY, 0);
        dummy.scale.setScalar(l.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });

    lanterns.forEach((l, i) => {
      const [x, y, z] = l.pos;
      const s = l.scale;

      if (topCapRef.current) {
        dummy.position.set(x, y + 0.165 * s, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        topCapRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (botCapRef.current) {
        dummy.position.set(x, y - 0.165 * s, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        botCapRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (cordRef.current) {
        dummy.position.set(x, y + 0.29 * s, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        cordRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (ribbonARef.current) {
        dummy.position.set(x - 0.01 * s, y - 0.31 * s, z);
        dummy.rotation.set(0, l.rotY, -0.05);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        ribbonARef.current.setMatrixAt(i, dummy.matrix);
      }
      if (ribbonBRef.current) {
        dummy.position.set(x + 0.012 * s, y - 0.29 * s, z);
        dummy.rotation.set(0, l.rotY + 0.9, 0.07);
        dummy.scale.set(s * 0.88, s * 0.88, s);
        dummy.updateMatrix();
        ribbonBRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    [topCapRef, botCapRef, cordRef, ribbonARef, ribbonBRef].forEach((r) => {
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
    });
  }, [lanterns, byColor]);

  const count = lanterns.length;
  return (
    <group name="ZoneBPaperLanternsInstanced">
      {/* 1. Glowing Ribbed Turquoise-Cyan Lanterns (Photo 10!) */}
      <instancedMesh ref={globeCyanRef} args={[globeGeo, undefined, byColor[0].length]} frustumCulled={false}>
        <meshStandardMaterial
          map={lanternTex}
          emissiveMap={lanternTex}
          color="#3BC8E8"
          emissive={isDay ? '#000000' : '#1BBBE0'}
          emissiveIntensity={isDay ? 0 : 0.92}
          roughness={0.84}
          metalness={0.0}
          toneMapped
        />
      </instancedMesh>
      {/* 2. Glowing Ribbed Amber-Orange Lanterns (Photo 10!) */}
      <instancedMesh ref={globeAmberRef} args={[globeGeo, undefined, byColor[1].length]} frustumCulled={false}>
        <meshStandardMaterial
          map={lanternTex}
          emissiveMap={lanternTex}
          color="#FF9624"
          emissive={isDay ? '#000000' : '#F4760A'}
          emissiveIntensity={isDay ? 0 : 0.98}
          roughness={0.84}
          metalness={0.0}
          toneMapped
        />
      </instancedMesh>
      {/* 3. Glowing Ribbed Warm Cream-White Lanterns (Photo 10!) */}
      <instancedMesh ref={globeWhiteRef} args={[globeGeo, undefined, byColor[2].length]} frustumCulled={false}>
        <meshStandardMaterial
          map={lanternTex}
          emissiveMap={lanternTex}
          color="#FFF4DF"
          emissive={isDay ? '#000000' : '#FFE0A4'}
          emissiveIntensity={isDay ? 0 : 0.86}
          roughness={0.84}
          metalness={0.0}
          toneMapped
        />
      </instancedMesh>
      <instancedMesh ref={topCapRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <cylinderGeometry args={[0.048, 0.056, 0.02, 10]} />
        <meshStandardMaterial color="#1D1712" roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={botCapRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <cylinderGeometry args={[0.044, 0.04, 0.018, 10]} />
        <meshStandardMaterial color="#1D1712" roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={cordRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <cylinderGeometry args={[0.003, 0.003, 0.26, 4]} />
        <meshBasicMaterial color="#181B20" />
      </instancedMesh>
      <instancedMesh ref={ribbonARef} args={[ribbonGeo, undefined, count]} frustumCulled={false}>
        <meshStandardMaterial
          color="#E8861A"
          emissive={isDay ? '#000000' : '#B44D08'}
          emissiveIntensity={isDay ? 0 : 0.34}
          roughness={0.68}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh ref={ribbonBRef} args={[ribbonGeo, undefined, count]} frustumCulled={false}>
        <meshStandardMaterial
          color="#F59E22"
          emissive={isDay ? '#000000' : '#B8540A'}
          emissiveIntensity={isDay ? 0 : 0.32}
          roughness={0.68}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
    </group>
  );
}

/**
 * Merges an array of BufferGeometries (position + normal) into one unified non-indexed BufferGeometry
 * and disposes the temporary input geometries so GPU memory stays pristine.
 */
function mergeSimpleGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    if (!g.attributes.normal) g.computeVertexNormals();
    positions.set(g.attributes.position.array as Float32Array, offset * 3);
    normals.set(g.attributes.normal.array as Float32Array, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }
  geometries.forEach((g) => g.dispose());
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Builds one sculpted soft cotton/snow-cloud icicle valance cluster (Photos 2–11!).
 * Local origin sits at the fascia beam underside; puffy rounded lobes droop softly downward (-Y)
 * and slightly forward (+Z) so warm fairy lights graze the matte ivory wool folds organically.
 */
function createSnowValanceClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Delicate, smooth high-segment cotton-snow valance (scaled down 50% so ZERO chunky faceted blobs!)
  const specs: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [
    { pos: [0, -0.028, 0.032], scale: [0.22, 0.052, 0.052] },
    { pos: [-0.125, -0.085, 0.038], scale: [0.056, 0.072, 0.048] },
    { pos: [-0.036, -0.112, 0.042], scale: [0.062, 0.094, 0.052] },
    { pos: [0.056, -0.092, 0.038], scale: [0.056, 0.078, 0.048] },
    { pos: [0.138, -0.072, 0.034], scale: [0.05, 0.06, 0.044] },
  ];
  for (const s of specs) {
    const g = new THREE.SphereGeometry(1, 16, 12);
    g.scale(s.scale[0], s.scale[1], s.scale[2]);
    g.translate(s.pos[0], s.pos[1], s.pos[2]);
    parts.push(g);
  }
  const merged = mergeSimpleGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds a chunky, textured 3D evergreen pine garland bough tuft for instancing along fascia beams.
 */
function createGarlandPineTuftGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.14, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const spike = 0.84 + 0.28 * Math.abs(Math.sin(x * 31.0 + y * 23.0 + z * 27.0));
    pos.setXYZ(i, x * 1.55 * spike, y * 0.92 * spike, z * 0.88 * spike);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Procedural festive red-and-white peppermint lollipop swirl disc leaning beside the Mơ Màng Coffee
 * Christmas tree (exact signature festive detail in real-life Photos 3 & 10!).
 */
function createPeppermintSwirlTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  const rad = 114;

  // Clip to crisp circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.clip();

  // Warm ivory candy base
  ctx.fillStyle = '#EFE9DD';
  ctx.fillRect(0, 0, 256, 256);

  // 6 sweeping curved crimson peppermint spiral wedges
  const spokes = 6;
  for (let s = 0; s < spokes; s++) {
    const baseAngle = (s / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let step = 0; step <= 28; step++) {
      const r = (step / 28) * rad * 1.06;
      const a = baseAngle + (r / rad) * 2.15;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    for (let step = 28; step >= 0; step--) {
      const r = (step / 28) * rad * 1.06;
      const a = baseAngle + (Math.PI / spokes) * 0.96 + (r / rad) * 2.15;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#A81C2E';
    ctx.fill();
  }

  // Subtle vintage edge shading so it reads like real matte printed wood/foam craft, never neon
  const shade = ctx.createRadialGradient(cx, cy, rad * 0.4, cx, cy, rad);
  shade.addColorStop(0, 'rgba(255, 250, 240, 0.08)');
  shade.addColorStop(0.82, 'rgba(0, 0, 0, 0.05)');
  shade.addColorStop(1, 'rgba(28, 12, 10, 0.32)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);
  ctx.restore();

  // Thin warm cream rim
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 2, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#E6DEC9';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Instanced Modular Snow-Valance + 3D Evergreen Pine Garland + Crimson/Gold Ornaments + Micro-Fairies
 * dressing ALL signature amphitheater fascia beams (Zone D, Zone E0, Left Bar/A4–A5 eave, E7–E12, B7–B12)
 * in just 5 draw calls total! Matches Photos 1–11 with soft matte ivory cotton puffs (#E8E6E0, roughness 0.92).
 */
function SnowValanceGarlandTrim({
  graphicsQuality,
  isDay,
}: {
  graphicsQuality: string;
  isDay: boolean;
}) {
  const snowGeo = useMemo(() => createSnowValanceClusterGeometry(), []);
  const pineTuftGeo = useMemo(() => createGarlandPineTuftGeometry(), []);
  const pineGarlandMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        color: '#FFFFFF',
        mode: 'garland',
        isDay,
        windStrength: 0.014,
        sssIntensity: isDay ? 0.24 : 0.38,
        sssColor: '#9AB848',
        doubleSide: false,
      }),
    [isDay]
  );

  useEffect(() => {
    return () => {
      snowGeo.dispose();
      pineTuftGeo.dispose();
      pineGarlandMat.dispose();
    };
  }, [snowGeo, pineTuftGeo, pineGarlandMat]);

  const data = useMemo(() => {
    // Deterministic PRNG for organic spacing & slight handmade tilt
    let seed = 77321;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    const pineTransforms: Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number] }> = [];
    const snowTransforms: Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number] }> = [];
    const redBaubles: Array<{ pos: [number, number, number]; scale: number }> = [];
    const goldBaubles: Array<{ pos: [number, number, number]; scale: number }> = [];
    const microFairies: Array<{ pos: [number, number, number]; scale: number }> = [];

    // Outward normal (nx, nz) determines which side of the beam faces the audience / stage!
    const runs: Array<{
      start: [number, number];
      end: [number, number];
      y: number;
      normal: [number, number];
      snowDensity: number;
      snowScale: number;
    }> = [
      // 1. Zone D front beam (x = 7.93, y = 3.92, z = -13.8..2.2, facing -X toward stage)
      { start: [7.93, -13.8], end: [7.93, 2.2], y: 3.92, normal: [-1, 0], snowDensity: 1.05, snowScale: 0.92 },
      // 2. Zone E0 front beam (x = -9.4..10.0, y = 4.86, z = 5.34, facing -Z toward stage)
      { start: [-9.4, 5.34], end: [10.0, 5.34], y: 4.86, normal: [0, -1], snowDensity: 1.0, snowScale: 0.92 },
      // 3a. Left Bar & A4-A5 B5-B6 front beam (x = -13.1..-6.0, y = 2.88, z = -0.05, facing -Z)
      { start: [-13.1, -0.05], end: [-6.0, -0.05], y: 2.88, normal: [0, -1], snowDensity: 0.65, snowScale: 0.72 },
      // 3b. Left Bar & A4-A5 overhanging timber eave outer edge (delicate high valance — zero camera blockage!)
      { start: [-13.15, -1.62], end: [-5.9, -1.62], y: 2.89, normal: [0, -1], snowDensity: 0.95, snowScale: 0.68 },
      // 4. Left Upper E7–E12 front edge (x = -13.55, y = 5.64, z = 0.0..9.6, facing +X toward stage)
      { start: [-13.55, 0.0], end: [-13.55, 9.6], y: 5.64, normal: [1, 0], snowDensity: 0.92, snowScale: 0.88 },
      // 5. Left Lower B7–B12 front beam accent (x = -13.42, y = 2.74, z = -2.9..6.5, facing +X)
      { start: [-13.42, -2.9], end: [-13.42, 6.5], y: 2.74, normal: [1, 0], snowDensity: 0.55, snowScale: 0.74 },
    ];

    const qualityMul = graphicsQuality === 'MOBILE' ? 0.62 : 1.0;

    for (const run of runs) {
      const dx = run.end[0] - run.start[0];
      const dz = run.end[1] - run.start[1];
      const len = Math.hypot(dx, dz);
      // Compute yaw so local +Z aligns with outward run.normal and local +X runs along the beam!
      const rotY = Math.atan2(run.normal[0], run.normal[1]);
      const [nx, nz] = run.normal;

      // Dense overlapping 3D evergreen pine garland tufts
      const pineSteps = Math.max(8, Math.round((len / 0.3) * qualityMul));
      for (let i = 0; i <= pineSteps; i++) {
        const t = i / pineSteps;
        const px = run.start[0] + dx * t + nx * (0.04 + (rnd() - 0.5) * 0.03);
        const pz = run.start[1] + dz * t + nz * (0.04 + (rnd() - 0.5) * 0.03);
        const py = run.y - 0.04 + (rnd() - 0.5) * 0.045;
        pineTransforms.push({
          pos: [px, py, pz],
          rot: [(rnd() - 0.5) * 0.45, rotY + (rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.35],
          scale: [0.92 + rnd() * 0.35, 0.88 + rnd() * 0.38, 0.88 + rnd() * 0.32],
        });
      }

      // Sculpted soft matte-ivory snow-cloud valance clusters (organic rhythmic grouping like Photos 4, 5, 7, 8!)
      const snowSpacing = 1.28 / run.snowDensity;
      const snowCount = Math.max(4, Math.round((len / snowSpacing) * qualityMul));
      for (let i = 0; i < snowCount; i++) {
        // Leave occasional natural breathing gaps on sparser edges while keeping lush rhythm
        if (run.snowDensity < 0.8 && i % 4 === 2) continue;
        const t = (i + 0.35 + rnd() * 0.3) / snowCount;
        const sx = run.start[0] + dx * t + nx * 0.065;
        const sz = run.start[1] + dz * t + nz * 0.065;
        const sy = run.y - 0.015 + (rnd() - 0.5) * 0.025;
        const sc = run.snowScale * (0.86 + rnd() * 0.32);
        snowTransforms.push({
          pos: [sx, sy, sz],
          rot: [(rnd() - 0.5) * 0.08, rotY + (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.08],
          scale: [sc * (0.94 + rnd() * 0.18), sc * (0.9 + rnd() * 0.25), sc],
        });
      }

      // Festive ruby-crimson & antique gold ornaments tucked inside the pine garland
      const baubleCount = Math.max(4, Math.round((len / 1.15) * qualityMul));
      for (let i = 0; i < baubleCount; i++) {
        const t = (i + 0.5 + (rnd() - 0.5) * 0.4) / baubleCount;
        const bx = run.start[0] + dx * t + nx * (0.11 + rnd() * 0.03);
        const bz = run.start[1] + dz * t + nz * (0.11 + rnd() * 0.03);
        const by = run.y - 0.13 - rnd() * 0.08;
        const sc = 0.044 + rnd() * 0.018;
        if (i % 2 === 0) redBaubles.push({ pos: [bx, by, bz], scale: sc });
        else goldBaubles.push({ pos: [bx, by, bz], scale: sc });
      }

      // Warm braided fairy micro-bulbs nestled along the garland
      const fairyCount = Math.max(10, Math.round((len / 0.48) * qualityMul));
      for (let i = 0; i < fairyCount; i++) {
        const t = (i + 0.2 + rnd() * 0.6) / fairyCount;
        const fx = run.start[0] + dx * t + nx * (0.115 + rnd() * 0.025);
        const fz = run.start[1] + dz * t + nz * (0.115 + rnd() * 0.025);
        const fy = run.y - 0.06 - rnd() * 0.14;
        microFairies.push({ pos: [fx, fy, fz], scale: 0.013 + rnd() * 0.005 });
      }
    }

    return { pineTransforms, snowTransforms, redBaubles, goldBaubles, microFairies };
  }, [graphicsQuality]);

  const pineRef = useRef<THREE.InstancedMesh>(null);
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const redRef = useRef<THREE.InstancedMesh>(null);
  const goldRef = useRef<THREE.InstancedMesh>(null);
  const fairyRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (pineRef.current) {
      const col = new THREE.Color();
      const palette = isDay ? ['#346A32', '#3F7A3A', '#29572A'] : ['#244922', '#2E5C2A', '#1D3E1D'];
      data.pineTransforms.forEach((p, i) => {
        dummy.position.set(...p.pos);
        dummy.rotation.set(...p.rot);
        dummy.scale.set(...p.scale);
        dummy.updateMatrix();
        pineRef.current!.setMatrixAt(i, dummy.matrix);
        col.set(palette[i % palette.length]);
        pineRef.current!.setColorAt(i, col);
      });
      pineRef.current.instanceMatrix.needsUpdate = true;
      if (pineRef.current.instanceColor) pineRef.current.instanceColor.needsUpdate = true;
    }

    if (snowRef.current) {
      data.snowTransforms.forEach((s, i) => {
        dummy.position.set(...s.pos);
        dummy.rotation.set(...s.rot);
        dummy.scale.set(...s.scale);
        dummy.updateMatrix();
        snowRef.current!.setMatrixAt(i, dummy.matrix);
      });
      snowRef.current.instanceMatrix.needsUpdate = true;
    }

    if (redRef.current) {
      data.redBaubles.forEach((b, i) => {
        dummy.position.set(...b.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        redRef.current!.setMatrixAt(i, dummy.matrix);
      });
      redRef.current.instanceMatrix.needsUpdate = true;
    }

    if (goldRef.current) {
      data.goldBaubles.forEach((b, i) => {
        dummy.position.set(...b.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        goldRef.current!.setMatrixAt(i, dummy.matrix);
      });
      goldRef.current.instanceMatrix.needsUpdate = true;
    }

    if (fairyRef.current) {
      data.microFairies.forEach((f, i) => {
        dummy.position.set(...f.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        fairyRef.current!.setMatrixAt(i, dummy.matrix);
      });
      fairyRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [data, isDay]);

  return (
    <group name="SnowValanceGarlandTrim">
      {/* 1. Lush 3D Volumetric Dark Evergreen Pine Garland Rope with Botanical SSS & Wind Shader */}
      <instancedMesh
        ref={pineRef}
        args={[pineTuftGeo, undefined, data.pineTransforms.length]}
        material={pineGarlandMat}
        frustumCulled={false}
      />
      {/* 2. Sculpted Soft Matte-Ivory Snow/Cloud Valance Puffs (#E8E6E0, roughness 0.92 — NEVER neon white!) */}
      <instancedMesh ref={snowRef} args={[snowGeo, undefined, data.snowTransforms.length]} frustumCulled={false}>
        <meshStandardMaterial
          color="#E8E6E0"
          emissive={isDay ? '#000000' : '#4A3822'}
          emissiveIntensity={isDay ? 0 : 0.16}
          roughness={0.92}
          metalness={0.0}
          toneMapped
        />
      </instancedMesh>
      {/* 3. Deep Crimson-Ruby Holiday Ornaments */}
      <instancedMesh ref={redRef} args={[undefined, undefined, data.redBaubles.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial color="#9E1A2A" roughness={0.3} metalness={0.28} />
      </instancedMesh>
      {/* 4. Warm Brushed Antique-Gold Ornaments */}
      <instancedMesh ref={goldRef} args={[undefined, undefined, data.goldBaubles.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial color="#C8922E" roughness={0.34} metalness={0.48} />
      </instancedMesh>
      {/* 5. Delicate Warm Fairy Micro-Lights woven through the Pine Garland */}
      {!isDay && (
        <instancedMesh ref={fairyRef} args={[undefined, undefined, data.microFairies.length]} frustumCulled={false}>
          <sphereGeometry args={[1, 6, 6]} />
          <meshStandardMaterial
            color="#FFF5D8"
            emissive="#FFB946"
            emissiveIntensity={1.95}
            toneMapped={false}
          />
        </instancedMesh>
      )}
    </group>
  );
}

/**
 * Custom Stepped Architectural Cheek-Wall Skirt (ExtrudeGeometry with world-scale vertical timber UVs)
 * enclosing exposed triangular/stepped grandstand flanks cleanly so ZERO tiers ever look like floating shelves!
 */
function GrandstandSteppedSkirt({
  polygon,
  thickness = 0.14,
  position,
  rotationY = 0,
  slattedWoodMap,
  slattedWoodNormal,
  slattedWoodRoughness,
  color = '#442D1B',
}: {
  polygon: Array<[number, number]>;
  thickness?: number;
  position: [number, number, number];
  rotationY?: number;
  slattedWoodMap: THREE.Texture;
  slattedWoodNormal: THREE.Texture;
  slattedWoodRoughness: THREE.Texture;
  color?: string;
}) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    polygon.forEach(([px, py], idx) => {
      if (idx === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    });
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    g.translate(0, 0, -thickness * 0.5);
    g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      // Tri-planar non-degenerate UVs on every face so normalMap derivatives NEVER divide by 0 (prevents Metal NaN)!
      const ax = Math.abs(norm.getX(i));
      const ay = Math.abs(norm.getY(i));
      const az = Math.abs(norm.getZ(i));
      if (az >= ax && az >= ay) {
        uv.setXY(i, pos.getX(i) * 0.36, pos.getY(i) * 0.36);
      } else if (ay >= ax && ay >= az) {
        uv.setXY(i, pos.getX(i) * 0.36, pos.getZ(i) * 0.36);
      } else {
        uv.setXY(i, pos.getZ(i) * 0.36, pos.getY(i) * 0.36);
      }
    }
    uv.needsUpdate = true;
    return g;
  }, [polygon, thickness]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo} position={position} rotation={[0, rotationY, 0]} castShadow receiveShadow>
      <meshStandardMaterial
        map={slattedWoodMap}
        normalMap={slattedWoodNormal}
        normalScale={new THREE.Vector2(1.05, 1.05)}
        roughnessMap={slattedWoodRoughness}
        color={color}
        roughness={0.78}
        metalness={0.04}
      />
    </mesh>
  );
}

/**
 * Iconic Warm Terracotta / Rust-Orange Pleated Retractable Canvas Awning Canopy with FULL
 * grounded dark-steel perimeter support posts, raked rafters & sightline-safe diagonal corner braces
 * (Zero floating awnings! Used over both Zone D3–D10 and Left Upper E7–E12 — Photos 2, 4, 5, 6, 7, 9!).
 */
function PleatedCanvasAwning({
  position,
  rotationY = 0,
  width,
  length,
  slopeRise,
  pleatCount = 18,
  isDay,
  supportFrame,
}: {
  position: [number, number, number];
  rotationY?: number;
  width: number;
  length: number;
  slopeRise: number;
  pleatCount?: number;
  isDay: boolean;
  supportFrame?: {
    frontX: number;
    rearX: number;
    frontDeckLocalY: number;
    rearDeckLocalY: number;
    frontPostZ: number[];
    rearPostZ: number[];
    midPosts?: Array<{ localX: number; localZ: number; deckLocalY: number }>;
    cantileverBrace?: {
      localZ: number;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    };
    bulbCount?: number;
  };
}) {
  const geo = useMemo(() => {
    const segX = 24;
    const segZ = pleatCount * 6;
    const g = new THREE.PlaneGeometry(width, length, segX, segZ);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const u = (x + width * 0.5) / width; // 0 = front (toward stage), 1 = rear (up hillside)
      const v = (z + length * 0.5) / length;
      const scallop = Math.abs(Math.sin(v * Math.PI * pleatCount)) * -0.11;
      const sagX = Math.sin(u * Math.PI) * -0.04;
      pos.setY(i, u * slopeRise + scallop + sagX);
    }
    g.computeVertexNormals();
    return g;
  }, [width, length, slopeRise, pleatCount]);

  useEffect(() => () => geo.dispose(), [geo]);

  const roofYAt = (lx: number) => ((lx + width * 0.5) / width) * slopeRise + 0.04;
  const slopeAngle = Math.atan2(slopeRise, width);
  const rafterSpan = Math.hypot(width, slopeRise);

  const renderStrut = (
    key: string,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    thickness = 0.065
  ) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const rotZ = Math.atan2(dy, dx);
    return (
      <mesh key={key} position={[(ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5]} rotation={[0, 0, rotZ]}>
        <boxGeometry args={[len, thickness, thickness]} />
        <meshStandardMaterial color="#161A22" roughness={0.44} metalness={0.78} />
      </mesh>
    );
  };

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="PleatedOrangeAwning">
      {/* Warm Backlit Terracotta-Amber Canvas Membrane catching soft cozy under-canopy warmth */}
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial
          color={isDay ? '#C86D3B' : '#B46230'}
          emissive={isDay ? '#000000' : '#6A320E'}
          emissiveIntensity={isDay ? 0 : 0.3}
          roughness={0.9}
          metalness={0.0}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Slim Dark Steel Perimeter & Intermediate Guide Rafters + Soft Warm Under-Rafter LED Accent */}
      {[-length * 0.488, -length * 0.165, length * 0.165, length * 0.488].map((rz, idx) => (
        <group key={`rafter-${idx}`}>
          <mesh
            position={[0, slopeRise * 0.5 + 0.045, rz]}
            rotation={[0, 0, slopeAngle]}
          >
            <boxGeometry args={[rafterSpan, idx === 0 || idx === 3 ? 0.075 : 0.048, idx === 0 || idx === 3 ? 0.075 : 0.048]} />
            <meshStandardMaterial color="#161A22" roughness={0.44} metalness={0.8} />
          </mesh>
          {!isDay && (
            <mesh
              position={[0, slopeRise * 0.5 - 0.01, rz]}
              rotation={[0, 0, slopeAngle]}
            >
              <boxGeometry args={[rafterSpan * 0.94, 0.02, 0.022]} />
              <meshStandardMaterial
                color="#FFF4D6"
                emissive="#FFC45E"
                emissiveIntensity={1.05}
                toneMapped
              />
            </mesh>
          )}
        </group>
      ))}
      {/* Grounded Structural Perimeter Header Beams, Support Columns & Diagonal Corner Braces */}
      {supportFrame && (
        <group name="AwningSteelStructure">
          {/* Front & Rear Longitudinal Steel Header Beams */}
          <mesh position={[supportFrame.frontX, roofYAt(supportFrame.frontX) - 0.02, 0]}>
            <boxGeometry args={[0.09, 0.11, length * 0.99]} />
            <meshStandardMaterial color="#151921" roughness={0.44} metalness={0.8} />
          </mesh>
          <mesh position={[supportFrame.rearX, roofYAt(supportFrame.rearX) - 0.02, 0]}>
            <boxGeometry args={[0.09, 0.11, length * 0.99]} />
            <meshStandardMaterial color="#151921" roughness={0.44} metalness={0.8} />
          </mesh>

          {/* Grounded Front Perimeter Posts (sightline-safe ends only) + Diagonal Corner Knee Braces */}
          {supportFrame.frontPostZ.map((pz, idx) => {
            const topY = roofYAt(supportFrame.frontX) - 0.02;
            const botY = supportFrame.frontDeckLocalY;
            const h = topY - botY;
            return (
              <group key={`front-post-${idx}`}>
                <mesh position={[supportFrame.frontX, botY + h * 0.5, pz]} castShadow>
                  <boxGeometry args={[0.10, h, 0.10]} />
                  <meshStandardMaterial color="#151921" roughness={0.45} metalness={0.8} />
                </mesh>
                <mesh position={[supportFrame.frontX, botY + 0.04, pz]}>
                  <boxGeometry args={[0.20, 0.08, 0.20]} />
                  <meshStandardMaterial color="#12161D" roughness={0.48} metalness={0.82} />
                </mesh>
                {/* Diagonal knee-brace tying front post to raked side rafter */}
                {renderStrut(
                  `front-knee-${idx}`,
                  supportFrame.frontX,
                  topY - 0.95,
                  pz,
                  supportFrame.frontX + 1.05,
                  roofYAt(supportFrame.frontX + 1.05),
                  pz,
                  0.055
                )}
              </group>
            );
          })}

          {/* Grounded Rear Perimeter Posts along back grandstand parapet */}
          {supportFrame.rearPostZ.map((pz, idx) => {
            const topY = roofYAt(supportFrame.rearX) - 0.02;
            const botY = supportFrame.rearDeckLocalY;
            const h = topY - botY;
            return (
              <group key={`rear-post-${idx}`}>
                <mesh position={[supportFrame.rearX, botY + h * 0.5, pz]} castShadow>
                  <boxGeometry args={[0.11, h, 0.11]} />
                  <meshStandardMaterial color="#151921" roughness={0.45} metalness={0.8} />
                </mesh>
                <mesh position={[supportFrame.rearX, botY + 0.04, pz]}>
                  <boxGeometry args={[0.22, 0.08, 0.22]} />
                  <meshStandardMaterial color="#12161D" roughness={0.48} metalness={0.82} />
                </mesh>
                {(idx === 0 || idx === supportFrame.rearPostZ.length - 1) &&
                  renderStrut(
                    `rear-knee-${idx}`,
                    supportFrame.rearX,
                    topY - 0.85,
                    pz,
                    supportFrame.rearX - 0.95,
                    roofYAt(supportFrame.rearX - 0.95),
                    pz,
                    0.055
                  )}
              </group>
            );
          })}

          {/* Optional Mid-Slope Side Columns */}
          {supportFrame.midPosts?.map((mp, idx) => {
            const topY = roofYAt(mp.localX) - 0.02;
            const h = topY - mp.deckLocalY;
            return (
              <group key={`mid-post-${idx}`}>
                <mesh position={[mp.localX, mp.deckLocalY + h * 0.5, mp.localZ]} castShadow>
                  <boxGeometry args={[0.10, h, 0.10]} />
                  <meshStandardMaterial color="#151921" roughness={0.45} metalness={0.8} />
                </mesh>
                <mesh position={[mp.localX, mp.deckLocalY + 0.04, mp.localZ]}>
                  <boxGeometry args={[0.20, 0.08, 0.20]} />
                  <meshStandardMaterial color="#12161D" roughness={0.48} metalness={0.82} />
                </mesh>
              </group>
            );
          })}

          {/* Sightline-Safe Cantilevered Diagonal Truss Strut on open sightline flank */}
          {supportFrame.cantileverBrace &&
            renderStrut(
              'cantilever-brace',
              supportFrame.cantileverBrace.fromX,
              supportFrame.cantileverBrace.fromY,
              supportFrame.cantileverBrace.localZ,
              supportFrame.cantileverBrace.toX,
              supportFrame.cantileverBrace.toY,
              supportFrame.cantileverBrace.localZ,
              0.068
            )}

          {/* Subtle Warm Overhead String Bulbs nestled along Front Awning Header (Photo 4!) */}
          {!isDay &&
            Array.from({ length: supportFrame.bulbCount ?? 9 }).map((_, bIdx, arr) => {
              const bz = -length * 0.44 + (bIdx / Math.max(1, arr.length - 1)) * length * 0.88;
              const by = roofYAt(supportFrame.frontX) - 0.14;
              return (
                <mesh key={`awning-bulb-${bIdx}`} position={[supportFrame.frontX, by, bz]}>
                  <sphereGeometry args={[0.042, 8, 8]} />
                  <meshStandardMaterial
                    color="#FFF6DC"
                    emissive="#FFB948"
                    emissiveIntensity={2.05}
                    toneMapped={false}
                  />
                </mesh>
              );
            })}
        </group>
      )}
    </group>
  );
}

/**
 * V4.1 TRUE-SCALE 1:1 AMPHITHEATER TIERS & DECKS
 * Every single deck riser, promenade width (2.40m), hammock depth (2.35m), row tread (1.05m–1.16m),
 * and elevation matches `seatsData.ts` to the exact centimeter!
 */
export const AmphitheaterTiers = memo(function AmphitheaterTiers() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const { scene: tableScene } = useGLTF(assetUrl('models/drink-table.glb'));
  const { scene: beanbagScene } = useGLTF(assetUrl('models/beanbag-cushion.glb'));
  const coffeeWallTex = useStageSignTexture(
    ['Mơ Màng Coffee', 'Hoàng hôn chưa tàn mà nắng đã hết', 'Em chưa sẵn sàng mà anh đã đi...'],
    960,
    360,
    'coffee-script'
  );

  const beanbagGeo = useMemo<THREE.BufferGeometry | null>(() => {
    let geo: THREE.BufferGeometry | null = null;
    beanbagScene.updateMatrixWorld(true);
    beanbagScene.traverse((child) => {
      if (!geo && (child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        geo = g;
      }
    });
    return geo;
  }, [beanbagScene]);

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

  const peppermintTex = useMemo(() => createPeppermintSwirlTexture(), []);

  useEffect(() => {
    return () => {
      peppermintTex.dispose();
      beanbagGeo?.dispose();
      tableGeo.forEach((g) => g.dispose());
    };
  }, [peppermintTex, beanbagGeo, tableGeo]);

  // Sculpted gently curved front deck + overhanging bullnose lip + recessed warm cove LED for A1–A2 (Photos 4, 5, 11!)
  const a1CurvedFront = useMemo(() => {
    const segs = 36;
    const xStart = -4.87;
    const xEnd = 6.33;
    const zBack = 0.68;
    const frontZ = (t: number) =>
      -0.44 - Math.sin(t * Math.PI) * 0.16 - Math.sin(t * Math.PI * 2.4 + 0.35) * 0.075;

    const buildSlab = (zOffset: number, thickness: number) => {
      const shape = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = xStart + (xEnd - xStart) * t;
        const z = frontZ(t) + zOffset;
        if (i === 0) shape.moveTo(x, -z);
        else shape.lineTo(x, -z);
      }
      shape.lineTo(xEnd, -zBack);
      shape.lineTo(xStart, -zBack);
      shape.closePath();

      const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: segs });
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      const norm = g.attributes.normal;
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        if (Math.abs(norm.getY(i)) > 0.5) {
          uv.setXY(i, pos.getX(i) * 0.34, pos.getZ(i) * 0.34);
        } else {
          uv.setXY(i, (pos.getX(i) + pos.getZ(i) * 0.35) * 0.68, pos.getY(i) * 2.0);
        }
      }
      uv.needsUpdate = true;
      return g;
    };

    const baseGeo = buildSlab(0.0, 0.188);
    const lipGeo = buildSlab(-0.036, 0.032);

    const ledPts: THREE.Vector3[] = [];
    const glowPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = xStart + (xEnd - xStart) * t;
      const z = frontZ(t);
      ledPts.push(new THREE.Vector3(x, 0.184, z - 0.016));
      glowPts.push(new THREE.Vector3(x, 0.0, z - 0.14));
    }
    const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 44, 0.014, 6, false);
    const floorGlowGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(glowPts), 36, 0.11, 5, false);
    floorGlowGeo.scale(1, 0.05, 1);
    floorGlowGeo.translate(0, 0.014, 0);

    return { baseGeo, lipGeo, ledGeo, floorGlowGeo };
  }, []);

  useEffect(() => {
    return () => {
      a1CurvedFront.baseGeo.dispose();
      a1CurvedFront.lipGeo.dispose();
      a1CurvedFront.ledGeo.dispose();
      a1CurvedFront.floorGlowGeo.dispose();
    };
  }, [a1CurvedFront]);

  // Exact stepped cheek-wall polygons enclosing ALL exposed grandstand flanks cleanly (zero floating shelves!)
  const skirtPolygons = useMemo(() => {
    // Zone D (D3–D10, x = 8.06..17.36, yBase = 3.80 -> yTop = 4.05..6.85)
    const zoneD: Array<[number, number]> = [
      [8.04, 3.8],
      [17.42, 3.8],
      [17.42, 6.85],
    ];
    for (let r = 7; r >= 0; r--) {
      const xLeft = 8.65 + r * 1.16 - 0.59;
      const yTop = 4.05 + r * 0.4;
      zoneD.push([xLeft, yTop]);
      if (r > 0) zoneD.push([xLeft, yTop - 0.4]);
    }

    // Zone C (4 tiers, x = 8.07..12.28, yBase = 3.74 -> yTop = 4.10..4.94)
    const zoneC: Array<[number, number]> = [
      [8.04, 3.74],
      [12.32, 3.74],
      [12.32, 4.94],
    ];
    for (let c = 3; c >= 0; c--) {
      const xLeft = 8.6 + c * 1.05 - 0.53;
      const yTop = 4.1 + c * 0.28;
      zoneC.push([xLeft, yTop]);
      if (c > 0) zoneC.push([xLeft, yTop - 0.28]);
    }

    // Zone E0–E5 (6 tiers along +Z, z = 5.37..12.28, yBase = 4.72 -> yTop = 4.95..6.75)
    const zoneE: Array<[number, number]> = [
      [5.35, 4.72],
      [12.55, 4.72],
      [12.55, 6.75],
    ];
    for (let r = 5; r >= 0; r--) {
      const zFront = 5.95 + r * 1.15 - 0.58;
      const yTop = 4.95 + r * 0.36;
      zoneE.push([zFront, yTop]);
      if (r > 0) zoneE.push([zFront, yTop - 0.36]);
    }

    // Zone B7–B12 (ascending toward -X: x = -13.45..-20.1, yBase = 2.63 -> yTop = 2.85..4.05)
    const zoneB7: Array<[number, number]> = [
      [-20.22, 2.63],
      [-13.42, 2.63],
      [-13.42, 2.85],
    ];
    for (let r = 1; r <= 5; r++) {
      const xRight = -14.0 - r * 1.1 + 0.56;
      const yTop = 2.85 + r * 0.24;
      zoneB7.push([xRight, yTop - 0.24]);
      zoneB7.push([xRight, yTop]);
    }
    zoneB7.push([-20.22, 4.05]);

    // Zone E7–E12 (ascending toward -X: x = -13.63..-20.38, yBase = 5.52 -> yTop = 5.75..7.65)
    const zoneE7: Array<[number, number]> = [
      [-20.42, 5.52],
      [-13.6, 5.52],
      [-13.6, 5.75],
    ];
    for (let r = 0; r <= 5; r++) {
      const xRight = -14.2 - r * 1.12 + 0.57;
      const yTop = 5.75 + r * 0.38;
      if (r > 0) zoneE7.push([xRight, yTop - 0.38]);
      zoneE7.push([xRight, yTop]);
    }
    zoneE7.push([-20.42, 7.65]);

    return { zoneD, zoneC, zoneE, zoneB7, zoneE7 };
  }, []);

  // Cozy right-terrace wooden bistro tables outside Mơ Màng Coffee (clear of A7–A9, A1, stage stairs & TicketBooth!)
  const cafeBistroTables = useMemo(
    () => [
      { pos: [5.78, 0.02, -5.12] as [number, number, number], rotY: 0.25 },
      { pos: [6.18, 0.02, -3.55] as [number, number, number], rotY: -0.4 },
      { pos: [7.32, 0.02, -2.45] as [number, number, number], rotY: 0.55 },
      { pos: [7.52, 0.02, -0.82] as [number, number, number], rotY: -0.2 },
    ],
    []
  );

  // Round black pedestal drink tables neatly placed between seat pairs in D3-D10 and E0-E1 (fits cleanly in 1.16m pitch!)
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
        if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) > 1.0) continue;
        const mx = (a.position.x + b.position.x) * 0.5;
        const mz = (a.position.z + b.position.z) * 0.5;
        const fwdX = Math.sin(a.yaw) * 0.34;
        const fwdZ = Math.cos(a.yaw) * 0.34;
        list.push({ x: mx + fwdX, y: a.position.y, z: mz + fwdZ });
      }
    }
    return list;
  }, []);

  const xmasBoughGeo = useMemo(() => createCurvedFrondBladeGeometry(1.0, 0.82, 0.16), []);
  const winFernGeo = useMemo(() => createBotanicalSprayGeometry(0.46, 0.34), []);
  const xmasBoughMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.pineFoliageMap,
        color: isDay ? '#3D7238' : '#2C5626',
        mode: 'upright',
        isDay,
        alphaTest: 0.3,
        windStrength: 0.016,
        sssIntensity: isDay ? 0.24 : 0.38,
        sssColor: '#98B446',
      }),
    [textures.pineFoliageMap, isDay]
  );
  const winFernMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: getPottedFernTexture(),
        color: isDay ? '#568A42' : '#4A7838',
        mode: 'upright',
        isDay,
        alphaTest: 0.28,
        windStrength: 0.022,
        sssIntensity: isDay ? 0.25 : 0.4,
        sssColor: '#9EB848',
      }),
    [isDay]
  );

  useEffect(() => {
    return () => {
      xmasBoughGeo.dispose();
      winFernGeo.dispose();
      xmasBoughMat.dispose();
      winFernMat.dispose();
    };
  }, [xmasBoughGeo, winFernGeo, xmasBoughMat, winFernMat]);

  const tableInstRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const tableShadowRef = useRef<THREE.InstancedMesh>(null);
  const steppingStonesRef = useRef<THREE.InstancedMesh>(null);
  const cafeCordRef = useRef<THREE.InstancedMesh>(null);
  const cafeBulbRef = useRef<THREE.InstancedMesh>(null);
  const xmasBoughRef = useRef<THREE.InstancedMesh>(null);
  const xmasRedBaubleRef = useRef<THREE.InstancedMesh>(null);
  const xmasGoldBaubleRef = useRef<THREE.InstancedMesh>(null);
  const xmasLightRef = useRef<THREE.InstancedMesh>(null);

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
    if (tableShadowRef.current) {
      drinkTablePositions.forEach((p, idx) => {
        dummy.position.set(p.x, p.y + 0.008, p.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(0.72, 0.72, 1);
        dummy.updateMatrix();
        tableShadowRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      tableShadowRef.current.instanceMatrix.needsUpdate = true;
    }

    // 26 Sandstone Stepping Stones (1 draw call instead of 26!)
    if (steppingStonesRef.current) {
      let sIdx = 0;
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        const px = -3.65 + t * 7.8;
        const pz = -5.78 + Math.sin(t * Math.PI * 1.4) * 0.28 + t * 0.48;
        dummy.position.set(px, 0.022, pz);
        dummy.rotation.set(0, -0.1 + t * 0.16, 0);
        dummy.scale.set(0.46, 0.044, 1.18);
        dummy.updateMatrix();
        steppingStonesRef.current.setMatrixAt(sIdx++, dummy.matrix);
      }
      for (let i = 0; i < 16; i++) {
        dummy.position.set(-7.2 + i * 0.96, 0.022, -1.95);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.42, 0.044, 1.32);
        dummy.updateMatrix();
        steppingStonesRef.current.setMatrixAt(sIdx++, dummy.matrix);
      }
      steppingStonesRef.current.instanceMatrix.needsUpdate = true;
    }

    // 12 Café Canopy Edison String Bulbs + Drop Cords (2 draw calls instead of 24!)
    if (cafeCordRef.current && cafeBulbRef.current) {
      for (let i = 0; i < 12; i++) {
        const bx = -5.4 + (i / 11) * 10.1;
        const sag = Math.sin(((i % 3) / 3) * Math.PI) * 0.07;
        const by = 3.16 - sag;
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(bx, by + 0.09, 0.46);
        dummy.updateMatrix();
        cafeCordRef.current.setMatrixAt(i, dummy.matrix);
        dummy.position.set(bx, by, 0.46);
        dummy.updateMatrix();
        cafeBulbRef.current.setMatrixAt(i, dummy.matrix);
      }
      cafeCordRef.current.instanceMatrix.needsUpdate = true;
      cafeBulbRef.current.instanceMatrix.needsUpdate = true;
    }

    // MoMangChristmasPine 54 Curved 3D Botanical Boughs + 24 Baubles + 42 Micro-Lights (4 draw calls total!)
    if (xmasBoughRef.current) {
      for (let i = 0; i < 54; i++) {
        const t = i / 53;
        const y = 0.28 + t * 1.92;
        const tierWave = 1.0 + 0.12 * Math.sin(t * Math.PI * 7.0);
        const w = (1 - t * 0.78) * 1.38 * tierWave;
        const h = (1 - t * 0.58) * 0.72;
        dummy.position.set(0, y, 0);
        dummy.rotation.set(0.36 - t * 0.14, i * 1.38, 0);
        dummy.scale.set(w, h, w);
        dummy.updateMatrix();
        xmasBoughRef.current.setMatrixAt(i, dummy.matrix);
      }
      xmasBoughRef.current.instanceMatrix.needsUpdate = true;
    }
    if (xmasRedBaubleRef.current && xmasGoldBaubleRef.current) {
      let rIdx = 0;
      let gIdx = 0;
      for (let i = 0; i < 24; i++) {
        const t = (i + 0.5) / 24;
        const y = 0.42 + t * 1.72;
        const rad = (1 - t * 0.76) * 0.58;
        const ang = i * 2.15;
        const sc = 0.044 + (i % 3) * 0.008;
        dummy.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        if (i % 2 === 0) xmasRedBaubleRef.current.setMatrixAt(rIdx++, dummy.matrix);
        else xmasGoldBaubleRef.current.setMatrixAt(gIdx++, dummy.matrix);
      }
      xmasRedBaubleRef.current.instanceMatrix.needsUpdate = true;
      xmasGoldBaubleRef.current.instanceMatrix.needsUpdate = true;
    }
    if (xmasLightRef.current && !isDay) {
      const col = new THREE.Color();
      for (let i = 0; i < 42; i++) {
        const t = i / 42;
        const y = 0.34 + t * 1.96;
        const rad = (1 - t * 0.8) * 0.64;
        const ang = i * 2.38;
        dummy.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        xmasLightRef.current.setMatrixAt(i, dummy.matrix);
        col.set(i % 7 === 0 ? '#E11D48' : '#FFD06B');
        xmasLightRef.current.setColorAt(i, col);
      }
      xmasLightRef.current.instanceMatrix.needsUpdate = true;
      if (xmasLightRef.current.instanceColor) xmasLightRef.current.instanceColor.needsUpdate = true;
    }
  }, [drinkTablePositions, tableGeo, isDay]);

  // Center Lưới Võng plush sculpted GLB beanbags in authentic Photo 10 Mustard-Gold & Crimson-Red hues!
  const centerBeanbags = useMemo(() => {
    const colors = ['#C88A1E', '#9C2B3A', '#D19524', '#C4841B', '#8E2A36', '#CF9322', '#A4323E', '#C2851E'];
    return colors.map((col, idx) => ({
      pos: [-3.9 + (idx / (colors.length - 1)) * 9.2, 1.05, 4.12 + (idx % 2 === 0 ? -0.14 : 0.14)] as [
        number,
        number,
        number,
      ],
      rotY: Math.PI + ((idx % 3) - 1) * 0.24,
      col,
    }));
  }, []);

  const woodProps = {
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: WOOD_NORMAL_SCALE,
    roughnessMap: textures.woodRoughness,
    roughness: 0.64,
    metalness: 0.02,
  };

  const concreteProps = {
    map: textures.concreteMap,
    normalMap: textures.concreteNormal,
    normalScale: CONCRETE_NORMAL_SCALE,
    roughnessMap: textures.concreteRoughness,
    roughness: 0.68,
    metalness: 0.02,
  };

  return (
    <group name="AmphitheaterTiersV41">
      {/* ====================================================================
          1. MAIN FRONT PROMENADE (Matte Damp Slate Sub-Floor + Butt-Joined Stage Forecourt + Sandstone Pavers!)
         ==================================================================== */}
      <mesh position={[0.4, -0.15, -2.75]} receiveShadow>
        <boxGeometry args={[38.0, 0.3, 6.2]} />
        <meshStandardMaterial {...concreteProps} color={isDay ? '#767E88' : '#353A44'} roughness={0.72} />
      </mesh>
      {/* Butt-joined front-stage courtyard slate extension (z = -9.50..-5.86 -> ZERO overlap/Z-fighting with main slab!) */}
      <mesh position={[0.35, -0.15, -7.68]} receiveShadow>
        <boxGeometry args={[8.9, 0.3, 3.64]} />
        <meshStandardMaterial {...concreteProps} color={isDay ? '#767E88' : '#353A44'} roughness={0.72} />
      </mesh>
      {/* GPU-Instanced Sandstone Stepping Stones lining the damp mountain-slate courtyard (1 draw call instead of 26!) */}
      <instancedMesh ref={steppingStonesRef} args={[undefined, undefined, 26]} frustumCulled={false} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial {...concreteProps} color={isDay ? '#C5BDB0' : '#9B907E'} roughness={0.58} metalness={0.04} />
      </instancedMesh>

      {/* ====================================================================
          2. CENTER WING (+Z): Curved A1-A2 with Recessed Cove LED (Photos 4, 5, 11!) -> LƯỚI VÕNG -> B1-B4 -> E0-E5
         ==================================================================== */}
      {/* Curved Front A1 Tier 0 + Overhanging Bullnose Lip + Warm Recessed Cove LED */}
      <group name="A1CurvedFrontDeck">
        <mesh geometry={a1CurvedFront.baseGeo} castShadow receiveShadow>
          <meshStandardMaterial {...woodProps} color={isDay ? '#926A48' : '#7E5734'} />
        </mesh>
        <mesh geometry={a1CurvedFront.lipGeo} position={[0, 0.188, 0]} castShadow receiveShadow>
          <meshStandardMaterial {...woodProps} color={isDay ? '#B0845C' : '#9E7147'} />
        </mesh>
        <mesh geometry={a1CurvedFront.ledGeo}>
          <meshStandardMaterial
            color="#FFEBC2"
            emissive="#FFB23E"
            emissiveIntensity={isDay ? 0.12 : cfg.ledStripIntensity * 1.05}
            toneMapped={isDay}
          />
        </mesh>
        {!isDay && (
          <mesh geometry={a1CurvedFront.floorGlowGeo}>
            <meshBasicMaterial color="#FFAF40" transparent opacity={0.13} depthWrite={false} />
          </mesh>
        )}
      </group>
      {[
        { z: 1.2, y: 0.44, x: 0.73, w: 11.2, d: 1.05 },
        { z: 2.25, y: 0.66, x: -0.95, w: 7.8, d: 1.05 },
      ].map((step, i) => (
        <group key={i}>
          <mesh position={[step.x, step.y * 0.5, step.z]} castShadow receiveShadow>
            <boxGeometry args={[step.w, step.y, step.d]} />
            <meshStandardMaterial {...woodProps} color="#966A43" />
          </mesh>
          <mesh position={[step.x, step.y - 0.018, step.z - step.d * 0.5 - 0.008]}>
            <boxGeometry args={[step.w, 0.018, 0.018]} />
            <meshStandardMaterial
              color="#FFE8B6"
              emissive="#FFB23E"
              emissiveIntensity={cfg.ledStripIntensity * 0.9}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}

      {/* CENTER LƯỚI VÕNG DECK (Timber Joists Wrapped in Dark Evergreen Pine Garland + Taut Black Rope Net — Photo 10!) */}
      <group position={[0.7, 1.04, 4.12]}>
        <mesh position={[0, -0.08, -1.16]} castShadow>
          <boxGeometry args={[10.8, 0.16, 0.16]} />
          <meshStandardMaterial color="#15181F" roughness={0.5} metalness={0.62} />
        </mesh>
        <mesh position={[0, -0.08, 1.16]} castShadow>
          <boxGeometry args={[10.8, 0.16, 0.16]} />
          <meshStandardMaterial color="#15181F" roughness={0.5} metalness={0.62} />
        </mesh>
        {[-4.2, -2.1, 0, 2.1, 4.2].map((jx, idx) => (
          <mesh key={idx} position={[jx, -0.04, 0]}>
            <boxGeometry args={[0.16, 0.14, 2.35]} />
            <meshStandardMaterial color="#251B12" roughness={0.78} />
          </mesh>
        ))}
        {/* Subtle Warm LED under-frame glow highlighting the rope net lattice */}
        {!isDay && (
          <mesh position={[0, -0.08, -1.06]}>
            <boxGeometry args={[10.4, 0.018, 0.018]} />
            <meshStandardMaterial
              color="#FFE8B6"
              emissive="#FFB242"
              emissiveIntensity={cfg.ledStripIntensity * 0.7}
              toneMapped={false}
            />
          </mesh>
        )}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[10.6, 2.3]} />
          <meshStandardMaterial
            map={textures.hammockNetMap}
            transparent
            alphaTest={0.22}
            side={THREE.DoubleSide}
            roughness={0.88}
          />
        </mesh>
      </group>
      {beanbagGeo &&
        centerBeanbags.map((bb, idx) => (
          <mesh
            key={idx}
            geometry={beanbagGeo}
            position={bb.pos}
            rotation={[0, bb.rotY, 0]}
            scale={[1.18, 1.06, 1.24]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={bb.col} roughness={0.96} metalness={0.0} />
          </mesh>
        ))}

      {/* B1–B3 GALLERY (Damp Weathered Timber + Dark Corrugated Ceiling + 44 Lanterns + 4 Overhead Moving Heads — Photos 10 & 11!) */}
      {[
        { z: 5.95, y: 1.28 },
        { z: 7.07, y: 1.52 },
        { z: 8.19, y: 1.76 },
      ].map((br, idx) => (
        <mesh key={idx} position={[-0.7, br.y * 0.5, br.z]} receiveShadow>
          <boxGeometry args={[17.8, br.y, 1.12]} />
          <meshStandardMaterial {...woodProps} color="#6D4B30" />
        </mesh>
      ))}
      {/* Corrugated Matte Dark Metal Ceiling Soffit & Structural Steel Beams under Floor 2 (Photos 10 & 11 — Zero Harsh Glare!) */}
      <group position={[0.3, 4.68, 8.85]}>
        <mesh>
          <boxGeometry args={[19.6, 0.06, 7.1]} />
          <meshStandardMaterial color="#14171D" roughness={0.82} metalness={0.28} />
        </mesh>
        {/* Front White-Faced Concert Rigging Beam holding 4 Pro Moving-Head Spotlights aimed at Stage (Photo 10!) */}
        <mesh position={[0, -0.08, -3.55]}>
          <boxGeometry args={[18.8, 0.14, 0.16]} />
          <meshStandardMaterial color="#C8CFD8" roughness={0.55} metalness={0.22} />
        </mesh>
        {[-3.4, -1.65, 1.65, 3.4].map((mx, mIdx) => (
          <group key={mIdx} position={[mx, -0.26, -3.58]} rotation={[0.32, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.24, 0.18, 0.2]} />
              <meshStandardMaterial color="#11141B" roughness={0.48} metalness={0.62} />
            </mesh>
            <mesh position={[0, -0.14, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.09, 0.105, 0.2, 12]} />
              <meshStandardMaterial color="#11141B" roughness={0.45} metalness={0.65} />
            </mesh>
            <mesh position={[0, -0.14, -0.155]}>
              <circleGeometry args={[0.072, 12]} />
              <meshStandardMaterial
                color="#DDF0FF"
                emissive={isDay ? '#000000' : '#8AD0FF'}
                emissiveIntensity={isDay ? 0 : 1.75}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Walkway behind B3 */}
      <mesh position={[0.4, 0.88, 9.52]} receiveShadow>
        <boxGeometry args={[17.6, 1.76, 1.6]} />
        <meshStandardMaterial {...concreteProps} color="#3E434C" />
      </mesh>
      {/* B4 Stepped Wooden Lounge Bench (Solidly Grounded Plinths — Zero Hollow Under-Gap!) */}
      <mesh position={[0.85, 1.04, 10.55]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 2.08, 1.14]} />
        <meshStandardMaterial {...woodProps} color="#7B5535" />
      </mesh>
      <mesh position={[0.85, 1.19, 11.7]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 2.38, 1.16]} />
        <meshStandardMaterial {...woodProps} color="#855D3B" />
      </mesh>
      <mesh position={[0.85, 2.07, 9.98]}>
        <boxGeometry args={[13.2, 0.02, 0.02]} />
        <meshStandardMaterial color="#FFE5B2" emissive="#FFAE3E" emissiveIntensity={cfg.ledStripIntensity * 0.9} toneMapped={isDay} />
      </mesh>
      <mesh position={[0.85, 3.6, 12.58]}>
        <planeGeometry args={[15.0, 2.6]} />
        <meshStandardMaterial map={textures.tropicalMuralMap} roughness={0.86} />
      </mesh>

      {/* Authentic Dual FOH Sound & DMX Lighting Console Desk beside B2 right wing (Photo 11!) */}
      <group position={[6.95, 1.52, 7.1]} rotation={[0, -0.14, 0]}>
        {/* Heavy Black Road Flight-Case Stand */}
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[1.95, 0.84, 0.82]} />
          <meshStandardMaterial color="#12151C" roughness={0.58} metalness={0.45} />
        </mesh>
        {/* Left: Pro Digital Audio Mixing Console (Dark Panel + Glowing Blue/Cyan Touchscreen + Fader LEDs!) */}
        <group position={[-0.48, 0.88, 0.04]} rotation={[-0.18, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.82, 0.1, 0.62]} />
            <meshStandardMaterial color="#181C24" roughness={0.42} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.16, -0.18]} rotation={[-0.55, 0, 0]}>
            <boxGeometry args={[0.42, 0.24, 0.03]} />
            <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={isDay ? 0.3 : 1.55} toneMapped={isDay} />
          </mesh>
          <mesh position={[0, 0.058, 0.12]}>
            <planeGeometry args={[0.68, 0.18]} />
            <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={isDay ? 0.1 : 0.85} />
          </mesh>
        </group>
        {/* Right: White-Top PEARL 1024-Style DMX Lighting Controller (exact detail in Photo 11!) */}
        <group position={[0.48, 0.88, 0.06]} rotation={[-0.16, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.82, 0.09, 0.56]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.38} metalness={0.32} />
          </mesh>
          <mesh position={[0.16, 0.052, -0.06]}>
            <planeGeometry args={[0.26, 0.14]} />
            <meshStandardMaterial color="#3B82F6" emissive="#2563EB" emissiveIntensity={isDay ? 0.2 : 1.4} toneMapped={isDay} />
          </mesh>
        </group>
      </group>

      <ZoneBPaperLanterns graphicsQuality={graphicsQuality} isDay={isDay} />

      {/* === FLOOR 2 OPEN-AIR CENTER GRANDSTAND E0–E5 (1.15m pitch × +0.36m rise + Full Grounded Enclosures!) === */}
      <mesh position={[0.3, 4.83, 9.0]} castShadow receiveShadow>
        <boxGeometry args={[20.0, 0.24, 7.4]} />
        <meshStandardMaterial {...concreteProps} color="#4A4946" />
      </mesh>
      {/* Crisp Dark Steel Front Fascia Edge Beam along E0 */}
      <mesh position={[0.3, 4.82, 5.31]} castShadow>
        <boxGeometry args={[20.1, 0.22, 0.14]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {/* Stepped Slatted-Timber Cheek Walls enclosing BOTH Left & Right Flanks of E0–E5 (Zero Hollow Gaps!) */}
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneE}
        thickness={0.16}
        position={[-9.44, 0, 0]}
        rotationY={-Math.PI / 2}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#412B1A"
      />
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneE}
        thickness={0.16}
        position={[10.04, 0, 0]}
        rotationY={-Math.PI / 2}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#412B1A"
      />
      {/* Full Rear Slatted-Timber Retaining Enclosure Wall behind B4 & E5 descending cleanly to Hillside */}
      <mesh position={[0.3, 3.12, 12.68]} castShadow receiveShadow>
        <boxGeometry args={[20.1, 7.65, 0.22]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          normalScale={new THREE.Vector2(1.05, 1.05)}
          roughnessMap={textures.slattedWoodRoughness}
          color="#3A2618"
          roughness={0.82}
        />
      </mesh>
      <mesh position={[0.3, 6.97, 12.68]}>
        <boxGeometry args={[20.2, 0.08, 0.28]} />
        <meshStandardMaterial color="#151921" roughness={0.45} metalness={0.78} />
      </mesh>
      {/* Lower Side Flank Slatted-Timber Enclosure Walls & Corner Steel Columns grounding B1–B4 & E0–E5 to Terrain */}
      <mesh position={[-9.65, 2.1, 9.0]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 5.4, 7.35]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          roughnessMap={textures.slattedWoodRoughness}
          color="#3E2919"
          roughness={0.8}
        />
      </mesh>
      <mesh position={[9.72, 2.1, 9.0]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 5.4, 7.35]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          roughnessMap={textures.slattedWoodRoughness}
          color="#3E2919"
          roughness={0.8}
        />
      </mesh>
      {[
        [-9.62, 5.45],
        [-9.62, 12.58],
        [9.74, 5.45],
        [9.74, 12.58],
      ].map(([cx, cz], idx) => (
        <mesh key={`e-col-${idx}`} position={[cx, 2.1, cz]} castShadow>
          <boxGeometry args={[0.2, 5.6, 0.2]} />
          <meshStandardMaterial color="#151921" roughness={0.45} metalness={0.78} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4, 5].map((rIdx) => {
        const z = 5.95 + rIdx * 1.15;
        const y = 4.95 + rIdx * 0.36;
        return (
          <group key={rIdx}>
            <mesh position={[0.3, y - 0.18, z]} castShadow receiveShadow>
              <boxGeometry args={[19.4, 0.36, 1.16]} />
              <meshStandardMaterial {...woodProps} color="#A6784B" />
            </mesh>
            {/* Dark shadowed riser kickplate crease for crisp architectural step separation */}
            <mesh position={[0.3, y - 0.18, z - 0.585]}>
              <boxGeometry args={[19.4, 0.30, 0.015]} />
              <meshStandardMaterial color="#2A1C11" roughness={0.92} />
            </mesh>
            <mesh position={[0.3, y - 0.02, z - 0.59]}>
              <boxGeometry args={[19.4, 0.025, 0.025]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFB244"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[-9.4, 5.36]}
        end={[10.0, 5.36]}
        y={4.95}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      {/* ICONIC PLEATED TERRACOTTA AWNING OVER CENTER UPPER GRANDSTAND E0–E5 — STRUCTURALLY GROUNDED TO DECK & REAR PARAPET (Zero Floating!) */}
      <PleatedCanvasAwning
        position={[0.3, 8.65, 9.0]}
        rotationY={-Math.PI / 2}
        width={7.8}
        length={19.8}
        slopeRise={2.15}
        pleatCount={22}
        isDay={isDay}
        supportFrame={{
          frontX: -3.62,
          rearX: 3.68,
          frontDeckLocalY: -3.7,
          rearDeckLocalY: -1.68,
          // Front columns strictly on outer East/West flank walls so all 19.4m of E0–E5 sightlines stay 100% open!
          frontPostZ: [-9.72, 9.72],
          rearPostZ: [-9.72, -4.86, 0, 4.86, 9.72],
          midPosts: [
            { localX: 0.0, localZ: -9.72, deckLocalY: -2.8 },
            { localX: 0.0, localZ: 9.72, deckLocalY: -2.8 },
          ],
          bulbCount: 15,
        }}
      />

      {/* ====================================================================
          3. RIGHT WING (+X): Stepped A7-A9 -> Rich Multi-Depth "Mơ Màng Coffee" Alpine Café -> Grounded D3-D10 + Awning!
         ==================================================================== */}
      {/* Exact 3 Stepped Timber Tiers for A7 (0.22m), A8 (0.42m), A9 (0.62m) Grounded into Hillside */}
      {[
        { x: 5.2, y: 0.22, z: -8.9, d: 8.6, col: '#69472C' },
        { x: 6.25, y: 0.42, z: -9.1, d: 9.0, col: '#724E31' },
        { x: 7.32, y: 0.62, z: -9.4, d: 9.6, col: '#7A5536' },
      ].map((tier, idx) => (
        <group key={`right-a-${idx}`}>
          <mesh position={[tier.x, (tier.y - 0.9) * 0.5, tier.z]} castShadow receiveShadow>
            <boxGeometry args={[1.08, tier.y + 0.9, tier.d]} />
            <meshStandardMaterial {...woodProps} color={tier.col} />
          </mesh>
          <mesh position={[tier.x - 0.545, tier.y - 0.018, tier.z]}>
            <boxGeometry args={[0.016, 0.016, tier.d - 0.12]} />
            <meshStandardMaterial
              color="#FFE8B6"
              emissive="#FFB23E"
              emissiveIntensity={cfg.ledStripIntensity * 0.78}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}
      {/* Right Café Terrace Timber Deck Floor seamlessly bridging Promenade to Mơ Màng Coffee & Selfie Mirror */}
      <mesh position={[6.72, -0.06, -3.55]} receiveShadow>
        <boxGeometry args={[3.35, 0.16, 4.4]} />
        <meshStandardMaterial {...woodProps} color={isDay ? '#8A6342' : '#5D3F27'} />
      </mesh>

      {/* RICH MULTI-DEPTH ALPINE "MƠ MÀNG COFFEE" STOREFRONT (Photos 2, 3, 4, 5, 8, 11!) */}
      <group name="MoMangCoffeeFacade" position={[8.35, 0, -6.8]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Recessed Dark Alpine Backing Shell creating genuine architectural bay depth */}
        <mesh position={[-0.35, 1.88, -0.32]} castShadow receiveShadow>
          <boxGeometry args={[11.4, 3.85, 0.16]} />
          <meshStandardMaterial color={isDay ? '#3D2B1F' : '#1E140E'} roughness={0.86} />
        </mesh>

        {/* Lower Vertical Slatted-Timber Wainscot Plinth + Grounded Dark Kickplate Baseboard */}
        <mesh position={[-0.35, 0.56, 0.02]} castShadow receiveShadow>
          <boxGeometry args={[11.2, 1.12, 0.28]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            normalScale={SLAT_NORMAL_SCALE}
            roughnessMap={textures.slattedWoodRoughness}
            color={isDay ? '#926844' : '#6E4A2E'}
            roughness={0.74}
          />
        </mesh>
        <mesh position={[-0.35, 0.08, 0.16]}>
          <boxGeometry args={[11.3, 0.16, 0.06]} />
          <meshStandardMaterial color="#181A20" roughness={0.62} metalness={0.35} />
        </mesh>
        {/* Solid Warm-Walnut Counter / Window Sill Ledge running along the Café Front */}
        <mesh position={[-0.35, 1.14, 0.16]} castShadow receiveShadow>
          <boxGeometry args={[11.3, 0.08, 0.44]} />
          <meshStandardMaterial {...woodProps} color="#8B603C" />
        </mesh>

        {/* 6 Heavy Vertical Dark-Timber Architectural Pilasters dividing the Storefront into Cozy Bays */}
        {[-5.85, -3.55, -1.25, 1.55, 2.85, 4.95].map((px, pIdx) => (
          <group key={`cafe-pilaster-${pIdx}`} position={[px, 0, 0.14]}>
            <mesh position={[0, 1.84, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.18, 3.68, 0.24]} />
              <meshStandardMaterial {...woodProps} color="#342215" roughness={0.72} />
            </mesh>
            {/* Dark steel anchor shoe grounding pilaster to deck */}
            <mesh position={[0, 0.09, 0]}>
              <boxGeometry args={[0.22, 0.18, 0.28]} />
              <meshStandardMaterial color="#171B22" roughness={0.48} metalness={0.76} />
            </mesh>
            {/* Angled Timber Corbel Bracket supporting the Projecting Café Canopy Valance */}
            <mesh position={[0, 3.12, 0.2]} rotation={[0.58, 0, 0]}>
              <boxGeometry args={[0.11, 0.52, 0.12]} />
              <meshStandardMaterial color="#2D1D12" roughness={0.76} />
            </mesh>
          </group>
        ))}

        {/* 2 Deeply Recessed Backlit Alpine Café Window Glazing Bays with Interior Warm Hanging Lamps! */}
        {[
          { cx: -4.7, w: 2.08 },
          { cx: -2.4, w: 2.08 },
        ].map((bay, bIdx) => (
          <group key={`cafe-window-bay-${bIdx}`} position={[bay.cx, 2.24, -0.02]}>
            {/* Deep Warm Backlit Café Interior Backdrop (recessed 0.24m behind frame!) */}
            <mesh position={[0, 0, -0.22]}>
              <planeGeometry args={[bay.w, 2.02]} />
              <meshStandardMaterial
                map={textures.cafeInteriorMap}
                emissiveMap={textures.cafeInteriorMap}
                emissive="#FFAE4A"
                emissiveIntensity={isDay ? 0.34 : 0.72}
                roughness={0.58}
              />
            </mesh>
            {/* Interior Timber Bar Shelf & Subtle Warm Hanging Vintage Pendant Lamps INSIDE the Recessed Window! */}
            <mesh position={[0, -0.35, -0.14]}>
              <boxGeometry args={[bay.w - 0.12, 0.04, 0.18]} />
              <meshStandardMaterial color="#593B23" roughness={0.68} />
            </mesh>
            {[-0.48, 0.48].map((lx, lIdx) => (
              <group key={`inner-lamp-${lIdx}`} position={[lx, 0.42, -0.12]}>
                <mesh position={[0, 0.28, 0]}>
                  <cylinderGeometry args={[0.004, 0.004, 0.56, 4]} />
                  <meshBasicMaterial color="#181A1F" />
                </mesh>
                {/* Brushed dark brass conical lampshade */}
                <mesh position={[0, 0.04, 0]}>
                  <coneGeometry args={[0.11, 0.09, 10, 1, true]} />
                  <meshStandardMaterial color="#261E18" roughness={0.42} metalness={0.65} side={THREE.DoubleSide} />
                </mesh>
                {/* Glowing warm amber incandescent bulb inside café bay */}
                <mesh position={[0, -0.02, 0]}>
                  <sphereGeometry args={[0.046, 8, 8]} />
                  <meshStandardMaterial
                    color="#FFF4D4"
                    emissive={isDay ? '#000000' : '#FFB84D'}
                    emissiveIntensity={isDay ? 0 : 1.95}
                    toneMapped={isDay}
                  />
                </mesh>
              </group>
            ))}
            {/* Semi-Transparent Reflective Window Glazing Pane */}
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[bay.w, 2.02]} />
              <meshPhysicalMaterial
                color={isDay ? '#8CA6B8' : '#3A2A1C'}
                transparent
                opacity={isDay ? 0.34 : 0.24}
                roughness={0.14}
                metalness={0.12}
                depthWrite={false}
              />
            </mesh>
            {/* Dark Alpine Timber Window Frame & Slim Cross Mullions */}
            <mesh position={[0, 1.0, 0.04]}>
              <boxGeometry args={[bay.w + 0.08, 0.08, 0.1]} />
              <meshStandardMaterial color="#221710" roughness={0.64} />
            </mesh>
            <mesh position={[0, -1.0, 0.04]}>
              <boxGeometry args={[bay.w + 0.08, 0.08, 0.1]} />
              <meshStandardMaterial color="#221710" roughness={0.64} />
            </mesh>
            <mesh position={[0, 0.22, 0.04]}>
              <boxGeometry args={[bay.w, 0.045, 0.06]} />
              <meshStandardMaterial color="#221710" roughness={0.64} />
            </mesh>
            <mesh position={[0, 0, 0.04]}>
              <boxGeometry args={[0.045, 2.0, 0.06]} />
              <meshStandardMaterial color="#221710" roughness={0.64} />
            </mesh>
            {/* Rustic Window-Sill Fern Planter Box */}
            <mesh position={[0, -1.02, 0.22]} castShadow>
              <boxGeometry args={[1.45, 0.2, 0.22]} />
              <meshStandardMaterial color="#3A2516" roughness={0.82} />
            </mesh>
            {[-0.44, 0, 0.44].map((fx, fIdx) => (
              <mesh
                key={`win-fern-${fIdx}`}
                position={[fx, -0.96, 0.22]}
                rotation={[0, fIdx * 0.65, 0]}
                geometry={winFernGeo}
                material={winFernMat}
              />
            ))}
          </group>
        ))}

        {/* Feature Dark-Walnut Calligraphy Bay ("Mơ Màng Coffee" + Poetic Lyrics — Photos 4, 6, 7, 11!) */}
        <mesh position={[1.9, 2.24, -0.02]} receiveShadow>
          <boxGeometry args={[6.15, 2.18, 0.16]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            normalScale={SLAT_SOFT_NORMAL_SCALE}
            roughnessMap={textures.slattedWoodRoughness}
            color={isDay ? '#68472D' : '#3D2819'}
            roughness={0.78}
          />
        </mesh>
        {/* Crisp Glowing "Mơ Màng Coffee" Calligraphy + Poetic Lyric Subtitle */}
        <mesh position={[0.15, 2.52, 0.08]}>
          <planeGeometry args={[3.9, 1.35]} />
          <meshStandardMaterial
            map={coffeeWallTex}
            emissiveMap={coffeeWallTex}
            emissive="#FFBE52"
            emissiveIntensity={isDay ? 0.72 : 1.38}
            transparent
            alphaTest={0.05}
            toneMapped
          />
        </mesh>

        {/* Projecting Timber Valance Canopy Beam + Recessed Cove LED + Warm String Bulbs (Photos 3, 4, 5, 7!) */}
        <mesh position={[-0.35, 3.54, 0.22]} castShadow>
          <boxGeometry args={[11.6, 0.44, 0.64]} />
          <meshStandardMaterial {...woodProps} color="#2B1C12" roughness={0.68} />
        </mesh>
        <mesh position={[-0.35, 3.74, 0.26]}>
          <boxGeometry args={[11.68, 0.08, 0.72]} />
          <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.74} />
        </mesh>
        <mesh position={[-0.35, 3.3, 0.48]}>
          <boxGeometry args={[11.2, 0.022, 0.022]} />
          <meshStandardMaterial
            color="#FFF0C4"
            emissive="#FFB444"
            emissiveIntensity={cfg.ledStripIntensity * 0.85}
            toneMapped={isDay}
          />
        </mesh>
        {/* GPU-Instanced Warm Vintage Edison String Bulbs under the Projecting Café Canopy (2 draw calls instead of 24!) */}
        <instancedMesh ref={cafeCordRef} args={[undefined, undefined, 12]} frustumCulled={false}>
          <cylinderGeometry args={[0.004, 0.004, 0.16, 4]} />
          <meshBasicMaterial color="#171A20" />
        </instancedMesh>
        <instancedMesh ref={cafeBulbRef} args={[undefined, undefined, 12]} frustumCulled={false}>
          <sphereGeometry args={[0.036, 8, 8]} />
          <meshStandardMaterial
            color={isDay ? '#EDE4CE' : '#FFF7DF'}
            emissive={isDay ? '#000000' : '#FFC45E'}
            emissiveIntensity={isDay ? 0 : 2.1}
            toneMapped={isDay}
          />
        </instancedMesh>

        {/* Full-Height Champagne-Backlit Standing Selfie Mirror Portal (Photos 4, 6, 7, 11!) */}
        <group position={[3.88, 1.18, 0.14]}>
          {/* Grounded Dark-Timber Mirror Base Plinth */}
          <mesh position={[0, -1.08, 0.06]} castShadow>
            <boxGeometry args={[1.12, 0.12, 0.28]} />
            <meshStandardMaterial color="#211812" roughness={0.62} />
          </mesh>
          {/* Warm Backlit Champagne Wall-Grazing Halo */}
          {!isDay && (
            <mesh position={[0, 0, -0.025]}>
              <planeGeometry args={[1.3, 2.3]} />
              <meshBasicMaterial color="#FFBC5A" transparent opacity={0.18} depthWrite={false} />
            </mesh>
          )}
          <mesh castShadow>
            <boxGeometry args={[1.02, 2.08, 0.07]} />
            <meshStandardMaterial color="#231B15" roughness={0.4} metalness={0.62} />
          </mesh>
          {/* Warm Champagne-Amber Reflective Mirror Surface */}
          <mesh position={[0, 0, 0.04]}>
            <planeGeometry args={[0.88, 1.94]} />
            <meshStandardMaterial
              color={isDay ? '#7E8D9E' : '#463C31'}
              emissive={isDay ? '#000000' : '#583F22'}
              emissiveIntensity={isDay ? 0 : 0.38}
              roughness={0.1}
              metalness={0.88}
            />
          </mesh>
          {/* Recessed Warm-Champagne Perimeter Edge LED Strip */}
          {[
            { p: [0, 0.985, 0.043] as [number, number, number], s: [0.92, 0.018, 0.014] as [number, number, number] },
            { p: [0, -0.985, 0.043] as [number, number, number], s: [0.92, 0.018, 0.014] as [number, number, number] },
            { p: [-0.452, 0, 0.043] as [number, number, number], s: [0.018, 1.98, 0.014] as [number, number, number] },
            { p: [0.452, 0, 0.043] as [number, number, number], s: [0.018, 1.98, 0.014] as [number, number, number] },
          ].map((edge, eIdx) => (
            <mesh key={eIdx} position={edge.p}>
              <boxGeometry args={edge.s} />
              <meshStandardMaterial
                color="#FFF5D8"
                emissive={isDay ? '#000000' : '#FFDA92'}
                emissiveIntensity={isDay ? 0 : 1.2}
                toneMapped
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Lush Multi-Tiered Decorated Alpine Christmas Tree + Signature Peppermint Swirl Prop beside Mơ Màng Coffee (Photos 2, 3, 9, 10!) */}
      <group name="MoMangChristmasPine" position={[6.75, 0.02, -4.35]}>
        {/* Heavy dark woven/timber planter base + central trunk */}
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.21, 0.32, 12]} />
          <meshStandardMaterial color="#251A12" roughness={0.84} />
        </mesh>
        <mesh position={[0, 1.18, 0]}>
          <cylinderGeometry args={[0.032, 0.064, 2.15, 6]} />
          <meshStandardMaterial color="#302116" roughness={0.92} />
        </mesh>
        {/* Slim Recessed Dark-Spruce Core hidden cleanly inside 54 curved 3D botanical pine boughs (ZERO toy cone!) */}
        <mesh position={[0, 1.16, 0]}>
          <coneGeometry args={[0.26, 1.72, 8]} />
          <meshStandardMaterial color={isDay ? '#1A381A' : '#0E1F10'} roughness={0.95} />
        </mesh>
        {/* GPU-Instanced 54 Spiraling Curved 3D Botanical Pine Boughs + 24 Baubles + 42 Micro-Lights */}
        <instancedMesh
          ref={xmasBoughRef}
          args={[xmasBoughGeo, undefined, 54]}
          material={xmasBoughMat}
          frustumCulled={false}
        />
        <instancedMesh ref={xmasRedBaubleRef} args={[undefined, undefined, 12]} frustumCulled={false}>
          <sphereGeometry args={[1, 8, 8]} />
          <meshStandardMaterial color="#A61B2B" roughness={0.28} metalness={0.26} />
        </instancedMesh>
        <instancedMesh ref={xmasGoldBaubleRef} args={[undefined, undefined, 12]} frustumCulled={false}>
          <sphereGeometry args={[1, 8, 8]} />
          <meshStandardMaterial color="#D49A30" roughness={0.28} metalness={0.52} />
        </instancedMesh>
        {!isDay && (
          <instancedMesh ref={xmasLightRef} args={[undefined, undefined, 42]} frustumCulled={false}>
            <sphereGeometry args={[0.016, 6, 6]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#FFD06B" emissiveIntensity={2.15} toneMapped={false} />
          </instancedMesh>
        )}
        {/* Warm Golden Alpine Tree-Topper Star */}
        <mesh position={[0, 2.38, 0]} rotation={[0, 0.4, Math.PI / 4]}>
          <octahedronGeometry args={[0.09, 0]} />
          <meshStandardMaterial
            color="#FFE69A"
            emissive={isDay ? '#000000' : '#FFBF40'}
            emissiveIntensity={isDay ? 0 : 1.75}
            roughness={0.3}
            metalness={0.5}
            toneMapped={isDay}
          />
        </mesh>
        {/* Signature Festive Red-and-White Peppermint Lollipop Swirl Prop tucked at Base (Photos 3 & 10!) */}
        <group position={[-0.46, 0.46, 0.36]} rotation={[0.08, -0.58, 0.12]}>
          {/* Wooden display stick */}
          <mesh position={[0, -0.32, 0]}>
            <cylinderGeometry args={[0.018, 0.02, 0.42, 8]} />
            <meshStandardMaterial color="#EFE7DA" roughness={0.78} />
          </mesh>
          {/* Matte wooden lollipop swirl disc */}
          <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 0.036, 20]} />
            <meshStandardMaterial color="#E6DEC9" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.04, 0.02]}>
            <planeGeometry args={[0.48, 0.48]} />
            <meshStandardMaterial
              map={peppermintTex}
              transparent
              alphaTest={0.35}
              roughness={0.82}
              metalness={0.02}
            />
          </mesh>
          <mesh position={[0, 0.04, -0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.48, 0.48]} />
            <meshStandardMaterial
              map={peppermintTex}
              transparent
              alphaTest={0.35}
              roughness={0.82}
              metalness={0.02}
            />
          </mesh>
          {/* Festive Crimson Ribbon Bow at Swirl Neck */}
          <mesh position={[0, -0.18, 0.02]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.14, 0.045, 0.02]} />
            <meshStandardMaterial color="#B51B2D" roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.18, 0.02]} rotation={[0, 0, -0.35]}>
            <boxGeometry args={[0.14, 0.045, 0.02]} />
            <meshStandardMaterial color="#B51B2D" roughness={0.62} />
          </mesh>
        </group>
      </group>

      {/* 4 Cozy Wooden Bistro Café Tables with Warm Tabletop Candle Lanterns & Stools on the Right Terrace */}
      <group name="MoMangCafeBistroTerrace">
        {cafeBistroTables.map((t, idx) => (
          <group key={`bistro-${idx}`} position={t.pos} rotation={[0, t.rotY, 0]}>
            {/* Cast-iron base + slim steel column */}
            <mesh position={[0, 0.025, 0]} castShadow>
              <cylinderGeometry args={[0.21, 0.23, 0.05, 12]} />
              <meshStandardMaterial color="#181C23" roughness={0.5} metalness={0.72} />
            </mesh>
            <mesh position={[0, 0.37, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.032, 0.68, 8]} />
              <meshStandardMaterial color="#181C23" roughness={0.46} metalness={0.76} />
            </mesh>
            {/* Warm rustic round timber tabletop */}
            <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.33, 0.32, 0.042, 16]} />
              <meshStandardMaterial {...woodProps} color="#845A38" roughness={0.48} />
            </mesh>
            {/* Warm Tabletop Brass-and-Glass Hurricane Candle Lantern */}
            <group position={[0.04, 0.74, 0.02]}>
              <mesh position={[0, 0.015, 0]}>
                <cylinderGeometry args={[0.056, 0.06, 0.03, 10]} />
                <meshStandardMaterial color="#2A2018" roughness={0.45} metalness={0.65} />
              </mesh>
              <mesh position={[0, 0.09, 0]}>
                <cylinderGeometry args={[0.048, 0.048, 0.12, 10, 1, true]} />
                <meshPhysicalMaterial
                  color="#FFF2D6"
                  transparent
                  opacity={0.28}
                  roughness={0.14}
                  depthWrite={false}
                />
              </mesh>
              {/* Warm glowing candle flame core */}
              <mesh position={[0, 0.068, 0]}>
                <cylinderGeometry args={[0.018, 0.02, 0.06, 8]} />
                <meshStandardMaterial color="#F3E7CF" roughness={0.82} />
              </mesh>
              <mesh position={[0, 0.106, 0]}>
                <sphereGeometry args={[0.018, 8, 8]} />
                <meshStandardMaterial
                  color={isDay ? '#EBDAB6' : '#FFF4CC'}
                  emissive={isDay ? '#000000' : '#FFA938'}
                  emissiveIntensity={isDay ? 0 : 2.3}
                  toneMapped={isDay}
                />
              </mesh>
              {!isDay && (
                <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.26, 14]} />
                  <meshBasicMaterial color="#FFB852" transparent opacity={0.18} depthWrite={false} />
                </mesh>
              )}
            </group>
            {/* Warm ceramic coffee cup beside candle */}
            <mesh position={[-0.12, 0.775, -0.08]}>
              <cylinderGeometry args={[0.034, 0.026, 0.072, 10]} />
              <meshStandardMaterial color="#EAE3D5" roughness={0.38} />
            </mesh>
            {/* 2 Tucked-In Cozy Wooden Bistro Stools */}
            {[-0.44, 0.44].map((sx, sIdx) => (
              <group key={`stool-${sIdx}`} position={[sx, 0, sIdx === 0 ? 0.06 : -0.06]}>
                <mesh position={[0, 0.44, 0]} castShadow>
                  <cylinderGeometry args={[0.155, 0.145, 0.036, 12]} />
                  <meshStandardMaterial color="#7C5434" roughness={0.56} />
                </mesh>
                {[
                  [-0.08, -0.08],
                  [0.08, -0.08],
                  [-0.08, 0.08],
                  [0.08, 0.08],
                ].map(([lx, lz], lIdx) => (
                  <mesh key={lIdx} position={[lx, 0.22, lz]}>
                    <cylinderGeometry args={[0.012, 0.014, 0.44, 6]} />
                    <meshStandardMaterial color="#1A1E26" roughness={0.48} metalness={0.74} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        ))}
      </group>

      {/* FLOOR 2–3 RIGHT OPEN-AIR GRANDSTAND D3–D10 (Trimmed cleanly at z = -13.80 so Zone C stays 100% unobstructed!) */}
      <mesh position={[12.75, 3.92, -5.7]} castShadow receiveShadow>
        <boxGeometry args={[9.7, 0.24, 16.2]} />
        <meshStandardMaterial {...woodProps} color="#5B3F28" />
      </mesh>
      {/* D2 Stepped Wooden Riser Deck on South End of Zone D Terrace (so D2 seats sit solidly!) */}
      <mesh position={[9.52, 4.17, 2.02]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 0.26, 1.04]} />
        <meshStandardMaterial {...woodProps} color="#7A5636" />
      </mesh>
      <mesh position={[9.52, 4.29, 1.495]}>
        <boxGeometry args={[2.92, 0.02, 0.02]} />
        <meshStandardMaterial
          color="#FFE5AE"
          emissive="#FFAD3E"
          emissiveIntensity={cfg.ledStripIntensity * 0.85}
          toneMapped={isDay}
        />
      </mesh>
      {/* Crisp Dark Steel Front Perimeter Fascia I-Beam along Zone D (cleanly aligned to z = -13.80!) */}
      <mesh position={[7.92, 3.88, -5.7]} castShadow>
        <boxGeometry args={[0.14, 0.24, 16.25]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {/* Stepped Slatted-Timber Cheek Wall on South (z = +0.52) Flank of D3–D10; North Side Kept Open to Zone C! */}
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneD}
        thickness={0.16}
        position={[0, 0, 0.52]}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#3F2A1A"
      />
      {/* Full Rear Slatted-Timber Retaining Enclosure Wall behind D10 descending cleanly into East Hillside */}
      <mesh position={[17.48, 2.68, -6.4]} castShadow receiveShadow>
        <boxGeometry args={[0.24, 8.65, 17.75]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          normalScale={new THREE.Vector2(1.05, 1.05)}
          roughnessMap={textures.slattedWoodRoughness}
          color="#3A2618"
          roughness={0.82}
        />
      </mesh>
      <mesh position={[17.48, 7.03, -6.4]}>
        <boxGeometry args={[0.3, 0.08, 17.8]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {/* Under-Deck Slatted-Timber Retaining Flanks & Structural Steel Columns Grounding Zone D Deck (z = -13.80..+2.36) */}
      <mesh position={[12.95, 1.05, -13.8]} castShadow receiveShadow>
        <boxGeometry args={[9.2, 5.75, 0.2]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          roughnessMap={textures.slattedWoodRoughness}
          color="#382517"
          roughness={0.82}
        />
      </mesh>
      <mesh position={[12.95, 1.12, 2.36]} castShadow receiveShadow>
        <boxGeometry args={[9.2, 5.55, 0.2]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          roughnessMap={textures.slattedWoodRoughness}
          color="#382517"
          roughness={0.82}
        />
      </mesh>
      {[
        [8.02, -13.78],
        [12.7, -13.78],
        [17.42, -13.78],
        [8.02, 2.28],
        [12.7, 2.28],
        [17.42, 2.28],
      ].map(([cx, cz], idx) => (
        <mesh key={`d-under-col-${idx}`} position={[cx, 1.05, cz]} castShadow>
          <boxGeometry args={[0.2, 5.8, 0.2]} />
          <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((rIdx) => {
        const x = 8.65 + rIdx * 1.16;
        const y = 4.05 + rIdx * 0.4;
        return (
          <group key={rIdx}>
            <mesh position={[x, y - 0.2, -6.65]} castShadow receiveShadow>
              <boxGeometry args={[1.18, 0.4, 14.3]} />
              <meshStandardMaterial {...woodProps} color="#7A5636" />
            </mesh>
            {/* Dark recessed riser shadow strip */}
            <mesh position={[x - 0.595, y - 0.2, -6.65]}>
              <boxGeometry args={[0.015, 0.34, 14.3]} />
              <meshStandardMaterial color="#20150D" roughness={0.94} />
            </mesh>
            <mesh position={[x - 0.6, y - 0.018, -6.65]}>
              <boxGeometry args={[0.018, 0.018, 14.3]} />
              <meshStandardMaterial
                color="#FFE5AE"
                emissive="#FFAD3E"
                emissiveIntensity={cfg.ledStripIntensity * 0.85}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[7.98, -13.8]}
        end={[7.98, 2.5]}
        y={4.02}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      {/* ICONIC PLEATED TERRACOTTA AWNING OVER GRANDSTAND D3–D10 — STRUCTURALLY GROUNDED TO DECK (Zero Hovering!) */}
      <PleatedCanvasAwning
        position={[13.0, 8.65, -7.2]}
        width={10.4}
        length={15.6}
        slopeRise={2.55}
        pleatCount={18}
        isDay={isDay}
        supportFrame={{
          frontX: -5.0,
          rearX: 4.44,
          frontDeckLocalY: -4.63,
          rearDeckLocalY: -1.8,
          // South corner column grounded to deck; North front supported via sightline-safe cantilevered truss so Zone C stays 100% clear!
          frontPostZ: [7.68],
          rearPostZ: [-7.68, -2.55, 2.55, 7.68],
          midPosts: [
            { localX: -0.35, localZ: -7.68, deckLocalY: -3.2 },
            { localX: -0.35, localZ: 7.68, deckLocalY: -3.2 },
          ],
          cantileverBrace: {
            localZ: -7.68,
            fromX: -0.35,
            fromY: -1.25,
            toX: -5.0,
            toY: 0.04,
          },
          bulbCount: 11,
        }}
      />

      {/* OPEN-AIR UPPER TERRACE C (Aligned Side-On to Extended Stage at z = -14.15..-17.93 — 100% Unobstructed Horizontal Sightline!) */}
      <group name="ZoneCGroundedTerrace">
        <mesh position={[10.08, 2.92, -16.05]} castShadow receiveShadow>
          <boxGeometry args={[4.42, 0.24, 4.6]} />
          <meshStandardMaterial {...concreteProps} color="#4A4844" />
        </mesh>
        {/* Dark steel perimeter fascia edge beam & lower north slatted apron skirt */}
        <mesh position={[7.88, 2.9, -16.05]}>
          <boxGeometry args={[0.14, 0.26, 4.65]} />
          <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
        </mesh>
        <mesh position={[10.08, 2.32, -18.28]} castShadow>
          <boxGeometry args={[4.4, 1.1, 0.16]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            roughnessMap={textures.slattedWoodRoughness}
            color="#3D2919"
            roughness={0.82}
          />
        </mesh>
        <mesh position={[12.24, 3.0, -16.05]} castShadow>
          <boxGeometry args={[0.16, 2.35, 4.55]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            roughnessMap={textures.slattedWoodRoughness}
            color="#3B2718"
            roughness={0.82}
          />
        </mesh>
        {/* North-only outer flank skirt (South edge toward stage/D3 kept completely open for unobstructed sightlines!) */}
        <GrandstandSteppedSkirt
          polygon={skirtPolygons.zoneC}
          thickness={0.14}
          position={[0, -0.95, -18.28]}
          slattedWoodMap={textures.slattedWoodMap}
          slattedWoodNormal={textures.slattedWoodNormal}
          slattedWoodRoughness={textures.slattedWoodRoughness}
          color="#422C1B"
        />
        {/* 6 Sturdy Dark Steel Cliff Piers + Diagonal X-Bracing descending cleanly into Steep North Slope */}
        {[
          [8.02, -18.18],
          [12.12, -18.18],
          [8.02, -16.05],
          [12.12, -16.05],
          [8.02, -13.92],
          [12.12, -13.92],
        ].map(([px, pz], idx) => (
          <mesh key={`c-pier-${idx}`} position={[px, -1.62, pz]} castShadow>
            <boxGeometry args={[0.18, 9.0, 0.18]} />
            <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
          </mesh>
        ))}
        {/* Horizontal steel tie beam & diagonal X-brace on exposed north cliff face of Zone C */}
        <mesh position={[10.07, 0.55, -18.18]}>
          <boxGeometry args={[4.1, 0.14, 0.14]} />
          <meshStandardMaterial color="#161A22" roughness={0.46} metalness={0.78} />
        </mesh>
        <mesh position={[10.07, 1.65, -18.18]} rotation={[0, 0, 0.56]}>
          <boxGeometry args={[4.8, 0.08, 0.08]} />
          <meshStandardMaterial color="#161A22" roughness={0.46} metalness={0.78} />
        </mesh>
        <mesh position={[10.07, 1.65, -18.18]} rotation={[0, 0, -0.56]}>
          <boxGeometry args={[4.8, 0.08, 0.08]} />
          <meshStandardMaterial color="#161A22" roughness={0.46} metalness={0.78} />
        </mesh>
      </group>
      {[0, 1, 2, 3].map((cCol) => {
        const x = 8.5 + cCol * 1.05;
        const y = 3.15 + cCol * 0.28;
        return (
          <group key={cCol}>
            <mesh position={[x, y - 0.14, -16.05]} castShadow receiveShadow>
              <boxGeometry args={[1.06, 0.28, 4.45]} />
              <meshStandardMaterial {...woodProps} color="#7A5636" />
            </mesh>
            <mesh position={[x - 0.53, y - 0.015, -16.05]}>
              <boxGeometry args={[0.022, 0.022, 4.45]} />
              <meshStandardMaterial
                color="#FFD98E"
                emissive="#FFA638"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[7.88, -18.3]}
        end={[7.88, -13.8]}
        y={3.15}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* ====================================================================
          4. LEFT CLIFF WING (-X): Grounded A3 Rope Net + Stepped A4-A5 + A6 + Enclosed B5-B12 & E7-E12 + Second Terracotta Awning!
         ==================================================================== */}
      <group position={[-10.3, 0.34, -9.4]}>
        {/* Exposed Heavy Black Steel Perimeter I-Beams */}
        <mesh position={[0, -0.06, -1.08]}>
          <boxGeometry args={[10.8, 0.16, 0.14]} />
          <meshStandardMaterial color="#14181F" roughness={0.44} metalness={0.78} />
        </mesh>
        <mesh position={[0, -0.06, 1.08]}>
          <boxGeometry args={[10.8, 0.16, 0.14]} />
          <meshStandardMaterial color="#14181F" roughness={0.44} metalness={0.78} />
        </mesh>
        {/* Grounding Steel Piers beneath Cantilevered A3 Net Frame */}
        {[-5.1, -1.7, 1.7, 5.1].map((px, idx) => (
          <mesh key={`a3-pier-${idx}`} position={[px, -1.55, -1.02]}>
            <boxGeometry args={[0.14, 3.0, 0.14]} />
            <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
          </mesh>
        ))}
        {/* Cantilevered Steel Bay Cross-Dividers (matching individual lounging net bays in Photos 6, 7, 12!) */}
        {[-5.3, -3.55, -1.78, 0, 1.78, 3.55, 5.3].map((jx, idx) => (
          <mesh key={idx} position={[jx, -0.05, 0]}>
            <boxGeometry args={[0.11, 0.14, 2.22]} />
            <meshStandardMaterial color="#181C24" roughness={0.46} metalness={0.76} />
          </mesh>
        ))}
        {/* Subtle Recessed Warm Under-Net String Strip illuminating the woven rope grid over the foggy cliff! */}
        {!isDay && (
          <>
            <mesh position={[0, -0.09, -0.52]}>
              <boxGeometry args={[10.4, 0.015, 0.015]} />
              <meshStandardMaterial
                color="#FFEAB8"
                emissive="#FFB242"
                emissiveIntensity={cfg.ledStripIntensity * 0.72}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, -0.09, 0.52]}>
              <boxGeometry args={[10.4, 0.015, 0.015]} />
              <meshStandardMaterial
                color="#FFEAB8"
                emissive="#FFB242"
                emissiveIntensity={cfg.ledStripIntensity * 0.72}
                toneMapped={false}
              />
            </mesh>
          </>
        )}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[10.5, 2.14]} />
          <meshStandardMaterial
            map={textures.hammockNetMap}
            transparent
            alphaTest={0.2}
            side={THREE.DoubleSide}
            roughness={0.86}
          />
        </mesh>
      </group>

      {/* Damp Dark Weathered Timber Decking + Exact Stepped Risers for A4 Row 2 (0.54m) & A5 (0.72m) + Cliff Apron Skirt */}
      <mesh position={[-10.3, -0.43, -5.55]} receiveShadow>
        <boxGeometry args={[12.2, 1.54, 4.1]} />
        <meshStandardMaterial {...woodProps} color="#5C3F27" />
      </mesh>
      {/* A4 Row 2 Riser Step (y = 0.54, z = -5.38) */}
      <mesh position={[-10.3, 0.44, -5.38]} castShadow receiveShadow>
        <boxGeometry args={[11.8, 0.2, 1.12]} />
        <meshStandardMaterial {...woodProps} color="#6D4B2F" />
      </mesh>
      <mesh position={[-10.3, 0.525, -5.945]}>
        <boxGeometry args={[11.7, 0.016, 0.016]} />
        <meshStandardMaterial
          color="#FFE8B6"
          emissive="#FFB23E"
          emissiveIntensity={cfg.ledStripIntensity * 0.72}
          toneMapped={isDay}
        />
      </mesh>
      {/* A5 Riser Step (y = 0.72, z = -4.26) */}
      <mesh position={[-8.2, 0.53, -4.26]} castShadow receiveShadow>
        <boxGeometry args={[7.2, 0.38, 1.12]} />
        <meshStandardMaterial {...woodProps} color="#765234" />
      </mesh>
      <mesh position={[-8.2, 0.705, -4.825]}>
        <boxGeometry args={[7.1, 0.016, 0.016]} />
        <meshStandardMaterial
          color="#FFE8B6"
          emissive="#FFB23E"
          emissiveIntensity={cfg.ledStripIntensity * 0.72}
          toneMapped={isDay}
        />
      </mesh>

      {/* Grounded A6 Cliffside Raised Platform with Back Riser Step, Slatted Skirt, Steel Support Piers & X-Bracing */}
      <group name="ZoneA6CliffDeck">
        <mesh position={[-17.85, 1.33, -6.45]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 0.24, 6.0]} />
          <meshStandardMaterial {...woodProps} color="#724F32" />
        </mesh>
        {/* A6 Back Row Riser Step (x = -18.35, y = 1.72) */}
        <mesh position={[-18.35, 1.58, -6.45]} castShadow receiveShadow>
          <boxGeometry args={[1.18, 0.28, 5.7]} />
          <meshStandardMaterial {...woodProps} color="#7E5838" />
        </mesh>
        {/* Slatted-timber apron skirt wrapping A6 deck perimeter */}
        <mesh position={[-17.85, 0.92, -9.42]} castShadow>
          <boxGeometry args={[2.48, 0.72, 0.14]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            roughnessMap={textures.slattedWoodRoughness}
            color="#3D2919"
            roughness={0.82}
          />
        </mesh>
        <mesh position={[-19.04, 0.92, -6.45]} castShadow>
          <boxGeometry args={[0.14, 0.72, 6.0]} />
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            roughnessMap={textures.slattedWoodRoughness}
            color="#3D2919"
            roughness={0.82}
          />
        </mesh>
        {[
          [-18.9, -9.15],
          [-16.8, -9.15],
          [-18.9, -3.75],
          [-16.8, -3.75],
        ].map(([px, pz], idx) => (
          <mesh key={idx} position={[px, -1.65, pz]} castShadow>
            <boxGeometry args={[0.16, 5.85, 0.16]} />
            <meshStandardMaterial color="#181C24" roughness={0.46} metalness={0.78} />
          </mesh>
        ))}
        {/* Dark steel under-frame beams & cliffside cross-brace */}
        <mesh position={[-17.85, 1.16, -9.15]}>
          <boxGeometry args={[2.3, 0.16, 0.14]} />
          <meshStandardMaterial color="#181C24" roughness={0.46} metalness={0.78} />
        </mesh>
        <mesh position={[-17.85, 1.16, -3.75]}>
          <boxGeometry args={[2.3, 0.16, 0.14]} />
          <meshStandardMaterial color="#181C24" roughness={0.46} metalness={0.78} />
        </mesh>
        <mesh position={[-18.9, -0.25, -6.45]} rotation={[0.42, 0, 0]}>
          <boxGeometry args={[0.08, 0.08, 5.9]} />
          <meshStandardMaterial color="#161A22" roughness={0.46} metalness={0.78} />
        </mesh>
        <GlassBalconyRail
          start={[-19.05, -9.4]}
          end={[-19.05, -3.5]}
          y={1.5}
          height={0.68}
          ledIntensity={cfg.ledStripIntensity * 0.75}
          isDay={isDay}
        />
      </group>

      {/* FLOOR 2 B5–B6 BALCONY ABOVE QUẦY BAR (Grounded with Dark Steel Edge Fascia & Side Framing!) */}
      <mesh position={[-9.6, 2.86, 1.3]} castShadow receiveShadow>
        <boxGeometry args={[7.0, 0.22, 2.8]} />
        <meshStandardMaterial {...woodProps} color="#855E3D" />
      </mesh>
      <mesh position={[-9.6, 2.84, -0.09]}>
        <boxGeometry args={[7.15, 0.22, 0.12]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {/* Stepped Riser for B6 Back Row (y = 3.21, z = 1.87) */}
      <mesh position={[-9.6, 3.08, 1.88]} castShadow receiveShadow>
        <boxGeometry args={[6.9, 0.26, 1.18]} />
        <meshStandardMaterial {...woodProps} color="#8B6340" />
      </mesh>
      <GlassBalconyRail
        start={[-13.1, -0.05]}
        end={[-6.1, -0.05]}
        y={2.95}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* FLOOR 2 LEFT GALLERY B7–B12 + FLOOR 3 E7–E12 — FULL ENCLOSED SLATTED-TIMBER SKIRTS, CLIFF PIERS & SECOND TERRACOTTA AWNING! */}
      <mesh position={[-16.8, 2.74, 1.85]} castShadow receiveShadow>
        <boxGeometry args={[6.9, 0.22, 9.8]} />
        <meshStandardMaterial {...concreteProps} color="#585652" />
      </mesh>
      {/* Crisp Dark Steel Front Fascia Beam + Lower Slatted-Timber Fascia Apron around B7–B12 Deck */}
      <mesh position={[-13.38, 2.72, 1.85]}>
        <boxGeometry args={[0.14, 0.24, 9.9]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      <mesh position={[-16.8, 2.34, -3.02]} castShadow>
        <boxGeometry args={[6.95, 0.84, 0.16]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          roughnessMap={textures.slattedWoodRoughness}
          color="#3C2819"
          roughness={0.82}
        />
      </mesh>
      {/* Stepped Cheek Walls Enclosing North & South Flanks of B7–B12 */}
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneB7}
        thickness={0.14}
        position={[0, 0, -2.98]}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#412B1B"
      />
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneB7}
        thickness={0.14}
        position={[0, 0, 6.72]}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#412B1B"
      />
      {/* 6 Grounded Deep Cliff Steel Columns + Horizontal & Diagonal Bracing descending into West Valley Slope */}
      {[
        [-13.55, -2.85],
        [-20.25, -2.85],
        [-13.55, 1.85],
        [-20.25, 1.85],
        [-13.55, 6.55],
        [-20.25, 6.55],
      ].map(([px, pz], idx) => (
        <mesh key={`b7-pier-${idx}`} position={[px, -1.45, pz]} castShadow>
          <boxGeometry args={[0.2, 8.2, 0.2]} />
          <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
        </mesh>
      ))}
      {/* Horizontal Tie Beams & Diagonal Cliff X-Braces beneath B7–B12 */}
      <mesh position={[-16.9, 0.45, -2.85]}>
        <boxGeometry args={[6.8, 0.14, 0.14]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      <mesh position={[-16.9, 1.48, -2.85]} rotation={[0, 0, 0.32]}>
        <boxGeometry args={[7.1, 0.08, 0.08]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      <mesh position={[-16.9, 1.48, -2.85]} rotation={[0, 0, -0.32]}>
        <boxGeometry args={[7.1, 0.08, 0.08]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {[1, 2, 3, 4, 5].map((rIdx) => (
        <mesh key={rIdx} position={[-14.0 - rIdx * 1.1, 2.85 + rIdx * 0.24 - 0.12, 1.85]} receiveShadow>
          <boxGeometry args={[1.12, 0.24, 9.6]} />
          <meshStandardMaterial {...woodProps} color="#88613E" />
        </mesh>
      ))}
      {/* Floor 3 Left Wing Terrace Deck — Warm Honey-Cedar Wood Decking + Warm Perimeter Cornice LED Trim (zero dead black slab!) */}
      <mesh position={[-17.0, 5.63, 3.6]} castShadow receiveShadow>
        <boxGeometry args={[7.2, 0.22, 12.6]} />
        <meshStandardMaterial {...woodProps} color={isDay ? '#98704A' : '#8A613C'} roughness={0.68} />
      </mesh>
      {/* Crisp Warm-Gold Cove LED Rim outlining the North & East edges of the Floor 3 B7/E7 Terrace */}
      <mesh position={[-13.34, 5.71, 3.6]}>
        <boxGeometry args={[0.03, 0.03, 12.6]} />
        <meshStandardMaterial
          color="#FFEBC0"
          emissive="#FFB644"
          emissiveIntensity={isDay ? 0.1 : cfg.ledStripIntensity * 0.95}
          toneMapped={isDay}
        />
      </mesh>
      <mesh position={[-17.0, 5.71, -2.72]}>
        <boxGeometry args={[7.24, 0.03, 0.03]} />
        <meshStandardMaterial
          color="#FFEBC0"
          emissive="#FFB644"
          emissiveIntensity={isDay ? 0.1 : cfg.ledStripIntensity * 0.95}
          toneMapped={isDay}
        />
      </mesh>
      {/* Crisp Dark Steel Front Fascia Beam along Floor 3 E7–E12 */}
      <mesh position={[-13.42, 5.61, 3.6]}>
        <boxGeometry args={[0.16, 0.24, 12.65]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {/* Stepped Slatted-Timber Cheek Walls enclosing North (z = -0.08) & South (z = +9.78) Flanks of E7–E12 */}
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneE7}
        thickness={0.16}
        position={[0, 0, -0.08]}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#3F2A1A"
      />
      <GrandstandSteppedSkirt
        polygon={skirtPolygons.zoneE7}
        thickness={0.16}
        position={[0, 0, 9.78]}
        slattedWoodMap={textures.slattedWoodMap}
        slattedWoodNormal={textures.slattedWoodNormal}
        slattedWoodRoughness={textures.slattedWoodRoughness}
        color="#3F2A1A"
      />
      {/* Full West Rear Slatted-Timber Enclosure Wall behind BOTH B7–B12 & E7–E12 (Zero Floating Backside!) */}
      <mesh position={[-20.48, 5.18, 3.55]} castShadow receiveShadow>
        <boxGeometry args={[0.22, 5.3, 12.9]} />
        <meshStandardMaterial
          map={textures.slattedWoodMap}
          normalMap={textures.slattedWoodNormal}
          normalScale={new THREE.Vector2(1.05, 1.05)}
          roughnessMap={textures.slattedWoodRoughness}
          color="#3A2618"
          roughness={0.82}
        />
      </mesh>
      <mesh position={[-20.48, 7.85, 3.55]}>
        <boxGeometry args={[0.28, 0.08, 12.95]} />
        <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
      </mesh>
      {/* Supporting Steel Columns along Floor 3 Outer Perimeter & Rear Extension */}
      {[
        [-20.32, 9.72],
        [-13.55, 9.72],
      ].map(([cx, cz], idx) => (
        <mesh key={`e7-rear-pier-${idx}`} position={[cx, 1.15, cz]} castShadow>
          <boxGeometry args={[0.2, 8.95, 0.2]} />
          <meshStandardMaterial color="#151921" roughness={0.46} metalness={0.78} />
        </mesh>
      ))}
      <GlassBalconyRail
        start={[-13.45, -3.0]}
        end={[-13.45, 6.8]}
        y={2.85}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />
      <GlassBalconyRail
        start={[-20.2, -3.0]}
        end={[-13.45, -3.0]}
        y={2.85}
        height={0.72}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* FLOOR 3 LEFT HIGH GRANDSTAND E7–E12 (1.12m pitch × +0.38m rise!) */}
      {[0, 1, 2, 3, 4, 5].map((rIdx) => {
        const x = -14.2 - rIdx * 1.12;
        const y = 5.75 + rIdx * 0.38;
        return (
          <group key={rIdx}>
            <mesh position={[x, y - 0.19, 4.85]} castShadow receiveShadow>
              <boxGeometry args={[1.14, 0.38, 9.8]} />
              <meshStandardMaterial {...woodProps} color="#966A43" />
            </mesh>
            <mesh position={[x + 0.575, y - 0.19, 4.85]}>
              <boxGeometry args={[0.015, 0.32, 9.8]} />
              <meshStandardMaterial color="#281A10" roughness={0.92} />
            </mesh>
            <mesh position={[x + 0.58, y - 0.02, 4.85]}>
              <boxGeometry args={[0.025, 0.025, 9.8]} />
              <meshStandardMaterial
                color="#FFD98E"
                emissive="#FFA638"
                emissiveIntensity={cfg.ledStripIntensity}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        );
      })}
      <GlassBalconyRail
        start={[-13.62, -0.05]}
        end={[-13.62, 9.75]}
        y={5.75}
        height={0.68}
        ledIntensity={cfg.ledStripIntensity}
        isDay={isDay}
      />

      {/* SECOND ICONIC WARM TERRACOTTA PLEATED CANVAS AWNING OVER LEFT UPPER WING E7–E12 (Photos 2, 5, 6, 8!) */}
      <PleatedCanvasAwning
        position={[-17.05, 9.05, 4.85]}
        rotationY={Math.PI}
        width={7.4}
        length={10.2}
        slopeRise={1.9}
        pleatCount={13}
        isDay={isDay}
        supportFrame={{
          frontX: -3.43,
          rearX: 3.37,
          frontDeckLocalY: -3.3,
          rearDeckLocalY: -1.4,
          // South corner grounded cleanly to E7 deck; North front cantilevered overhead above eye line so ALL E7–E12 sightlines stay 100% open!
          frontPostZ: [-4.95],
          rearPostZ: [-4.95, -1.65, 1.65, 4.95],
          midPosts: [{ localX: 0.0, localZ: -4.95, deckLocalY: -2.35 }],
          cantileverBrace: {
            localZ: 4.95,
            fromX: 3.37,
            fromY: -0.15,
            toX: -0.15,
            toY: 0.92,
          },
          bulbCount: 8,
        }}
      />

      {/* ICONIC INSTANCED WHITE FLUFFY SNOW-CLOUD VALANCE & 3D EVERGREEN GARLAND TRIM ACROSS ALL BEAMS (Photos 1–11!) */}
      <SnowValanceGarlandTrim graphicsQuality={graphicsQuality} isDay={isDay} />

      {/* INSTANCED ROUND BLACK PEDESTAL DRINK TABLES + GROUNDING CONTACT SHADOWS */}
      {tableGeo.map((geom, partIdx) => (
        <instancedMesh
          key={partIdx}
          ref={(el) => {
            tableInstRefs.current[partIdx] = el;
          }}
          args={[geom, undefined, drinkTablePositions.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial color="#15181F" roughness={0.38} metalness={0.72} />
        </instancedMesh>
      ))}
      <instancedMesh
        ref={tableShadowRef}
        args={[undefined, undefined, drinkTablePositions.length]}
        frustumCulled={false}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={textures.contactShadowMap}
          transparent
          opacity={0.58}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
});

useGLTF.preload(assetUrl('models/drink-table.glb'));
useGLTF.preload(assetUrl('models/beanbag-cushion.glb'));
