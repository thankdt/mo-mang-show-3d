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
 * Smoothly transitioning Night / Sunset / Day Cinematic Lighting Rig,
 * Procedural IBL Environment Reflections (<Lightformer> — zero broken HDRI fetches),
 * Atmospheric Tam Đảo Mountain Fog, and Selective Bloom + Vignette Post-Processing.
 */
export function CinematicLighting() {
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const { scene, gl } = useThree();

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const warmFillRef = useRef<THREE.PointLight>(null);
  const barLightRef = useRef<THREE.PointLight>(null);
  const stageBlueRef = useRef<THREE.PointLight>(null);
  const upperWarmRef = useRef<THREE.PointLight>(null);

  const tmpColor = useMemo(() => new THREE.Color(), []);
  const tmpFogColor = useMemo(() => new THREE.Color(), []);
  const tmpKeyPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const cfg = LIGHTING_CONFIGS[lightingMood];
    const t = Math.min(1, delta * 2.8);

    // Smoothly update ACES Filmic exposure
    gl.toneMappingExposure = THREE.MathUtils.lerp(gl.toneMappingExposure, cfg.exposure, t);

    // Atmospheric Tam Đảo Exponential Fog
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

    if (barLightRef.current) {
      barLightRef.current.intensity = THREE.MathUtils.lerp(
        barLightRef.current.intensity,
        cfg.warmFillIntensity * 18,
        t
      );
    }

    if (stageBlueRef.current) {
      stageBlueRef.current.intensity = THREE.MathUtils.lerp(
        stageBlueRef.current.intensity,
        cfg.stageWashIntensity * 22,
        t
      );
    }

    if (upperWarmRef.current) {
      upperWarmRef.current.intensity = THREE.MathUtils.lerp(
        upperWarmRef.current.intensity,
        cfg.warmFillIntensity * 26,
        t
      );
    }
  });

  const cfg = LIGHTING_CONFIGS[lightingMood];
  const shadowMapSize = graphicsQuality === 'ULTRA' ? 2048 : graphicsQuality === 'HIGH' ? 1024 : 512;

  return (
    <group name="CinematicLighting">
      {/* Procedural PBR Reflections Environment (zero external HDRI network failures!) */}
      <Environment resolution={128} frames={1} environmentIntensity={lightingMood === 'day' ? 0.65 : 0.35}>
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
          scale={[22, 8, 1]}
          position={[6, 5, 4]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="rect"
          intensity={lightingMood === 'day' ? 0.4 : 1.8}
          color="#6C74FF"
          scale={[10, 6, 1]}
          position={[-10, 4, -3]}
          target={[0, 1, 0]}
        />
      </Environment>

      {/* Balanced Base Ambient + Sky/Ground Bounce */}
      <ambientLight ref={ambientRef} color={cfg.ambientColor} intensity={cfg.ambientIntensity} />
      <hemisphereLight
        ref={hemiRef}
        color={cfg.hemiSky}
        groundColor={cfg.hemiGround}
        intensity={cfg.hemiIntensity}
      />

      {/* Primary Key Directional Light (Moonlight at night, Golden Sun at sunset, Highland Sun at day) */}
      <directionalLight
        ref={keyLightRef}
        position={cfg.keyPosition}
        color={cfg.keyColor}
        intensity={cfg.keyIntensity}
        castShadow={graphicsQuality !== 'MOBILE'}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-26}
        shadow-camera-right={30}
        shadow-camera-top={26}
        shadow-camera-bottom={-22}
        shadow-camera-near={2}
        shadow-camera-far={85}
        shadow-bias={-0.0006}
      />

      {/* Strictly Capped Strategic Dynamic Venue Lights (4 total — ZERO PointLight spam!) */}
      {/* 1. Warm Golden Stage & Lower Courtyard Canopy Glow */}
      <pointLight
        ref={warmFillRef}
        position={[-1.5, 6.2, 0.2]}
        color="#FFB85C"
        intensity={62}
        distance={30}
        decay={1.6}
      />
      {/* 2. Cool Blue-Violet Theatrical Stage Backdrop Wash */}
      <pointLight
        ref={stageBlueRef}
        position={[S.x - 1.2, S.y + 3.6, S.z]}
        color="#6D6BFF"
        intensity={54}
        distance={18}
        decay={1.65}
      />
      {/* 3. Foreground Café Bar & Promenade Warm Glow */}
      <pointLight
        ref={barLightRef}
        position={[3.4, 3.0, 8.2]}
        color="#FFAE4A"
        intensity={42}
        distance={20}
        decay={1.65}
      />
      {/* 4. Mid & Upper Grandstand (B / D / E / C) Warm Architectural Uplight */}
      <pointLight
        ref={upperWarmRef}
        position={[11.2, 9.2, -1.8]}
        color="#FFBC62"
        intensity={64}
        distance={36}
        decay={1.55}
      />

      {/* Selective Cinematic Bloom + Subtle Vignette (ULTRA & HIGH modes) */}
      {graphicsQuality !== 'MOBILE' && (
        <EffectComposer multisampling={graphicsQuality === 'ULTRA' ? 4 : 0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={cfg.bloomThreshold}
            intensity={cfg.bloomIntensity}
            radius={0.68}
          />
          <Vignette offset={0.26} darkness={lightingMood === 'day' ? 0.25 : 0.48} />
        </EffectComposer>
      )}
    </group>
  );
}
