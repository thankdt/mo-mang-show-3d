import * as THREE from 'three';

/**
 * Shared global wind-time uniform updated once per frame in `PineForestAndFoliage`.
 * Drives organic mountain-breeze leaf sway across all venue botanicals at zero extra CPU cost.
 */
export const FOLIAGE_WIND_UNIFORM = { value: 0 };

export type FoliageShaderMode = 'upright' | 'hanging' | 'canopy' | 'garland';

export interface FoliageMaterialOptions {
  map?: THREE.Texture;
  color: string;
  mode: FoliageShaderMode;
  isDay: boolean;
  alphaTest?: number;
  roughness?: number;
  windStrength?: number;
  sssIntensity?: number;
  sssColor?: string;
  vertexColors?: boolean;
  doubleSide?: boolean;
}

/**
 * Creates a physically-based Three.js MeshStandardMaterial enhanced via `onBeforeCompile` with:
 * - Dual-harmonic Tam Đảo mountain breeze vertex sway (supports both regular & InstancedMesh!)
 * - Stem-to-tip / core-to-outer ambient-occlusion depth gradient (eliminates flat sticker / cardboard look!)
 * - View-dependent grazing Fresnel warm lantern/sunset backlit Subsurface Scattering (SSS)
 * - Subtle warm amber upward stage/step-LED bounce & organic botanical hue micro-variation
 * - Strictly NaN-safe GLSL (safe for Apple Silicon Metal + MipmapBlur Bloom!)
 */
export function createBotanicalShaderMaterial(opts: FoliageMaterialOptions): THREE.MeshStandardMaterial {
  const {
    map,
    color,
    mode,
    isDay,
    alphaTest = map ? 0.32 : 0,
    roughness = mode === 'garland' ? 0.88 : 0.78,
    windStrength =
      mode === 'hanging' ? 0.042 : mode === 'canopy' ? 0.052 : mode === 'garland' ? 0.012 : 0.028,
    sssIntensity = isDay ? 0.26 : 0.42,
    sssColor = isDay ? '#9EC04E' : '#9EB642',
    vertexColors = false,
  } = opts;

  // Real MeshStandardMaterial with unified DoubleSide & single customProgramCacheKey so foliage
  // receives full PMREM IBL & warm Tam Đảo concert light (never pitch-black silhouettes!) while
  // compiling only 2 shared shader programs across the entire venue!
  const mat = new THREE.MeshStandardMaterial({
    ...(map ? { map } : {}),
    color: new THREE.Color(color),
    ...(alphaTest > 0 ? { alphaTest } : {}),
    side: THREE.DoubleSide,
    roughness,
    metalness: 0.0,
    vertexColors,
  });

  const modeFlag = mode === 'hanging' ? 1.0 : mode === 'canopy' ? 2.0 : mode === 'garland' ? 3.0 : 0.0;
  const sssCol = new THREE.Color(sssColor);

  // All mode/isDay/windStrength/SSS values are passed as GLSL uniforms (identical shader source!),
  // so sharing one program cache key collapses ~25 redundant HLSL compiles down to 2 shared programs!
  mat.customProgramCacheKey = () => 'momang-botanical-pbr-v4';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = FOLIAGE_WIND_UNIFORM;
    shader.uniforms.uWindStrength = { value: windStrength };
    shader.uniforms.uFoliageMode = { value: modeFlag };
    shader.uniforms.uSssIntensity = { value: sssIntensity };
    shader.uniforms.uSssColor = { value: sssCol };
    shader.uniforms.uIsDay = { value: isDay ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
        uniform float uFoliageMode;
        varying float vLeafGrad;
        varying float vLeafWorldUp;
        varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 leafWorld = vec4(transformed, 1.0);
        vec3 leafWnorm = objectNormal;
        #ifdef USE_INSTANCING
          leafWorld = instanceMatrix * leafWorld;
          leafWnorm = mat3(instanceMatrix) * leafWnorm;
        #endif
        leafWorld = modelMatrix * leafWorld;
        vLeafWorldPos = leafWorld.xyz;
        vec3 worldN = mat3(modelMatrix) * leafWnorm;
        float worldNLen = max(length(worldN), 0.0001);
        vLeafWorldUp = worldN.y / worldNLen;

        // Weight vertex sway & depth gradient cleanly by attachment point
        float tipMask;
        if (uFoliageMode > 2.5) {
          // 3D volumetric pine garland tuft / wreath: core -> outer spiky tips
          tipMask = clamp(length(position) * 4.4, 0.0, 1.0);
        } else if (uFoliageMode > 0.5 && uFoliageMode < 1.5) {
          // Hanging balcony vine: top beam anchor (uv.y = 1) -> free hanging tips (uv.y = 0)
          tipMask = clamp(1.0 - uv.y, 0.0, 1.0);
        } else {
          // Upright fern/planter/canopy frond: stem base (uv.y = 0) -> arching outer tip (uv.y = 1)
          tipMask = clamp(uv.y, 0.0, 1.0);
        }
        vLeafGrad = tipMask;

        float phase = leafWorld.x * 0.68 + leafWorld.z * 0.58 + leafWorld.y * 0.32;
        float swayA = sin(uWindTime * 1.42 + phase);
        float swayB = cos(uWindTime * 2.28 + phase * 1.65) * 0.42;
        float flex = tipMask * tipMask * uWindStrength;
        transformed.x += (swayA + swayB) * flex;
        transformed.z += (swayA * 0.65 - swayB * 0.85) * flex;
        transformed.y += sin(uWindTime * 1.85 + phase * 1.2) * flex * 0.22;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uFoliageMode;
        uniform float uSssIntensity;
        uniform vec3 uSssColor;
        uniform float uIsDay;
        varying float vLeafGrad;
        varying float vLeafWorldUp;
        varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Natural world-space botanical hue variation + velvety core AO (rich alpine emerald, never flat or black mud!)
        float hueWave = 0.5 + 0.5 * sin(vLeafWorldPos.x * 0.84 + vLeafWorldPos.z * 0.96 + vLeafWorldPos.y * 0.52);
        float microVar = 0.5 + 0.5 * sin(vLeafWorldPos.x * 9.5 + vLeafWorldPos.z * 11.2 + vLeafWorldPos.y * 8.4);
        vec3 deepShadowTint = vec3(0.56, 0.70, 0.54);
        vec3 oliveTipTint = mix(vec3(0.92, 1.04, 0.80), vec3(1.06, 1.00, 0.74), hueWave);
        float gradSmooth = smoothstep(0.06, 0.92, vLeafGrad);
        float aoCurve = mix(0.52, 1.12, gradSmooth);
        float needleMicro = uFoliageMode > 2.5 ? mix(0.82, 1.16, microVar) : mix(0.94, 1.06, microVar);
        diffuseColor.rgb *= mix(deepShadowTint, oliveTipTint, gradSmooth) * aoCurve * needleMicro;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // View-dependent grazing Fresnel rim translucency + warm fairy/step-LED leaf scatter (ZERO flat plastic glow!)
        vec3 leafViewDir = normalize(vViewPosition);
        vec3 leafNorm = normalize(normal);
        float rimNdotV = clamp(1.0 - abs(dot(leafNorm, leafViewDir)), 0.0, 1.0);
        float rimWrap = pow(max(rimNdotV, 0.0001), 2.15);
        float tipScatter = smoothstep(0.22, 0.96, vLeafGrad);
        float topCatch = smoothstep(-0.35, 0.85, vLeafWorldUp) * 0.52 + 0.48;
        // Soft warm upward glow catching the underside of fern tips near warm step & bar LEDs in evening/sunset
        float warmUnderCatch = smoothstep(0.4, -0.65, vLeafWorldUp) * (1.0 - uIsDay) * 0.24 * tipScatter;
        float sssWeight = (rimWrap * 0.76 + tipScatter * 0.24) * tipScatter * topCatch * uSssIntensity;
        vec3 scatterTint = mix(uSssColor, vec3(1.0, 0.78, 0.36), 0.48 * (1.0 - uIsDay));
        vec3 underBounce = vec3(0.88, 0.64, 0.26) * warmUnderCatch;
        totalEmissiveRadiance += diffuseColor.rgb * (scatterTint * sssWeight * 1.25 + underBounce);`
      );
  };

  return mat;
}

/**
 * Singleton procedural 512×512 RGBA ornamental fern & lush alpine garden foliage texture.
 * Strictly 100% transparent around top/side margins (ZERO square cardboard corners!) with
 * gracefully arching serrated Boston fern fronds, subtle midrib veins & deep-to-olive foliage tones.
 */
let cachedPottedFernTex: THREE.CanvasTexture | null = null;

export function getPottedFernTexture(): THREE.CanvasTexture {
  if (cachedPottedFernTex) return cachedPottedFernTex;

  // 256x256 draws 4x faster on CPU and uploads 4x faster to GPU while staying crisp on potted ferns!
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.scale(0.5, 0.5);

  let seed = 42819;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  };

  // Draw 19 arching pinnate alpine fern fronds radiating from the bottom-center crown (256, 492)
  // Keeping generous transparent margin (>= 34px) around top & sides so blades NEVER hit texture edges!
  const frondCount = 19;
  const drawSize = 512;
  for (let i = 0; i < frondCount; i++) {
    const frac = i / (frondCount - 1); // 0..1 left to right
    const spread = (frac - 0.5) * 2.0; // -1..1
    const absS = Math.abs(spread);

    const startX = 256 + spread * 44 + (rnd() - 0.5) * 16;
    const startY = 496 - rnd() * 16;
    const reach = 325 + (1 - absS * 0.45) * 115 + (rnd() - 0.5) * 28;
    const ang = -Math.PI * 0.5 + spread * 1.08 + (rnd() - 0.5) * 0.1;

    // Arch outward & droop gracefully at the outer tip
    const tipX = Math.max(46, Math.min(drawSize - 46, startX + Math.cos(ang) * reach * 0.92));
    const tipY = Math.max(46, Math.min(drawSize - 64, startY + Math.sin(ang) * reach * 0.84 + absS * absS * 72));
    const ctrlX = (startX + tipX) * 0.5 + spread * 24;
    const ctrlY = (startY + tipY) * 0.5 - 64 * (1 - absS * 0.3);

    const depthShade = 0.72 + (i % 3) * 0.14 + rnd() * 0.12;
    const baseR = Math.round((46 + rnd() * 26) * depthShade);
    const baseG = Math.round((112 + rnd() * 54) * depthShade);
    const baseB = Math.round((40 + rnd() * 22) * depthShade);

    // Central rachis stem
    ctx.strokeStyle = `rgba(${Math.round(baseR * 0.76)}, ${Math.round(baseG * 0.82)}, ${Math.round(baseB * 0.7)}, 0.95)`;
    ctx.lineWidth = 3.2 - absS * 0.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    // Paired feathery fern pinnae leaflets tapering smoothly toward the tip
    const pairs = 11 + Math.floor(rnd() * 4);
    for (let k = 1; k <= pairs; k++) {
      const t = k / (pairs + 0.6);
      const omt = 1 - t;
      const px = omt * omt * startX + 2 * omt * t * ctrlX + t * t * tipX;
      const py = omt * omt * startY + 2 * omt * t * ctrlY + t * t * tipY;
      // Tangent vector of quadratic curve
      const tx = 2 * omt * (ctrlX - startX) + 2 * t * (tipX - ctrlX);
      const ty = 2 * omt * (ctrlY - startY) + 2 * t * (tipY - ctrlY);
      const tangentAng = Math.atan2(ty, tx);

      // Taper envelope: narrow at stem base, lush in middle, delicate point at tip
      const env = Math.sin(Math.pow(t, 0.78) * Math.PI);
      const leafletLen = (24 + rnd() * 14) * (0.28 + env * 0.95);
      const leafletWid = (6.8 + rnd() * 3.0) * (0.35 + env * 0.72);

      // Slight warm-olive brightening toward frond tips
      const tipBoost = 1 + t * 0.24;
      const lr = Math.min(205, Math.round(baseR * tipBoost + t * 18));
      const lg = Math.min(230, Math.round(baseG * tipBoost + t * 14));
      const lb = Math.min(155, Math.round(baseB * tipBoost));

      for (const side of [-1, 1]) {
        const lAng = tangentAng + side * (0.72 - t * 0.22 + (rnd() - 0.5) * 0.14);
        const cx = px + Math.cos(lAng) * leafletLen * 0.52;
        const cy = py + Math.sin(lAng) * leafletLen * 0.52;

        ctx.fillStyle = `rgba(${lr}, ${lg}, ${lb}, 0.96)`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, leafletLen * 0.56, leafletWid * 0.5, lAng, 0, Math.PI * 2);
        ctx.fill();

        // Delicate pale mid-vein highlight on larger pinnae
        if (leafletLen > 18) {
          ctx.strokeStyle = `rgba(${Math.min(235, lr + 28)}, ${Math.min(245, lg + 24)}, ${Math.min(175, lb + 14)}, 0.42)`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(lAng) * leafletLen * 0.78, py + Math.sin(lAng) * leafletLen * 0.78);
          ctx.stroke();
        }
      }
    }
  }

  // Lush overlapping heart-shaped base leaves hiding pot rims naturally (still strictly inside margins!)
  for (let i = 0; i < 20; i++) {
    const cx = 138 + rnd() * 236;
    const cy = 378 + rnd() * 102;
    const rx = 20 + rnd() * 20;
    const ry = 12 + rnd() * 14;
    const ang = (rnd() - 0.5) * 1.5;
    const g = Math.round(76 + rnd() * 48);
    ctx.fillStyle = `rgba(${Math.round(g * 0.44)}, ${g}, ${Math.round(g * 0.36)}, 0.94)`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedPottedFernTex = tex;
  return tex;
}

/**
 * Builds a single gracefully arched & cupped 3D botanical frond blade (`2×4` segments)
 * anchored cleanly at its bottom stem (y = 0) with smooth outward spherical normals.
 * Ideal for instanced ceramic pot herbs, column garlands, and spiraling cypress/Christmas boughs.
 */
export function createCurvedFrondBladeGeometry(width = 0.62, height = 0.52, archDepth = 0.14): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height, 2, 4);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const tmpN = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const t = (py + height * 0.5) / height; // 0 = base, 1 = tip
    const edgeU = px / (width * 0.5);

    // Arch smoothly outward along +Z and cup slightly inward across blade width
    const zCurve = Math.sin(t * Math.PI * 0.85) * archDepth * 0.65 + t * t * archDepth;
    const cupZ = -(edgeU * edgeU) * width * 0.065 * (0.35 + t * 0.65);
    const yOut = py + height * 0.5 - t * t * height * 0.14;

    pos.setXYZ(i, px, yOut, zCurve + cupZ);
    tmpN.set(px * 0.85, 0.72 + t * 0.45, 0.58 + (zCurve + cupZ) * 1.4).normalize();
    norm.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
  }
  return g;
}

/**
 * Builds a gracefully arched 3-blade 3D botanical fern/foliage cluster geometry with
 * spherical outward-tilted vertex normals (eliminating flat rectangular billboard creases!).
 */
export function createBotanicalSprayGeometry(width = 0.78, height = 0.56): THREE.BufferGeometry {
  const blades = [0, Math.PI / 3, (Math.PI * 2) / 3];
  const segX = 2;
  const segY = 4;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  for (let b = 0; b < blades.length; b++) {
    const ry = blades[b];
    const g = new THREE.PlaneGeometry(width, height, segX, segY);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const tmpN = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const t = (py + height * 0.5) / height; // 0 = stem base, 1 = outer tip
      const edgeU = px / (width * 0.5); // -1..1 across leaf blade

      // Graceful outward arch + natural organic leaf cup along each frond
      const archZ = Math.sin(t * Math.PI) * 0.12 + t * t * (b % 2 === 0 ? 0.14 : -0.14);
      const cupZ = -(edgeU * edgeU) * 0.045 * (0.4 + t * 0.6);
      const dropY = -t * t * 0.08 + height * 0.46;

      pos.setXYZ(i, px, py + dropY, archZ + cupZ);

      // Smooth upward-outward spherical botanical normal for velvety 3D shading across intersecting blades
      tmpN.set(px * 0.9, 0.75 + t * 0.55, (archZ + cupZ) * 2.2 + 0.35).normalize();
      norm.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
    }

    g.rotateX(b % 2 === 0 ? 0.14 : -0.14);
    g.rotateY(ry);

    positions.push(...(g.attributes.position.array as Float32Array));
    normals.push(...(g.attributes.normal.array as Float32Array));
    uvs.push(...(g.attributes.uv.array as Float32Array));
    indices.push(...Array.from(g.index!.array).map((idx) => idx + vOffset));
    vOffset += g.attributes.position.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Builds a lush 6-frond radial 3D potted fern rosette geometry (2 tiered rings of outward-arching
 * cupped fronds + central crown) so potted ferns beside the Bar, staircases & seating rows look
 * full, soft, and genuinely 3D even in close-up 1-meter walkthrough view!
 */
export function createPottedFernClusterGeometry(width = 0.56, height = 0.48): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  // Outer spilling ring (5 wide gracefully drooping fronds) + inner rising crown (3 upright fronds)
  const specs = [
    ...Array.from({ length: 5 }, (_, i) => ({
      ry: (i / 5) * Math.PI * 2 + 0.15,
      tiltX: 0.46 + (i % 2) * 0.1,
      w: width * (0.96 + (i % 2) * 0.08),
      h: height * (0.94 + (i % 3) * 0.06),
      arch: 0.16,
      rOff: 0.055,
      yOff: -0.02,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      ry: (i / 3) * Math.PI * 2 + 0.58,
      tiltX: 0.16,
      w: width * 0.82,
      h: height * 1.06,
      arch: 0.11,
      rOff: 0.02,
      yOff: 0.02,
    })),
  ];

  for (const sp of specs) {
    const g = createCurvedFrondBladeGeometry(sp.w, sp.h, sp.arch);
    g.rotateX(sp.tiltX);
    g.translate(0, sp.yOff, sp.rOff);
    g.rotateY(sp.ry);

    positions.push(...(g.attributes.position.array as Float32Array));
    normals.push(...(g.attributes.normal.array as Float32Array));
    uvs.push(...(g.attributes.uv.array as Float32Array));
    indices.push(...Array.from(g.index!.array).map((idx) => idx + vOffset));
    vOffset += g.attributes.position.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Builds an organically ruffled, 3D bowed hanging vine curtain geometry (`4×5` segments)
 * with outward-wrapped spherical normals so hanging ivy along seating balconies catches warm
 * lights with volumetric depth instead of looking like flat vertical paper sheets!
 */
export function createHangingVineGeometry(width = 1.0, height = 1.0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height, 4, 5);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const tmpN = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = px / (width * 0.5); // -1..1 across panel
    const hangT = clamp01((height * 0.5 - py) / height); // 0 at top beam, 1 at free hanging tip

    // Gentle organic curtain waves + soft outward belly at top transitioning to free swaying tips
    const ruffleZ = Math.sin(u * Math.PI * 1.5) * 0.09 * (0.25 + hangT * 0.75);
    const bellyZ = Math.sin(hangT * Math.PI * 0.85) * 0.085;
    const zVal = ruffleZ + bellyZ;

    pos.setXYZ(i, px, py, zVal);
    tmpN.set(Math.cos(u * Math.PI * 1.5) * 0.35 + u * 0.18, 0.35 - hangT * 0.25, 0.88).normalize();
    norm.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
  }
  return g;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
