import { useCallback, useEffect, useMemo, useRef } from 'react';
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
  'orange-shell': '#EB5E22',
  'white-ornate': '#EFE8DC',
  'director-fold': '#262B35',
  'bench-cushion': '#D0D8F0', // tinted cleanly with indigo floral texture map!
  'hammock-beanbag': '#C98A26',
};

// Authentic warm alpine velvet/canvas beanbag palette (mustard gold, deep crimson, terracotta, sage-olive — Photos 6, 7, 10!)
const BEANBAG_PALETTE = ['#C88A1E', '#9B2D3A', '#BD5626', '#CFA034', '#8B2635', '#5C6B3C'];

/** Maps every single seat in the 876-seat venue to its canonical hoverable & zoomable Zone Preset ID */
function seatToZonePresetId(seat: SeatRecord): string {
  if (seat.groupCode === 'A1' || seat.groupCode === 'A2' || seat.groupCode === 'LV') return 'zone-a1-a2';
  if (seat.groupCode === 'A3') return 'zone-a3';
  if (seat.groupCode === 'A4' || seat.groupCode === 'A5' || seat.groupCode === 'A6') return 'zone-a4-a5';
  if (seat.groupCode === 'A7' || seat.groupCode === 'A8' || seat.groupCode === 'A9') return 'zone-a7-a9';
  if (seat.section === 'B') return 'zone-b';
  if (seat.section === 'C') return 'zone-c';
  if (seat.section === 'D') return 'zone-d';
  return 'zone-e';
}

const ZONE_HOVER_META: Record<
  string,
  { title: string; subtitle: string; badgePos: [number, number, number] }
> = {
  'zone-a1-a2': {
    title: 'Khu A1–A2 & Lưới Võng',
    subtitle: 'VVIP chính diện sân khấu',
    badgePos: [0.6, 2.35, 2.1],
  },
  'zone-a3': {
    title: 'Khu Lưới Võng A3',
    subtitle: 'Gối lười vách thung lũng',
    badgePos: [-10.3, 1.95, -9.4],
  },
  'zone-a4-a5': {
    title: 'Khu A4–A6',
    subtitle: 'Hành lang ghế trắng & quầy Bar',
    badgePos: [-10.6, 2.15, -5.8],
  },
  'zone-a7-a9': {
    title: 'Khu A7–A9',
    subtitle: 'Cánh phải sân khấu • Mơ Màng Coffee',
    badgePos: [6.2, 2.2, -8.8],
  },
  'zone-b': {
    title: 'Khu B (B1–B12)',
    subtitle: 'Khán đài dưới bầu trời đèn lồng',
    badgePos: [0.5, 3.45, 7.2],
  },
  'zone-c': {
    title: 'Khu C (Tầng trên)',
    subtitle: 'Nhìn ngang toàn cảnh sân khấu',
    badgePos: [10.1, 5.5, -17.1],
  },
  'zone-d': {
    title: 'Khu D (Khán đài mái che)',
    subtitle: '8 bậc ghế cam cao thoáng',
    badgePos: [12.6, 6.95, -7.2],
  },
  'zone-e': {
    title: 'Khu E (Tầng 2–3 mái che)',
    subtitle: 'Khán đài cao toàn cảnh • E0–E12',
    badgePos: [0.5, 7.65, 8.6],
  },
};

function isSeatInActiveZone(
  seat: SeatRecord,
  activeZoneId: string,
  filterZone: string
): boolean {
  switch (activeZoneId) {
    case 'zone-a1-a2':
      return seat.groupCode === 'A1' || seat.groupCode === 'A2' || seat.groupCode === 'LV';
    case 'zone-a3':
      return seat.groupCode === 'A3';
    case 'zone-a4-a5':
      return seat.groupCode === 'A4' || seat.groupCode === 'A5' || seat.groupCode === 'A6';
    case 'zone-a7-a9':
      return seat.groupCode === 'A7' || seat.groupCode === 'A8' || seat.groupCode === 'A9';
    case 'zone-b':
      return seat.section === 'B';
    case 'zone-c':
      return seat.section === 'C';
    case 'zone-d':
      return seat.section === 'D';
    case 'zone-e':
      return seat.section === 'E';
    default:
      break;
  }
  if (filterZone && filterZone !== 'ALL') {
    return seat.zoneLabel === filterZone;
  }
  return false;
}

function hasActiveZoneHighlight(activeZoneId: string, filterZone: string): boolean {
  if (activeZoneId.startsWith('zone-')) {
    return true;
  }
  return Boolean(filterZone && filterZone !== 'ALL');
}

function createSoftGlowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 246, 206, 0.95)');
  g.addColorStop(0.38, 'rgba(255, 214, 112, 0.52)');
  g.addColorStop(0.75, 'rgba(245, 178, 62, 0.16)');
  g.addColorStop(1.0, 'rgba(245, 178, 62, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function computeSeatColor(
  seat: SeatRecord,
  status: SeatStatus,
  isInCart: boolean,
  isActive: boolean,
  isHovered: boolean,
  viewMode: 'realistic' | 'ticket',
  zoneHighlightActive: boolean,
  isInHighlightedZone: boolean
): THREE.Color {
  const col = new THREE.Color();

  if (viewMode === 'ticket') {
    col.set(TIER_META[seat.tier].color);
  } else if (seat.seatType === 'hammock-beanbag') {
    col.set(seat.realisticAccentHex ?? BEANBAG_PALETTE[seat.seatNumber % BEANBAG_PALETTE.length]);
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

  // Highlight selected zone rows brightly & gently dim non-selected zones for instant visual clarity!
  if (zoneHighlightActive) {
    if (isInHighlightedZone) {
      if (status === 'available' || isInCart) {
        col.lerp(new THREE.Color('#FFF2BD'), 0.48);
        col.multiplyScalar(1.24);
      } else {
        col.lerp(new THREE.Color('#FFE09A'), 0.14);
      }
    } else if (!isInCart && !isActive && !isHovered) {
      col.multiplyScalar(0.54);
    }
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
  zoneHighlightActive: boolean;
  highlightedZoneSeatIds: Set<string>;
  b4CushionMap?: THREE.Texture;
  onSeatClick: (seatId: string) => void;
  onSeatDoubleClick: (seatId: string) => void;
  onSeatHover: (seatId: string | null) => void;
  interactive: boolean;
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
  zoneHighlightActive,
  highlightedZoneSeatIds,
  b4CushionMap,
  onSeatClick,
  onSeatDoubleClick,
  onSeatHover,
  interactive,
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
        if (seat.groupCode === 'LV') {
          dummy.scale.set(1.16, 1.05, 1.22);
        } else {
          dummy.scale.setScalar(1);
        }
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
          viewMode,
          zoneHighlightActive,
          highlightedZoneSeatIds.has(seat.id)
        );
        mesh.setColorAt(idx, col);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [
    seats,
    parts,
    statuses,
    cartSet,
    activeSeatId,
    hoveredSeatId,
    viewMode,
    zoneHighlightActive,
    highlightedZoneSeatIds,
  ]);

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
          frustumCulled={false}
          castShadow={pIdx === 0}
          receiveShadow
          onClick={interactive && pIdx === 0 ? handleClick : undefined}
          onDoubleClick={interactive && pIdx === 0 ? handleDoubleClick : undefined}
          onPointerMove={interactive && pIdx === 0 ? handlePointerMove : undefined}
          onPointerOut={interactive && pIdx === 0 ? handlePointerOut : undefined}
        />
      ))}
    </group>
  );
}

/**
 * Full 868-Seat Interactive 3D InstancedMesh System with 5 GLB Chair Assets,
 * Raycasting, Status Halos (Gold Cart / Active / Sold / Reserved Markers) & Floating Hover Tooltip.
 */
export function SeatingSystem({ interactive = true }: { interactive?: boolean }) {
  const textures = useVenueTextures();
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const hoveredSeatId = useVenueStore((s) => s.hoveredSeatId);
  const hoveredZoneId = useVenueStore((s) => s.hoveredZoneId);
  const renderViewMode = useVenueStore((s) => s.renderViewMode);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const filterZone = useVenueStore((s) => s.filterZone);
  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setHoveredSeat = useVenueStore((s) => s.setHoveredSeat);
  const setHoveredZoneId = useVenueStore((s) => s.setHoveredZoneId);
  const goToPreset = useVenueStore((s) => s.goToPreset);

  // Broad overview mode = hovering any zone illuminates that entire zone & reveals a clickable Zone Name badge!
  // Once inside a zone (`activePresetId.startsWith('zone-')`), clicking chairs directly selects seats to buy.
  const isBroadOverview =
    cameraMode === 'overview' &&
    (activePresetId === 'overview' || activePresetId === 'stage' || activePresetId === 'top-down');

  const hoverClearTimerRef = useRef<number | null>(null);
  const cancelHoverClear = useCallback(() => {
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current);
      hoverClearTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelHoverClear();
  }, [cancelHoverClear]);

  const handleSeatHover = useCallback(
    (seatId: string | null) => {
      cancelHoverClear();
      if (!seatId) {
        setHoveredSeat(null);
        // Short grace period so the user can move smoothly from chairs onto the floating Zone Name badge to click it!
        hoverClearTimerRef.current = window.setTimeout(() => {
          setHoveredZoneId(null);
          hoverClearTimerRef.current = null;
        }, 260);
        return;
      }

      setHoveredSeat(seatId);
      const seat = SEATS_BY_ID[seatId];
      if (!seat || cameraMode === 'seat-view') return;
      const seatZone = seatToZonePresetId(seat);
      if (isBroadOverview || seatZone !== activePresetId) {
        setHoveredZoneId(seatZone);
      } else {
        setHoveredZoneId(null);
      }
    },
    [cancelHoverClear, setHoveredSeat, setHoveredZoneId, cameraMode, isBroadOverview, activePresetId]
  );

  const handleSeatClick = useCallback(
    (seatId: string) => {
      const seat = SEATS_BY_ID[seatId];
      if (seat && isBroadOverview) {
        // Stage 1 (Overview): clicking a hovered zone zooms straight into that zone's seat-picking camera!
        cancelHoverClear();
        goToPreset(seatToZonePresetId(seat));
        return;
      }
      // Stage 2 (Inside Zone / Free Explore): select the exact chair to inspect or add to booking cart!
      focusSeat(seatId, false);
    },
    [isBroadOverview, cancelHoverClear, goToPreset, focusSeat]
  );

  const glowDiscTex = useMemo(() => createSoftGlowDiscTexture(), []);
  useEffect(() => {
    return () => {
      glowDiscTex.dispose();
    };
  }, [glowDiscTex]);

  // Effective illuminated zone: hovered zone takes immediate live priority, else active zone preset / filter!
  const effectiveZoneId = hoveredZoneId ?? activePresetId;
  const zoneHighlightActive =
    cameraMode !== 'seat-view' && hasActiveZoneHighlight(effectiveZoneId, filterZone);

  const highlightedZoneSeats = useMemo(() => {
    if (!zoneHighlightActive) return [];
    return ALL_SEATS.filter((seat) => isSeatInActiveZone(seat, effectiveZoneId, filterZone));
  }, [zoneHighlightActive, effectiveZoneId, filterZone]);

  const highlightedZoneSeatIds = useMemo(
    () => new Set(highlightedZoneSeats.map((s) => s.id)),
    [highlightedZoneSeats]
  );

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

  // Luminous zone-row highlight rings, floor glow pads & soft seat-back light aura (3 GPU draw calls, zero realloc!)
  const zoneRingRef = useRef<THREE.InstancedMesh>(null);
  const zoneFloorGlowRef = useRef<THREE.InstancedMesh>(null);
  const zoneSeatAuraRef = useRef<THREE.InstancedMesh>(null);
  const zoneRingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const zoneFloorGlowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const zoneSeatAuraMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useEffect(() => {
    const ringMesh = zoneRingRef.current;
    const floorMesh = zoneFloorGlowRef.current;
    const auraMesh = zoneSeatAuraRef.current;
    const count = highlightedZoneSeats.length;

    if (ringMesh) ringMesh.count = count;
    if (floorMesh) floorMesh.count = count;
    if (auraMesh) auraMesh.count = count;
    if (count === 0) return;

    const dummy = new THREE.Object3D();
    const ringCol = new THREE.Color();
    const glowCol = new THREE.Color();
    const hadRingColor = Boolean(ringMesh?.instanceColor);
    const hadFloorColor = Boolean(floorMesh?.instanceColor);
    const hadAuraColor = Boolean(auraMesh?.instanceColor);

    highlightedZoneSeats.forEach((s, i) => {
      const st = statuses[s.id] ?? 'available';
      const isAvail = st === 'available' || cartSet.has(s.id);
      const isBean = s.seatType === 'hammock-beanbag';
      const ringScale = isBean ? 1.24 : s.seatType === 'bench-cushion' ? 1.1 : 1.0;

      // 1. Crisp luminous floor halo ring around each seat base
      if (ringMesh) {
        dummy.position.set(s.position.x, s.position.y + 0.048, s.position.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(ringScale, ringScale, 1);
        dummy.updateMatrix();
        ringMesh.setMatrixAt(i, dummy.matrix);
        ringCol.set(isAvail ? '#FFE89E' : st === 'sold' ? '#B84A4A' : '#E09A3A');
        ringMesh.setColorAt(i, ringCol);
      }

      // 2. Soft radiant golden glow pool illuminating the deck under every highlighted row
      if (floorMesh) {
        const padSz = isBean ? 1.38 : 1.12;
        dummy.position.set(s.position.x, s.position.y + 0.032, s.position.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(padSz, padSz, 1);
        dummy.updateMatrix();
        floorMesh.setMatrixAt(i, dummy.matrix);
        glowCol.set(isAvail ? '#FFD572' : '#7A3030');
        floorMesh.setColorAt(i, glowCol);
      }

      // 3. Soft warm upward glow veil bathing the chair backrest & cushion so the whole row visibly shines!
      if (auraMesh) {
        dummy.position.set(s.position.x, s.position.y + (isBean ? 0.34 : 0.56), s.position.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(isBean ? 1.05 : 0.82, isBean ? 1.05 : 0.82, 1);
        dummy.updateMatrix();
        auraMesh.setMatrixAt(i, dummy.matrix);
        glowCol.set(isAvail ? '#FFE8A6' : '#5E2424');
        auraMesh.setColorAt(i, glowCol);
      }
    });

    if (ringMesh) {
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
      if (!hadRingColor && zoneRingMatRef.current) zoneRingMatRef.current.needsUpdate = true;
    }
    if (floorMesh) {
      floorMesh.instanceMatrix.needsUpdate = true;
      if (floorMesh.instanceColor) floorMesh.instanceColor.needsUpdate = true;
      if (!hadFloorColor && zoneFloorGlowMatRef.current) zoneFloorGlowMatRef.current.needsUpdate = true;
    }
    if (auraMesh) {
      auraMesh.instanceMatrix.needsUpdate = true;
      if (auraMesh.instanceColor) auraMesh.instanceColor.needsUpdate = true;
      if (!hadAuraColor && zoneSeatAuraMatRef.current) zoneSeatAuraMatRef.current.needsUpdate = true;
    }
  }, [highlightedZoneSeats, statuses, cartSet]);

  // Animated champagne-gold halo rings for Active & Cart seats + gentle breathing shimmer on highlighted zone rows
  const haloGroupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (haloGroupRef.current) {
      const pulse = 1 + Math.sin(t * 3.2) * 0.06;
      haloGroupRef.current.children.forEach((c) => {
        c.scale.set(pulse, 1, pulse);
      });
    }
    if (highlightedZoneSeats.length > 0) {
      const breathe = 0.78 + Math.sin(t * 2.8) * 0.22;
      if (zoneRingMatRef.current) zoneRingMatRef.current.opacity = 0.72 * breathe + 0.14;
      if (zoneFloorGlowMatRef.current) zoneFloorGlowMatRef.current.opacity = 0.34 * breathe + 0.08;
      if (zoneSeatAuraMatRef.current) zoneSeatAuraMatRef.current.opacity = 0.2 * breathe + 0.06;
    }
  });

  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const activeShow = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  // Live stats & anchor position for the hovered zone's clickable 3D Zone Name badge
  const hoveredZoneBadge = useMemo(() => {
    if (!interactive || !hoveredZoneId || cameraMode === 'seat-view') return null;
    const meta = ZONE_HOVER_META[hoveredZoneId];
    if (!meta) return null;
    const zoneSeats = ALL_SEATS.filter((s) => isSeatInActiveZone(s, hoveredZoneId, 'ALL'));
    let available = 0;
    let minPrice = Infinity;
    for (const s of zoneSeats) {
      const st = statuses[s.id] ?? 'available';
      if (st === 'available') available++;
      const p = activeShow.tierPrices[s.tier];
      if (p < minPrice) minPrice = p;
    }
    // Place badge right over the hovered sub-wing for wide multi-wing zones (E7–E12 vs E0–E5, B7–B12 vs B1–B4)
    let pos: [number, number, number] = meta.badgePos;
    if (hoveredSeat && seatToZonePresetId(hoveredSeat) === hoveredZoneId) {
      if (hoveredZoneId === 'zone-e' && hoveredSeat.position.x < -10) {
        pos = [-16.6, 8.2, 4.6];
      } else if (hoveredZoneId === 'zone-b' && hoveredSeat.position.x < -10) {
        pos = [-16.2, 4.75, 2.2];
      } else if (hoveredZoneId === 'zone-a1-a2' && hoveredSeat.groupCode === 'LV') {
        pos = [0.7, 2.45, 4.1];
      }
    }
    return {
      zoneId: hoveredZoneId,
      title: meta.title,
      subtitle: meta.subtitle,
      pos,
      available,
      total: zoneSeats.length,
      minPrice: Number.isFinite(minPrice) ? minPrice : activeShow.tierPrices.Economy,
    };
  }, [interactive, hoveredZoneId, cameraMode, statuses, activeShow, hoveredSeat]);

  const showIndividualSeatTooltip =
    interactive &&
    Boolean(hoveredSeat) &&
    cameraMode !== 'seat-view' &&
    !hoveredZoneBadge;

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
          zoneHighlightActive={zoneHighlightActive}
          highlightedZoneSeatIds={highlightedZoneSeatIds}
          b4CushionMap={textures.b4CushionMap}
          onSeatClick={handleSeatClick}
          onSeatDoubleClick={(id) => enterSeatView(id)}
          onSeatHover={handleSeatHover}
          interactive={interactive}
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
          frustumCulled={false}
        >
          <ringGeometry args={[0.24, 0.31, 16]} />
          <meshBasicMaterial transparent opacity={0.78} side={THREE.DoubleSide} />
        </instancedMesh>
      )}

      {/* Luminous Breathing Zone-Row Highlight System (illuminates all rows of the currently clicked zone!) */}
      <instancedMesh
        ref={zoneFloorGlowRef}
        args={[undefined, undefined, ALL_SEATS.length]}
        frustumCulled={false}
        visible={highlightedZoneSeats.length > 0}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={zoneFloorGlowMatRef}
          map={glowDiscTex}
          transparent
          opacity={0.58}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh
        ref={zoneRingRef}
        args={[undefined, undefined, ALL_SEATS.length]}
        frustumCulled={false}
        visible={highlightedZoneSeats.length > 0}
      >
        <ringGeometry args={[0.26, 0.35, 22]} />
        <meshBasicMaterial
          ref={zoneRingMatRef}
          transparent
          opacity={0.88}
          toneMapped={false}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh
        ref={zoneSeatAuraRef}
        args={[undefined, undefined, ALL_SEATS.length]}
        frustumCulled={false}
        visible={highlightedZoneSeats.length > 0}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={zoneSeatAuraMatRef}
          map={glowDiscTex}
          transparent
          opacity={0.36}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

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

      {/* Interactive Floating Zone Name Badge on Hover (click badge or zone to fly straight into seat-picking view!) */}
      {hoveredZoneBadge && (
        <Html position={hoveredZoneBadge.pos} center zIndexRange={[40, 0]}>
          <button
            type="button"
            onMouseEnter={cancelHoverClear}
            onMouseLeave={() => {
              cancelHoverClear();
              setHoveredZoneId(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              cancelHoverClear();
              goToPreset(hoveredZoneBadge.zoneId);
            }}
            className="group pointer-events-auto flex flex-col items-center text-center px-3.5 py-2 rounded-2xl bg-[#080E1B]/90 hover:bg-[#131D32]/95 border border-[#E8B951]/75 hover:border-[#F9DE91] shadow-[0_10px_34px_rgba(0,0,0,0.65),0_0_24px_rgba(232,185,81,0.32)] backdrop-blur-xl transition-all duration-150 whitespace-nowrap select-none cursor-pointer hover:scale-[1.03]"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#F9DE91] shadow-[0_0_10px_#F9DE91] animate-pulse" />
              <span className="text-[13px] font-bold tracking-wide text-[#FFF4CE] group-hover:text-white">
                {hoveredZoneBadge.title}
              </span>
            </div>
            <div className="text-[10.5px] text-white/75 mt-0.5">
              {hoveredZoneBadge.subtitle}
            </div>
            <div className="flex items-center gap-2 mt-1.5 pt-1 border-t border-white/12 w-full justify-center text-[10.5px]">
              <span className="text-emerald-300 font-semibold">
                Còn {hoveredZoneBadge.available}/{hoveredZoneBadge.total} ghế
              </span>
              <span className="text-white/35">•</span>
              <span className="text-[#F9DE91] font-semibold">
                từ {hoveredZoneBadge.minPrice.toLocaleString('vi-VN')}đ
              </span>
              <span className="ml-1 px-2 py-0.5 rounded-full bg-[#E8B951] text-[#141008] font-bold text-[10px]">
                Chọn ghế →
              </span>
            </div>
          </button>
        </Html>
      )}

      {/* Crisp Floating Hover Seat Tooltip (shown when inside a zone picking individual chairs!) */}
      {showIndividualSeatTooltip && hoveredSeat && (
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
