/**
 * Mơ Màng Show Tam Đảo — Real Binary GLB 3D Asset Builder
 * Builds high-craft procedural 3D meshes (chairs, beanbags, bench cushions, stage monitors,
 * drink tables, hanging lanterns) with proper normals, UVs, and PBR materials and exports
 * valid GLTF 2.0 binary (.glb) assets into /public/models/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../../public/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Minimal FileReader polyfill for Node.js so Three.js GLTFExporter outputs clean binary GLB
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((ab) => {
          this.result = ab;
          if (typeof this.onloadend === 'function') this.onloadend({ target: this });
          if (typeof this.onload === 'function') this.onload({ target: this });
        })
        .catch((err) => {
          if (typeof this.onerror === 'function') this.onerror(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((ab) => {
          const b64 = Buffer.from(ab).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          if (typeof this.onloadend === 'function') this.onloadend({ target: this });
          if (typeof this.onload === 'function') this.onload({ target: this });
        })
        .catch((err) => {
          if (typeof this.onerror === 'function') this.onerror(err);
        });
    }
  };
}

const exporter = new GLTFExporter();

function exportGLB(object3d, filename) {
  return new Promise((resolve, reject) => {
    exporter.parse(
      object3d,
      (result) => {
        const outPath = path.join(OUT_DIR, filename);
        const buf = Buffer.from(result);
        fs.writeFileSync(outPath, buf);
        console.log(`  [GLB] ${filename} (${(buf.length / 1024).toFixed(1)} KB)`);
        resolve(outPath);
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

/**
 * Helper: Build a thick double-sided sculpted lofted shell surface from (u, v) => Vector3
 * u in [0,1] (left to right), v in [0,1] (front knee lip -> seat -> lumbar -> top backrest)
 */
function buildThickShellGeometry(evalPoint, uSegs = 20, vSegs = 26, thickness = 0.016) {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const topPts = [];
  const botPts = [];
  const uvs = [];

  for (let j = 0; j < rows; j++) {
    const v = j / vSegs;
    for (let i = 0; i < cols; i++) {
      const u = i / uSegs;
      topPts.push(evalPoint(u, v));
      uvs.push(u, v);
    }
  }

  // Compute approximate surface normals via finite differences to offset backside cleanly
  const eps = 0.01;
  for (let j = 0; j < rows; j++) {
    const v = j / vSegs;
    for (let i = 0; i < cols; i++) {
      const u = i / uSegs;
      const p = topPts[j * cols + i];
      const pu = evalPoint(Math.min(1, u + eps), v).sub(evalPoint(Math.max(0, u - eps), v));
      const pv = evalPoint(u, Math.min(1, v + eps)).sub(evalPoint(u, Math.max(0, v - eps)));
      const n = new THREE.Vector3().crossVectors(pv, pu).normalize();
      botPts.push(p.clone().addScaledVector(n, -thickness));
    }
  }

  const positions = [];
  const uvArr = [];
  const indices = [];

  for (let k = 0; k < topPts.length; k++) {
    positions.push(topPts[k].x, topPts[k].y, topPts[k].z);
    uvArr.push(uvs[k * 2], uvs[k * 2 + 1]);
  }
  const offset = topPts.length;
  for (let k = 0; k < botPts.length; k++) {
    positions.push(botPts[k].x, botPts[k].y, botPts[k].z);
    uvArr.push(uvs[k * 2], uvs[k * 2 + 1]);
  }

  // Front face
  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Back face (reversed winding)
  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = offset + j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Stitch perimeter edges (front lip, top rim, left side, right side)
  for (let i = 0; i < uSegs; i++) {
    // v = 0 front edge
    const t0 = i;
    const t1 = i + 1;
    const b0 = offset + t0;
    const b1 = offset + t1;
    indices.push(t0, t1, b0, t1, b1, b0);
    // v = 1 top edge
    const tt0 = vSegs * cols + i;
    const tt1 = tt0 + 1;
    const bb0 = offset + tt0;
    const bb1 = offset + tt1;
    indices.push(tt0, bb0, tt1, tt1, bb0, bb1);
  }
  for (let j = 0; j < vSegs; j++) {
    // u = 0 left edge
    const t0 = j * cols;
    const t1 = (j + 1) * cols;
    const b0 = offset + t0;
    const b1 = offset + t1;
    indices.push(t0, b0, t1, t1, b0, b1);
    // u = 1 right edge
    const rt0 = j * cols + uSegs;
    const rt1 = (j + 1) * cols + uSegs;
    const rb0 = offset + rt0;
    const rb1 = offset + rt1;
    indices.push(rt0, rt1, rb0, rt1, rb1, rb0);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// ---- 1. MOLDED ORANGE POLYPROPYLENE SHELL CHAIR (A1-A2, A6, D1-D10, E0, E7-E12, C) ----
async function buildOrangeShellChair() {
  const group = new THREE.Group();
  group.name = 'ChairOrangeShell';

  const shellMat = new THREE.MeshStandardMaterial({
    name: 'OrangeShellPlastic',
    color: new THREE.Color('#E85A1B'),
    roughness: 0.34,
    metalness: 0.04,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    name: 'DarkSteelFrame',
    color: new THREE.Color('#1E232A'),
    roughness: 0.42,
    metalness: 0.78,
  });

  // Ergonomic profile: front knee waterfall -> scooped seat -> curved lumbar -> rounded tapered top
  const profileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.395, 0.245), // rolled front lip
    new THREE.Vector3(0, 0.435, 0.195), // front seat thigh support
    new THREE.Vector3(0, 0.415, 0.045), // seat center scoop
    new THREE.Vector3(0, 0.428, -0.105), // rear hip curve
    new THREE.Vector3(0, 0.525, -0.175), // lower lumbar transition
    new THREE.Vector3(0, 0.675, -0.205), // mid-back support
    new THREE.Vector3(0, 0.815, -0.235), // upper backrest rounded top
  ]);

  const shellGeom = buildThickShellGeometry((u, v) => {
    const p = profileCurve.getPoint(v);
    const s = u * 2 - 1; // [-1, 1]
    // Taper width smoothly toward top of backrest and slightly at front lip
    let halfWidth = 0.225;
    if (v > 0.5) {
      const bt = (v - 0.5) / 0.5;
      halfWidth = 0.225 - bt * bt * 0.058;
    } else if (v < 0.12) {
      halfWidth = 0.21 + (v / 0.12) * 0.015;
    }
    // Round the very top & front corners organically
    const cornerRound = Math.sqrt(Math.max(0.18, 1 - Math.pow(Math.max(0, (v - 0.85) / 0.15) * Math.abs(s), 2)));
    const x = s * halfWidth * cornerRound;

    // Lateral bucket wrap-around cupping (deeper in lumbar/back, subtle in seat)
    const cup = s * s;
    const zCup = v > 0.42 ? cup * 0.058 : 0;
    const yCup = v <= 0.48 ? cup * 0.022 : 0;
    const topArch = v > 0.86 ? -cup * 0.032 * ((v - 0.86) / 0.14) : 0;

    return new THREE.Vector3(x, p.y + yCup + topArch, p.z + zCup);
  }, 18, 22, 0.014);

  const shellMesh = new THREE.Mesh(shellGeom, shellMat);
  shellMesh.name = 'Shell';
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  group.add(shellMesh);

  // Under-seat mounting plate + 4 splayed tubular steel legs + cross rails
  const mountPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.22), metalMat);
  mountPlate.position.set(0, 0.398, 0.02);
  group.add(mountPlate);

  const legSpecs = [
    [new THREE.Vector3(-0.14, 0.395, 0.14), new THREE.Vector3(-0.20, 0.0, 0.20)],
    [new THREE.Vector3(0.14, 0.395, 0.14), new THREE.Vector3(0.20, 0.0, 0.20)],
    [new THREE.Vector3(-0.14, 0.395, -0.10), new THREE.Vector3(-0.21, 0.0, -0.21)],
    [new THREE.Vector3(0.14, 0.395, -0.10), new THREE.Vector3(0.21, 0.0, -0.21)],
  ];

  for (const [top, bot] of legSpecs) {
    const legCurve = new THREE.LineCurve3(top, bot);
    const legMesh = new THREE.Mesh(new THREE.TubeGeometry(legCurve, 4, 0.011, 8, false), metalMat);
    group.add(legMesh);
  }
  // X-brace steel stretcher for structural realism
  const braceA = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(-0.17, 0.18, 0.17), new THREE.Vector3(0.175, 0.18, -0.16)), 2, 0.007, 6, false),
    metalMat
  );
  const braceB = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0.17, 0.18, 0.17), new THREE.Vector3(-0.175, 0.18, -0.16)), 2, 0.007, 6, false),
    metalMat
  );
  group.add(braceA, braceB);

  await exportGLB(group, 'chair-orange-shell.glb');
}

// ---- 2. WHITE ORNATE SWIRL-BACK CHAIR (A4-A5, B1-B3, B5-B12, E1-E5 — exact from real video!) ----
async function buildWhiteOrnateChair() {
  const group = new THREE.Group();
  group.name = 'ChairWhiteOrnate';

  const whiteMat = new THREE.MeshStandardMaterial({
    name: 'WhitePaintedResinMetal',
    color: new THREE.Color('#F2EFE9'),
    roughness: 0.38,
    metalness: 0.14,
  });

  // Contoured rounded seat pan
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.19, -0.16);
  seatShape.quadraticCurveTo(-0.21, 0.15, -0.15, 0.21);
  seatShape.quadraticCurveTo(0, 0.24, 0.15, 0.21);
  seatShape.quadraticCurveTo(0.21, 0.15, 0.19, -0.16);
  seatShape.quadraticCurveTo(0, -0.20, -0.19, -0.16);

  const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 10,
  });
  seatGeo.rotateX(Math.PI / 2);
  const seatMesh = new THREE.Mesh(seatGeo, whiteMat);
  seatMesh.position.set(0, 0.45, 0.01);
  group.add(seatMesh);

  // Outer arched ornate backrest frame
  const outerBackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.185, 0.44, -0.155),
    new THREE.Vector3(-0.195, 0.66, -0.185),
    new THREE.Vector3(-0.135, 0.855, -0.215),
    new THREE.Vector3(0.0, 0.905, -0.222),
    new THREE.Vector3(0.135, 0.855, -0.215),
    new THREE.Vector3(0.195, 0.66, -0.185),
    new THREE.Vector3(0.185, 0.44, -0.155),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(outerBackCurve, 28, 0.014, 8, false), whiteMat));

  // Signature twin Victorian heart-swirl filigree scrolls inside backrest!
  for (const dir of [-1, 1]) {
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.03, 0.46, -0.16),
      new THREE.Vector3(dir * 0.06, 0.60, -0.182),
      new THREE.Vector3(dir * 0.145, 0.72, -0.198),
      new THREE.Vector3(dir * 0.105, 0.82, -0.21),
      new THREE.Vector3(dir * 0.02, 0.77, -0.205),
      new THREE.Vector3(dir * 0.075, 0.66, -0.19),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(scrollCurve, 20, 0.009, 6, false), whiteMat));
  }
  // Center vertical spine
  const centerSpine = new THREE.LineCurve3(
    new THREE.Vector3(0, 0.46, -0.16),
    new THREE.Vector3(0, 0.895, -0.22)
  );
  group.add(new THREE.Mesh(new THREE.TubeGeometry(centerSpine, 6, 0.009, 6, false), whiteMat));

  // 4 gently curved legs + side & front/back rails
  const legs = [
    [new THREE.Vector3(-0.175, 0.435, 0.165), new THREE.Vector3(-0.195, 0.0, 0.19)],
    [new THREE.Vector3(0.175, 0.435, 0.165), new THREE.Vector3(0.195, 0.0, 0.19)],
    [new THREE.Vector3(-0.175, 0.435, -0.155), new THREE.Vector3(-0.205, 0.0, -0.205)],
    [new THREE.Vector3(0.175, 0.435, -0.155), new THREE.Vector3(0.205, 0.0, -0.205)],
  ];
  for (const [a, b] of legs) {
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 4, 0.012, 8, false), whiteMat));
  }
  const rails = [
    [new THREE.Vector3(-0.185, 0.18, 0.178), new THREE.Vector3(0.185, 0.18, 0.178)],
    [new THREE.Vector3(-0.192, 0.18, -0.182), new THREE.Vector3(0.192, 0.18, -0.182)],
    [new THREE.Vector3(-0.185, 0.18, 0.178), new THREE.Vector3(-0.192, 0.18, -0.182)],
    [new THREE.Vector3(0.185, 0.18, 0.178), new THREE.Vector3(0.192, 0.18, -0.182)],
  ];
  for (const [a, b] of rails) {
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, 0.008, 6, false), whiteMat));
  }

  await exportGLB(group, 'chair-white-ornate.glb');
}

// ---- 3. FOLDING DIRECTOR / CAMPING CHAIR (Khu A7-A9 — seen in real video 00:44!) ----
async function buildDirectorFoldChair() {
  const group = new THREE.Group();
  group.name = 'ChairDirectorFold';

  const frameMat = new THREE.MeshStandardMaterial({
    name: 'AnodizedAluminum',
    color: new THREE.Color('#272B33'),
    roughness: 0.36,
    metalness: 0.72,
  });
  const canvasMat = new THREE.MeshStandardMaterial({
    name: 'DarkCharcoalCanvas',
    color: new THREE.Color('#23272F'),
    roughness: 0.84,
    metalness: 0.02,
  });
  const woodArmMat = new THREE.MeshStandardMaterial({
    name: 'OiledHardwoodArm',
    color: new THREE.Color('#8B5A32'),
    roughness: 0.48,
    metalness: 0.04,
  });

  // Left & Right X-fold legs + vertical back posts + armrests
  for (const sx of [-1, 1]) {
    const x = sx * 0.24;
    const tubes = [
      [new THREE.Vector3(x, 0.0, 0.21), new THREE.Vector3(x, 0.42, -0.17)],
      [new THREE.Vector3(x, 0.0, -0.20), new THREE.Vector3(x, 0.42, 0.18)],
      [new THREE.Vector3(x, 0.42, -0.17), new THREE.Vector3(x, 0.80, -0.23)],
      [new THREE.Vector3(x, 0.42, 0.18), new THREE.Vector3(x, 0.60, 0.17)],
    ];
    for (const [a, b] of tubes) {
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, 0.011, 8, false), frameMat));
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.39), woodArmMat);
    arm.position.set(x, 0.605, -0.02);
    group.add(arm);
  }

  // Gently dipped canvas seat
  const seatGeo = buildThickShellGeometry((u, v) => {
    const s = u * 2 - 1;
    const dip = (1 - s * s) * 0.026 * Math.sin(v * Math.PI);
    return new THREE.Vector3(s * 0.23, 0.425 - dip, 0.18 - v * 0.35);
  }, 10, 8, 0.009);
  group.add(new THREE.Mesh(seatGeo, canvasMat));

  // Taut canvas backrest sling
  const backGeo = buildThickShellGeometry((u, v) => {
    const s = u * 2 - 1;
    const curveZ = (1 - s * s) * 0.022;
    return new THREE.Vector3(s * 0.23, 0.50 + v * 0.29, -0.185 - v * 0.045 - curveZ);
  }, 10, 8, 0.009);
  group.add(new THREE.Mesh(backGeo, canvasMat));

  await exportGLB(group, 'chair-director-fold.glb');
}

// ---- 4. PLUSH BEANBAG LOUNGE CUSHION (Khu A3 & Khu Lưới Võng!) ----
async function buildBeanbagCushion() {
  const group = new THREE.Group();
  group.name = 'BeanbagCushion';

  const geo = new THREE.SphereGeometry(0.42, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rHoriz = Math.hypot(x, z);
    // Natural slouchy fabric creases & organic cloth slump (eliminates smooth glossy egg look!)
    const wrinkle =
      1 +
      Math.sin(ang * 5 + y * 9.0) * 0.048 +
      Math.cos(ang * 9 - y * 6.5) * 0.028 +
      Math.sin(ang * 3 + 0.7) * 0.036;
    x *= 1.12 * wrinkle;
    z *= 1.2 * wrinkle;
    if (y < 0) {
      y *= 0.36; // stable grounded cushion base settled into rope net
    } else {
      // Natural slumped lounge indentation in front-center + slouchy backrest ridge toward -z
      const seatDip = Math.exp(-Math.pow((z - 0.1) / 0.22, 2) - Math.pow(x / 0.26, 2)) * 0.11;
      const backLift = Math.max(0, -z / 0.44) * 0.28 * (1 + Math.sin(ang * 4) * 0.08);
      const sideFlop = Math.max(0, (rHoriz - 0.24) * 0.12);
      y = Math.max(0.02, y * 0.68 + backLift - seatDip - sideFlop);
    }
    pos.setXYZ(i, x, y + 0.15, z);
  }
  geo.computeVertexNormals();

  const fabricMat = new THREE.MeshStandardMaterial({
    name: 'BeanbagFabric',
    color: new THREE.Color('#FFFFFF'), // tinted per-instance in InstancedMesh!
    roughness: 0.96,
    metalness: 0.0,
  });
  group.add(new THREE.Mesh(geo, fabricMat));

  await exportGLB(group, 'beanbag-cushion.glb');
}

// ---- 5. KHU B4 TUFTED BENCH CUSHION UNIT ----
async function buildBenchCushionUnit() {
  const group = new THREE.Group();
  group.name = 'BenchCushionUnit';

  const mat = new THREE.MeshStandardMaterial({
    name: 'IndigoBenchFabric',
    color: new THREE.Color('#2E3E66'),
    roughness: 0.86,
    metalness: 0.0,
  });

  // Plump rounded floor seat pad
  const padGeo = new THREE.BoxGeometry(0.64, 0.11, 0.56, 8, 3, 8);
  const p = padGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const edgeX = Math.abs(x) / 0.32;
    const edgeZ = Math.abs(z) / 0.28;
    const puff = Math.cos(edgeX * Math.PI * 0.45) * Math.cos(edgeZ * Math.PI * 0.45);
    const tuft = Math.hypot(Math.abs(x) - 0.13, Math.abs(z) - 0.10) < 0.07 ? -0.018 : 0;
    p.setY(i, y * (0.72 + puff * 0.42) + (y > 0 ? tuft : 0) + 0.06);
  }
  padGeo.computeVertexNormals();
  group.add(new THREE.Mesh(padGeo, mat));

  // Cozy lumbar pillow behind
  const backGeo = new THREE.BoxGeometry(0.56, 0.32, 0.13, 6, 4, 3);
  const bp = backGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const y = bp.getY(i);
    const z = bp.getZ(i);
    const puff = Math.cos((x / 0.28) * 1.2) * Math.cos((y / 0.16) * 1.2);
    bp.setZ(i, z * (0.65 + puff * 0.55));
  }
  backGeo.computeVertexNormals();
  const backMesh = new THREE.Mesh(backGeo, mat);
  backMesh.position.set(0, 0.24, -0.22);
  backMesh.rotation.x = -0.18;
  group.add(backMesh);

  await exportGLB(group, 'bench-cushion-unit.glb');
}

// ---- 6. L-ACOUSTICS WEDGE STAGE MONITOR SPEAKER ----
async function buildStageMonitor() {
  const group = new THREE.Group();
  group.name = 'StageMonitor';

  const bodyMat = new THREE.MeshStandardMaterial({
    name: 'MonitorCabinet',
    color: new THREE.Color('#14171D'),
    roughness: 0.62,
    metalness: 0.22,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    name: 'SpeakerGrille',
    color: new THREE.Color('#0E1116'),
    roughness: 0.45,
    metalness: 0.65,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    name: 'PowerLED',
    color: new THREE.Color('#22C55E'),
    emissive: new THREE.Color('#22C55E'),
    emissiveIntensity: 2.0,
  });

  // Wedge side profile extruded along width
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(0.48, 0);
  wedgeShape.lineTo(0.48, 0.12);
  wedgeShape.lineTo(0.14, 0.35);
  wedgeShape.lineTo(0, 0.32);
  wedgeShape.closePath();

  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  wedgeGeo.translate(-0.24, 0, -0.31);
  wedgeGeo.rotateY(Math.PI / 2);

  const cabinet = new THREE.Mesh(wedgeGeo, bodyMat);
  group.add(cabinet);

  // Angled metal acoustic grille plate
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.015, 0.37), grilleMat);
  grille.position.set(0, 0.242, 0.075);
  grille.rotation.x = 0.59;
  group.add(grille);

  const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), ledMat);
  led.position.set(0.24, 0.14, 0.21);
  group.add(led);

  await exportGLB(group, 'stage-monitor.glb');
}

// ---- 7. ROUND BLACK PEDESTAL DRINK TABLE (D3-D10, E1-E5) ----
async function buildDrinkTable() {
  const group = new THREE.Group();
  group.name = 'DrinkTable';

  const metalMat = new THREE.MeshStandardMaterial({
    name: 'BlackMatteMetal',
    color: new THREE.Color('#171A20'),
    roughness: 0.44,
    metalness: 0.65,
  });

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.15, 0.022, 20), metalMat);
  top.position.y = 0.58;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.56, 12), metalMat);
  stem.position.y = 0.29;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.024, 18), metalMat);
  base.position.y = 0.012;

  group.add(top, stem, base);
  await exportGLB(group, 'drink-table.glb');
}

// ---- 8. HANGING RIBBED PAPER LANTERN WITH LONG GOLDEN-ORANGE SILK RIBBONS (Photo 11 Khu B1-B3!) ----
async function buildPaperLantern() {
  const group = new THREE.Group();
  group.name = 'PaperLantern';

  const bodyGeo = new THREE.SphereGeometry(0.155, 20, 16);
  // Subtle pleated lantern ribs built directly into geometry vertices!
  const bPos = bodyGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const rib = 1.0 + Math.sin(y * 125.0) * 0.026;
    bPos.setXYZ(i, x * 0.94 * rib, y * 1.02, z * 0.94 * rib);
  }
  bodyGeo.computeVertexNormals();

  const paperMat = new THREE.MeshStandardMaterial({
    name: 'LanternPaper',
    color: new THREE.Color('#FFFFFF'),
    emissive: new THREE.Color('#FFB86B'),
    emissiveIntensity: 0.9,
    roughness: 0.82,
  });
  const capMat = new THREE.MeshStandardMaterial({
    name: 'LanternCap',
    color: new THREE.Color('#231A14'),
    roughness: 0.55,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    name: 'LanternRibbon',
    color: new THREE.Color('#F59E0B'),
    emissive: new THREE.Color('#C2590A'),
    emissiveIntensity: 0.25,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const globe = new THREE.Mesh(bodyGeo, paperMat);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.26, 4), capMat);
  cord.position.y = 0.27;
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.02, 12), capMat);
  topCap.position.y = 0.154;
  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.018, 12), capMat);
  botCap.position.y = -0.154;

  // Flowing twin amber-orange silk ribbons hanging beneath lantern (signature look in Photo 11!)
  const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.004), ribbonMat);
  ribbonA.position.set(-0.008, -0.3, 0.005);
  ribbonA.rotation.z = -0.06;
  const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.004), ribbonMat);
  ribbonB.position.set(0.01, -0.28, -0.006);
  ribbonB.rotation.z = 0.08;
  ribbonB.rotation.y = 0.5;

  group.add(globe, cord, topCap, botCap, ribbonA, ribbonB);
  await exportGLB(group, 'paper-lantern.glb');
}

console.log('Building binary GLB 3D assets for Mơ Màng Show...');
await buildOrangeShellChair();
await buildWhiteOrnateChair();
await buildDirectorFoldChair();
await buildBeanbagCushion();
await buildBenchCushionUnit();
await buildStageMonitor();
await buildDrinkTable();
await buildPaperLantern();
console.log('All binary GLB models written to:', OUT_DIR);
