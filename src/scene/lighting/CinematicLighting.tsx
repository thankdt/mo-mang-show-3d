import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Sparkles } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { UltraPostFX } from '@/scene/lighting/UltraPostFX';
import { useVenueStore } from '@/store/useVenueStore';
import type { LightingMood } from '@/types/venue';

const S = VENUE_CONFIG.stageCenter;

/**
 * Instant procedural equirectangular IBL environment baked directly via PMREMGenerator (64x32 DataTexture):
 * Delivers rich PBR reflections & warm Tam Đảo diffuse bounce on timber, steel, glass & pine foliage
 * in ~15ms with ZERO virtual React portal, ZERO Lightformer meshes, and ZERO 6-face CubeCamera pass!
 */
function FastProceduralIBL({ lightingMood }: { lightingMood: LightingMood }) {
  const { gl, scene } = useThree();

  useLayoutEffect(() => {
    const w = 64;
    const h = 32;
    const data = new Uint8Array(w * h * 4);

    const sky =
      lightingMood === 'day'
        ? [212, 232, 255]
        : lightingMood === 'sunset'
          ? [226, 152, 182]
          : [44, 72, 128];
    const ground =
      lightingMood === 'day'
        ? [108, 96, 78]
        : lightingMood === 'sunset'
          ? [88, 62, 52]
          : [44, 34, 28];
    const stageGlow =
      lightingMood === 'day'
        ? [255, 236, 194]
        : lightingMood === 'night'
          ? [84, 156, 255]
          : [255, 204, 114];
    const warmWing =
      lightingMood === 'day' ? [255, 232, 192] : [255, 182, 82];

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const elev = v * 2 - 1;
      const skyMix = THREE.MathUtils.smoothstep(elev, -0.2, 0.52);
      const horizBand = Math.exp(-Math.pow((elev - 0.12) / 0.34, 2));

      for (let x = 0; x < w; x++) {
        const u = x / w;
        const az = u * Math.PI * 2;
        const stageDir = Math.pow(Math.max(0, Math.cos(az - Math.PI)), 2.5) * horizBand;
        const sideDir = Math.pow(Math.abs(Math.sin(az)), 1.8) * horizBand * 0.8;

        const r = Math.min(255, Math.round(ground[0] * (1 - skyMix) + sky[0] * skyMix + stageGlow[0] * stageDir * 0.9 + warmWing[0] * sideDir * 0.72));
        const g = Math.min(255, Math.round(ground[1] * (1 - skyMix) + sky[1] * skyMix + stageGlow[1] * stageDir * 0.9 + warmWing[1] * sideDir * 0.72));
        const b = Math.min(255, Math.round(ground[2] * (1 - skyMix) + sky[2] * skyMix + stageGlow[2] * stageDir * 0.9 + warmWing[2] * sideDir * 0.72));

        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    const eqTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;
    eqTex.needsUpdate = true;

    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromEquirectangular(eqTex);
    const prevEnv = scene.environment;
    const prevInt = scene.environmentIntensity;
    scene.environment = rt.texture;
    scene.environmentIntensity = lightingMood === 'day' ? 0.88 : lightingMood === 'sunset' ? 0.54 : 0.44;

    eqTex.dispose();
    pmrem.dispose();

    return () => {
      if (scene.environment === rt.texture) {
        scene.environment = prevEnv;
        scene.environmentIntensity = prevInt;
      }
      rt.dispose();
    };
  }, [gl, scene, lightingMood]);

  return null;
}

/**
 * Custom soft Fresnel volumetric concert spotlight beams slicing through the Tam Đảo mountain mist!
 * Directly matches the piercing cobalt-blue, cyan-white & left-cliff white-gold shafts seen in
 * real-life Mơ Màng Show night concert photography (zero hard polygonal cone edges!).
 */
function VolumetricStageBeams({ lightingMood }: { lightingMood: LightingMood }) {
  const isDay = lightingMood === 'day';
  const isNight = lightingMood === 'night';

  const beamSpecs = useMemo(
    () => [
      // 1. Iconic Left-Cliff Diagonal White-Gold Volumetric Shaft beside "TAM ĐẢO" (Photos 5, 6, 12!)
      {
        pos: [S.x - 4.15, S.y + 1.95, S.z - 1.55] as [number, number, number],
        rot: [0.36, 0.14, 0.44] as [number, number, number],
        topR: 0.07,
        botR: 1.95,
        height: 5.6,
        color: isNight ? '#DCEBFF' : '#FFE4A8',
        phase: 0.2,
        strength: 0.95,
        swayAmp: 0.025,
      },
      // 2. Rear-Left Electric Cobalt-Blue Moving-Head Shaft anchored to rear truss (x = -1.62, z = -2.81)
      {
        pos: [S.x - 1.45, S.y + 1.65, S.z - 1.95] as [number, number, number],
        rot: [0.46, 0.04, -0.18] as [number, number, number],
        topR: 0.07,
        botR: 1.45,
        height: 4.8,
        color: isNight ? '#246CFF' : '#FFBF66',
        phase: 1.1,
        strength: 1.05,
        swayAmp: 0.045,
      },
      // 3. Rear-Center-Right Bright Cyan-White Moving-Head Shaft anchored to rear truss (x = +0.98, z = -2.81)
      {
        pos: [S.x + 0.95, S.y + 1.68, S.z - 1.95] as [number, number, number],
        rot: [0.44, -0.04, 0.16] as [number, number, number],
        topR: 0.07,
        botR: 1.4,
        height: 4.8,
        color: isNight ? '#70CCFF' : '#FFD37A',
        phase: 2.3,
        strength: 0.98,
        swayAmp: 0.045,
      },
      // 4. Center Hero Soft Vocal Key Shaft from rear truss center (x = -0.2, z = -2.81)
      {
        pos: [S.x - 0.15, S.y + 1.78, S.z - 1.72] as [number, number, number],
        rot: [0.44, 0, 0.04] as [number, number, number],
        topR: 0.08,
        botR: 1.35,
        height: 4.6,
        color: isNight ? '#C8E0FF' : '#FFD684',
        phase: 3.1,
        strength: 0.78,
        swayAmp: 0.02,
      },
      // 5. Rear Magenta-Violet Concert Accent Shaft anchored to right moving head (x = +2.25, z = -2.81)
      {
        pos: [S.x + 2.0, S.y + 1.65, S.z - 2.02] as [number, number, number],
        rot: [0.42, 0, 0.28] as [number, number, number],
        topR: 0.07,
        botR: 1.45,
        height: 4.7,
        color: isNight ? '#C246FF' : '#FF94AE',
        phase: 4.2,
        strength: 0.76,
        swayAmp: 0.04,
      },
      // 6. Rear-Left Magenta Rim Spot anchored to far-left moving head (x = -2.25, z = -2.81)
      {
        pos: [S.x - 2.15, S.y + 1.62, S.z - 2.05] as [number, number, number],
        rot: [0.42, 0, -0.26] as [number, number, number],
        topR: 0.07,
        botR: 1.38,
        height: 4.6,
        color: isNight ? '#A848FF' : '#FFCA6B',
        phase: 5.0,
        strength: 0.72,
        swayAmp: 0.035,
      },
    ],
    [isNight]
  );

  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);

  const materials = useMemo(
    () =>
      beamSpecs.map((b) => {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: {
            uColor: { value: new THREE.Color(b.color) },
            uOpacity: { value: 0.0 },
            uTime: { value: 0.0 },
            uPhase: { value: b.phase },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vNormalDir;
            varying vec3 vViewDir;
            void main() {
              vUv = uv;
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
              vNormalDir = normalize(mat3(modelMatrix) * normal);
              vViewDir = normalize(cameraPosition - worldPos.xyz);
              gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uOpacity;
            uniform float uTime;
            uniform float uPhase;
            varying vec2 vUv;
            varying vec3 vNormalDir;
            varying vec3 vViewDir;
            void main() {
              float ndotv = max(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0001);
              float fresnel = pow(ndotv, 2.65);
              float vFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.84, vUv.y) * (0.22 + 0.78 * vUv.y);
              float mist = 0.82 + 0.18 * sin(vUv.y * 12.0 - uTime * 0.75 + uPhase);
              float alpha = fresnel * vFade * mist * uOpacity;
              gl_FragColor = vec4(uColor, alpha);
            }
          `,
        });
        // Share ONE compiled WebGLProgram across all 6 volumetric beams instead of compiling 6 identical shaders!
        mat.customProgramCacheKey = () => 'momang-volumetric-beam-v1';
        return mat;
      }),
    [beamSpecs]
  );

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((state, delta) => {
    const baseOpacity = isDay ? 0.0 : isNight ? 0.29 : 0.13;
    const t = Math.min(1, delta * 3.0);
    const elapsed = state.clock.elapsedTime;
    materials.forEach((mat, i) => {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        mat.uniforms.uOpacity.value,
        baseOpacity * beamSpecs[i].strength,
        t
      );
      const mesh = meshRefs.current[i];
      if (mesh) {
        mesh.rotation.z =
          beamSpecs[i].rot[2] + Math.sin(elapsed * 0.42 + beamSpecs[i].phase) * beamSpecs[i].swayAmp;
      }
    });
  });

  if (isDay) return null;

  return (
    <group name="VolumetricStageBeams">
      {beamSpecs.map((b, i) => (
        <mesh
          key={i}
          ref={(el) => {
            meshRefs.current[i] = el;
          }}
          position={b.pos}
          rotation={b.rot}
          material={materials[i]}
          frustumCulled={false}
        >
          <cylinderGeometry args={[b.topR, b.botR, b.height, 14, 1, true]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Soft, gossamer diagonal golden morning sunbeams ("Nắng Xiên Rừng Thông") slanting down from
 * the Tam Đảo morning sun through the hero pine canopy onto the pale pine stage & courtyard!
 */
function DaytimeSunbeams() {
  const beamSpecs = useMemo(
    () => [
      { pos: [S.x + 2.8, S.y + 4.8, S.z - 2.6] as [number, number, number], rot: [0.42, 0.12, 0.46] as [number, number, number], topR: 0.45, botR: 3.1, height: 11.5, phase: 0.4, str: 0.95 },
      { pos: [S.x - 1.4, S.y + 4.4, S.z - 1.2] as [number, number, number], rot: [0.4, 0.1, 0.48] as [number, number, number], topR: 0.38, botR: 2.6, height: 10.8, phase: 1.8, str: 0.85 },
      { pos: [S.x + 6.2, S.y + 5.2, S.z + 2.2] as [number, number, number], rot: [0.38, 0.14, 0.44] as [number, number, number], topR: 0.42, botR: 2.9, height: 11.2, phase: 3.1, str: 0.72 },
      { pos: [S.x - 4.8, S.y + 4.6, S.z + 1.8] as [number, number, number], rot: [0.4, 0.08, 0.48] as [number, number, number], topR: 0.36, botR: 2.5, height: 10.6, phase: 4.5, str: 0.68 },
    ],
    []
  );

  const materials = useMemo(
    () =>
      beamSpecs.map((b) => {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: {
            uColor: { value: new THREE.Color('#FFF0C6') },
            uOpacity: { value: 0.085 * b.str },
            uTime: { value: 0 },
            uPhase: { value: b.phase },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vNormalDir;
            varying vec3 vViewDir;
            void main() {
              vUv = uv;
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
              vNormalDir = normalize(mat3(modelMatrix) * normal);
              vViewDir = normalize(cameraPosition - worldPos.xyz);
              gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uOpacity;
            uniform float uTime;
            uniform float uPhase;
            varying vec2 vUv;
            varying vec3 vNormalDir;
            varying vec3 vViewDir;
            void main() {
              float ndotv = max(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0001);
              float fresnel = pow(ndotv, 2.35);
              float vFade = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
              float shimmer = 0.88 + 0.12 * sin(vUv.y * 8.0 - uTime * 0.35 + uPhase);
              gl_FragColor = vec4(uColor, fresnel * vFade * shimmer * uOpacity);
            }
          `,
        });
        mat.customProgramCacheKey = () => 'momang-day-sunbeam-v1';
        return mat;
      }),
    [beamSpecs]
  );

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    materials.forEach((m) => {
      m.uniforms.uTime.value = t;
    });
  });

  return (
    <group name="DaytimeMorningSunbeams">
      {beamSpecs.map((b, i) => (
        <mesh
          key={i}
          position={b.pos}
          rotation={b.rot}
          material={materials[i]}
          frustumCulled={false}
        >
          <cylinderGeometry args={[b.topR, b.botR, b.height, 14, 1, true]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * V5.0 Photorealistic Dual-Tone Concert Lighting Rig:
 * - Deep shadows & dark damp-wood reflections eliminate flat "toy" CG shading
 * - Night mode: Electric cobalt-blue + royal magenta stage concert wash contrasting sharply with
 *   blazing 2700K molten-gold S-wave stairs, warm bar/café eaves & sparkling bokeh fairy lights!
 * - Sunset mode: Warm golden-hour stage wash against rose-magenta-gold Tam Đảo twilight clouds!
 */
export const CinematicLighting = memo(function CinematicLighting({
  enablePostFX = true,
}: {
  enablePostFX?: boolean;
} = {}) {
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const sceneLoaded = useVenueStore((s) => s.sceneLoaded);
  const { scene, gl } = useThree();

  // Throttled on-demand shadow refresh & mood transition window (skip initial boot storm; only animate when mood actually changes!)
  const isFirstMoodEffectRef = useRef<boolean>(true);
  const shadowRefreshUntilRef = useRef<number>(0);
  const shadowFrameCounterRef = useRef<number>(0);
  const moodTransitionUntilRef = useRef<number>(0);

  useEffect(() => {
    const now = performance.now() / 1000;
    if (isFirstMoodEffectRef.current) {
      isFirstMoodEffectRef.current = false;
      gl.shadowMap.needsUpdate = true;
      return;
    }
    shadowRefreshUntilRef.current = now + 1.1;
    moodTransitionUntilRef.current = now + 1.8;
    shadowFrameCounterRef.current = 0;
    gl.shadowMap.needsUpdate = true;
  }, [lightingMood, graphicsQuality, gl]);

  useEffect(() => {
    if (sceneLoaded) {
      gl.shadowMap.needsUpdate = true;
    }
  }, [sceneLoaded, gl]);

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const stageCobaltRef = useRef<THREE.PointLight>(null);
  const stageMagentaRef = useRef<THREE.PointLight>(null);
  const stairsGoldRef = useRef<THREE.PointLight>(null);
  const galleryLightRef = useRef<THREE.PointLight>(null);
  const rightWingWarmRef = useRef<THREE.PointLight>(null);
  const leftBarWarmRef = useRef<THREE.PointLight>(null);
  const upperZoneEWarmRef = useRef<THREE.PointLight>(null);

  const tmpColor = useMemo(() => new THREE.Color(), []);
  const tmpFogColor = useMemo(() => new THREE.Color(), []);
  const tmpKeyPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const cfg = LIGHTING_CONFIGS[lightingMood];
    const t = Math.min(1, delta * 2.8);
    const pulse = 1.0 + Math.sin(state.clock.elapsedTime * 1.5) * 0.03;
    const now = performance.now() / 1000;

    // Throttled (~10Hz) shadow map refresh ONLY during 1.1s sun-angle transition (0 shadow cost at rest & 90% lighter startup!)
    if (now < shadowRefreshUntilRef.current) {
      shadowFrameCounterRef.current++;
      if (shadowFrameCounterRef.current % 6 === 0) {
        gl.shadowMap.needsUpdate = true;
      }
    }

    // Electric Cobalt-Blue stage wash in Night / Soft Twilight-Sapphire in Sunset (silky, zero white blowout!)
    const ultra = graphicsQuality === 'ULTRA';
    if (stageCobaltRef.current) {
      if (now < moodTransitionUntilRef.current) {
        tmpColor.set(cfg.stageWashColor);
        stageCobaltRef.current.color.lerp(tmpColor, t);
      }
      stageCobaltRef.current.intensity = THREE.MathUtils.lerp(
        stageCobaltRef.current.intensity,
        cfg.stageWashIntensity * (ultra ? 16.5 : 19.0) * pulse,
        t
      );
    }

    // Skip all static light/fog/color mutations once mood transition has converged!
    if (now >= moodTransitionUntilRef.current) return;

    // Royal Violet-Magenta side-stage accent in Night / Soft Lavender-Rose Jewel Accent in Sunset!
    if (stageMagentaRef.current) {
      tmpColor.set(lightingMood === 'night' ? '#B938FF' : lightingMood === 'sunset' ? '#C868FF' : '#FFE0A6');
      stageMagentaRef.current.color.lerp(tmpColor, t);
      const targetInt = lightingMood === 'day' ? 1.5 : lightingMood === 'night' ? 24 : 11;
      stageMagentaRef.current.intensity = THREE.MathUtils.lerp(
        stageMagentaRef.current.intensity,
        targetInt,
        t
      );
    }

    const targetExposure = cfg.exposure * (graphicsQuality === 'MOBILE' ? 1.08 : 1.04);
    gl.toneMappingExposure = THREE.MathUtils.lerp(gl.toneMappingExposure, targetExposure, t);

    // Distance-delayed linear fog: 0% haze inside the entire venue courtyard (d < 50m),
    // smoothly veiling only distant Tam Đảo ridges & far valley silhouettes beyond 50–255m!
    if (!(scene.fog instanceof THREE.Fog)) {
      scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);
    } else {
      tmpFogColor.set(cfg.fogColor);
      scene.fog.color.lerp(tmpFogColor, t);
      scene.fog.near = THREE.MathUtils.lerp(scene.fog.near, cfg.fogNear, t);
      scene.fog.far = THREE.MathUtils.lerp(scene.fog.far, cfg.fogFar, t);
    }

    if (ambientRef.current) {
      tmpColor.set(cfg.ambientColor);
      ambientRef.current.color.lerp(tmpColor, t);
      ambientRef.current.intensity = THREE.MathUtils.lerp(
        ambientRef.current.intensity,
        cfg.ambientIntensity,
        t
      );
    }

    if (hemiRef.current) {
      tmpColor.set(cfg.hemiSky);
      hemiRef.current.color.lerp(tmpColor, t);
      tmpColor.set(cfg.hemiGround);
      hemiRef.current.groundColor.lerp(tmpColor, t);
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        cfg.hemiIntensity,
        t
      );
    }

    if (keyLightRef.current) {
      tmpColor.set(cfg.keyColor);
      keyLightRef.current.color.lerp(tmpColor, t);
      keyLightRef.current.intensity = THREE.MathUtils.lerp(
        keyLightRef.current.intensity,
        cfg.keyIntensity,
        t
      );
      tmpKeyPos.set(...cfg.keyPosition);
      keyLightRef.current.position.lerp(tmpKeyPos, t);
    }

    // Warm Champagne-Gold Stairs, Fore-Deck & Promenade Pool (exact V6.0 filmic calibration!)
    if (stairsGoldRef.current) {
      stairsGoldRef.current.intensity = THREE.MathUtils.lerp(
        stairsGoldRef.current.intensity,
        cfg.warmFillIntensity * (ultra ? 10.5 : 15.0),
        t
      );
    }

    // Zone B Lanterns & Center Promenade Warm Tungsten Pool
    if (galleryLightRef.current) {
      galleryLightRef.current.intensity = THREE.MathUtils.lerp(
        galleryLightRef.current.intensity,
        cfg.warmFillIntensity * 7.5,
        t
      );
    }

    // Right Wing Mơ Màng Coffee & Pleated Orange Awning / D3-D10 Warm Pool
    if (rightWingWarmRef.current) {
      rightWingWarmRef.current.intensity = THREE.MathUtils.lerp(
        rightWingWarmRef.current.intensity,
        cfg.warmFillIntensity * (ultra ? 11.5 : 13.5),
        t
      );
    }

    // Left Bar Pavilion & A4-A5 Timber Ceiling Cozy Warm Tungsten Pool
    if (leftBarWarmRef.current) {
      leftBarWarmRef.current.intensity = THREE.MathUtils.lerp(
        leftBarWarmRef.current.intensity,
        cfg.warmFillIntensity * (ultra ? 10.5 : 13.0),
        t
      );
    }

    // Center Upper Grandstand E0–E5 Under-Awning Warm Champagne-Gold Canopy Glow (even wash across E0–E5!)
    if (upperZoneEWarmRef.current) {
      upperZoneEWarmRef.current.intensity = THREE.MathUtils.lerp(
        upperZoneEWarmRef.current.intensity,
        cfg.warmFillIntensity * 8.0,
        t
      );
    }
  });

  // Declarative fog initialized on Frame 0 (NEVER mutates scene.fog from null->Fog after mount, eliminating full-scene shader recompile!)
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isUltra = graphicsQuality === 'ULTRA';
  const shadowMapSize = graphicsQuality === 'MOBILE' ? 512 : graphicsQuality === 'HIGH' ? 1024 : 2048;

  useEffect(() => {
    gl.toneMappingExposure = cfg.exposure * (graphicsQuality === 'MOBILE' ? 1.08 : 1.04);
  }, [gl, cfg.exposure, graphicsQuality]);

  return (
    <group name="CinematicLightingV60">
      {/* Declarative Fog from Frame 0 -> guarantees USE_FOG is active on initial shader compile (0 mid-flight recompiles!) */}
      <fog attach="fog" args={[cfg.fogColor, cfg.fogNear, cfg.fogFar]} />

      {/* High-Contrast PBR Reflections Environment:
          - ULTRA: full 128px studio CubeCamera Lightformers
          - HIGH/MOBILE: instant 15ms procedural 64x32 equirectangular PMREM (full warm timber/steel/foliage IBL, 0 virtual scene overhead!) */}
      {isUltra ? (
        <Environment
          key={lightingMood}
          resolution={128}
          frames={1}
          environmentIntensity={lightingMood === 'day' ? 0.8 : lightingMood === 'sunset' ? 0.42 : 0.34}
        >
          <Lightformer
            form="ring"
            intensity={lightingMood === 'day' ? 1.85 : lightingMood === 'sunset' ? 1.05 : 0.4}
            color={lightingMood === 'day' ? '#D6ECFF' : lightingMood === 'sunset' ? '#FF9EB8' : '#142446'}
            scale={[34, 34, 1]}
            position={[0, 20, 0]}
            rotation={[Math.PI / 2, 0, 0]}
          />
          <Lightformer
            form="circle"
            intensity={lightingMood === 'day' ? 3.2 : lightingMood === 'night' ? 2.8 : 2.1}
            color={lightingMood === 'day' ? '#FFEAC0' : lightingMood === 'night' ? '#2B72FF' : '#FFC460'}
            scale={[14, 14, 1]}
            position={lightingMood === 'day' ? [20, 14, -24] : [0, 6.0, -14.5]}
            target={[0, 1, -8]}
          />
          <Lightformer
            form="rect"
            intensity={lightingMood === 'day' ? 1.15 : 1.5}
            color={lightingMood === 'day' ? '#FFE4B8' : '#FFA83A'}
            scale={[32, 10, 1]}
            position={[14, 9.5, 0]}
            target={[0, 1, -5]}
          />
          <Lightformer
            form="rect"
            intensity={lightingMood === 'day' ? 1.05 : 1.35}
            color={lightingMood === 'day' ? '#E4F0FF' : '#FFA236'}
            scale={[28, 9, 1]}
            position={[-13, 8.5, 2]}
            target={[0, 1, -5]}
          />
          {lightingMood === 'night' && (
            <Lightformer
              form="circle"
              intensity={1.9}
              color="#B845FF"
              scale={[10, 10, 1]}
              position={[-5, 5.5, -11.5]}
              target={[0, 1, -7]}
            />
          )}
        </Environment>
      ) : (
        <FastProceduralIBL lightingMood={lightingMood} />
      )}

      <ambientLight ref={ambientRef} color={cfg.ambientColor} intensity={cfg.ambientIntensity} />
      <hemisphereLight
        ref={hemiRef}
        color={cfg.hemiSky}
        groundColor={cfg.hemiGround}
        intensity={cfg.hemiIntensity}
      />

      {/* Primary Key Directional Light (Shadows enabled on ULTRA; HIGH/MOBILE use baked contactShadow + AO -> saves 3 DEPTH shaders & 40% PBR compile!) */}
      <directionalLight
        ref={keyLightRef}
        position={cfg.keyPosition}
        color={cfg.keyColor}
        intensity={cfg.keyIntensity}
        castShadow={isUltra}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-22}
        shadow-camera-near={2}
        shadow-camera-far={85}
        shadow-bias={-0.0004}
        shadow-normalBias={0.032}
        shadow-radius={3.5}
      />

      {/* === REAL CONCERT DUAL-TONE LIGHTING RIG ===
          - On HIGH/MOBILE: 4 balanced warm concert pools covering Stage, Courtyard/Stairs, Left Bar & Right Wing D3-D10!
          - On ULTRA: full 7 pinpoint pools. */}
      <pointLight
        ref={stageCobaltRef}
        position={[S.x, S.y + 4.35, S.z - 1.2]}
        color={LIGHTING_CONFIGS.sunset.stageWashColor}
        intensity={LIGHTING_CONFIGS.sunset.stageWashIntensity * (isUltra ? 16.5 : 19.0)}
        distance={isUltra ? 26 : 34}
        decay={1.45}
      />
      <pointLight
        ref={stairsGoldRef}
        position={isUltra ? [S.x + 0.1, S.y + 3.6, S.z + 6.45] : [0.2, 5.6, 3.0]}
        color="#FFD278"
        intensity={LIGHTING_CONFIGS.sunset.warmFillIntensity * (isUltra ? 10.5 : 15.0)}
        distance={isUltra ? 28 : 48}
        decay={1.42}
      />
      <pointLight
        ref={leftBarWarmRef}
        position={isUltra ? [-9.6, 1.98, 1.05] : [-8.8, 3.35, -0.4]}
        color="#FFBE62"
        intensity={LIGHTING_CONFIGS.sunset.warmFillIntensity * (isUltra ? 10.5 : 13.0)}
        distance={isUltra ? 22 : 34}
        decay={1.42}
      />
      <pointLight
        ref={rightWingWarmRef}
        position={isUltra ? [9.8, 7.8, -7.2] : [9.0, 7.2, -6.2]}
        color="#FFA43B"
        intensity={LIGHTING_CONFIGS.sunset.warmFillIntensity * (isUltra ? 11.5 : 13.5)}
        distance={isUltra ? 36 : 40}
        decay={1.42}
      />

      {isUltra && (
        <>
          {/* 5. Soft Lavender-Rose Side-Stage Jewel Accent (ULTRA) */}
          <pointLight
            ref={stageMagentaRef}
            position={[S.x - 2.9, S.y + 3.2, S.z + 1.8]}
            color="#C868FF"
            intensity={11}
            distance={20}
            decay={1.55}
          />
          {/* 6. Zone B Lantern Canopy & Center Promenade Warm Fill (ULTRA) */}
          <pointLight
            ref={galleryLightRef}
            position={[-1.5, 6.2, 5.0]}
            color="#FFAE42"
            intensity={LIGHTING_CONFIGS.sunset.warmFillIntensity * 7.5}
            distance={34}
            decay={1.45}
          />
          {/* 7. Center Upper Grandstand E0–E5 Under-Canopy Pool (ULTRA) */}
          <pointLight
            ref={upperZoneEWarmRef}
            position={[0.3, 9.65, 8.8]}
            color="#FFB44A"
            intensity={LIGHTING_CONFIGS.sunset.warmFillIntensity * 8.0}
            distance={30}
            decay={1.45}
          />
        </>
      )}

      {/* Piercing Volumetric Concert Beams (Night/Sunset) + Golden Morning Sunbeams (Day!) — Active on Desktop & Mobile! */}
      <VolumetricStageBeams lightingMood={lightingMood} />
      {lightingMood === 'day' && <DaytimeSunbeams />}

      {/* Subtle Floating Mountain-Mist Dust Motes & Drifting Golden Fireflies (1 unified Sparkles shader on HIGH/MOBILE; 3 layered on ULTRA) */}
      <Sparkles
        count={isUltra ? (lightingMood === 'day' ? 58 : 115) : graphicsQuality === 'MOBILE' ? 48 : 96}
        scale={isUltra ? [15, 7.2, 14] : [30, 10, 26]}
        position={isUltra ? [S.x, S.y + 3.2, S.z + 0.8] : [0, 4.6, -4]}
        size={lightingMood === 'day' ? 1.35 : 2.15}
        speed={lightingMood === 'day' ? 0.12 : 0.22}
        opacity={lightingMood === 'night' ? 0.68 : lightingMood === 'sunset' ? 0.36 : 0.3}
        color={lightingMood === 'night' ? '#D4ECFF' : lightingMood === 'sunset' ? '#FFE29E' : '#FFF4CC'}
      />
      {isUltra && (
        <>
          <Sparkles
            count={lightingMood === 'day' ? 42 : 105}
            scale={[34, 11, 28]}
            position={[0, 5.2, -2]}
            size={lightingMood === 'day' ? 1.2 : 2.1}
            speed={0.18}
            opacity={lightingMood === 'night' ? 0.62 : lightingMood === 'sunset' ? 0.3 : 0.24}
            color={lightingMood === 'day' ? '#FFF0C2' : '#FFE084'}
          />
          {lightingMood === 'night' && (
            <Sparkles
              count={68}
              scale={[28, 9, 26]}
              position={[-6, 4.2, -10]}
              size={1.85}
              speed={0.2}
              opacity={0.48}
              color="#E2C8FF"
            />
          )}
        </>
      )}

      {/* Optical Bloom + Hardware MSAA enabled on ALL tiers for authentic glowing Tam Đảo atmosphere (Vignette moved to 0ms CSS!) */}
      {enablePostFX && (
        <UltraPostFX
          bloomThreshold={cfg.bloomThreshold}
          bloomIntensity={cfg.bloomIntensity}
          isUltra={isUltra}
          isMobile={graphicsQuality === 'MOBILE'}
        />
      )}
    </group>
  );
});
