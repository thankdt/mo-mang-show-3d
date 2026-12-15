import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { ALL_SEATS } from '@/data/seatsData';
import {
  createBotanicalShaderMaterial,
  createBotanicalSprayGeometry,
  getPottedFernTexture,
} from '@/scene/materials/foliageShader';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';

function createRng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

/**
 * Hand-lettered rustic chalkboard A-frame easel sign texture ("Mơ Màng Show • Live Acoustic in the Mist")
 * inspired by the charming wooden A-frame board beside the stairs in the sunset reference photo.
 */
function createChalkboardEaselTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 700;
  const ctx = c.getContext('2d')!;

  // Matte slate chalkboard background with subtle chalk dust
  const bg = ctx.createLinearGradient(0, 0, 512, 700);
  bg.addColorStop(0, '#1B2026');
  bg.addColorStop(0.5, '#151A20');
  bg.addColorStop(1, '#1E242B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 700);

  // Delicate double chalk border
  ctx.strokeStyle = 'rgba(248, 224, 166, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 652);
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, 440, 628);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#F7D98C';
  ctx.font = '600 26px "Be Vietnam Pro", sans-serif';
  ctx.fillText('TAM ĐẢO • LIVE IN THE MIST', 256, 108);

  ctx.fillStyle = '#FFF7E0';
  ctx.font = 'italic 700 76px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Mơ Màng', 256, 208);
  ctx.fillStyle = '#F5C45E';
  ctx.font = '700 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Show', 256, 286);

  // Decorative divider wave
  ctx.strokeStyle = 'rgba(248, 212, 132, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(106, 348);
  ctx.quadraticCurveTo(256, 326, 406, 348);
  ctx.stroke();

  ctx.fillStyle = '#EAE4D5';
  ctx.font = '600 32px "Be Vietnam Pro", sans-serif';
  ctx.fillText('Acoustic Night', 256, 412);
  ctx.fillStyle = '#F4CA74';
  ctx.font = '500 28px "Be Vietnam Pro", sans-serif';
  ctx.fillText('20:00 – 22:30', 256, 468);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 22px "Be Vietnam Pro", sans-serif';
  ctx.fillText('Coffee • Cocktail • Live Music', 256, 548);
  ctx.fillStyle = '#F7D98C';
  ctx.font = 'italic 600 24px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('“Hát Ca Bồng Bềnh giữa mây ngàn”', 256, 610);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Woven bamboo & warm parchment pendant lantern texture for awning & walkway lanterns.
 */
function createBambooLanternTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#A8783A');
  g.addColorStop(0.25, '#F2C978');
  g.addColorStop(0.5, '#FFF2C8');
  g.addColorStop(0.75, '#F2C978');
  g.addColorStop(1.0, '#966830');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal woven bamboo lattice ribs
  ctx.strokeStyle = 'rgba(54, 34, 14, 0.36)';
  ctx.lineWidth = 3;
  for (let i = -256; i < 512; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 180, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 180, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  // Horizontal structural rattan rings
  ctx.fillStyle = 'rgba(42, 24, 10, 0.45)';
  for (const y of [28, 126, 224]) {
    ctx.fillRect(0, y, 256, 5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Festive striped candy-cane texture for oversized holiday props outside Mơ Màng Coffee.
 */
function createCandyCaneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F7F3EA';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#C81E2E';
  for (let y = -128; y < 384; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 64);
    ctx.lineTo(128, y + 86);
    ctx.lineTo(0, y + 22);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a softly tapering organic trunk/limb geometry along a curve (for the iconic fairy-wrapped arching courtyard tree).
 */
function buildCurvedLimb(curve: THREE.CatmullRomCurve3, r0: number, r1: number, segs = 18, radSegs = 8) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const frames = curve.computeFrenetFrames(segs, false);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const r = THREE.MathUtils.lerp(r0, r1, t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      positions.push(
        p.x + r * (ca * N.x + sa * B.x),
        p.y + r * (ca * N.y + sa * B.y),
        p.z + r * (ca * N.z + sa * B.z)
      );
      uvs.push(u, t * 5);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Generates an organic multi-floret hydrangea bloom puff for lush walkway & terrace floral gardens.
 */
function createFlowerClusterGeo() {
  const geo = new THREE.IcosahedronGeometry(0.105, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const bump = 1 + 0.18 * Math.sin((x / r) * 12 + (y / r) * 7) * Math.cos((z / r) * 12);
    pos.setXYZ(i, x * bump * 1.12, y * bump * 0.82, z * bump * 1.06);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a crisp sculpted 5-pointed golden holiday star ornament (looks artisan even close up from Zone B!).
 */
function createFivePointStarGeo(outerR = 0.082, innerR = 0.036, depth = 0.018) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Rich, Authentic Mơ Màng Show Tam Đảo Courtyard, Café, Holiday & Botanical Decorations:
 * 1. Iconic fairy-light-wrapped arching living courtyard tree beside the stairs/café with 18 fluttering red silk wish ribbons
 * 2. Festive Christmas photo-op zone outside Mơ Màng Coffee (wrapped gifts, oversized candy canes, golden bells, giant silver disco sphere, glowing floor lanterns)
 * 3. Rustic warm timber street lamp post & hand-lettered wooden chalkboard A-frame sign on the promenade
 * 4. Lush evergreen Christmas wreaths with crimson bows & gold bells on café pilasters & courtyard columns
 * 5. Woven bamboo warm pendant lanterns hanging beneath Zone D, Left Wing E7–E12 & Left Bar eaves
 * 6. Dense blooming pastel hydrangea & mini-cypress garden beds framing stair flanks, A1 corners & stepping stones
 * 7. Instanced warm glowing tabletop candle lanterns & cozy drink cups across bistro & audience drink tables
 * 8. Center Lưới Võng evergreen pine garland beams + warm fairy micro-lights + eave crimson ribbon tassels & glowing star ornaments
 */
export const VenueDecorations = memo(function VenueDecorations() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';
  const isMobile = graphicsQuality === 'MOBILE';

  const chalkboardTex = useMemo(() => createChalkboardEaselTexture(), []);
  const bambooLanternTex = useMemo(() => createBambooLanternTexture(), []);
  const candyCaneTex = useMemo(() => createCandyCaneTexture(), []);
  const flowerPuffGeo = useMemo(() => createFlowerClusterGeo(), []);
  const starOrnamentGeo = useMemo(() => createFivePointStarGeo(), []);
  const botanicalSprayGeo = useMemo(() => createBotanicalSprayGeometry(0.76, 0.52), []);
  const hammockSprayGeo = useMemo(() => createBotanicalSprayGeometry(0.66, 0.44), []);

  const flowerLeafMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: getPottedFernTexture(),
        color: isDay ? '#589042' : '#4C8038',
        mode: 'upright',
        isDay,
        alphaTest: 0.28,
        windStrength: 0.028,
        sssIntensity: isDay ? 0.28 : 0.44,
        sssColor: '#A4C04E',
      }),
    [isDay]
  );

  const archLeafMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.pineFoliageMap,
        color: isDay ? '#447A3C' : '#36642D',
        mode: 'canopy',
        isDay,
        alphaTest: 0.32,
        windStrength: 0.036,
        sssIntensity: isDay ? 0.24 : 0.36,
        sssColor: '#96B244',
      }),
    [textures.pineFoliageMap, isDay]
  );

  const hammockLeafMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.pineFoliageMap,
        color: isDay ? '#44783A' : '#35622C',
        mode: 'upright',
        isDay,
        alphaTest: 0.32,
        windStrength: 0.022,
        sssIntensity: isDay ? 0.24 : 0.38,
        sssColor: '#94B044',
      }),
    [textures.pineFoliageMap, isDay]
  );

  const wreathMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        color: isDay ? '#326A32' : '#244E24',
        mode: 'garland',
        isDay,
        windStrength: 0.008,
        sssIntensity: isDay ? 0.22 : 0.34,
        sssColor: '#96B444',
        doubleSide: false,
      }),
    [isDay]
  );

  // === 1. ICONIC FAIRY-WRAPPED ARCHING COURTYARD TREE + RED WISH RIBBONS (Photos 10 & 11!) ===
  // Positioned cleanly beside the right front promenade edge (x = 4.72, z = -4.65 — clear of stairs, stepping stones, A7 & bistro tables!)
  const fairyArchTree = useMemo(() => {
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.72, 0.0, -4.65),
      new THREE.Vector3(4.76, 1.45, -4.55),
      new THREE.Vector3(4.55, 2.95, -4.25),
      new THREE.Vector3(4.05, 3.95, -3.78),
      new THREE.Vector3(3.28, 4.48, -3.52),
      new THREE.Vector3(2.35, 4.68, -3.35),
    ]);
    const sideBranchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.62, 2.68, -4.3),
      new THREE.Vector3(5.2, 3.45, -4.55),
      new THREE.Vector3(5.88, 3.85, -4.85),
    ]);
    const trunkGeo = buildCurvedLimb(trunkCurve, 0.145, 0.042, 24, 8);
    const sideGeo = buildCurvedLimb(sideBranchCurve, 0.068, 0.022, 12, 6);

    // Hundreds of sparkling golden micro-LED fairy lights spiraled tightly around the trunk & arching limb
    const bulbs: Array<{ pos: THREE.Vector3; scale: number }> = [];
    const turns = isMobile ? 22 : 42;
    const total = isMobile ? 120 : 240;
    for (let i = 0; i < total; i++) {
      const t = i / (total - 1);
      const pt = trunkCurve.getPoint(t);
      const r = THREE.MathUtils.lerp(0.16, 0.056, t);
      const ang = t * turns * Math.PI * 2;
      bulbs.push({
        pos: new THREE.Vector3(pt.x + Math.cos(ang) * r, pt.y + Math.sin(ang) * r * 0.45, pt.z + Math.sin(ang) * r),
        scale: i % 5 === 0 ? 1.28 : 0.86,
      });
    }
    const sideTotal = isMobile ? 28 : 54;
    for (let i = 0; i < sideTotal; i++) {
      const t = i / (sideTotal - 1);
      const pt = sideBranchCurve.getPoint(t);
      const r = THREE.MathUtils.lerp(0.082, 0.032, t);
      const ang = t * 14 * Math.PI * 2;
      bulbs.push({
        pos: new THREE.Vector3(pt.x + Math.cos(ang) * r, pt.y + Math.sin(ang) * r * 0.5, pt.z + Math.sin(ang) * r),
        scale: 0.84,
      });
    }

    // 18 fluttering crimson & vermilion silk wish ribbons hanging along the arching overhead limb (exact detail in Photos 10 & 11!)
    const ribbons: Array<{ pos: [number, number, number]; len: number; rotY: number; color: string; phase: number }> = [];
    const ribPalette = ['#C81E2E', '#E0422A', '#B81828', '#E86A24', '#D42638'];
    for (let i = 0; i < 16; i++) {
      const t = 0.48 + (i / 15) * 0.5;
      const pt = trunkCurve.getPoint(t);
      ribbons.push({
        pos: [pt.x + ((i % 3) - 1) * 0.05, pt.y - 0.04, pt.z + ((i % 2) - 0.5) * 0.06],
        len: 0.46 + (i % 4) * 0.13,
        rotY: i * 0.82,
        color: ribPalette[i % ribPalette.length],
        phase: i * 0.7,
      });
    }
    for (let i = 0; i < 5; i++) {
      const t = 0.25 + (i / 4) * 0.7;
      const pt = sideBranchCurve.getPoint(t);
      ribbons.push({
        pos: [pt.x, pt.y - 0.03, pt.z],
        len: 0.38 + (i % 3) * 0.12,
        rotY: i * 1.15,
        color: ribPalette[(i + 2) % ribPalette.length],
        phase: i * 0.95,
      });
    }

    // Living leafy sprigs clustering organically along the upper arching crown & side limb!
    const archLeaves: Array<{ pos: THREE.Vector3; scale: number; rotY: number; rotX: number }> = [];
    for (let i = 0; i < 16; i++) {
      const t = 0.5 + (i / 15) * 0.5;
      const pt = trunkCurve.getPoint(t);
      archLeaves.push({
        pos: new THREE.Vector3(
          pt.x + ((i % 3) - 1) * 0.24,
          pt.y + 0.16 + (i % 2) * 0.14,
          pt.z + (((i + 1) % 3) - 1) * 0.22
        ),
        scale: 0.72 + (i % 4) * 0.16,
        rotY: i * 1.15,
        rotX: 0.22 + (i % 3) * 0.14,
      });
    }
    for (let i = 0; i < 8; i++) {
      const t = 0.22 + (i / 7) * 0.78;
      const pt = sideBranchCurve.getPoint(t);
      archLeaves.push({
        pos: new THREE.Vector3(pt.x + ((i % 2) - 0.5) * 0.2, pt.y + 0.14, pt.z + ((i % 3) - 1) * 0.18),
        scale: 0.65 + (i % 3) * 0.14,
        rotY: i * 1.4,
        rotX: 0.25,
      });
    }

    return { trunkGeo, sideGeo, bulbs, ribbons, archLeaves };
  }, [isMobile]);

  // Oversized Candy Cane J-hook geometry beside the Christmas Tree
  const candyCaneGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0),
      new THREE.Vector3(0, 0.82, 0),
      new THREE.Vector3(0.03, 0.98, 0),
      new THREE.Vector3(0.14, 1.05, 0),
      new THREE.Vector3(0.24, 0.96, 0),
      new THREE.Vector3(0.26, 0.84, 0),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.042, 10, false);
  }, []);

  // === 2. INSTANCED WOVEN BAMBOO / WARM GLASS PENDANT LANTERNS UNDER AWNINGS & WALKWAYS ===
  const hangingLanterns = useMemo(() => {
    const list: Array<{ pos: [number, number, number]; wireLen: number; scale: number }> = [];
    // Along Zone D front pleated awning eave (raised above D10 sightline!)
    for (let i = 0; i < 8; i++) {
      const z = -12.8 + (i / 7) * 12.6;
      list.push({ pos: [8.15, 8.45, z], wireLen: 0.85, scale: 0.95 + (i % 2) * 0.12 });
    }
    // Along Left Wing E7–E12 pleated awning eave (raised above E12 sightline!)
    for (let i = 0; i < 6; i++) {
      const z = 0.4 + (i / 5) * 8.6;
      list.push({ pos: [-13.65, 9.1, z], wireLen: 0.8, scale: 0.92 + (i % 2) * 0.1 });
    }
    // Along Center Upper Grandstand E0–E5 pleated awning front eave (raised above E5 sightline!)
    for (let i = 0; i < 8; i++) {
      const x = -8.4 + (i / 7) * 17.4;
      list.push({ pos: [x, 8.35, 5.42], wireLen: 0.8, scale: 0.94 + (i % 2) * 0.1 });
    }
    // Cozy warm lanterns tucked along Zone E0 front balcony eave (alternating with star ornaments)
    for (let i = 0; i < 7; i++) {
      const x = -7.8 + (i / 6) * 16.0;
      list.push({ pos: [x, 4.42, 5.18], wireLen: 0.42, scale: 0.72 });
    }
    return list;
  }, []);

  // === 3. FESTIVE EVERGREEN CHRISTMAS WREATHS WITH RED BOWS & GOLD BELLS ===
  const wreaths = useMemo(
    () => [
      // Mounted flush on Mơ Màng Coffee pilasters (front face x = 8.09, facing West -X toward stage & courtyard!)
      { pos: [8.06, 2.75, -10.35] as [number, number, number], rotY: -Math.PI / 2, s: 1.0 },
      { pos: [8.06, 2.75, -8.05] as [number, number, number], rotY: -Math.PI / 2, s: 1.0 },
      { pos: [8.06, 2.75, -5.25] as [number, number, number], rotY: -Math.PI / 2, s: 1.05 },
      { pos: [8.06, 2.75, -1.85] as [number, number, number], rotY: -Math.PI / 2, s: 1.0 },
      // Mounted on Left Bar eave support columns & Zone B front columns (clear of turquoise medallion sign!)
      { pos: [-12.55, 1.9, -1.35] as [number, number, number], rotY: Math.PI, s: 0.88 },
      { pos: [-9.45, 1.9, -1.35] as [number, number, number], rotY: Math.PI, s: 0.88 },
      { pos: [-8.85, 3.25, 5.34] as [number, number, number], rotY: Math.PI, s: 0.95 },
      { pos: [8.85, 3.25, 5.34] as [number, number, number], rotY: Math.PI, s: 0.95 },
    ],
    []
  );

  // === 4. DENSE BLOOMING PASTEL HYDRANGEA & LAVENDER GARDEN BEDS (Stair Flanks, A1 Ends & Courtyard Corners!) ===
  const flowerGardens = useMemo(() => {
    const rnd = createRng(8842);
    const palette = [
      new THREE.Color('#F08AB8'), // pastel rose pink
      new THREE.Color('#7EC0F5'), // Tam Đảo hydrangea sky blue
      new THREE.Color('#C59BF2'), // soft alpine lavender
      new THREE.Color('#F7C8D4'), // blush cream pink
      new THREE.Color('#F5EFE4'), // ivory white blossom
      new THREE.Color('#95B2F5'), // periwinkle blue
    ];
    const beds: Array<{ cx: number; cy: number; cz: number; rx: number; rz: number; count: number }> = [
      // Right flank of the 5 straight-up S-wave stairs (beside A7 aisle & fairy tree!)
      { cx: 4.18, cy: 0.24, cz: -7.75, rx: 0.48, rz: 1.15, count: isMobile ? 12 : 22 },
      // Left flank of the 5 straight-up S-wave stairs (between stairs & A4 white chairs!)
      { cx: -4.08, cy: 0.24, cz: -7.85, rx: 0.48, rz: 1.1, count: isMobile ? 12 : 22 },
      // Lush foreground hydrangea & fern beds bordering A3 hammock cliff & A4 promenade shoulder
      { cx: -5.65, cy: 0.56, cz: -9.8, rx: 0.95, rz: 0.52, count: isMobile ? 10 : 18 },
      { cx: -7.85, cy: 0.44, cz: -8.1, rx: 1.35, rz: 0.42, count: isMobile ? 10 : 18 },
      // Around the base of the Fairy-Wrapped Arching Tree
      { cx: 4.65, cy: 0.16, cz: -4.62, rx: 0.72, rz: 0.72, count: isMobile ? 10 : 16 },
      // Continuous lush warm-lit botanical planter hedge hugging A1 curved front terrace!
      { cx: -4.95, cy: 0.22, cz: -0.58, rx: 0.85, rz: 0.52, count: isMobile ? 10 : 16 },
      { cx: -1.8, cy: 0.22, cz: -0.52, rx: 1.85, rz: 0.4, count: isMobile ? 10 : 18 },
      { cx: 2.6, cy: 0.22, cz: -0.52, rx: 1.85, rz: 0.4, count: isMobile ? 10 : 18 },
      { cx: 6.42, cy: 0.22, cz: -0.58, rx: 0.85, rz: 0.52, count: isMobile ? 10 : 16 },
      // Beside Ticket Booth & Café Terrace entrance
      { cx: 5.55, cy: 0.18, cz: -1.35, rx: 0.68, rz: 0.55, count: isMobile ? 8 : 14 },
      // Left Bar front corner beside A4–A5 walkway
      { cx: -6.15, cy: 0.18, cz: -1.65, rx: 0.65, rz: 0.52, count: isMobile ? 8 : 14 },
      // Manicured rooftop botanical planter border dressing foreground B7/E7 North terrace & Left Bar eave
      { cx: -16.8, cy: 6.07, cz: -2.42, rx: 2.85, rz: 0.32, count: isMobile ? 10 : 18 },
      { cx: -13.72, cy: 6.07, cz: -1.2, rx: 0.28, rz: 1.15, count: isMobile ? 7 : 12 },
      { cx: -9.5, cy: 2.65, cz: -1.52, rx: 3.05, rz: 0.24, count: isMobile ? 8 : 15 },
    ];

    const puffs: Array<{ pos: THREE.Vector3; scale: number; col: THREE.Color }> = [];
    const foliage: Array<{ pos: THREE.Vector3; scale: number; rotY: number }> = [];

    for (const b of beds) {
      for (let i = 0; i < b.count; i++) {
        const ang = rnd() * Math.PI * 2;
        const rad = Math.sqrt(rnd());
        const px = b.cx + Math.cos(ang) * b.rx * rad;
        const pz = b.cz + Math.sin(ang) * b.rz * rad;
        const py = b.cy + (1 - rad * 0.5) * 0.1 + rnd() * 0.09;
        puffs.push({
          pos: new THREE.Vector3(px, py, pz),
          scale: 0.54 + rnd() * 0.32,
          col: palette[Math.floor(rnd() * palette.length)],
        });
        foliage.push({
          pos: new THREE.Vector3(px + (rnd() - 0.5) * 0.14, b.cy - 0.04, pz + (rnd() - 0.5) * 0.14),
          scale: 0.52 + rnd() * 0.28,
          rotY: rnd() * Math.PI * 2,
        });
      }
    }
    return { puffs, foliage };
  }, [isMobile]);

  // === 5. INSTANCED WARM TABLETOP CANDLE LANTERNS & COZY DRINKS ON ALL AUDIENCE DRINK TABLES ===
  const tableCandleProps = useMemo(() => {
    const items: Array<{ x: number; y: number; z: number; cupDx: number; cupDz: number; hasCup: boolean }> = [];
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
    let idx = 0;
    for (const [, seats] of byGroup) {
      seats.sort((a, b) => a.seatNumber - b.seatNumber);
      for (let i = 0; i < seats.length - 1; i += 2) {
        const a = seats[i];
        const b = seats[i + 1];
        if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) > 1.0) continue;
        // Put glowing candle lanterns on ~55% of tables for cozy authentic scatter (not robotic uniformity)
        if (idx % 3 === 1 && isMobile) {
          idx++;
          continue;
        }
        const mx = (a.position.x + b.position.x) * 0.5 + Math.sin(a.yaw) * 0.34;
        const mz = (a.position.z + b.position.z) * 0.5 + Math.cos(a.yaw) * 0.34;
        items.push({
          x: mx,
          y: a.position.y + 0.565, // tabletop surface height of drink-table.glb
          z: mz,
          cupDx: (idx % 2 === 0 ? 1 : -1) * 0.085,
          cupDz: (idx % 3 === 0 ? 1 : -1) * 0.06,
          hasCup: idx % 2 === 0,
        });
        idx++;
      }
    }
    return items;
  }, [isMobile]);

  // === 6. CENTER LƯỚI VÕNG EVERGREEN PINE BEAM GARLAND + FAIRY LIGHTS (Photo 10 foreground!) ===
  // Plus glowing hanging holiday stars & festive red ribbon tassels along Zone E0, Zone D & Left Bar eaves!
  const hammockAndEaveDecor = useMemo(() => {
    const rnd = createRng(4119);
    const pineFronds: Array<{ pos: THREE.Vector3; scale: number; rotY: number }> = [];
    const fairyPts: Array<{ pos: THREE.Vector3; scale: number }> = [];

    // Wrap front & back beams + cross joists of Center Lưới Võng deck (position [0.7, 1.04, 4.12], width 10.8)
    const addBeamGarland = (x0: number, z0: number, x1: number, z1: number, y: number, density: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const count = Math.max(4, Math.floor(len * density));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = THREE.MathUtils.lerp(x0, x1, t);
        const pz = THREE.MathUtils.lerp(z0, z1, t);
        pineFronds.push({
          pos: new THREE.Vector3(px + (rnd() - 0.5) * 0.08, y + 0.05 + (rnd() - 0.5) * 0.04, pz + (rnd() - 0.5) * 0.08),
          scale: 0.32 + rnd() * 0.14,
          rotY: rnd() * Math.PI * 2,
        });
        if (i % 2 === 0) {
          fairyPts.push({
            pos: new THREE.Vector3(px + (rnd() - 0.5) * 0.12, y + 0.1 + rnd() * 0.08, pz + (rnd() - 0.5) * 0.12),
            scale: 0.9 + rnd() * 0.4,
          });
        }
      }
    };
    const beamDens = isMobile ? 1.8 : 3.2;
    addBeamGarland(-4.6, 2.96, 6.0, 2.96, 1.04, beamDens);
    addBeamGarland(-4.6, 5.28, 6.0, 5.28, 1.04, beamDens);
    // Lush fairy-lit greenery lining the foreground B7/E7 North terrace rim & A1 curved front planter!
    addBeamGarland(-20.0, -2.55, -13.45, -2.55, 6.07, beamDens * 0.85);
    addBeamGarland(-13.45, -2.55, -13.45, 0.05, 6.07, beamDens * 0.85);
    addBeamGarland(-4.9, -0.45, 6.3, -0.45, 0.24, beamDens * 0.75);
    for (const jx of [-3.5, -1.4, 0.7, 2.8, 4.9]) {
      addBeamGarland(jx, 3.05, jx, 5.2, 1.04, beamDens * 0.7);
    }

    // Glowing hanging golden holiday star ornaments suspended under Zone D, Zone E0 & Left Bar eaves!
    const stars: Array<{ pos: [number, number, number]; wireLen: number; scale: number; phase: number }> = [];
    for (let i = 0; i < 8; i++) {
      stars.push({
        pos: [-8.2 + i * 2.35, 4.24 - (i % 2) * 0.14, 5.24],
        wireLen: 0.52 + (i % 2) * 0.14,
        scale: 0.92 + (i % 3) * 0.12,
        phase: i * 0.9,
      });
    }
    for (let i = 0; i < 6; i++) {
      stars.push({
        pos: [7.88, 3.38 - (i % 2) * 0.16, -12.6 + i * 2.8],
        wireLen: 0.48 + (i % 2) * 0.16,
        scale: 0.86 + (i % 2) * 0.14,
        phase: i * 1.15,
      });
    }
    for (let i = 0; i < 4; i++) {
      stars.push({
        pos: [-12.2 + i * 1.9, 1.96 - (i % 2) * 0.12, -1.52],
        wireLen: 0.42 + (i % 2) * 0.12,
        scale: 0.82,
        phase: i * 1.3,
      });
    }

    return { pineFronds, fairyPts, stars };
  }, [isMobile]);

  // Refs for all InstancedMeshes (EVERY ONE has frustumCulled={false}!)
  const archBulbsRef = useRef<THREE.InstancedMesh>(null);
  const archLeavesRef = useRef<THREE.InstancedMesh>(null);
  const flowerPuffRef = useRef<THREE.InstancedMesh>(null);
  const flowerLeafRef = useRef<THREE.InstancedMesh>(null);
  const candleGlassRef = useRef<THREE.InstancedMesh>(null);
  const candleFlameRef = useRef<THREE.InstancedMesh>(null);
  const drinkCupRef = useRef<THREE.InstancedMesh>(null);
  const hammockPineRef = useRef<THREE.InstancedMesh>(null);
  const hammockFairyRef = useRef<THREE.InstancedMesh>(null);
  const lanternWireRef = useRef<THREE.InstancedMesh>(null);
  const lanternCapRef = useRef<THREE.InstancedMesh>(null);
  const lanternBellyRef = useRef<THREE.InstancedMesh>(null);
  const lanternTasselRef = useRef<THREE.InstancedMesh>(null);
  const starWireRef = useRef<THREE.InstancedMesh>(null);
  const starBodyRef = useRef<THREE.InstancedMesh>(null);
  const wreathRingGeo = useMemo(() => new THREE.TorusGeometry(0.26, 0.078, 8, 18), []);
  const wreathBowGeo = useMemo(
    () =>
      mergeStaticGeos([
        placeGeo(new THREE.BoxGeometry(0.13, 0.068, 0.028), [-0.075, 0.26, 0.055], [0, 0, 0.36]),
        placeGeo(new THREE.BoxGeometry(0.13, 0.068, 0.028), [0.075, 0.26, 0.055], [0, 0, -0.36]),
        placeGeo(new THREE.SphereGeometry(0.036, 8, 8), [0, 0.25, 0.065]),
      ]),
    []
  );
  const wreathRingRef = useRef<THREE.InstancedMesh>(null);
  const wreathBowRef = useRef<THREE.InstancedMesh>(null);
  const wreathGoldBaubleRef = useRef<THREE.InstancedMesh>(null);
  const wreathRedBaubleRef = useRef<THREE.InstancedMesh>(null);
  const ribbonGroupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (archBulbsRef.current) {
      fairyArchTree.bulbs.forEach((b, i) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        archBulbsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      archBulbsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (archLeavesRef.current) {
      fairyArchTree.archLeaves.forEach((lf, i) => {
        dummy.position.copy(lf.pos);
        dummy.rotation.set(lf.rotX, lf.rotY, 0);
        dummy.scale.setScalar(lf.scale);
        dummy.updateMatrix();
        archLeavesRef.current!.setMatrixAt(i, dummy.matrix);
      });
      archLeavesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (flowerPuffRef.current) {
      flowerGardens.puffs.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, i * 0.75, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        flowerPuffRef.current!.setMatrixAt(i, dummy.matrix);
        flowerPuffRef.current!.setColorAt(i, p.col);
      });
      flowerPuffRef.current.instanceMatrix.needsUpdate = true;
      if (flowerPuffRef.current.instanceColor) flowerPuffRef.current.instanceColor.needsUpdate = true;
    }

    if (flowerLeafRef.current) {
      flowerGardens.foliage.forEach((f, i) => {
        dummy.position.copy(f.pos);
        dummy.rotation.set(0.18, f.rotY, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        flowerLeafRef.current!.setMatrixAt(i, dummy.matrix);
      });
      flowerLeafRef.current.instanceMatrix.needsUpdate = true;
    }

    if (candleGlassRef.current) {
      tableCandleProps.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 0.042, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        candleGlassRef.current!.setMatrixAt(i, dummy.matrix);
      });
      candleGlassRef.current.instanceMatrix.needsUpdate = true;
    }

    if (candleFlameRef.current) {
      tableCandleProps.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 0.056, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        candleFlameRef.current!.setMatrixAt(i, dummy.matrix);
      });
      candleFlameRef.current.instanceMatrix.needsUpdate = true;
    }

    if (drinkCupRef.current) {
      let cIdx = 0;
      tableCandleProps.forEach((t) => {
        if (!t.hasCup) return;
        dummy.position.set(t.x + t.cupDx, t.y + 0.055, t.z + t.cupDz);
        dummy.rotation.set(0, cIdx * 0.8, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        drinkCupRef.current!.setMatrixAt(cIdx++, dummy.matrix);
      });
      drinkCupRef.current.instanceMatrix.needsUpdate = true;
    }

    if (hammockPineRef.current) {
      hammockAndEaveDecor.pineFronds.forEach((f, i) => {
        dummy.position.copy(f.pos);
        dummy.rotation.set(0.28, f.rotY, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        hammockPineRef.current!.setMatrixAt(i, dummy.matrix);
      });
      hammockPineRef.current.instanceMatrix.needsUpdate = true;
    }

    if (hammockFairyRef.current) {
      hammockAndEaveDecor.fairyPts.forEach((f, i) => {
        dummy.position.copy(f.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        hammockFairyRef.current!.setMatrixAt(i, dummy.matrix);
      });
      hammockFairyRef.current.instanceMatrix.needsUpdate = true;
    }

    // GPU-Instanced Woven Bamboo Awning Lanterns (4 draw calls instead of 84!)
    if (lanternWireRef.current && lanternCapRef.current && lanternBellyRef.current && lanternTasselRef.current) {
      hangingLanterns.forEach((l, i) => {
        const s = l.scale;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(l.pos[0], l.pos[1] + (l.wireLen * 0.5 + 0.16) * s, l.pos[2]);
        dummy.scale.set(s, l.wireLen * s, s);
        dummy.updateMatrix();
        lanternWireRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.pos[0], l.pos[1] + 0.16 * s, l.pos[2]);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        lanternCapRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.pos[0], l.pos[1], l.pos[2]);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        lanternBellyRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.pos[0], l.pos[1] - 0.24 * s, l.pos[2]);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        lanternTasselRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lanternWireRef.current.instanceMatrix.needsUpdate = true;
      lanternCapRef.current.instanceMatrix.needsUpdate = true;
      lanternBellyRef.current.instanceMatrix.needsUpdate = true;
      lanternTasselRef.current.instanceMatrix.needsUpdate = true;
    }

    // GPU-Instanced Hanging 5-Point Golden Stars (2 draw calls instead of 36!)
    if (starWireRef.current && starBodyRef.current && !isDay) {
      hammockAndEaveDecor.stars.forEach((st, i) => {
        const s = st.scale;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(st.pos[0], st.pos[1] + (st.wireLen * 0.5 + 0.08) * s, st.pos[2]);
        dummy.scale.set(s, st.wireLen * s, s);
        dummy.updateMatrix();
        starWireRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(st.pos[0], st.pos[1], st.pos[2]);
        dummy.rotation.set(0, i * 0.45, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        starBodyRef.current!.setMatrixAt(i, dummy.matrix);
      });
      starWireRef.current.instanceMatrix.needsUpdate = true;
      starBodyRef.current.instanceMatrix.needsUpdate = true;
    }

    // GPU-Instanced Wreath Rings, Crimson Bows & Holiday Baubles (4 draw calls total instead of 80!)
    if (wreathRingRef.current && wreathBowRef.current) {
      wreaths.forEach((w, idx) => {
        dummy.position.set(...w.pos);
        dummy.rotation.set(0, w.rotY, 0);
        dummy.scale.setScalar(w.s);
        dummy.updateMatrix();
        wreathRingRef.current!.setMatrixAt(idx, dummy.matrix);
        wreathBowRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      wreathRingRef.current.instanceMatrix.needsUpdate = true;
      wreathBowRef.current.instanceMatrix.needsUpdate = true;
    }
    if (wreathGoldBaubleRef.current && wreathRedBaubleRef.current) {
      let gIdx = 0;
      let rIdx = 0;
      wreaths.forEach((w) => {
        const cy = Math.cos(w.rotY);
        const sy = Math.sin(w.rotY);
        for (let b = 0; b < 6; b++) {
          const a = (b / 6) * Math.PI * 2 + 0.52;
          const lx = Math.cos(a) * 0.26 * w.s;
          const ly = Math.sin(a) * 0.26 * w.s;
          const lz = 0.072 * w.s;
          dummy.position.set(w.pos[0] + lx * cy + lz * sy, w.pos[1] + ly, w.pos[2] - lx * sy + lz * cy);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(w.s);
          dummy.updateMatrix();
          if (b % 2 === 0) wreathGoldBaubleRef.current!.setMatrixAt(gIdx++, dummy.matrix);
          else wreathRedBaubleRef.current!.setMatrixAt(rIdx++, dummy.matrix);
        }
      });
      wreathGoldBaubleRef.current.instanceMatrix.needsUpdate = true;
      wreathRedBaubleRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [fairyArchTree, flowerGardens, tableCandleProps, hammockAndEaveDecor, hangingLanterns, wreaths, isDay]);

  useEffect(() => {
    return () => {
      chalkboardTex.dispose();
      bambooLanternTex.dispose();
      candyCaneTex.dispose();
      flowerPuffGeo.dispose();
      starOrnamentGeo.dispose();
      botanicalSprayGeo.dispose();
      hammockSprayGeo.dispose();
      flowerLeafMat.dispose();
      archLeafMat.dispose();
      hammockLeafMat.dispose();
      wreathMat.dispose();
      fairyArchTree.trunkGeo.dispose();
      fairyArchTree.sideGeo.dispose();
      candyCaneGeo.dispose();
      wreathRingGeo.dispose();
      wreathBowGeo.dispose();
    };
  }, [
    chalkboardTex,
    bambooLanternTex,
    candyCaneTex,
    flowerPuffGeo,
    starOrnamentGeo,
    botanicalSprayGeo,
    hammockSprayGeo,
    flowerLeafMat,
    archLeafMat,
    hammockLeafMat,
    wreathMat,
    fairyArchTree,
    candyCaneGeo,
    wreathRingGeo,
    wreathBowGeo,
  ]);

  // Gentle Tam Đảo mountain-breeze sway on the crimson silk wish ribbons
  useFrame(({ clock }) => {
    if (!ribbonGroupRef.current) return;
    const t = clock.elapsedTime;
    ribbonGroupRef.current.children.forEach((child, idx) => {
      child.rotation.z = Math.sin(t * 1.45 + idx * 0.65) * 0.09;
    });
  });

  const cupCount = useMemo(() => tableCandleProps.filter((t) => t.hasCup).length, [tableCandleProps]);

  return (
    <group name="VenueDecorationsLush">
      {/* === 1. ICONIC FAIRY-WRAPPED ARCHING COURTYARD TREE + 21 FLUTTERING RED WISH RIBBONS === */}
      <group name="FairyArchingTree">
        {/* Rustic timber planter collar grounding the tree trunk cleanly to the slate courtyard */}
        <mesh position={[4.72, 0.14, -4.65]} castShadow receiveShadow>
          <cylinderGeometry args={[0.36, 0.42, 0.28, 12]} />
          <meshStandardMaterial color="#4B3725" roughness={0.86} />
        </mesh>
        <mesh geometry={fairyArchTree.trunkGeo} castShadow>
          <meshStandardMaterial
            map={textures.barkMap}
            roughness={0.92}
            color={isDay ? '#6B523D' : '#3E2D20'}
          />
        </mesh>
        <mesh geometry={fairyArchTree.sideGeo} castShadow>
          <meshStandardMaterial
            map={textures.barkMap}
            roughness={0.92}
            color={isDay ? '#644C38' : '#38281C'}
          />
        </mesh>
        {/* Hundreds of sparkling warm champagne-gold micro-LEDs coiled up the tree trunk & arching limb! */}
        {!isDay && (
          <instancedMesh
            ref={archBulbsRef}
            args={[undefined, undefined, fairyArchTree.bulbs.length]}
            frustumCulled={false}
          >
            <sphereGeometry args={[0.017, 6, 6]} />
            <meshStandardMaterial
              color="#FFFDF0"
              emissive="#FFD474"
              emissiveIntensity={2.35}
              toneMapped={false}
            />
          </instancedMesh>
        )}
        {/* Living Tam Đảo foliage boughs framing the upper arching crown with volumetric botanical shader */}
        <instancedMesh
          ref={archLeavesRef}
          args={[botanicalSprayGeo, undefined, fairyArchTree.archLeaves.length]}
          material={archLeafMat}
          frustumCulled={false}
          receiveShadow
        />
        {/* 21 Fluttering Crimson & Vermilion Silk Wish Ribbons hanging along the arching limb */}
        <group ref={ribbonGroupRef}>
          {fairyArchTree.ribbons.map((rb, idx) => (
            <group key={idx} position={rb.pos} rotation={[0, rb.rotY, 0]}>
              <mesh position={[0, -rb.len * 0.5, 0]}>
                <planeGeometry args={[0.046, rb.len]} />
                <meshStandardMaterial
                  color={rb.color}
                  emissive={isDay ? '#000000' : '#580D16'}
                  emissiveIntensity={isDay ? 0 : 0.32}
                  roughness={0.6}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* === 2. FESTIVE HOLIDAY & PHOTO-OP ENSEMBLE OUTSIDE MƠ MÀNG COFFEE (Wrapped Gifts, Candy Canes, Bells & Giant Silver Sphere!) === */}
      <group name="MoMangCoffeeHolidayEnsemble">
        {/* Stacked festive wrapped gift boxes clustered tightly around MoMangChristmasPine ([6.75, 0.02, -4.35]) */}
        {[
          { pos: [7.24, 0.16, -4.45] as [number, number, number], size: [0.34, 0.32, 0.34] as [number, number, number], rotY: 0.25, col: '#B51A2B', rib: '#F4CE6A' },
          { pos: [7.12, 0.13, -3.96] as [number, number, number], size: [0.28, 0.26, 0.28] as [number, number, number], rotY: -0.4, col: '#1D5636', rib: '#E8B951' },
          { pos: [7.25, 0.42, -4.42] as [number, number, number], size: [0.22, 0.2, 0.22] as [number, number, number], rotY: 0.65, col: '#EFE5D0', rib: '#C41E30' },
          { pos: [7.28, 0.15, -4.86] as [number, number, number], size: [0.32, 0.3, 0.3] as [number, number, number], rotY: 0.18, col: '#D4A036', rib: '#A81828' },
          { pos: [6.42, 0.11, -4.82] as [number, number, number], size: [0.24, 0.22, 0.24] as [number, number, number], rotY: -0.22, col: '#A8182A', rib: '#FFF3D4' },
        ].map((g, idx) => (
          <group key={`gift-${idx}`} position={g.pos} rotation={[0, g.rotY, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={g.size} />
              <meshStandardMaterial color={g.col} roughness={0.62} metalness={0.08} />
            </mesh>
            <mesh>
              <boxGeometry args={[g.size[0] + 0.012, g.size[1] + 0.012, 0.04]} />
              <meshStandardMaterial color={g.rib} roughness={0.34} metalness={0.48} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.04, g.size[1] + 0.012, g.size[2] + 0.012]} />
              <meshStandardMaterial color={g.rib} roughness={0.34} metalness={0.48} />
            </mesh>
            <mesh position={[0, g.size[1] * 0.5 + 0.03, 0]}>
              <torusGeometry args={[0.048, 0.014, 6, 12]} />
              <meshStandardMaterial color={g.rib} roughness={0.32} metalness={0.55} />
            </mesh>
          </group>
        ))}

        {/* Twin Oversized Striped Candy Canes flanking MoMangChristmasPine (exact detail in Photo 3!) */}
        <mesh geometry={candyCaneGeo} position={[7.08, 0.02, -3.98]} rotation={[0.08, -0.8, 0.14]} castShadow>
          <meshStandardMaterial map={candyCaneTex} roughness={0.42} metalness={0.06} />
        </mesh>
        <mesh geometry={candyCaneGeo} position={[7.22, 0.02, -4.92]} rotation={[-0.06, -2.2, -0.1]} scale={0.86} castShadow>
          <meshStandardMaterial map={candyCaneTex} roughness={0.42} metalness={0.06} />
        </mesh>

        {/* Sculpted Glowing Brushed-Gold Twin Holiday Bells nestled beside the Peppermint Swirl */}
        <group position={[6.28, 0.42, -4.46]} rotation={[0, -1.25, 0]}>
          {[-0.12, 0.12].map((bx, bIdx) => (
            <group key={bIdx} position={[bx, 0, 0]} rotation={[0, 0, bIdx === 0 ? 0.24 : -0.24]}>
              <mesh castShadow>
                <coneGeometry args={[0.13, 0.26, 14]} />
                <meshStandardMaterial
                  color="#F2C85B"
                  emissive={isDay ? '#000000' : '#A66C14'}
                  emissiveIntensity={isDay ? 0 : 0.42}
                  roughness={0.28}
                  metalness={0.78}
                />
              </mesh>
              <mesh position={[0, -0.14, 0]}>
                <sphereGeometry args={[0.034, 8, 8]} />
                <meshStandardMaterial color="#FFE28C" roughness={0.25} metalness={0.82} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.14, 0.04]}>
            <boxGeometry args={[0.16, 0.08, 0.05]} />
            <meshStandardMaterial color="#C81E2E" roughness={0.52} />
          </mesh>
        </group>

        {/* Giant Mirror-Chrome Holiday Disco Ornament Sphere beside Selfie Mirror (World Mirror = [8.21, 1.18, -2.92]) */}
        <group position={[7.76, 0.02, -3.58]}>
          <mesh position={[0, 0.31, 0]} castShadow>
            <icosahedronGeometry args={[0.31, 3]} />
            <meshStandardMaterial
              color="#E8EEF6"
              roughness={0.07}
              metalness={0.95}
              emissive={isDay ? '#000000' : '#7C94B8'}
              emissiveIntensity={isDay ? 0 : 0.14}
            />
          </mesh>
          <mesh position={[0, 0.64, 0]}>
            <cylinderGeometry args={[0.068, 0.078, 0.075, 12]} />
            <meshStandardMaterial color="#D6A844" roughness={0.3} metalness={0.82} />
          </mesh>
        </group>
        {/* Twin Cozy Ground Glass Candle Lanterns flanking South side of Selfie Mirror (clear of bistro tables!) */}
        {[
          [7.8, 0.24, -2.18, 0.22, 0.48],
          [7.94, 0.17, -1.94, 0.16, 0.34],
        ].map(([lx, ly, lz, w, h], idx) => (
          <group key={`floor-lan-${idx}`} position={[lx, ly, lz]}>
            <mesh castShadow>
              <boxGeometry args={[w, h, w]} />
              <meshStandardMaterial
                color="#1C2028"
                roughness={0.48}
                metalness={0.68}
                transparent
                opacity={0.28}
              />
            </mesh>
            <mesh position={[0, h * 0.52, 0]}>
              <boxGeometry args={[w + 0.03, 0.035, w + 0.03]} />
              <meshStandardMaterial color="#181C22" roughness={0.44} metalness={0.78} />
            </mesh>
            <mesh position={[0, -h * 0.48, 0]}>
              <boxGeometry args={[w + 0.03, 0.04, w + 0.03]} />
              <meshStandardMaterial color="#181C22" roughness={0.44} metalness={0.78} />
            </mesh>
            {/* Warm glowing pillar candle inside glass lantern */}
            <mesh position={[0, -h * 0.14, 0]}>
              <cylinderGeometry args={[w * 0.26, w * 0.28, h * 0.54, 10]} />
              <meshStandardMaterial
                color="#FFF4D6"
                emissive={isDay ? '#000000' : '#FFBF54'}
                emissiveIntensity={isDay ? 0 : 1.75}
                roughness={0.6}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}

        {/* 4 Low Rustic Glowing Garden Bollard Pathway Lights framing the dark stepping-stone promenade */}
        {[
          [-2.15, 0.0, -5.45],
          [2.68, 0.0, -5.45],
          [-2.18, 0.0, -2.55],
          [2.72, 0.0, -2.55],
        ].map(([bx, by, bz], idx) => (
          <group key={`bollard-${idx}`} position={[bx, by, bz]}>
            <mesh position={[0, 0.22, 0]} castShadow>
              <boxGeometry args={[0.11, 0.44, 0.11]} />
              <meshStandardMaterial color="#3B291B" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.45, 0]}>
              <boxGeometry args={[0.145, 0.036, 0.145]} />
              <meshStandardMaterial color="#1D2026" roughness={0.5} metalness={0.65} />
            </mesh>
            <mesh position={[0, 0.37, 0]}>
              <boxGeometry args={[0.095, 0.11, 0.095]} />
              <meshStandardMaterial
                color="#FFF4D6"
                emissive={isDay ? '#000000' : '#FFCA62'}
                emissiveIntensity={isDay ? 0 : 1.85}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* === 3. RUSTIC WOODEN LAMP POST & HAND-LETTERED CHALKBOARD A-FRAME SIGN (Sunset Photo!) === */}
      {/* Positioned cleanly along the right promenade edge clear of stepping stones, bistro tables & A1 seats */}
      <group name="WalkwayLampAndChalkboard" position={[4.88, 0.0, -3.45]} rotation={[0, -0.58, 0]}>
        {/* Charming Timber Lantern Post with Warm Glowing Conical Shade */}
        <group position={[0, 0, 0]}>
          <mesh position={[0, 1.08, 0]} castShadow>
            <boxGeometry args={[0.1, 2.16, 0.1]} />
            <meshStandardMaterial color="#A88962" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.24, 0.12, 0.24]} />
            <meshStandardMaterial color="#382A1E" roughness={0.8} />
          </mesh>
          <mesh position={[0.24, 2.08, 0]} castShadow>
            <boxGeometry args={[0.56, 0.08, 0.08]} />
            <meshStandardMaterial color="#A88962" roughness={0.82} />
          </mesh>
          <mesh position={[0.14, 1.92, 0]} rotation={[0, 0, -0.78]}>
            <boxGeometry args={[0.055, 0.36, 0.055]} />
            <meshStandardMaterial color="#8E724E" roughness={0.82} />
          </mesh>
          {/* Hanging Conical Warm Metal Lampshade + Incandescent Bulb */}
          <mesh position={[0.42, 1.94, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 0.24, 4]} />
            <meshBasicMaterial color="#1A1E24" />
          </mesh>
          <mesh position={[0.42, 1.82, 0]} castShadow>
            <coneGeometry args={[0.15, 0.11, 14, 1, true]} />
            <meshStandardMaterial color="#25201B" roughness={0.44} metalness={0.62} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.42, 1.76, 0]}>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshStandardMaterial
              color="#FFF8E2"
              emissive={isDay ? '#000000' : '#FFD26E'}
              emissiveIntensity={isDay ? 0 : 2.35}
              toneMapped={isDay}
            />
          </mesh>
        </group>

        {/* Hand-Lettered Wooden A-Frame Chalkboard Easel ("Mơ Màng Show • Acoustic Night") */}
        <group position={[0.46, 0, 0.44]} rotation={[0, -0.28, 0]}>
          {/* Front leaning board */}
          <group position={[0, 0.56, 0.14]} rotation={[-0.19, 0, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.68, 1.06, 0.036]} />
              <meshStandardMaterial color="#6D4E31" roughness={0.78} />
            </mesh>
            <mesh position={[0, 0.04, 0.02]}>
              <planeGeometry args={[0.58, 0.84]} />
              <meshStandardMaterial
                map={chalkboardTex}
                emissiveMap={chalkboardTex}
                emissive={isDay ? '#000000' : '#FFE09E'}
                emissiveIntensity={isDay ? 0 : 0.24}
                roughness={0.86}
              />
            </mesh>
          </group>
          {/* Rear support frame */}
          <mesh position={[0, 0.56, -0.14]} rotation={[0.19, 0, 0]} castShadow>
            <boxGeometry args={[0.66, 1.04, 0.03]} />
            <meshStandardMaterial color="#583E26" roughness={0.82} />
          </mesh>
        </group>
      </group>

      {/* === 4. LUSH EVERGREEN CHRISTMAS WREATHS WITH RED BOWS & GPU-INSTANCED BAUBLES (4 draw calls instead of 80!) === */}
      <group name="FestivePineWreaths">
        <instancedMesh
          ref={wreathRingRef}
          args={[wreathRingGeo, wreathMat, wreaths.length]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={wreathBowRef}
          args={[wreathBowGeo, undefined, wreaths.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial color="#C81D30" roughness={0.54} />
        </instancedMesh>
        <instancedMesh ref={wreathGoldBaubleRef} args={[undefined, undefined, wreaths.length * 3]} frustumCulled={false}>
          <sphereGeometry args={[0.026, 6, 6]} />
          <meshStandardMaterial
            color="#E8B951"
            emissive={isDay ? '#000000' : '#FFD472'}
            emissiveIntensity={isDay ? 0 : 1.55}
            roughness={0.32}
            metalness={0.42}
            toneMapped={isDay}
          />
        </instancedMesh>
        <instancedMesh ref={wreathRedBaubleRef} args={[undefined, undefined, wreaths.length * 3]} frustumCulled={false}>
          <sphereGeometry args={[0.026, 6, 6]} />
          <meshStandardMaterial
            color="#C81E2E"
            emissive={isDay ? '#000000' : '#4A0A12'}
            emissiveIntensity={isDay ? 0 : 0.25}
            roughness={0.32}
            metalness={0.42}
          />
        </instancedMesh>
      </group>

      {/* === 5. GPU-INSTANCED WOVEN BAMBOO WARM PENDANT LANTERNS (4 draw calls instead of 84!) === */}
      <group name="BambooAwningLanterns">
        <instancedMesh ref={lanternWireRef} args={[undefined, undefined, hangingLanterns.length]} frustumCulled={false}>
          <cylinderGeometry args={[0.004, 0.004, 1, 4]} />
          <meshBasicMaterial color="#1A1E24" />
        </instancedMesh>
        <instancedMesh ref={lanternCapRef} args={[undefined, undefined, hangingLanterns.length]} frustumCulled={false}>
          <cylinderGeometry args={[0.06, 0.08, 0.035, 10]} />
          <meshStandardMaterial color="#241C14" roughness={0.62} />
        </instancedMesh>
        <instancedMesh ref={lanternBellyRef} args={[undefined, undefined, hangingLanterns.length]} frustumCulled={false}>
          <sphereGeometry args={[0.165, 12, 10]} />
          <meshStandardMaterial
            map={bambooLanternTex}
            emissiveMap={bambooLanternTex}
            color="#F2D8A6"
            emissive={isDay ? '#000000' : '#FFBF54'}
            emissiveIntensity={isDay ? 0 : 1.15}
            roughness={0.78}
            toneMapped
          />
        </instancedMesh>
        <instancedMesh ref={lanternTasselRef} args={[undefined, undefined, hangingLanterns.length]} frustumCulled={false}>
          <cylinderGeometry args={[0.012, 0.022, 0.18, 6]} />
          <meshStandardMaterial color="#D97B24" roughness={0.76} />
        </instancedMesh>
      </group>

      {/* === 6. GPU-INSTANCED GLOWING 5-POINT GOLDEN HOLIDAY STAR ORNAMENTS (2 draw calls instead of 36!) === */}
      {!isDay && (
        <group name="HangingGoldenStars">
          <instancedMesh ref={starWireRef} args={[undefined, undefined, hammockAndEaveDecor.stars.length]} frustumCulled={false}>
            <cylinderGeometry args={[0.003, 0.003, 1, 4]} />
            <meshBasicMaterial color="#8A94A6" transparent opacity={0.48} />
          </instancedMesh>
          <instancedMesh ref={starBodyRef} args={[starOrnamentGeo, undefined, hammockAndEaveDecor.stars.length]} frustumCulled={false}>
            <meshStandardMaterial
              color="#FFF6D6"
              emissive="#FFCB58"
              emissiveIntensity={1.38}
              roughness={0.28}
              metalness={0.45}
              toneMapped
            />
          </instancedMesh>
        </group>
      )}

      {/* === 7. LUSH INSTANCED PASTEL HYDRANGEA & VOLUMETRIC-SHADER BOTANICAL BEDS (2 draw calls total!) === */}
      <instancedMesh
        ref={flowerPuffRef}
        args={[flowerPuffGeo, undefined, flowerGardens.puffs.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#FFFFFF"
          emissive={isDay ? '#000000' : '#322038'}
          emissiveIntensity={isDay ? 0 : 0.16}
          roughness={0.88}
          metalness={0.0}
        />
      </instancedMesh>
      <instancedMesh
        ref={flowerLeafRef}
        args={[botanicalSprayGeo, undefined, flowerGardens.foliage.length]}
        material={flowerLeafMat}
        frustumCulled={false}
        receiveShadow
      />

      {/* === 8. INSTANCED WARM TABLETOP GLASS CANDLE LANTERNS & DRINKS ON AUDIENCE TABLES === */}
      <instancedMesh
        ref={candleGlassRef}
        args={[undefined, undefined, tableCandleProps.length]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.032, 0.028, 0.082, 8]} />
        <meshStandardMaterial
          color={isDay ? '#E2D8C8' : '#FFE4B0'}
          emissive={isDay ? '#000000' : '#FFB946'}
          emissiveIntensity={isDay ? 0 : 0.72}
          roughness={0.3}
          transparent
          opacity={0.78}
        />
      </instancedMesh>
      {!isDay && (
        <instancedMesh
          ref={candleFlameRef}
          args={[undefined, undefined, tableCandleProps.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.017, 6, 6]} />
          <meshStandardMaterial
            color="#FFFDF0"
            emissive="#FFD066"
            emissiveIntensity={cfg.ledStripIntensity * 1.15}
            toneMapped={false}
          />
        </instancedMesh>
      )}
      {cupCount > 0 && (
        <instancedMesh ref={drinkCupRef} args={[undefined, undefined, cupCount]} frustumCulled={false}>
          <cylinderGeometry args={[0.034, 0.024, 0.11, 8]} />
          <meshStandardMaterial color="#E6DFD2" roughness={0.36} metalness={0.05} />
        </instancedMesh>
      )}

      {/* === 9. CENTER LƯỚI VÕNG & BALCONY EVERGREEN GARLANDS WITH VOLUMETRIC BOTANICAL SHADER === */}
      <instancedMesh
        ref={hammockPineRef}
        args={[hammockSprayGeo, undefined, hammockAndEaveDecor.pineFronds.length]}
        material={hammockLeafMat}
        frustumCulled={false}
        receiveShadow
      />
      {!isDay && (
        <instancedMesh
          ref={hammockFairyRef}
          args={[undefined, undefined, hammockAndEaveDecor.fairyPts.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.014, 6, 6]} />
          <meshStandardMaterial
            color="#FFFDF2"
            emissive="#FFD372"
            emissiveIntensity={2.25}
            toneMapped={false}
          />
        </instancedMesh>
      )}
    </group>
  );
});
