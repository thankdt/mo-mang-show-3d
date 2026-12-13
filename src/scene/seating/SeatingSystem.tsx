import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueTextures } from '@/scene/textures/useVenueTextures';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { SeatModelType, SeatRecord, SeatStatus } from '@/types/venue';

interface ExtractedMeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  isPrimaryBody: boolean;
}

/**
 * Extracts merged world-baked sub-meshes from a loaded GLB asset, separating
 * the primary seat shell/cushion (which receives per-instance color & raycasting)
 * from structural metal legs/frames.
 */
function extractModelParts(scene: THREE.Object3D, primaryNames: string[]): ExtractedMeshPart[] {
  const parts: ExtractedMeshPart[] = [];
  scene.updateMatrixWorld(true);
  let meshIdx = 0;

  scene.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      const srcMat = (mesh.material as THREE.MeshStandardMaterial) ?? new THREE.MeshStandardMaterial();
      const mat = srcMat.clone();
      const matName = mat.name || mesh.name || '';
      const isPrimary =
        meshIdx === 0 || primaryNames.some((n) => matName.toLowerCase().includes(n.toLowerCase()));
      // White base color on primary body so Three.js instanceColor multiplies accurately!
      if (isPrimary) {
        mat.color = new THREE.Color('#FFFFFF');
      }
      parts.push({ geometry: geo, material: mat, isPrimaryBody: isPrimary });
      meshIdx++;
    }
  });
  return parts;
}

const REALISTIC_BASE_COLORS: Record<SeatModelType, string> = {
  'orange-shell': '#CC4814',
  'white-ornate': '#D8D1C4',
  'director-fold': '#252A33',
  'bench-cushion': '#CCD5EC', // tinted cleanly with indigo floral texture map!
  'hammock-beanbag': '#9E3446',
};

function computeSeatColor(
  seat: SeatRecord,
  status: SeatStatus,
  isInCart: boolean,
  isActive: boolean,
  isHovered: boolean,
  viewMode: 'realistic' | 'ticket'
): THREE.Color {
  const col = new THREE.Color();

  if (viewMode === 'ticket') {
    col.set(TIER_META[seat.tier].color);
  } else if (seat.seatType === 'hammock-beanbag' && seat.realisticAccentHex) {
    col.set(seat.realisticAccentHex);
  } else {
    col.set(REALISTIC_BASE_COLORS[seat.seatType]);
  }

  if (status === 'sold') {
    col.multiplyScalar(0.28);
  } else if (status === 'unavailable') {
    col.set('#22262E');
  } else if (status === 'reserved' && !isInCart) {
    col.lerp(new THREE.Color('#8C6A2E'), 0.45);
  }

  if (isInCart) {
    col.lerp(new THREE.Color('#F9DE91'), viewMode === 'ticket' ? 0.55 : 0.42);
  } else if (isActive) {
    col.lerp(new THREE.Color('#FFF1B8'), 0.32);
  } else if (isHovered) {
    col.lerp(new THREE.Color('#FFFFFF'), 0.3);
  }

  return col;
}

interface SeatGroupInstancedProps {
  seatType: SeatModelType;
  seats: SeatRecord[];
  parts: ExtractedMeshPart[];
  statuses: Record<string, SeatStatus>;
  cartSet: Set<string>;
  activeSeatId: string | null;
  hoveredSeatId: string | null;
  viewMode: 'realistic' | 'ticket';
  b4CushionMap?: THREE.Texture;
  onSeatClick: (seatId: string) => void;
  onSeatDoubleClick: (seatId: string) => void;
  onSeatHover: (seatId: string | null) => void;
}

function SeatGroupInstanced({
  seatType,
  seats,
  parts,
  statuses,
  cartSet,
  activeSeatId,
  hoveredSeatId,
  viewMode,
  b4CushionMap,
  onSeatClick,
  onSeatDoubleClick,
  onSeatHover,
}: SeatGroupInstancedProps) {
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);

  // Apply B4 indigo floral texture map on bench-cushion parts
  useEffect(() => {
    if (seatType !== 'bench-cushion' || !b4CushionMap) return;
    parts.forEach((p) => {
      if (p.isPrimaryBody) {
        p.material.map = viewMode === 'realistic' ? b4CushionMap : null;
        p.material.needsUpdate = true;
      }
    });
  }, [seatType, parts, b4CushionMap, viewMode]);

  // Write static instance transform matrices once per seat list
  useEffect(() => {
    const dummy = new THREE.Object3D();
    meshRefs.current.forEach((mesh) => {
      if (!mesh) return;
      seats.forEach((seat, idx) => {
        dummy.position.set(seat.position.x, seat.position.y, seat.position.z);
        dummy.rotation.set(0, seat.yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [seats, parts]);

  // Update per-instance colors smoothly whenever status / cart / hover / viewMode changes
  useEffect(() => {
    meshRefs.current.forEach((mesh, pIdx) => {
      const part = parts[pIdx];
      if (!mesh || !part || !part.isPrimaryBody) return;
      seats.forEach((seat, idx) => {
        const status = statuses[seat.id] ?? 'available';
        const isInCart = cartSet.has(seat.id);
        const col = computeSeatColor(
          seat,
          status,
          isInCart,
          activeSeatId === seat.id,
          hoveredSeatId === seat.id,
          viewMode
        );
        mesh.setColorAt(idx, col);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [seats, parts, statuses, cartSet, activeSeatId, hoveredSeatId, viewMode]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
      onSeatClick(seats[e.instanceId].id);
    }
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
      onSeatDoubleClick(seats[e.instanceId].id);
    }
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
      onSeatHover(seats[e.instanceId].id);
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    onSeatHover(null);
    document.body.style.cursor = 'auto';
  };

  if (seats.length === 0) return null;

  return (
    <group name={`Seating_${seatType}`}>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`${seatType}_${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, seats.length]}
          castShadow={pIdx === 0}
          receiveShadow
          onClick={pIdx === 0 ? handleClick : undefined}
          onDoubleClick={pIdx === 0 ? handleDoubleClick : undefined}
          onPointerMove={pIdx === 0 ? handlePointerMove : undefined}
          onPointerOut={pIdx === 0 ? handlePointerOut : undefined}
        />
      ))}
    </group>
  );
}

/**
 * Full 868-Seat Interactive 3D InstancedMesh System with 5 GLB Chair Assets,
 * Raycasting, Status Halos (Gold Cart / Active / Sold / Reserved Markers) & Floating Hover Tooltip.
 */
export function SeatingSystem() {
  const textures = useVenueTextures();
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const hoveredSeatId = useVenueStore((s) => s.hoveredSeatId);
  const renderViewMode = useVenueStore((s) => s.renderViewMode);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setHoveredSeat = useVenueStore((s) => s.setHoveredSeat);

  const orangeGltf = useGLTF(assetUrl('models/chair-orange-shell.glb'));
  const whiteGltf = useGLTF(assetUrl('models/chair-white-ornate.glb'));
  const foldGltf = useGLTF(assetUrl('models/chair-director-fold.glb'));
  const beanGltf = useGLTF(assetUrl('models/beanbag-cushion.glb'));
  const benchGltf = useGLTF(assetUrl('models/bench-cushion-unit.glb'));

  const modelParts = useMemo(() => {
    const map = {
      'orange-shell': extractModelParts(orangeGltf.scene, ['OrangeShellPlastic', 'Shell']),
      'white-ornate': extractModelParts(whiteGltf.scene, ['WhitePainted']),
      'director-fold': extractModelParts(foldGltf.scene, ['DarkCharcoalCanvas']),
      'hammock-beanbag': extractModelParts(beanGltf.scene, ['BeanbagFabric']),
      'bench-cushion': extractModelParts(benchGltf.scene, ['IndigoBenchFabric']),
    };
    // Refine PBR material response per seat material (satin shell, painted iron, matte velvet/canvas)
    map['orange-shell'].forEach((p) => {
      if (p.isPrimaryBody) {
        p.material.roughness = 0.36;
        p.material.metalness = 0.04;
      }
    });
    map['white-ornate'].forEach((p) => {
      if (p.isPrimaryBody) {
        p.material.roughness = 0.44;
        p.material.metalness = 0.22;
      }
    });
    map['director-fold'].forEach((p) => {
      if (p.isPrimaryBody) {
        p.material.roughness = 0.88;
        p.material.metalness = 0.02;
      }
    });
    map['hammock-beanbag'].forEach((p) => {
      if (p.isPrimaryBody) {
        p.material.roughness = 0.94;
        p.material.metalness = 0.0;
      }
    });
    return map;
  }, [orangeGltf.scene, whiteGltf.scene, foldGltf.scene, beanGltf.scene, benchGltf.scene]);

  // Single-draw-call Ambient Occlusion Contact Shadows grounding ALL 868 seats onto wooden decks!
  const seatShadowRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = seatShadowRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    ALL_SEATS.forEach((s, i) => {
      const sz =
        s.seatType === 'hammock-beanbag'
          ? 1.06
          : s.seatType === 'bench-cushion'
            ? 0.96
            : 0.84;
      dummy.position.set(s.position.x, s.position.y + 0.008, s.position.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(sz, sz, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  // Partition all 868 seats cleanly into 5 arrays by seat model type
  const seatsByType = useMemo(() => {
    const groups: Record<SeatModelType, SeatRecord[]> = {
      'orange-shell': [],
      'white-ornate': [],
      'director-fold': [],
      'hammock-beanbag': [],
      'bench-cushion': [],
    };
    for (const s of ALL_SEATS) {
      groups[s.seatType].push(s);
    }
    return groups;
  }, []);

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);

  // Subtle status indicator rings for sold / reserved seats (never relying purely on chair color!)
  const soldSeats = useMemo(
    () => ALL_SEATS.filter((s) => statuses[s.id] === 'sold' || statuses[s.id] === 'reserved'),
    [statuses]
  );
  const soldMarkerRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = soldMarkerRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    soldSeats.forEach((s, i) => {
      dummy.position.set(s.position.x, s.position.y + 0.04, s.position.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      col.set(statuses[s.id] === 'sold' ? '#991B1B' : '#D97706');
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [soldSeats, statuses]);

  // Animated champagne-gold halo rings for Active & Cart seats
  const haloGroupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!haloGroupRef.current) return;
    const pulse = 1 + Math.sin(clock.getElapsedTime() * 3.2) * 0.06;
    haloGroupRef.current.children.forEach((c) => {
      c.scale.set(pulse, 1, pulse);
    });
  });

  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const activeShow = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  const highlightedIds = useMemo(() => {
    const ids = new Set(cartSeatIds);
    if (activeSeatId) ids.add(activeSeatId);
    return Array.from(ids);
  }, [cartSeatIds, activeSeatId]);

  return (
    <group name="SeatingSystem868">
      {(Object.keys(seatsByType) as SeatModelType[]).map((seatType) => (
        <SeatGroupInstanced
          key={seatType}
          seatType={seatType}
          seats={seatsByType[seatType]}
          parts={modelParts[seatType]}
          statuses={statuses}
          cartSet={cartSet}
          activeSeatId={activeSeatId}
          hoveredSeatId={hoveredSeatId}
          viewMode={renderViewMode}
          b4CushionMap={textures.b4CushionMap}
          onSeatClick={(id) => focusSeat(id, false)}
          onSeatDoubleClick={(id) => enterSeatView(id)}
          onSeatHover={setHoveredSeat}
        />
      ))}

      {/* Single-Draw-Call Contact Shadows (AO) Grounding ALL 868 Seats onto Wood & Stone Decks */}
      <instancedMesh
        ref={seatShadowRef}
        args={[undefined, undefined, ALL_SEATS.length]}
        frustumCulled={false}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={textures.contactShadowMap}
          transparent
          opacity={0.58}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Non-Color-Only Floor Status Rings for Sold / Reserved Seats */}
      {soldSeats.length > 0 && (
        <instancedMesh
          ref={soldMarkerRef}
          args={[undefined, undefined, soldSeats.length]}
          key={`sold_${soldSeats.length}`}
        >
          <ringGeometry args={[0.24, 0.31, 16]} />
          <meshBasicMaterial transparent opacity={0.78} side={THREE.DoubleSide} />
        </instancedMesh>
      )}

      {/* Glowing Champagne-Gold Selection & Cart Halo Rings */}
      <group ref={haloGroupRef}>
        {highlightedIds.map((id) => {
          const seat = SEATS_BY_ID[id];
          if (!seat) return null;
          const isInCart = cartSet.has(id);
          const color = isInCart ? '#F9DE91' : '#FFFFFF';
          return (
            <group key={id} position={[seat.position.x, seat.position.y + 0.05, seat.position.z]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.31, 0.40, 28]} />
                <meshBasicMaterial
                  color={color}
                  side={THREE.DoubleSide}
                  toneMapped={false}
                />
              </mesh>
              {/* Soft vertical glow pin when not sitting in that exact seat */}
              {!(cameraMode === 'seat-view' && activeSeatId === id) && (
                <mesh position={[0, 1.15, 0]}>
                  <octahedronGeometry args={[0.09, 0]} />
                  <meshStandardMaterial
                    color={isInCart ? '#F9DE91' : TIER_META[seat.tier].color}
                    emissive={isInCart ? '#E8B951' : TIER_META[seat.tier].color}
                    emissiveIntensity={2.2}
                    toneMapped={false}
                  />
                </mesh>
              )}
            </group>
          );
        })}
      </group>

      {/* Crisp Floating Hover Seat Tooltip (hidden while sitting inside Seat View) */}
      {hoveredSeat && cameraMode !== 'seat-view' && (
        <Html
          position={[hoveredSeat.position.x, hoveredSeat.position.y + 1.45, hoveredSeat.position.z]}
          center
          style={{ pointerEvents: 'none' }}
        >
          <div className="glass-panel rounded-lg px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-glass border border-[#E8B951]/45">
            <div className="flex items-center gap-1.5 font-semibold text-[#F9DE91]">
              <span
                className="inline-block w-2 h-2 rounded-full"
                style={{ backgroundColor: TIER_META[hoveredSeat.tier].color }}
              />
              <span>Ghế {hoveredSeat.id}</span>
              <span className="text-[#A1A8B3] font-normal">• {hoveredSeat.tier}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-[10px] text-[#E5E7EB] mt-0.5">
              <span>{activeShow.tierPrices[hoveredSeat.tier].toLocaleString('vi-VN')}đ</span>
              <span className="text-[#A1A8B3]">
                {cartSet.has(hoveredSeat.id)
                  ? 'Trong giỏ'
                  : (statuses[hoveredSeat.id] ?? 'available') === 'available'
                    ? 'Còn trống'
                    : statuses[hoveredSeat.id] === 'sold'
                      ? 'Đã bán'
                      : 'Đang giữ'}
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

useGLTF.preload(assetUrl('models/chair-orange-shell.glb'));
useGLTF.preload(assetUrl('models/chair-white-ornate.glb'));
useGLTF.preload(assetUrl('models/chair-director-fold.glb'));
useGLTF.preload(assetUrl('models/beanbag-cushion.glb'));
useGLTF.preload(assetUrl('models/bench-cushion-unit.glb'));
