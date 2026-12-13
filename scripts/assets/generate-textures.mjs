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

      // Deep rich oiled walnut-teak architectural decking (catches golden 2700K highlights without washing out!)
      const shade = (0.70 + ring * 0.22 + (fineFiber - 0.5) * 0.14 + plankTone) * (0.20 + 0.80 * groove);
      const r = clampByte((142 + plankWarm * 30) * shade);
      const g = clampByte((92 + plankWarm * 14) * shade);
      const b = clampByte((54 - plankWarm * 10) * shade);

      const idx = (y * w + x) * 4;
      albedo[idx] = r;
      albedo[idx + 1] = g;
      albedo[idx + 2] = b;
      albedo[idx + 3] = 255;

      // Satin oiled mountain wood with natural Tam Đảo evening dew gloss variation
      const rVal = clampByte(
        (0.32 + (1 - ring) * 0.16 + dampSheen * 0.18 + (1 - groove) * 0.44 + (fineFiber - 0.5) * 0.07) * 255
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

  // Draw central woody pine twigs radiating from bottom-center
  const twigs = [
    [256, 485, 256, 75, 5.5],
    [256, 390, 115, 215, 4.2],
    [256, 390, 395, 220, 4.2],
    [256, 315, 78, 145, 3.8],
    [256, 315, 434, 152, 3.8],
    [256, 235, 130, 88, 3.4],
    [256, 235, 385, 92, 3.4],
    [256, 165, 185, 52, 2.8],
    [256, 165, 330, 56, 2.8],
    [165, 275, 95, 285, 2.6],
    [345, 275, 418, 285, 2.6],
  ];

  // First pass: dark shadow needles for lush depth
  for (const [x0, y0, x1, y1] of twigs) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const baseAng = Math.atan2(y1 - y0, x1 - x0);
    const count = Math.floor(len * 0.55);
    for (let i = 0; i < count; i++) {
      const t = 0.08 + rand() * 0.92;
      const bx = x0 + (x1 - x0) * t + (rand() - 0.5) * 6;
      const by = y0 + (y1 - y0) * t + (rand() - 0.5) * 6;
      const side = rand() > 0.5 ? 1 : -1;
      const spread = (0.35 + rand() * 0.95) * side;
      const nLen = (34 + rand() * 44) * (1 - t * 0.25);
      const ex = bx + Math.cos(baseAng + spread) * nLen;
      const ey = by + Math.sin(baseAng + spread) * nLen;
      const bright = 0.72 + rand() * 0.45;
      drawLine(bx, by, ex, ey, 1.55, [
        clampByte(28 * bright),
        clampByte(68 * bright),
        clampByte(30 * bright),
      ]);
    }
  }

  // Second pass: woody twig spines
  for (const [x0, y0, x1, y1, thick] of twigs) {
    drawLine(x0, y0, x1, y1, thick, [74, 52, 35]);
  }

  // Third pass: vibrant sunlit highland pine needles (crisp emerald/olive for both Night & Day!)
  for (const [x0, y0, x1, y1] of twigs) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const baseAng = Math.atan2(y1 - y0, x1 - x0);
    const count = Math.floor(len * 0.48);
    for (let i = 0; i < count; i++) {
      const t = 0.10 + rand() * 0.90;
      const bx = x0 + (x1 - x0) * t;
      const by = y0 + (y1 - y0) * t;
      const spread = (rand() - 0.5) * 2.2;
      const nLen = (26 + rand() * 38) * (1 - t * 0.2);
      const ex = bx + Math.cos(baseAng + spread) * nLen;
      const ey = by + Math.sin(baseAng + spread) * nLen;
      const tipWarm = rand();
      drawLine(bx, by, ex, ey, 1.45, [
        clampByte(68 + tipWarm * 44),
        clampByte(132 + tipWarm * 48),
        clampByte(58 + tipWarm * 22),
      ]);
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

      const ropeWidth = 0.085;
      const isKnot = knot < 0.13;
      const alpha = isKnot
        ? 1.0
        : dist < ropeWidth
          ? Math.max(0, Math.min(1, (ropeWidth - dist) / 0.03))
          : 0;

      const twist = Math.sin((u + v) * 140) * 12;
      const idx = (y * w + x) * 4;
      rgba[idx] = clampByte((isKnot ? 48 : 38) + twist * 0.4);
      rgba[idx + 1] = clampByte((isKnot ? 46 : 36) + twist * 0.4);
      rgba[idx + 2] = clampByte((isKnot ? 42 : 34) + twist * 0.3);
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

      const lum = (56 + tileShift + base * 26 + (fine - 0.5) * 16) * tileSeam;
      const idx = (y * w + x) * 4;
      albedo[idx] = clampByte(lum * 1.02);
      albedo[idx + 1] = clampByte(lum * 0.99);
      albedo[idx + 2] = clampByte(lum * 0.96);
      albedo[idx + 3] = 255;

      // Tam Đảo mountain evening mist creates subtle reflective slate wet sheen!
      const rVal = clampByte((0.30 + damp * 0.44 + (1 - tileSeam) * 0.42) * 255);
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

// ---- 12. Warm Glowing Alpine Café & Bar Interior Depth Map (Mơ Màng Coffee Glass Facade!) ----
function generateCafeInterior() {
  const w = 512;
  const h = 256;
  const rgba = Buffer.alloc(w * h * 4);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      // Warm cozy golden-amber interior gradient
      let r = 74 + (1 - v) * 86;
      let g = 42 + (1 - v) * 52;
      let b = 22 + (1 - v) * 20;

      // Three glowing horizontal backlit bar shelves with subtle glass/bottle silhouettes
      const shelfYs = [0.34, 0.56, 0.78];
      for (const sy of shelfYs) {
        const distY = Math.abs(v - sy);
        if (distY < 0.018) {
          // Dark wood shelf plank
          r *= 0.25;
          g *= 0.25;
          b *= 0.25;
        } else if (v < sy && sy - v < 0.13) {
          // Warm backlit glow directly above shelf
          const glow = Math.exp(-(sy - v) * 16) * 1.15;
          r += 155 * glow;
          g += 102 * glow;
          b += 42 * glow;
          // Subtle bottle/glass vertical silhouettes
          const bPhase = (u * 26) % 1;
          const bH = 0.055 + hash2(Math.floor(u * 26), Math.round(sy * 100), 99) * 0.055;
          if (bPhase > 0.24 && bPhase < 0.68 && sy - v < bH) {
            r *= 0.52;
            g *= 0.45;
            b *= 0.35;
          }
        }
      }

      // Warm hanging Edison pendant orbs along upper glass panes
      const lampXs = [0.14, 0.38, 0.62, 0.86];
      for (const lx of lampXs) {
        const d = Math.hypot((u - lx) * 2.0, v - 0.16);
        if (d < 0.24) {
          const halo = Math.exp(-d * 10.5);
          r += 235 * halo;
          g += 175 * halo;
          b += 84 * halo;
        }
      }

      // Crisp dark industrial steel window mullions (4 glass bays + transom bar)
      const isMullionX =
        Math.abs(u - 0.25) < 0.011 ||
        Math.abs(u - 0.5) < 0.011 ||
        Math.abs(u - 0.75) < 0.011 ||
        u < 0.014 ||
        u > 0.986;
      const isMullionY = v < 0.035 || v > 0.955 || Math.abs(v - 0.22) < 0.016;
      if (isMullionX || isMullionY) {
        r = 22;
        g = 24;
        b = 28;
      }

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

console.log('Generating Mơ Màng Show PBR textures...');
generateStageWood();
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
