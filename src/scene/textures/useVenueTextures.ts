import { useMemo } from 'react';
import * as THREE from 'three';
import { useTexture } from '@react-three/drei';
import { assetUrl } from '@/utils/assetUrl';

export interface VenueTextureSet {
  woodMap: THREE.Texture;
  woodNormal: THREE.Texture;
  woodRoughness: THREE.Texture;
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.needsUpdate = true;
}

export function useVenueTextures(): VenueTextureSet {
  const loaded = useTexture({
    woodMap: assetUrl('textures/stage-wood-albedo.png'),
    woodNormal: assetUrl('textures/stage-wood-normal.png'),
    woodRoughness: assetUrl('textures/stage-wood-roughness.png'),
    barkMap: assetUrl('textures/pine-bark-albedo.png'),
    barkNormal: assetUrl('textures/pine-bark-normal.png'),
    barkRoughness: assetUrl('textures/pine-bark-roughness.png'),
    pineFoliageMap: assetUrl('textures/pine-foliage-albedo.png'),
    b4CushionMap: assetUrl('textures/b4-cushion-albedo.png'),
    b4CushionRoughness: assetUrl('textures/b4-cushion-roughness.png'),
    hammockNetMap: assetUrl('textures/hammock-net-albedo.png'),
    concreteMap: assetUrl('textures/concrete-albedo.png'),
    concreteNormal: assetUrl('textures/concrete-normal.png'),
    concreteRoughness: assetUrl('textures/concrete-roughness.png'),
    tropicalMuralMap: assetUrl('textures/tropical-mural-albedo.png'),
    hangingIvyMap: assetUrl('textures/hanging-ivy-albedo.png'),
    hydrangeaMap: assetUrl('textures/hydrangea-cluster-albedo.png'),
    slattedWoodMap: assetUrl('textures/slatted-wood-albedo.png'),
    slattedWoodNormal: assetUrl('textures/slatted-wood-normal.png'),
    slattedWoodRoughness: assetUrl('textures/slatted-wood-roughness.png'),
    contactShadowMap: assetUrl('textures/contact-shadow.png'),
    cafeInteriorMap: assetUrl('textures/cafe-interior-albedo.png'),
  });

  return useMemo(() => {
    configureRepeat(loaded.woodMap, 3, 3, true);
    configureRepeat(loaded.woodNormal, 3, 3, false);
    configureRepeat(loaded.woodRoughness, 3, 3, false);

    configureRepeat(loaded.barkMap, 2, 5, true);
    configureRepeat(loaded.barkNormal, 2, 5, false);
    configureRepeat(loaded.barkRoughness, 2, 5, false);

    loaded.pineFoliageMap.colorSpace = THREE.SRGBColorSpace;
    loaded.pineFoliageMap.anisotropy = 4;
    loaded.pineFoliageMap.needsUpdate = true;

    configureRepeat(loaded.b4CushionMap, 1, 1, true);
    configureRepeat(loaded.b4CushionRoughness, 1, 1, false);

    configureRepeat(loaded.hammockNetMap, 7, 5, true);

    configureRepeat(loaded.concreteMap, 4, 4, true);
    configureRepeat(loaded.concreteNormal, 4, 4, false);
    configureRepeat(loaded.concreteRoughness, 4, 4, false);

    configureRepeat(loaded.tropicalMuralMap, 3, 1, true);
    configureRepeat(loaded.hangingIvyMap, 1, 1, true);
    loaded.hydrangeaMap.colorSpace = THREE.SRGBColorSpace;
    loaded.hydrangeaMap.anisotropy = 4;
    loaded.hydrangeaMap.needsUpdate = true;

    configureRepeat(loaded.slattedWoodMap, 3, 1, true);
    configureRepeat(loaded.slattedWoodNormal, 3, 1, false);
    configureRepeat(loaded.slattedWoodRoughness, 3, 1, false);

    loaded.contactShadowMap.colorSpace = THREE.SRGBColorSpace;
    loaded.contactShadowMap.needsUpdate = true;

    loaded.cafeInteriorMap.colorSpace = THREE.SRGBColorSpace;
    loaded.cafeInteriorMap.anisotropy = 4;
    loaded.cafeInteriorMap.needsUpdate = true;

    return loaded;
  }, [loaded]);
}

/**
 * Dynamically creates a crisp high-resolution glowing calligraphic sign texture for
 * "Mơ Màng Show" & "Mơ Màng Cafe" without requiring external font asset fetches inside WebGL.
 */
export function useStageSignTexture(textLines: string[], width = 1024, height = 384): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      // Warm soft neon halo behind lettering
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const lineCount = textLines.length;
      textLines.forEach((line, idx) => {
        const y = lineCount === 1 ? height * 0.52 : height * (0.34 + idx * 0.36);
        const fontSize = lineCount === 1 ? Math.floor(height * 0.42) : Math.floor(height * 0.33);
        ctx.font = `700 ${fontSize}px "Cormorant Garamond", Georgia, serif`;

        // Outer amber bloom halo
        ctx.shadowColor = '#FFAE38';
        ctx.shadowBlur = 32;
        ctx.fillStyle = '#FFD98E';
        ctx.fillText(line, width / 2, y);

        // Crisp bright warm-white core
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#FFF6DF';
        ctx.fillText(line, width / 2, y);
      });
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, [textLines.join('|'), width, height]);
}
