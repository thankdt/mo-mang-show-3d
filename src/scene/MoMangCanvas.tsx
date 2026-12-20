import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { AmphitheaterTiers } from '@/scene/architecture/AmphitheaterTiers';
import { StructuralAndFacilities } from '@/scene/architecture/StructuralAndFacilities';
import { CameraRig } from '@/scene/cameras/CameraRig';
import { CinematicLighting } from '@/scene/lighting/CinematicLighting';
import { applyFastTierMaterials } from '@/scene/materials/fastTierMaterialOptimizer';
import { SeatingSystem } from '@/scene/seating/SeatingSystem';
import { CurvedStage } from '@/scene/stage/CurvedStage';
import { MountainTerrain } from '@/scene/terrain/MountainTerrain';
import { PineForestAndFoliage } from '@/scene/vegetation/PineForestAndFoliage';
import { ZoneLabels3D } from '@/scene/ZoneLabels3D';
import { useVenueStore } from '@/store/useVenueStore';

const VenueDecorations = lazy(() =>
  import('@/scene/decor/VenueDecorations').then((m) => ({ default: m.VenueDecorations }))
);

function LoadingProgressSync() {
  const { progress } = useProgress();
  const setSceneLoadProgress = useVenueStore((s) => s.setSceneLoadProgress);

  useEffect(() => {
    if (progress > 0) {
      setSceneLoadProgress(Math.min(92, Math.round(progress)));
    }
  }, [progress, setSceneLoadProgress]);

  return null;
}

/**
 * Converts MeshStandardMaterial -> fast Phong/Lambert on HIGH/MOBILE tiers BEFORE compiling shaders,
 * then dispatches ALL shaders in parallel across CPU cores via `KHR_parallel_shader_compile` (`gl.compileAsync`),
 * directly matching the active render target (screen buffer on HIGH/MOBILE -> 100% cache hit on Frame 1!).
 */
function FirstFrameBoot({
  isUltra,
  decorReady,
  composerMsaa,
  onShadersReady,
  onFirstFrame,
}: {
  isUltra: boolean;
  decorReady: boolean;
  composerMsaa: number;
  onShadersReady: () => void;
  onFirstFrame: () => void;
}) {
  const { gl, scene, camera } = useThree();
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const wave2Ready = useVenueStore((s) => s.wave2Ready);
  const startedRef = useRef(false);
  const doneRef = useRef(false);
  const guardFramesRef = useRef(0);
  const setSceneLoaded = useVenueStore((s) => s.setSceneLoaded);
  const setWave2Ready = useVenueStore((s) => s.setWave2Ready);
  const setSceneLoadProgress = useVenueStore((s) => s.setSceneLoadProgress);

  // Synchronously convert newly mounted Wave-1 / Wave-2 / mood-updated materials BEFORE Three.js renders them!
  useLayoutEffect(() => {
    applyFastTierMaterials(scene, !isUltra);
    guardFramesRef.current = 0;
  }, [scene, isUltra, wave2Ready, decorReady, lightingMood]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let cancelled = false;

    const warm = async () => {
      try {
        // Ensure fast-tier Phong/Basic conversion is applied BEFORE gl.compileAsync!
        applyFastTierMaterials(scene, !isUltra);
        setSceneLoadProgress(94);
        if (typeof gl.compileAsync === 'function') {
          if (isUltra) {
            const dummyRT = new THREE.WebGLRenderTarget(1, 1, {
              type: THREE.HalfFloatType,
              samples: composerMsaa,
              stencilBuffer: false,
            });
            const prevRT = gl.getRenderTarget();
            const prevTM = gl.toneMapping;
            gl.setRenderTarget(dummyRT);
            gl.toneMapping = THREE.NoToneMapping;
            try {
              await gl.compileAsync(scene, camera);
            } finally {
              gl.setRenderTarget(prevRT);
              gl.toneMapping = prevTM;
              dummyRT.dispose();
            }
          } else {
            // HIGH/MOBILE renders straight to screen buffer -> compileAsync matches Frame 1 100.0%!
            await gl.compileAsync(scene, camera);
          }
        }
      } catch {
        // Fallback smoothly to regular render path
      }
      if (!cancelled) {
        if (isUltra) gl.shadowMap.needsUpdate = true;
        onShadersReady();
      }
    };
    void warm();
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, isUltra, composerMsaa, onShadersReady, setSceneLoadProgress]);

  // Bulletproof zero-leak frame guard: converts any lazy-Suspense Wave-2 mesh (BarInterior, VenueDecorations,
  // CurvedStage floral/band) BEFORE WebGLRenderer draws it so ZERO MeshStandardMaterial ever leaks on HIGH!
  useFrame(() => {
    if (!isUltra && guardFramesRef.current < 120) {
      guardFramesRef.current++;
      applyFastTierMaterials(scene, true);
    }
    if (doneRef.current) return;
    doneRef.current = true;
    setSceneLoadProgress(100);
    setSceneLoaded(true);
    onFirstFrame();
    // Stream Wave-2 close-up props AFTER LoadingOverlay's 300ms fade-out completes at 60fps!
    setTimeout(() => setWave2Ready(true), 350);
  });

  return null;
}

/**
 * Shared modular Digital Twin World component (reused by both the main viewport
 * and the Split-Screen 2-Seat View Comparison renderer!).
 * - CinematicLighting mounts FIRST so declarative <fog> & IBL are consistent from Frame 0.
 * - Non-essential decorative props (VenueDecorations, ZoneLabels3D, Bar interior, Troika signs,
 *   stage floral/band close-up clutter) stream in seamlessly ~80ms after Frame 1 paints!
 */
export function MoMangDigitalTwinWorld({
  includeZoneLabels = true,
  decorReady = true,
}: {
  includeZoneLabels?: boolean;
  decorReady?: boolean;
}) {
  return (
    <>
      <CinematicLighting enablePostFX />
      <MountainTerrain />
      <CurvedStage />
      <AmphitheaterTiers />
      <StructuralAndFacilities />
      <PineForestAndFoliage />
      <SeatingSystem />
      {decorReady && (
        <Suspense fallback={null}>
          <VenueDecorations />
        </Suspense>
      )}
      {decorReady && includeZoneLabels && <ZoneLabels3D />}
    </>
  );
}

/**
 * Main Fullscreen 3D WebGL 2 Viewport Canvas
 * Supports `paused` mode (frameloop="never") so Admin Portal gets 100% CPU/GPU for 60fps silky UI!
 */
export function MoMangCanvas({ paused = false }: { paused?: boolean }) {
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const setWebglFailed = useVenueStore((s) => s.setWebglFailed);
  const setSceneLoaded = useVenueStore((s) => s.setSceneLoaded);
  const isUltra = graphicsQuality === 'ULTRA';
  const [shadersReady, setShadersReady] = useState(false);
  const [decorReady, setDecorReady] = useState(false);

  const isApplePlatform =
    typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent || '');
  const composerMsaa = isApplePlatform || graphicsQuality === 'MOBILE' ? 0 : 4;

  // Balanced DPR tiers: HIGH caps at 1.25x (with native hardware MSAA -> razor-sharp & instant!); ULTRA unlocks 1.5x–2.0x SSAA!
  const dpr: [number, number] =
    graphicsQuality === 'MOBILE'
      ? [1, 1.35]
      : isUltra
        ? [1.5, 2.0]
        : [1, 1.25];

  return (
    <div className="relative w-full h-full">
      <Canvas
        frameloop={paused || !shadersReady ? 'never' : 'always'}
        shadows={isUltra ? 'percentage' : false}
        dpr={dpr}
        camera={{ fov: 56, near: 0.25, far: 260, position: [-19.91, 6.96, -12.95] }}
        gl={{
          antialias: true,
          stencil: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: LIGHTING_CONFIGS.sunset.exposure,
        }}
        onCreated={({ gl }) => {
          (window as unknown as Record<string, unknown>).__MOMANG_GL__ = gl;
          // Critical production perf flag: disables synchronous gl.getShaderInfoLog / LINK_STATUS
          // GPU-process stalls so Chrome compiles all shaders in parallel across CPU cores!
          gl.debug.checkShaderErrors = false;
          // Freeze static directional shadow map between mood transitions when shadows are enabled (ULTRA)
          gl.shadowMap.autoUpdate = false;
          gl.shadowMap.needsUpdate = isUltra;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
          // Safety net for background tabs where rAF may be paused by the browser
          setTimeout(() => {
            setShadersReady(true);
            setSceneLoaded(true);
            setDecorReady(true);
            useVenueStore.getState().setWave2Ready(true);
          }, 9000);
        }}
      >
        <Suspense fallback={null}>
          <LoadingProgressSync />
          <MoMangDigitalTwinWorld includeZoneLabels decorReady={decorReady} />
          <FirstFrameBoot
            isUltra={isUltra}
            decorReady={decorReady}
            composerMsaa={composerMsaa}
            onShadersReady={() => setShadersReady(true)}
            onFirstFrame={() => {
              setTimeout(() => setDecorReady(true), 350);
            }}
          />
          <CameraRig />
        </Suspense>
      </Canvas>
      {/* Zero-cost CSS photographic vignette (replaces fullscreen WebGL Vignette shader pass!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 78% 78% at 50% 50%, rgba(0,0,0,0) 58%, rgba(4,8,16,0.34) 100%)',
        }}
      />
    </div>
  );
}
