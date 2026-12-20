import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { useVenueStore } from '@/store/useVenueStore';
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';

/**
 * Procedural dark-slate & warm-walnut subway-tile backsplash texture for the professional back-bar wall.
 */
function createBarTileBacksplashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Dark grout mortar base
  ctx.fillStyle = '#181412';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 8;
  const tileH = 512 / rows;
  const tileW = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * tileW + offset;
      const y = r * tileH;
      // Subtle artisan glazed charcoal-espresso ceramic variation
      const seed = (r * 31 + col * 17) & 15;
      const lum = 34 + (seed % 9) * 1.8;
      const grad = ctx.createLinearGradient(x, y, x, y + tileH);
      grad.addColorStop(0, `rgb(${lum + 8}, ${lum + 3}, ${lum - 1})`);
      grad.addColorStop(0.5, `rgb(${lum + 2}, ${lum - 2}, ${lum - 5})`);
      grad.addColorStop(1, `rgb(${lum - 6}, ${lum - 8}, ${lum - 10})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);

      // Subtle glossy kiln highlight on top edge
      ctx.fillStyle = 'rgba(255, 228, 188, 0.08)';
      ctx.fillRect(x + 3, y + 2, tileW - 6, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 1.8);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Procedural high-DPI illuminated acoustic bar menu board texture (left: Coffee & Tea, right: Signature Cocktails).
 */
function createBarMenuTexture(side: 'coffee' | 'cocktail'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Matte blackboard slate background with subtle warm vignette
  const bg = ctx.createRadialGradient(384, 240, 40, 384, 256, 460);
  bg.addColorStop(0, '#1D1A18');
  bg.addColorStop(1, '#0F0D0C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 512);

  // Double brushed-gold art-deco frame border
  ctx.strokeStyle = '#E8B951';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 732, 476);
  ctx.strokeStyle = 'rgba(232, 185, 81, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, 708, 452);

  // Header
  ctx.fillStyle = '#F9DE91';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(side === 'coffee' ? 'CÀ PHÊ & TRÀ TAM ĐẢO' : 'SIGNATURE COCKTAIL BAR', 384, 88);

  // Decorative gold divider
  ctx.fillStyle = '#E8B951';
  ctx.fillRect(154, 108, 460, 2);

  const items =
    side === 'coffee'
      ? [
          ['Espresso / Americano', '45K'],
          ['Bạc Xỉu / Latte Kem Trứng', '55K'],
          ['Cold Brew Cam Quế Mơ Màng', '65K'],
          ['Trà Đào Cam Sả Đồi Thông', '59K'],
          ['Trà Ổi Hồng / Vải Hoa Hồng', '59K'],
          ['Cacao Nóng Marshmallow', '65K'],
        ]
      : [
          ['Mơ Màng Sunset Signature', '135K'],
          ['Tam Đảo Misty Gin Tonic', '125K'],
          ['Mojito Bạc Hà Chanh Tươi', '115K'],
          ['Vang Nóng Quế Hồi (Mulled)', '145K'],
          ['Whisky Sour / Old Fashioned', '155K'],
          ['Bia Thủ Công / Craft Cider', '85K'],
        ];

  ctx.textBaseline = 'middle';
  items.forEach(([name, price], idx) => {
    const y = 158 + idx * 54;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F5EFE6';
    ctx.font = '600 26px "Segoe UI", sans-serif';
    ctx.fillText(name, 62, y);

    // Subtle dotted leader line
    ctx.fillStyle = 'rgba(232, 185, 81, 0.32)';
    ctx.fillRect(62, y + 22, 644, 1);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4C96B';
    ctx.font = 'bold 27px "Segoe UI", sans-serif';
    ctx.fillText(price, 706, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Procedural POS terminal screen texture + VietQR counter stand texture.
 */
function createPosScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, 512, 320);

  // Top bar
  ctx.fillStyle = '#162236';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillStyle = '#F9DE91';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.fillText('MƠ MÀNG BAR POS • LIVE', 18, 28);

  // Colored order tile grid on left
  const tileColors = ['#D97706', '#0284C7', '#BE185D', '#059669', '#7C3AED', '#EA580C'];
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = tileColors[(r * 3 + col) % tileColors.length];
      ctx.fillRect(16 + col * 102, 58 + r * 80, 92, 68);
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillRect(24 + col * 102, 72 + r * 80, 58, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(24 + col * 102, 92 + r * 80, 38, 6);
    }
  }

  // Right receipt summary panel
  ctx.fillStyle = '#111B2E';
  ctx.fillRect(334, 58, 162, 246);
  ctx.fillStyle = '#E8B951';
  ctx.fillRect(346, 256, 138, 36);
  ctx.fillStyle = '#0B1220';
  ctx.font = 'bold 17px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THANH TOÁN', 415, 280);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createQrStandTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 340;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#FAF6EE';
  ctx.fillRect(0, 0, 256, 340);
  ctx.fillStyle = '#0F1A2B';
  ctx.fillRect(0, 0, 256, 58);
  ctx.fillStyle = '#F9DE91';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VIETQR • BAR', 128, 36);

  // Crisp deterministic QR pattern
  const qx = 46;
  const qy = 82;
  const cell = 11;
  ctx.fillStyle = '#111827';
  for (let r = 0; r < 15; r++) {
    for (let col = 0; col < 15; col++) {
      const inCorner =
        (r < 4 && col < 4) || (r < 4 && col > 10) || (r > 10 && col < 4);
      const bit = inCorner || ((r * 7 + col * 13 + r * col) % 3 === 0);
      if (bit) ctx.fillRect(qx + col * cell, qy + r * cell, cell - 1, cell - 1);
    }
  }
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillText('MƠ MÀNG SHOW', 128, 294);
  ctx.fillStyle = '#B45309';
  ctx.font = '14px "Segoe UI", sans-serif';
  ctx.fillText('Quét thanh toán nhanh', 128, 318);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper: pushes a realistic sculpted bottle (body + tapered shoulder + slim neck + lip) into a geometry list.
 */
function pushSculptedBottle(
  target: THREE.BufferGeometry[],
  capTarget: THREE.BufferGeometry[],
  labelTarget: THREE.BufferGeometry[],
  [x, yBase, z]: [number, number, number],
  {
    radius = 0.036,
    bodyH = 0.16,
    shoulderH = 0.048,
    neckH = 0.068,
    neckR = 0.013,
    hasPump = false,
  } = {}
) {
  // Body
  target.push(placeGeo(new THREE.CylinderGeometry(radius, radius * 0.96, bodyH, 10), [x, yBase + bodyH * 0.5, z]));
  // Tapered shoulder
  target.push(
    placeGeo(new THREE.CylinderGeometry(neckR, radius, shoulderH, 10), [x, yBase + bodyH + shoulderH * 0.5, z])
  );
  // Slim neck
  target.push(
    placeGeo(new THREE.CylinderGeometry(neckR * 1.04, neckR, neckH, 8), [x, yBase + bodyH + shoulderH + neckH * 0.5, z])
  );
  // Label wrap around body
  labelTarget.push(
    placeGeo(
      new THREE.CylinderGeometry(radius * 1.025, radius * 1.015, bodyH * 0.46, 10, 1, true),
      [x, yBase + bodyH * 0.54, z]
    )
  );
  // Foil capsule or syrup pump spout
  const topY = yBase + bodyH + shoulderH + neckH;
  capTarget.push(placeGeo(new THREE.CylinderGeometry(neckR * 1.12, neckR * 1.12, 0.028, 8), [x, topY + 0.012, z]));
  if (hasPump) {
    capTarget.push(placeGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.045, 6), [x, topY + 0.042, z]));
    capTarget.push(
      placeGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.045, 6), [x, topY + 0.06, z - 0.02], [Math.PI / 2, 0, 0])
    );
  }
}

/**
 * Helper: pushes an upside-down stemmed wine / cocktail glass hanging from the overhead stemware rack.
 */
function pushHangingWineGlass(target: THREE.BufferGeometry[], [x, yTop, z]: [number, number, number]) {
  // Foot plate tucked inside rack rail
  target.push(placeGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.006, 10), [x, yTop - 0.008, z]));
  // Thin crystal stem
  target.push(placeGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.088, 6), [x, yTop - 0.055, z]));
  // Tapered bowl opening downward
  target.push(placeGeo(new THREE.CylinderGeometry(0.012, 0.038, 0.052, 10, 1, true), [x, yTop - 0.122, z]));
  target.push(placeGeo(new THREE.CylinderGeometry(0.038, 0.032, 0.046, 10, 1, true), [x, yTop - 0.168, z]));
}

/**
 * HIGH-CRAFT COMMERCIAL COCKTAIL & ESPRESSO BAR INTERIOR MODULE
 * Mounted inside `CafeBarPavilion` (local origin [-9.6, 0.0, 1.3], front counter top y = 1.19, back wall z = 0.97).
 *
 * Includes:
 * - Glazed charcoal-espresso tile backsplash + walnut & black-steel ladder back-bar shelving with under-shelf LEDs
 * - 34 sculpted multi-part liquor, wine & syrup bottles (amber, emerald, ruby, clear) with metallic caps & labels
 * - 2 illuminated Vietnamese menu lightboards (Coffee/Tea & Signature Cocktail Bar)
 * - Overhead hanging crystal stemware rack with 18 wine/cocktail glasses + 4 spun-brass pendant lamps
 * - Built-in glass-front backlit beverage cooler stocked with chilled bottles & cans
 * - Stainless steel back-bar sink, gooseneck faucet, ice well, speed rail & stacked serving trays
 * - Front counter: 2-Group commercial Italian espresso machine (portafilters, gauges, steam wands, stacked cups),
 *   conical burr coffee grinder with bean hopper, pour-over kettle, full Boston cocktail mixology station + 2 signature drinks,
 *   curved-glass illuminated cake/pastry display showcase, touchscreen POS terminal, receipt printer & VietQR stand
 * - Brushed brass footrest rail along the front slatted counter!
 */
export const ProfessionalBarInterior = memo(function ProfessionalBarInterior() {
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';

  const tileTex = useMemo(() => createBarTileBacksplashTexture(), []);
  const coffeeMenuTex = useMemo(() => createBarMenuTexture('coffee'), []);
  const cocktailMenuTex = useMemo(() => createBarMenuTexture('cocktail'), []);
  const posScreenTex = useMemo(() => createPosScreenTexture(), []);
  const qrStandTex = useMemo(() => createQrStandTexture(), []);

  // =========================================================================
  // BATCHED BAR GEOMETRIES BY MATERIAL (ultra-detailed look in ~14 draw calls!)
  // =========================================================================
  const geos = useMemo(() => {
    const blackSteel: THREE.BufferGeometry[] = [];
    const brushedChrome: THREE.BufferGeometry[] = [];
    const brushedBrass: THREE.BufferGeometry[] = [];
    const warmWood: THREE.BufferGeometry[] = [];
    const ceramicWhite: THREE.BufferGeometry[] = [];
    const bottleAmber: THREE.BufferGeometry[] = [];
    const bottleEmerald: THREE.BufferGeometry[] = [];
    const bottleRuby: THREE.BufferGeometry[] = [];
    const bottleClearGlass: THREE.BufferGeometry[] = [];
    const bottleLabels: THREE.BufferGeometry[] = [];
    const ledWarm: THREE.BufferGeometry[] = [];
    const pastryGold: THREE.BufferGeometry[] = [];
    const pastryPink: THREE.BufferGeometry[] = [];
    const pastryChoc: THREE.BufferGeometry[] = [];
    const coffeeBeans: THREE.BufferGeometry[] = [];

    // -----------------------------------------------------------------------
    // 1. ARCHITECTURAL BACK-BAR SHELVING FRAME, LOWER WORK COUNTER, COOLER & SINK (z = 0.45..0.96)
    // -----------------------------------------------------------------------
    // Black steel vertical shelving ladder frames bolted to back wall
    for (const fx of [-2.72, -1.36, 0.0, 1.36, 2.72]) {
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.036, 1.32, 0.036), [fx, 1.54, 0.94]));
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.032, 1.32, 0.032), [fx, 1.54, 0.68]));
      for (const sy of [0.96, 1.4, 1.84, 2.16]) {
        blackSteel.push(placeGeo(new THREE.BoxGeometry(0.032, 0.028, 0.28), [fx, sy, 0.81]));
      }
    }

    // Middle full-width walnut shelf (y = 1.40) + Upper center-only hero shelf (y = 1.84, x = -1.36..+1.36 -> keeps left & right Menu Lightboards 100% unobstructed!)
    warmWood.push(placeGeo(new THREE.BoxGeometry(5.48, 0.038, 0.28), [0, 1.4, 0.81]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(5.36, 0.014, 0.016), [0, 1.376, 0.92]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(5.36, 0.012, 0.014), [0, 1.424, 0.93]));

    warmWood.push(placeGeo(new THREE.BoxGeometry(2.74, 0.038, 0.28), [0, 1.84, 0.81]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(2.64, 0.014, 0.016), [0, 1.816, 0.92]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(2.64, 0.012, 0.014), [0, 1.864, 0.93]));
    // Lower back-bar solid walnut worktop (y = 0.92, z = 0.44..0.96) + backsplash upstand
    warmWood.push(placeGeo(new THREE.BoxGeometry(5.6, 0.055, 0.54), [0, 0.92, 0.7]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(5.42, 0.014, 0.014), [0, 0.96, 0.94]));

    // Under-Counter Back-Bar Equipment Line (y = 0.11..0.89, z = 0.45..0.95):
    // a) Left: Dual Glass-Door Refrigerated Beverage Cooler (x = -2.65..-0.95)
    blackSteel.push(placeGeo(new THREE.BoxGeometry(1.68, 0.78, 0.48), [-1.8, 0.5, 0.72]));
    // Cooler door frames + chrome handles
    for (const dx of [-2.2, -1.4]) {
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.76, 0.04, 0.035), [dx, 0.85, 0.47]));
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.76, 0.04, 0.035), [dx, 0.16, 0.47]));
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.04, 0.72, 0.035), [dx - 0.36, 0.5, 0.47]));
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.04, 0.72, 0.035), [dx + 0.36, 0.5, 0.47]));
      brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), [dx + 0.29, 0.52, 0.44]));
      // Interior wire shelves & chilled bottles inside cooler
      brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.68, 0.012, 0.34), [dx, 0.5, 0.66]));
      for (let bi = 0; bi < 5; bi++) {
        const bx = dx - 0.24 + bi * 0.12;
        bottleEmerald.push(placeGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), [bx, 0.6, 0.6]));
        bottleAmber.push(placeGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 8), [bx, 0.3, 0.6]));
      }
    }
    // b) Center: Stainless Steel Bar Sink + Gooseneck Chrome Faucet + Ice Bin (x = -0.82..+0.92)
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(1.68, 0.78, 0.48), [0.05, 0.5, 0.72]));
    // Recessed dark sink basin visual + chrome faucet + handle
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.56, 0.02, 0.36), [-0.28, 0.952, 0.68]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.26, 8), [-0.28, 1.07, 0.87]));
    brushedChrome.push(placeGeo(new THREE.TorusGeometry(0.075, 0.012, 8, 14, Math.PI), [-0.28, 1.2, 0.795], [0, Math.PI / 2, 0]));
    // Ice well lid & scoop beside sink
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.54, 0.03, 0.38), [0.44, 0.96, 0.68]));
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.14, 0.02, 0.025), [0.44, 0.99, 0.56]));
    // c) Right: Matte Black Under-Counter Cabinets + Stacked Ceramic Plates & Serving Trays (x = 1.05..2.72)
    blackSteel.push(placeGeo(new THREE.BoxGeometry(1.65, 0.78, 0.48), [1.88, 0.5, 0.72]));
    for (const px of [1.42, 1.88, 2.34]) {
      brushedBrass.push(placeGeo(new THREE.BoxGeometry(0.16, 0.016, 0.02), [px, 0.78, 0.46]));
    }
    // Stacked commercial trays & ceramic dishes on right back counter (authentic detail from Photo 7!)
    for (let t = 0; t < 6; t++) {
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.42, 0.014, 0.3), [2.32, 0.96 + t * 0.02, 0.68]));
    }
    for (let d = 0; d < 5; d++) {
      ceramicWhite.push(placeGeo(new THREE.CylinderGeometry(0.11, 0.085, 0.018, 12), [1.72, 0.96 + d * 0.022, 0.68]));
    }
    // Electric hot-water boiler / tea brewer on back counter
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.12, 0.125, 0.36, 14), [1.18, 1.13, 0.74]));
    blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.126, 0.126, 0.04, 14), [1.18, 1.32, 0.74]));

    // -----------------------------------------------------------------------
    // 2. 34 SCULPTED MULTI-PART LIQUOR, WINE & CRAFT SYRUP BOTTLES ON BACK-BAR SHELVES
    // -----------------------------------------------------------------------
    // Center Hero Display (x = -1.24..+1.24) on BOTH Middle (y = 1.42) & Top (y = 1.86) shelves + outer flanks on Middle shelf!
    const middleShelfBottles: Array<{ x: number; mat: 'amber' | 'emerald' | 'ruby' | 'clear'; pump?: boolean; h?: number }> = [
      // Left Craft Syrup Line (with chrome pumps!)
      { x: -2.52, mat: 'amber', pump: true, h: 0.18 },
      { x: -2.32, mat: 'ruby', pump: true, h: 0.18 },
      { x: -2.12, mat: 'emerald', pump: true, h: 0.18 },
      { x: -1.92, mat: 'clear', pump: true, h: 0.18 },
      { x: -1.72, mat: 'amber', pump: true, h: 0.18 },
      { x: -1.52, mat: 'ruby', pump: true, h: 0.18 },
      // Center Signature Spirits Collection
      { x: -1.16, mat: 'amber', h: 0.16 },
      { x: -0.94, mat: 'emerald', h: 0.19 },
      { x: -0.72, mat: 'amber', h: 0.15 },
      { x: -0.5, mat: 'clear', h: 0.18 },
      { x: -0.28, mat: 'ruby', h: 0.17 },
      { x: -0.06, mat: 'amber', h: 0.2 },
      { x: 0.16, mat: 'emerald', h: 0.18 },
      { x: 0.38, mat: 'amber', h: 0.16 },
      { x: 0.6, mat: 'clear', h: 0.19 },
      { x: 0.82, mat: 'ruby', h: 0.17 },
      { x: 1.04, mat: 'amber', h: 0.18 },
      // Right Craft Cordials & Tea Canisters
      { x: 1.54, mat: 'emerald', h: 0.18 },
      { x: 1.76, mat: 'amber', h: 0.17 },
      { x: 1.98, mat: 'ruby', h: 0.19 },
      { x: 2.2, mat: 'clear', h: 0.16 },
      { x: 2.44, mat: 'amber', h: 0.18 },
    ];
    for (const b of middleShelfBottles) {
      const target =
        b.mat === 'amber'
          ? bottleAmber
          : b.mat === 'emerald'
            ? bottleEmerald
            : b.mat === 'ruby'
              ? bottleRuby
              : bottleClearGlass;
      pushSculptedBottle(target, b.pump ? brushedChrome : brushedBrass, bottleLabels, [b.x, 1.42, 0.79], {
        radius: b.pump ? 0.032 : 0.036,
        bodyH: b.h ?? 0.17,
        hasPump: Boolean(b.pump),
      });
    }

    // Top Center Hero Shelf (x = -1.18..+1.18, y = 1.86 — neatly framed between the 2 illuminated Menu Boards!)
    const topShelfBottles: Array<{ x: number; mat: 'amber' | 'emerald' | 'ruby' | 'clear'; r?: number; h?: number }> = [
      { x: -1.14, mat: 'emerald', r: 0.038, h: 0.19 },
      { x: -0.92, mat: 'amber', r: 0.042, h: 0.15 },
      { x: -0.68, mat: 'ruby', r: 0.036, h: 0.18 },
      { x: -0.44, mat: 'clear', r: 0.038, h: 0.19 },
      { x: -0.2, mat: 'amber', r: 0.044, h: 0.16 },
      { x: 0.04, mat: 'amber', r: 0.042, h: 0.2 },
      { x: 0.28, mat: 'emerald', r: 0.038, h: 0.18 },
      { x: 0.52, mat: 'ruby', r: 0.036, h: 0.19 },
      { x: 0.76, mat: 'clear', r: 0.038, h: 0.17 },
      { x: 1.0, mat: 'amber', r: 0.042, h: 0.18 },
    ];
    for (const b of topShelfBottles) {
      const target =
        b.mat === 'amber'
          ? bottleAmber
          : b.mat === 'emerald'
            ? bottleEmerald
            : b.mat === 'ruby'
              ? bottleRuby
              : bottleClearGlass;
      pushSculptedBottle(target, brushedBrass, bottleLabels, [b.x, 1.86, 0.8], {
        radius: b.r ?? 0.038,
        bodyH: b.h ?? 0.18,
      });
    }

    // -----------------------------------------------------------------------
    // 3. OVERHEAD HANGING STEMWARE RACK (18 CRYSTAL WINE GLASSES) & 4 BRASS DOME PENDANTS
    // -----------------------------------------------------------------------
    // Suspended brushed-steel stemware rack hanging from ceiling (y = 2.06, z = -0.86, x = -1.65..+1.65)
    blackSteel.push(placeGeo(new THREE.BoxGeometry(3.2, 0.025, 0.36), [0, 2.06, -0.84]));
    for (const rx of [-1.52, 0.0, 1.52]) {
      blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), [rx, 2.14, -0.98]));
      blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), [rx, 2.14, -0.7]));
    }
    // 9 parallel wine-glass rails + 18 hanging upside-down crystal wine glasses!
    for (let i = 0; i < 9; i++) {
      const gx = -1.36 + i * 0.34;
      brushedBrass.push(placeGeo(new THREE.BoxGeometry(0.012, 0.012, 0.34), [gx - 0.04, 2.045, -0.84]));
      brushedBrass.push(placeGeo(new THREE.BoxGeometry(0.012, 0.012, 0.34), [gx + 0.04, 2.045, -0.84]));
      pushHangingWineGlass(bottleClearGlass, [gx, 2.045, -0.92]);
      pushHangingWineGlass(bottleClearGlass, [gx, 2.045, -0.76]);
    }

    // 4 Spun-Brass Cone Pendant Lamps hanging along front bar line (upgraded from bare spheres!)
    for (const px of [-2.18, -0.72, 0.74, 2.2]) {
      blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 6), [px, 2.08, -1.04]));
      brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.036, 0.125, 0.11, 14, 1, true), [px, 1.94, -1.04]));
      brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.022, 0.034, 0.04, 10), [px, 2.01, -1.04]));
      ledWarm.push(placeGeo(new THREE.SphereGeometry(0.042, 10, 10), [px, 1.9, -1.04]));
    }

    // -----------------------------------------------------------------------
    // 4. FRONT WORKING COUNTERTOP (y = 1.19, z = -0.88, x = -2.85..+2.85)
    // -----------------------------------------------------------------------
    // A. LEFT: PRO 2-GROUP COMMERCIAL ESPRESSO MACHINE (x = -1.92) + BURR GRINDER (x = -1.16) + V60 KETTLE (x = -2.52)
    const ex = -1.92;
    const ez = -0.84;
    const ey = 1.19;
    // Heavy matte-obsidian chassis + raised back boiler housing
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.76, 0.42, 0.42), [ex, ey + 0.21, ez + 0.04]));
    // Brushed mirror-chrome front brew face, lower drip tray & chrome side trim
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.72, 0.18, 0.04), [ex, ey + 0.33, ez - 0.17]));
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.74, 0.048, 0.16), [ex, ey + 0.024, ez - 0.18]));
    // Chrome cup-warmer guard rail around top of machine
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.72, 0.012, 0.012), [ex, ey + 0.47, ez - 0.14]));
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.72, 0.012, 0.012), [ex, ey + 0.47, ez + 0.22]));
    // Dual chrome groupheads + angled portafilters with turned walnut handles + dual steam wands!
    for (const gx of [-0.19, 0.19]) {
      brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.075, 12), [ex + gx, ey + 0.23, ez - 0.2]));
      brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.036, 0.03, 0.042, 12), [ex + gx, ey + 0.18, ez - 0.2]));
      // Walnut portafilter handle jutting cleanly forward toward audience/barista
      warmWood.push(
        placeGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.14, 8), [ex + gx, ey + 0.175, ez - 0.29], [Math.PI / 2, 0, 0])
      );
      // Espresso shot cup waiting under grouphead!
      ceramicWhite.push(placeGeo(new THREE.CylinderGeometry(0.028, 0.022, 0.055, 10), [ex + gx, ey + 0.075, ez - 0.2]));
    }
    // Dual chrome steam wands on left/right corners + analog pressure gauge dial
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), [ex - 0.31, ey + 0.18, ez - 0.2], [0.22, 0, 0.18]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), [ex + 0.31, ey + 0.18, ez - 0.2], [0.22, 0, -0.18]));
    brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 12), [ex, ey + 0.33, ez - 0.195], [Math.PI / 2, 0, 0]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(0.14, 0.012, 0.012), [ex, ey + 0.39, ez - 0.195]));
    // 8 stacked warm ceramic espresso & cappuccino cups warming on top of espresso machine!
    for (let ci = 0; ci < 4; ci++) {
      const cx = ex - 0.24 + ci * 0.16;
      ceramicWhite.push(placeGeo(new THREE.CylinderGeometry(0.036, 0.028, 0.068, 10), [cx, ey + 0.455, ez + 0.04]));
      if (ci % 2 === 0) {
        ceramicWhite.push(placeGeo(new THREE.CylinderGeometry(0.034, 0.026, 0.064, 10), [cx, ey + 0.515, ez + 0.04]));
      }
    }

    // Commercial Conical Burr Coffee Grinder right beside Espresso Machine (x = -1.18)
    const gx = -1.18;
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.22, 0.3, 0.26), [gx, ey + 0.15, ez + 0.02]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.042, 0.05, 0.08, 10), [gx, ey + 0.21, ez - 0.11]));
    // Clear acrylic inverted-cone bean hopper filled with roasted dark coffee beans!
    bottleClearGlass.push(placeGeo(new THREE.CylinderGeometry(0.11, 0.042, 0.22, 12), [gx, ey + 0.41, ez + 0.02]));
    coffeeBeans.push(placeGeo(new THREE.CylinderGeometry(0.095, 0.038, 0.15, 12), [gx, ey + 0.38, ez + 0.02]));
    blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.114, 0.114, 0.018, 12), [gx, ey + 0.525, ez + 0.02]));
    // Wooden knock-box + brushed chrome tamper on mat
    warmWood.push(placeGeo(new THREE.BoxGeometry(0.16, 0.09, 0.16), [gx + 0.24, ey + 0.045, ez + 0.04]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10), [gx + 0.24, ey + 0.012, ez - 0.14]));
    warmWood.push(placeGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.068, 8), [gx + 0.24, ey + 0.056, ez - 0.14]));

    // Matte-Black Electric Gooseneck Pour-Over Kettle & Ceramic V60 Dripper (x = -2.56)
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.18, 0.025, 0.18), [-2.56, ey + 0.012, ez + 0.02]));
    blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.062, 0.078, 0.18, 12), [-2.56, ey + 0.11, ez + 0.02]));
    blackSteel.push(placeGeo(new THREE.CylinderGeometry(0.007, 0.01, 0.14, 6), [-2.65, ey + 0.12, ez + 0.02], [0, 0, 0.55]));
    bottleClearGlass.push(placeGeo(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 12), [-2.48, ey + 0.055, ez - 0.18]));
    ceramicWhite.push(placeGeo(new THREE.ConeGeometry(0.062, 0.085, 12), [-2.48, ey + 0.14, ez - 0.18], [Math.PI, 0, 0]));

    // B. CENTER: CRAFT COCKTAIL MIXOLOGY STATION + SIGNATURE DRINKS + SERVING CADDY (x = -0.68..+0.78)
    // Heavy black bar service spill mat
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.74, 0.012, 0.32), [-0.28, ey + 0.006, ez - 0.04]));
    // Mirror-chrome Boston Cocktail Shaker (2-piece tin), double jigger, ice bucket & mixing glass
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.044, 0.032, 0.17, 12), [-0.52, ey + 0.095, ez - 0.02]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.038, 0.044, 0.075, 12), [-0.52, ey + 0.215, ez - 0.02]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.022, 0.012, 0.042, 10), [-0.36, ey + 0.032, ez - 0.1]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.012, 0.024, 0.045, 10), [-0.36, ey + 0.072, ez - 0.1]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.085, 0.072, 0.16, 14), [-0.12, ey + 0.09, ez + 0.04]));
    // 2 Freshly Crafted Signature Cocktails on a Walnut Serving Tray ready for pickup! (x = +0.26)
    warmWood.push(placeGeo(new THREE.BoxGeometry(0.36, 0.018, 0.24), [0.28, ey + 0.009, ez - 0.06]));
    // Cocktail 1: Glowing Amber Sunset Highball
    bottleClearGlass.push(placeGeo(new THREE.CylinderGeometry(0.038, 0.032, 0.14, 12), [0.19, ey + 0.088, ez - 0.07]));
    bottleAmber.push(placeGeo(new THREE.CylinderGeometry(0.033, 0.028, 0.11, 10), [0.19, ey + 0.08, ez - 0.07]));
    brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.003, 0.003, 0.19, 6), [0.205, ey + 0.115, ez - 0.07], [0, 0, -0.18]));
    // Cocktail 2: Stemmed Coupe Ruby Acoustic Cocktail
    bottleClearGlass.push(placeGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 10), [0.36, ey + 0.022, ez - 0.05]));
    bottleClearGlass.push(placeGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.085, 6), [0.36, ey + 0.066, ez - 0.05]));
    bottleRuby.push(placeGeo(new THREE.CylinderGeometry(0.048, 0.014, 0.055, 12), [0.36, ey + 0.125, ez - 0.05]));
    // Walnut Napkin, Straw & Coaster Organizer Caddy (x = +0.66)
    warmWood.push(placeGeo(new THREE.BoxGeometry(0.22, 0.1, 0.14), [0.66, ey + 0.05, ez - 0.06]));
    ceramicWhite.push(placeGeo(new THREE.BoxGeometry(0.08, 0.12, 0.08), [0.61, ey + 0.08, ez - 0.06]));
    brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.17, 10), [0.72, ey + 0.095, ez - 0.06]));

    // C. RIGHT-CENTER: ILLUMINATED CURVED-GLASS PASTRY & CAKE DISPLAY SHOWCASE (x = +1.36, w = 0.88m, h = 0.56m!)
    const cx = 1.36;
    const cz = -0.84;
    // Brushed stainless refrigerated base plinth
    brushedChrome.push(placeGeo(new THREE.BoxGeometry(0.88, 0.13, 0.48), [cx, ey + 0.065, cz]));
    // Slim dark steel structural corner mullions + top frame + warm interior LED bars!
    for (const mx of [-0.43, 0.43]) {
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.024, 0.44, 0.024), [cx + mx, ey + 0.34, cz - 0.22]));
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.024, 0.44, 0.024), [cx + mx, ey + 0.34, cz + 0.22]));
      blackSteel.push(placeGeo(new THREE.BoxGeometry(0.024, 0.024, 0.46), [cx + mx, ey + 0.56, cz]));
    }
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.88, 0.026, 0.032), [cx, ey + 0.56, cz - 0.22]));
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.88, 0.026, 0.032), [cx, ey + 0.56, cz + 0.22]));
    // 2 Internal display shelves + bright warm showcase LED bars illuminating the cakes!
    bottleClearGlass.push(placeGeo(new THREE.BoxGeometry(0.82, 0.012, 0.38), [cx, ey + 0.33, cz]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(0.8, 0.012, 0.016), [cx, ey + 0.54, cz - 0.16]));
    ledWarm.push(placeGeo(new THREE.BoxGeometry(0.8, 0.012, 0.016), [cx, ey + 0.315, cz - 0.16]));
    // 6 Artisanal Pastries / Mousse Cakes / Tiramisu inside the showcase!
    // Lower shelf cakes
    pastryGold.push(placeGeo(new THREE.CylinderGeometry(0.082, 0.084, 0.075, 12), [cx - 0.26, ey + 0.17, cz - 0.02]));
    pastryChoc.push(placeGeo(new THREE.CylinderGeometry(0.08, 0.082, 0.08, 12), [cx, ey + 0.172, cz - 0.02]));
    pastryPink.push(placeGeo(new THREE.CylinderGeometry(0.078, 0.08, 0.072, 12), [cx + 0.26, ey + 0.168, cz - 0.02]));
    // Upper shelf tarts, croissants & chilled cold-brew bottles
    pastryPink.push(placeGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.062, 12), [cx - 0.26, ey + 0.37, cz - 0.02]));
    pastryGold.push(placeGeo(new THREE.BoxGeometry(0.14, 0.065, 0.1), [cx, ey + 0.37, cz - 0.02]));
    bottleAmber.push(placeGeo(new THREE.CylinderGeometry(0.028, 0.03, 0.14, 10), [cx + 0.2, ey + 0.41, cz - 0.02]));
    bottleAmber.push(placeGeo(new THREE.CylinderGeometry(0.028, 0.03, 0.14, 10), [cx + 0.3, ey + 0.41, cz - 0.02]));

    // D. FAR RIGHT: SLEEK TOUCHSCREEN POS TERMINAL + RECEIPT PRINTER + CASH DRAWER + VIETQR STAND (x = +2.32)
    const px = 2.26;
    const pz = -0.86;
    // Matte-black under-POS cash drawer
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.42, 0.085, 0.36), [px, ey + 0.042, pz + 0.02]));
    brushedChrome.push(placeGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 8), [px, ey + 0.048, pz - 0.165], [Math.PI / 2, 0, 0]));
    // Angled POS monitor pedestal (recessed cleanly behind display bezel) + slim display housing
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.11, 0.16, 0.05), [px, ey + 0.16, pz + 0.08], [0.22, 0, 0]));
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.36, 0.23, 0.026), [px, ey + 0.27, pz + 0.03], [0.22, 0, 0]));
    // Compact thermal receipt printer beside POS + white paper slip emerging!
    blackSteel.push(placeGeo(new THREE.BoxGeometry(0.14, 0.12, 0.16), [px + 0.3, ey + 0.06, pz + 0.02]));
    ceramicWhite.push(placeGeo(new THREE.BoxGeometry(0.07, 0.065, 0.006), [px + 0.3, ey + 0.145, pz - 0.01], [0.22, 0, 0]));
    // Clear acrylic tabletop VietQR stand base (front right corner facing guests!)
    warmWood.push(placeGeo(new THREE.BoxGeometry(0.15, 0.024, 0.07), [px + 0.32, ey + 0.012, pz - 0.22]));

    // -----------------------------------------------------------------------
    // 5. BRUSHED BRASS GUEST FOOTREST RAIL ALONG FRONT SLATTED BAR COUNTER (y = 0.24, z = -1.33)
    // -----------------------------------------------------------------------
    brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.02, 0.02, 5.65, 10), [0, 0.24, -1.34], [0, 0, Math.PI / 2]));
    for (const bx of [-2.6, -1.3, 0.0, 1.3, 2.6]) {
      brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), [bx, 0.24, -1.27], [Math.PI / 2, 0, 0]));
      brushedBrass.push(placeGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), [bx, 0.15, -1.34]));
    }
    // Warm recessed under-counter toe-kick LED glow strip along the wooden floor
    ledWarm.push(placeGeo(new THREE.BoxGeometry(5.68, 0.016, 0.016), [0, 0.135, -1.24]));

    return {
      blackSteel: mergeStaticGeos(blackSteel),
      brushedChrome: mergeStaticGeos(brushedChrome),
      brushedBrass: mergeStaticGeos(brushedBrass),
      warmWood: mergeStaticGeos(warmWood),
      ceramicWhite: mergeStaticGeos(ceramicWhite),
      bottleAmber: mergeStaticGeos(bottleAmber),
      bottleEmerald: mergeStaticGeos(bottleEmerald),
      bottleRuby: mergeStaticGeos(bottleRuby),
      bottleClearGlass: mergeStaticGeos(bottleClearGlass),
      bottleLabels: mergeStaticGeos(bottleLabels),
      ledWarm: mergeStaticGeos(ledWarm),
      pastryGold: mergeStaticGeos(pastryGold),
      pastryPink: mergeStaticGeos(pastryPink),
      pastryChoc: mergeStaticGeos(pastryChoc),
      coffeeBeans: mergeStaticGeos(coffeeBeans),
    };
  }, []);

  useEffect(() => {
    return () => {
      tileTex.dispose();
      coffeeMenuTex.dispose();
      cocktailMenuTex.dispose();
      posScreenTex.dispose();
      qrStandTex.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [tileTex, coffeeMenuTex, cocktailMenuTex, posScreenTex, qrStandTex, geos]);

  return (
    <group name="ProfessionalBarInteriorV2">
      {/* 1. Artisan Glazed Espresso-Charcoal Subway Tile Back-Bar Wall (facing -Z into bar) */}
      <mesh position={[0, 1.18, 0.96]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[5.76, 2.16]} />
        <meshStandardMaterial
          map={tileTex}
          color={isDay ? '#B8AEA5' : '#A4968B'}
          roughness={0.32}
          metalness={0.14}
        />
      </mesh>

      {/* 2. Two Illuminated High-DPI Acoustic Bar Menu Lightboards (Left: Coffee/Tea, Right: Cocktails — 100% unobstructed above y=1.40 shelf!) */}
      <group position={[-2.04, 1.8, 0.93]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[1.24, 0.62, 0.032]} />
          <meshStandardMaterial color="#141820" roughness={0.44} metalness={0.76} />
        </mesh>
        <mesh>
          <planeGeometry args={[1.18, 0.56]} />
          <meshStandardMaterial
            map={coffeeMenuTex}
            emissiveMap={coffeeMenuTex}
            emissive="#FFF2D6"
            emissiveIntensity={isDay ? 0.16 : 0.72}
            roughness={0.35}
          />
        </mesh>
      </group>
      <group position={[2.04, 1.8, 0.93]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[1.24, 0.62, 0.032]} />
          <meshStandardMaterial color="#141820" roughness={0.44} metalness={0.76} />
        </mesh>
        <mesh>
          <planeGeometry args={[1.18, 0.56]} />
          <meshStandardMaterial
            map={cocktailMenuTex}
            emissiveMap={cocktailMenuTex}
            emissive="#FFF2D6"
            emissiveIntensity={isDay ? 0.16 : 0.72}
            roughness={0.35}
          />
        </mesh>
      </group>

      {/* 3. Illuminated Glass-Front Back-Bar Beverage Cooler Doors (cool crisp white-blue interior glow!) */}
      {[-2.2, -1.4].map((dx, idx) => (
        <mesh key={idx} position={[dx, 0.5, 0.47]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.68, 0.64]} />
          <meshStandardMaterial
            color="#DDF2FF"
            emissive="#8BD4FF"
            emissiveIntensity={isDay ? 0.12 : 0.55}
            transparent
            opacity={0.32}
            roughness={0.12}
            metalness={0.2}
          />
        </mesh>
      ))}

      {/* 4. Curved Tempered Glass Enclosure for the Illuminated Pastry / Cake Showcase (x = 1.36) */}
      <mesh position={[1.36, 1.54, -0.84]}>
        <boxGeometry args={[0.85, 0.42, 0.44]} />
        <meshStandardMaterial
          color="#EAF6FF"
          transparent
          opacity={0.22}
          roughness={0.08}
          metalness={0.16}
          envMapIntensity={1.4}
          depthWrite={false}
        />
      </mesh>

      {/* 5. Glowing Touchscreen POS Screen (flush on front bezel) + Customer-Facing VietQR Payment Stand */}
      <mesh position={[2.26, 1.46, -0.847]} rotation={[0.22, Math.PI, 0]}>
        <planeGeometry args={[0.33, 0.2]} />
        <meshStandardMaterial
          map={posScreenTex}
          emissiveMap={posScreenTex}
          emissive="#FFFFFF"
          emissiveIntensity={isDay ? 0.35 : 0.95}
          roughness={0.25}
        />
      </mesh>
      <mesh position={[2.58, 1.31, -1.08]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.135, 0.18]} />
        <meshStandardMaterial
          map={qrStandTex}
          emissiveMap={qrStandTex}
          emissive="#FFFDF5"
          emissiveIntensity={isDay ? 0.15 : 0.55}
          roughness={0.32}
        />
      </mesh>

      {/* 6. Batched High-Craft Equipment, Shelving, Stemware, Bottles, Pastries & Brass Fixtures */}
      <mesh geometry={geos.blackSteel} castShadow receiveShadow>
        <meshStandardMaterial color="#161A22" roughness={0.42} metalness={0.76} />
      </mesh>
      <mesh geometry={geos.brushedChrome} castShadow>
        <meshStandardMaterial color="#D4DCE6" roughness={0.2} metalness={0.92} />
      </mesh>
      <mesh geometry={geos.brushedBrass} castShadow>
        <meshStandardMaterial color="#D8A94E" roughness={0.28} metalness={0.88} />
      </mesh>
      <mesh geometry={geos.warmWood} castShadow receiveShadow>
        <meshStandardMaterial color="#7C5230" roughness={0.46} metalness={0.04} />
      </mesh>
      <mesh geometry={geos.ceramicWhite} castShadow>
        <meshStandardMaterial color="#F3EFE6" roughness={0.26} metalness={0.05} />
      </mesh>
      <mesh geometry={geos.coffeeBeans}>
        <meshStandardMaterial color="#2C1A10" roughness={0.62} metalness={0.05} />
      </mesh>
      <mesh geometry={geos.bottleLabels}>
        <meshStandardMaterial color="#F2E6CE" roughness={0.55} metalness={0.08} />
      </mesh>

      {/* Translucent Backlit Liquor, Wine, Syrup Bottles & Crystal Stemware */}
      <mesh geometry={geos.bottleAmber} castShadow>
        <meshStandardMaterial
          color="#C96A14"
          emissive={isDay ? '#000000' : '#D97706'}
          emissiveIntensity={isDay ? 0 : 0.34}
          roughness={0.14}
          metalness={0.12}
          transparent
          opacity={0.9}
        />
      </mesh>
      <mesh geometry={geos.bottleEmerald} castShadow>
        <meshStandardMaterial
          color="#166534"
          emissive={isDay ? '#000000' : '#15803D'}
          emissiveIntensity={isDay ? 0 : 0.28}
          roughness={0.15}
          metalness={0.12}
          transparent
          opacity={0.9}
        />
      </mesh>
      <mesh geometry={geos.bottleRuby} castShadow>
        <meshStandardMaterial
          color="#9F1239"
          emissive={isDay ? '#000000' : '#BE123C'}
          emissiveIntensity={isDay ? 0 : 0.32}
          roughness={0.15}
          metalness={0.12}
          transparent
          opacity={0.9}
        />
      </mesh>
      <mesh geometry={geos.bottleClearGlass}>
        <meshStandardMaterial
          color="#E2F1FC"
          emissive={isDay ? '#000000' : '#FFE8C2'}
          emissiveIntensity={isDay ? 0 : 0.14}
          roughness={0.08}
          metalness={0.15}
          transparent
          opacity={0.52}
        />
      </mesh>

      {/* Artisanal Cakes & Pastries inside Showcase */}
      <mesh geometry={geos.pastryGold}>
        <meshStandardMaterial color="#E2A44D" roughness={0.62} />
      </mesh>
      <mesh geometry={geos.pastryPink}>
        <meshStandardMaterial color="#E686A4" roughness={0.52} />
      </mesh>
      <mesh geometry={geos.pastryChoc}>
        <meshStandardMaterial color="#4A2B18" roughness={0.44} />
      </mesh>

      {/* Recessed Warm Golden Back-Bar Shelf LEDs, Showcase LEDs, Brass Pendant Bulbs & Toe-Kick Glow */}
      <mesh geometry={geos.ledWarm}>
        <meshStandardMaterial
          color="#FFF7E0"
          emissive="#FFC052"
          emissiveIntensity={isDay ? 0.18 : Math.max(1.85, cfg.ledStripIntensity * 1.15)}
          toneMapped={isDay}
        />
      </mesh>
    </group>
  );
});
