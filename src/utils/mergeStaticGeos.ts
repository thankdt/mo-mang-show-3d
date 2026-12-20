import * as THREE from 'three';

// Shared scratch math objects -> ZERO heap allocations across ~3,000 placeGeo() calls at boot!
const _m4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

/**
 * High-speed, low-GC single-pass static BufferGeometry merger:
 * - Pre-computes exact vertex count and writes `position`, `normal`, `uv` directly into
 *   three pre-sized Float32Arrays (eliminating thousands of temporary `clone()`/`toNonIndexed()`
 *   BufferGeometries and slashing startup GC pauses!).
 * - Optionally disposes input geometries right after copying to keep heap/VRAM clean.
 */
export function mergeStaticGeos(
  geos: THREE.BufferGeometry[],
  disposeInputs = true
): THREE.BufferGeometry {
  if (geos.length === 0) return new THREE.BufferGeometry();

  // Pass 1: ensure normals exist & compute exact total non-indexed vertex count
  let totalVerts = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const posAttr = g.attributes.position;
    if (!posAttr) continue;
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    totalVerts += g.index ? g.index.count : posAttr.count;
  }

  if (totalVerts === 0) {
    if (disposeInputs) {
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
    }
    return new THREE.BufferGeometry();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  // Pass 2: fast flat copy (expanding indexed geometries directly into the output buffers)
  let vOff = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const posAttr = g.attributes.position;
    if (!posAttr) continue;
    const normAttr = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    const idx = g.index;

    if (idx) {
      const idxArr = idx.array;
      const idxLen = idx.count;
      const posArr = posAttr.array;
      const normArr = normAttr ? normAttr.array : null;
      const uvArr = uvAttr ? uvAttr.array : null;
      for (let k = 0; k < idxLen; k++) {
        const vi = idxArr[k];
        const dst3 = (vOff + k) * 3;
        const src3 = vi * 3;
        positions[dst3] = posArr[src3];
        positions[dst3 + 1] = posArr[src3 + 1];
        positions[dst3 + 2] = posArr[src3 + 2];
        if (normArr) {
          normals[dst3] = normArr[src3];
          normals[dst3 + 1] = normArr[src3 + 1];
          normals[dst3 + 2] = normArr[src3 + 2];
        }
        if (uvArr) {
          const dst2 = (vOff + k) * 2;
          const src2 = vi * 2;
          uvs[dst2] = uvArr[src2];
          uvs[dst2 + 1] = uvArr[src2 + 1];
        }
      }
      vOff += idxLen;
    } else {
      const count = posAttr.count;
      positions.set(posAttr.array as Float32Array, vOff * 3);
      if (normAttr) {
        normals.set(normAttr.array as Float32Array, vOff * 3);
      }
      if (uvAttr) {
        uvs.set(uvAttr.array as Float32Array, vOff * 2);
      }
      vOff += count;
    }

    if (disposeInputs) {
      g.dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Transforms a freshly constructed geometry by position, Euler rotation, and optional scale in-place
 * using shared scratch matrices (ZERO per-call allocations).
 */
export function placeGeo(
  geo: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number] | number
): THREE.BufferGeometry {
  _pos.set(pos?.[0] ?? 0, pos?.[1] ?? 0, pos?.[2] ?? 0);
  _euler.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0);
  _quat.setFromEuler(_euler);
  if (typeof scale === 'number') {
    _scale.set(scale, scale, scale);
  } else {
    _scale.set(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
  }
  _m4.compose(_pos, _quat, _scale);
  geo.applyMatrix4(_m4);
  return geo;
}
