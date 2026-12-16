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
import { mergeStaticGeos, placeGeo } from '@/utils/mergeStaticGeos';
import type { SeatModelType, SeatRecord, SeatStatus } from '@/types/venue';

interface ExtractedMeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  isPrimaryBody: boolean;
}

/**
 * Extracts and batches world-baked sub-meshes from a loaded GLB asset by `(materialName, isPrimary)`,
 * collapsing 36 fragmented GLB primitives (e.g. 13 pieces per ornate white chair!) down to 8 merged
 * InstancedMeshes while preserving 100% exact per-material PBR response & per-seat instanceColor!
 */
function extractModelParts(scene: THREE.Object3D, primaryNames: string[]): ExtractedMeshPart[] {
  const buckets = new Map<
    string,
    { geos: THREE.BufferGeometry[]; material: THREE.MeshStandardMaterial; isPrimaryBody: boolean }
  >();
  scene.updateMatrixWorld(true);
  let meshIdx = 0;

  scene.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      const srcMat = (mesh.material as THREE.MeshStandardMaterial) ?? new THREE.MeshStandardMaterial();
      const matName = srcMat.name || mesh.name || `part_${meshIdx}`;
      const isPrimary =
        meshIdx === 0 || primaryNames.some((n) => matName.toLowerCase().includes(n.toLowerCase()));
      const key = `${isPrimary ? 'P' : 'S'}::${matName}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        const mat = srcMat.clone();
        if (isPrimary) {
          // White base color on primary body so Three.js instanceColor multiplies accurately!
          mat.color = new THREE.Color('#FFFFFF');
        }
        bucket = { geos: [], material: mat, isPrimaryBody: isPrimary };
        buckets.set(key, bucket);
      }
      bucket.geos.push(geo);
      meshIdx++;
    }
  });

  const parts: ExtractedMeshPart[] = [];
  for (const b of buckets.values()) {
    parts.push({
      geometry: b.geos.length === 1 ? b.geos[0] : mergeStaticGeos(b.geos),
      material: b.material,
      isPrimaryBody: b.isPrimaryBody,
    });
  }
  return parts;
}

const REALISTIC_BASE_COLORS: Record<SeatModelType, string> = {
  'orange-shell': '#E24C20',
  'white-ornate': '#EFE8DC',
  'director-fold': '#262B35',
  'bench-cushion': '#D0D8F0', // tinted cleanly with indigo floral texture map!
  'hammock-beanbag': '#C98A26',
};

// Authentic warm alpine velvet/canvas beanbag palette (mustard gold, deep crimson, terracotta, sage-olive — Photos 6, 7, 10!)
const BEANBAG_PALETTE = ['#C88A1E', '#9B2D3A', '#BD5626', '#CFA034', '#8B2635', '#5C6B3C'];

// Pre-allocated shared Color constants & no-op raycaster -> ZERO heap/GC allocations on mouse hover!
const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};
const COLOR_UNAVAILABLE = new THREE.Color('#22262E');
const COLOR_RESERVED = new THREE.Color('#8C6A2E');
const COLOR_ZONE_HI_AVAIL = new THREE.Color('#FFF2BD');
const COLOR_ZONE_HI_OTHER = new THREE.Color('#FFE09A');
const COLOR_CART = new THREE.Color('#F9DE91');
const COLOR_ACTIVE = new THREE.Color('#FFF1B8');
const COLOR_HOVER = new THREE.Color('#FFFFFF');
const SCRATCH_SEAT_COLOR = new THREE.Color();

interface ZoneHitboxSpec {
  id: string;
  presetId: string;
  title: string;
  subtitle: string;
  center: [number, number, number];
  size: [number, number, number];
  badgePos: [number, number, number];
}

const ZONE_HITBOX_DEFS: Array<{
  id: string;
  presetId: string;
  title: string;
  subtitle: string;
  match: (seat: SeatRecord) => boolean;
  badgeLiftY?: number;
}> = [
  {
    id: 'hb-a1-a2',
    presetId: 'zone-a1-a2',
    title: 'Khu A1–A2 & Lưới Võng',
    subtitle: 'VVIP chính diện sân khấu',
    match: (s) => s.groupCode === 'A1' || s.groupCode === 'A2',
    badgeLiftY: 1.05,
  },
  {
    id: 'hb-lv',
    presetId: 'zone-a1-a2',
    title: 'Khu Lưới Võng',
    subtitle: 'VVIP gối lười sát sân khấu',
    match: (s) => s.groupCode === 'LV',
    badgeLiftY: 1.0,
  },
  {
    id: 'hb-a3',
    presetId: 'zone-a3',
    title: 'Khu Lưới Võng A3',
    subtitle: '10 gối lười vách thung lũng',
    match: (s) => s.groupCode === 'A3',
    badgeLiftY: 1.1,
  },
  {
    id: 'hb-a4-a5',
    presetId: 'zone-a4-a5',
    title: 'Khu A4–A5',
    subtitle: 'Hành lang ghế trắng & quầy Bar',
    match: (s) => s.groupCode === 'A4' || s.groupCode === 'A5',
    badgeLiftY: 1.05,
  },
  {
    id: 'hb-a6',
    presetId: 'zone-a4-a5',
    title: 'Khu A6',
    subtitle: 'Cánh trái trên cao sát thung lũng',
    match: (s) => s.groupCode === 'A6',
    badgeLiftY: 1.0,
  },
  {
    id: 'hb-a7-a9',
    presetId: 'zone-a7-a9',
    title: 'Khu A7–A9',
    subtitle: 'Cánh phải sân khấu • Mơ Màng Coffee',
    match: (s) => s.groupCode === 'A7' || s.groupCode === 'A8' || s.groupCode === 'A9',
    badgeLiftY: 1.15,
  },
  {
    id: 'hb-b-center',
    presetId: 'zone-b',
    title: 'Khu B (B1–B4)',
    subtitle: 'Khán đài dưới bầu trời đèn lồng',
    match: (s) => s.section === 'B' && ['B1', 'B2', 'B3', 'B4'].includes(s.groupCode),
    badgeLiftY: 1.15,
  },
  {
    id: 'hb-b5-b6',
    presetId: 'zone-b',
    title: 'Khu B (B5–B6)',
    subtitle: 'Ban công tầng lửng cánh trái',
    match: (s) => s.section === 'B' && (s.groupCode === 'B5' || s.groupCode === 'B6'),
    badgeLiftY: 0.9,
  },
  {
    id: 'hb-b7-b12',
    presetId: 'zone-b',
    title: 'Khu B (B7–B12)',
    subtitle: 'Ban công cánh trái nhìn sân khấu',
    match: (s) => s.section === 'B' && !['B1', 'B2', 'B3', 'B4', 'B5', 'B6'].includes(s.groupCode),
    badgeLiftY: 0.9,
  },
  {
    id: 'hb-c',
    presetId: 'zone-c',
    title: 'Khu C (Trong nhà)',
    subtitle: 'Sau hàng A9 • Gian nhà trần đèn sao ấm áp',
    match: (s) => s.section === 'C',
    badgeLiftY: 1.05,
  },
  {
    id: 'hb-d1-d2',
    presetId: 'zone-d',
    title: 'Khu D (D1–D2)',
    subtitle: 'Ban công trên Mơ Màng Coffee',
    match: (s) => s.section === 'D' && (s.groupCode === 'D1' || s.groupCode === 'D2'),
    badgeLiftY: 1.0,
  },
  {
    id: 'hb-d3-d10',
    presetId: 'zone-d',
    title: 'Khu D (D3–D10)',
    subtitle: '8 bậc ghế cam cao thoáng',
    match: (s) => s.section === 'D' && s.groupCode !== 'D1' && s.groupCode !== 'D2',
    badgeLiftY: 1.1,
  },
  {
    id: 'hb-e-center',
    presetId: 'zone-e',
    title: 'Khu E (Tầng 2 • E0–E5)',
    subtitle: 'Khán đài cao mái che toàn cảnh',
    match: (s) => s.section === 'E' && ['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].includes(s.groupCode),
    badgeLiftY: 1.05,
  },
  {
    id: 'hb-e-left',
    presetId: 'zone-e',
    title: 'Khu E (Tầng 3 • E7–E12)',
    subtitle: 'Ban công cánh trái trên cao',
    match: (s) => s.section === 'E' && !['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].includes(s.groupCode),
    badgeLiftY: 0.95,
  },
];

function getSeatZonePresetId(seat: SeatRecord): string {
  if (seat.groupCode === 'A1' || seat.groupCode === 'A2' || seat.groupCode === 'LV') {
    return 'zone-a1-a2';
  }
  if (seat.groupCode === 'A3') return 'zone-a3';
  if (seat.groupCode === 'A4' || seat.groupCode === 'A5' || seat.groupCode === 'A6') {
    return 'zone-a4-a5';
  }
  if (seat.groupCode === 'A7' || seat.groupCode === 'A8' || seat.groupCode === 'A9') {
    return 'zone-a7-a9';
  }
  if (seat.section === 'B') return 'zone-b';
  if (seat.section === 'C') return 'zone-c';
  if (seat.section === 'D') return 'zone-d';
  return 'zone-e';
}

function buildZoneHitboxes(): ZoneHitboxSpec[] {
  const result: ZoneHitboxSpec[] = [];
  for (const def of ZONE_HITBOX_DEFS) {
    const seats = ALL_SEATS.filter(def.match);
    if (seats.length === 0) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of seats) {
      if (s.position.x < minX) minX = s.position.x;
      if (s.position.x > maxX) maxX = s.position.x;
      if (s.position.y < minY) minY = s.position.y;
      if (s.position.y > maxY) maxY = s.position.y;
      if (s.position.z < minZ) minZ = s.position.z;
      if (s.position.z > maxZ) maxZ = s.position.z;
    }
    const padXZ = 0.28;
    const topY = maxY + 0.68;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + topY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    result.push({
      id: def.id,
      presetId: def.presetId,
      title: def.title,
      subtitle: def.subtitle,
      center: [cx, cy, cz],
      size: [
        Math.max(0.9, maxX - minX + padXZ * 2),
        Math.max(0.85, topY - minY),
        Math.max(0.9, maxZ - minZ + padXZ * 2),
      ],
      badgePos: [cx, topY + (def.badgeLiftY ?? 1.0), cz],
    });
  }
  return result;
}

const ZONE_HITBOXES: ZoneHitboxSpec[] = buildZoneHitboxes();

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
  isInHighlightedZone: boolean,
  out: THREE.Color = SCRATCH_SEAT_COLOR
): THREE.Color {
  if (viewMode === 'ticket') {
    out.set(TIER_META[seat.tier].color);
  } else if (seat.seatType === 'hammock-beanbag') {
    out.set(seat.realisticAccentHex ?? BEANBAG_PALETTE[seat.seatNumber % BEANBAG_PALETTE.length]);
  } else {
    out.set(REALISTIC_BASE_COLORS[seat.seatType]);
  }

  if (status === 'sold') {
    out.multiplyScalar(0.28);
  } else if (status === 'unavailable') {
    out.copy(COLOR_UNAVAILABLE);
  } else if (status === 'reserved' && !isInCart) {
    out.lerp(COLOR_RESERVED, 0.45);
  }

  // Highlight selected zone rows brightly & gently dim non-selected zones for instant visual clarity!
  if (zoneHighlightActive) {
    if (isInHighlightedZone) {
      if (status === 'available' || isInCart) {
        out.lerp(COLOR_ZONE_HI_AVAIL, 0.48);
        out.multiplyScalar(1.24);
      } else {
        out.lerp(COLOR_ZONE_HI_OTHER, 0.14);
      }
    } else if (!isInCart && !isActive && !isHovered) {
      out.multiplyScalar(0.54);
    }
  }

  if (isInCart) {
    out.lerp(COLOR_CART, viewMode === 'ticket' ? 0.55 : 0.42);
  } else if (isActive) {
    out.lerp(COLOR_ACTIVE, 0.32);
  } else if (isHovered) {
    out.lerp(COLOR_HOVER, 0.3);
  }

  return out;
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
}: SeatGroupInstancedProps) {
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const seatIndexById = useMemo(() => {
    const map = new Map<string, number>();
    seats.forEach((s, idx) => map.set(s.id, idx));
    return map;
  }, [seats]);
  const prevHoveredIdxRef = useRef<number>(-1);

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

  // Full buffer color pass ONLY when statuses / cart / activeSeat / viewMode / zoneHighlight change (NOT on 60Hz hover!)
  const hoveredSeatIdRef = useRef<string | null>(hoveredSeatId);
  hoveredSeatIdRef.current = hoveredSeatId;

  useEffect(() => {
    const curHover = hoveredSeatIdRef.current;
    prevHoveredIdxRef.current = curHover ? (seatIndexById.get(curHover) ?? -1) : -1;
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
          curHover === seat.id,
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
    seatIndexById,
    parts,
    statuses,
    cartSet,
    activeSeatId,
    viewMode,
    zoneHighlightActive,
    highlightedZoneSeatIds,
  ]);

  // O(1) incremental 2-seat color update on 60Hz pointer hover (updates at most 2 floats instead of 876 chairs!)
  useEffect(() => {
    const nextIdx = hoveredSeatId ? (seatIndexById.get(hoveredSeatId) ?? -1) : -1;
    const prevIdx = prevHoveredIdxRef.current;
    if (prevIdx === nextIdx) return;
    prevHoveredIdxRef.current = nextIdx;

    const updateOne = (idx: number, isHoveredNow: boolean) => {
      if (idx < 0 || idx >= seats.length) return;
      const seat = seats[idx];
      const status = statuses[seat.id] ?? 'available';
      const isInCart = cartSet.has(seat.id);
      const col = computeSeatColor(
        seat,
        status,
        isInCart,
        activeSeatId === seat.id,
        isHoveredNow,
        viewMode,
        zoneHighlightActive,
        highlightedZoneSeatIds.has(seat.id)
      );
      meshRefs.current.forEach((mesh, pIdx) => {
        const part = parts[pIdx];
        if (!mesh || !part || !part.isPrimaryBody) return;
        mesh.setColorAt(idx, col);
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    };

    updateOne(prevIdx, false);
    updateOne(nextIdx, true);
  }, [
    hoveredSeatId,
    seatIndexById,
    seats,
    parts,
    statuses,
    cartSet,
    activeSeatId,
    viewMode,
    zoneHighlightActive,
    highlightedZoneSeatIds,
  ]);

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
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
          castShadow={pIdx === 0}
          receiveShadow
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

  // Broad overview mode = solid invisible zone hitboxes handle rock-steady zero-flicker zone hover & click!
  // Inside an active zone (`isInsideZone`), chairs of the current zone are individually hoverable/clickable,
  // while all OTHER zones remain hover-illuminated & one-click switchable!
  const isInsideZone = cameraMode === 'overview' && activePresetId.startsWith('zone-');
  const isBroadOverview = cameraMode === 'overview' && !isInsideZone;

  const activeZoneHitboxes = useMemo(() => {
    if (isBroadOverview) return ZONE_HITBOXES;
    if (isInsideZone) return ZONE_HITBOXES.filter((hb) => hb.presetId !== activePresetId);
    return [];
  }, [isBroadOverview, isInsideZone, activePresetId]);

  const doesRayHitActiveZoneSeat = useCallback(
    (intersections: THREE.Intersection[]) => {
      if (!isInsideZone) return false;
      for (const hit of intersections) {
        const ud = hit.object.userData as { isSeatMesh?: boolean; seats?: SeatRecord[] } | undefined;
        if (!ud?.isSeatMesh || typeof hit.instanceId !== 'number' || !ud.seats) continue;
        const hitSeat = ud.seats[hit.instanceId];
        if (hitSeat && getSeatZonePresetId(hitSeat) === activePresetId) {
          return true;
        }
      }
      return false;
    },
    [isInsideZone, activePresetId]
  );

  const hoveredHitboxIdRef = useRef<string | null>(null);
  const hoverClearTimerRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);

  const cancelHoverClear = useCallback(() => {
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current);
      hoverClearTimerRef.current = null;
    }
  }, []);

  const clearZoneHoverNow = useCallback(() => {
    cancelHoverClear();
    hoveredHitboxIdRef.current = null;
    setHoveredZoneId(null);
    document.body.style.cursor = 'auto';
  }, [cancelHoverClear, setHoveredZoneId]);

  // Pause zone hover while dragging/orbiting the 3D camera so highlights stay calm mid-spin!
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
      isDraggingRef.current = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!pointerDownPosRef.current) return;
      if (
        Math.hypot(e.clientX - pointerDownPosRef.current.x, e.clientY - pointerDownPosRef.current.y) > 6
      ) {
        if (!isDraggingRef.current) {
          isDraggingRef.current = true;
          clearZoneHoverNow();
        }
      }
    };
    const onUp = () => {
      pointerDownPosRef.current = null;
      window.setTimeout(() => {
        isDraggingRef.current = false;
      }, 40);
    };
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      cancelHoverClear();
    };
  }, [cancelHoverClear, clearZoneHoverNow]);

  // Clear local hitbox hover whenever entering first-person seat-view or changing active zone preset
  useEffect(() => {
    cancelHoverClear();
    hoveredHitboxIdRef.current = null;
    setHoveredZoneId(null);
  }, [cameraMode, activePresetId, cancelHoverClear, setHoveredZoneId]);

  const handleHitboxEnter = useCallback(
    (hb: ZoneHitboxSpec) => {
      if (isDraggingRef.current) return;
      cancelHoverClear();
      hoveredHitboxIdRef.current = hb.id;
      if (hoveredSeatId !== null) {
        setHoveredSeat(null);
      }
      if (hoveredZoneId !== hb.presetId) {
        setHoveredZoneId(hb.presetId);
      }
      document.body.style.cursor = 'pointer';
    },
    [cancelHoverClear, hoveredSeatId, hoveredZoneId, setHoveredSeat, setHoveredZoneId]
  );

  const handleHitboxOut = useCallback(
    (hbId: string) => {
      cancelHoverClear();
      document.body.style.cursor = 'auto';
      hoverClearTimerRef.current = window.setTimeout(() => {
        if (hoveredHitboxIdRef.current === hbId) {
          hoveredHitboxIdRef.current = null;
          setHoveredZoneId(null);
        }
        hoverClearTimerRef.current = null;
      }, 90);
    },
    [cancelHoverClear, setHoveredZoneId]
  );

  const handleHitboxClick = useCallback(
    (hb: ZoneHitboxSpec) => {
      if (isDraggingRef.current) return;
      clearZoneHoverNow();
      goToPreset(hb.presetId);
    },
    [clearZoneHoverNow, goToPreset]
  );

  const handleSeatHover = useCallback(
    (seatId: string | null) => {
      if (!seatId) {
        setHoveredSeat(null);
        if (isInsideZone && hoveredHitboxIdRef.current === '__seat_other_zone__') {
          hoverClearTimerRef.current = window.setTimeout(() => {
            if (hoveredHitboxIdRef.current === '__seat_other_zone__') {
              hoveredHitboxIdRef.current = null;
              setHoveredZoneId(null);
            }
            hoverClearTimerRef.current = null;
          }, 90);
        }
        return;
      }
      const seat = SEATS_BY_ID[seatId];
      if (isInsideZone && seat) {
        const seatZone = getSeatZonePresetId(seat);
        if (seatZone !== activePresetId) {
          cancelHoverClear();
          hoveredHitboxIdRef.current = '__seat_other_zone__';
          if (hoveredSeatId !== null) setHoveredSeat(null);
          if (hoveredZoneId !== seatZone) setHoveredZoneId(seatZone);
          return;
        }
        // Entering a seat inside the current active zone immediately clears any other-zone preview!
        if (hoveredZoneId !== null || hoveredHitboxIdRef.current !== null) {
          cancelHoverClear();
          hoveredHitboxIdRef.current = null;
          setHoveredZoneId(null);
        }
      }
      setHoveredSeat(seatId);
    },
    [
      isInsideZone,
      activePresetId,
      hoveredSeatId,
      hoveredZoneId,
      cancelHoverClear,
      setHoveredSeat,
      setHoveredZoneId,
    ]
  );

  const handleSeatClick = useCallback(
    (seatId: string) => {
      if (isDraggingRef.current) return;
      const seat = SEATS_BY_ID[seatId];
      if (isInsideZone && seat) {
        const seatZone = getSeatZonePresetId(seat);
        if (seatZone !== activePresetId) {
          clearZoneHoverNow();
          setHoveredSeat(null);
          goToPreset(seatZone);
          return;
        }
      }
      focusSeat(seatId, false);
    },
    [isInsideZone, activePresetId, clearZoneHoverNow, setHoveredSeat, goToPreset, focusSeat]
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

  // Ultra-fast 12-triangle per-seat proxy InstancedMesh: replaces 2,500-tri GLB raycasting (200x faster pointermove!)
  const seatHitProxyRef = useRef<THREE.InstancedMesh>(null);
  const lastProxyHoveredSeatRef = useRef<string | null>(null);
  useEffect(() => {
    const mesh = seatHitProxyRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    ALL_SEATS.forEach((s, idx) => {
      const isBean = s.seatType === 'hammock-beanbag';
      const isBench = s.seatType === 'bench-cushion';
      const h = isBean ? 0.54 : isBench ? 0.78 : 0.86;
      const w = isBean ? 0.72 : isBench ? 0.54 : 0.48;
      const d = isBean ? 0.78 : isBench ? 0.54 : 0.5;
      dummy.position.set(s.position.x, s.position.y + h * 0.5, s.position.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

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

  // Partition all 876 seats cleanly into 5 arrays by seat model type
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

  // Batched Continuous Stadium Benches ("băng ghế") supporting ALL red-orange molded bucket shells (Photos 4, 5, 6, 8 — 3 draw calls total!)
  const stadiumBenchGeos = useMemo(() => {
    const rowBuckets = new Map<string, SeatRecord[]>();
    for (const s of seatsByType['orange-shell']) {
      const key = `${s.groupCode}::${s.rowIndex}`;
      const list = rowBuckets.get(key);
      if (list) list.push(s);
      else rowBuckets.set(key, [s]);
    }

    const plankParts: THREE.BufferGeometry[] = [];
    const apronParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];

    for (const rowSeats of rowBuckets.values()) {
      if (rowSeats.length === 0) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const s of rowSeats) {
        if (s.position.x < minX) minX = s.position.x;
        if (s.position.x > maxX) maxX = s.position.x;
        if (s.position.z < minZ) minZ = s.position.z;
        if (s.position.z > maxZ) maxZ = s.position.z;
      }
      const alongX = maxX - minX >= maxZ - minZ;
      const sorted = [...rowSeats].sort((a, b) =>
        alongX ? a.position.x - b.position.x : a.position.z - b.position.z
      );

      // Split into contiguous bench runs whenever there is an aisle gap > 0.95m (e.g. D3–D10 center staircase aisle!)
      const runs: SeatRecord[][] = [[sorted[0]]];
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const cur = sorted[i];
        if (Math.hypot(cur.position.x - prev.position.x, cur.position.z - prev.position.z) > 0.95) {
          runs.push([cur]);
        } else {
          runs[runs.length - 1].push(cur);
        }
      }

      for (const run of runs) {
        const first = run[0];
        const last = run[run.length - 1];
        const cx = (first.position.x + last.position.x) * 0.5;
        const cy = first.position.y;
        const cz = (first.position.z + last.position.z) * 0.5;
        const span = Math.hypot(last.position.x - first.position.x, last.position.z - first.position.z);
        const benchLen = span + 0.54;

        // Average forward normal of the seats in this bench segment (local +Z faces toward stage!)
        let sumSin = 0;
        let sumCos = 0;
        for (const s of run) {
          sumSin += Math.sin(s.yaw);
          sumCos += Math.cos(s.yaw);
        }
        // Snap bench yaw cleanly orthogonal to the straight deck row axis so the bench aligns flush with the wooden step riser!
        let benchYaw = Math.atan2(sumSin, sumCos);
        if (run.length >= 2) {
          const rdx = last.position.x - first.position.x;
          const rdz = last.position.z - first.position.z;
          const rLen = Math.hypot(rdx, rdz) || 1;
          const ux = rdx / rLen;
          const uz = rdz / rLen;
          // Two perpendicular candidates to row direction (ux, uz): (-uz, ux) and (uz, -ux)
          const n1x = -uz;
          const n1z = ux;
          const dot = n1x * sumSin + n1z * sumCos;
          const fx = dot >= 0 ? n1x : -n1x;
          const fz = dot >= 0 ? n1z : -n1z;
          benchYaw = Math.atan2(fx, fz);
        }

        const sinY = Math.sin(benchYaw);
        const cosY = Math.cos(benchYaw);
        const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
          cx + lx * cosY + lz * sinY,
          cy + ly,
          cz - lx * sinY + lz * cosY,
        ];

        // 1. Continuous top dark-walnut/charcoal stadium bench plank (y = 0.362..0.396m, shells bolt flush onto y = 0.396m!)
        plankParts.push(
          placeGeo(new THREE.BoxGeometry(benchLen, 0.036, 0.43), toWorld(0, 0.378, 0.01), [0, benchYaw, 0])
        );

        // 2. Recessed dark boxed bench front riser panel & rear apron skirt (authentic boxed "băng ghế" look in Photos 4, 5, 8!)
        apronParts.push(
          placeGeo(new THREE.BoxGeometry(benchLen - 0.06, 0.305, 0.032), toWorld(0, 0.21, 0.145), [0, benchYaw, 0])
        );
        apronParts.push(
          placeGeo(new THREE.BoxGeometry(benchLen - 0.06, 0.18, 0.028), toWorld(0, 0.272, -0.155), [0, benchYaw, 0])
        );

        // 3. Top & bottom dark-steel bench rails + sturdy square stanchion legs spaced every ~2 seats
        steelParts.push(
          placeGeo(new THREE.BoxGeometry(benchLen - 0.02, 0.032, 0.036), toWorld(0, 0.346, 0.175), [0, benchYaw, 0])
        );
        steelParts.push(
          placeGeo(new THREE.BoxGeometry(benchLen - 0.02, 0.028, 0.036), toWorld(0, 0.02, 0.175), [0, benchYaw, 0])
        );
        steelParts.push(
          placeGeo(new THREE.BoxGeometry(benchLen - 0.02, 0.028, 0.036), toWorld(0, 0.02, -0.165), [0, benchYaw, 0])
        );

        const postCount = Math.max(2, Math.round(benchLen / 1.16) + 1);
        const usableSpan = Math.max(0.24, benchLen - 0.14);
        for (let p = 0; p < postCount; p++) {
          const lx = -usableSpan * 0.5 + (p / (postCount - 1)) * usableSpan;
          steelParts.push(
            placeGeo(new THREE.BoxGeometry(0.05, 0.36, 0.05), toWorld(lx, 0.18, 0.175), [0, benchYaw, 0])
          );
          steelParts.push(
            placeGeo(new THREE.BoxGeometry(0.048, 0.36, 0.048), toWorld(lx, 0.18, -0.165), [0, benchYaw, 0])
          );
        }
      }
    }

    return {
      plank: mergeStaticGeos(plankParts),
      apron: mergeStaticGeos(apronParts),
      steel: mergeStaticGeos(steelParts),
    };
  }, [seatsByType]);

  useEffect(() => {
    return () => {
      stadiumBenchGeos.plank.dispose();
      stadiumBenchGeos.apron.dispose();
      stadiumBenchGeos.steel.dispose();
    };
  }, [stadiumBenchGeos]);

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
    const hasHalos = Boolean(haloGroupRef.current && haloGroupRef.current.children.length > 0);
    const hasZoneGlow = highlightedZoneSeats.length > 0;
    if (!hasHalos && !hasZoneGlow) return;
    const t = clock.getElapsedTime();
    if (hasHalos && haloGroupRef.current) {
      const pulse = 1 + Math.sin(t * 3.2) * 0.06;
      haloGroupRef.current.children.forEach((c) => {
        c.scale.set(pulse, 1, pulse);
      });
    }
    if (hasZoneGlow) {
      const breathe = 0.78 + Math.sin(t * 2.8) * 0.22;
      if (zoneRingMatRef.current) zoneRingMatRef.current.opacity = 0.72 * breathe + 0.14;
      if (zoneFloorGlowMatRef.current) zoneFloorGlowMatRef.current.opacity = 0.34 * breathe + 0.08;
      if (zoneSeatAuraMatRef.current) zoneSeatAuraMatRef.current.opacity = 0.2 * breathe + 0.06;
    }
  });

  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const activeShow = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  const showIndividualSeatTooltip =
    interactive && !isBroadOverview && Boolean(hoveredSeat) && cameraMode !== 'seat-view';

  const highlightedIds = useMemo(() => {
    const ids = new Set(cartSeatIds);
    if (activeSeatId) ids.add(activeSeatId);
    return Array.from(ids);
  }, [cartSeatIds, activeSeatId]);

  return (
    <group name="SeatingSystem868">
      {/* Continuous Boxed Timber & Dark-Steel Stadium Benches ("băng ghế") under all red-orange molded bucket shells! */}
      <group name="ContinuousStadiumBenches">
        <mesh geometry={stadiumBenchGeos.plank} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            map={textures.woodMap}
            roughnessMap={textures.woodRoughness}
            color="#362419"
            roughness={0.56}
            metalness={0.05}
          />
        </mesh>
        <mesh geometry={stadiumBenchGeos.apron} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <meshStandardMaterial color="#1B1D24" roughness={0.78} metalness={0.18} />
        </mesh>
        <mesh geometry={stadiumBenchGeos.steel} castShadow raycast={NOOP_RAYCAST}>
          <meshStandardMaterial color="#141820" roughness={0.44} metalness={0.78} />
        </mesh>
      </group>

      {(Object.keys(seatsByType) as SeatModelType[]).map((seatType) => (
        <SeatGroupInstanced
          key={seatType}
          seatType={seatType}
          seats={seatsByType[seatType]}
          parts={modelParts[seatType]}
          statuses={statuses}
          cartSet={cartSet}
          activeSeatId={activeSeatId}
          hoveredSeatId={isBroadOverview ? null : hoveredSeatId}
          viewMode={renderViewMode}
          zoneHighlightActive={zoneHighlightActive}
          highlightedZoneSeatIds={highlightedZoneSeatIds}
          b4CushionMap={textures.b4CushionMap}
        />
      ))}

      {/* Single 12-Triangle Invisible Raycast Proxy for ALL 876 Seats (~200x faster pointermove than high-poly GLBs!) */}
      <instancedMesh
        ref={seatHitProxyRef}
        args={[undefined, undefined, ALL_SEATS.length]}
        frustumCulled={false}
        userData={{ isSeatMesh: true, seats: ALL_SEATS }}
        raycast={
          interactive && !isBroadOverview ? THREE.InstancedMesh.prototype.raycast : NOOP_RAYCAST
        }
        onClick={
          interactive && !isBroadOverview
            ? (e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                if (typeof e.instanceId === 'number' && ALL_SEATS[e.instanceId]) {
                  handleSeatClick(ALL_SEATS[e.instanceId].id);
                }
              }
            : undefined
        }
        onDoubleClick={
          interactive && !isBroadOverview
            ? (e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                if (typeof e.instanceId === 'number' && ALL_SEATS[e.instanceId]) {
                  const seat = ALL_SEATS[e.instanceId];
                  if (isInsideZone && getSeatZonePresetId(seat) !== activePresetId) {
                    clearZoneHoverNow();
                    goToPreset(getSeatZonePresetId(seat));
                    return;
                  }
                  enterSeatView(seat.id);
                }
              }
            : undefined
        }
        onPointerMove={
          interactive && !isBroadOverview
            ? (e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                if (typeof e.instanceId === 'number' && ALL_SEATS[e.instanceId]) {
                  const nextId = ALL_SEATS[e.instanceId].id;
                  if (lastProxyHoveredSeatRef.current !== nextId) {
                    lastProxyHoveredSeatRef.current = nextId;
                    handleSeatHover(nextId);
                  }
                  document.body.style.cursor = 'pointer';
                }
              }
            : undefined
        }
        onPointerOut={
          interactive && !isBroadOverview
            ? () => {
                if (lastProxyHoveredSeatRef.current !== null) {
                  lastProxyHoveredSeatRef.current = null;
                  handleSeatHover(null);
                }
                document.body.style.cursor = 'auto';
              }
            : undefined
        }
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </instancedMesh>

      {/* Solid Invisible Zero-Cost 3D Zone Hitboxes (all zones in Broad Overview; non-active zones when inside a zone!) */}
      {interactive && activeZoneHitboxes.length > 0 && (
        <group name="ZoneHoverHitboxes">
          {activeZoneHitboxes.map((hb) => (
            <mesh
              key={hb.id}
              position={hb.center}
              onPointerEnter={(e) => {
                if (doesRayHitActiveZoneSeat(e.intersections)) return;
                e.stopPropagation();
                handleHitboxEnter(hb);
              }}
              onPointerMove={(e) => {
                if (doesRayHitActiveZoneSeat(e.intersections)) return;
                e.stopPropagation();
                handleHitboxEnter(hb);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                handleHitboxOut(hb.id);
              }}
              onClick={(e) => {
                if (doesRayHitActiveZoneSeat(e.intersections)) return;
                e.stopPropagation();
                handleHitboxClick(hb);
              }}
            >
              <boxGeometry args={hb.size} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
            </mesh>
          ))}
        </group>
      )}

      {/* Single-Draw-Call Contact Shadows (AO) Grounding ALL 868 Seats onto Wood & Stone Decks */}
      <instancedMesh
        ref={seatShadowRef}
        args={[undefined, undefined, ALL_SEATS.length]}
        raycast={NOOP_RAYCAST}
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
          raycast={NOOP_RAYCAST}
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
        raycast={NOOP_RAYCAST}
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
        raycast={NOOP_RAYCAST}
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
        raycast={NOOP_RAYCAST}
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
