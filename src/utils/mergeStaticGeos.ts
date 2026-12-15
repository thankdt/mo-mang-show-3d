import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Safely merges an array of static BufferGeometries into a single GPU draw-call BufferGeometry:
 * - Normalizes attributes (`position`, `normal`, `uv`) and index format so heterogeneous
 *   primitives (Box, Cylinder, Sphere, Torus, Tube, Extrude) never fail to merge.
 * - Optionally disposes the input geometries immediately after merging to keep heap/VRAM clean.
 */
export function mergeStaticGeos(
  geos: THREE.BufferGeometry[],
  disposeInputs = true
): THREE.BufferGeometry {
  if (geos.length === 0) return new THREE.BufferGeometry();

  const normalized = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    const count = g.attributes.position.count;
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Keep strictly position, normal, uv so mergeGeometries never hits an attribute-set mismatch
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    return g;
  });

  const merged = mergeGeometries(normalized, false) ?? new THREE.BufferGeometry();
  normalized.forEach((g) => g.dispose());
  if (disposeInputs) {
    geos.forEach((g) => g.dispose());
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Transforms a freshly constructed geometry by position, Euler rotation, and optional scale in-place.
 */
export function placeGeo(
  geo: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number] | number
): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3(pos?.[0] ?? 0, pos?.[1] ?? 0, pos?.[2] ?? 0);
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0)
  );
  const s =
    typeof scale === 'number'
      ? new THREE.Vector3(scale, scale, scale)
      : new THREE.Vector3(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
  m.compose(p, q, s);
  geo.applyMatrix4(m);
  return geo;
}
