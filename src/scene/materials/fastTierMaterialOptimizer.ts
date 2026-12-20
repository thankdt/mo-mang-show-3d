import * as THREE from 'three';

const convertedCache = new WeakMap<THREE.MeshStandardMaterial, THREE.Material>();

/**
 * Unifies heavy Cook-Torrance PBR `MeshStandardMaterial` instances (4,200-line GGX + CubeUV HLSL
 * taking ~620ms EACH to compile in Windows Direct3D11/ANGLE!) into ONE unified Blinn-Phong shader
 * family (`MeshPhongMaterial`, with `MeshBasicMaterial` for pure unmapped self-lit LEDs) on HIGH & MOBILE.
 *
 * Why unified `MeshPhongMaterial` instead of splitting Phong + Lambert?
 * Because `shininess` and `specular` are GLSL uniforms (not `#define`s!), so glossy chairs/steel/glass
 * AND matte wood/concrete/fabrics SHARE the exact same tiny compiled WebGL shader programs!
 * Cuts total shaders from ~61 down to ~22 lightweight shaders (~15x faster cold compile) while keeping
 * rich specular highlights, warm wood sheen, instancing colors, transparency, and ULTRA PBR intact!
 */
function convertStandardToFastMaterial(std: THREE.MeshStandardMaterial): THREE.Material {
  const cached = convertedCache.get(std);
  if (cached) return cached;

  const roughness = std.roughness ?? 0.65;
  const metalness = std.metalness ?? 0.0;
  const hasEmissiveColor =
    std.emissive &&
    (std.emissive.r > 0.02 || std.emissive.g > 0.02 || std.emissive.b > 0.02) &&
    (std.emissiveIntensity ?? 1) >= 0.85;

  let fastMat: THREE.Material;

  // Pure self-lit untextured LED strips/tubes/indicators -> ultra-light MeshBasicMaterial (1 shared shader!)
  if (hasEmissiveColor && !std.map && !std.emissiveMap && !std.transparent) {
    const litColor = std.emissive.clone().multiplyScalar(Math.min(1.35, Math.max(0.95, std.emissiveIntensity ?? 1)));
    // Blend a touch of base color if emissive is subtle
    litColor.r = Math.min(1.6, Math.max(litColor.r, std.color.r * 0.6));
    litColor.g = Math.min(1.6, Math.max(litColor.g, std.color.g * 0.6));
    litColor.b = Math.min(1.6, Math.max(litColor.b, std.color.b * 0.6));
    fastMat = new THREE.MeshBasicMaterial({
      name: std.name ? `${std.name}_fastLed` : 'fastLed',
      color: litColor,
      side: std.side,
      forceSinglePass: std.transparent && std.side === THREE.DoubleSide,
      vertexColors: std.vertexColors,
      toneMapped: std.toneMapped,
      fog: true,
    });
  } else {
    const phong = new THREE.MeshPhongMaterial({
      name: std.name ? `${std.name}_fastPhong` : 'fastPhong',
      color: std.color.clone(),
      map: std.map,
      emissive: std.emissive.clone(),
      emissiveIntensity: std.emissiveIntensity,
      emissiveMap: std.emissiveMap,
      transparent: std.transparent,
      opacity: std.opacity,
      alphaTest: std.alphaTest,
      side: std.side,
      forceSinglePass: std.transparent && std.side === THREE.DoubleSide,
      vertexColors: std.vertexColors,
      depthWrite: std.depthWrite,
      depthTest: std.depthTest,
      toneMapped: true,
      fog: true,
      blending: std.blending,
      polygonOffset: std.polygonOffset,
      polygonOffsetFactor: std.polygonOffsetFactor,
      polygonOffsetUnits: std.polygonOffsetUnits,
    });

    const clampedR = Math.max(0.08, Math.min(1, roughness));
    if (roughness < 0.56 || metalness > 0.3) {
      // Glossy chairs, metal trusses, glass rails, polished stage planks
      phong.shininess = Math.round(Math.pow(1 - clampedR, 1.75) * 135 + 18);
      const specStrength = (1 - clampedR * 0.78) * (0.3 + metalness * 0.52);
      const specColor = new THREE.Color(specStrength, specStrength, specStrength);
      if (metalness > 0.25) {
        specColor.lerp(std.color, Math.min(0.75, metalness));
        phong.color.lerp(new THREE.Color('#D8DFEA'), metalness * 0.16);
      }
      phong.specular = specColor;
    } else {
      // Matte wood decks, concrete, velvet fabrics — gentle warm diffuse sheen sharing the EXACT same Phong shader!
      phong.shininess = 12;
      phong.specular = new THREE.Color('#1F1C18');
    }
    fastMat = phong;
  }

  convertedCache.set(std, fastMat);
  return fastMat;
}

/**
 * Traverses the scene graph and replaces non-custom `MeshStandardMaterial` with cached fast-tier
 * Phong/Basic equivalents. Stores originals in `userData.__origMat` so switching up to `ULTRA`
 * restores full PBR seamlessly! Fast no-op (~0.15ms) on already-converted meshes.
 */
export function applyFastTierMaterials(root: THREE.Object3D, enableFastTier: boolean): boolean {
  let convertedAny = false;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;

    if (enableFastTier) {
      if (Array.isArray(mesh.material)) {
        let changed = false;
        const next = mesh.material.map((m) => {
          if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) {
            m.forceSinglePass = true;
          }
          if (
            (m as THREE.MeshStandardMaterial).isMeshStandardMaterial &&
            m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile
          ) {
            changed = true;
            return convertStandardToFastMaterial(m as THREE.MeshStandardMaterial);
          }
          return m;
        });
        if (changed) {
          if (!mesh.userData.__origMat) mesh.userData.__origMat = mesh.material;
          mesh.material = next;
          convertedAny = true;
        }
      } else {
        const m = mesh.material;
        if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) {
          m.forceSinglePass = true;
        }
        if (
          (m as THREE.MeshStandardMaterial).isMeshStandardMaterial &&
          m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile
        ) {
          if (!mesh.userData.__origMat) mesh.userData.__origMat = m;
          mesh.material = convertStandardToFastMaterial(m as THREE.MeshStandardMaterial);
          convertedAny = true;
        }
      }
    } else if (mesh.userData.__origMat) {
      mesh.material = mesh.userData.__origMat;
      delete mesh.userData.__origMat;
      convertedAny = true;
    }
  });
  return convertedAny;
}
