/**
 * Mơ Màng Show Tam Đảo — Procedural PBR Texture Generator
 * Generates high-resolution PNG PBR maps (Albedo, Normal, Roughness, Alpha Foliage, Emissive)
 * into /public/textures using pure Node.js (zero native dependencies).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../../public/textures');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ---- CRC32 & Minimal RGBA PNG Encoder ----
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePNG(filePath, width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
  console.log(`  [PNG] ${path.basename(filePath)} (${width}x${height}, ${(png.length / 1024).toFixed(1)} KB)`);
}

// ---- Tileable Hash & fBm Noise ----
function hash2(ix, iy, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u, v, freqX, freqY, seed = 1337) {
  const x = u * freqX;
  const y = v * freqY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ax = ((x0 % freqX) + freqX) % freqX;
  const bx = ((x0 + 1) % freqX + freqX) % freqX;
  const ay = ((y0 % freqY) + freqY) % freqY;
  const by = ((y0 + 1) % freqY + freqY) % freqY;

  const v00 = hash2(ax, ay, seed);
  const v10 = hash2(bx, ay, seed);
  const v01 = hash2(ax, by, seed);
  const v11 = hash2(bx, by, seed);

  const top = v00 + (v10 - v00) * sx;
  const bot = v01 + (v11 - v01) * sx;
  return top + (bot - top) * sy;
}

function fbm(u, v, baseX, baseY, octaves = 4, seed = 1337) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseX;
  let fy = baseY;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, fx, fy, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function heightToNormal(heightMap, w, h, strength = 2.4) {
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (heightMap[y * w + xp] - heightMap[y * w + xm]) * strength;
      const dy = (heightMap[yp * w + x] - heightMap[ym * w + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * w + x) * 4;
      out[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

// ---- 1. Rich Oiled Teak / Walnut Stage & Deck Timber Planks (1024x1024 Albedo, Normal, Roughness) ----
function generateStageWood() {
  const w = 1024;
  const h = 1024;
  const albedo = Buffer.alloc(w * h * 4);
  const rough = Buffer.alloc(w * h * 4);
  const height = new Float32Array(w * h);
  const planks = 12;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const plankRow = Math.floor(v * planks);
    const plankLocalV = (v * planks) % 1;
    const rowSeed = plankRow * 37 + 11;
    const buttOffset = hash2(plankRow, 3, 991) * 0.72;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const plankCol = Math.floor((u + buttOffset) * 2);
      const colLocalU = ((u + buttOffset) * 2) % 1;
      const plankTone = hash2(plankRow, plankCol, 421) * 0.24 - 0.12;
      const plankWarm = hash2(plankRow, plankCol, 733) * 0.10 - 0.05;

      const grainBase = fbm(u, v, 4, 36, 4, rowSeed);
      const ring = Math.sin((v * planks * 8.5 + grainBase * 4.8 + plankTone * 10.0) * Math.PI) * 0.5 + 0.5;
      const fineFiber = fbm(u, v, 40, 88, 3, rowSeed + 19);
      const dampSheen = fbm(u, v, 6, 6, 3, 211);

      const seamV = Math.min(plankLocalV, 1 - plankLocalV);
      const seamU = Math.min(colLocalU, 1 - colLocalU);
      const grooveV = seamV < 0.042 ? Math.pow(seamV / 0.042, 0.75) : 1.0;
      const grooveU = seamU < 0.01 ? Math.pow(seamU / 0.01, 0.75) : 1.0;
      const groove = Math.min(grooveV, grooveU);

      // Deep damp weathered Tam Đảo mountain hardwood planks (catches sharp blue & golden reflections without looking like flat plastic!)
      const knot = Math.max(0, 1 - Math.hypot((u * 3.1 + plankRow * 0.37) % 1 - 0.5, (plankLocalV - 0.5) * 1.4) * 5.5);
      const shade = (0.58 + ring * 0.24 + (fineFiber - 0.5) * 0.16 + plankTone - knot * 0.22) * (0.14 + 0.86 * groove);
      const r = clampByte((124 + plankWarm * 26) * shade);
      const g = clampByte((79 + plankWarm * 14) * shade);
      const b = clampByte((46 - plankWarm * 8) * shade);

      const idx = (y * w + x) * 4;
      albedo[idx] = r;
      albedo[idx + 1] = g;
      albedo[idx + 2] = b;
      albedo[idx + 3] = 255;

      // Authentic Tam Đảo evening mountain-dew specular variation: glossy damp streaks (0.20) vs dry timber grain (0.68)!
      const wetPatch = Math.max(0, Math.min(1, (dampSheen - 0.36) * 2.1));
      const rVal = clampByte(
        Math.min(1, Math.max(0.16, 0.22 + (1 - wetPatch) * 0.34 + (1 - ring) * 0.12 + (1 - groove) * 0.45 + (fineFiber - 0.5) * 0.08)) * 255
      );
      rough[idx] = rVal;
      rough[idx + 1] = rVal;
      rough[idx + 2] = rVal;
      rough[idx + 3] = 255;

      height[y * w + x] = groove * 0.78 + ring * 0.12 + fineFiber * 0.1;
    }
  }

  writePNG(path.join(OUT_DIR, 'stage-wood-albedo.png'), w, h, albedo);
  writePNG(path.join(OUT_DIR, 'stage-wood-roughness.png'), w, h, rough);
  writePNG(path.join(OUT_DIR, 'stage-wood-normal.png'), w, h, heightToNormal(height, w, h, 4.2));
}

// ---- 2. Deep Furrowed Tam Đảo Pine Bark ----
function generatePineBark() {
  const w = 512;
  const h = 512;
  const albedo = Buffer.alloc(w * h * 4);
  const rough = Buffer.alloc(w * h * 4);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const warp = fbm(u, v, 8, 4, 3, 701) * 0.08;
      const ridge = fbm((u + warp) % 1, v, 24, 6, 4, 809);
      const plate = Math.pow(Math.max(0, Math.min(1, ridge * 1.25 - 0.12)), 1.3);
      const crack = fbm(u, v, 48, 12, 3, 911);
      const moss = Math.max(0, fbm(u, v, 10, 10, 3, 313) - 0.68) * 2.2;

      const hVal = plate * 0.75 + crack * 0.25;
      height[y * w + x] = hVal;

      let r = (58 + plate * 68 + crack * 18) * (1 - moss * 0.35) + moss * 42;
      let g = (42 + plate * 48 + crack * 14) * (1 - moss * 0.18) + moss * 64;
      let b = (31 + plate * 32 + crack * 10) * (1 - moss * 0.35) + moss * 34;

      const idx = (y * w + x) * 4;
      albedo[idx] = clampByte(r);
      albedo[idx + 1] = clampByte(g);
      albedo[idx + 2] = clampByte(b);
      albedo[idx + 3] = 255;

      const rv = clampByte((0.88 - plate * 0.14 + (1 - crack) * 0.1) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  writePNG(path.join(OUT_DIR, 'pine-bark-albedo.png'), w, h, albedo);
  writePNG(path.join(OUT_DIR, 'pine-bark-roughness.png'), w, h, rough);
  writePNG(path.join(OUT_DIR, 'pine-bark-normal.png'), w, h, heightToNormal(height, w, h, 4.5));
}

// ---- 3. Alpha-Masked Pine Needle Bough Cluster (True Organic Needles!) ----
function generatePineFoliage() {
  const w = 512;
  const h = 512;
  const rgba = Buffer.alloc(w * h * 4);

  function drawLine(x0, y0, x1, y1, thickness, col) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 1.5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const rad = thickness * (1 - t * 0.45);
      const minX = Math.max(0, Math.floor(cx - rad - 1));
      const maxX = Math.min(w - 1, Math.ceil(cx + rad + 1));
      const minY = Math.max(0, Math.floor(cy - rad - 1));
      const maxY = Math.min(h - 1, Math.ceil(cy + rad + 1));
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const d = Math.hypot(px - cx, py - cy);
          if (d <= rad + 0.6) {
            const a = Math.max(0, Math.min(1, (rad + 0.6 - d) / 1.0));
            const idx = (py * w + px) * 4;
            const prevA = rgba[idx + 3] / 255;
            const outA = a + prevA * (1 - a);
            if (outA > 0) {
              rgba[idx] = clampByte((col[0] * a + rgba[idx] * prevA * (1 - a)) / outA);
              rgba[idx + 1] = clampByte((col[1] * a + rgba[idx + 1] * prevA * (1 - a)) / outA);
              rgba[idx + 2] = clampByte((col[2] * a + rgba[idx + 2] * prevA * (1 - a)) / outA);
              rgba[idx + 3] = clampByte(outA * 255);
            }
          }
        }
      }
    }
  }

  let seed = 4242;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  }

  // Draw airy spreading conifer pine branches radiating asymmetrically (feathery organic silhouette, zero diamond blob!)
  const twigs = [
    [256, 476, 256, 86, 4.2],
    [256, 405, 118, 255, 3.2],
    [256, 405, 392, 260, 3.2],
    [256, 330, 68, 178, 2.8],
    [256, 330, 444, 184, 2.8],
    [256, 252, 110, 108, 2.5],
    [256, 252, 402, 114, 2.5],
    [256, 178, 168, 62, 2.2],
    [256, 178, 344, 68, 2.2],
    [160, 305, 76, 325, 2.1],
    [352, 305, 438, 320, 2.1],
    [152, 215, 78, 224, 1.9],
    [360, 215, 434, 226, 1.9],
  ];

  // First pass: dark shadow needles radiating in tufted Tam Đảo pine-needle rosettes
  for (const [x0, y0, x1, y1] of twigs) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const baseAng = Math.atan2(y1 - y0, x1 - x0);
    const tufts = Math.max(8, Math.floor(len / 18));
    for (let tf = 0; tf < tufts; tf++) {
      const t = 0.12 + (tf / tufts) * 0.88;
      const bx = x0 + (x1 - x0) * t + (rand() - 0.5) * 8;
      const by = y0 + (y1 - y0) * t + (rand() - 0.5) * 8;
      const needlesPerTuft = 9;
      for (let n = 0; n < needlesPerTuft; n++) {
        const spread = (rand() - 0.5) * 2.55;
        const nLen = (24 + rand() * 34) * (1 - t * 0.18);
        const ex = bx + Math.cos(baseAng + spread) * nLen;
        const ey = by + Math.sin(baseAng + spread) * nLen;
        const bright = 0.68 + rand() * 0.42;
        drawLine(bx, by, ex, ey, 1.15, [
          clampByte(24 * bright),
          clampByte(62 * bright),
          clampByte(28 * bright),
        ]);
      }
    }
  }

  // Second pass: slender woody twig spines
  for (const [x0, y0, x1, y1, thick] of twigs) {
    drawLine(x0, y0, x1, y1, thick * 0.85, [68, 48, 32]);
  }

  // Third pass: fine sunlit highland pine needle sprays with airy tips
  for (const [x0, y0, x1, y1] of twigs) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const baseAng = Math.atan2(y1 - y0, x1 - x0);
    const tufts = Math.max(7, Math.floor(len / 20));
    for (let tf = 0; tf < tufts; tf++) {
      const t = 0.14 + (tf / tufts) * 0.86;
      const bx = x0 + (x1 - x0) * t + (rand() - 0.5) * 6;
      const by = y0 + (y1 - y0) * t + (rand() - 0.5) * 6;
      const needlesPerTuft = 8;
      for (let n = 0; n < needlesPerTuft; n++) {
        const spread = (rand() - 0.5) * 2.3;
        const nLen = (18 + rand() * 30) * (1 - t * 0.15);
        const ex = bx + Math.cos(baseAng + spread) * nLen;
        const ey = by + Math.sin(baseAng + spread) * nLen;
        const tipWarm = rand();
        drawLine(bx, by, ex, ey, 1.0, [
          clampByte(58 + tipWarm * 42),
          clampByte(124 + tipWarm * 44),
          clampByte(52 + tipWarm * 22),
        ]);
      }
    }
  }

  writePNG(path.join(OUT_DIR, 'pine-foliage-albedo.png'), w, h, rgba);
}

// ---- 8. Alpha-Masked Cascading Balcony Ivy Curtain (Replaces chunky dodecahedron blobs!) ----
function generateHangingIvy() {
  const w = 512;
  const h = 512;
  const rgba = Buffer.alloc(w * h * 4);
  let seed = 8842;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  };

  function stampLeaf(cx, cy, rx, ry, ang, col) {
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const rad = Math.ceil(Math.max(rx, ry)) + 2;
    for (let py = Math.max(0, Math.floor(cy - rad)); py <= Math.min(h - 1, Math.ceil(cy + rad)); py++) {
      for (let px = Math.max(0, Math.floor(cx - rad)); px <= Math.min(w - 1, Math.ceil(cx + rad)); px++) {
        const dx = px - cx;
        const dy = py - cy;
        const lx = (dx * cosA + dy * sinA) / rx;
        const ly = (-dx * sinA + dy * cosA) / ry;
        // Pointed ivy leaf contour
        const taper = 1 - Math.max(0, ly) * 0.45;
        const d = (lx * lx) / Math.max(0.15, taper * taper) + ly * ly;
        if (d <= 1.0) {
          const edge = Math.min(1, (1 - d) * 3.5);
          const vein = Math.abs(lx) < 0.12 ? 1.12 : 0.94 + (1 - d) * 0.16;
          const idx = (py * w + px) * 4;
          const prevA = rgba[idx + 3] / 255;
          const outA = edge + prevA * (1 - edge);
          if (outA > 0) {
            rgba[idx] = clampByte((col[0] * vein * edge + rgba[idx] * prevA * (1 - edge)) / outA);
            rgba[idx + 1] = clampByte((col[1] * vein * edge + rgba[idx + 1] * prevA * (1 - edge)) / outA);
            rgba[idx + 2] = clampByte((col[2] * vein * edge + rgba[idx + 2] * prevA * (1 - edge)) / outA);
            rgba[idx + 3] = clampByte(outA * 255);
          }
        }
      }
    }
  }

  // Draw 26 cascading vine tendrils hanging downward from top beam (deep lush Tam Đảo olive-emerald)
  for (let v = 0; v < 26; v++) {
    const baseX = (v / 26) * w + (rand() - 0.5) * 16;
    const vineLen = 210 + rand() * 280;
    const leavesOnVine = Math.floor(vineLen / 13);
    for (let k = 0; k < leavesOnVine; k++) {
      const t = k / Math.max(1, leavesOnVine);
      const y = 12 + t * vineLen;
      const sway = Math.sin(t * 7 + v) * 14;
      const x = ((baseX + sway) % w + w) % w;
      const side = k % 2 === 0 ? 1 : -1;
      const size = (1 - t * 0.36) * (13 + rand() * 9);
      const warm = rand();
      const depthShade = 0.65 + (1 - t) * 0.25 + rand() * 0.2;
      stampLeaf(
        x + side * (6 + rand() * 8),
        y,
        size * 0.72,
        size,
        side * (0.4 + rand() * 0.6),
        [
          clampByte((38 + warm * 46) * depthShade),
          clampByte((84 + warm * 52) * depthShade),
          clampByte((26 + warm * 20) * depthShade),
        ]
      );
    }
  }
  // Dense shadowed crown cluster along top edge
  for (let i = 0; i < 190; i++) {
    const x = rand() * w;
    const y = rand() * 118;
    const sz = 12 + rand() * 11;
    const warm = rand();
    const sh = 0.58 + rand() * 0.45;
    stampLeaf(x, y, sz * 0.8, sz, (rand() - 0.5) * Math.PI, [
      clampByte((34 + warm * 44) * sh),
      clampByte((78 + warm * 48) * sh),
      clampByte((24 + warm * 18) * sh),
    ]);
  }

  writePNG(path.join(OUT_DIR, 'hanging-ivy-albedo.png'), w, h, rgba);
}

// ---- 9. Alpha-Masked Hydrangea & Rose Botanical Cluster (Replaces balloon spheres!) ----
function generateHydrangeaCluster() {
  const w = 512;
  const h = 512;
  const rgba = Buffer.alloc(w * h * 4);
  let seed = 6262;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  };

  function stampDisc(cx, cy, rad, col) {
    for (let py = Math.max(0, Math.floor(cy - rad - 1)); py <= Math.min(h - 1, Math.ceil(cy + rad + 1)); py++) {
      for (let px = Math.max(0, Math.floor(cx - rad - 1)); px <= Math.min(w - 1, Math.ceil(cx + rad + 1)); px++) {
        const d = Math.hypot(px - cx, py - cy) / rad;
        if (d <= 1.0) {
          const a = Math.min(1, (1 - d) * 2.8);
          const shade = 0.82 + (1 - d) * 0.25;
          const idx = (py * w + px) * 4;
          const prevA = rgba[idx + 3] / 255;
          const outA = a + prevA * (1 - a);
          if (outA > 0) {
            rgba[idx] = clampByte((col[0] * shade * a + rgba[idx] * prevA * (1 - a)) / outA);
            rgba[idx + 1] = clampByte((col[1] * shade * a + rgba[idx + 1] * prevA * (1 - a)) / outA);
            rgba[idx + 2] = clampByte((col[2] * shade * a + rgba[idx + 2] * prevA * (1 - a)) / outA);
            rgba[idx + 3] = clampByte(outA * 255);
          }
        }
      }
    }
  }

  // Deep green foliage bed behind flower heads
  for (let i = 0; i < 120; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 50 + rand() * 175;
    const cx = 256 + Math.cos(ang) * dist;
    const cy = 270 + Math.sin(ang) * dist * 0.82;
    stampDisc(cx, cy, 18 + rand() * 18, [
      clampByte(36 + rand() * 28),
      clampByte(82 + rand() * 44),
      clampByte(36 + rand() * 18),
    ]);
  }

  // 7 lush hydrangea bouquets made of hundreds of tiny 4-petal florets!
  const heads = [
    { x: 256, y: 170, r: 92, base: [244, 152, 198] }, // blush pink
    { x: 155, y: 265, r: 84, base: [152, 196, 248] }, // hydrangea sky blue
    { x: 358, y: 260, r: 86, base: [204, 174, 248] }, // lavender lilac
    { x: 255, y: 318, r: 88, base: [252, 232, 238] }, // ivory cream pink
    { x: 185, y: 165, r: 68, base: [236, 128, 178] }, // rose magenta
    { x: 332, y: 170, r: 68, base: [176, 206, 250] }, // soft periwinkle
  ];

  for (const hd of heads) {
    // Micro-florets densely packed inside each organic bouquet
    for (let f = 0; f < 85; f++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * hd.r;
      const fx = hd.x + Math.cos(a) * rr;
      const fy = hd.y + Math.sin(a) * rr;
      const depth = 0.72 + (1 - rr / hd.r) * 0.34 + (rand() - 0.5) * 0.16;
      const col = [
        clampByte(hd.base[0] * depth),
        clampByte(hd.base[1] * depth),
        clampByte(hd.base[2] * depth),
      ];
      // 4-petal miniature floret
      const pr = 5.5 + rand() * 4.5;
      for (let p = 0; p < 4; p++) {
        const pa = (p * Math.PI) / 2 + rand() * 0.4;
        stampDisc(fx + Math.cos(pa) * pr * 0.65, fy + Math.sin(pa) * pr * 0.65, pr * 0.65, col);
      }
      // tiny cream stamen center
      stampDisc(fx, fy, 2.2, [255, 246, 224]);
    }
  }

  writePNG(path.join(OUT_DIR, 'hydrangea-cluster-albedo.png'), w, h, rgba);
}

// ---- 4. Khu B4 Indigo Floral Brocade Cushion Texture (Direct from real video!) ----
function generateB4CushionFabric() {
  const w = 512;
  const h = 512;
  const albedo = Buffer.alloc(w * h * 4);
  const rough = Buffer.alloc(w * h * 4);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      // Subtle linen weave
      const weave = ((Math.sin(x * 1.8) + Math.sin(y * 1.8)) * 0.03) + (fbm(u, v, 24, 24, 2, 111) - 0.5) * 0.08;
      // Quilt tufting grid (4x4 cushions)
      const qx = ((u * 4) % 1) - 0.5;
      const qy = ((v * 4) % 1) - 0.5;
      const tuftDist = Math.hypot(qx, qy);
      const tuftShadow = tuftDist < 0.09 ? 0.58 + (tuftDist / 0.09) * 0.42 : 1.0;

      // Repeating cream floral motif on deep indigo blue
      const fx = ((u * 6 + Math.floor(v * 6) * 0.5) % 1) - 0.5;
      const fy = ((v * 6) % 1) - 0.5;
      const fr = Math.hypot(fx, fy);
      const fa = Math.atan2(fy, fx);
      const petal = Math.cos(fa * 6) * 0.1 + 0.24;
      const isFlower = fr < petal && fr > 0.065;
      const isCenter = fr <= 0.065;
      const isDot = Math.hypot(Math.abs(fx) - 0.36, Math.abs(fy) - 0.36) < 0.055;

      let r = 34;
      let g = 46;
      let b = 74;
      if (isFlower || isDot) {
        r = 188;
        g = 194;
        b = 204;
      } else if (isCenter) {
        r = 135;
        g = 148;
        b = 172;
      }

      const mul = (1 + weave) * tuftShadow;
      const idx = (y * w + x) * 4;
      albedo[idx] = clampByte(r * mul);
      albedo[idx + 1] = clampByte(g * mul);
      albedo[idx + 2] = clampByte(b * mul);
      albedo[idx + 3] = 255;

      const rv = clampByte((0.86 + (1 - tuftShadow) * 0.1) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  writePNG(path.join(OUT_DIR, 'b4-cushion-albedo.png'), w, h, albedo);
  writePNG(path.join(OUT_DIR, 'b4-cushion-roughness.png'), w, h, rough);
}

// ---- 5. Woven Rope Hammock Net (Alpha Masked) ----
function generateHammockNet() {
  const w = 256;
  const h = 256;
  const rgba = Buffer.alloc(w * h * 4);
  const cells = 8;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const d1 = Math.abs((((u + v) * cells) % 1) - 0.5);
      const d2 = Math.abs((((u - v + 4) * cells) % 1) - 0.5);
      const dist = Math.min(d1, d2);
      const knot = Math.hypot(d1, d2);

      const ropeWidth = 0.105;
      const isKnot = knot < 0.15;
      const alpha = isKnot
        ? 1.0
        : dist < ropeWidth
          ? Math.max(0, Math.min(1, (ropeWidth - dist) / 0.032))
          : 0;

      const twist = Math.sin((u + v) * 140) * 16;
      const idx = (y * w + x) * 4;
      rgba[idx] = clampByte((isKnot ? 64 : 48) + twist * 0.45);
      rgba[idx + 1] = clampByte((isKnot ? 60 : 45) + twist * 0.45);
      rgba[idx + 2] = clampByte((isKnot ? 55 : 42) + twist * 0.38);
      rgba[idx + 3] = clampByte(alpha * 255);
    }
  }

  writePNG(path.join(OUT_DIR, 'hammock-net-albedo.png'), w, h, rgba);
}

// ---- 6. Architectural Damp Mountain Slate / Stone Floor (1024x1024) ----
function generateConcrete() {
  const w = 1024;
  const h = 1024;
  const albedo = Buffer.alloc(w * h * 4);
  const rough = Buffer.alloc(w * h * 4);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const tileX = Math.floor(u * 4);
      const tileY = Math.floor(v * 4);
      const tileShift = hash2(tileX, tileY, 881) * 14 - 7;
      const base = fbm(u, v, 8, 8, 4, 515);
      const fine = fbm(u, v, 56, 56, 3, 616);
      const damp = fbm(u, v, 5, 5, 3, 717);
      const seamX = Math.min((u * 4) % 1, 1 - ((u * 4) % 1));
      const seamY = Math.min((v * 4) % 1, 1 - ((v * 4) % 1));
      const tileSeam = Math.min(seamX, seamY) < 0.012 ? 0.52 : 1.0;

      const lum = (46 + tileShift + base * 22 + (fine - 0.5) * 14) * tileSeam;
      const idx = (y * w + x) * 4;
      albedo[idx] = clampByte(lum * 0.98);
      albedo[idx + 1] = clampByte(lum * 1.00);
      albedo[idx + 2] = clampByte(lum * 1.05);
      albedo[idx + 3] = 255;

      // Tam Đảo mountain evening mist creates realistic wet-slate mirror patches (0.18–0.65)!
      const wet = Math.max(0, Math.min(1, (damp - 0.35) * 2.0));
      const rVal = clampByte(Math.min(1, Math.max(0.16, 0.20 + (1 - wet) * 0.44 + (1 - tileSeam) * 0.40)) * 255);
      rough[idx] = rVal;
      rough[idx + 1] = rVal;
      rough[idx + 2] = rVal;
      rough[idx + 3] = 255;

      height[y * w + x] = (base * 0.55 + fine * 0.45) * tileSeam;
    }
  }

  writePNG(path.join(OUT_DIR, 'concrete-albedo.png'), w, h, albedo);
  writePNG(path.join(OUT_DIR, 'concrete-roughness.png'), w, h, rough);
  writePNG(path.join(OUT_DIR, 'concrete-normal.png'), w, h, heightToNormal(height, w, h, 2.8));
}

// ---- 10. Architectural Vertical Timber Slats (Stage Apron, Coffee Facade, Bar Counter!) ----
function generateSlattedWood() {
  const w = 512;
  const h = 512;
  const albedo = Buffer.alloc(w * h * 4);
  const rough = Buffer.alloc(w * h * 4);
  const height = new Float32Array(w * h);
  const slats = 18;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const slatCol = Math.floor(u * slats);
      const localU = (u * slats) % 1;
      const slatTone = hash2(slatCol, 19, 317) * 0.2 - 0.1;
      const grain = fbm(u, v, 32, 6, 3, slatCol * 13 + 5);

      // Deep dark recessed channel between raised vertical wood slats
      const isGap = localU < 0.14 || localU > 0.86;
      const bevel = isGap
        ? 0.08
        : localU < 0.22
          ? 0.08 + ((localU - 0.14) / 0.08) * 0.92
          : localU > 0.78
            ? 0.08 + ((0.86 - localU) / 0.08) * 0.92
            : 1.0;

      const shade = (0.68 + grain * 0.24 + slatTone) * bevel;
      const idx = (y * w + x) * 4;
      albedo[idx] = clampByte(138 * shade);
      albedo[idx + 1] = clampByte(86 * shade);
      albedo[idx + 2] = clampByte(46 * shade);
      albedo[idx + 3] = 255;

      const rv = clampByte((isGap ? 0.95 : 0.44 + (1 - grain) * 0.2) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;

      height[y * w + x] = bevel * 0.9 + grain * 0.1;
    }
  }

  writePNG(path.join(OUT_DIR, 'slatted-wood-albedo.png'), w, h, albedo);
  writePNG(path.join(OUT_DIR, 'slatted-wood-roughness.png'), w, h, rough);
  writePNG(path.join(OUT_DIR, 'slatted-wood-normal.png'), w, h, heightToNormal(height, w, h, 4.8));
}

// ---- 11. Smooth Radial Contact Shadow / Ground AO Disc (Grounds ALL 868 Chairs & Tables!) ----
function generateContactShadow() {
  const w = 128;
  const h = 128;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const dy = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const dx = (x / (w - 1)) * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      // Smooth bell-curve ambient occlusion shadow directly beneath chair/table center
      const alpha = Math.pow(Math.max(0, 1 - r), 2.15) * 0.88;
      const idx = (y * w + x) * 4;
      rgba[idx] = 8;
      rgba[idx + 1] = 6;
      rgba[idx + 2] = 5;
      rgba[idx + 3] = clampByte(alpha * 255);
    }
  }
  writePNG(path.join(OUT_DIR, 'contact-shadow.png'), w, h, rgba);
}

// ---- 12. Authentic Cozy Tam Đảo Dark-Timber Café Wall (Clean Rustic Planks + Subtle Warm Eave Graze — Zero Fake Orange Blobs!) ----
function generateCafeInterior() {
  const w = 512;
  const h = 256;
  const rgba = Buffer.alloc(w * h * 4);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const plankIdx = Math.floor(v * 16);
      const localV = (v * 16) % 1;
      const seam = Math.min(localV, 1 - localV) < 0.05 ? 0.42 : 1.0;
      const grain = fbm(u, v, 8, 32, 4, 404 + plankIdx * 17);
      const fine = fbm(u, v, 42, 48, 2, 711 + plankIdx * 7);
      const tone = hash2(plankIdx, Math.floor(u * 3), 619) * 0.18 - 0.09;

      // Rich dark oiled mountain walnut timber planks (Photos 4, 6, 7, 12!)
      const shade = (0.68 + grain * 0.34 + (fine - 0.5) * 0.12 + tone) * seam;
      let r = 68 * shade;
      let g = 42 * shade;
      let b = 24 * shade;

      // Subtle vertical dark architectural timber pilasters framing the wall
      const pilaster =
        Math.abs(u - 0.03) < 0.014 ||
        Math.abs(u - 0.34) < 0.011 ||
        Math.abs(u - 0.66) < 0.011 ||
        Math.abs(u - 0.97) < 0.014;
      if (pilaster) {
        r *= 0.48;
        g *= 0.48;
        b *= 0.48;
      }

      // Soft warm 2700K architectural wall-wash grazing smoothly downward from top wooden eave
      const topGraze = Math.exp(-v * 4.2) * (0.78 + 0.22 * Math.sin(u * Math.PI));
      r += 112 * topGraze;
      g += 68 * topGraze;
      b += 24 * topGraze;

      // Subtle lower-center warm ambient glow behind the "Mơ Màng Coffee" lettering
      const signHalo = Math.exp(-Math.pow((u - 0.52) / 0.34, 2) - Math.pow((v - 0.36) / 0.32, 2));
      r += 42 * signHalo;
      g += 24 * signHalo;
      b += 8 * signHalo;

      const idx = (y * w + x) * 4;
      rgba[idx] = clampByte(r);
      rgba[idx + 1] = clampByte(g);
      rgba[idx + 2] = clampByte(b);
      rgba[idx + 3] = 255;
    }
  }

  writePNG(path.join(OUT_DIR, 'cafe-interior-albedo.png'), w, h, rgba);
}

// ---- 7. Khu B1-B4 Tropical Botanical Mural Wall ----
function generateTropicalMural() {
  const w = 512;
  const h = 256;
  const rgba = Buffer.alloc(w * h * 4);

  // Warm plaster base
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = (fbm(u, v, 12, 6, 3, 222) - 0.5) * 14;
      const idx = (y * w + x) * 4;
      rgba[idx] = clampByte(226 + n - v * 28);
      rgba[idx + 1] = clampByte(219 + n - v * 26);
      rgba[idx + 2] = clampByte(205 + n - v * 28);
      rgba[idx + 3] = 255;
    }
  }

  // Painted tropical fronds along lower half (matching real video 00:32 & 00:36)
  const leaves = [
    [60, 250, -1.15, 165, [76, 134, 72]],
    [130, 255, -1.45, 190, [94, 152, 78]],
    [220, 255, -1.75, 175, [62, 118, 66]],
    [300, 250, -1.25, 195, [86, 144, 74]],
    [390, 255, -1.65, 170, [72, 128, 68]],
    [460, 252, -1.35, 160, [98, 156, 82]],
  ];

  for (const [ox, oy, ang, len, col] of leaves) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - ox;
        const dy = y - oy;
        const along = dx * Math.cos(ang) + dy * Math.sin(ang);
        const perp = -dx * Math.sin(ang) + dy * Math.cos(ang);
        if (along > 0 && along < len) {
          const t = along / len;
          const halfW = Math.sin(t * Math.PI) * 34;
          if (Math.abs(perp) < halfW) {
            const vein = Math.abs(perp) < 2.2 ? 1.15 : 1.0 - (Math.abs(perp) / halfW) * 0.14;
            const idx = (y * w + x) * 4;
            rgba[idx] = clampByte(col[0] * vein);
            rgba[idx + 1] = clampByte(col[1] * vein);
            rgba[idx + 2] = clampByte(col[2] * vein);
          }
        }
      }
    }
  }

  writePNG(path.join(OUT_DIR, 'tropical-mural-albedo.png'), w, h, rgba);
}

// ---- 13. Authentic Light Weathered Alpine Pine Stage Podium Decking & Tight Vertical Pine Risers ----
// Matches real Mơ Màng Show Tam Đảo photos (pale sun-bleached oatmeal/ash pine planks & tightly-butted
// light honey-pine vertical boards on the 40cm round stage drum, fore-apron & 5 S-wave stairs — ZERO dark chocolate!).
function generateStagePodiumWood() {
  // 13a. Stage Deck / Fore-Apron / Stair Treads: 1024x1024 Pale Weathered Outdoor Pine Planks
  {
    const w = 1024;
    const h = 1024;
    const albedo = Buffer.alloc(w * h * 4);
    const rough = Buffer.alloc(w * h * 4);
    const height = new Float32Array(w * h);
    const planks = 14;

    for (let y = 0; y < h; y++) {
      const v = y / h;
      const plankRow = Math.floor(v * planks);
      const plankLocalV = (v * planks) % 1;
      const rowSeed = plankRow * 43 + 17;
      const buttOffset = hash2(plankRow, 5, 751) * 0.78;

      for (let x = 0; x < w; x++) {
        const u = x / w;
        const plankCol = Math.floor((u + buttOffset) * 2);
        const colLocalU = ((u + buttOffset) * 2) % 1;
        const plankTone = hash2(plankRow, plankCol, 521) * 0.16 - 0.08;
        const plankAsh = hash2(plankRow, plankCol, 839) * 0.1 - 0.05; // subtle sun-weathered silver-beige shift

        const grainBase = fbm(u, v, 4, 42, 4, rowSeed);
        const ring = Math.sin((v * planks * 7.2 + grainBase * 4.2 + plankTone * 9.0) * Math.PI) * 0.5 + 0.5;
        const fineFiber = fbm(u, v, 44, 96, 3, rowSeed + 23);
        const weatherPatch = fbm(u, v, 6, 6, 3, 419);

        // Crisp narrow realistic decking gaps (thin hairline joints, NOT wide black trenches!)
        const seamV = Math.min(plankLocalV, 1 - plankLocalV);
        const seamU = Math.min(colLocalU, 1 - colLocalU);
        const grooveV = seamV < 0.024 ? Math.pow(seamV / 0.024, 0.8) : 1.0;
        const grooveU = seamU < 0.007 ? Math.pow(seamU / 0.007, 0.8) : 1.0;
        const groove = Math.min(grooveV, grooveU);

        // Subtle weathered pine knot
        const knot = Math.max(
          0,
          1 - Math.hypot(((u * 2.8 + plankRow * 0.41) % 1) - 0.5, (plankLocalV - 0.5) * 1.5) * 6.8
        );

        // Authentic pale weathered Tam Đảo pine / driftwood-oatmeal palette (#C8B7A0 .. #B2A089)!
        const shade =
          (0.84 + ring * 0.13 + (fineFiber - 0.5) * 0.1 + plankTone - knot * 0.16) * (0.34 + 0.66 * groove);
        const silverMix = Math.max(0, (weatherPatch - 0.48) * 0.32);
        const baseR = 216 - silverMix * 26 + plankAsh * 18;
        const baseG = 197 - silverMix * 16 + plankAsh * 15;
        const baseB = 171 + silverMix * 8 + plankAsh * 18;

        const idx = (y * w + x) * 4;
        albedo[idx] = clampByte(baseR * shade);
        albedo[idx + 1] = clampByte(baseG * shade);
        albedo[idx + 2] = clampByte(baseB * shade);
        albedo[idx + 3] = 255;

        // Matte weathered outdoor alpine pine decking (0.58–0.88, with soft natural grain variation — never shiny plastic!)
        const rVal = clampByte(
          Math.min(
            1,
            Math.max(
              0.48,
              0.62 + (1 - ring) * 0.14 + (1 - groove) * 0.24 + (weatherPatch - 0.5) * 0.14 + (fineFiber - 0.5) * 0.06
            )
          ) * 255
        );
        rough[idx] = rVal;
        rough[idx + 1] = rVal;
        rough[idx + 2] = rVal;
        rough[idx + 3] = 255;

        height[y * w + x] = groove * 0.8 + ring * 0.12 + fineFiber * 0.08;
      }
    }

    writePNG(path.join(OUT_DIR, 'stage-podium-deck-albedo.png'), w, h, albedo);
    writePNG(path.join(OUT_DIR, 'stage-podium-deck-roughness.png'), w, h, rough);
    writePNG(path.join(OUT_DIR, 'stage-podium-deck-normal.png'), w, h, heightToNormal(height, w, h, 3.0));
  }

  // 13b. Stage Risers & 40cm Round Drum: 512x512 Tightly-Butted Light Natural Pine Vertical Boards
  {
    const w = 512;
    const h = 512;
    const albedo = Buffer.alloc(w * h * 4);
    const rough = Buffer.alloc(w * h * 4);
    const height = new Float32Array(w * h);
    const slats = 22;

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const slatCol = Math.floor(u * slats);
        const localU = (u * slats) % 1;
        const slatTone = hash2(slatCol, 29, 613) * 0.14 - 0.07;
        const slatWarm = hash2(slatCol, 41, 827) * 0.08 - 0.04;
        const grain = fbm(u, v, 38, 6, 3, slatCol * 17 + 9);
        const fine = fbm(u, v, 84, 18, 2, slatCol * 31 + 3);

        // Tightly-butted vertical pine boards with crisp narrow hairline V-grooves (ONLY ~6% seam, ZERO black jail-bars!)
        const edgeDist = Math.min(localU, 1 - localU);
        const groove = edgeDist < 0.03 ? 0.28 + (edgeDist / 0.03) * 0.72 : edgeDist < 0.075 ? 0.88 + ((edgeDist - 0.03) / 0.045) * 0.12 : 1.0;

        // Luminous natural pale honey-pine / light birch-beige wood (#D9C4A2 .. #C8B08A)!
        const shade = (0.86 + grain * 0.13 + (fine - 0.5) * 0.08 + slatTone) * groove;
        const idx = (y * w + x) * 4;
        albedo[idx] = clampByte((224 + slatWarm * 20) * shade);
        albedo[idx + 1] = clampByte((202 + slatWarm * 14) * shade);
        albedo[idx + 2] = clampByte((166 + slatWarm * 8) * shade);
        albedo[idx + 3] = 255;

        const rv = clampByte((edgeDist < 0.03 ? 0.94 : 0.68 + (1 - grain) * 0.18) * 255);
        rough[idx] = rv;
        rough[idx + 1] = rv;
        rough[idx + 2] = rv;
        rough[idx + 3] = 255;

        height[y * w + x] = groove * 0.85 + grain * 0.15;
      }
    }

    writePNG(path.join(OUT_DIR, 'stage-podium-slats-albedo.png'), w, h, albedo);
    writePNG(path.join(OUT_DIR, 'stage-podium-slats-roughness.png'), w, h, rough);
    writePNG(path.join(OUT_DIR, 'stage-podium-slats-normal.png'), w, h, heightToNormal(height, w, h, 3.2));
  }
}

console.log('Generating Mơ Màng Show PBR textures...');
generateStageWood();
generateStagePodiumWood();
generatePineBark();
generatePineFoliage();
generateB4CushionFabric();
generateHammockNet();
generateConcrete();
generateTropicalMural();
generateHangingIvy();
generateHydrangeaCluster();
generateSlattedWood();
generateContactShadow();
generateCafeInterior();
console.log('All PBR textures generated in:', OUT_DIR);
