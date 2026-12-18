import { Component, type ErrorInfo, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
  X,
} from 'lucide-react';
import { LIGHTING_CONFIGS } from '@/config/lightingConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  formatVnd,
  SHELTER_DETAIL_2D,
  TIER_DESIGN_2D,
} from '@/features/booking-2d/designTokens2D';
import { AmphitheaterTiers } from '@/scene/architecture/AmphitheaterTiers';
import { StructuralAndFacilities } from '@/scene/architecture/StructuralAndFacilities';
import { SeatingSystem } from '@/scene/seating/SeatingSystem';
import { CurvedStage } from '@/scene/stage/CurvedStage';
import { MountainTerrain } from '@/scene/terrain/MountainTerrain';
import { PineForestAndFoliage } from '@/scene/vegetation/PineForestAndFoliage';
import { useVenueStore } from '@/store/useVenueStore';
import type { SeatRecord } from '@/types/venue';

class ComparisonCanvasBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Graceful fallback when WebGL is unavailable
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center px-4 text-center text-xs text-[#B8B8C0] bg-[#18181B]">
          Thiết bị hiện không hỗ trợ hiển thị WebGL 3D song song — bạn vẫn có thể đối chiếu thông số chi tiết ở bên dưới.
        </div>
      );
    }
    return this.props.children;
  }
}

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

    gl.setViewport(0, 0, halfW, h);
    gl.setScissor(0, 0, halfW, h);
    gl.render(scene, camA.current);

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
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);

  const [yawA, setYawA] = useState(0);
  const [yawB, setYawB] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  const seatA = SEATS_BY_ID[seatAId] ?? ALL_SEATS[0];
  const seatB = SEATS_BY_ID[seatBId] ?? ALL_SEATS[450];
  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  const seatOptions = useMemo(() => ALL_SEATS, []);

  if (!isOpen) return null;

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
    const td = TIER_DESIGN_2D[seat.tier];

    return (
      <div className="flex flex-col gap-3.5 p-4 sm:p-5 bg-[#38383D]">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <label
              htmlFor={`compare-seat-${sideLabel}`}
              className="text-xs font-semibold text-[#B8B8C0] shrink-0"
            >
              {sideLabel}
            </label>
            <select
              id={`compare-seat-${sideLabel}`}
              name={`compareSeat_${sideLabel}`}
              value={seat.id}
              onChange={(e) => onChangeId(e.target.value)}
              className="min-w-0 flex-1 sm:flex-none h-10 tb-input rounded-[8px] px-3 text-[13px] font-semibold text-white cursor-pointer"
            >
              {seatOptions.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#27272A] text-white">
                  {s.id} • {s.zoneLabel} ({s.tier})
                </option>
              ))}
            </select>
          </div>
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-xs font-bold shrink-0"
            style={{
              backgroundColor: td.fill,
              color: td.textOnFill,
            }}
          >
            {td.shortLabel}
          </span>
        </div>

        {/* Look left/right slider */}
        <div className="flex items-center gap-2.5 text-xs text-[#B8B8C0]">
          <Compass className="w-4 h-4 text-[#2DC275] shrink-0" />
          <label htmlFor={`compare-yaw-${sideLabel}`} className="font-medium shrink-0">
            Góc nhìn ngang:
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
            className="flex-1 accent-[#2DC275] h-1.5 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => onYaw(0)}
            className="text-xs font-semibold text-[#2DC275] hover:underline shrink-0 cursor-pointer"
          >
            Trực diện
          </button>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-2.5 text-[13px]">
          <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] p-3">
            <div className="text-[11.5px] text-[#B8B8C0] flex items-center gap-1">
              <Ruler className="w-3.5 h-3.5 text-[#2DC275] shrink-0" />
              <span className="truncate">Khoảng cách sân khấu</span>
            </div>
            <div className="font-semibold text-white mt-0.5 tabular-nums">
              ~{seat.distanceToStage}m
            </div>
          </div>
          <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] p-3">
            <div className="text-[11.5px] text-[#B8B8C0]">Cao độ &amp; Góc nhìn</div>
            <div className="font-semibold text-white mt-0.5 tabular-nums">
              +{seat.elevation.toFixed(1)}m • {seat.viewAngleOffsetDeg}°
            </div>
          </div>
          <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] p-3">
            <div className="text-[11.5px] text-[#B8B8C0]">Không gian</div>
            <div className="font-medium text-white mt-0.5 truncate">
              {SHELTER_DETAIL_2D[seat.shelter]}
            </div>
          </div>
          <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] p-3">
            <div className="text-[11.5px] text-[#B8B8C0]">Giá vé</div>
            <div className="font-bold text-[#2DC275] mt-0.5 tabular-nums">
              {formatVnd(price)}
            </div>
          </div>
        </div>

        {/* Sightline Note */}
        <div
          className={`flex items-start gap-2 rounded-[8px] px-3 py-2.5 text-xs leading-relaxed border ${
            seat.obstructionNote
              ? 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]'
              : 'bg-[#2DC275]/15 border-[#2DC275]/35 text-[#2DC275]'
          }`}
        >
          {seat.obstructionNote ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>
            {seat.obstructionNote ??
              'Tầm nhìn thoáng hướng trực diện sân khấu trong mô hình không gian 3D.'}
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              close();
              enterSeatView(seat.id);
            }}
            className="tb-btn-secondary flex-1 h-11 flex items-center justify-center gap-1.5 px-3 rounded-[8px] text-[13px] font-semibold cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[#2DC275]" />
            <span>Ngồi thử 360°</span>
          </button>
          <button
            type="button"
            disabled={status !== 'available' && !inCart}
            onClick={() => void toggleSeatInCart(seat.id)}
            className={`flex-1 h-11 flex items-center justify-center gap-1.5 px-3 rounded-[8px] text-[13px] font-bold transition ${
              inCart
                ? 'bg-[#2DC275]/15 text-[#2DC275] border border-[#2DC275] cursor-pointer'
                : status !== 'available'
                  ? 'bg-[#27272A] text-[#92929D] border border-[#48484E] cursor-not-allowed'
                  : 'tb-btn-primary text-[#18181B] cursor-pointer'
            }`}
          >
            {inCart ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã chọn ghế này</span>
              </>
            ) : status === 'available' ? (
              <span>Chọn ghế {seat.id}</span>
            ) : (
              <span>Không khả dụng</span>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 md:p-6"
    >
      <div className="bg-[#38383D] border border-[#48484E] text-white w-full max-w-6xl rounded-[10px] overflow-hidden flex flex-col max-h-[92dvh] tb-popover-anim">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#48484E] bg-[#18181B] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[8px] bg-[#2DC275]/15 border border-[#2DC275]/35 text-[#2DC275] flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] sm:text-[20px] font-bold text-white truncate">
                So sánh góc nhìn từ hai vị trí
              </h2>
              <p className="text-[12.5px] text-[#B8B8C0] truncate">
                Mô phỏng song song tầm mắt thực tế hướng về sân khấu Mơ Màng Show
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCompareSeats(seatB.id, seatA.id);
                setYawA(yawB);
                setYawB(yawA);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-[8px] tb-btn-secondary text-xs font-semibold cursor-pointer"
              title="Đổi vị trí 2 ghế"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#2DC275]" />
              <span>Đổi bên</span>
            </button>
            <button
              type="button"
              onClick={close}
              className="w-10 h-10 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              aria-label="Đóng so sánh ghế"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Split-Viewport 3D Render Canvas */}
        <div className="tb-keep-dark relative h-[200px] sm:h-[270px] md:h-[320px] w-full bg-[#18181B] shrink-0 border-b border-[#48484E]">
          <ComparisonCanvasBoundary>
            <Canvas
              dpr={[1, 2]}
              gl={{
                antialias: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.08,
              }}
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
          </ComparisonCanvasBoundary>
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/50" />
          <div className="pointer-events-none absolute top-3 left-3 max-w-[44%] truncate px-3 py-1 rounded-[6px] bg-[#18181B]/90 border border-[#48484E] text-xs font-semibold text-white">
            Vị trí 1: {seatA.id} • Khu {seatA.zoneLabel}
          </div>
          <div className="pointer-events-none absolute top-3 right-3 max-w-[44%] truncate px-3 py-1 rounded-[6px] bg-[#18181B]/90 border border-[#48484E] text-xs font-semibold text-white">
            Vị trí 2: {seatB.id} • Khu {seatB.zoneLabel}
          </div>
        </div>

        {/* Side-by-side Specs & Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#4B4B50] overflow-y-auto flex-1 min-h-0">
          {renderInfoCard(seatA, 'Vị trí 1', yawA, setYawA, (id) => setCompareSeats(id, seatB.id))}
          {renderInfoCard(seatB, 'Vị trí 2', yawB, setYawB, (id) => setCompareSeats(seatA.id, id))}
        </div>
      </div>
    </div>
  );
}
