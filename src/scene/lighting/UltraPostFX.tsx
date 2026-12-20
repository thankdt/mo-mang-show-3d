import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, SMAA } from '@react-three/postprocessing';
import { EdgeDetectionMode, ShaderPass, SMAAPreset } from 'postprocessing';

/**
 * Lazy-loaded ULTRA-tier postprocessing pipeline (`@react-three/postprocessing` + `postprocessing` = 158 KB).
 * Keeping this in a separate async chunk means default PC (HIGH) & Mobile visitors NEVER download or parse
 * the 158 KB postprocessing library on initial page load!
 */
export function UltraPostFX({
  bloomThreshold,
  bloomIntensity,
}: {
  bloomThreshold: number;
  bloomIntensity: number;
}) {
  const { gl } = useThree();
  const isApplePlatform = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent || '');
  }, []);
  const composerMsaa = isApplePlatform ? 0 : 4;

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
        levels={7}
        resolutionScale={0.75}
        luminanceThreshold={bloomThreshold}
        luminanceSmoothing={0.36}
        intensity={bloomIntensity * 0.82}
        radius={0.54}
      />
      <SMAA preset={SMAAPreset.ULTRA} edgeDetectionMode={EdgeDetectionMode.COLOR} />
    </EffectComposer>
  );
}
