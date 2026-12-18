import { Suspense, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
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
  const { active, progress } = useProgress();
  const setSceneLoaded = useVenueStore((s) => s.setSceneLoaded);
  const setSceneLoadProgress = useVenueStore((s) => s.setSceneLoadProgress);

  useEffect(() => {
    setSceneLoadProgress(Math.min(100, Math.round(progress)));
    if (!active && progress >= 100) {
      setSceneLoaded(true);
    }
  }, [active, progress, setSceneLoaded, setSceneLoadProgress]);

  return null;
}

/**
 * Shared modular Digital Twin World component (reused by both the main viewport
 * and the Split-Screen 2-Seat View Comparison renderer!).
 */
export function MoMangDigitalTwinWorld({ includeZoneLabels = true }: { includeZoneLabels?: boolean }) {
  return (
    <>
      <MountainTerrain />
      <CurvedStage />
      <AmphitheaterTiers />
      <StructuralAndFacilities />
      <VenueDecorations />
      <PineForestAndFoliage />
      <SeatingSystem />
      <CinematicLighting />
      {includeZoneLabels && <ZoneLabels3D />}
    </>
  );
}

/**
 * Main Fullscreen 3D WebGL 2 Viewport Canvas
 */
export function MoMangCanvas() {
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const setWebglFailed = useVenueStore((s) => s.setWebglFailed);
  const setSceneLoaded = useVenueStore((s) => s.setSceneLoaded);

  // Balanced high-DPI crispness + locked 60–120 FPS on Ultrawide MacBooks & 3x OLED phones (paired with post-process FXAA!)
  const dpr: [number, number] =
    graphicsQuality === 'MOBILE'
      ? [1, 2.0]
      : graphicsQuality === 'ULTRA'
        ? [1, 1.75]
        : graphicsQuality === 'HIGH'
          ? [1, 1.5]
          : graphicsQuality === 'MEDIUM'
            ? [1, 1.25]
            : [1, 1.0];

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows
        dpr={dpr}
        camera={{ fov: 56, near: 0.25, far: 260, position: [-19.91, 6.96, -12.95] }}
        gl={{
          // EffectComposer renders to its own HalfFloat FBO + FXAA; disabling outer backbuffer MSAA & stencil saves ~100MB VRAM & 2.5ms/frame!
          antialias: false,
          stencil: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: LIGHTING_CONFIGS.sunset.exposure,
        }}
        onCreated={({ gl }) => {
          (window as unknown as Record<string, unknown>).__MOMANG_GL__ = gl;
          // Freeze static directional shadow map between mood transitions -> eliminates full shadow pass every frame!
          gl.shadowMap.autoUpdate = false;
          gl.shadowMap.needsUpdate = true;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
          // Mark loaded gracefully once first frame draws even if all models were cached
          setTimeout(() => setSceneLoaded(true), 600);
        }}
      >
        <Suspense fallback={null}>
          <LoadingProgressSync />
          <MoMangDigitalTwinWorld includeZoneLabels />
          <CameraRig />
        </Suspense>
      </Canvas>
    </div>
  );
}
