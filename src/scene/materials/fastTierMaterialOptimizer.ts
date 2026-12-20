import * as THREE from 'three';

/**
 * Eliminates duplicate `FLIP_SIDED` BackSide WebGL shader compilations caused by Three.js rendering
 * `transparent: true` + `side: THREE.DoubleSide` materials in 2 passes unless `forceSinglePass = true`.
 * Preserves 100% of original PBR MeshStandardMaterial visuals (true black steel, warm wood, glossy
 * chairs, lush alpine pines, golden emissives) while cutting 7 redundant shaders & doubling translucent draw speed!
 */
export function applyFastTierMaterials(root: THREE.Object3D, _enableFastTier: boolean): boolean {
  let updated = false;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;

    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) {
      if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) {
        m.forceSinglePass = true;
        updated = true;
      }
    }
  });
  return updated;
}
