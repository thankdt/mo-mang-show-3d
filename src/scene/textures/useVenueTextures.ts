import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF, useTexture } from '@react-three/drei';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

export interface VenueTextureSet {
  woodMap: THREE.Texture;
  woodNormal: THREE.Texture;
  woodRoughness: THREE.Texture;
  stageDeckMap: THREE.Texture;
  stageDeckNormal: THREE.Texture;
  stageDeckRoughness: THREE.Texture;
  stageSlatsMap: THREE.Texture;
  stageSlatsNormal: THREE.Texture;
  stageSlatsRoughness: THREE.Texture;
  barkMap: THREE.Texture;
  barkNormal: THREE.Texture;
  barkRoughness: THREE.Texture;
  pineFoliageMap: THREE.Texture;
  b4CushionMap: THREE.Texture;
  b4CushionRoughness: THREE.Texture;
  hammockNetMap: THREE.Texture;
  concreteMap: THREE.Texture;
  concreteNormal: THREE.Texture;
  concreteRoughness: THREE.Texture;
  tropicalMuralMap: THREE.Texture;
  hangingIvyMap: THREE.Texture;
  hydrangeaMap: THREE.Texture;
  slattedWoodMap: THREE.Texture;
  slattedWoodNormal: THREE.Texture;
  slattedWoodRoughness: THREE.Texture;
  contactShadowMap: THREE.Texture;
  cafeInteriorMap: THREE.Texture;
}

function configureRepeat(tex: THREE.Texture, rx: number, ry: number, isColor = true) {
  if (tex.userData.__momangConfigured) return;
  tex.userData.__momangConfigured = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  // 4x anisotropy on color maps + 1x on normal/roughness eliminates oblique plank shimmer while cutting GPU sampling & upload overhead!
  tex.anisotropy = isColor ? 4 : 1;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.needsUpdate = true;
}

function configureSingle(tex: THREE.Texture, anisotropy = 4) {
  if (tex.userData.__momangConfigured) return;
  tex.userData.__momangConfigured = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (anisotropy > 1) tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
}

const CORE_ALBEDO_URLS = {
  woodMap: assetUrl('textures/stage-wood-albedo.webp'),
  stageDeckMap: assetUrl('textures/stage-podium-deck-albedo.webp'),
  stageSlatsMap: assetUrl('textures/stage-podium-slats-albedo.webp'),
  barkMap: assetUrl('textures/pine-bark-albedo.webp'),
  pineFoliageMap: assetUrl('textures/pine-foliage-albedo.webp'),
  b4CushionMap: assetUrl('textures/b4-cushion-albedo.webp'),
  hammockNetMap: assetUrl('textures/hammock-net-albedo.webp'),
  concreteMap: assetUrl('textures/concrete-albedo.webp'),
  tropicalMuralMap: assetUrl('textures/tropical-mural-albedo.webp'),
  hangingIvyMap: assetUrl('textures/hanging-ivy-albedo.webp'),
  hydrangeaMap: assetUrl('textures/hydrangea-cluster-albedo.webp'),
  slattedWoodMap: assetUrl('textures/slatted-wood-albedo.webp'),
  contactShadowMap: assetUrl('textures/contact-shadow.webp'),
  cafeInteriorMap: assetUrl('textures/cafe-interior-albedo.webp'),
} as const;

const ULTRA_PBR_DETAIL_URLS = {
  woodNormal: assetUrl('textures/stage-wood-normal.webp'),
  woodRoughness: assetUrl('textures/stage-wood-roughness.webp'),
  stageDeckNormal: assetUrl('textures/stage-podium-deck-normal.webp'),
  stageDeckRoughness: assetUrl('textures/stage-podium-deck-roughness.webp'),
  stageSlatsNormal: assetUrl('textures/stage-podium-slats-normal.webp'),
  stageSlatsRoughness: assetUrl('textures/stage-podium-slats-roughness.webp'),
  barkNormal: assetUrl('textures/pine-bark-normal.webp'),
  barkRoughness: assetUrl('textures/pine-bark-roughness.webp'),
  b4CushionRoughness: assetUrl('textures/b4-cushion-roughness.webp'),
  concreteNormal: assetUrl('textures/concrete-normal.webp'),
  concreteRoughness: assetUrl('textures/concrete-roughness.webp'),
  slattedWoodNormal: assetUrl('textures/slatted-wood-normal.webp'),
  slattedWoodRoughness: assetUrl('textures/slatted-wood-roughness.webp'),
} as const;

const ALL_VENUE_TEXTURE_URLS = {
  ...CORE_ALBEDO_URLS,
  ...ULTRA_PBR_DETAIL_URLS,
} as const;

// Tiny 1x1 neutral fallback texture returned for unused normal/roughness slots on HIGH/MOBILE tiers
// (saves 13 HTTP requests, ~220 KB transfer, and 13 GPU WebP decodes + texSubImage2D uploads!)
let flatNormalDummy: THREE.DataTexture | null = null;
function getFlatDummyTexture(): THREE.DataTexture {
  if (!flatNormalDummy) {
    flatNormalDummy = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
    flatNormalDummy.colorSpace = THREE.NoColorSpace;
    flatNormalDummy.needsUpdate = true;
  }
  return flatNormalDummy;
}

// Start downloading the 14 core WebP venue textures + 8 GLB models immediately in parallel
// as soon as the 3D chunk loads (13 normal/roughness maps are only fetched if user selects ULTRA!).
useTexture.preload(Object.values(CORE_ALBEDO_URLS));
for (const modelPath of [
  'models/chair-orange-shell.glb',
  'models/chair-white-ornate.glb',
  'models/chair-director-fold.glb',
  'models/bench-cushion-unit.glb',
  'models/beanbag-cushion.glb',
  'models/drink-table.glb',
  'models/stage-monitor.glb',
  'models/paper-lantern.glb',
]) {
  useGLTF.preload(assetUrl(modelPath));
}

export function useVenueTextures(): VenueTextureSet {
  const isUltra = useVenueStore((s) => s.graphicsQuality === 'ULTRA');
  const loaded = useTexture(isUltra ? ALL_VENUE_TEXTURE_URLS : CORE_ALBEDO_URLS) as Partial<VenueTextureSet>;

  return useMemo(() => {
    const dummy = getFlatDummyTexture();
    const full: VenueTextureSet = {
      woodMap: loaded.woodMap!,
      woodNormal: loaded.woodNormal ?? dummy,
      woodRoughness: loaded.woodRoughness ?? dummy,
      stageDeckMap: loaded.stageDeckMap!,
      stageDeckNormal: loaded.stageDeckNormal ?? dummy,
      stageDeckRoughness: loaded.stageDeckRoughness ?? dummy,
      stageSlatsMap: loaded.stageSlatsMap!,
      stageSlatsNormal: loaded.stageSlatsNormal ?? dummy,
      stageSlatsRoughness: loaded.stageSlatsRoughness ?? dummy,
      barkMap: loaded.barkMap!,
      barkNormal: loaded.barkNormal ?? dummy,
      barkRoughness: loaded.barkRoughness ?? dummy,
      pineFoliageMap: loaded.pineFoliageMap!,
      b4CushionMap: loaded.b4CushionMap!,
      b4CushionRoughness: loaded.b4CushionRoughness ?? dummy,
      hammockNetMap: loaded.hammockNetMap!,
      concreteMap: loaded.concreteMap!,
      concreteNormal: loaded.concreteNormal ?? dummy,
      concreteRoughness: loaded.concreteRoughness ?? dummy,
      tropicalMuralMap: loaded.tropicalMuralMap!,
      hangingIvyMap: loaded.hangingIvyMap!,
      hydrangeaMap: loaded.hydrangeaMap!,
      slattedWoodMap: loaded.slattedWoodMap!,
      slattedWoodNormal: loaded.slattedWoodNormal ?? dummy,
      slattedWoodRoughness: loaded.slattedWoodRoughness ?? dummy,
      contactShadowMap: loaded.contactShadowMap!,
      cafeInteriorMap: loaded.cafeInteriorMap!,
    };

    configureRepeat(full.woodMap, 3, 3, true);
    configureRepeat(full.stageDeckMap, 2.4, 2.4, true);
    configureRepeat(full.stageSlatsMap, 2.5, 1, true);
    configureRepeat(full.barkMap, 2, 5, true);
    configureSingle(full.pineFoliageMap, 4);
    configureRepeat(full.b4CushionMap, 1, 1, true);
    configureRepeat(full.hammockNetMap, 7, 5, true);
    configureRepeat(full.concreteMap, 4, 4, true);
    configureRepeat(full.tropicalMuralMap, 3, 1, true);
    configureRepeat(full.hangingIvyMap, 1, 1, true);
    configureSingle(full.hydrangeaMap, 4);
    configureRepeat(full.slattedWoodMap, 3, 1, true);
    configureSingle(full.contactShadowMap, 1);
    configureSingle(full.cafeInteriorMap, 4);

    if (isUltra) {
      configureRepeat(full.woodNormal, 3, 3, false);
      configureRepeat(full.woodRoughness, 3, 3, false);
      configureRepeat(full.stageDeckNormal, 2.4, 2.4, false);
      configureRepeat(full.stageDeckRoughness, 2.4, 2.4, false);
      configureRepeat(full.stageSlatsNormal, 2.5, 1, false);
      configureRepeat(full.stageSlatsRoughness, 2.5, 1, false);
      configureRepeat(full.barkNormal, 2, 5, false);
      configureRepeat(full.barkRoughness, 2, 5, false);
      configureRepeat(full.b4CushionRoughness, 1, 1, false);
      configureRepeat(full.concreteNormal, 4, 4, false);
      configureRepeat(full.concreteRoughness, 4, 4, false);
      configureRepeat(full.slattedWoodNormal, 3, 1, false);
      configureRepeat(full.slattedWoodRoughness, 3, 1, false);
    }

    return full;
  }, [loaded, isUltra]);
}

/**
 * Dynamically creates a crisp high-resolution glowing calligraphic sign texture for
 * "Mơ Màng Show", "TAM ĐẢO / Music Festival / in the mist", and "Mơ Màng Coffee"
 * with refined metallic edge framing and controlled warm incandescent halo so letters
 * remain razor-legible under ACES filmic bloom without blowing out into blobs.
 */
export function useStageSignTexture(
  textLines: string[],
  width = 1024,
  height = 384,
  style: 'gold-marquee' | 'mist-white' | 'coffee-script' = 'gold-marquee'
): THREE.CanvasTexture {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      const lineCount = textLines.length;
      textLines.forEach((line, idx) => {
        let y =
          lineCount === 1
            ? height * 0.52
            : lineCount === 2
              ? idx === 0
                ? height * 0.30
                : height * 0.72
              : height * (0.26 + (idx / Math.max(1, lineCount - 1)) * 0.48);
        let fontSize =
          lineCount === 1
            ? Math.floor(height * 0.34)
            : lineCount === 2
              ? Math.floor(height * 0.335)
              : idx === 0
                ? Math.floor(height * 0.28)
                : Math.floor(height * 0.175);
        let fontStyle = '700';

        if (style === 'mist-white' && lineCount === 3) {
          y = idx === 0 ? height * 0.27 : idx === 1 ? height * 0.56 : height * 0.79;
          fontSize = idx === 0 ? Math.floor(height * 0.28) : Math.floor(height * 0.175);
          fontStyle = idx === 2 ? 'italic 600' : '700';
        } else if (style === 'coffee-script' && lineCount >= 2) {
          y = idx === 0 ? height * 0.33 : idx === 1 ? height * 0.64 : height * 0.82;
          fontSize = idx === 0 ? Math.floor(height * 0.25) : Math.floor(height * 0.115);
          fontStyle = idx === 0 ? 'italic 700' : '500';
        }

        ctx.font = `${fontStyle} ${fontSize}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;

        if (style === 'mist-white') {
          // 1. Crisp dark slate architectural backing frame so white letters pop against night mist
          ctx.save();
          ctx.shadowColor = 'rgba(8, 12, 22, 0.90)';
          ctx.shadowBlur = Math.max(3, fontSize * 0.05);
          ctx.lineWidth = Math.max(3.5, fontSize * 0.055);
          ctx.strokeStyle = 'rgba(14, 18, 30, 0.86)';
          ctx.strokeText(line, width / 2, y);
          ctx.restore();

          // 2. Restrained crisp misty-white acrylic glow
          ctx.save();
          ctx.shadowColor = 'rgba(204, 228, 255, 0.72)';
          ctx.shadowBlur = Math.max(8, fontSize * 0.11);
          ctx.fillStyle = '#EAF3FF';
          ctx.fillText(line, width / 2, y);
          ctx.shadowBlur = 2;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(line, width / 2, y);
          ctx.restore();
        } else {
          // 1. Subtle 3D forged-bronze metallic channel extrusion drop (exact Photo 8 channel letter depth!)
          ctx.save();
          const dropX = Math.max(2, fontSize * 0.018);
          const dropY = Math.max(2.5, fontSize * 0.024);
          ctx.shadowColor = 'rgba(8, 5, 2, 0.92)';
          ctx.shadowBlur = Math.max(4, fontSize * 0.045);
          ctx.lineWidth = Math.max(4.5, fontSize * 0.072);
          ctx.strokeStyle = '#180E05';
          ctx.strokeText(line, width / 2 + dropX, y + dropY);
          ctx.restore();

          // 2. Razor-sharp dark metallic bronze channel rim casing (eliminates blobbing against spotlights!)
          ctx.save();
          ctx.shadowColor = 'rgba(12, 7, 3, 0.88)';
          ctx.shadowBlur = 2.5;
          ctx.lineWidth = Math.max(4.0, fontSize * 0.062);
          ctx.strokeStyle = '#261507';
          ctx.strokeText(line, width / 2, y);
          ctx.restore();

          // 3. Controlled warm incandescent 2700K golden bloom halo (tight radius, zero blob merge!)
          ctx.save();
          ctx.shadowColor = 'rgba(245, 158, 18, 0.74)';
          ctx.shadowBlur = Math.max(9, fontSize * 0.115);
          ctx.fillStyle = '#E89316';
          ctx.fillText(line, width / 2, y);
          ctx.restore();

          // 4. Vertical incandescent gold letter-face gradient (warm ivory-gold crest to rich amber base)
          const grad = ctx.createLinearGradient(0, y - fontSize * 0.48, 0, y + fontSize * 0.48);
          grad.addColorStop(0.0, '#FFF4C4');
          grad.addColorStop(0.32, '#FFD45E');
          grad.addColorStop(0.68, '#F6B12A');
          grad.addColorStop(1.0, '#DC8612');

          ctx.save();
          ctx.shadowColor = 'rgba(255, 206, 86, 0.55)';
          ctx.shadowBlur = Math.max(3, fontSize * 0.04);
          ctx.fillStyle = grad;
          ctx.fillText(line, width / 2, y);
          ctx.restore();

          // 5. Fine dark inner metallic bevel hairline + crisp incandescent highlight sheen
          ctx.save();
          ctx.lineWidth = Math.max(1.1, fontSize * 0.012);
          ctx.strokeStyle = 'rgba(62, 32, 6, 0.46)';
          ctx.strokeText(line, width / 2, y);
          ctx.restore();

          ctx.save();
          ctx.shadowColor = 'rgba(255, 244, 198, 0.5)';
          ctx.shadowBlur = 1.5;
          ctx.fillStyle = 'rgba(255, 246, 208, 0.42)';
          ctx.fillText(line, width / 2, y - Math.max(0.6, fontSize * 0.008));
          ctx.restore();
        }
      });
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    return tex;
  }, [textLines.join('|'), width, height, style]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return texture;
}
