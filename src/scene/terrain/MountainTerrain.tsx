import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * Sky Dome with smooth vertical atmospheric gradient (Night / Sunset / Day)
 * + Twinkling starfield + Tam Đảo layered misty mountain ridges + Valley distant town lights!
 */
export function MountainTerrain() {
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const valleyLightsRef = useRef<THREE.InstancedMesh>(null);
  const starsMatRef = useRef<THREE.PointsMaterial>(null);

  const skyUniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(LIGHTING_CONFIGS.night.skyTop) },
      uMid: { value: new THREE.Color(LIGHTING_CONFIGS.night.skyMid) },
      uBottom: { value: new THREE.Color(LIGHTING_CONFIGS.night.skyBottom) },
    }),
    []
  );

  // Target colors for smooth mood transitions
  const targetTop = useMemo(() => new THREE.Color(), []);
  const targetMid = useMemo(() => new THREE.Color(), []);
  const targetBottom = useMemo(() => new THREE.Color(), []);

  useFrame((_, delta) => {
    const cfg = LIGHTING_CONFIGS[lightingMood];
    const t = Math.min(1, delta * 2.6);
    targetTop.set(cfg.skyTop);
    targetMid.set(cfg.skyMid);
    targetBottom.set(cfg.skyBottom);
    skyUniforms.uTop.value.lerp(targetTop, t);
    skyUniforms.uMid.value.lerp(targetMid, t);
    skyUniforms.uBottom.value.lerp(targetBottom, t);

    if (starsMatRef.current) {
      starsMatRef.current.opacity = THREE.MathUtils.lerp(
        starsMatRef.current.opacity,
        cfg.starsOpacity,
        t
      );
    }
  });

  // Procedural sloped mountainside terrain mesh (rises steeply behind amphitheater, drops into cliff valley behind stage!)
  const terrainGeometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(170, 170, 64, 64);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Amphitheater footprint around x in [-10..24], z in [-16..15]
      // Steep Tam Đảo hillside rising toward +X / -Z, dropping off to misty valley toward -X
      let y = -1.6;
      if (x < -10.5) {
        // Dramatic Tam Đảo cliff drop behind stage overlooking the valley!
        const drop = (-10.5 - x) * 0.58;
        y = -1.2 - drop + Math.sin(z * 0.14) * 1.4 + Math.cos(x * 0.12) * 1.1;
      } else if (x > 16) {
        // Mountain slope continuing upward behind top grandstand C
        y = 7.4 + (x - 16) * 0.36 + Math.sin(z * 0.16) * 1.2;
      } else {
        // Under-venue terraced slope connecting cliff to upper ridge
        const frac = (x + 10.5) / 26.5;
        y = -1.2 + frac * frac * 8.2 - 1.1;
      }

      // Flanking hills left/right
      if (Math.abs(z) > 16) {
        const edge = Math.abs(z) - 16;
        y += Math.sin(x * 0.09 + z * 0.08) * 2.6 + (x > 0 ? edge * 0.12 : -edge * 0.16);
      }
      pos.setY(i, y);
    }
    geom.computeVertexNormals();
    return geom;
  }, []);

  // Distant layered Tam Đảo mountain ridge silhouettes across the valley
  const mountainRidges = useMemo(() => {
    const makeRidge = (radius: number, height: number, seed: number) => {
      const pts: THREE.Vector2[] = [];
      const segs = 48;
      pts.push(new THREE.Vector2(-radius, -26));
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = -radius + t * radius * 2;
        const h =
          height *
          (0.45 +
            0.35 * Math.sin(t * Math.PI * 3.2 + seed) +
            0.2 * Math.cos(t * Math.PI * 7.5 + seed * 2.1));
        pts.push(new THREE.Vector2(x, h));
      }
      pts.push(new THREE.Vector2(radius, -26));
      const shape = new THREE.Shape(pts);
      return new THREE.ShapeGeometry(shape);
    };
    return [
      { geom: makeRidge(130, 19, 0.8), pos: [-78, -6, -15] as [number, number, number], rotY: Math.PI / 2, color: '#0E1C31' },
      { geom: makeRidge(155, 29, 2.3), pos: [-106, -4, 0] as [number, number, number], rotY: Math.PI / 2, color: '#0A1526' },
      { geom: makeRidge(130, 22, 4.1), pos: [-22, -4, -84] as [number, number, number], rotY: 0.28, color: '#0C182B' },
    ];
  }, []);

  // Starfield points
  const starsGeometry = useMemo(() => {
    const count = graphicsQuality === 'MOBILE' ? 220 : 520;
    const positions = new Float32Array(count * 3);
    let s = 9001;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967295;
    };
    for (let i = 0; i < count; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(0.18 + rnd() * 0.82);
      const r = 135;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [graphicsQuality]);

  // Twinkling distant valley town lights (visible far left beyond stage cliff!)
  const valleyCount = graphicsQuality === 'MOBILE' ? 90 : 220;
  useEffect(() => {
    const mesh = valleyLightsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let s = 31415;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967295;
    };
    const palette = ['#FFD38A', '#FFF2CC', '#FFA84C', '#93C5FD', '#FDE68A'];
    for (let i = 0; i < valleyCount; i++) {
      const x = -28 - rnd() * 68;
      const z = (rnd() - 0.5) * 105;
      const y = -13 - rnd() * 11;
      dummy.position.set(x, y, z);
      const sc = 0.16 + rnd() * 0.34;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(palette[Math.floor(rnd() * palette.length)]);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [valleyCount]);

  const valleyOpacity = LIGHTING_CONFIGS[lightingMood].valleyLightsOpacity;

  return (
    <group name="MountainTerrainAndSky">
      {/* Procedural Gradient Sky Dome */}
      <mesh scale={[-1, 1, 1]} frustumCulled={false}>
        <sphereGeometry args={[155, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={`
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `}
          fragmentShader={`
            uniform vec3 uTop;
            uniform vec3 uMid;
            uniform vec3 uBottom;
            varying vec3 vWorldPos;
            void main() {
              float h = normalize(vWorldPos).y;
              vec3 col = h > 0.0
                ? mix(uMid, uTop, pow(clamp(h, 0.0, 1.0), 0.62))
                : mix(uMid, uBottom, clamp(-h * 2.5, 0.0, 1.0));
              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>

      {/* Stars */}
      <points geometry={starsGeometry}>
        <pointsMaterial
          ref={starsMatRef}
          color="#E5EEFF"
          size={0.55}
          sizeAttenuation
          transparent
          opacity={0.9}
          depthWrite={false}
        />
      </points>

      {/* Sloped Hillside Terrain */}
      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial
          color={lightingMood === 'day' ? '#364A33' : '#151E18'}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>

      {/* Layered Distant Mountain Silhouettes */}
      {mountainRidges.map((ridge, idx) => (
        <mesh
          key={idx}
          geometry={ridge.geom}
          position={ridge.pos}
          rotation={[0, ridge.rotY, 0]}
        >
          <meshBasicMaterial
            color={lightingMood === 'day' ? '#6D92B5' : lightingMood === 'sunset' ? '#2A223B' : ridge.color}
            side={THREE.DoubleSide}
            fog
          />
        </mesh>
      ))}

      {/* Twinkling Distant Tam Đảo Valley Town Lights */}
      {valleyOpacity > 0.02 && (
        <instancedMesh
          ref={valleyLightsRef}
          args={[undefined, undefined, valleyCount]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.35, 6, 6]} />
          <meshBasicMaterial
            toneMapped={false}
            transparent
            opacity={valleyOpacity}
          />
        </instancedMesh>
      )}
    </group>
  );
}
