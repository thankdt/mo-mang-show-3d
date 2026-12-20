import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import {
  createBotanicalShaderMaterial,
  createBotanicalSprayGeometry,
  createCurvedFrondBladeGeometry,
} from '@/scene/materials/foliageShader';
import {
  HatCaPlaqueText3D,
  StageMoMangMarqueeSign,
  TamDaoCliffSign3D,
} from '@/scene/components/CrispSign3D';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';

/**
 * True-scale local elevation anchors relative to VENUE_CONFIG.stageCenter.y (0.82m world):
 * - Circular wooden stage deck top: yLocal = +0.26 (1.08m world)
 * - Lower fore-stage wooden apron top: yLocal = -0.14 (0.68m world)
 *   -> Exact 40cm tall vertical slatted-wood circular stage drum riser!
 * - 5 sculptural S-wave wooden stairs descend from yLocal = -0.14 down to -0.84/-0.88
 *   meeting the main promenade floor (yLocal = -0.82, 0.00m world) seamlessly.
 */
const STAGE_DECK_NORMAL_SCALE = new THREE.Vector2(0.88, 0.88);
const STAGE_SLATS_NORMAL_SCALE = new THREE.Vector2(0.95, 0.95);
const STAGE_DECK_Y = 0.3;
const FORE_APRON_Y = -0.1;
const STAIR_X_LEFT = -3.75;
const STAIR_X_RIGHT = 3.9;
const FORE_APRON_Z_BASE = 5.42;

/**
 * Shared 2-crest sculptural S-wave profile along straight-across X (`STAIR_X_LEFT` to `STAIR_X_RIGHT`),
 * matching the real-life parallel stacked stairs in Mơ Màng Show (zero outward pie-fan flaring!).
 */
function stageFrontWaveZ(x: number): number {
  const u = THREE.MathUtils.clamp((x - STAIR_X_LEFT) / (STAIR_X_RIGHT - STAIR_X_LEFT), 0, 1);
  const envelope = 0.42 + 0.58 * Math.sin(u * Math.PI);
  return Math.sin(u * Math.PI * 3.65 - 0.18) * 0.24 * envelope;
}

/**
 * Smooth radial soft glow sprite texture for subtle photographic lens flares & light halos.
 */
function createWarmGlowTexture(innerRgba: string, midRgba: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 120);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.36, midRgba);
  g.addColorStop(0.88, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Delicate 4-point warm-white starburst sparkle texture for the 240-tip fiber-optic meadow curtain.
 */
function createStarSparkleTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const core = ctx.createRadialGradient(64, 64, 1, 64, 64, 52);
  core.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.22, 'rgba(255, 246, 218, 0.72)');
  core.addColorStop(0.55, 'rgba(255, 224, 165, 0.18)');
  core.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);

  const drawSpike = (rot: number, len: number, wid: number, alpha: number) => {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(rot);
    const sg = ctx.createLinearGradient(-len, 0, len, 0);
    sg.addColorStop(0, 'rgba(255, 248, 226, 0)');
    sg.addColorStop(0.42, `rgba(255, 248, 226, ${alpha * 0.55})`);
    sg.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
    sg.addColorStop(0.58, `rgba(255, 248, 226, ${alpha * 0.55})`);
    sg.addColorStop(1, 'rgba(255, 248, 226, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-len, -wid * 0.5, len * 2, wid);
    ctx.restore();
  };
  drawSpike(0, 54, 2.2, 0.85);
  drawSpike(Math.PI / 2, 54, 2.2, 0.85);
  drawSpike(Math.PI / 4, 34, 1.4, 0.45);
  drawSpike(-Math.PI / 4, 34, 1.4, 0.45);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Open-air electric cobalt-blue & cyan horizontal LED pixel-bar louver concert rig texture
 * (matching Photos 1, 2, 3, 5). Fades strictly to pure black/transparent well inside all
 * four margins (ZERO rectangular billboard border!) so Tam Đảo mountains stay visibly layered behind!
 */
function createStageLedWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);
  ctx.scale(0.5, 0.5);

  // 1. Subtle unclipped elliptical electric-cobalt atmospheric concert core
  ctx.save();
  ctx.translate(512, 256);
  ctx.scale(1.0, 0.52);
  const bg = ctx.createRadialGradient(0, 0, 16, 0, 0, 390);
  bg.addColorStop(0, 'rgba(18, 94, 255, 0.48)');
  bg.addColorStop(0.48, 'rgba(12, 62, 212, 0.24)');
  bg.addColorStop(0.82, 'rgba(8, 28, 120, 0.06)');
  bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(-512, -512, 1024, 1024);
  ctx.restore();

  // 2. 20 razor-crisp horizontal electric cobalt & cyan LED pixel-bar louvers with wide dark open-air gaps
  const barCount = 20;
  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const y = 54 + t * 404;
    const vFade = Math.pow(Math.max(0, Math.sin(t * Math.PI)), 0.72);
    const alpha = 0.22 + vFade * 0.74;

    const glow = ctx.createLinearGradient(72, y, 952, y);
    glow.addColorStop(0, 'rgba(18, 86, 255, 0)');
    glow.addColorStop(0.14, `rgba(26, 118, 255, ${alpha * 0.54})`);
    glow.addColorStop(0.5, `rgba(74, 194, 255, ${alpha * 0.8})`);
    glow.addColorStop(0.86, `rgba(26, 118, 255, ${alpha * 0.54})`);
    glow.addColorStop(1, 'rgba(18, 86, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(72, y - 5.2, 880, 10.4);

    const core = ctx.createLinearGradient(104, y, 920, y);
    core.addColorStop(0, 'rgba(92, 204, 255, 0)');
    core.addColorStop(0.18, `rgba(88, 198, 255, ${alpha * 0.86})`);
    core.addColorStop(0.5, `rgba(196, 240, 255, ${alpha})`);
    core.addColorStop(0.82, `rgba(88, 198, 255, ${alpha * 0.86})`);
    core.addColorStop(1, 'rgba(92, 204, 255, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(104, y - 1.5, 816, 3.0);
  }

  // 3. Subtle unclipped magenta-violet concert side accents well inside margins
  for (const [mx, my, mr, ma] of [
    [210, 205, 140, 0.24],
    [814, 205, 140, 0.22],
  ] as const) {
    const mg = ctx.createRadialGradient(mx, my, 8, mx, my, mr);
    mg.addColorStop(0, `rgba(208, 48, 255, ${ma})`);
    mg.addColorStop(1, 'rgba(208, 48, 255, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // 4. Guaranteed smooth elliptical vignette mask: 100% zero alpha along all four edges!
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.translate(512, 256);
  ctx.scale(1.0, 0.5);
  const mask = ctx.createRadialGradient(0, 0, 140, 0, 0, 488);
  mask.addColorStop(0, 'rgba(255, 255, 255, 1)');
  mask.addColorStop(0.72, 'rgba(255, 255, 255, 0.92)');
  mask.addColorStop(0.92, 'rgba(255, 255, 255, 0.14)');
  mask.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = mask;
  ctx.fillRect(-512, -512, 1024, 1024);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Vertical golden downward cove-light emissive gradient texture for slatted timber stair risers.
 * Bright warm 2700K gold directly beneath the overhanging bullnose LED strip (v = 1)
 * fading smoothly down across vertical wood slats to shadowed cedar at the tread crease (v = 0).
 */
function createRiserGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Luminous pale champagne-yellow downward cove wash across natural light pine boards (exact match to real night photos!)
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, '#FFFBE2');
  g.addColorStop(0.14, '#FFEDAE');
  g.addColorStop(0.36, '#F2D285');
  g.addColorStop(0.66, '#C8A564');
  g.addColorStop(0.88, '#8E7142');
  g.addColorStop(1.0, '#5B4628');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  const slats = 22;
  const slatW = 256 / slats;
  for (let i = 0; i < slats; i++) {
    const sx = i * slatW;
    const tone = ((i * 37) % 11) / 11;
    ctx.fillStyle =
      tone > 0.5
        ? `rgba(255, 248, 224, ${(tone - 0.5) * 0.14})`
        : `rgba(74, 54, 28, ${(0.5 - tone) * 0.14})`;
    ctx.fillRect(sx + 1.0, 0, slatW - 2.0, 128);
    // Fine hairline vertical board seam (NO heavy black jail-bars!)
    ctx.fillStyle = 'rgba(42, 30, 16, 0.34)';
    ctx.fillRect(sx, 0, 1.1, 128);
    ctx.fillStyle = 'rgba(255, 250, 228, 0.14)';
    ctx.fillRect(sx + 1.1, 0, 1.0, 96);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Dual-seam pale creamy-gold vertical pine drum cove-light texture for the 40cm tall circular stage drum
 * (exact match to real photos: warm luminous pale pine boards lit cleanly from bottom recessed LED seam!).
 */
function createDrumRiserGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, '#F6DF9F');
  g.addColorStop(0.2, '#C7AC7C');
  g.addColorStop(0.5, '#AF9366');
  g.addColorStop(0.76, '#DFBF7C');
  g.addColorStop(0.92, '#FCE5A0');
  g.addColorStop(1.0, '#FFFAD8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  const slats = 24;
  const slatW = 256 / slats;
  for (let i = 0; i < slats; i++) {
    const sx = i * slatW;
    ctx.fillStyle = 'rgba(42, 30, 16, 0.34)';
    ctx.fillRect(sx, 0, 1.0, 128);
    ctx.fillStyle = 'rgba(255, 248, 222, 0.14)';
    ctx.fillRect(sx + 1.0, 0, 1.0, 128);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(8, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Lush botanical herbs, fern fronds & ornamental meadow grasses texture for overflowing
 * greenery nestled snugly around the 17 matte-white ceramic planters.
 */
function createHerbFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  let seed = 9137;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  };

  for (let i = 0; i < 42; i++) {
    const frac = i / 41;
    const spread = (frac - 0.5) * 2.0;
    const startX = 128 + spread * 36 + (rnd() - 0.5) * 14;
    const startY = 250 - rnd() * 16;
    const tipX = 128 + spread * (112 + rnd() * 14);
    const tipY = 26 + Math.abs(spread) * 68 + rnd() * 44;
    const ctrlX = (startX + tipX) * 0.5 + spread * 22;
    const ctrlY = (startY + tipY) * 0.5 - 24;

    const gVal = Math.floor(88 + rnd() * 68);
    const rVal = Math.floor(42 + rnd() * 34);
    const bVal = Math.floor(32 + rnd() * 24);
    ctx.strokeStyle = `rgba(${rVal}, ${gVal}, ${bVal}, 0.94)`;
    ctx.lineWidth = 2.6 + rnd() * 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    const leaves = 5 + Math.floor(rnd() * 4);
    for (let k = 1; k <= leaves; k++) {
      const t = k / (leaves + 1);
      const omt = 1 - t;
      const lx = omt * omt * startX + 2 * omt * t * ctrlX + t * t * tipX;
      const ly = omt * omt * startY + 2 * omt * t * ctrlY + t * t * tipY;
      const side = k % 2 === 0 ? 1 : -1;
      const leafLen = (10 + rnd() * 11) * (1 - t * 0.45);
      const ang = Math.atan2(tipY - startY, tipX - startX) + side * (0.55 + rnd() * 0.35);
      ctx.fillStyle = `rgba(${rVal + 10}, ${Math.min(185, gVal + 18)}, ${bVal + 6}, 0.92)`;
      ctx.beginPath();
      ctx.ellipse(
        lx + Math.cos(ang) * leafLen * 0.45,
        ly + Math.sin(ang) * leafLen * 0.45,
        leafLen * 0.55,
        3.2 + rnd() * 2.0,
        ang,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  for (let i = 0; i < 24; i++) {
    const cx = 66 + rnd() * 124;
    const cy = 192 + rnd() * 54;
    const rx = 12 + rnd() * 16;
    const ry = 8 + rnd() * 12;
    ctx.fillStyle = `rgba(${34 + Math.floor(rnd() * 24)}, ${74 + Math.floor(rnd() * 42)}, ${28 + Math.floor(rnd() * 18)}, 0.88)`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, (rnd() - 0.5) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Organic cotton-cloud emissive falloff texture: rich warm 2700K honey-amber glow concentrated
 * in the lower belly (v < 0.45) fading softly upward to delicate cool-ivory cotton ridges (v > 0.78).
 */
function createCloudGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#3D2E1D');
  g.addColorStop(0.28, '#7A5934');
  g.addColorStop(0.55, '#D29B52');
  g.addColorStop(0.78, '#FFC96C');
  g.addColorStop(1.0, '#FFE4A6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  let seed = 3319;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  };
  for (let i = 0; i < 85; i++) {
    const cx = rnd() * 256;
    const cy = rnd() * 256;
    const rad = 14 + rnd() * 34;
    const bright = rnd() > 0.45;
    const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
    cg.addColorStop(0, bright ? 'rgba(255, 244, 214, 0.16)' : 'rgba(65, 42, 20, 0.14)');
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Crisp sheet music texture with subtle musical staff bars for the band's music stands.
 */
function createSheetMusicTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F3EAD4';
  ctx.fillRect(0, 0, 256, 256);

  const lamp = ctx.createRadialGradient(128, 32, 12, 128, 84, 190);
  lamp.addColorStop(0, 'rgba(255, 248, 224, 0.88)');
  lamp.addColorStop(0.55, 'rgba(245, 226, 186, 0.32)');
  lamp.addColorStop(1, 'rgba(120, 102, 82, 0.25)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(70, 56, 42, 0.26)';
  ctx.fillRect(126, 0, 4, 256);

  ctx.strokeStyle = 'rgba(42, 36, 30, 0.56)';
  ctx.lineWidth = 1.0;
  for (const pageX of [16, 140]) {
    for (let s = 0; s < 6; s++) {
      const sy = 26 + s * 36;
      for (let l = 0; l < 5; l++) {
        ctx.beginPath();
        ctx.moveTo(pageX, sy + l * 4);
        ctx.lineTo(pageX + 98, sy + l * 4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30, 26, 22, 0.72)';
      for (let n = 0; n < 7; n++) {
        const nx = pageX + 10 + n * 13;
        const ny = sy + ((s * 3 + n * 5) % 5) * 4;
        ctx.beginPath();
        ctx.ellipse(nx, ny, 2.6, 1.9, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an organic multi-lobed billowy cotton-cloud geometry (NO flat plastic spheres!)
 * using smooth anisotropic Gaussian lobes + soft cotton fBm displacement and vertical UVs
 * mapping v=0 at the warm glowing belly to v=1 at the cooler billowy upper cotton crest.
 */
function createOrganicCloudGeometry(variant: number) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);

  const lobes: Array<[number, number, number, number, number]> =
    variant === 0
      ? [
          [0.0, 0.35, 0.0, 0.42, 3.2],
          [-0.78, -0.05, 0.14, 0.34, 3.6],
          [0.82, -0.02, -0.1, 0.36, 3.4],
          [0.32, 0.55, 0.25, 0.26, 4.4],
          [-0.36, 0.42, -0.24, 0.24, 4.5],
          [1.0, -0.22, 0.12, 0.2, 5.2],
        ]
      : variant === 1
        ? [
            [-0.18, 0.42, 0.08, 0.4, 3.3],
            [0.68, 0.12, -0.06, 0.35, 3.6],
            [-0.86, -0.14, -0.12, 0.3, 3.9],
            [0.24, 0.52, -0.26, 0.25, 4.5],
            [-0.45, -0.12, 0.36, 0.22, 4.8],
            [0.95, -0.18, 0.18, 0.22, 5.0],
          ]
        : [
            [0.14, 0.46, -0.05, 0.38, 3.3],
            [-0.74, 0.04, 0.16, 0.34, 3.5],
            [0.84, -0.1, 0.12, 0.32, 3.7],
            [-0.25, 0.56, -0.22, 0.24, 4.6],
            [0.42, 0.24, 0.34, 0.24, 4.6],
            [-0.96, -0.24, -0.08, 0.19, 5.4],
          ];

  let minY = Infinity;
  let maxY = -Infinity;
  const xs = new Float32Array(pos.count);
  const ys = new Float32Array(pos.count);
  const zs = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i);
    const dy = pos.getY(i);
    const dz = pos.getZ(i);

    let lobeSum = 0;
    for (const [lx, ly, lz, amp, falloff] of lobes) {
      const d2 = (dx - lx) * (dx - lx) + (dy - ly) * (dy - ly) + (dz - lz) * (dz - lz);
      lobeSum += amp * Math.exp(-d2 * falloff);
    }

    const p = variant * 1.9;
    const fluff =
      0.045 * Math.sin(dx * 5.2 + p) * Math.cos(dy * 5.8 - p) +
      0.032 * Math.sin(dz * 6.6 + dy * 4.1 + p);

    const scale = 0.72 + lobeSum + fluff;
    const flatBottom = dy < 0 ? 0.62 : 1.04;
    const x = dx * 0.32 * scale;
    const y = dy * 0.17 * flatBottom * scale;
    const z = dz * 0.195 * scale;

    xs[i] = x;
    ys[i] = y;
    zs[i] = z;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const spanY = Math.max(0.001, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, xs[i], ys[i], zs[i]);
    const u = Math.atan2(zs[i], xs[i]) / (Math.PI * 2) + 0.5;
    const v = THREE.MathUtils.clamp((ys[i] - minY) / spanY, 0, 1);
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an organic multi-floret matte hydrangea bloom cluster geometry for 3D volumetric
 * fullness inside the rear floral arches and left parapet garden border.
 */
function createHydrangeaPuffGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.16, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;
    const bump =
      1.0 +
      0.16 * Math.sin(nx * 11.0 + ny * 7.0) * Math.cos(nz * 11.0 - ny * 5.0) +
      0.08 * Math.cos(nx * 17.0 - nz * 15.0);
    pos.setXYZ(i, x * bump * 1.08, y * bump * 0.88, z * bump * 1.04);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a planar-UV circular wooden stage deck cap (matching the exact timber plank scale
 * of the fore-apron & stairs — zero radial CylinderGeometry UV smearing in daylight!).
 */
function createRoundStageDeckCap(radius: number, thickness: number) {
  const segs = 72;
  const shape = new THREE.Shape();
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  shape.closePath();

  const bevel = 0.004;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: segs,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(norm.getY(i)) > 0.45) {
      uv.setXY(i, pos.getX(i) * 0.34, pos.getZ(i) * 0.34);
    } else {
      const ang = Math.atan2(pos.getZ(i), pos.getX(i));
      uv.setXY(i, ((ang + Math.PI * 2) % (Math.PI * 2)) * radius * 0.42, pos.getY(i) * 4.0);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Generates a TRUE ROUND cantilevered wooden fore-apron whose back/left/right hugs the circular
 * stage closely at `baseR` (100% circular cliffside silhouette, zero square corners!) while its
 * front edge (`STAIR_X_LEFT..STAIR_X_RIGHT`) follows the exact parallel 2-lobe S-wave of the stairs.
 */
function createCircularForeApron(
  baseR: number,
  zFrontBase: number,
  riserH: number,
  exposedRiserH: number,
  capH: number
) {
  const pts: Array<{ x: number; z: number; isFront?: boolean }> = [];
  const frontSegs = 56;
  const shoulderSegs = 14;
  const backArcSegs = 56;

  // 1. Front S-wave edge from left (`STAIR_X_LEFT`) to right (`STAIR_X_RIGHT`)
  for (let i = 0; i <= frontSegs; i++) {
    const u = i / frontSegs;
    const x = THREE.MathUtils.lerp(STAIR_X_LEFT, STAIR_X_RIGHT, u);
    const z = zFrontBase + stageFrontWaveZ(x);
    pts.push({ x, z, isFront: true });
  }

  // 2. Right rounded shoulder smoothly curving back onto the circle `r = baseR` at theta = 0.08*PI
  const rightJoinTheta = Math.PI * 0.08;
  const rP0 = new THREE.Vector2(STAIR_X_RIGHT, zFrontBase + stageFrontWaveZ(STAIR_X_RIGHT));
  const rP1 = new THREE.Vector2(baseR + 0.04, zFrontBase * 0.72);
  const rP2 = new THREE.Vector2(Math.cos(rightJoinTheta) * baseR, Math.sin(rightJoinTheta) * baseR);
  for (let i = 1; i <= shoulderSegs; i++) {
    const t = i / shoulderSegs;
    const omt = 1 - t;
    const x = omt * omt * rP0.x + 2 * omt * t * rP1.x + t * t * rP2.x;
    const z = omt * omt * rP0.y + 2 * omt * t * rP1.y + t * t * rP2.y;
    pts.push({ x, z });
  }

  // 3. Pure 100% circular cliffside back arc from `rightJoinTheta` around `-Z` to `leftJoinTheta`
  const leftJoinTheta = Math.PI * 0.92;
  for (let i = 1; i <= backArcSegs; i++) {
    const t = i / backArcSegs;
    // Sweep through 0 -> -PI/2 (back -Z) -> -PI (left) -> leftJoinTheta (equiv -1.08*PI)
    const theta = rightJoinTheta - t * (Math.PI * 2 - (leftJoinTheta - rightJoinTheta));
    pts.push({ x: Math.cos(theta) * baseR, z: Math.sin(theta) * baseR });
  }

  // 4. Left rounded shoulder curving forward along the cliffside hydrangea border back to `STAIR_X_LEFT`
  const lP0 = new THREE.Vector2(Math.cos(leftJoinTheta) * baseR, Math.sin(leftJoinTheta) * baseR);
  const lP1 = new THREE.Vector2(-(baseR + 0.04), zFrontBase * 0.72);
  const lP2 = new THREE.Vector2(STAIR_X_LEFT, zFrontBase + stageFrontWaveZ(STAIR_X_LEFT));
  for (let i = 1; i < shoulderSegs; i++) {
    const t = i / shoulderSegs;
    const omt = 1 - t;
    const x = omt * omt * lP0.x + 2 * omt * t * lP1.x + t * t * lP2.x;
    const z = omt * omt * lP0.y + 2 * omt * t * lP1.y + t * t * lP2.y;
    pts.push({ x, z });
  }

  const riserShape = new THREE.Shape();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) riserShape.moveTo(pts[i].x, -pts[i].z);
    else riserShape.lineTo(pts[i].x, -pts[i].z);
  }
  riserShape.closePath();

  const riserGeo = new THREE.ExtrudeGeometry(riserShape, {
    depth: riserH,
    bevelEnabled: false,
    curveSegments: 24,
  });
  riserGeo.rotateX(-Math.PI / 2);

  const rPos = riserGeo.attributes.position;
  const rNorm = riserGeo.attributes.normal;
  const rUv = riserGeo.attributes.uv;
  const overlapFloor = riserH - exposedRiserH;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    if (Math.abs(rNorm.getY(i)) > 0.5) {
      rUv.setXY(i, vx * 0.34, vz * 0.34);
    } else {
      const u = (vx - STAIR_X_LEFT) * 0.48 + vz * 0.18;
      const vGrad = THREE.MathUtils.clamp((vy - overlapFloor) / Math.max(0.02, exposedRiserH), 0, 1);
      rUv.setXY(i, u, vGrad);
    }
  }
  rUv.needsUpdate = true;

  // Outward-offset overhanging bullnose tread cap (+0.028m)
  const capOffset = 0.028;
  const capShape = new THREE.Shape();
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    // Outward normal for CCW-in-XZ (actually pts go left->right along +Z then around back -> CW in XZ -> outward is (-tz, tx))
    let nx = -tz / tLen;
    let nz = tx / tLen;
    if (nx * curr.x + nz * curr.z < 0) {
      nx = -nx;
      nz = -nz;
    }
    const cx = curr.x + nx * capOffset;
    const cz = curr.z + nz * capOffset;
    if (i === 0) capShape.moveTo(cx, -cz);
    else capShape.lineTo(cx, -cz);
  }
  capShape.closePath();

  const bevel = 0.0035;
  const capGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: Math.max(0.01, capH - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });
  capGeo.rotateX(-Math.PI / 2);
  capGeo.translate(0, riserH + bevel, 0);

  const cPos = capGeo.attributes.position;
  const cNorm = capGeo.attributes.normal;
  const cUv = capGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    if (Math.abs(cNorm.getY(i)) > 0.45) {
      cUv.setXY(i, cPos.getX(i) * 0.34, cPos.getZ(i) * 0.34);
    } else {
      cUv.setXY(i, (cPos.getX(i) + cPos.getZ(i) * 0.4) * 0.42, cPos.getY(i) * 3.5);
    }
  }
  cUv.needsUpdate = true;

  // Front S-wave + side shoulder LED cove strip tucked right beneath overhanging bullnose!
  const ledPts: THREE.Vector3[] = [];
  for (let i = 0; i <= frontSegs; i++) {
    const p = pts[i];
    ledPts.push(new THREE.Vector3(p.x, riserH - 0.008, p.z + 0.015));
  }
  const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 76, 0.0105, 6, false);

  return { riserGeo, capGeo, ledGeo };
}

/**
 * Generates a STRAIGHT-UP PARALLEL S-WAVE wooden stair step (constant X width `STAIR_X_LEFT..STAIR_X_RIGHT`
 * on EVERY step — ZERO outward flaring "bè bè qua 2 bên", crisp vertical slatted risers climbing straight up!).
 */
function createStraightUpWaveStep(
  zFrontBase: number,
  zBack: number,
  riserH: number,
  exposedRiserH: number,
  capH: number,
  xInset = 0
) {
  const xL = STAIR_X_LEFT + xInset;
  const xR = STAIR_X_RIGHT - xInset;
  const segs = 56;
  const frontPts: Array<{ x: number; z: number }> = [];
  const arcLens: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = THREE.MathUtils.lerp(xL, xR, u);
    const z = zFrontBase + stageFrontWaveZ(x);
    frontPts.push({ x, z });
    if (i === 0) arcLens.push(0);
    else arcLens.push(arcLens[i - 1] + Math.hypot(x - frontPts[i - 1].x, z - frontPts[i - 1].z));
  }

  const riserShape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    if (i === 0) riserShape.moveTo(frontPts[i].x, -frontPts[i].z);
    else riserShape.lineTo(frontPts[i].x, -frontPts[i].z);
  }
  // Straight parallel right & left edges running cleanly straight back to `zBack`!
  riserShape.lineTo(xR, -zBack);
  riserShape.lineTo(xL, -zBack);
  riserShape.closePath();

  const riserGeo = new THREE.ExtrudeGeometry(riserShape, {
    depth: riserH,
    bevelEnabled: false,
    curveSegments: segs,
  });
  riserGeo.rotateX(-Math.PI / 2);

  const rPos = riserGeo.attributes.position;
  const rNorm = riserGeo.attributes.normal;
  const rUv = riserGeo.attributes.uv;
  const overlapFloor = riserH - exposedRiserH;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    if (Math.abs(rNorm.getY(i)) > 0.5) {
      rUv.setXY(i, vx * 0.34, vz * 0.34);
    } else if (Math.abs(rNorm.getX(i)) > 0.85) {
      // Crisp vertical timber slats along the straight parallel left & right stair cheeks!
      const vGrad = THREE.MathUtils.clamp((vy - overlapFloor) / Math.max(0.02, exposedRiserH), 0, 1);
      rUv.setXY(i, vz * 0.52, vGrad * 0.65);
    } else {
      const u = THREE.MathUtils.clamp((vx - xL) / Math.max(0.01, xR - xL), 0, 1);
      const sArc = u * arcLens[segs];
      const vGrad = THREE.MathUtils.clamp((vy - overlapFloor) / Math.max(0.02, exposedRiserH), 0, 1);
      rUv.setXY(i, sArc * 0.5, vGrad);
    }
  }
  rUv.needsUpdate = true;

  const capOverhangZ = 0.028;
  const capOverhangX = 0.014;
  const capShape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const p = frontPts[i];
    const cx = i === 0 ? p.x - capOverhangX : i === segs ? p.x + capOverhangX : p.x;
    const cz = p.z + capOverhangZ;
    if (i === 0) capShape.moveTo(cx, -cz);
    else capShape.lineTo(cx, -cz);
  }
  capShape.lineTo(xR + capOverhangX, -(zBack - 0.02));
  capShape.lineTo(xL - capOverhangX, -(zBack - 0.02));
  capShape.closePath();

  const bevel = 0.0035;
  const capGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: Math.max(0.01, capH - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: segs,
  });
  capGeo.rotateX(-Math.PI / 2);
  capGeo.translate(0, riserH + bevel, 0);

  const cPos = capGeo.attributes.position;
  const cNorm = capGeo.attributes.normal;
  const cUv = capGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    if (Math.abs(cNorm.getY(i)) > 0.45) {
      cUv.setXY(i, cPos.getX(i) * 0.34, cPos.getZ(i) * 0.34);
    } else {
      cUv.setXY(i, (cPos.getX(i) + cPos.getZ(i) * 0.4) * 0.42, cPos.getY(i) * 3.5);
    }
  }
  cUv.needsUpdate = true;

  const ledPts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const p = frontPts[i];
    ledPts.push(new THREE.Vector3(p.x, riserH - 0.008, p.z + 0.015));
  }
  const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts), 76, 0.0105, 6, false);

  return { riserGeo, capGeo, ledGeo };
}

/**
 * Naturally Proportioned Organic Billowy Glowing Cotton-Cloud Pendant Lantern suspended beneath
 * the circular glass skylight grid (16 organic clouds with warm amber underside falloff — zero plastic spheres!).
 */
function HangingCloudLamp({
  position,
  wireLen = 0.42,
  scale = 1,
  rotY = 0,
  isDay,
  cloudGeo,
  cloudMat,
  glowMap,
}: {
  position: [number, number, number];
  wireLen?: number;
  scale?: number;
  rotY?: number;
  isDay: boolean;
  cloudGeo: THREE.BufferGeometry;
  cloudMat: THREE.Material;
  glowMap: THREE.Texture;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, wireLen * 0.5, 0]}>
        <cylinderGeometry args={[0.0028, 0.0028, wireLen, 4]} />
        <meshBasicMaterial color="#94A3B8" transparent opacity={0.58} />
      </mesh>
      <group scale={scale}>
        <mesh geometry={cloudGeo} material={cloudMat} />
        {!isDay && (
          <sprite position={[0, -0.04, 0]} scale={[0.84, 0.58, 1]}>
            <spriteMaterial
              map={glowMap}
              color="#FFCE73"
              transparent
              opacity={0.21}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>
        )}
      </group>
    </group>
  );
}

/**
 * High-resolution 512×512 backlit golden-veined translucent butterfly-wing / lotus-petal texture
 * (exact match to Photo 4 close-up!). Delicate translucent golden silk interior, luminous
 * warm-ivory fiber-optic contour outline, and curving botanical rib veins.
 */
function createLotusPetalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.scale(0.5, 0.5);

  ctx.beginPath();
  ctx.moveTo(256, 498);
  ctx.bezierCurveTo(408, 408, 434, 198, 256, 16);
  ctx.bezierCurveTo(78, 198, 104, 408, 256, 498);
  ctx.closePath();

  const g = ctx.createRadialGradient(256, 438, 20, 256, 265, 315);
  g.addColorStop(0.0, 'rgba(255, 250, 224, 0.94)');
  g.addColorStop(0.28, 'rgba(255, 222, 126, 0.74)');
  g.addColorStop(0.68, 'rgba(242, 162, 46, 0.56)');
  g.addColorStop(0.92, 'rgba(255, 212, 118, 0.68)');
  g.addColorStop(1.0, 'rgba(255, 245, 205, 0.92)');
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  ctx.clip();

  ctx.strokeStyle = 'rgba(255, 252, 232, 0.94)';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(256, 496);
  ctx.lineTo(256, 24);
  ctx.stroke();

  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const absI = Math.abs(i);
    ctx.lineWidth = Math.max(2.2, 4.4 - absI * 0.55);
    ctx.strokeStyle = `rgba(255, 244, 196, ${0.86 - absI * 0.09})`;
    ctx.beginPath();
    ctx.moveTo(256, 488 - absI * 16);
    ctx.bezierCurveTo(
      256 + i * 38,
      368 - absI * 10,
      256 + i * 48,
      210 + absI * 12,
      256 + i * 16,
      56 + absI * 22
    );
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 244, 194, 0.45)';
  ctx.lineWidth = 18;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(256, 498);
  ctx.bezierCurveTo(408, 408, 434, 198, 256, 16);
  ctx.bezierCurveTo(78, 198, 104, 408, 256, 498);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 252, 232, 0.98)';
  ctx.lineWidth = 7.5;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Sculpted 3D cupped & gracefully arched lotus/butterfly-wing petal geometry.
 */
function createCuppedPetalGeometry(width: number, height: number, archDepth: number, cupDepth: number) {
  const g = new THREE.PlaneGeometry(width, height, 10, 12);
  g.translate(0, height * 0.5, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / height));
    const nx = Math.max(-1, Math.min(1, x / (width * 0.5)));
    const archZ =
      Math.sin(t * Math.PI) * archDepth -
      (1 - nx * nx) * cupDepth * Math.sin(t * Math.PI) -
      Math.pow(t, 2.2) * archDepth * 0.35;
    pos.setZ(i, archZ);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Giant (~1.4m tall) Multi-Layered Translucent Glowing Golden Lotus-Wing / Butterfly-Petal Light Sculpture
 * flanking BOTH left & right of "Mơ Màng Show" (signature stage art piece in Photos 1–5!).
 */
function GlowingLotusSculpture({
  position,
  rotY = 0,
  mirror = 1,
  scale = 1,
  stemHeight = 1.15,
  isDay,
  glowMap,
  outerPetalGeo,
  innerPetalGeo,
  petalMat,
  innerPetalMat,
}: {
  position: [number, number, number];
  rotY?: number;
  mirror?: number;
  scale?: number;
  stemHeight?: number;
  isDay: boolean;
  glowMap: THREE.Texture;
  outerPetalGeo: THREE.BufferGeometry;
  innerPetalGeo: THREE.BufferGeometry;
  petalMat: THREE.Material;
  innerPetalMat: THREE.Material;
}) {
  const { mergedOuterGeo, mergedInnerGeo } = useMemo(() => {
    const outerDefs = [
      { rotZ: 0.04, rotX: -0.14, rotY: 0.0, z: 0.02, s: [1.0, 1.16, 1] as [number, number, number] },
      { rotZ: 0.38, rotX: -0.18, rotY: -0.12, z: 0.0, s: [1.08, 1.28, 1] as [number, number, number] },
      { rotZ: -0.34, rotX: -0.18, rotY: 0.12, z: 0.0, s: [1.02, 1.2, 1] as [number, number, number] },
      { rotZ: 0.74, rotX: -0.22, rotY: -0.22, z: -0.02, s: [1.04, 1.22, 1] as [number, number, number] },
      { rotZ: -0.7, rotX: -0.22, rotY: 0.22, z: -0.02, s: [0.96, 1.1, 1] as [number, number, number] },
      { rotZ: 1.08, rotX: -0.28, rotY: -0.3, z: -0.04, s: [0.88, 1.0, 1] as [number, number, number] },
      { rotZ: -1.04, rotX: -0.28, rotY: 0.3, z: -0.04, s: [0.82, 0.92, 1] as [number, number, number] },
    ];
    const innerDefs = [
      { rotZ: 0.0, rotX: 0.04, rotY: 0.0, z: 0.1, s: [0.92, 0.98, 1] as [number, number, number] },
      { rotZ: 0.36, rotX: 0.0, rotY: -0.14, z: 0.08, s: [0.88, 0.94, 1] as [number, number, number] },
      { rotZ: -0.36, rotX: 0.0, rotY: 0.14, z: 0.08, s: [0.88, 0.94, 1] as [number, number, number] },
      { rotZ: 0.72, rotX: -0.06, rotY: -0.22, z: 0.06, s: [0.8, 0.86, 1] as [number, number, number] },
      { rotZ: -0.72, rotX: -0.06, rotY: 0.22, z: 0.06, s: [0.8, 0.86, 1] as [number, number, number] },
    ];
    return {
      mergedOuterGeo: mergeStaticGeos(
        outerDefs.map((p) => placeGeo(outerPetalGeo.clone(), [0, 0, p.z], [p.rotX, p.rotY, p.rotZ], p.s))
      ),
      mergedInnerGeo: mergeStaticGeos(
        innerDefs.map((p) => placeGeo(innerPetalGeo.clone(), [0, 0.03, p.z], [p.rotX, p.rotY, p.rotZ], p.s))
      ),
    };
  }, [outerPetalGeo, innerPetalGeo]);

  useEffect(() => {
    return () => {
      mergedOuterGeo.dispose();
      mergedInnerGeo.dispose();
    };
  }, [mergedOuterGeo, mergedInnerGeo]);

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={[scale, scale, scale]}>
      <mesh position={[0, stemHeight * 0.5, 0]}>
        <cylinderGeometry args={[0.015, 0.022, stemHeight, 8]} />
        <meshStandardMaterial color="#D4CFC4" roughness={0.58} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[0.11, 0.13, 0.05, 12]} />
        <meshStandardMaterial color="#181C24" roughness={0.55} metalness={0.5} />
      </mesh>
      <group position={[0, stemHeight - 0.08, 0.06]} rotation={[0.18, 0, 0.14 * mirror]}>
        <mesh geometry={mergedOuterGeo} material={petalMat} />
        <mesh geometry={mergedInnerGeo} material={innerPetalMat} />
        <mesh position={[0, 0.08, 0.08]}>
          <sphereGeometry args={[0.07, 10, 10]} />
          <meshStandardMaterial
            color="#FFF7D6"
            emissive={isDay ? '#000000' : '#FFD464'}
            emissiveIntensity={isDay ? 0.15 : 1.75}
            roughness={0.35}
            toneMapped
          />
        </mesh>
        {!isDay && (
          <sprite position={[0, 0.42, 0.16]} scale={[1.75, 1.45, 1]}>
            <spriteMaterial
              map={glowMap}
              color="#FFC85A"
              transparent
              opacity={0.28}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>
        )}
      </group>
    </group>
  );
}

/**
 * Lush Organic Pastel Pink / Blue / Lavender / Cream Floral & Hydrangea Arch curving behind the band
 * and framing "Mơ Màng Show" (matching Photo 4 right side & Photos 1–3, 5!).
 */
function StageFloralArch({
  position,
  side,
  isDay,
  hydrangeaMap,
  stageHerbMat,
  archLeafGeo,
  glowMap,
  puffGeo,
}: {
  position: [number, number, number];
  side: -1 | 1;
  isDay: boolean;
  hydrangeaMap: THREE.Texture;
  stageHerbMat: THREE.Material;
  archLeafGeo: THREE.BufferGeometry;
  glowMap: THREE.Texture;
  puffGeo: THREE.BufferGeometry;
}) {
  const nodes = [
    { x: 0.12 * side, y: 0.36, z: 0.18, s: 1.18, rot: 0.12, tint: '#E8B8CE' },
    { x: 0.08 * side, y: 0.84, z: 0.12, s: 1.12, rot: 0.72, tint: '#B8D4F4' },
    { x: 0.02 * side, y: 1.32, z: 0.08, s: 1.06, rot: 1.34, tint: '#D8C2F4' },
    { x: -0.06 * side, y: 1.82, z: 0.05, s: 1.0, rot: 0.45, tint: '#F6C8D4' },
    { x: -0.22 * side, y: 2.32, z: 0.04, s: 0.94, rot: 1.05, tint: '#F8D4C2' },
    { x: -0.46 * side, y: 2.76, z: 0.04, s: 0.86, rot: 0.25, tint: '#C2D8F6' },
    { x: -0.78 * side, y: 3.04, z: 0.05, s: 0.74, rot: 0.88, tint: '#EED0E4' },
  ];

  const puffs = [
    { x: 0.24 * side, y: 0.44, z: 0.34, s: 1.18, col: '#EC8EB8' },
    { x: -0.14 * side, y: 0.56, z: 0.32, s: 1.05, col: '#7EB8F0' },
    { x: 0.18 * side, y: 0.96, z: 0.28, s: 1.12, col: '#C49CF0' },
    { x: -0.12 * side, y: 1.16, z: 0.28, s: 0.98, col: '#F5C4B4' },
    { x: 0.12 * side, y: 1.52, z: 0.26, s: 1.08, col: '#F29AC2' },
    { x: -0.18 * side, y: 1.7, z: 0.24, s: 0.96, col: '#88C2F2' },
    { x: -0.06 * side, y: 2.08, z: 0.22, s: 1.02, col: '#C8A4F2' },
    { x: -0.34 * side, y: 2.46, z: 0.2, s: 0.94, col: '#F4A6C8' },
    { x: -0.2 * side, y: 2.66, z: 0.18, s: 0.86, col: '#F6E8DC' },
    { x: -0.62 * side, y: 2.92, z: 0.18, s: 0.88, col: '#8CC4F4' },
    { x: -0.92 * side, y: 3.06, z: 0.16, s: 0.76, col: '#EBA0C8' },
  ];

  return (
    <group position={position}>
      <mesh position={[0.1 * side, 0.12, 0.1]} castShadow>
        <cylinderGeometry args={[0.22, 0.26, 0.24, 12]} />
        <meshStandardMaterial color="#181B22" roughness={0.62} metalness={0.38} />
      </mesh>
      {nodes.map((n, idx) => (
        <group key={idx} position={[n.x, n.y, n.z]} rotation={[0, n.rot, -side * idx * 0.04]}>
          <mesh>
            <planeGeometry args={[1.08 * n.s, 0.98 * n.s]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.3}
              side={THREE.DoubleSide}
              roughness={0.86}
              color={isDay ? '#FAF2F4' : n.tint}
              emissive={isDay ? '#000000' : idx < 2 ? '#344888' : '#7A4260'}
              emissiveIntensity={isDay ? 0 : 0.44}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.04 * n.s, 0.94 * n.s]} />
            <meshStandardMaterial
              map={hydrangeaMap}
              alphaTest={0.3}
              side={THREE.DoubleSide}
              roughness={0.86}
              color={isDay ? '#F6ECEE' : n.tint}
              emissive={isDay ? '#000000' : '#6A3A54'}
              emissiveIntensity={isDay ? 0 : 0.38}
            />
          </mesh>
          <mesh
            position={[0.18 * side, -0.34 * n.s, -0.06]}
            rotation={[0, 0.4 * side, -0.35 * side]}
            scale={n.s}
            geometry={archLeafGeo}
            material={stageHerbMat}
          />
        </group>
      ))}
      {puffs.map((p, idx) => (
        <mesh key={`pf-${idx}`} geometry={puffGeo} position={[p.x, p.y, p.z]} scale={p.s}>
          <meshStandardMaterial
            color={p.col}
            roughness={0.94}
            metalness={0.0}
            emissive={isDay ? '#000000' : idx < 2 ? '#344888' : p.col}
            emissiveIntensity={isDay ? 0 : 0.16}
          />
        </mesh>
      ))}
      {!isDay && (
        <sprite position={[-0.08 * side, 1.5, 0.34]} scale={[1.45, 2.15, 1]}>
          <spriteMaterial
            map={glowMap}
            color="#FFC898"
            transparent
            opacity={0.16}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
    </group>
  );
}

/**
 * Authentic Pro Acoustic Concert Band Setup sitting cleanly on the circular stage deck (y = STAGE_DECK_Y):
 * - Dark midnight-shell acoustic drum kit + brushed brass cymbals
 * - Sleek black stage keyboard on chrome X-stand
 * - 2 perforated black metal music stands with glowing warm gooseneck clip lamps & textured sheet music
 * - 3 ornate white musician chairs on stage
 * - 2 compact black floor moving-head stage wash fixtures
 * - Rich dark walnut-burst acoustic guitar + coiled stage audio cables running down the 40cm drum to monitors & PA sub
 */
function StageBandInstruments({
  isDay,
  whiteChairScene,
  sheetMusicTex,
}: {
  isDay: boolean;
  whiteChairScene: THREE.Object3D;
  sheetMusicTex: THREE.Texture;
}) {
  const chromeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#CFD6E2', roughness: 0.2, metalness: 0.88 }),
    []
  );
  const brassMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#D4A84E', roughness: 0.26, metalness: 0.85 }),
    []
  );
  const drumShellMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1E2430', roughness: 0.28, metalness: 0.42 }),
    []
  );
  const drumHeadMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#DDD7CB', roughness: 0.56, metalness: 0.04 }),
    []
  );
  const darkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#12151B', roughness: 0.46, metalness: 0.6 }),
    []
  );
  const cableMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#14171E', roughness: 0.7, metalness: 0.14 }),
    []
  );

  // Batched 3 Ornate White Musician Chairs on Stage (1 draw call instead of 39!)
  const mergedMusicianChairs = useMemo(() => {
    const placements = [
      { pos: [-1.45, 0.0, -0.35] as [number, number, number], rotY: 0.48 },
      { pos: [1.45, 0.0, -0.15] as [number, number, number], rotY: -0.52 },
      { pos: [2.05, 0.0, -0.75] as [number, number, number], rotY: -0.68 },
    ];
    whiteChairScene.updateMatrixWorld(true);
    const baseParts: THREE.BufferGeometry[] = [];
    let mat: THREE.MeshStandardMaterial | null = null;
    whiteChairScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        baseParts.push(g);
        if (!mat && m.material) mat = (m.material as THREE.MeshStandardMaterial).clone();
      }
    });
    const singleChair = baseParts.length > 0 ? mergeStaticGeos(baseParts) : new THREE.BufferGeometry();
    const allThree = mergeStaticGeos(
      placements.map((p) => placeGeo(singleChair.clone(), p.pos, [0, p.rotY, 0], 0.96))
    );
    singleChair.dispose();
    return {
      geo: allThree,
      mat: mat ?? new THREE.MeshStandardMaterial({ color: '#EFE8DC', roughness: 0.44, metalness: 0.22 }),
    };
  }, [whiteChairScene]);

  const guitarBodyGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.24);
    s.bezierCurveTo(0.21, -0.24, 0.22, -0.02, 0.12, 0.04);
    s.bezierCurveTo(0.17, 0.12, 0.15, 0.24, 0, 0.25);
    s.bezierCurveTo(-0.15, 0.24, -0.17, 0.12, -0.12, 0.04);
    s.bezierCurveTo(-0.22, -0.02, -0.21, -0.24, 0, -0.24);
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.082,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
    });
  }, []);

  const gooseneckGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.155, -0.005),
      new THREE.Vector3(0, 0.245, 0.02),
      new THREE.Vector3(0, 0.275, 0.085),
      new THREE.Vector3(0, 0.245, 0.135),
    ]);
    return new THREE.TubeGeometry(curve, 14, 0.0045, 6, false);
  }, []);

  // Coiled XLR / instrument cables relative to STAGE_DECK_Y (so fore-apron floor is at dy = FORE_APRON_Y - STAGE_DECK_Y = -0.40!)
  const stageCableGeos = useMemo(() => {
    const apronDy = FORE_APRON_Y - STAGE_DECK_Y + 0.008; // -0.392 relative to stage deck!
    const makeCable = (pts: Array<[number, number, number]>, r = 0.0085, tubularSegs = 52) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return new THREE.TubeGeometry(curve, tubularSegs, r, 6, false);
    };

    const makeCoil = (cx: number, cy: number, cz: number, rad: number, turns = 2.6) => {
      const pts: THREE.Vector3[] = [];
      const steps = 38;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * Math.PI * 2 * turns;
        const rr = rad * (0.86 + t * 0.22);
        pts.push(new THREE.Vector3(cx + Math.cos(a) * rr, cy + t * 0.006, cz + Math.sin(a) * rr));
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.0075, 5, false);
    };

    return mergeStaticGeos([
      // Stage deck down the 40cm circular drum to Left Wedge Monitor ([-2.55, -0.14, 4.15])
      makeCable([
        [-1.8, 0.01, -0.6],
        [-2.38, 0.01, 0.95],
        [-2.62, 0.01, 2.36],
        [-2.62, -0.18, 2.62],
        [-2.58, apronDy, 2.86],
        [-2.32, apronDy, 3.68],
        [-2.44, apronDy, 4.06],
      ]),
      // Left Wedge Monitor daisy-chain over to Dual-Stack PA Subwoofer ([-3.85, -0.14, 4.45])
      makeCable([
        [-2.78, apronDy, 4.22],
        [-3.18, apronDy, 4.52],
        [-3.55, apronDy, 4.5],
        [-3.74, apronDy, 4.42],
      ]),
      // Stage deck down the 40cm circular drum to Right Wedge Monitor ([2.55, -0.14, 4.10])
      makeCable([
        [1.55, 0.01, -0.75],
        [2.22, 0.01, 0.82],
        [2.58, 0.01, 2.34],
        [2.6, -0.18, 2.6],
        [2.56, apronDy, 2.86],
        [2.38, apronDy, 3.66],
        [2.46, apronDy, 4.02],
      ]),
      // Coiled slack cable loops resting beside monitors, PA sub & guitarist
      makeCoil(-2.18, apronDy, 4.42, 0.14, 2.5),
      makeCoil(2.2, apronDy, 4.38, 0.13, 2.3),
      makeCoil(-3.36, apronDy, 4.74, 0.15, 2.8),
      makeCoil(-1.82, 0.009, 0.56, 0.13, 2.4),
    ]);
  }, []);

  useEffect(() => {
    return () => {
      chromeMat.dispose();
      brassMat.dispose();
      drumShellMat.dispose();
      drumHeadMat.dispose();
      darkMat.dispose();
      cableMat.dispose();
      guitarBodyGeo.dispose();
      gooseneckGeo.dispose();
      stageCableGeos.dispose();
      mergedMusicianChairs.geo.dispose();
      mergedMusicianChairs.mat.dispose();
    };
  }, [
    chromeMat,
    brassMat,
    drumShellMat,
    drumHeadMat,
    darkMat,
    cableMat,
    guitarBodyGeo,
    gooseneckGeo,
    stageCableGeos,
    mergedMusicianChairs,
  ]);

  return (
    <group name="StageBandInstruments" position={[0, STAGE_DECK_Y, 0]}>
      {/* Dark Pro Acoustic Drum Kit (stage rear-left) */}
      <group position={[-1.4, 0.0, -1.25]} rotation={[0, 0.18, 0]}>
        <mesh position={[0, 0.33, 0]} rotation={[Math.PI / 2, 0, 0]} material={drumShellMat} castShadow>
          <cylinderGeometry args={[0.3, 0.3, 0.42, 24]} />
        </mesh>
        <mesh position={[0, 0.33, 0.215]} rotation={[Math.PI / 2, 0, 0]} material={drumHeadMat}>
          <cylinderGeometry args={[0.28, 0.28, 0.02, 24]} />
        </mesh>
        <mesh position={[-0.17, 0.72, 0.02]} rotation={[0.32, 0, 0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.13, 0.13, 0.18, 18]} />
        </mesh>
        <mesh position={[0.17, 0.7, 0.02]} rotation={[0.32, 0, -0.12]} material={drumShellMat}>
          <cylinderGeometry args={[0.15, 0.15, 0.2, 18]} />
        </mesh>
        <mesh position={[0.46, 0.44, -0.1]} material={drumShellMat}>
          <cylinderGeometry args={[0.18, 0.18, 0.36, 18]} />
        </mesh>
        {[
          [-0.6, 0.9, -0.05, 0.17],
          [-0.46, 1.2, 0.16, 0.21],
          [0.55, 1.15, 0.12, 0.24],
        ].map(([cx, cy, cz, r], i) => (
          <group key={i}>
            <mesh position={[cx, cy / 2, cz]} material={chromeMat}>
              <cylinderGeometry args={[0.01, 0.012, cy, 8]} />
            </mesh>
            <mesh position={[cx, cy, cz]} rotation={[0.16, 0, i === 2 ? -0.18 : 0.14]} material={brassMat}>
              <cylinderGeometry args={[r, r * 1.02, 0.01, 20]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Pro Stage Piano / Keyboard on X-Stand (stage rear-right) */}
      <group position={[1.38, 0.0, -1.15]} rotation={[0, -0.34, 0]}>
        <mesh position={[0, 0.76, 0]} material={darkMat} castShadow>
          <boxGeometry args={[1.3, 0.095, 0.35]} />
        </mesh>
        <mesh position={[0, 0.815, 0.05]}>
          <boxGeometry args={[1.16, 0.02, 0.14]} />
          <meshStandardMaterial color="#EAE7DF" roughness={0.3} />
        </mesh>
        {[-0.4, 0.4].map((kx, idx) => (
          <group key={idx}>
            <mesh position={[kx, 0.38, 0]} rotation={[0, 0, 0.42]} material={darkMat}>
              <boxGeometry args={[0.026, 0.85, 0.026]} />
            </mesh>
            <mesh position={[kx, 0.38, 0]} rotation={[0, 0, -0.42]} material={darkMat}>
              <boxGeometry args={[0.026, 0.85, 0.026]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Batched 3 Ornate White Musician Chairs on Stage (1 draw call instead of 39!) */}
      <mesh geometry={mergedMusicianChairs.geo} material={mergedMusicianChairs.mat} castShadow receiveShadow />

      {/* Pro Perforated Music Stands with Glowing Warm Gooseneck Clip Lamps & Sheet Music */}
      {[
        { pos: [-1.05, 0.0, 0.25] as [number, number, number], rotY: 0.38 },
        { pos: [1.05, 0.0, 0.32] as [number, number, number], rotY: -0.42 },
      ].map((ms, idx) => (
        <group key={idx} position={ms.pos} rotation={[0, ms.rotY, 0]}>
          <mesh position={[0, 0.52, 0]} material={darkMat}>
            <cylinderGeometry args={[0.011, 0.014, 1.04, 6]} />
          </mesh>
          <mesh position={[0, 0.05, 0]} material={darkMat}>
            <cylinderGeometry args={[0.02, 0.22, 0.1, 3]} />
          </mesh>
          <group position={[0, 1.04, 0.02]} rotation={[-0.48, 0, 0]}>
            <mesh material={darkMat} castShadow>
              <boxGeometry args={[0.46, 0.32, 0.014]} />
            </mesh>
            <mesh position={[0, -0.155, 0.024]} material={darkMat}>
              <boxGeometry args={[0.46, 0.014, 0.042]} />
            </mesh>
            <mesh position={[0, 0.006, 0.012]}>
              <planeGeometry args={[0.4, 0.27]} />
              <meshStandardMaterial
                map={sheetMusicTex}
                emissiveMap={sheetMusicTex}
                color={isDay ? '#EFE7D4' : '#E8D8B8'}
                emissive={isDay ? '#000000' : '#FFCA6C'}
                emissiveIntensity={isDay ? 0 : 0.58}
                roughness={0.9}
              />
            </mesh>
            <mesh position={[0, 0.16, 0.0]} material={darkMat}>
              <boxGeometry args={[0.044, 0.026, 0.028]} />
            </mesh>
            <mesh geometry={gooseneckGeo} material={darkMat} />
            <group position={[0, 0.242, 0.14]} rotation={[0.48, 0, 0]}>
              <mesh material={darkMat}>
                <boxGeometry args={[0.18, 0.018, 0.036]} />
              </mesh>
              <mesh position={[0, -0.01, 0.002]}>
                <boxGeometry args={[0.155, 0.008, 0.02]} />
                <meshStandardMaterial
                  color="#FFF4D2"
                  emissive="#FFCE6C"
                  emissiveIntensity={isDay ? 0 : 2.15}
                  toneMapped={isDay}
                />
              </mesh>
            </group>
          </group>
        </group>
      ))}

      {/* Rich Dark Walnut-Burst Acoustic Guitar on Low Stand */}
      <group position={[-2.12, 0.0, 0.25]} rotation={[0, 0.42, 0]}>
        <mesh position={[0, 0.24, -0.09]} rotation={[0.35, 0, 0]} material={darkMat}>
          <boxGeometry args={[0.24, 0.44, 0.02]} />
        </mesh>
        <group position={[0, 0.36, 0.02]} rotation={[-0.18, 0, 0]}>
          <mesh geometry={guitarBodyGeo} position={[0, 0, -0.045]} castShadow>
            <meshStandardMaterial color="#5A331C" roughness={0.3} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.06, 0.05]}>
            <circleGeometry args={[0.048, 16]} />
            <meshStandardMaterial color="#120C08" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.45, 0.015]}>
            <boxGeometry args={[0.044, 0.44, 0.02]} />
            <meshStandardMaterial color="#24150C" roughness={0.48} />
          </mesh>
        </group>
      </group>

      {/* Batched Coiled Stage Audio Cables running across deck & down the 40cm drum (1 draw call instead of 7!) */}
      <mesh geometry={stageCableGeos} material={cableMat} />

      {/* Compact Floor Moving-Head Stage Fixtures (clear of left stage pine at x=-2.65!) */}
      {[
        [-1.55, 0.0, 1.72, 0.28],
        [1.95, 0.0, 1.55, -0.3],
      ].map(([fx, fy, fz, ry], idx) => (
        <group key={idx} position={[fx, fy, fz]} rotation={[0, ry, 0]}>
          <mesh position={[0, 0.08, 0]} material={darkMat} castShadow>
            <boxGeometry args={[0.26, 0.16, 0.24]} />
          </mesh>
          <mesh position={[0, 0.24, 0]} rotation={[0.45, 0, 0]} material={darkMat}>
            <cylinderGeometry args={[0.095, 0.11, 0.22, 12]} />
          </mesh>
          <mesh position={[0, 0.32, 0.07]} rotation={[Math.PI / 2 + 0.45, 0, 0]}>
            <circleGeometry args={[0.075, 12]} />
            <meshStandardMaterial
              color="#CBE6FF"
              emissive={isDay ? '#000000' : idx === 0 ? '#3B82FF' : '#FFB84C'}
              emissiveIntensity={isDay ? 0 : 1.9}
              toneMapped={isDay}
            />
          </mesh>
        </group>
      ))}

      {/* Vocal Mic Stands flanking the center pine cleanly */}
      {[
        [-0.78, 0, 0.88],
        [0.82, 0, 0.85],
        [-0.08, 0, 1.95],
      ].map(([mx, my, mz], i) => (
        <group key={i} position={[mx, my, mz]}>
          <mesh position={[0, 0.02, 0]} material={darkMat}>
            <cylinderGeometry args={[0.11, 0.13, 0.036, 12]} />
          </mesh>
          <mesh position={[0, 0.72, 0]} material={darkMat}>
            <cylinderGeometry args={[0.009, 0.012, 1.4, 8]} />
          </mesh>
          <mesh position={[0, 1.44, 0.1]} rotation={[1.15, 0, 0]} material={darkMat}>
            <cylinderGeometry args={[0.006, 0.006, 0.4, 6]} />
          </mesh>
          <mesh position={[0, 1.52, 0.27]} material={chromeMat}>
            <sphereGeometry args={[0.026, 10, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * V7.5 TRUE-PROPORTION PHOTOREALISTIC MƠ MÀNG SHOW TAM ĐẢO CIRCULAR STAGE:
 * - Circular Ø7.20m wooden stage top at yLocal = +0.26 rising a TRUE 40cm above fore-apron (yLocal = -0.14)
 *   with a bold 42cm vertical slatted-timber cylindrical front drum lit along its bottom seam by warm golden LED!
 * - Lowered, widened Ø9.30m (R = 4.65m) circular glossy clear-glass canopy sitting ~4.0m above stage deck
 *   with chunky 0.055m × 0.085m orthogonal black steel skylight mullions, warm LED rim, ~64 above-glass
 *   fairy micro-lights, 16 organic billowy cotton-cloud pendants, disco ball & 2 bold line-array hangs!
 * - 5 bold, deep sweeping sinusoidal S-wave wooden stairs (amp 0.42m -> 0.62m, halfWidth 4.5m -> 5.4m)
 *   with thick 0.155m–0.165m slatted vertical risers, separate +0.040m overhanging bullnose tread caps,
 *   and recessed 2700K golden LED cove strips washing downward across every slatted riser!
 * - Open-air cobalt-blue horizontal LED louver rig (AdditiveBlending, zero grey rectangle!) behind crisp
 *   golden "Mơ Màng Show" channel letters, 8 bright cobalt/magenta/white moving-head PARs, giant ~1.4m
 *   translucent sculpted golden lotus-wing light sculptures, pastel floral arches, stage-left white-gold
 *   neon parapet accent frame, and lush low pastel hydrangea garden hedge!
 * - 17 cool matte off-white ceramic planters hugging the 40cm drum base with lush herbs & 240 tall
 *   sparkling fiber-optic star-flower reeds (0.55m–1.25m)!
 */
export const CurvedStage = memo(function CurvedStage() {
  const textures = useVenueTextures();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const wave2Ready = useVenueStore((s) => s.wave2Ready);
  const { scene: monitorScene } = useGLTF(assetUrl('models/stage-monitor.glb'));
  const { scene: whiteChairScene } = useGLTF(assetUrl('models/chair-white-ornate.glb'));
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';
  const isNight = lightingMood === 'night';

  const warmGlowMap = useMemo(
    () => createWarmGlowTexture('rgba(255, 245, 210, 0.92)', 'rgba(255, 180, 68, 0.36)'),
    []
  );
  const starSparkleMap = useMemo(() => createStarSparkleTexture(), []);
  const ledWallTexture = useMemo(() => createStageLedWallTexture(), []);
  const riserGlowMap = useMemo(() => createRiserGlowTexture(), []);
  const drumRiserGlowMap = useMemo(() => createDrumRiserGlowTexture(), []);
  const lotusPetalMap = useMemo(() => createLotusPetalTexture(), []);
  const herbFoliageMap = useMemo(() => createHerbFoliageTexture(), []);
  const cloudGlowMap = useMemo(() => createCloudGlowTexture(), []);
  const sheetMusicTex = useMemo(() => createSheetMusicTexture(), []);
  const hatCaPlaqueTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.scale(0.25, 0.25);
    const bg = ctx.createLinearGradient(0, 0, 1024, 512);
    bg.addColorStop(0, '#5E4229');
    bg.addColorStop(0.5, '#4F3620');
    bg.addColorStop(1, '#5A3E26');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);
    // Subtle wood plank grain streaks (typography rendered separately via GPU SDF HatCaPlaqueText3D!)
    ctx.strokeStyle = 'rgba(28, 17, 9, 0.28)';
    ctx.lineWidth = 4;
    for (let y = 28; y < 490; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(512, y + ((y % 64) - 32) * 0.25, 1024, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(246, 224, 176, 0.62)';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, 976, 464);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, []);

  // Dual-Mood Circular Stage Floor Gobo Texture (256px soft radial glow, no wasted mipmaps!)
  const nightGoboTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    ctx.scale(0.5, 0.5);

    const blueBase = ctx.createRadialGradient(256, 256, 20, 256, 256, 250);
    blueBase.addColorStop(0, 'rgba(34, 114, 255, 0.56)');
    blueBase.addColorStop(0.6, 'rgba(26, 78, 220, 0.36)');
    blueBase.addColorStop(1, 'rgba(14, 34, 120, 0)');
    ctx.fillStyle = blueBase;
    ctx.fillRect(0, 0, 512, 512);

    const mag = ctx.createRadialGradient(145, 345, 12, 145, 345, 160);
    mag.addColorStop(0, 'rgba(188, 62, 255, 0.38)');
    mag.addColorStop(1, 'rgba(188, 62, 255, 0)');
    ctx.fillStyle = mag;
    ctx.fillRect(0, 0, 512, 512);

    let seed = 8821;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };
    for (let i = 0; i < 48; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = 28 + Math.sqrt(rnd()) * 195;
      const gx = 256 + Math.cos(a) * rad;
      const gy = 256 + Math.sin(a) * rad;
      const dotR = 7 + rnd() * 7;
      const dg = ctx.createRadialGradient(gx, gy, 1, gx, gy, dotR);
      dg.addColorStop(0, 'rgba(185, 232, 255, 0.72)');
      dg.addColorStop(0.55, 'rgba(84, 178, 255, 0.35)');
      dg.addColorStop(1, 'rgba(40, 120, 255, 0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }, []);

  const sunsetGoboTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    ctx.scale(0.5, 0.5);

    const centerGold = ctx.createRadialGradient(256, 265, 18, 256, 265, 240);
    centerGold.addColorStop(0, 'rgba(255, 206, 114, 0.44)');
    centerGold.addColorStop(0.55, 'rgba(255, 164, 62, 0.22)');
    centerGold.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = centerGold;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }, []);

  const S = VENUE_CONFIG.stageCenter;
  const R = VENUE_CONFIG.stageRadius;
  // Snug architectural canopy height (~4.17m above circular stage deck -> 5.25m world, giving Zone C clear horizontal sightline!)
  const canopyY = VENUE_CONFIG.stageCanopyHeight - S.y;
  const canopyR = VENUE_CONFIG.stageCanopyRadius;

  // Crisp planar-UV circular wooden stage deck cap (eliminates radial CylinderGeometry plank smearing!)
  const roundDeckCapGeo = useMemo(() => createRoundStageDeckCap(R + 0.036, 0.032), [R]);

  // TRUE ROUND cantilevered wooden fore-apron whose front edge matches the exact parallel S-wave stairs!
  // groupY = -0.284 + riserH (0.160) + capH (0.024) = -0.100 (0.72m world -> A7-safe + 40cm circular stage drum!)
  const foreApron = useMemo(() => {
    return createCircularForeApron(R + 0.14, FORE_APRON_Z_BASE, 0.16, 0.12, 0.024);
  }, [R]);

  // 5 STRAIGHT-UP PARALLEL S-WAVE WOODEN STAIRS (constant straight sides with tiny 3mm anti-Z-fight
  // inset per step, 0.31m tight tread run, 0.120m crisp golden slatted vertical risers climbing straight up!)
  const waveSteps = useMemo(() => {
    const stepRun = 0.31;
    const stepDrop = 0.12;
    const capH = 0.024;
    const riserH = 0.138;
    return [0, 1, 2, 3, 4].map((idx) => {
      const zFront = FORE_APRON_Z_BASE + (idx + 1) * stepRun;
      const topY = FORE_APRON_Y - (idx + 1) * stepDrop;
      const isBottom = idx === 4;
      const effRiserH = isBottom ? 0.124 : riserH;
      const groupY = topY - effRiserH - capH;
      // 3mm step inset guarantees ZERO coplanar side-cheek Z-fighting while looking 100% straight & parallel!
      const xInset = (4 - idx) * 0.003;
      return {
        y: groupY,
        ...createStraightUpWaveStep(zFront, zFront - 0.44, effRiserH, stepDrop, capH, xInset),
      };
    });
  }, []);

  // Signature Round-Rim Rustic Wooden Posts, Drooping Black Safety Ropes & Warm Fairy Micro-Lights around Cliffside Deck
  const roundPerimeterRail = useMemo(() => {
    const postCount = 13;
    const railR = R - 0.1;
    const posts: Array<{ x: number; z: number; rotY: number }> = [];
    const ropes: THREE.TubeGeometry[] = [];
    const fairyPts: Array<{ x: number; y: number; z: number; s: number }> = [];
    // Sweep around the cliffside back/left/right arc (from 168° left-front around 270° back to 12° right-front!)
    const startAng = Math.PI * 0.94;
    const endAng = Math.PI * 2.06;
    for (let i = 0; i < postCount; i++) {
      const a = startAng + (i / (postCount - 1)) * (endAng - startAng);
      posts.push({ x: Math.cos(a) * railR, z: Math.sin(a) * railR, rotY: -a });
    }
    const beadsPerSpan = graphicsQuality === 'MOBILE' ? 6 : 11;
    for (let i = 0; i < posts.length - 1; i++) {
      const p0 = new THREE.Vector3(posts[i].x, STAGE_DECK_Y + 0.78, posts[i].z);
      const p1 = new THREE.Vector3(posts[i + 1].x, STAGE_DECK_Y + 0.78, posts[i + 1].z);
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= 0.16;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      ropes.push(new THREE.TubeGeometry(curve, 12, 0.012, 5, false));
      for (let b = 0; b <= beadsPerSpan; b++) {
        const pt = curve.getPoint(b / beadsPerSpan);
        fairyPts.push({
          x: pt.x,
          y: pt.y + 0.02 + (b % 2 === 0 ? 0.01 : -0.01),
          z: pt.z,
          s: b % 3 === 0 ? 1.25 : 0.88,
        });
      }
    }
    return { posts, ropes, fairyPts };
  }, [R, graphicsQuality]);

  // Shared procedural geometries for organic cotton clouds, cupped lotus petals, and 3D hydrangea puffs
  const cloudGeos = useMemo(
    () => [createOrganicCloudGeometry(0), createOrganicCloudGeometry(1), createOrganicCloudGeometry(2)],
    []
  );
  const outerLotusPetalGeo = useMemo(() => createCuppedPetalGeometry(0.48, 0.88, 0.1, 0.052), []);
  const innerLotusPetalGeo = useMemo(() => createCuppedPetalGeometry(0.39, 0.68, 0.08, 0.058), []);
  const hydrangeaPuffGeo = useMemo(() => createHydrangeaPuffGeometry(), []);
  const potFrondGeo = useMemo(() => createCurvedFrondBladeGeometry(1.0, 0.92, 0.14), []);
  const archLeafGeo = useMemo(() => createCurvedFrondBladeGeometry(0.76, 0.66, 0.12), []);
  const parapetSprayGeo = useMemo(() => createBotanicalSprayGeometry(0.76, 0.56), []);
  const subFernGeo = useMemo(() => createBotanicalSprayGeometry(0.58, 0.54), []);

  // Authentic pale weathered alpine pine treads vs tightly-butted light pine vertical risers + warm champagne LEDs!
  const treadCapMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.stageDeckMap,
        normalMap: textures.stageDeckNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: textures.stageDeckRoughness,
        roughness: isDay ? 0.84 : 0.78,
        metalness: 0.02,
        color: isDay ? '#EEE6DA' : '#D4C7B2',
      }),
    [textures, isDay]
  );

  const riserMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.stageSlatsMap,
        normalMap: textures.stageSlatsNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: textures.stageSlatsRoughness,
        roughness: 0.82,
        metalness: 0.02,
        color: isDay ? '#EDE3D0' : '#D8C9B0',
        emissive: isDay ? '#000000' : '#FFD982',
        emissiveMap: riserGlowMap,
        emissiveIntensity: isDay ? 0 : isNight ? 0.72 : 0.52,
      }),
    [textures, riserGlowMap, isDay, isNight]
  );

  const stageHerbMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: herbFoliageMap,
        color: isDay ? '#568E42' : '#4A7E38',
        mode: 'upright',
        isDay,
        alphaTest: 0.25,
        windStrength: 0.026,
        sssIntensity: isDay ? 0.28 : 0.44,
        sssColor: '#A4BE4C',
      }),
    [herbFoliageMap, isDay]
  );

  const stagePineFernMat = useMemo(
    () =>
      createBotanicalShaderMaterial({
        map: textures.pineFoliageMap,
        color: isDay ? '#447A3A' : '#34602C',
        mode: 'upright',
        isDay,
        alphaTest: 0.3,
        windStrength: 0.024,
        sssIntensity: isDay ? 0.24 : 0.38,
        sssColor: '#96B444',
      }),
    [textures.pineFoliageMap, isDay]
  );

  const stairLedMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFF9DE',
        emissive: '#FFD878',
        emissiveIntensity: cfg.ledStripIntensity * 0.82,
        toneMapped: true,
      }),
    [cfg.ledStripIntensity]
  );

  const cloudMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: isDay ? '#FAF4E8' : '#EDE4D3',
        emissive: isDay ? '#FFE9BE' : '#FFC55E',
        emissiveMap: cloudGlowMap,
        emissiveIntensity: isDay ? 0.24 : 1.08,
        roughness: 0.94,
        metalness: 0.0,
        toneMapped: true,
      }),
    [cloudGlowMap, isDay]
  );

  const outerLotusMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: lotusPetalMap,
        emissiveMap: lotusPetalMap,
        color: '#FFF2CC',
        emissive: isDay ? '#000000' : '#FFBF48',
        emissiveIntensity: isDay ? 0.12 : 1.38,
        roughness: 0.4,
        metalness: 0.04,
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
        toneMapped: true,
      }),
    [lotusPetalMap, isDay]
  );

  const innerLotusMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: lotusPetalMap,
        emissiveMap: lotusPetalMap,
        color: '#FFF8DF',
        emissive: isDay ? '#000000' : '#FFD164',
        emissiveIntensity: isDay ? 0.16 : 1.58,
        roughness: 0.36,
        metalness: 0.04,
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
        toneMapped: true,
      }),
    [lotusPetalMap, isDay]
  );

  const ceramicPotMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#DCDCD8',
        roughness: 0.72,
        metalness: 0.02,
        emissive: '#000000',
        emissiveIntensity: 0,
      }),
    []
  );

  const ceramicSoilMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#221A14',
        roughness: 0.96,
        metalness: 0.0,
      }),
    []
  );

  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#14171E', roughness: 0.38, metalness: 0.82 }),
    []
  );

  // Clean GPU disposal of all procedural CanvasTextures, BufferGeometries, and static Materials
  useEffect(() => {
    return () => {
      warmGlowMap.dispose();
      starSparkleMap.dispose();
      ledWallTexture.dispose();
      riserGlowMap.dispose();
      drumRiserGlowMap.dispose();
      lotusPetalMap.dispose();
      herbFoliageMap.dispose();
      cloudGlowMap.dispose();
      sheetMusicTex.dispose();
      hatCaPlaqueTex.dispose();
      nightGoboTexture.dispose();
      sunsetGoboTexture.dispose();
      foreApron.riserGeo.dispose();
      foreApron.capGeo.dispose();
      foreApron.ledGeo.dispose();
      roundDeckCapGeo.dispose();
      roundPerimeterRail.ropes.forEach((g) => g.dispose());
      waveSteps.forEach((st) => {
        st.riserGeo.dispose();
        st.capGeo.dispose();
        st.ledGeo.dispose();
      });
      cloudGeos.forEach((g) => g.dispose());
      outerLotusPetalGeo.dispose();
      innerLotusPetalGeo.dispose();
      hydrangeaPuffGeo.dispose();
      potFrondGeo.dispose();
      archLeafGeo.dispose();
      parapetSprayGeo.dispose();
      subFernGeo.dispose();
      ceramicPotMat.dispose();
      ceramicSoilMat.dispose();
      steelMat.dispose();
    };
  }, [
    warmGlowMap,
    starSparkleMap,
    ledWallTexture,
    riserGlowMap,
    drumRiserGlowMap,
    lotusPetalMap,
    herbFoliageMap,
    cloudGlowMap,
    sheetMusicTex,
    hatCaPlaqueTex,
    nightGoboTexture,
    sunsetGoboTexture,
    foreApron,
    roundDeckCapGeo,
    roundPerimeterRail,
    waveSteps,
    cloudGeos,
    outerLotusPetalGeo,
    innerLotusPetalGeo,
    hydrangeaPuffGeo,
    potFrondGeo,
    archLeafGeo,
    parapetSprayGeo,
    subFernGeo,
    ceramicPotMat,
    ceramicSoilMat,
    steelMat,
  ]);

  useEffect(() => {
    return () => {
      stageHerbMat.dispose();
      stagePineFernMat.dispose();
    };
  }, [stageHerbMat, stagePineFernMat]);

  useEffect(() => {
    return () => {
      treadCapMat.dispose();
      riserMat.dispose();
      stairLedMat.dispose();
      cloudMat.dispose();
      outerLotusMat.dispose();
      innerLotusMat.dispose();
      stageHerbMat.dispose();
    };
  }, [treadCapMat, riserMat, stairLedMat, cloudMat, outerLotusMat, innerLotusMat, stageHerbMat]);

  // 17 Cool Matte Off-White Ceramic Planters placed tightly along the base of the 40cm circular stage drum (yLocal = -0.14)!
  const stagePlanters = useMemo(() => {
    const pots: Array<{ x: number; y: number; z: number; rotY: number; scale: number; isFlank: boolean }> = [];
    const count = 17;
    for (let i = 0; i < count; i++) {
      const a = Math.PI * 0.16 + (i / (count - 1)) * Math.PI * 0.68;
      const rad = R + 0.2;
      const isFlank = i === 0 || i === count - 1;
      pots.push({
        x: Math.cos(a) * rad,
        y: FORE_APRON_Y,
        z: Math.sin(a) * rad,
        rotY: i * 0.72,
        scale: isFlank ? 1.14 : 0.96 + (i % 3) * 0.06,
        isFlank,
      });
    }
    return pots;
  }, [R]);

  // Lush overflowing green botanical herbs & fern fronds spilling organically from all 17 matte-white ceramic pots
  const potHerbFronds = useMemo(() => {
    const fronds: Array<{ x: number; y: number; z: number; rotY: number; tiltX: number; sx: number; sy: number }> = [];
    let seed = 6211;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };
    const perPot = graphicsQuality === 'MOBILE' ? 4 : 7;
    for (const pot of stagePlanters) {
      for (let k = 0; k < perPot; k++) {
        const ang = (k / perPot) * Math.PI * 2 + rnd() * 0.42;
        const off = 0.04 + rnd() * 0.09;
        fronds.push({
          x: pot.x + Math.cos(ang) * off,
          y: pot.y + 0.21 * pot.scale + rnd() * 0.03,
          z: pot.z + Math.sin(ang) * off,
          rotY: ang + Math.PI * 0.5,
          tiltX: 0.16 + (rnd() - 0.5) * 0.28,
          sx: (0.44 + rnd() * 0.24) * pot.scale,
          sy: (0.38 + rnd() * 0.24) * pot.scale,
        });
      }
    }
    return fronds;
  }, [stagePlanters, graphicsQuality]);

  // Shimmering 240-Tip Fiber-Optic Meadow Curtain on hair-thin translucent reeds (tall heights 0.55m–1.25m rising well above the 40cm drum!)
  const fiberOpticMeadow = useMemo(() => {
    const stems: Array<{ x: number; y: number; z: number; h: number; tiltX: number; tiltZ: number }> = [];
    const tips: Array<{ x: number; y: number; z: number; scale: number; color: THREE.Color; rotY: number }> = [];
    const isMobile = graphicsQuality === 'MOBILE';
    const stemsPerPot = isMobile ? 3 : 6;
    const palette = [
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#FFF8E4'),
      new THREE.Color('#FFF2D0'),
      new THREE.Color('#F2F7FF'),
    ];
    let seed = 4409;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    stagePlanters.forEach((pot, potIdx) => {
      for (let k = 0; k < stemsPerPot; k++) {
        const ang = rnd() * Math.PI * 2;
        const off = rnd() * 0.125;
        const h = 0.55 + rnd() * 0.7; // tall organic varied heights 0.55m–1.25m rising gracefully past the 40cm drum!
        const tiltX = (rnd() - 0.5) * 0.2;
        const tiltZ = (rnd() - 0.5) * 0.2;
        const sx = pot.x + Math.cos(ang) * off;
        const sy = pot.y + 0.22 * pot.scale;
        const sz = pot.z + Math.sin(ang) * off;
        stems.push({ x: sx, y: sy, z: sz, h, tiltX, tiltZ });

        const topX = sx - Math.sin(tiltZ) * h * 0.5;
        const topY = sy + Math.cos(tiltX) * Math.cos(tiltZ) * h;
        const topZ = sz + Math.sin(tiltX) * h * 0.5;

        const clusterCount = isMobile ? (k === 0 ? 3 : 2) : k < 2 ? 3 : 2;
        for (let b = 0; b < clusterCount; b++) {
          const bAng = (b / clusterCount) * Math.PI * 2 + rnd() * 0.8;
          const bRad = b === 0 ? 0.0 : 0.024 + rnd() * 0.028;
          const bDy = b === 0 ? 0.0 : (rnd() - 0.35) * 0.038;
          tips.push({
            x: topX + Math.cos(bAng) * bRad,
            y: topY + bDy,
            z: topZ + Math.sin(bAng) * bRad,
            scale: b === 0 ? 0.96 + rnd() * 0.34 : 0.7 + rnd() * 0.28,
            color: palette[Math.floor(rnd() * palette.length)],
            rotY: rnd() * Math.PI,
          });
        }
        if (!isMobile && potIdx === 8 && k < 2) {
          tips.push({
            x: topX + (rnd() - 0.5) * 0.04,
            y: topY + 0.025 + rnd() * 0.02,
            z: topZ + (rnd() - 0.5) * 0.04,
            scale: 0.84,
            color: palette[0],
            rotY: rnd() * Math.PI,
          });
        }
      }
    });

    return { stems, tips };
  }, [stagePlanters, graphicsQuality]);

  // Dedicated cluster of ~64 warm fairy micro-lights directly ABOVE the glossy glass panes gleaming through skylight grid!
  const canopyFairyLights = useMemo(() => {
    const lights: Array<{ x: number; y: number; z: number; s: number; rotY: number }> = [];
    const count = graphicsQuality === 'MOBILE' ? 36 : 64;
    let seed = 7731;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };
    for (let i = 0; i < count; i++) {
      const ang = i * 2.39996 + (rnd() - 0.5) * 0.28;
      const rad = 0.42 + Math.sqrt((i + 0.5) / count) * (canopyR - 0.65);
      const lift = 0.08 + rnd() * 0.34;
      lights.push({
        x: Math.cos(ang) * rad,
        y: canopyY + lift,
        z: Math.sin(ang) * rad,
        s: 0.78 + rnd() * 0.54,
        rotY: rnd() * Math.PI,
      });
    }
    return lights;
  }, [canopyR, canopyY, graphicsQuality]);

  // Batched static geometries for S-wave stairs + fore-apron, cliffside rope rail, ceramic pots, and skylight steel grid!
  const batchedStageGeos = useMemo(() => {
    const risers: THREE.BufferGeometry[] = [placeGeo(foreApron.riserGeo.clone(), [0, -0.284, 0])];
    const caps: THREE.BufferGeometry[] = [placeGeo(foreApron.capGeo.clone(), [0, -0.284, 0])];
    const leds: THREE.BufferGeometry[] = [placeGeo(foreApron.ledGeo.clone(), [0, -0.284, 0])];
    for (const st of waveSteps) {
      risers.push(placeGeo(st.riserGeo.clone(), [0, st.y, 0]));
      caps.push(placeGeo(st.capGeo.clone(), [0, st.y, 0]));
      leds.push(placeGeo(st.ledGeo.clone(), [0, st.y, 0]));
    }

    const postParts: THREE.BufferGeometry[] = [];
    for (const p of roundPerimeterRail.posts) {
      postParts.push(placeGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.88, 8), [p.x, STAGE_DECK_Y + 0.44, p.z], [0, p.rotY, 0]));
      postParts.push(placeGeo(new THREE.SphereGeometry(0.042, 8, 6), [p.x, STAGE_DECK_Y + 0.89, p.z]));
    }
    const ropeParts = roundPerimeterRail.ropes.map((g) => g.clone());

    const potMerged = mergeStaticGeos([
      placeGeo(new THREE.CylinderGeometry(0.142, 0.106, 0.26, 14), [0, 0.13, 0]),
      placeGeo(new THREE.TorusGeometry(0.14, 0.015, 6, 14), [0, 0.254, 0], [Math.PI / 2, 0, 0]),
    ]);
    const soilGeo = placeGeo(new THREE.CircleGeometry(0.13, 12), [0, 0.242, 0], [-Math.PI / 2, 0, 0]);

    const canopySteelParts: THREE.BufferGeometry[] = [
      placeGeo(new THREE.TorusGeometry(canopyR, 0.064, 10, 64), [0, canopyY - 0.018, 0], [Math.PI / 2, 0, 0]),
    ];
    const offsets = [-3.3, -2.0, -0.7, 0.7, 2.0, 3.3];
    for (const o of offsets) {
      const halfChord = Math.sqrt(Math.max(0, canopyR * canopyR - o * o)) - 0.05;
      if (halfChord <= 0.2) continue;
      canopySteelParts.push(placeGeo(new THREE.BoxGeometry(halfChord * 2, 0.085, 0.055), [0, canopyY - 0.042, o]));
      canopySteelParts.push(placeGeo(new THREE.BoxGeometry(0.055, 0.085, halfChord * 2), [o, canopyY - 0.042, 0]));
    }

    // 12 authentic radial steel suspension guy-cables fanning upward from circular skylight rim to upper suspension hub (Photos 22, 30, 40 & survey_video_08/09!)
    const hub = new THREE.Vector3(-1.15, canopyY + 2.35, 0.35);
    const cableParts: THREE.BufferGeometry[] = [
      placeGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), [hub.x, hub.y, hub.z]),
    ];
    const cableCount = 12;
    for (let i = 0; i < cableCount; i++) {
      const ang = (i / cableCount) * Math.PI * 2;
      const rimPt = new THREE.Vector3(Math.cos(ang) * (canopyR - 0.04), canopyY + 0.02, Math.sin(ang) * (canopyR - 0.04));
      const dir = new THREE.Vector3().subVectors(hub, rimPt);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(rimPt, hub).multiplyScalar(0.5);
      const cg = new THREE.CylinderGeometry(0.0085, 0.0085, len, 5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      cg.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
      cableParts.push(cg);
    }

    return {
      stairRisers: mergeStaticGeos(risers),
      stairCaps: mergeStaticGeos(caps),
      stairLeds: mergeStaticGeos(leds),
      railPosts: mergeStaticGeos(postParts),
      railRopes: mergeStaticGeos(ropeParts),
      potMerged,
      soilGeo,
      canopySteel: mergeStaticGeos(canopySteelParts),
      canopyCables: mergeStaticGeos(cableParts),
    };
  }, [foreApron, waveSteps, roundPerimeterRail, canopyR, canopyY]);

  useEffect(() => {
    return () => {
      batchedStageGeos.stairRisers.dispose();
      batchedStageGeos.stairCaps.dispose();
      batchedStageGeos.stairLeds.dispose();
      batchedStageGeos.railPosts.dispose();
      batchedStageGeos.railRopes.dispose();
      batchedStageGeos.potMerged.dispose();
      batchedStageGeos.soilGeo.dispose();
      batchedStageGeos.canopySteel.dispose();
      batchedStageGeos.canopyCables.dispose();
    };
  }, [batchedStageGeos]);

  const herbFrondRef = useRef<THREE.InstancedMesh>(null);
  const stagePotRef = useRef<THREE.InstancedMesh>(null);
  const stageSoilRef = useRef<THREE.InstancedMesh>(null);
  const parapetSprayRef = useRef<THREE.InstancedMesh>(null);
  const parapetCardRef = useRef<THREE.InstancedMesh>(null);
  const parapetPuffRef = useRef<THREE.InstancedMesh>(null);
  const stalkStemRef = useRef<THREE.InstancedMesh>(null);
  const stalkTipRef = useRef<THREE.InstancedMesh>(null);
  const stalkSparkleRef = useRef<THREE.InstancedMesh>(null);
  const sparkleMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const canopyFairyBulbRef = useRef<THREE.InstancedMesh>(null);
  const canopyFairyHaloRef = useRef<THREE.InstancedMesh>(null);
  const ropeFairyBulbRef = useRef<THREE.InstancedMesh>(null);

  // Keep `isDay` in dependency array so Night -> Day -> Night NEVER loses transforms or colors!
  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (herbFrondRef.current) {
      potHerbFronds.forEach((f, idx) => {
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(f.tiltX, f.rotY, 0);
        dummy.scale.set(f.sx, f.sy, 1);
        dummy.updateMatrix();
        herbFrondRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      herbFrondRef.current.instanceMatrix.needsUpdate = true;
    }

    if (stalkStemRef.current) {
      fiberOpticMeadow.stems.forEach((s, idx) => {
        dummy.position.set(s.x, s.y + s.h * 0.5, s.z);
        dummy.rotation.set(s.tiltX, 0, s.tiltZ);
        dummy.scale.set(1, s.h, 1);
        dummy.updateMatrix();
        stalkStemRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      stalkStemRef.current.instanceMatrix.needsUpdate = true;
    }

    if (stalkTipRef.current) {
      fiberOpticMeadow.tips.forEach((t, idx) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        stalkTipRef.current!.setMatrixAt(idx, dummy.matrix);
        stalkTipRef.current!.setColorAt(idx, t.color);
      });
      stalkTipRef.current.instanceMatrix.needsUpdate = true;
      if (stalkTipRef.current.instanceColor) {
        stalkTipRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (stalkSparkleRef.current) {
      fiberOpticMeadow.tips.forEach((t, idx) => {
        const spScale = 0.135 * t.scale;
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(spScale, spScale, 1);
        dummy.updateMatrix();
        stalkSparkleRef.current!.setMatrixAt(idx * 2, dummy.matrix);

        dummy.rotation.set(0, t.rotY + Math.PI * 0.5, 0);
        dummy.updateMatrix();
        stalkSparkleRef.current!.setMatrixAt(idx * 2 + 1, dummy.matrix);
      });
      stalkSparkleRef.current.instanceMatrix.needsUpdate = true;
    }

    if (canopyFairyBulbRef.current) {
      canopyFairyLights.forEach((l, idx) => {
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(l.s);
        dummy.updateMatrix();
        canopyFairyBulbRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      canopyFairyBulbRef.current.instanceMatrix.needsUpdate = true;
    }

    if (canopyFairyHaloRef.current) {
      canopyFairyLights.forEach((l, idx) => {
        dummy.position.set(l.x, l.y - 0.015, l.z);
        dummy.rotation.set(Math.PI / 2, 0, l.rotY);
        dummy.scale.setScalar(0.24 * l.s);
        dummy.updateMatrix();
        canopyFairyHaloRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      canopyFairyHaloRef.current.instanceMatrix.needsUpdate = true;
    }

    if (ropeFairyBulbRef.current) {
      roundPerimeterRail.fairyPts.forEach((pt, idx) => {
        dummy.position.set(pt.x, pt.y, pt.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(pt.s);
        dummy.updateMatrix();
        ropeFairyBulbRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      ropeFairyBulbRef.current.instanceMatrix.needsUpdate = true;
    }

    if (stagePotRef.current && stageSoilRef.current) {
      stagePlanters.forEach((pot, idx) => {
        dummy.position.set(pot.x, pot.y, pot.z);
        dummy.rotation.set(0, pot.rotY, 0);
        dummy.scale.setScalar(pot.scale);
        dummy.updateMatrix();
        stagePotRef.current!.setMatrixAt(idx, dummy.matrix);
        stageSoilRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      stagePotRef.current.instanceMatrix.needsUpdate = true;
      stageSoilRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [potHerbFronds, fiberOpticMeadow, canopyFairyLights, roundPerimeterRail, stagePlanters, isDay]);

  useFrame(({ clock }) => {
    if (sparkleMatRef.current && !isDay) {
      sparkleMatRef.current.opacity = 0.72 + Math.sin(clock.elapsedTime * 2.4) * 0.14;
    }
  });

  // 16 Organic Billowy Glowing Cotton-Cloud Pendants hanging at varied staggered heights (0.22m–0.72m below glass!)
  const clouds = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; wireLen: number; scale: number; rotY: number; variant: number }> =
      [];
    const count = graphicsQuality === 'MOBILE' ? 10 : 16;
    for (let i = 0; i < count; i++) {
      const ang = i * 2.39996 + 0.35;
      const rad = 0.92 + ((i * 7) % 6) * 0.62;
      const drop = 0.22 + ((i * 11) % 6) * 0.1; // staggered drops 0.22m–0.72m below glass!
      arr.push({
        pos: [Math.cos(ang) * rad, canopyY - drop, Math.sin(ang) * rad],
        wireLen: drop,
        scale: 0.74 + (i % 4) * 0.14,
        rotY: i * 1.18,
        variant: i % 3,
      });
    }
    return arr;
  }, [canopyY, graphicsQuality]);

  // Lush Dense Low Pastel Pink / Blue / Lavender Hydrangea Garden Hedge curving cleanly along ENTIRE Left Wooden Fore-Deck Edge!
  const leftParapetGarden = useMemo(() => {
    const palette = [
      { col: '#E87CAA', tint: '#F2B8D2' },
      { col: '#7AB8F0', tint: '#B6D8F8' },
      { col: '#BC92EA', tint: '#DAC2F6' },
      { col: '#F2A4C0', tint: '#F8CCD8' },
      { col: '#8AA4EC', tint: '#C2D0F8' },
      { col: '#ECE4DC', tint: '#F4EFE8' },
    ];
    const items: Array<{
      x: number;
      z: number;
      h: number;
      rotY: number;
      s: number;
      tint: string;
      puffs: Array<{ dx: number; dy: number; dz: number; ps: number; col: string }>;
    }> = [];

    const count = 14;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      // Curve smoothly along the left cliffside shoulder of the fore-apron (from (-4.18, 1.35) to (-3.62, 4.95))
      const omt = 1 - t;
      const x = omt * omt * -4.18 + 2 * omt * t * -4.22 + t * t * -3.58;
      const z = omt * omt * 1.35 + 2 * omt * t * 3.55 + t * t * 4.95;
      const p0 = palette[i % palette.length];
      const p1 = palette[(i + 2) % palette.length];
      items.push({
        x,
        z,
        h: 0.44 + (i % 3) * 0.08,
        rotY: 0.35 + i * 0.62,
        s: 0.9 + (i % 3) * 0.12,
        tint: p0.tint,
        puffs: [
          { dx: 0.06, dy: 0.34 + (i % 2) * 0.06, dz: 0.05, ps: 0.96 + (i % 3) * 0.1, col: p0.col },
          { dx: -0.1, dy: 0.28 + ((i + 1) % 2) * 0.07, dz: -0.09, ps: 0.84 + ((i + 1) % 3) * 0.08, col: p1.col },
        ],
      });
    }
    return items;
  }, []);

  // Lush Right Fore-Apron Shoulder Pastel Hydrangea & Herb Border (mirroring left hedge cleanly, clear of A7!)
  const rightParapetGarden = useMemo(() => {
    const palette = [
      { col: '#7AB8F0', tint: '#B6D8F8' },
      { col: '#F2A4C0', tint: '#F8CCD8' },
      { col: '#ECE4DC', tint: '#F4EFE8' },
      { col: '#BC92EA', tint: '#DAC2F6' },
      { col: '#E87CAA', tint: '#F2B8D2' },
    ];
    const items: Array<{
      x: number;
      z: number;
      h: number;
      rotY: number;
      s: number;
      tint: string;
      puffs: Array<{ dx: number; dy: number; dz: number; ps: number; col: string }>;
    }> = [];
    const count = 10;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const omt = 1 - t;
      const x = omt * omt * 4.16 + 2 * omt * t * 4.12 + t * t * 3.68;
      const z = omt * omt * 1.45 + 2 * omt * t * 3.35 + t * t * 4.78;
      const p0 = palette[i % palette.length];
      const p1 = palette[(i + 2) % palette.length];
      items.push({
        x,
        z,
        h: 0.38 + (i % 3) * 0.06,
        rotY: -0.35 - i * 0.58,
        s: 0.82 + (i % 3) * 0.1,
        tint: p0.tint,
        puffs: [
          { dx: -0.05, dy: 0.3 + (i % 2) * 0.05, dz: 0.04, ps: 0.88 + (i % 3) * 0.08, col: p0.col },
          { dx: 0.08, dy: 0.24 + ((i + 1) % 2) * 0.06, dz: -0.07, ps: 0.78 + ((i + 1) % 3) * 0.07, col: p1.col },
        ],
      });
    }
    return items;
  }, []);

  // Populate GPU-instanced Left & Right Fore-Apron Parapet Hydrangea Borders (3 draw calls instead of 86!)
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let sprayIdx = 0;
    let cardIdx = 0;
    let puffIdx = 0;

    for (const g of leftParapetGarden) {
      if (parapetSprayRef.current) {
        dummy.position.set(g.x, FORE_APRON_Y + 0.02, g.z);
        dummy.rotation.set(0, g.rotY, 0);
        dummy.scale.set(g.s, Math.max(0.8, g.h / 0.5), g.s);
        dummy.updateMatrix();
        parapetSprayRef.current.setMatrixAt(sprayIdx++, dummy.matrix);
      }
      if (parapetCardRef.current) {
        dummy.position.set(g.x, FORE_APRON_Y + g.h * 0.62, g.z);
        dummy.rotation.set(0, g.rotY + 0.4, 0);
        dummy.scale.set(0.7 * g.s, 0.56 * g.s, 1);
        dummy.updateMatrix();
        parapetCardRef.current.setMatrixAt(cardIdx, dummy.matrix);
        col.set(isDay ? '#F8F0F4' : g.tint);
        parapetCardRef.current.setColorAt(cardIdx, col);
        cardIdx++;
      }
      if (parapetPuffRef.current) {
        const cy = Math.cos(g.rotY);
        const sy = Math.sin(g.rotY);
        for (const p of g.puffs) {
          dummy.position.set(
            g.x + p.dx * cy + p.dz * sy,
            FORE_APRON_Y + p.dy,
            g.z - p.dx * sy + p.dz * cy
          );
          dummy.rotation.set(0, g.rotY, 0);
          dummy.scale.setScalar(p.ps * 1.04);
          dummy.updateMatrix();
          parapetPuffRef.current.setMatrixAt(puffIdx, dummy.matrix);
          col.set(p.col);
          parapetPuffRef.current.setColorAt(puffIdx, col);
          puffIdx++;
        }
      }
    }

    for (const g of rightParapetGarden) {
      if (parapetSprayRef.current) {
        dummy.position.set(g.x, FORE_APRON_Y + 0.02, g.z);
        dummy.rotation.set(0, g.rotY, 0);
        dummy.scale.set(g.s * 0.92, Math.max(0.75, g.h / 0.5), g.s * 0.92);
        dummy.updateMatrix();
        parapetSprayRef.current.setMatrixAt(sprayIdx++, dummy.matrix);
      }
      if (parapetPuffRef.current) {
        const cy = Math.cos(g.rotY);
        const sy = Math.sin(g.rotY);
        for (const p of g.puffs) {
          dummy.position.set(
            g.x + p.dx * cy + p.dz * sy,
            FORE_APRON_Y + p.dy,
            g.z - p.dx * sy + p.dz * cy
          );
          dummy.rotation.set(0, g.rotY, 0);
          dummy.scale.setScalar(p.ps * 1.04);
          dummy.updateMatrix();
          parapetPuffRef.current.setMatrixAt(puffIdx, dummy.matrix);
          col.set(p.col);
          parapetPuffRef.current.setColorAt(puffIdx, col);
          puffIdx++;
        }
      }
    }

    if (parapetSprayRef.current) parapetSprayRef.current.instanceMatrix.needsUpdate = true;
    if (parapetCardRef.current) {
      parapetCardRef.current.instanceMatrix.needsUpdate = true;
      if (parapetCardRef.current.instanceColor) parapetCardRef.current.instanceColor.needsUpdate = true;
    }
    if (parapetPuffRef.current) {
      parapetPuffRef.current.instanceMatrix.needsUpdate = true;
      if (parapetPuffRef.current.instanceColor) parapetPuffRef.current.instanceColor.needsUpdate = true;
    }
  }, [leftParapetGarden, rightParapetGarden, isDay]);

  // 2 Pro Angled Black Wedge Floor Monitors squarely ON TOP of the front wooden apron!
  const monitors = useMemo(() => {
    return [
      { pos: [-2.42, FORE_APRON_Y, 4.64] as [number, number, number], rotY: 0.42, clone: monitorScene.clone(true) },
      { pos: [2.42, FORE_APRON_Y, 4.64] as [number, number, number], rotY: -0.42, clone: monitorScene.clone(true) },
    ];
  }, [monitorScene]);

  // 8 Bright Concert Moving-Head / PAR Fixtures along Upper Rear Bar (yLocal = 3.72):
  // Alternating electric cobalt-blue (#246EFF), vibrant magenta-pink (#E832FF), and crisp cool white (#FFFFFF)!
  const rearMovingHeads = useMemo(
    () => [
      { x: -2.28, col: isNight ? '#E832FF' : '#FFB854' },
      { x: -1.64, col: isNight ? '#246EFF' : '#FFD078' },
      { x: -0.98, col: isNight ? '#FFFFFF' : '#FFF2C2' },
      { x: -0.34, col: isNight ? '#246EFF' : '#FFE4A3' },
      { x: 0.34, col: isNight ? '#246EFF' : '#FFE4A3' },
      { x: 0.98, col: isNight ? '#FFFFFF' : '#FFF2C2' },
      { x: 1.64, col: isNight ? '#246EFF' : '#FFD078' },
      { x: 2.28, col: isNight ? '#E832FF' : '#FFB854' },
    ],
    [isNight]
  );

  return (
    <group name="CurvedStageV60" position={[S.x, S.y, S.z]}>
      {/* === TRUE-SCALE Ø7.20m CIRCULAR STAGE DECK (yLocal = +0.26) + BOLD 40cm VERTICAL SLATTED FRONT DRUM === */}
      {/* Overhanging (+0.036m) light weathered alpine pine circular stage deck cap with crisp planar plank UVs */}
      <mesh geometry={roundDeckCapGeo} position={[0, STAGE_DECK_Y - 0.032, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          map={textures.stageDeckMap}
          normalMap={textures.stageDeckNormal}
          normalScale={STAGE_DECK_NORMAL_SCALE}
          roughnessMap={textures.stageDeckRoughness}
          roughness={isDay ? 0.86 : 0.8}
          metalness={0.02}
          color={isDay ? '#EFE7DB' : '#E2D8C8'}
        />
      </mesh>
      {/* Solid inner 40cm circular stage drum structural core (strictly BELOW deck cap & INSIDE slatted drum -> zero Z-fighting!) */}
      <mesh position={[0, FORE_APRON_Y + 0.18, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R - 0.06, R - 0.04, 0.36, 48]} />
        <meshStandardMaterial color={isDay ? '#C8B498' : '#8A765D'} roughness={0.82} />
      </mesh>
      {/* BOLD 37.2cm Tall Tightly-Butted Natural Pale Pine Circular Front Drum lit cleanly by warm champagne LEDs! */}
      <mesh position={[0, FORE_APRON_Y + 0.186, 0]} receiveShadow>
        <cylinderGeometry args={[R + 0.004, R + 0.016, 0.372, 64, 1, true]} />
        <meshStandardMaterial
          map={textures.stageSlatsMap}
          normalMap={textures.stageSlatsNormal}
          normalScale={STAGE_SLATS_NORMAL_SCALE}
          roughnessMap={textures.stageSlatsRoughness}
          color={isDay ? '#EFE4D2' : '#E4D7C0'}
          emissive={isDay ? '#000000' : '#FFE39B'}
          emissiveMap={drumRiserGlowMap}
          emissiveIntensity={isDay ? 0 : isNight ? 0.96 : 0.78}
          roughness={0.78}
        />
      </mesh>
      {/* Warm Golden Recessed LED Strip along the BOTTOM SEAM of the Slatted Circular Drum (Photos 1, 2, 3, 5!) */}
      <mesh position={[0, FORE_APRON_Y + 0.012, 0]} rotation={[Math.PI / 2, 0, 0]} material={stairLedMat}>
        <torusGeometry args={[R + 0.024, 0.011, 6, 64]} />
      </mesh>
      {/* Subtle Slim Golden LED Strip tucked beneath the Top Overhanging Stage Lip */}
      <mesh position={[0, STAGE_DECK_Y - 0.036, 0]} rotation={[Math.PI / 2, 0, 0]} material={stairLedMat}>
        <torusGeometry args={[R + 0.014, 0.009, 6, 64]} />
      </mesh>

      {/* Dual-Mode Theatrical Floor Wash + Cyan Gobo Polka Dots (Night) / Warm Gold Pool (Sunset) */}
      {!isDay && (
        <mesh position={[0, STAGE_DECK_Y + 0.016, 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[R - 0.04, 56]} />
          <meshBasicMaterial
            map={isNight ? nightGoboTexture : sunsetGoboTexture}
            transparent
            opacity={isNight ? 0.88 : 0.65}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* === BATCHED FORE-STAGE APRON + 5 CURVED S-WAVE WOODEN STAIRS (3 draw calls total instead of 18!) === */}
      <mesh geometry={batchedStageGeos.stairRisers} material={riserMat} castShadow receiveShadow />
      <mesh geometry={batchedStageGeos.stairCaps} material={treadCapMat} castShadow receiveShadow />
      <mesh geometry={batchedStageGeos.stairLeds} material={stairLedMat} />

      {/* Warm Woven Burgundy-Crimson Drum Rug on the Round Stage Deck (offset +9mm + polygonOffset -> zero Z-fighting!) */}
      <mesh position={[-1.35, STAGE_DECK_Y + 0.009, -1.15]} rotation={[-Math.PI / 2, 0, 0.14]} receiveShadow>
        <planeGeometry args={[2.15, 1.65]} />
        <meshStandardMaterial
          color="#7D1E28"
          roughness={0.94}
          metalness={0.0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      {/* Signature Round-Rim Weathered Pine Wooden Posts & Drooping Black Safety Rope Railing (2 draw calls instead of 38!) */}
      <group name="RoundStageRopeRailing">
        <mesh geometry={batchedStageGeos.railPosts}>
          <meshStandardMaterial color={isDay ? '#9C8A75' : '#7E6E5B'} roughness={0.88} />
        </mesh>
        <mesh geometry={batchedStageGeos.railRopes}>
          <meshStandardMaterial color="#181A1F" roughness={0.85} />
        </mesh>
        {/* Sparkling Champagne-Gold Fairy Micro-Lights draped along the curved cliffside safety ropes */}
        {!isDay && (
          <instancedMesh
            ref={ropeFairyBulbRef}
            args={[undefined, undefined, roundPerimeterRail.fairyPts.length]}
            frustumCulled={false}
          >
            <sphereGeometry args={[0.016, 6, 6]} />
            <meshStandardMaterial
              color="#FFFDF0"
              emissive="#FFD578"
              emissiveIntensity={2.35}
              toneMapped={false}
            />
          </instancedMesh>
        )}
      </group>

      {/* Iconic Rustic Weathered Pine "Hát Ca Bồng Bềnh" Plaque mounted on the Left Stage Pine Trunk */}
      <group name="HatCaBongBenhPlaque" position={[-2.65, STAGE_DECK_Y + 1.46, 1.59]} rotation={[0, 0.16, -0.03]}>
        <mesh castShadow>
          <boxGeometry args={[0.74, 0.25, 0.028]} />
          <meshStandardMaterial color="#4D3520" roughness={0.86} />
        </mesh>
        <mesh position={[0, 0, 0.016]}>
          <planeGeometry args={[0.7, 0.22]} />
          <meshStandardMaterial
            map={hatCaPlaqueTex}
            emissiveMap={hatCaPlaqueTex}
            emissive={isDay ? '#000000' : '#FFD488'}
            emissiveIntensity={isDay ? 0 : 0.22}
            roughness={0.82}
          />
        </mesh>
        <HatCaPlaqueText3D isDay={isDay} />
        {/* Dark mounting hemp twine straps wrapping slightly back toward the pine trunk */}
        {[-0.24, 0.24].map((tx, idx) => (
          <mesh key={idx} position={[tx, 0.145, -0.025]} rotation={[0.45, 0, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 0.1, 4]} />
            <meshBasicMaterial color="#2A1E14" />
          </mesh>
        ))}
      </group>

      {/* Electric Blue & Magenta Concert Spill Reflection across the Lower Wooden Fore-Deck (distinct Y heights -> zero Z-fight!) */}
      {isNight && (
        <>
          <mesh position={[-1.55, FORE_APRON_Y + 0.014, 4.35]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[5.4, 3.4]} />
            <meshBasicMaterial
              map={warmGlowMap}
              color="#4C56FF"
              transparent
              opacity={0.28}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[1.85, FORE_APRON_Y + 0.02, 4.25]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[4.4, 2.8]} />
            <meshBasicMaterial
              map={warmGlowMap}
              color="#8E3CFF"
              transparent
              opacity={0.22}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </>
      )}

      {/* 100% ROUND Natural Weathered Pine Vertical Cladding Cylindrical Cliff Foundation (ZERO square boxes!) */}
      <mesh position={[0, -2.63, 0]} receiveShadow>
        <cylinderGeometry args={[R + 0.06, R - 0.18, 4.7, 64]} />
        <meshStandardMaterial
          map={textures.stageSlatsMap}
          normalMap={textures.stageSlatsNormal}
          normalScale={STAGE_SLATS_NORMAL_SCALE}
          roughnessMap={textures.stageSlatsRoughness}
          color={isDay ? '#C8B59B' : '#A9947A'}
          emissive={isDay ? '#000000' : '#3C2D18'}
          emissiveIntensity={isDay ? 0 : 0.18}
          roughness={0.82}
        />
      </mesh>
      <mesh position={[0, -1.62, 0.95]} receiveShadow>
        <cylinderGeometry args={[3.55, 3.35, 2.2, 48]} />
        <meshStandardMaterial
          map={textures.stageSlatsMap}
          normalMap={textures.stageSlatsNormal}
          roughnessMap={textures.stageSlatsRoughness}
          color={isDay ? '#BDA98E' : '#9E8970'}
          emissive={isDay ? '#000000' : '#352715'}
          emissiveIntensity={isDay ? 0 : 0.16}
          roughness={0.84}
        />
      </mesh>

      {/* Slatted-Wood Under-Stage Technical Room & Dark-Framed Glass Door on Left Cliff Shoulder (Photos 08, 11, 13 & survey_video_13!) */}
      <group name="UnderStageTechnicalCabin" position={[-2.95, -1.58, 2.65]} rotation={[0, -0.18, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.55, 2.65, 2.4]} />
          <meshStandardMaterial
            map={textures.stageSlatsMap}
            normalMap={textures.stageSlatsNormal}
            roughnessMap={textures.stageSlatsRoughness}
            color={isDay ? '#8A6342' : '#6A4A2E'}
            roughness={0.82}
          />
        </mesh>
        {/* Dark steel frame & recessed glass sliding door facing left cliff walkway */}
        <mesh position={[-1.29, -0.12, 0.2]}>
          <boxGeometry args={[0.06, 2.15, 1.38]} />
          <meshStandardMaterial color="#181C24" roughness={0.44} metalness={0.78} />
        </mesh>
        <mesh position={[-1.31, -0.12, 0.2]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.24, 1.98]} />
          <meshStandardMaterial
            color={isDay ? '#9AB2C4' : '#3C4654'}
            emissive={isDay ? '#000000' : '#4E3D28'}
            emissiveIntensity={isDay ? 0 : 0.25}
            roughness={0.18}
            metalness={0.35}
          />
        </mesh>
        {/* Slim black steel cliffside safety guardrail above left fore-apron flower bed (Photo 13 & survey_video_01!) */}
        <mesh position={[0.1, 1.72, 1.22]} material={steelMat}>
          <boxGeometry args={[2.9, 0.04, 0.04]} />
        </mesh>
        {[-1.3, 0, 1.3].map((px, pIdx) => (
          <mesh key={`apron-rail-p-${pIdx}`} position={[px + 0.1, 1.48, 1.22]} material={steelMat}>
            <boxGeometry args={[0.036, 0.48, 0.036]} />
          </mesh>
        ))}
      </group>

      {/* Subtle Warm 3000K Champagne Stair-Edge Bounce Grazing the Dark Stepping-Stone Promenade (yLocal = -0.82 -> 0.00m world!) */}
      {!isDay && (
        <mesh position={[0.08, -0.805, 7.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[8.4, 2.2]} />
          <meshBasicMaterial
            map={warmGlowMap}
            color="#FFD578"
            transparent
            opacity={isNight ? 0.24 : 0.16}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* === 17 GPU-INSTANCED CERAMIC PLANTERS + LUSH HERBS + 240 TALL FIBER-OPTIC REEDS (2 draw calls instead of 51!) === */}
      <instancedMesh
        ref={stagePotRef}
        args={[batchedStageGeos.potMerged, ceramicPotMat, stagePlanters.length]}
        frustumCulled={false}
        receiveShadow
      />
      <instancedMesh
        ref={stageSoilRef}
        args={[batchedStageGeos.soilGeo, ceramicSoilMat, stagePlanters.length]}
        frustumCulled={false}
      />

      {/* Single-Draw-Call Instanced Curved 3D Botanical Herbs & Ferns with Volumetric SSS + Breeze Shader */}
      <instancedMesh
        ref={herbFrondRef}
        args={[potFrondGeo, undefined, potHerbFronds.length]}
        material={stageHerbMat}
        frustumCulled={false}
      />

      {/* Single-Draw-Call Instanced Hair-Thin Translucent Fiber-Optic Reeds (0.55m–1.25m) */}
      <instancedMesh
        ref={stalkStemRef}
        args={[undefined, undefined, fiberOpticMeadow.stems.length]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.0018, 0.0028, 1, 5]} />
        <meshStandardMaterial
          color="#DDE6F2"
          emissive={isDay ? '#000000' : '#FFE4B2'}
          emissiveIntensity={isDay ? 0 : 0.42}
          transparent
          opacity={isDay ? 0.36 : 0.62}
        />
      </instancedMesh>

      {/* 240 Twinkling Warm-White / Pure-White Multi-Clustered Fiber-Optic Starburst Tips + Soft Sparkle Glow */}
      {!isDay && (
        <>
          <instancedMesh
            ref={stalkTipRef}
            args={[undefined, undefined, fiberOpticMeadow.tips.length]}
            frustumCulled={false}
          >
            <sphereGeometry args={[0.0112, 6, 6]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive="#FFF6E0"
              emissiveIntensity={3.05}
              toneMapped={false}
            />
          </instancedMesh>
          <instancedMesh
            ref={stalkSparkleRef}
            args={[undefined, undefined, fiberOpticMeadow.tips.length * 2]}
            frustumCulled={false}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              ref={sparkleMatRef}
              map={starSparkleMap}
              color="#FFF6DF"
              transparent
              opacity={0.56}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </instancedMesh>
        </>
      )}

      {/* === DETAILED PRO DUAL-STACK BLACK PA SUBWOOFER SQUARELY ON LEFT APRON SHOULDER ([-3.52, -0.10, 3.62]) === */}
      <group position={[-3.52, FORE_APRON_Y, 3.62]} rotation={[0, 0.42, 0]}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.92, 0.54, 0.72]} />
          <meshStandardMaterial color="#13161D" roughness={0.62} metalness={0.28} />
        </mesh>
        <mesh position={[0, 0.83, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.9, 0.54, 0.7]} />
          <meshStandardMaterial color="#151922" roughness={0.58} metalness={0.32} />
        </mesh>
        {[0.28, 0.83].map((gy, gIdx) => (
          <group key={gIdx} position={[0, gy, 0.362]}>
            <mesh>
              <planeGeometry args={[0.8, 0.44]} />
              <meshStandardMaterial color="#0A0D12" roughness={0.44} metalness={0.72} />
            </mesh>
            {[-0.14, 0, 0.14].map((ry, rIdx) => (
              <mesh key={rIdx} position={[0, ry, 0.006]}>
                <boxGeometry args={[0.78, 0.014, 0.012]} />
                <meshStandardMaterial color="#1E242E" roughness={0.4} metalness={0.75} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[0.64, 0.02, 0.12]} geometry={subFernGeo} material={stagePineFernMat} />
      </group>

      {/* === OPEN-AIR STAGE SKYLINE + ULTRA-CLEAR CIRCULAR GLASS RAIN SKYLIGHT WITH RADIAL SUSPENSION CABLES === */}
      <group name="CircularGlassCanopy">
        {/* Ultra-Clear Tempered Rain Skylight Glass Disk (keeps open-air Tam Đảo sky & pine crown 100% visible!) */}
        <mesh position={[0, canopyY, 0]}>
          <cylinderGeometry args={[canopyR, canopyR, 0.02, 64]} />
          <meshStandardMaterial
            color={isDay ? '#E4F2FF' : '#9DC2EE'}
            roughness={0.1}
            metalness={0.18}
            envMapIntensity={1.45}
            transparent
            opacity={0.11}
            depthWrite={false}
          />
        </mesh>
        {/* Batched Outer Black Steel Perimeter Ring + 6×6 Orthogonal Skylight Grid Mullions */}
        <mesh geometry={batchedStageGeos.canopySteel} material={steelMat} />
        {/* 12 Radial Steel Suspension Tension Cables fanning upward from circular ring to suspension hub (Photos 22, 30, 40!) */}
        <mesh geometry={batchedStageGeos.canopyCables}>
          <meshStandardMaterial color="#465060" roughness={0.35} metalness={0.86} />
        </mesh>
        {/* Gleaming Continuous Warm-White Perimeter LED Tube */}
        <mesh position={[0, canopyY - 0.045, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[canopyR + 0.036, 0.025, 8, 64]} />
          <meshBasicMaterial
            color={isDay ? '#E8DEC6' : '#FFF1C2'}
            toneMapped={isDay}
          />
        </mesh>

        {/* Dedicated Cluster of ~64 Warm Fairy Micro-Lights directly ABOVE the Glass Panes gleaming through skylight grid! */}
        {!isDay && (
          <>
            <instancedMesh
              ref={canopyFairyBulbRef}
              args={[undefined, undefined, canopyFairyLights.length]}
              frustumCulled={false}
            >
              <sphereGeometry args={[0.02, 6, 6]} />
              <meshStandardMaterial
                color="#FFFDF2"
                emissive="#FFDA80"
                emissiveIntensity={2.65}
                toneMapped={false}
              />
            </instancedMesh>
            <instancedMesh
              ref={canopyFairyHaloRef}
              args={[undefined, undefined, canopyFairyLights.length]}
              frustumCulled={false}
            >
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial
                map={warmGlowMap}
                color="#FFD57E"
                transparent
                opacity={0.44}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </instancedMesh>
          </>
        )}

        {/* 16 Organic Billowy Glowing Cotton-Cloud Pendants at Varied Staggered Drops (0.22m–0.72m below glass!) */}
        {clouds.map((c, idx) => (
          <HangingCloudLamp
            key={idx}
            position={c.pos}
            wireLen={c.wireLen}
            scale={c.scale}
            rotY={c.rotY}
            isDay={isDay}
            cloudGeo={cloudGeos[c.variant]}
            cloudMat={cloudMat}
            glowMap={warmGlowMap}
          />
        ))}

        {/* Faceted Silver Mirror Disco Ball tucked beneath glass skylight */}
        <group position={[0.96, canopyY - 0.56, -0.22]}>
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.56, 4]} />
            <meshBasicMaterial color="#94A3B8" />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[0.17, 2]} />
            <meshStandardMaterial
              color="#E8F1FF"
              roughness={0.05}
              metalness={0.98}
              emissive={isDay ? '#000000' : '#7EC8FF'}
              emissiveIntensity={isDay ? 0 : 0.7}
            />
          </mesh>
        </group>

        {/* 2 Compact Sightline-Safe Pro Black Line-Array Speaker Hangs tucked snugly beneath Steel Grid Beams! */}
        {[
          [-3.72, canopyY - 0.46, 1.55, 0.26],
          [3.72, canopyY - 0.46, 1.55, -0.26],
        ].map(([sx, sy, sz, ry], idx) => (
          <group key={idx} position={[sx, sy, sz]} rotation={[0.16, ry, 0]}>
            <mesh position={[0, 0.24, 0]} material={steelMat}>
              <boxGeometry args={[0.64, 0.05, 0.42]} />
            </mesh>
            {[0, 0.22].map((dy, k) => (
              <mesh key={k} position={[0, dy - 0.16, k * 0.022]} rotation={[k * 0.04, 0, 0]} castShadow>
                <boxGeometry args={[0.58, 0.2, 0.38]} />
                <meshStandardMaterial color="#10131A" roughness={0.52} metalness={0.38} />
              </mesh>
            ))}
            {[-0.22, 0.22].map((cx, cIdx) => (
              <mesh key={cIdx} position={[cx, 0.36, 0]} material={steelMat}>
                <cylinderGeometry args={[0.014, 0.014, 0.24, 6]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* === OPEN-AIR REAR CONCERT RIG (NO BOXY SQUARE TRUSS FRAME!), COBALT LOUVERS, CURVED PARS & LOTUS WINGS === */}
      <group name="OpenValleyBackdrop">
        <group position={[0.0, 0, -3.55]}>
          {/* 2 Ultra-Slim Discreet Dark Steel Sign Poles (eliminates boxy rectangular truss frame!) */}
          {[-2.25, 2.25].map((tx, tIdx) => (
            <mesh key={tIdx} position={[tx, (STAGE_DECK_Y + 3.45) * 0.5, 0.0]} material={steelMat}>
              <cylinderGeometry args={[0.022, 0.026, 3.45 - STAGE_DECK_Y, 6]} />
            </mesh>
          ))}

          {/* Open-Air Translucent Electric Cobalt-Blue Horizontal LED Louver Glow (AdditiveBlending, ZERO grey billboard!) */}
          {isNight && (
            <mesh position={[0, 2.48, -0.14]}>
              <planeGeometry args={[5.25, 2.55]} />
              <meshBasicMaterial
                map={ledWallTexture}
                transparent
                opacity={0.86}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}

          {/* Razor-Sharp GPU SDF Golden "Mơ Màng Show" 3D Channel-Letter Marquee Sign (yLocal = 1.95..3.25 text band!) */}
          <StageMoMangMarqueeSign isDay={isDay} />

          {/* 8 Bright Concert Moving-Head / PAR Fixtures at yLocal = 3.72 (Cobalt-Blue, Magenta-Pink & Cool White!) */}
          {rearMovingHeads.map((lh, idx) => (
            <group key={idx} position={[lh.x, 3.72, 0.14]} rotation={[0.42, 0, 0]}>
              <mesh material={steelMat}>
                <cylinderGeometry args={[0.07, 0.088, 0.19, 10]} />
              </mesh>
              <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.068, 12]} />
                <meshBasicMaterial color={isDay ? '#D8D8D8' : lh.col} toneMapped={isDay} />
              </mesh>
              {!isDay && (
                <sprite position={[0, -0.12, 0]} scale={[0.66, 0.66, 1]}>
                  <spriteMaterial
                    map={warmGlowMap}
                    color={lh.col}
                    transparent
                    opacity={0.72}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </sprite>
              )}
            </group>
          ))}

          {/* Close-up floral sculptures & arches stream in seamlessly in Wave 2 after Frame 1 is interactive! */}
          {wave2Ready && (
            <>
              <GlowingLotusSculpture
                position={[-2.18, STAGE_DECK_Y, 0.45]}
                rotY={0.28}
                mirror={1}
                scale={0.96}
                stemHeight={0.82}
                isDay={isDay}
                glowMap={warmGlowMap}
                outerPetalGeo={outerLotusPetalGeo}
                innerPetalGeo={innerLotusPetalGeo}
                petalMat={outerLotusMat}
                innerPetalMat={innerLotusMat}
              />
              <GlowingLotusSculpture
                position={[2.18, STAGE_DECK_Y, 0.45]}
                rotY={-0.28}
                mirror={-1}
                scale={0.96}
                stemHeight={0.82}
                isDay={isDay}
                glowMap={warmGlowMap}
                outerPetalGeo={outerLotusPetalGeo}
                innerPetalGeo={innerLotusPetalGeo}
                petalMat={outerLotusMat}
                innerPetalMat={innerLotusMat}
              />
              <GlowingLotusSculpture
                position={[-2.84, STAGE_DECK_Y, 0.74]}
                rotY={0.44}
                mirror={1}
                scale={0.74}
                stemHeight={0.74}
                isDay={isDay}
                glowMap={warmGlowMap}
                outerPetalGeo={outerLotusPetalGeo}
                innerPetalGeo={innerLotusPetalGeo}
                petalMat={outerLotusMat}
                innerPetalMat={innerLotusMat}
              />
              <GlowingLotusSculpture
                position={[2.84, STAGE_DECK_Y, 0.74]}
                rotY={-0.44}
                mirror={-1}
                scale={0.74}
                stemHeight={0.74}
                isDay={isDay}
                glowMap={warmGlowMap}
                outerPetalGeo={outerLotusPetalGeo}
                innerPetalGeo={innerLotusPetalGeo}
                petalMat={outerLotusMat}
                innerPetalMat={innerLotusMat}
              />
              <StageFloralArch
                position={[-2.6, STAGE_DECK_Y, 0.24]}
                side={-1}
                isDay={isDay}
                hydrangeaMap={textures.hydrangeaMap}
                stageHerbMat={stageHerbMat}
                archLeafGeo={archLeafGeo}
                glowMap={warmGlowMap}
                puffGeo={hydrangeaPuffGeo}
              />
              <StageFloralArch
                position={[2.6, STAGE_DECK_Y, 0.24]}
                side={1}
                isDay={isDay}
                hydrangeaMap={textures.hydrangeaMap}
                stageHerbMat={stageHerbMat}
                archLeafGeo={archLeafGeo}
                glowMap={warmGlowMap}
                puffGeo={hydrangeaPuffGeo}
              />
            </>
          )}
        </group>
      </group>

      {/* === CRISP GLOWING WHITE-GOLD VERTICAL RECTANGULAR NEON ACCENT FRAME ON STAGE-LEFT ROUND RIM === */}
      <group position={[-4.22, FORE_APRON_Y, 1.65]} rotation={[0, 0.45, 0]}>
        {/* Dark Slim Support Feet */}
        {[-0.86, 0.86].map((fx, idx) => (
          <mesh key={idx} position={[fx, 0.56, 0]} material={steelMat}>
            <boxGeometry args={[0.032, 1.12, 0.032]} />
          </mesh>
        ))}
        {/* Crisp Glowing White-Gold Rectangular Neon Accent Tube Border (top, bottom, left, right rails) */}
        {[
          { pos: [0, 1.12, 0.012] as [number, number, number], args: [1.76, 0.022, 0.022] as [number, number, number] },
          { pos: [0, 0.08, 0.012] as [number, number, number], args: [1.76, 0.022, 0.022] as [number, number, number] },
          { pos: [-0.87, 0.6, 0.012] as [number, number, number], args: [0.022, 1.06, 0.022] as [number, number, number] },
          { pos: [0.87, 0.6, 0.012] as [number, number, number], args: [0.022, 1.06, 0.022] as [number, number, number] },
        ].map((rail, rIdx) => (
          <mesh key={rIdx} position={rail.pos}>
            <boxGeometry args={rail.args} />
            <meshStandardMaterial
              color="#FFFDF4"
              emissive="#FFE8AC"
              emissiveIntensity={isDay ? 0.12 : 2.15}
              toneMapped={isDay}
            />
          </mesh>
        ))}
      </group>

      {/* === LEFT CLIFF 3-LINE "TAM ĐẢO / Music Festival / in the mist" RAZOR-SHARP SDF SIGN === */}
      <group position={[-5.18, 1.82, -0.32]} rotation={[0, 0.46, 0]}>
        <TamDaoCliffSign3D isDay={isDay} />
      </group>

      {/* === GPU-INSTANCED LEFT & RIGHT FORE-APRON HYDRANGEA PARAPET BORDERS (3 draw calls instead of 86!) === */}
      <group name="ParapetHydrangeaBordersInstanced">
        <instancedMesh
          ref={parapetSprayRef}
          args={[parapetSprayGeo, stageHerbMat, leftParapetGarden.length + rightParapetGarden.length]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={parapetCardRef}
          args={[undefined, undefined, leftParapetGarden.length]}
          frustumCulled={false}
        >
          <planeGeometry args={[1, 1]} />
          <meshStandardMaterial
            map={textures.hydrangeaMap}
            alphaTest={0.32}
            side={THREE.DoubleSide}
            color="#FFFFFF"
            emissive={isDay ? '#000000' : '#3C2844'}
            emissiveIntensity={isDay ? 0 : 0.2}
            roughness={0.88}
          />
        </instancedMesh>
        <instancedMesh
          ref={parapetPuffRef}
          args={[hydrangeaPuffGeo, undefined, (leftParapetGarden.length + rightParapetGarden.length) * 2]}
          frustumCulled={false}
        >
          <meshStandardMaterial
            color="#FFFFFF"
            roughness={0.9}
            metalness={0.0}
            emissive={isDay ? '#000000' : '#34243A'}
            emissiveIntensity={isDay ? 0 : 0.14}
          />
        </instancedMesh>
        {/* Twin Warm Glowing Timber Corner Stage Lanterns flanking left & right apron corners */}
        {[
          [-3.48, FORE_APRON_Y + 0.16, 4.92],
          [3.52, FORE_APRON_Y + 0.16, 4.92],
        ].map(([lx, ly, lz], idx) => (
          <group key={`apron-lantern-${idx}`} position={[lx, ly, lz]}>
            <mesh castShadow>
              <boxGeometry args={[0.18, 0.32, 0.18]} />
              <meshStandardMaterial color="#2C2017" roughness={0.68} transparent opacity={0.34} />
            </mesh>
            <mesh position={[0, 0.17, 0]}>
              <boxGeometry args={[0.22, 0.032, 0.22]} />
              <meshStandardMaterial color="#1F1711" roughness={0.58} metalness={0.45} />
            </mesh>
            <mesh position={[0, -0.15, 0]}>
              <boxGeometry args={[0.21, 0.032, 0.21]} />
              <meshStandardMaterial color="#1F1711" roughness={0.58} metalness={0.45} />
            </mesh>
            <mesh position={[0, -0.02, 0]}>
              <cylinderGeometry args={[0.048, 0.052, 0.18, 10]} />
              <meshStandardMaterial
                color="#FFF4D4"
                emissive={isDay ? '#000000' : '#FFC45E'}
                emissiveIntensity={isDay ? 0 : 1.95}
                toneMapped={isDay}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Large Angled Pro Wedge Monitors squarely on fore-apron (-0.14) + Realistic Acoustic Band Setup on Stage (+0.26) */}
      {monitors.map((m, idx) => (
        <primitive key={idx} object={m.clone} position={m.pos} rotation={[0, m.rotY, 0]} scale={1.18} />
      ))}
      {wave2Ready && (
        <StageBandInstruments isDay={isDay} whiteChairScene={whiteChairScene} sheetMusicTex={sheetMusicTex} />
      )}
    </group>
  );
});

useGLTF.preload(assetUrl('models/stage-monitor.glb'));
useGLTF.preload(assetUrl('models/chair-white-ornate.glb'));
