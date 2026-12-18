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
import { DEMO_SHOWS } from '@/data/showsData';
import { AmphitheaterTiers } from '@/scene/architecture/AmphitheaterTiers';
import { StructuralAndFacilities } from '@/scene/architecture/StructuralAndFacilities';
import { SeatingSystem } from '@/scene/seating/SeatingSystem';
import { CurvedStage } from '@/scene/stage/CurvedStage';
import { MountainTerrain } from '@/scene/terrain/MountainTerrain';
import { PineForestAndFoliage } from '@/scene/vegetation/PineForestAndFoliage';
import { useVenueStore } from '@/store/useVenueStore';
import type { SeatRecord, TicketTier } from '@/types/venue';

const TIER_BADGE_COLORS: Record<TicketTier, string> = {
  VVIP: '#C0267D',
  VIP: '#DC2626',
  Standard: '#2563EB',
  Economy: '#B45309',
};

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

const SHELTER_LABELS: Record<SeatRecord['shelter'], string> = {
  covered: 'Dưới mái che',
  'semi-covered': 'Mái bạt / Bán ngoài trời',
  'open-air': 'Ngoài trời thoáng đãng',
};

export function SeatComparisonModal() {
  const isOpen = useVenueStore((s) => s.isCompareOpen);
  const close = useVenueStore((s) => s.closeCompareModal);
  const seatAId = useVenueStore((s) => s.compareSeatA);
  const seatBId = useVenueStore((s) => s.compareSeatB);
  const setCompareSeats = useVenueStore((s) => s.setCompareSeats);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);

  const [yawA, setYawA] = useState(0);
  const [yawB, setYawB] = useState(0);

  const seatA = SEATS_BY_ID[seatAId] ?? ALL_SEATS[0];
  const seatB = SEATS_BY_ID[seatBId] ?? ALL_SEATS[450];
  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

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
    const price = show.tierPrices[seat.tier];
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);

    return (
      <div className="flex flex-col gap-3 p-3.5 sm:p-4 bg-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <label
              htmlFor={`compare-seat-${sideLabel}`}
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 shrink-0"
            >
              {sideLabel}
            </label>
            <select
              id={`compare-seat-${sideLabel}`}
              name={`compareSeat_${sideLabel}`}
              value={seat.id}
              onChange={(e) => onChangeId(e.target.value)}
              className="min-w-0 flex-1 sm:flex-none bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-slate-900 transition"
            >
              {seatOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} • {s.zoneLabel} ({s.tier})
                </option>
              ))}
            </select>
          </div>
          <span
            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white shrink-0"
            style={{ backgroundColor: TIER_BADGE_COLORS[seat.tier] }}
          >
            {seat.tier}
          </span>
        </div>

        {/* Look left/right mini slider */}
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Compass className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
          <label htmlFor={`compare-yaw-${sideLabel}`} className="text-[11px] font-medium shrink-0">
            Xoay đầu:
          </label>
          <input
            id={`compare-yaw-${sideLabel}`}
            name={`compareYaw_${sideLabel}`}
            type="range"
            min={-0.85}
            max={0.85}
            step={0.02}
            value={yawVal}
            onChange={(e) => onYaw(parseFloat(e.target.value))}
            className="flex-1 accent-[#B45309] h-1.5 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => onYaw(0)}
            className="text-[11px] font-semibold text-[#B45309] hover:underline shrink-0"
          >
            Giữa
          </button>
        </div>

        {/* Simulated spatial comparison metrics */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <Ruler className="w-3 h-3 text-[#B45309] shrink-0" />
              <span className="truncate">Khoảng cách mô phỏng</span>
            </div>
            <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
              ~{seat.distanceToStage} m
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-[11px] text-slate-500">Cao độ / Góc lệch</div>
            <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
              +{seat.elevation.toFixed(1)}m • {seat.viewAngleOffsetDeg}°
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-[11px] text-slate-500">Không gian</div>
            <div className="font-medium text-slate-800 mt-0.5 truncate">
              {SHELTER_LABELS[seat.shelter]}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-[11px] text-slate-500">Giá vé (mẫu)</div>
            <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
              {price.toLocaleString('vi-VN')}đ
            </div>
          </div>
        </div>

        {/* Modeled obstruction disclaimer */}
        <div
          className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed border ${
            seat.obstructionNote
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {seat.obstructionNote ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B45309]" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-700" />
          )}
          <span>
            {seat.obstructionNote ??
              'Không phát hiện vật cản chính trong mô hình 3D (thông số mô phỏng tham khảo).'}
          </span>
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              close();
              enterSeatView(seat.id);
            }}
            className="btn-secondary flex-1 min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
          >
            <Eye className="w-3.5 h-3.5 text-[#B45309]" /> Ngồi thử 360°
          </button>
          <button
            type="button"
            disabled={status !== 'available' && !inCart}
            onClick={() => void handleBuyImmediately(seat)}
            className={`flex-1 min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold ${
              status !== 'available' && !inCart
                ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                : 'btn-primary'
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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-2.5 sm:p-4 md:p-6"
    >
      <div className="bg-white border border-slate-200 w-full max-w-6xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4 text-[#B45309]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                So sánh góc nhìn trực tiếp từ hai ghế (Mô phỏng 3D)
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Quan sát song song tầm nhìn sân khấu ở cao độ tầm mắt — dữ liệu khoảng cách &amp; vật cản mang tính tham khảo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
            aria-label="Đóng so sánh ghế"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Split-Viewport 3D Render Canvas */}
        <div className="relative h-[210px] sm:h-[280px] md:h-[340px] w-full bg-slate-900 shrink-0 border-b border-slate-200">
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
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/80 shadow-sm" />
          {/* Light Overlay Seat Pills */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 max-w-[45%] truncate px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-sm border border-slate-200 shadow-sm text-[11px] font-semibold text-slate-900">
            Ghế 1: {seatA.id} • {seatA.zoneLabel}
          </div>
          <div className="pointer-events-none absolute top-2.5 right-2.5 max-w-[45%] truncate px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-sm border border-slate-200 shadow-sm text-[11px] font-semibold text-slate-900">
            Ghế 2: {seatB.id} • {seatB.zoneLabel}
          </div>
        </div>

        {/* Side-by-side Specs & Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-y-auto flex-1 min-h-0">
          {renderInfoCard(seatA, 'Ghế 1', yawA, setYawA, (id) => setCompareSeats(id, seatB.id))}
          {renderInfoCard(seatB, 'Ghế 2', yawB, setYawB, (id) => setCompareSeats(seatA.id, id))}
        </div>
      </div>
    </div>
  );
}
