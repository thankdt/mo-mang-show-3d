import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, SMAA } from '@react-three/postprocessing';
import { EdgeDetectionMode, ShaderPass, SMAAPreset } from 'postprocessing';

/**
 * Cinema-grade postprocessing pipeline:
 * - On HIGH (Desktop PC default): Native hardware 4x MSAA + lightweight 4-level optical Bloom
 *   (restores 100% of the dreamy golden Tam Đảo concert aura with zero SMAA/Vignette shader overhead!)
 * - On ULTRA: Full 7-level Bloom + SMAA ULTRA.
 * - On Apple Silicon Metal / Mobile: NaN sanitize pass + SMAA HIGH.
 */
export function UltraPostFX({
  bloomThreshold,
  bloomIntensity,
  isUltra,
  isMobile,
}: {
  bloomThreshold: number;
  bloomIntensity: number;
  isUltra: boolean;
  isMobile: boolean;
}) {
  const { gl } = useThree();
  const isApplePlatform = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent || '');
  }, []);
  const composerMsaa = isApplePlatform || isMobile ? 0 : 4;
  const useSmaa = isApplePlatform || isUltra;

  const sanitizePass = useMemo(() => {
    const isWebGL2 = gl.capabilities.isWebGL2;
    const mat = new THREE.ShaderMaterial({
      glslVersion: isWebGL2 ? THREE.GLSL3 : undefined,
      uniforms: { inputBuffer: { value: null } },
      vertexShader: isWebGL2
        ? `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
        : `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: isWebGL2
        ? `uniform sampler2D inputBuffer; in vec2 vUv; out vec4 fragColor;
           float clean(float v) { return (isnan(v) || isinf(v)) ? 0.0 : clamp(v, 0.0, 24.0); }
           void main() { vec4 c = texture(inputBuffer, vUv); fragColor = vec4(clean(c.r), clean(c.g), clean(c.b), 1.0); }`
        : `uniform sampler2D inputBuffer; varying vec2 vUv;
           float clean(float v) { return (v >= 0.0 && v <= 64.0) ? min(v, 24.0) : 0.0; }
           void main() { vec4 c = texture2D(inputBuffer, vUv); gl_FragColor = vec4(clean(c.r), clean(c.g), clean(c.b), 1.0); }`,
      depthWrite: false,
      depthTest: false,
    });
    return new ShaderPass(mat, 'inputBuffer');
  }, [gl]);

  useEffect(() => {
    return () => {
      sanitizePass.fullscreenMaterial.dispose();
      sanitizePass.dispose();
    };
  }, [sanitizePass]);

  return (
    <EffectComposer multisampling={composerMsaa} frameBufferType={THREE.HalfFloatType}>
      {isApplePlatform ? <primitive object={sanitizePass} /> : <></>}
      <Bloom
        mipmapBlur
        levels={isUltra ? 7 : 4}
        resolutionScale={isUltra ? 0.75 : 0.45}
        luminanceThreshold={bloomThreshold}
        luminanceSmoothing={0.36}
        intensity={bloomIntensity * 0.85}
        radius={0.54}
      />
      {useSmaa ? (
        <SMAA
          preset={isUltra ? SMAAPreset.ULTRA : SMAAPreset.HIGH}
          edgeDetectionMode={EdgeDetectionMode.COLOR}
        />
      ) : (
        <></>
      )}
    </EffectComposer>
  );
}
