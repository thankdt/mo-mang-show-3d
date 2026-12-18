import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';

/**
 * Helper: pushes a 3D rectangular steel strut/beam connecting world point A -> B into `target`.
 */
function pushBeam3D(
  target: THREE.BufferGeometry[],
  a: [number, number, number],
  b: [number, number, number],
  width: number,
  height: number
) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();
  if (len < 0.005) return;

  const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
  const geo = new THREE.BoxGeometry(width, height, len);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  target.push(geo);
}

/**
 * Helper: builds an authentic open-web black steel Warren/Pratt lattice truss between point A and B
 * (directly matching the exposed black steel box trusses visible in tour_video_03, 04, 05, 10!).
 * `depth` is the vertical depth of the truss (top chord at +depth/2, bottom chord at -depth/2).
 */
function pushSteelWarrenTruss(
  target: THREE.BufferGeometry[],
  a: [number, number, number],
  b: [number, number, number],
  {
    depth = 0.34,
    chordSize = 0.06,
    webSize = 0.036,
    bayLength = 0.95,
  }: { depth?: number; chordSize?: number; webSize?: number; bayLength?: number } = {}
) {
  const halfD = depth * 0.5;
  const topA: [number, number, number] = [a[0], a[1] + halfD, a[2]];
  const topB: [number, number, number] = [b[0], b[1] + halfD, b[2]];
  const botA: [number, number, number] = [a[0], a[1] - halfD, a[2]];
  const botB: [number, number, number] = [b[0], b[1] - halfD, b[2]];

  // Top & Bottom continuous steel box chords
  pushBeam3D(target, topA, topB, chordSize, chordSize);
  pushBeam3D(target, botA, botB, chordSize, chordSize);

  const span = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const bays = Math.max(2, Math.round(span / bayLength));

  const lerp3 = (p: [number, number, number], q: [number, number, number], t: number): [number, number, number] => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t,
  ];

  for (let i = 0; i <= bays; i++) {
    const t = i / bays;
    const tp = lerp3(topA, topB, t);
    const bp = lerp3(botA, botB, t);
    // Vertical web post at every bay node
    pushBeam3D(target, bp, tp, webSize, webSize);

    if (i < bays) {
      const tNext = (i + 1) / bays;
      const tpNext = lerp3(topA, topB, tNext);
      const bpNext = lerp3(botA, botB, tNext);
      // Alternating diagonal Warren web braces
      if (i % 2 === 0) {
        pushBeam3D(target, bp, tpNext, webSize * 0.92, webSize * 0.92);
      } else {
        pushBeam3D(target, tp, bpNext, webSize * 0.92, webSize * 0.92);
      }
    }
  }
}

/**
 * Helper: builds a realistic pleated retractable terracotta-orange canvas awning bay with
 * accordion folds, subtle gravity sag between wire tracks, and scalloped wavy hanging valance flaps
 * (matching survey_video_08/09/12/14, photo 40 & tour_video_02/03/05!).
 */
function createRetractableOrangeBayGeometry({
  width,
  length,
  slopeRise,
  pleatCount,
  valanceDrop = 0.24,
  addFrontValance = true,
  addSideValances = true,
}: {
  width: number;
  length: number;
  slopeRise: number;
  pleatCount: number;
  valanceDrop?: number;
  addFrontValance?: boolean;
  addSideValances?: boolean;
}): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Main pleated accordion canvas membrane
  const segX = 18;
  const segZ = Math.max(12, pleatCount * 5);
  const mainGeo = new THREE.PlaneGeometry(width, length, segX, segZ);
  mainGeo.rotateX(-Math.PI / 2);
  const pos = mainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = (x + width * 0.5) / width; // 0 = front (toward stage), 1 = rear (uphill)
    const v = (z + length * 0.5) / length;
    const pleat = Math.abs(Math.sin(v * Math.PI * pleatCount)) * -0.145;
    const sagX = Math.sin(u * Math.PI) * -0.045;
    pos.setY(i, u * slopeRise + pleat + sagX);
  }
  mainGeo.computeVertexNormals();
  parts.push(mainGeo);

  // 2. Scalloped wavy front valance skirt facing stage (x = -width / 2)
  if (addFrontValance) {
    const vSegs = Math.max(24, pleatCount * 4);
    const valGeo = new THREE.PlaneGeometry(length, valanceDrop, vSegs, 2);
    valGeo.rotateY(-Math.PI / 2);
    const vp = valGeo.attributes.position;
    for (let i = 0; i < vp.count; i++) {
      const z = vp.getZ(i);
      const y = vp.getY(i);
      const t = (z + length * 0.5) / length;
      const isBottom = y < 0;
      const scallop = isBottom ? -Math.abs(Math.sin(t * Math.PI * pleatCount * 1.5)) * 0.08 : 0;
      vp.setX(i, -width * 0.5);
      vp.setY(i, y - valanceDrop * 0.5 + scallop);
    }
    valGeo.computeVertexNormals();
    parts.push(valGeo);
  }

  // 3. Scalloped wavy side valance skirts along open bay edges (z = +-length / 2, clearly visible in photo 40 & survey_video_08!)
  if (addSideValances) {
    const sSegs = 28;
    for (const side of [-1, 1]) {
      const sGeo = new THREE.PlaneGeometry(width, valanceDrop * 0.9, sSegs, 2);
      const sp = sGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const x = sp.getX(i);
        const y = sp.getY(i);
        const u = (x + width * 0.5) / width;
        const isBottom = y < 0;
        const scallop = isBottom ? -Math.abs(Math.sin(u * Math.PI * 10)) * 0.065 : 0;
        sp.setY(i, u * slopeRise + y - valanceDrop * 0.45 + scallop);
        sp.setZ(i, side * (length * 0.5));
      }
      sGeo.computeVertexNormals();
      parts.push(sGeo);
    }
  }

  return mergeStaticGeos(parts);
}

/**
 * Helper: builds the iconic 5-Bay Curved White Arched Canopy with continuous glowing LED front rim
 * directly above Floor 2 Center Grandstand E1–E5 (matching tour_video_01_3s.jpg, tour_video_05_26s.jpg & gallery-07!).
 */
function buildCurvedWhiteLedCanopyGeometry() {
  const bayCount = 5;
  const totalWidth = 19.2; // x = -9.3..+9.9 centered around x = 0.3
  const xStart = -9.3;
  const bayW = totalWidth / bayCount;
  const zFront = 6.72; // Starts cleanly behind E0 orange front row (z = 5.95 stays open-air!)
  const zRear = 12.62; // Covers all white-chair rows E1–E5 cleanly!
  const yFrontSpring = 8.48;
  const yRearSpring = 9.72;
  const archRise = 0.56;

  const membraneParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  const ledParts: THREE.BufferGeometry[] = [];

  for (let b = 0; b < bayCount; b++) {
    const bx0 = xStart + b * bayW;
    const bxMid = bx0 + bayW * 0.5;
    const bx1 = bx0 + bayW;

    // 1. Curved convex vaulted translucent white membrane for this bay
    const segU = 18;
    const segV = 10;
    const g = new THREE.PlaneGeometry(bayW - 0.04, zRear - zFront, segU, segV);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i); // -bayW/2 .. +bayW/2
      const lz = pos.getZ(i); // -(depth/2) .. +(depth/2)
      const u = (lx + bayW * 0.5) / bayW; // 0..1 across arch
      const v = (lz + (zRear - zFront) * 0.5) / (zRear - zFront); // 0 = front (toward stage), 1 = rear
      const archY = Math.sin(u * Math.PI) * archRise;
      const baseY = THREE.MathUtils.lerp(yFrontSpring, yRearSpring, v);
      pos.setXYZ(i, bxMid + lx, baseY + archY, zFront + v * (zRear - zFront));
    }
    g.computeVertexNormals();
    membraneParts.push(g);

    // 2. Curved black steel arch ribs at front, mid & rear of every bay
    for (const vRib of [0.0, 0.35, 0.7, 1.0]) {
      const rz = THREE.MathUtils.lerp(zFront, zRear, vRib);
      const ryBase = THREE.MathUtils.lerp(yFrontSpring, yRearSpring, vRib);
      const ribPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 16; s++) {
        const u = s / 16;
        ribPts.push(new THREE.Vector3(bx0 + u * bayW, ryBase + Math.sin(u * Math.PI) * archRise - 0.025, rz));
      }
      const curve = new THREE.CatmullRomCurve3(ribPts);
      steelParts.push(new THREE.TubeGeometry(curve, 18, vRib === 0 || vRib === 1 ? 0.036 : 0.024, 6, false));

      // Continuous glowing warm-white LED tube tracing the sweeping front arch lip (tour_video_01 & 05!)
      if (vRib === 0.0) {
        const ledPts = ribPts.map((p) => new THREE.Vector3(p.x, p.y - 0.028, p.z - 0.025));
        ledParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 22, 0.026, 6, false));
      }
    }

    // 3. Longitudinal valley purlin beams along bay gutters
    pushBeam3D(steelParts, [bx0, yFrontSpring - 0.03, zFront], [bx0, yRearSpring - 0.03, zRear], 0.075, 0.09);
    if (b === bayCount - 1) {
      pushBeam3D(steelParts, [bx1, yFrontSpring - 0.03, zFront], [bx1, yRearSpring - 0.03, zRear], 0.075, 0.09);
    }

    // 4. Mid-bay curved arch tie rod & subtle longitudinal steel ridge rail
    pushBeam3D(
      steelParts,
      [bxMid, yFrontSpring + archRise - 0.03, zFront],
      [bxMid, yRearSpring + archRise - 0.03, zRear],
      0.04,
      0.045
    );
    // Horizontal steel tension tie chord at front arch spring
    pushBeam3D(steelParts, [bx0, yFrontSpring - 0.04, zFront + 0.04], [bx1, yFrontSpring - 0.04, zFront + 0.04], 0.032, 0.032);
  }

  // 5. Slim black steel columns supporting the white canopy valleys (rear parapet + outer flanks + discreet back-aisle stanchions -> 0 sightline block!)
  for (let i = 0; i <= bayCount; i++) {
    const cx = xStart + i * bayW;
    // Rear column anchored solidly onto E5 rear parapet wall (y = 7.40 -> yRearSpring 9.72)
    pushBeam3D(steelParts, [cx, 7.38, zRear - 0.06], [cx, yRearSpring, zRear - 0.06], 0.085, 0.085);
    // Front valley stanchions ONLY on outer East/West flanks & behind E1/E2 aisle transitions (keeps E0-E5 panoramic!)
    if (i === 0 || i === bayCount) {
      pushBeam3D(steelParts, [cx, 4.92, zFront + 0.06], [cx, yFrontSpring, zFront + 0.06], 0.1, 0.1);
      // Angled knee brace up into gutter beam
      pushBeam3D(steelParts, [cx, yFrontSpring - 0.85, zFront + 0.06], [cx, yFrontSpring + 0.16, zFront + 1.05], 0.05, 0.05);
    } else if (i === 2 || i === 3) {
      // Discreet slim stanchions tucked in the natural seat-aisle seam at z = 9.40 (between E3/E4 aisles)
      const midY = THREE.MathUtils.lerp(yFrontSpring, yRearSpring, (9.4 - zFront) / (zRear - zFront));
      pushBeam3D(steelParts, [cx, 6.32, 9.4], [cx, midY, 9.4], 0.075, 0.075);
      // Angled cantilever strut reaching cleanly forward to carry front arch valley without blocking E0/E1!
      pushBeam3D(steelParts, [cx, midY - 0.82, 9.4], [cx, yFrontSpring - 0.04, zFront + 0.35], 0.048, 0.048);
    }
  }

  return {
    membraneGeo: mergeStaticGeos(membraneParts),
    steelGeo: mergeStaticGeos(steelParts),
    ledGeo: mergeStaticGeos(ledParts),
  };
}

/**
 * Helper: builds sculpted curved S-wave wooden lounge benches for Khu B4
 * (100% faithful to tour_video_06_32s.jpg — matches exact B4 seat coordinates y = 2.26 & y = 2.64 in seatsData.ts!).
 */
function createZoneB4CurvedBenches() {
  const segs = 40;
  const xStart = -5.4;
  const xEnd = 6.95;

  const buildTier = (zBase: number, zBack: number, yTop: number, yBase: number) => {
    const frontPts: Array<{ x: number; z: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = THREE.MathUtils.lerp(xStart, xEnd, t);
      const wave = Math.sin(t * Math.PI * 2) * 0.15;
      frontPts.push({ x, z: zBase + wave });
    }

    const shape = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      if (i === 0) shape.moveTo(frontPts[i].x, -frontPts[i].z);
      else shape.lineTo(frontPts[i].x, -frontPts[i].z);
    }
    shape.lineTo(xEnd, -zBack);
    shape.lineTo(xStart, -zBack);
    shape.closePath();

    const h = yTop - yBase;
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: h - 0.036, bevelEnabled: false, curveSegments: segs });
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, yBase, 0);

    // Non-degenerate planar/tri-planar UVs for vertical pine slats & bench seat planks
    const setWoodUvs = (g: THREE.BufferGeometry) => {
      const pos = g.attributes.position;
      const norm = g.attributes.normal;
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        if (Math.abs(norm.getY(i)) > 0.5) {
          uv.setXY(i, pos.getX(i) * 0.42, pos.getZ(i) * 0.42);
        } else {
          uv.setXY(i, (pos.getX(i) + pos.getZ(i) * 0.35) * 0.72, pos.getY(i) * 1.6);
        }
      }
      uv.needsUpdate = true;
    };
    setWoodUvs(bodyGeo);

    // Overhanging warm pine seat-cap bullnose lip (+3.5cm overhang)
    const capShape = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      if (i === 0) capShape.moveTo(frontPts[i].x, -(frontPts[i].z - 0.036));
      else capShape.lineTo(frontPts[i].x, -(frontPts[i].z - 0.036));
    }
    capShape.lineTo(xEnd, -zBack);
    capShape.lineTo(xStart, -zBack);
    capShape.closePath();

    const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: 0.038, bevelEnabled: false, curveSegments: segs });
    capGeo.rotateX(-Math.PI / 2);
    capGeo.translate(0, yTop - 0.038, 0);
    setWoodUvs(capGeo);

    // Continuous recessed warm LED cove strip right beneath the curved overhanging seat lip!
    const ledPts = frontPts.map((p) => new THREE.Vector3(p.x, yTop - 0.048, p.z - 0.018));
    const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 54, 0.014, 6, false);

    return { bodyGeo, capGeo, ledGeo };
  };

  // Footrest step + Tier 1 bench (y = 2.26, seats B4-01..20) + Tier 2 bench (y = 2.64, seats B4-21..41)
  const step0 = buildTier(9.58, 10.12, 1.98, 1.82);
  const tier1 = buildTier(10.02, 11.2, 2.26, 1.84);
  const tier2 = buildTier(11.16, 12.56, 2.64, 2.18);

  return {
    bodiesGeo: mergeStaticGeos([step0.bodyGeo, tier1.bodyGeo, tier2.bodyGeo]),
    capsGeo: mergeStaticGeos([step0.capGeo, tier1.capGeo, tier2.capGeo]),
    ledsGeo: mergeStaticGeos([step0.ledGeo, tier1.ledGeo, tier2.ledGeo]),
  };
}

/**
 * Helper: builds 6 sculpted tiered cylindrical woven rattan/bamboo cage pendant lamps for Khu B4
 * (100% faithful to tour_video_06_32s.jpg — 3 merged draw calls total!).
 */
function createB4BambooCageLamps() {
  const cageParts: THREE.BufferGeometry[] = [];
  const cordParts: THREE.BufferGeometry[] = [];
  const bulbParts: THREE.BufferGeometry[] = [];

  const lampXs = [-3.9, -2.0, -0.1, 1.8, 3.7, 5.6];
  const lampZ = 10.72;
  const ceilingY = 4.56;
  const lampY = 3.94;

  for (const lx of lampXs) {
    // Black ceiling canopy + suspension cord
    cordParts.push(placeGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.028, 10), [lx, ceilingY - 0.014, lampZ]));
    cordParts.push(placeGeo(new THREE.CylinderGeometry(0.005, 0.005, ceilingY - lampY - 0.14, 4), [lx, (ceilingY + lampY + 0.14) * 0.5, lampZ]));

    // Tiered cylindrical woven rattan/bamboo cage (outer wide tier + upper & lower collars + vertical bamboo slats)
    const tiers = [
      { dy: 0.15, r: 0.115, h: 0.13 },
      { dy: 0.02, r: 0.215, h: 0.24 },
      { dy: -0.15, r: 0.11, h: 0.12 },
    ];
    for (const tr of tiers) {
      // Top & bottom horizontal bamboo hoops
      cageParts.push(placeGeo(new THREE.TorusGeometry(tr.r, 0.007, 6, 18), [lx, lampY + tr.dy + tr.h * 0.48, lampZ], [Math.PI / 2, 0, 0]));
      cageParts.push(placeGeo(new THREE.TorusGeometry(tr.r, 0.007, 6, 18), [lx, lampY + tr.dy - tr.h * 0.48, lampZ], [Math.PI / 2, 0, 0]));
      // 12 vertical bamboo cage ribs around circumference
      const ribs = tr.r > 0.18 ? 14 : 10;
      for (let rIdx = 0; rIdx < ribs; rIdx++) {
        const a = (rIdx / ribs) * Math.PI * 2;
        cageParts.push(
          placeGeo(
            new THREE.CylinderGeometry(0.0045, 0.0045, tr.h, 4),
            [lx + Math.cos(a) * tr.r, lampY + tr.dy, lampZ + Math.sin(a) * tr.r]
          )
        );
      }
    }

    // Inner glowing warm translucent amber diffuser cylinder core + Edison filament bulb
    bulbParts.push(placeGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.34, 12), [lx, lampY + 0.01, lampZ]));
  }

  return {
    cageGeo: mergeStaticGeos(cageParts),
    cordGeo: mergeStaticGeos(cordParts),
    bulbGeo: mergeStaticGeos(bulbParts),
  };
}

/**
 * MƠ MÀNG SHOW — ACCURATE FIELD-VERIFIED ROOF, BLACK STEEL TRUSSES, CURVED WHITE LED CANOPY,
 * INTER-FLOOR STRUCTURAL CEILINGS & ZONE B4 WOOD CEILING / RATTAN LIGHTING SYSTEM.
 *
 * Calibrated directly against `video_01_thuc-dia-mo-mang-show.mp4`, `momang-venue-tour.mp4`,
 * and field capture photos 07, 13, 19, 21, 22, 28, 29, 30, 31, 37, 38, 39, 40, 41, 43, 44, 45.
 */
export const RoofAndSteelSystem = memo(function RoofAndSteelSystem() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const S = VENUE_CONFIG.stageCenter;

  // =========================================================================
  // 1. MASTER BLACK STEEL COLUMNS, GIRDERS, WARREN TRUSSES, CABLE TRACKS & INTER-FLOOR CEILING GRIDS
  //    (Merged cleanly into 2 GPU draw calls: Structural Black Steel + Galvanized Steel Guide Cables!)
  // =========================================================================
  const { masterSteelGeo, tensionCablesGeo, ceilingBulbsGeo } = useMemo(() => {
    const steel: THREE.BufferGeometry[] = [];
    const cables: THREE.BufferGeometry[] = [];
    const bulbs: THREE.BufferGeometry[] = [];

    // -----------------------------------------------------------------------
    // A. ZONE D3–D10 (RIGHT GRANDSTAND) — FULL BLACK STEEL GANTRY & WARREN TRUSSES
    //    Matches tour_video_03, tour_video_04, photo 40 & survey_video_08/09!
    // -----------------------------------------------------------------------
    const dFrontX = 8.02;
    const dRearX = 17.42;
    const dFrontY = 7.72; // +3.76m clear airy headroom above D3 (3.96m) & wide open sky sightline from D10!
    const dRearY = 11.66; // +3.48m clear headroom above D10 (8.18m)!
    const dNorthZ = -13.78;
    const dMidZ = -6.12; // Exact center aisle split between seats 12 & 13!
    const dSouthZ = 0.62;

    // Rear heavy black steel columns grounded onto East retaining wall behind D10 (y = 8.15 -> 11.65)
    for (const cz of [dNorthZ, -10.0, dMidZ, -2.75, dSouthZ]) {
      pushBeam3D(steel, [dRearX, 8.12, cz], [dRearX, dRearY + 0.16, cz], 0.13, 0.13);
      steel.push(placeGeo(new THREE.BoxGeometry(0.24, 0.08, 0.24), [dRearX, 8.16, cz]));
    }
    // Front black steel columns strictly on North & South outer flanks (zero sightline block for D3–D10!)
    // + iconic North cliff V-braced speaker pole seen on right edge of photo 40 & survey_video_08/09!
    for (const cz of [dNorthZ, dSouthZ]) {
      pushBeam3D(steel, [dFrontX, 3.92, cz], [dFrontX, dFrontY + 0.16, cz], 0.13, 0.13);
      steel.push(placeGeo(new THREE.BoxGeometry(0.24, 0.08, 0.24), [dFrontX, 3.96, cz]));
      // Angled V-brace struts supporting front longitudinal Warren truss
      pushBeam3D(steel, [dFrontX, dFrontY - 1.25, cz], [dFrontX + 1.55, dFrontY + 0.62, cz], 0.065, 0.065);
      // Mid-span outer flank column grounded on stepped cheek wall
      const midX = (dFrontX + dRearX) * 0.5;
      const midY = (dFrontY + dRearY) * 0.5;
      pushBeam3D(steel, [midX, 6.08, cz], [midX, midY + 0.12, cz], 0.11, 0.11);
    }
    // Iconic diagonal guy-brace strut at North cliff corner (photo 40 right side!)
    pushBeam3D(steel, [dFrontX, 6.25, dNorthZ], [dFrontX + 2.4, dFrontY + 0.96, dNorthZ], 0.045, 0.045);

    // Longitudinal black steel Warren lattice trusses running full length of Zone D (front & rear!)
    pushSteelWarrenTruss(steel, [dFrontX, dFrontY, dNorthZ], [dFrontX, dFrontY, dSouthZ], {
      depth: 0.36,
      chordSize: 0.065,
      webSize: 0.036,
      bayLength: 1.0,
    });
    pushSteelWarrenTruss(steel, [dRearX, dRearY, dNorthZ], [dRearX, dRearY, dSouthZ], {
      depth: 0.36,
      chordSize: 0.065,
      webSize: 0.036,
      bayLength: 1.0,
    });

    // 3 Transverse sloped black steel Warren trusses (North flank, signature Center Aisle split truss, South flank!)
    for (const tz of [dNorthZ, dMidZ, dSouthZ]) {
      pushSteelWarrenTruss(steel, [dFrontX, dFrontY, tz], [dRearX, dRearY, tz], {
        depth: 0.34,
        chordSize: 0.06,
        webSize: 0.034,
        bayLength: 0.98,
      });
    }
    // Intermediate slim steel rafter guide tracks + parallel retractable awning wire cables across both bays
    for (const iz of [-11.85, -9.95, -8.05, -4.35, -2.65, -0.95]) {
      pushBeam3D(steel, [dFrontX, dFrontY + 0.12, iz], [dRearX, dRearY + 0.12, iz], 0.042, 0.052);
      pushBeam3D(cables, [dFrontX, dFrontY + 0.02, iz], [dRearX, dRearY + 0.02, iz], 0.01, 0.01);
    }

    // -----------------------------------------------------------------------
    // B. ZONE E0–E5 (CENTER UPPER GRANDSTAND) — HIGH BLACK STEEL WARREN TRUSS GANTRY
    //    Above the curved white LED canopy (matching tour_video_05_26s.jpg & survey_video_12/13/14!)
    // -----------------------------------------------------------------------
    const eLeftX = -9.46;
    const eRightX = 10.02;
    const eFrontZ = 6.32;
    const eRearZ = 12.66;
    const eFrontY = 10.55;
    const eRearY = 12.15;

    // Tall outer-flank & rear black steel gantry columns (grounded on E0–E5 side & rear retaining walls!)
    for (const cx of [eLeftX, eRightX]) {
      pushBeam3D(steel, [cx, 4.92, eFrontZ], [cx, eFrontY + 0.18, eFrontZ], 0.13, 0.13);
      pushBeam3D(steel, [cx, 7.4, eRearZ], [cx, eRearY + 0.18, eRearZ], 0.13, 0.13);
      // Angled corner knee brace
      pushBeam3D(steel, [cx, eFrontY - 1.15, eFrontZ], [cx, eFrontY + 0.28, eFrontZ + 1.35], 0.06, 0.06);
    }
    for (const cx of [-4.6, 0.3, 5.2]) {
      pushBeam3D(steel, [cx, 7.4, eRearZ], [cx, eRearY + 0.18, eRearZ], 0.12, 0.12);
    }

    // 19.5m Front & Rear exposed black steel Warren lattice box trusses spanning E0–E5 (tour_video_05!)
    pushSteelWarrenTruss(steel, [eLeftX, eFrontY, eFrontZ], [eRightX, eFrontY, eFrontZ], {
      depth: 0.38,
      chordSize: 0.068,
      webSize: 0.036,
      bayLength: 1.02,
    });
    pushSteelWarrenTruss(steel, [eLeftX, eRearY, eRearZ], [eRightX, eRearY, eRearZ], {
      depth: 0.36,
      chordSize: 0.064,
      webSize: 0.035,
      bayLength: 1.02,
    });
    // 3 Transverse sloped black steel Warren trusses dividing E0–E5 upper gantry cleanly into 2 bays!
    for (const tx of [eLeftX, 0.3, eRightX]) {
      pushSteelWarrenTruss(steel, [tx, eFrontY, eFrontZ], [tx, eRearY, eRearZ], {
        depth: 0.32,
        chordSize: 0.056,
        webSize: 0.032,
        bayLength: 0.96,
      });
    }
    // Steel wire tracks for the upper retractable orange awning bays over E0–E5
    for (const wx of [-7.0, -4.6, -2.2, 2.7, 5.1, 7.5]) {
      pushBeam3D(cables, [wx, eFrontY + 0.02, eFrontZ], [wx, eRearY + 0.02, eRearZ], 0.01, 0.01);
    }

    // -----------------------------------------------------------------------
    // C. ZONE E7–E12 (LEFT FLOOR 3 GRANDSTAND) — EXPOSED BLACK STEEL GANTRY & TRUSSES
    //    Matches tour_video_02_9s.jpg & survey_video_14_245s.jpg!
    // -----------------------------------------------------------------------
    const wFrontX = -13.52;
    const wRearX = -20.44;
    const wFrontY = 9.28; // +3.20m clear headroom above E7 (6.08m)!
    const wRearY = 11.98; // +3.00m clear headroom above E12 (8.98m)!
    const wNorthZ = -0.04;
    const wMidZ = 4.86;
    const wSouthZ = 9.74;

    for (const cz of [wNorthZ, 3.25, 6.5, wSouthZ]) {
      pushBeam3D(steel, [wRearX, 8.95, cz], [wRearX, wRearY + 0.16, cz], 0.125, 0.125);
    }
    for (const cz of [wNorthZ, wSouthZ]) {
      pushBeam3D(steel, [wFrontX, 6.06, cz], [wFrontX, wFrontY + 0.16, cz], 0.125, 0.125);
      // Diagonal knee brace on outer North/South frames (survey_video_14 right side!)
      pushBeam3D(steel, [wFrontX, wFrontY - 1.1, cz], [wFrontX - 1.35, wFrontY + 0.52, cz], 0.058, 0.058);
    }
    // Front & Rear longitudinal black steel Warren lattice trusses on Left Wing
    pushSteelWarrenTruss(steel, [wFrontX, wFrontY, wNorthZ], [wFrontX, wFrontY, wSouthZ], {
      depth: 0.34,
      chordSize: 0.06,
      webSize: 0.034,
      bayLength: 0.98,
    });
    pushSteelWarrenTruss(steel, [wRearX, wRearY, wNorthZ], [wRearX, wRearY, wSouthZ], {
      depth: 0.34,
      chordSize: 0.06,
      webSize: 0.034,
      bayLength: 0.98,
    });
    // 3 Transverse sloped black steel trusses dividing Left Wing into 2 distinct orange awning bays (tour_video_02!)
    for (const tz of [wNorthZ, wMidZ, wSouthZ]) {
      pushSteelWarrenTruss(steel, [wFrontX, wFrontY, tz], [wRearX, wRearY, tz], {
        depth: 0.32,
        chordSize: 0.056,
        webSize: 0.032,
        bayLength: 0.92,
      });
    }
    for (const wz of [1.6, 3.2, 6.5, 8.1]) {
      pushBeam3D(cables, [wFrontX, wFrontY + 0.02, wz], [wRearX, wRearY + 0.02, wz], 0.01, 0.01);
    }

    // -----------------------------------------------------------------------
    // D. STAGE-FLANKING BLACK STEEL PA & LIGHTING TRUSS TOWERS (OPEN-AIR STAGE!)
    //    Matches gallery-01.jpg, gallery-05-twilight-wide.jpg & tour_video_04/10!
    // -----------------------------------------------------------------------
    const stageTowerL: [number, number, number] = [S.x - 4.35, S.y - 0.12, S.z - 1.55];
    const stageTowerR: [number, number, number] = [S.x + 4.35, S.y - 0.12, S.z - 1.55];
    const towerH = 4.65;
    for (const [tx, ty, tz] of [stageTowerL, stageTowerR]) {
      // Twin-post narrow black steel box truss vertical mast (open-air silhouette, zero view obstruction!)
      pushBeam3D(steel, [tx, ty, tz - 0.14], [tx, ty + towerH, tz - 0.14], 0.055, 0.055);
      pushBeam3D(steel, [tx, ty, tz + 0.14], [tx, ty + towerH, tz + 0.14], 0.055, 0.055);
      for (let k = 0; k < 8; k++) {
        const y0 = ty + (k / 8) * towerH;
        const y1 = ty + ((k + 1) / 8) * towerH;
        pushBeam3D(steel, [tx, y0, tz - 0.14], [tx, y0, tz + 0.14], 0.03, 0.03);
        pushBeam3D(
          steel,
          [tx, y0, k % 2 === 0 ? tz - 0.14 : tz + 0.14],
          [tx, y1, k % 2 === 0 ? tz + 0.14 : tz - 0.14],
          0.026,
          0.026
        );
      }
      // Top cantilevered speaker/lighting rig arm extending slightly inward toward stage
      const inward = tx < S.x ? 0.65 : -0.65;
      pushBeam3D(steel, [tx, ty + towerH, tz], [tx + inward, ty + towerH, tz + 0.35], 0.06, 0.06);
      pushBeam3D(steel, [tx, ty + towerH - 0.65, tz], [tx + inward, ty + towerH, tz + 0.35], 0.038, 0.038);
    }

    // -----------------------------------------------------------------------
    // E. EXPOSED INTER-FLOOR STRUCTURAL CEILING BEAMS & PURLINS (Requirement #4!)
    //    1. Under Floor 2 E0–E5 (Ceiling of B1–B3 — Photos 29, 31, 45)
    //    2. Under Floor 2 D3–D10 (Ceiling of Khu C & A7–A9 — tour_video_08 & Photo 41)
    //    3. Under Floor 3 E7–E12 (Ceiling of B7–B12 — tour_video_09 & Photo 43)
    //    4. Over B5–B6 Balcony (Photo 21 & 38)
    // -----------------------------------------------------------------------
    // 1. B1–B3 Exposed Black Steel Ceiling Grid under Floor 2 (y = 4.62m, z = 5.35..9.55)
    for (const bx of [-8.85, -5.85, -2.85, 0.3, 3.45, 6.45, 8.85]) {
      pushBeam3D(steel, [bx, 4.62, 5.32], [bx, 4.62, 9.56], 0.11, 0.15);
    }
    for (let bz = 5.45; bz <= 9.52; bz += 0.82) {
      pushBeam3D(steel, [-9.4, 4.66, bz], [9.6, 4.66, bz], 0.055, 0.08);
    }
    // Diagonal steel knee braces at B1–B3 front outer columns
    pushBeam3D(steel, [-8.85, 3.85, 5.45], [-7.95, 4.62, 5.45], 0.055, 0.055);
    pushBeam3D(steel, [8.85, 3.85, 5.45], [7.95, 4.62, 5.45], 0.055, 0.055);

    // 2. Exposed Black Steel Purlin Ceiling & Knee Braces under Zone D3–D10 above A7–A9 / Khu C (tour_video_08 & photo 41!)
    // Main transverse girders projecting slightly outward from Zone D deck (x = 7.15..12.65, y = 3.74m)
    for (const gz of [-13.6, -11.7, -9.8, -7.9, -6.0]) {
      pushBeam3D(steel, [6.95, 3.74, gz], [12.65, 3.74, gz], 0.1, 0.14);
    }
    // Dense parallel longitudinal black steel roof purlins (exact signature look of tour_video_08 & photo 41!)
    for (let px = 7.05; px <= 8.05; px += 0.25) {
      pushBeam3D(steel, [px, 3.8, -13.75], [px, 3.8, -5.9], 0.036, 0.05);
    }
    // 45° diagonal steel knee braces on front columns of Zone D
    pushBeam3D(steel, [7.95, 3.12, -13.78], [7.95, 3.76, -13.05], 0.055, 0.055);
    pushBeam3D(steel, [7.95, 3.12, 0.2], [7.95, 3.76, -0.55], 0.055, 0.055);
    // Warm tungsten ceiling string bulbs lining the exposed purlin overhang above A7–A9
    for (let bi = 0; bi < 10; bi++) {
      const bz = -13.2 + (bi / 9) * 7.0;
      bulbs.push(placeGeo(new THREE.SphereGeometry(0.034, 8, 8), [7.42, 3.64, bz]));
    }

    // 3. Exposed Black Steel Stepped Underside & I-Beam Grid under Floor 3 E7–E12 above B7–B12 (tour_video_09 & photo 43!)
    for (const bz of [-2.6, 0.1, 2.8, 5.5, 8.2]) {
      pushBeam3D(steel, [-13.46, 5.8, bz], [-20.38, 5.8, bz], 0.11, 0.15);
    }
    for (let bx = -13.7; bx >= -20.2; bx -= 0.72) {
      pushBeam3D(steel, [bx, 5.86, -2.65], [bx, 5.86, 6.7], 0.045, 0.075);
    }
    // Warm glowing tungsten ceiling bulbs hanging neatly beneath B7–B12's black steel beams (photo 43 & tour_video_09!)
    for (const bx of [-14.4, -16.8, -19.0]) {
      for (const bz of [-1.4, 0.8, 3.0, 5.2]) {
        bulbs.push(placeGeo(new THREE.SphereGeometry(0.038, 8, 8), [bx, 5.66, bz]));
      }
    }

    // 4. B5–B6 Balcony Overhead Black Steel Frame & Purlin Lattice (photo 21 & 38!)
    for (const bx of [-12.6, -10.4, -8.2, -6.0]) {
      pushBeam3D(steel, [bx, 4.78, -0.08], [bx, 4.78, 2.72], 0.09, 0.12);
    }
    for (let bz = 0.0; bz <= 2.68; bz += 0.34) {
      pushBeam3D(steel, [-12.7, 4.84, bz], [-5.85, 4.84, bz], 0.032, 0.045);
    }
    // Outer support stanchions on B5–B6 carrying its overhead steel frame
    pushBeam3D(steel, [-12.6, 2.42, -0.04], [-12.6, 4.82, -0.04], 0.095, 0.095);
    pushBeam3D(steel, [-6.0, 2.42, -0.04], [-6.0, 4.82, -0.04], 0.095, 0.095);

    return {
      masterSteelGeo: mergeStaticGeos(steel),
      tensionCablesGeo: mergeStaticGeos(cables),
      ceilingBulbsGeo: mergeStaticGeos(bulbs),
    };
  }, [S.x, S.y, S.z]);

  // =========================================================================
  // 2. SEGMENTED RETRACTABLE ORANGE AWNING BAYS (Requirement #2!)
  //    Replaces the 3 oversized monolithic terracotta blocks with accurate
  //    multi-bay pleated orange canvas clusters matching the real survey videos!
  // =========================================================================
  const orangeAwningsGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];

    // 1. Zone D3–D10: TWO SEPARATE RETRACTABLE PLEATED BAYS split cleanly at center aisle z = -6.12 (photo 40 & survey_video_08/09!)
    //    - North Bay (seats 1–12): z = -13.68 .. -6.34 (length 7.34m)
    //    - South Bay (seats 13–23): z = -5.90 .. +0.52 (length 6.42m)
    const dBayNorth = createRetractableOrangeBayGeometry({
      width: 9.18,
      length: 7.32,
      slopeRise: 3.92,
      pleatCount: 11,
      valanceDrop: 0.24,
    });
    parts.push(placeGeo(dBayNorth, [12.78, 7.8, -10.01]));

    const dBaySouth = createRetractableOrangeBayGeometry({
      width: 9.18,
      length: 6.42,
      slopeRise: 3.92,
      pleatCount: 10,
      valanceDrop: 0.24,
    });
    parts.push(placeGeo(dBaySouth, [12.78, 7.8, -2.69]));

    // 2. Zone E0–E5 Upper Gantry: TWO COMPACT PARKED / PARTIALLY-RETRACTED ORANGE AWNING BAYS tucked cleanly along the rear steel truss
    //    (matching tour_video_05_26s.jpg & tour_video_02_9s.jpg — exposes the soaring black steel Warren truss, wire tracks & showcases all 5 curved white LED canopies below!)
    const eUpperBayW = createRetractableOrangeBayGeometry({
      width: 2.05,
      length: 8.85,
      slopeRise: 0.54,
      pleatCount: 14,
      valanceDrop: 0.22,
    });
    parts.push(placeGeo(eUpperBayW, [-4.58, 11.64, 11.54], [0, -Math.PI / 2, 0]));

    const eUpperBayE = createRetractableOrangeBayGeometry({
      width: 2.05,
      length: 8.85,
      slopeRise: 0.54,
      pleatCount: 14,
      valanceDrop: 0.22,
    });
    parts.push(placeGeo(eUpperBayE, [5.18, 11.64, 11.54], [0, -Math.PI / 2, 0]));

    // 3. Zone E7–E12 Left High Grandstand: TWO SEGMENTED RETRACTABLE BAYS split at z = 4.86, leaving front black steel Warren truss & cables clearly visible (tour_video_02 & survey_video_14!)
    const wBayNorth = createRetractableOrangeBayGeometry({
      width: 5.75,
      length: 4.68,
      slopeRise: 2.26,
      pleatCount: 9,
      valanceDrop: 0.22,
    });
    parts.push(placeGeo(wBayNorth, [-17.48, 9.74, 2.41], [0, Math.PI, 0]));

    const wBaySouth = createRetractableOrangeBayGeometry({
      width: 5.75,
      length: 4.68,
      slopeRise: 2.26,
      pleatCount: 9,
      valanceDrop: 0.22,
    });
    parts.push(placeGeo(wBaySouth, [-17.48, 9.74, 7.31], [0, Math.PI, 0]));

    return mergeStaticGeos(parts);
  }, []);

  // =========================================================================
  // 3. CURVED WHITE ARCHED CANOPY WITH GLOWING LED RIM OVER E1–E5 (Requirement #3!)
  // =========================================================================
  const whiteCurvedCanopy = useMemo(() => buildCurvedWhiteLedCanopyGeometry(), []);

  // =========================================================================
  // 4. ZONE B4 WOOD PLANK CEILING, TRANSOM FRAME, CURVED WOOD BENCHES & BAMBOO CAGE LAMPS (Requirement #5!)
  // =========================================================================
  const b4Benches = useMemo(() => createZoneB4CurvedBenches(), []);
  const b4Lamps = useMemo(() => createB4BambooCageLamps(), []);

  const b4TransomSteelGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    // Black steel transom frame at z = 9.58 separating B4 wood ceiling from B1–B3 lantern hall (tour_video_06!)
    pushBeam3D(parts, [-5.6, 4.54, 9.58], [7.15, 4.54, 9.58], 0.08, 0.08);
    pushBeam3D(parts, [-5.6, 3.82, 9.58], [7.15, 3.82, 9.58], 0.065, 0.065);
    for (const mx of [-5.5, -2.4, 0.75, 3.9, 7.05]) {
      pushBeam3D(parts, [mx, 3.82, 9.58], [mx, 4.56, 9.58], 0.065, 0.065);
    }
    // Back-wall matte black spotlight track rail & 8 angled spotlight cans grazing B4 mural wall (tour_video_06!)
    pushBeam3D(parts, [-5.2, 4.44, 12.22], [6.8, 4.44, 12.22], 0.04, 0.04);
    for (let i = 0; i < 8; i++) {
      const sx = -4.6 + (i / 7) * 10.8;
      parts.push(
        placeGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.14, 8), [sx, 4.34, 12.28], [0.48, 0, 0])
      );
    }
    return mergeStaticGeos(parts);
  }, []);

  useEffect(() => {
    return () => {
      masterSteelGeo.dispose();
      tensionCablesGeo.dispose();
      ceilingBulbsGeo.dispose();
      orangeAwningsGeo.dispose();
      whiteCurvedCanopy.membraneGeo.dispose();
      whiteCurvedCanopy.steelGeo.dispose();
      whiteCurvedCanopy.ledGeo.dispose();
      b4Benches.bodiesGeo.dispose();
      b4Benches.capsGeo.dispose();
      b4Benches.ledsGeo.dispose();
      b4Lamps.cageGeo.dispose();
      b4Lamps.cordGeo.dispose();
      b4Lamps.bulbGeo.dispose();
      b4TransomSteelGeo.dispose();
    };
  }, [
    masterSteelGeo,
    tensionCablesGeo,
    ceilingBulbsGeo,
    orangeAwningsGeo,
    whiteCurvedCanopy,
    b4Benches,
    b4Lamps,
    b4TransomSteelGeo,
  ]);

  const woodProps = {
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    roughnessMap: textures.woodRoughness,
    roughness: 0.62,
    metalness: 0.02,
  };

  return (
    <group name="MoMangRoofAndSteelSystemV2">
      {/* 1. MASTER BLACK STEEL COLUMNS, WARREN BOX TRUSSES, INTER-FLOOR PURLINS & STAGE TOWERS */}
      <mesh geometry={masterSteelGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#151921" roughness={0.44} metalness={0.8} />
      </mesh>
      <mesh geometry={tensionCablesGeo}>
        <meshStandardMaterial color="#465060" roughness={0.35} metalness={0.86} />
      </mesh>
      {!isDay && (
        <mesh geometry={ceilingBulbsGeo}>
          <meshStandardMaterial
            color="#FFF7E2"
            emissive="#FFC45E"
            emissiveIntensity={2.15}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* 2. ACCURATE MULTI-BAY RETRACTABLE PLEATED ORANGE CANVAS AWNINGS (ZERO MONOLITHIC SLABS!) */}
      <mesh geometry={orangeAwningsGeo} castShadow receiveShadow>
        <meshStandardMaterial
          color={isDay ? '#D46E36' : '#C86228'}
          emissive={isDay ? '#000000' : '#7C350E'}
          emissiveIntensity={isDay ? 0 : 0.34}
          roughness={0.88}
          metalness={0.0}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 3. ICONIC 5-BAY CURVED WHITE ARCHED CANOPY WITH BRIGHT WARM-WHITE LED RIM OVER E1–E5 */}
      <group name="CurvedWhiteLedCanopyE1E5">
        <mesh geometry={whiteCurvedCanopy.membraneGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color={isDay ? '#F4F5F7' : '#E2E6EE'}
            emissive={isDay ? '#000000' : '#6A707C'}
            emissiveIntensity={isDay ? 0 : 0.24}
            roughness={0.72}
            metalness={0.04}
            transparent
            opacity={0.92}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={whiteCurvedCanopy.steelGeo} castShadow>
          <meshStandardMaterial color="#151921" roughness={0.44} metalness={0.8} />
        </mesh>
        <mesh geometry={whiteCurvedCanopy.ledGeo}>
          <meshStandardMaterial
            color="#FFFDF5"
            emissive="#FFEAB8"
            emissiveIntensity={isDay ? 0.18 : 2.35}
            toneMapped={isDay}
          />
        </mesh>
      </group>

      {/* 4. AUTHENTIC ZONE B4 WARM PLANKED WOOD CEILING, TRANSOM, CURVED SLATTED BENCHES & BAMBOO CAGE LAMPS */}
      <group name="ZoneB4WoodCeilingAndLounge">
        {/* Warm natural pine planked ceiling panel covering B4 lounge alcove (z = 9.56..12.62, y = 4.58m!) */}
        <mesh position={[0.78, 4.58, 11.08]} receiveShadow>
          <boxGeometry args={[13.4, 0.08, 3.06]} />
          <meshStandardMaterial
            {...woodProps}
            color={isDay ? '#BE8F5E' : '#AC7C4B'}
            emissive={isDay ? '#000000' : '#4C2E12'}
            emissiveIntensity={isDay ? 0 : 0.3}
            roughness={0.54}
          />
        </mesh>
        {/* Black steel ceiling transom frame + back-wall mural spotlight rail */}
        <mesh geometry={b4TransomSteelGeo}>
          <meshStandardMaterial color="#161A22" roughness={0.44} metalness={0.78} />
        </mesh>

        {/* Sculpted S-Curved Warm Vertical-Slatted Wooden Lounge Benches + Bullnose Caps + Warm Cove LEDs */}
        <mesh geometry={b4Benches.bodiesGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={textures.slattedWoodMap}
            normalMap={textures.slattedWoodNormal}
            roughnessMap={textures.slattedWoodRoughness}
            color={isDay ? '#B38554' : '#9D7042'}
            roughness={0.72}
          />
        </mesh>
        <mesh geometry={b4Benches.capsGeo} castShadow receiveShadow>
          <meshStandardMaterial {...woodProps} color={isDay ? '#C29362' : '#AD7F4F'} roughness={0.54} />
        </mesh>
        <mesh geometry={b4Benches.ledsGeo}>
          <meshStandardMaterial
            color="#FFF0C8"
            emissive="#FFB644"
            emissiveIntensity={isDay ? 0.14 : cfg.ledStripIntensity * 1.15}
            toneMapped={isDay}
          />
        </mesh>

        {/* 6 Tiered Cylindrical Woven Bamboo/Rattan Cage Pendant Lamps (tour_video_06_32s.jpg!) */}
        <mesh geometry={b4Lamps.cordGeo}>
          <meshStandardMaterial color="#15181F" roughness={0.52} metalness={0.7} />
        </mesh>
        <mesh geometry={b4Lamps.cageGeo} castShadow>
          <meshStandardMaterial
            color="#9C6E3B"
            emissive={isDay ? '#000000' : '#4C2D0F'}
            emissiveIntensity={isDay ? 0 : 0.28}
            roughness={0.78}
          />
        </mesh>
        <mesh geometry={b4Lamps.bulbGeo}>
          <meshStandardMaterial
            color="#FFF5D6"
            emissive="#FFAD3A"
            emissiveIntensity={isDay ? 0.18 : 2.3}
            toneMapped={isDay}
          />
        </mesh>
      </group>
    </group>
  );
});
