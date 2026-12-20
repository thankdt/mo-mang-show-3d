import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { AmphitheaterTiers } from '@/scene/architecture/AmphitheaterTiers';
import { StructuralAndFacilities } from '@/scene/architecture/StructuralAndFacilities';
import { CameraRig } from '@/scene/cameras/CameraRig';
import { VenueDecorations } from '@/scene/decor/VenueDecorations';
import { CinematicLighting } from '@/scene/lighting/CinematicLighting';
import { SeatingSystem } from '@/scene/seating/SeatingSystem';
import { CurvedStage } from '@/scene/stage/CurvedStage';
import { MountainTerrain } from '@/scene/terrain/MountainTerrain';
import { PineForestAndFoliage } from '@/scene/vegetation/PineForestAndFoliage';
import { ZoneLabels3D } from '@/scene/ZoneLabels3D';
import { useVenueStore } from '@/store/useVenueStore';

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
 * Dispatches ALL WebGL shader compilations across CPU cores in parallel via
 * `KHR_parallel_shader_compile` (`gl.compileAsync`) with `gl.debug.checkShaderErrors = false`,
 * matching EffectComposer's exact HalfFloat MSAA target so ZERO shaders recompile on Frame 1!
 */
function ParallelShaderBoot({
  composerMsaa,
  onShadersReady,
  onFirstFrame,
}: {
  composerMsaa: number;
  onShadersReady: () => void;
  onFirstFrame: () => void;
}) {
  const { gl, scene, camera } = useThree();
  const startedRef = useRef(false);
  const doneRef = useRef(false);
  const setSceneLoaded = useVenueStore((s) => s.setSceneLoaded);
  const setSceneLoadProgress = useVenueStore((s) => s.setSceneLoadProgress);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let cancelled = false;

    const warm = async () => {
      try {
        setSceneLoadProgress(94);
        if (typeof gl.compileAsync === 'function') {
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
        }
      } catch {
        // Fallback smoothly to regular render path
      }
      if (!cancelled) {
        gl.shadowMap.needsUpdate = true;
        onShadersReady();
      }
    };
    void warm();
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, composerMsaa, onShadersReady, setSceneLoadProgress]);

  useFrame(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setSceneLoadProgress(100);
    setSceneLoaded(true);
    onFirstFrame();
  });

  return null;
}

/**
 * Shared modular Digital Twin World component (reused by both the main viewport
 * and the Split-Screen 2-Seat View Comparison renderer!).
 * - CinematicLighting mounts FIRST so declarative <fog>, PMREM <Environment>, and <EffectComposer>
 *   are consistent from Frame 0 -> ZERO duplicate shader recompiles!
 * - Non-essential decorative props (VenueDecorations) mount right after Frame 1 paints!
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
      {decorReady && <VenueDecorations />}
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
  const [shadersReady, setShadersReady] = useState(false);
  const [decorReady, setDecorReady] = useState(false);

  const isApplePlatform =
    typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent || '');
  const composerMsaa = isApplePlatform || graphicsQuality === 'MOBILE' ? 0 : 4;

  // Balanced DPR tiers: HIGH optimizes for fast load & silky 60 FPS on PC laptops; ULTRA unlocks 1.5x–2.0x SSAA!
  const dpr: [number, number] =
    graphicsQuality === 'MOBILE'
      ? [1, 1.5]
      : graphicsQuality === 'ULTRA'
        ? [1.5, 2.0]
        : [1, 1.5];

  return (
    <div className="relative w-full h-full">
      <Canvas
        frameloop={paused || !shadersReady ? 'never' : 'always'}
        shadows="percentage"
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
          // Critical production perf flag: disables 250+ synchronous gl.getShaderInfoLog / LINK_STATUS
          // GPU-process stalls so Chrome compiles all shaders in parallel across CPU cores!
          gl.debug.checkShaderErrors = false;
          // Freeze static directional shadow map between mood transitions -> eliminates full shadow pass every frame!
          gl.shadowMap.autoUpdate = false;
          gl.shadowMap.needsUpdate = true;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
          // Safety net for background tabs where rAF may be paused by the browser
          setTimeout(() => {
            setShadersReady(true);
            setSceneLoaded(true);
            setDecorReady(true);
          }, 9000);
        }}
      >
        <Suspense fallback={null}>
          <LoadingProgressSync />
          <MoMangDigitalTwinWorld includeZoneLabels decorReady={decorReady} />
          <ParallelShaderBoot
            composerMsaa={composerMsaa}
            onShadersReady={() => setShadersReady(true)}
            onFirstFrame={() => {
              setTimeout(() => setDecorReady(true), 120);
            }}
          />
          <CameraRig />
        </Suspense>
      </Canvas>
    </div>
  );
}
