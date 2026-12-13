import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * V3.0 Tam Đảo Mountain Valley Terrain aligned to real venue orientation:
 * -Z (North behind stage) & -X (West below A3 cliff net & B7-B12 glass balcony) drop sharply
 * into the misty Tam Đảo valley with distant glowing town lights & layered mountain ridges!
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

  // Hillside terrain dropping sharply into valley behind stage (-Z < -10.5) & left cliff (-X < -13)
  const terrainGeometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(180, 180, 64, 64);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let y = -1.4;
      if (z < -10.2) {
        // Dramatic Tam Đảo cliff drop behind stage overlooking the town & mist!
        const drop = (-10.2 - z) * 0.62;
        y = -1.4 - drop + Math.sin(x * 0.12) * 1.5;
      } else if (x < -16.5 && z < 4) {
        // Steep valley drop off the left cliff edge beside A3/B7-B12
        const drop = (-16.5 - x) * 0.55;
        y = -1.2 - drop + Math.cos(z * 0.14) * 1.2;
      } else if (z > 10.5 || x > 15.0) {
        // Mountain hillside rising naturally behind E5 and D10
        const riseZ = Math.max(0, z - 10.5) * 0.34;
        const riseX = Math.max(0, x - 15.0) * 0.36;
        y = 4.2 + riseZ + riseX + Math.sin(x * 0.1 + z * 0.1) * 1.2;
      } else {
        // Gentle under-structure terrain beneath U-shaped decks
        const slopeZ = Math.max(0, (z + 6) / 18) * 2.2;
        const slopeX = Math.max(0, (x - 5) / 14) * 2.4;
        y = -1.4 + slopeZ + slopeX;
      }
      pos.setY(i, y);
    }
    geom.computeVertexNormals();
    return geom;
  }, []);

  // Layered distant Tam Đảo ridges framing the North (-Z) and West (-X) valley horizons
  const mountainRidges = useMemo(() => {
    const makeRidge = (radius: number, height: number, seed: number) => {
      const pts: THREE.Vector2[] = [];
      const segs = 48;
      pts.push(new THREE.Vector2(-radius, -30));
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = -radius + t * radius * 2;
        const h =
          height *
          (0.45 +
            0.35 * Math.sin(t * Math.PI * 3.1 + seed) +
            0.2 * Math.cos(t * Math.PI * 7.2 + seed * 1.9));
        pts.push(new THREE.Vector2(x, h));
      }
      pts.push(new THREE.Vector2(radius, -30));
      return new THREE.ShapeGeometry(new THREE.Shape(pts));
    };
    return [
      { geom: makeRidge(145, 22, 0.7), pos: [0, -6, -86] as [number, number, number], rotY: 0, color: '#14294A' },
      { geom: makeRidge(165, 32, 2.2), pos: [0, -5, -112] as [number, number, number], rotY: 0, color: '#0F203D' },
      { geom: makeRidge(140, 24, 3.8), pos: [-88, -6, -10] as [number, number, number], rotY: Math.PI / 2, color: '#122444' },
    ];
  }, []);

  const starsGeometry = useMemo(() => {
    const count = graphicsQuality === 'MOBILE' ? 200 : 500;
    const positions = new Float32Array(count * 3);
    let s = 9001;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967295;
    };
    for (let i = 0; i < count; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(0.18 + rnd() * 0.82);
      const r = 138;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [graphicsQuality]);

  // Distant twinkling Tam Đảo town & homestay lights visible below the cliff (-Z & -X, photos 14, 16, 51!)
  const valleyCount = graphicsQuality === 'MOBILE' ? 95 : 230;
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
    const palette = ['#FFD38A', '#FFF2CC', '#FFA84C', '#7DD3FC', '#FDE68A'];
    for (let i = 0; i < valleyCount; i++) {
      const onWest = i % 3 === 0;
      const x = onWest ? -26 - rnd() * 58 : (rnd() - 0.5) * 110;
      const z = onWest ? -55 + rnd() * 68 : -24 - rnd() * 68;
      const y = -11 - rnd() * 14;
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
      <mesh scale={[-1, 1, 1]} frustumCulled={false}>
        <sphereGeometry args={[158, 32, 24]} />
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
                ? mix(uMid, uTop, pow(clamp(h, 0.0, 1.0), 0.52))
                : mix(uMid, uBottom, clamp(-h * 2.2, 0.0, 1.0));
              // Subtle jewel-box twilight glow along the North (-Z) Tam Đảo mountain horizon (exact from photo 2620!)
              float northGlow = smoothstep(0.1, 0.9, -normalize(vWorldPos).z) * exp(-abs(h - 0.03) * 7.0);
              col += vec3(0.14, 0.12, 0.22) * northGlow;
              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>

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

      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial
          color={lightingMood === 'day' ? '#3B5237' : '#141D17'}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>

      {mountainRidges.map((ridge, idx) => (
        <mesh key={idx} geometry={ridge.geom} position={ridge.pos} rotation={[0, ridge.rotY, 0]}>
          <meshBasicMaterial
            color={lightingMood === 'day' ? '#6D92B5' : lightingMood === 'sunset' ? '#2A223B' : ridge.color}
            side={THREE.DoubleSide}
            fog
          />
        </mesh>
      ))}

      {valleyOpacity > 0.02 && (
        <instancedMesh
          ref={valleyLightsRef}
          args={[undefined, undefined, valleyCount]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.36, 6, 6]} />
          <meshBasicMaterial toneMapped={false} transparent opacity={valleyOpacity} />
        </instancedMesh>
      )}
    </group>
  );
}
