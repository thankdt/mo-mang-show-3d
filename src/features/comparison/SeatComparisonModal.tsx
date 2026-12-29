import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Compass,
  Eye,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { formatDisplayZoneLabel, getSeatZoneInfo } from '@/data/zoneDescriptions';
import { AmphitheaterTiers } from '@/scene/architecture/AmphitheaterTiers';
import { StructuralAndFacilities } from '@/scene/architecture/StructuralAndFacilities';
import { SeatingSystem } from '@/scene/seating/SeatingSystem';
import { CurvedStage } from '@/scene/stage/CurvedStage';
import { MountainTerrain } from '@/scene/terrain/MountainTerrain';
import { PineForestAndFoliage } from '@/scene/vegetation/PineForestAndFoliage';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing, getShowTierColor } from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW } from '@/utils/showLifecycle';
import type { SeatRecord } from '@/types/venue';

/**
 * Single-WebGL-Context Split-Viewport Dual Camera Renderer!
 * Uses gl.setScissor to render Seat A (left half) and Seat B (right half) cleanly
 * in 1 shared GPU context without duplicating WebGL contexts.
 */
function SplitSeatCameras({
  seatA,
  seatB,
  yawOffsetA,
  yawOffsetB,
}: {
  seatA: SeatRecord;
  seatB: SeatRecord;
  yawOffsetA: number;
  yawOffsetB: number;
}) {
  const { gl, scene, size } = useThree();
  const camA = useRef(new THREE.PerspectiveCamera(56, 1, 0.15, 220));
  const camB = useRef(new THREE.PerspectiveCamera(56, 1, 0.15, 220));

  useFrame(() => {
    const w = size.width;
    const h = size.height;
    const halfW = Math.floor(w / 2);
    if (halfW <= 0 || h <= 0) return;

    const positionCamera = (cam: THREE.PerspectiveCamera, seat: SeatRecord, yawOff: number) => {
      cam.aspect = halfW / h;
      cam.position.set(seat.eyePosition.x, seat.eyePosition.y, seat.eyePosition.z);
      const baseLook = new THREE.Vector3(seat.lookTarget.x, seat.lookTarget.y, seat.lookTarget.z);
      const dir = baseLook.sub(cam.position);
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yawOff);
      cam.lookAt(cam.position.clone().add(dir));
      cam.updateProjectionMatrix();
    };

    positionCamera(camA.current, seatA, yawOffsetA);
    positionCamera(camB.current, seatB, yawOffsetB);

    gl.setScissorTest(true);
    gl.autoClear = false;
    gl.clear();

    // Left Viewport: Seat A
    gl.setViewport(0, 0, halfW, h);
    gl.setScissor(0, 0, halfW, h);
    gl.render(scene, camA.current);

    // Right Viewport: Seat B
    gl.setViewport(halfW, 0, w - halfW, h);
    gl.setScissor(halfW, 0, w - halfW, h);
    gl.render(scene, camB.current);

    gl.setScissorTest(false);
  }, 1);

  return null;
}

function LightComparisonScene() {
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const cfg = LIGHTING_CONFIGS[lightingMood];
  const isDay = lightingMood === 'day';
  const isNight = lightingMood === 'night';
  const isSunset = lightingMood === 'sunset';
  return (
    <>
      <fog attach="fog" args={[cfg.fogColor, cfg.fogNear, cfg.fogFar]} />
      <Environment
        key={lightingMood}
        resolution={64}
        frames={1}
        environmentIntensity={isDay ? 0.62 : isSunset ? 0.45 : 0.36}
      >
        <Lightformer
          form="ring"
          intensity={isDay ? 1.5 : isSunset ? 1.15 : 0.45}
          color={isDay ? '#C4E0FF' : isSunset ? '#FF9EB8' : '#182A52'}
          scale={[32, 32, 1]}
          position={[0, 20, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={isDay ? 0.3 : isNight ? 2.6 : 2.1}
          color={isNight ? '#2B72FF' : '#FFC460'}
          scale={[14, 14, 1]}
          position={[0, 6.0, -14.5]}
          target={[0, 1, -8]}
        />
        <Lightformer
          form="rect"
          intensity={isDay ? 0.35 : 1.5}
          color="#FFA83A"
          scale={[32, 10, 1]}
          position={[14, 9.5, 0]}
          target={[0, 1, -5]}
        />
      </Environment>
      <MountainTerrain />
      <CurvedStage />
      <AmphitheaterTiers />
      <StructuralAndFacilities />
      <PineForestAndFoliage />
      <SeatingSystem interactive={false} />
      <ambientLight color={cfg.ambientColor} intensity={isDay ? 0.92 : isSunset ? 0.52 : 0.32} />
      <hemisphereLight
        color={cfg.hemiSky}
        groundColor={cfg.hemiGround}
        intensity={isDay ? 1.1 : isSunset ? 0.78 : 0.48}
      />
      <directionalLight
        position={cfg.keyPosition}
        color={cfg.keyColor}
        intensity={isDay ? 2.3 : isSunset ? 1.25 : 0.55}
      />
      <pointLight
        position={[0.0, 5.2, -12.2]}
        color={cfg.stageWashColor}
        intensity={isDay ? 8 : isNight ? 58 : 48}
        distance={26}
        decay={1.65}
      />
      <pointLight
        position={[-2.4, 4.0, -10.2]}
        color={isNight ? '#B83CFF' : '#FFB868'}
        intensity={isDay ? 4 : isNight ? 36 : 24}
        distance={18}
        decay={1.7}
      />
      <pointLight
        position={[0.0, 3.6, -4.6]}
        color="#FFAA38"
        intensity={isDay ? 8 : 50}
        distance={28}
        decay={1.65}
      />
      <pointLight
        position={[-1.4, 7.6, 8.2]}
        color="#FFAF46"
        intensity={isDay ? 10 : 46}
        distance={38}
        decay={1.6}
      />
      <pointLight
        position={[12.8, 7.8, -6.4]}
        color="#FFA93E"
        intensity={isDay ? 10 : 58}
        distance={38}
        decay={1.55}
      />
    </>
  );
}

export function SeatComparisonModal() {
  const isOpen = useVenueStore((s) => s.isCompareOpen);
  const close = useVenueStore((s) => s.closeCompareModal);
  const seatAId = useVenueStore((s) => s.compareSeatA);
  const seatBId = useVenueStore((s) => s.compareSeatB);
  const setCompareSeats = useVenueStore((s) => s.setCompareSeats);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const showOverrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);

  const [yawA, setYawA] = useState(0);
  const [yawB, setYawB] = useState(0);

  const seatA = SEATS_BY_ID[seatAId] ?? ALL_SEATS[0];
  const seatB = SEATS_BY_ID[seatBId] ?? ALL_SEATS[450];
  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? EMPTY_UPCOMING_SHOW;

  // Curated representative seat options across all 44 groups for effortless picking
  const seatOptions = useMemo(() => ALL_SEATS, []);

  if (!isOpen) return null;

  const handleBuyImmediately = async (seat: SeatRecord) => {
    if (!cartSeatIds.includes(seat.id)) {
      await toggleSeatInCart(seat.id);
    }
    close();
    setBookingModalOpen(true);
  };

  const renderInfoCard = (
    seat: SeatRecord,
    sideLabel: string,
    yawVal: number,
    onYaw: (v: number) => void,
    onChangeId: (id: string) => void
  ) => {
    const eff = getEffectiveSeatPricing(show, seat, showOverrides);
    const price = eff.price;
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const tierColor = getShowTierColor(show, eff.tier);
    const zoneInfo = getSeatZoneInfo(seat, eff.tier);

    return (
      <div className="flex flex-col gap-2.5 p-3.5 bg-[#0C131D]/90 border-t border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor={`compare-seat-${sideLabel}`}
              className="text-[11px] uppercase tracking-wider text-[#A1A8B3]"
            >
              {sideLabel}
            </label>
            <select
              id={`compare-seat-${sideLabel}`}
              name={`compareSeat_${sideLabel}`}
              value={seat.id}
              onChange={(e) => onChangeId(e.target.value)}
              className="bg-[#121D2B] text-[#F9DE91] border border-[#E8B951]/35 rounded-md px-2 py-1 text-xs font-semibold outline-none focus:border-[#E8B951]"
            >
              {seatOptions.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0B1118] text-white">
                  {s.id} • Khu {formatDisplayZoneLabel(s.zoneLabel)} ({s.tier})
                </option>
              ))}
            </select>
          </div>
          <div className="text-right">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold text-white"
              style={{ backgroundColor: tierColor }}
            >
              {eff.tier}
            </span>
          </div>
        </div>

        {/* Look left/right mini slider */}
        <div className="flex items-center gap-2 text-[11px] text-[#A1A8B3]">
          <Compass className="w-3.5 h-3.5 text-[#E8B951] shrink-0" />
          <label htmlFor={`compare-yaw-${sideLabel}`}>Xoay đầu:</label>
          <input
            id={`compare-yaw-${sideLabel}`}
            name={`compareYaw_${sideLabel}`}
            type="range"
            min={-0.85}
            max={0.85}
            step={0.02}
            value={yawVal}
            onChange={(e) => onYaw(parseFloat(e.target.value))}
            className="flex-1 accent-[#E8B951] h-1"
          />
          <button
            type="button"
            onClick={() => onYaw(0)}
            className="text-[10px] text-[#F9DE91] hover:underline"
          >
            Giữa
          </button>
        </div>

        {/* Simulated spatial comparison metrics */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-2">
            <div className="text-[10px] text-[#A1A8B3] flex items-center gap-1">
              <Ruler className="w-3 h-3 text-[#E8B951]" /> Khoảng cách mô phỏng
            </div>
            <div className="font-semibold text-white mt-0.5">~{seat.distanceToStage} m</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-2">
            <div className="text-[10px] text-[#A1A8B3]">Cao độ / Góc lệch</div>
            <div className="font-semibold text-white mt-0.5">
              +{seat.elevation.toFixed(1)}m • {seat.viewAngleOffsetDeg}°
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-2">
            <div className="text-[10px] text-[#A1A8B3]">Không gian</div>
            <div className="font-medium text-[#E5E7EB] mt-0.5 truncate">{zoneInfo.shelterLabel}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-2">
            <div className="text-[10px] text-[#A1A8B3]">Giá vé (mẫu)</div>
            <div className="font-bold text-[#F9DE91] mt-0.5">{price.toLocaleString('vi-VN')}đ</div>
          </div>
        </div>

        {/* Concise official zone note (small text) */}
        <div
          className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-[10.5px] leading-snug border ${
            zoneInfo.limitedSightline || seat.obstructionNote
              ? 'bg-amber-500/10 border-amber-400/35 text-amber-200'
              : 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200'
          }`}
        >
          {zoneInfo.limitedSightline || seat.obstructionNote ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
          )}
          <span>
            {zoneInfo.compactLine}
            {seat.obstructionNote ? ` · ${seat.obstructionNote}` : ''}
          </span>
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              close();
              enterSeatView(seat.id);
            }}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white border border-white/15 transition"
          >
            <Eye className="w-3.5 h-3.5 text-[#F9DE91]" /> Ngồi thử 360°
          </button>
          <button
            type="button"
            disabled={status !== 'available' && !inCart}
            onClick={() => void handleBuyImmediately(seat)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
              status !== 'available' && !inCart
                ? 'bg-white/5 text-white/35 cursor-not-allowed border border-white/10'
                : 'gold-cta'
            }`}
          >
            {inCart ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" /> Thanh toán ngay
              </>
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5" /> Chọn mua ghế này
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 md:p-6">
      <div className="glass-panel w-full max-w-6xl rounded-2xl overflow-hidden shadow-2xl border border-[#E8B951]/35 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0A1018]/90">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="w-5 h-5 text-[#E8B951]" />
            <div>
              <h2 className="text-sm md:text-base font-bold text-[#F9DE91]">
                So sánh góc nhìn trực tiếp từ hai ghế (Mô phỏng 3D)
              </h2>
              <p className="text-[11px] text-[#A1A8B3]">
                Quan sát song song tầm nhìn sân khấu ở cao độ tầm mắt — mọi khoảng cách và vật cản là dữ liệu mô phỏng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-[#A1A8B3] hover:text-white transition"
            aria-label="Đóng so sánh ghế"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Split-Viewport 3D Render Canvas */}
        <div className="relative h-[260px] md:h-[360px] w-full bg-[#060A12] shrink-0">
          <Canvas
            dpr={[1, 2]}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
          >
            <Suspense fallback={null}>
              <LightComparisonScene />
              <SplitSeatCameras
                seatA={seatA}
                seatB={seatB}
                yawOffsetA={yawA}
                yawOffsetB={yawB}
              />
            </Suspense>
          </Canvas>
          {/* Center Split Divider */}
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-[#E8B951]/10 via-[#E8B951]/80 to-[#E8B951]/10" />
          {/* Overlay Badges */}
          <div className="pointer-events-none absolute top-3 left-3 max-w-[46%] truncate px-2.5 py-1 rounded-md bg-black/75 border border-[#E8B951]/40 text-[11px] sm:text-xs font-bold text-[#F9DE91]">
            Ghế 1: {seatA.id} • Khu {formatDisplayZoneLabel(seatA.zoneLabel)}
          </div>
          <div className="pointer-events-none absolute top-3 right-3 max-w-[46%] truncate px-2.5 py-1 rounded-md bg-black/75 border border-[#E8B951]/40 text-[11px] sm:text-xs font-bold text-[#F9DE91]">
            Ghế 2: {seatB.id} • Khu {formatDisplayZoneLabel(seatB.zoneLabel)}
          </div>
        </div>

        {/* Side-by-side Specs & Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10 overflow-y-auto">
          {renderInfoCard(seatA, 'Ghế 1', yawA, setYawA, (id) => setCompareSeats(id, seatB.id))}
          {renderInfoCard(seatB, 'Ghế 2', yawB, setYawB, (id) => setCompareSeats(seatA.id, id))}
        </div>
      </div>
    </div>
  );
}
