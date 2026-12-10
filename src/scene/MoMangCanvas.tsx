import { Suspense, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { AmphitheaterTiers } from '@/scene/architecture/AmphitheaterTiers';
import { StructuralAndFacilities } from '@/scene/architecture/StructuralAndFacilities';
import { CameraRig } from '@/scene/cameras/CameraRig';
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

  useEffect(() => {
    if (!active && progress >= 100) {
      setSceneLoaded(true);
    }
  }, [active, progress, setSceneLoaded]);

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

  const dpr: [number, number] =
    graphicsQuality === 'ULTRA'
      ? [1, 2]
      : graphicsQuality === 'HIGH'
        ? [1, 1.5]
        : [1, 1.35];

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows={graphicsQuality !== 'MOBILE'}
        dpr={dpr}
        camera={{ fov: 46, near: 0.15, far: 260, position: [-11.4, 4.7, 13.6] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
          preserveDrawingBuffer: true, // allows clean live screenshot captures & QA comparison
        }}
        onCreated={({ gl }) => {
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
