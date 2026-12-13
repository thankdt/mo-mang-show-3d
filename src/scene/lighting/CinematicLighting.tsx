import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useVenueStore } from '@/store/useVenueStore';

const S = VENUE_CONFIG.stageCenter;

/**
 * V3.0 Smoothly Transitioning Night / Sunset / Day Cinematic Lighting Rig,
 * Procedural IBL Reflections (<Lightformer>), Tam Đảo Mountain Fog, and Selective Bloom.
 * Strictly capped at 4 strategic pointLights aligned to the 3-wing U-shaped courtyard.
 */
export function CinematicLighting() {
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const { scene, gl } = useThree();

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const warmFillRef = useRef<THREE.PointLight>(null);
  const galleryLightRef = useRef<THREE.PointLight>(null);
  const stageBlueRef = useRef<THREE.PointLight>(null);
  const rightWingWarmRef = useRef<THREE.PointLight>(null);

  const tmpColor = useMemo(() => new THREE.Color(), []);
  const tmpFogColor = useMemo(() => new THREE.Color(), []);
  const tmpKeyPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const cfg = LIGHTING_CONFIGS[lightingMood];
    const t = Math.min(1, delta * 2.8);

    gl.toneMappingExposure = THREE.MathUtils.lerp(gl.toneMappingExposure, cfg.exposure, t);

    if (!(scene.fog instanceof THREE.FogExp2)) {
      scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    } else {
      tmpFogColor.set(cfg.fogColor);
      scene.fog.color.lerp(tmpFogColor, t);
      scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, cfg.fogDensity, t);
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

    if (warmFillRef.current) {
      warmFillRef.current.intensity = THREE.MathUtils.lerp(
        warmFillRef.current.intensity,
        cfg.warmFillIntensity * 28,
        t
      );
    }

    if (galleryLightRef.current) {
      galleryLightRef.current.intensity = THREE.MathUtils.lerp(
        galleryLightRef.current.intensity,
        cfg.warmFillIntensity * 24,
        t
      );
    }

    if (stageBlueRef.current) {
      stageBlueRef.current.intensity = THREE.MathUtils.lerp(
        stageBlueRef.current.intensity,
        cfg.stageWashIntensity * 25,
        t
      );
    }

    if (rightWingWarmRef.current) {
      rightWingWarmRef.current.intensity = THREE.MathUtils.lerp(
        rightWingWarmRef.current.intensity,
        cfg.warmFillIntensity * 26,
        t
      );
    }
  });

  const cfg = LIGHTING_CONFIGS[lightingMood];
  const shadowMapSize = graphicsQuality === 'ULTRA' ? 2048 : graphicsQuality === 'HIGH' ? 1024 : 512;

  return (
    <group name="CinematicLightingV3">
      {/* Procedural PBR Reflections Environment (zero external HDRI fetches) */}
      <Environment resolution={128} frames={1} environmentIntensity={lightingMood === 'day' ? 0.65 : 0.36}>
        <Lightformer
          form="ring"
          intensity={lightingMood === 'day' ? 1.8 : 0.9}
          color={lightingMood === 'day' ? '#C4E0FF' : '#263B66'}
          scale={[30, 30, 1]}
          position={[0, 18, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={lightingMood === 'day' ? 0.6 : 2.2}
          color="#FFB65C"
          scale={[24, 8, 1]}
          position={[6, 6, 4]}
          target={[0, 1, -4]}
        />
        <Lightformer
          form="rect"
          intensity={lightingMood === 'day' ? 0.45 : 2.0}
          color="#5F6EFF"
          scale={[12, 6, 1]}
          position={[0, 5, -10]}
          target={[0, 1, -4]}
        />
      </Environment>

      <ambientLight ref={ambientRef} color={cfg.ambientColor} intensity={cfg.ambientIntensity} />
      <hemisphereLight
        ref={hemiRef}
        color={cfg.hemiSky}
        groundColor={cfg.hemiGround}
        intensity={cfg.hemiIntensity}
      />

      {/* Primary Key Directional Light */}
      <directionalLight
        ref={keyLightRef}
        position={cfg.keyPosition}
        color={cfg.keyColor}
        intensity={cfg.keyIntensity}
        castShadow={graphicsQuality !== 'MOBILE'}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-22}
        shadow-camera-near={2}
        shadow-camera-far={85}
        shadow-bias={-0.0006}
      />

      {/* Strictly Capped 4 Strategic Dynamic Venue Lights aligned to V3.1 Open-Air 3-Wing U-Shape */}
      {/* 1. Cool Royal Blue-Cyan Theatrical Stage Wash under high clear canopy */}
      <pointLight
        ref={stageBlueRef}
        position={[S.x, S.y + 3.6, S.z - 0.6]}
        color="#5C7BFF"
        intensity={68}
        distance={24}
        decay={1.5}
      />
      {/* 2. Warm Golden Stage Steps, Circular Canopy & Promenade Glow */}
      <pointLight
        ref={warmFillRef}
        position={[0.0, 5.8, -2.6]}
        color="#FFBE63"
        intensity={78}
        distance={36}
        decay={1.45}
      />
      {/* 3. Center Gallery B1-B4, Floor 2 E0-E5 & Left Bar Warm Glow (elevated cleanly above E5 -> zero hotspot!) */}
      <pointLight
        ref={galleryLightRef}
        position={[-1.8, 10.2, 5.4]}
        color="#FFC26A"
        intensity={72}
        distance={40}
        decay={1.45}
      />
      {/* 4. Right Wing Steep D3-D10 & Upper C Warm Architectural Glow */}
      <pointLight
        ref={rightWingWarmRef}
        position={[10.8, 9.2, -4.8]}
        color="#FFBE63"
        intensity={78}
        distance={40}
        decay={1.45}
      />

      {/* Selective Cinematic Bloom + Subtle Vignette */}
      {graphicsQuality !== 'MOBILE' && (
        <EffectComposer multisampling={graphicsQuality === 'ULTRA' ? 4 : 0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={cfg.bloomThreshold}
            intensity={cfg.bloomIntensity}
            radius={0.68}
          />
          <Vignette offset={0.26} darkness={lightingMood === 'day' ? 0.25 : 0.46} />
        </EffectComposer>
      )}
    </group>
  );
}
