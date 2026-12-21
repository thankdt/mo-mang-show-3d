import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CameraOff,
  CheckCircle2,
  Coffee,
  Copy,
  Eye,
  History,
  QrCode,
  RotateCcw,
  Search,
  Smartphone,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { AdminModalPortal } from '@/features/admin/AdminModalPortal';
import { MoMangETicketCard } from '@/features/tickets/MoMangETicketCard';
import { adminApi } from '@/services/adminApi';
import { classifyScannedCode, getTicketBeverageCode } from '@/utils/code128';
import type { AdminUser, BeverageScanLogRecord, IssuedTicket, ShowEvent } from '@/types/venue';

type DeskMode = 'gate' | 'beverage';

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string; format?: string }>>;
}

type NativeBarcodeDetectorCtor = new (opts?: { formats?: string[] }) => NativeBarcodeDetector;

const QUICK_DRINK_NOTES = ['Cà phê', 'Trà đào', 'Trà trái cây', 'Nước ép', 'Mocktail', 'Nước suối'];

function playScanTone(kind: 'ok' | 'duplicate' | 'error') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const beep = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      gain = 0.14
    ) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      g.gain.setValueAtTime(gain, now + startOffset);
      g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };
    if (kind === 'ok') {
      beep(880, 0, 0.09, 'sine', 0.14);
      beep(1320, 0.09, 0.14, 'sine', 0.16);
    } else if (kind === 'duplicate') {
      beep(240, 0, 0.16, 'sawtooth', 0.15);
      beep(190, 0.18, 0.22, 'sawtooth', 0.15);
    } else {
      beep(320, 0, 0.18, 'triangle', 0.14);
    }
    setTimeout(() => void ctx.close(), 600);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function CheckinTab({
  shows,
  liveTick,
  user,
}: {
  shows: ShowEvent[];
  liveTick: number;
  user: AdminUser;
}) {
  const [deskMode, setDeskMode] = useState<DeskMode>('gate');
  const [selectedShowId, setSelectedShowId] = useState<string>(shows[0]?.id || 'ALL');
  const [gateName, setGateName] = useState('Quầy cổng chính');
  const [stationName, setStationName] = useState('Quầy Bar chính');
  const [drinkNote, setDrinkNote] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showBeverageLogs, setShowBeverageLogs] = useState(false);

  const [tickets, setTickets] = useState<
    Array<IssuedTicket & { paymentStatus?: string; showTitle?: string; showDateLabel?: string }>
  >([]);
  const [beverageLogs, setBeverageLogs] = useState<BeverageScanLogRecord[]>([]);
  const [previewTicket, setPreviewTicket] = useState<
    (IssuedTicket & { showTitle?: string; showDateLabel?: string }) | null
  >(null);

  const [lastResult, setLastResult] = useState<{
    mode: DeskMode;
    ok: boolean;
    code: string;
    message: string;
    rawScanned?: string;
    ticket?: IssuedTicket;
  } | null>(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [hasNativeBarcodeDetector] = useState<boolean>(() =>
    typeof window !== 'undefined' && 'BarcodeDetector' in window
  );
  const [showHuyApiDoc, setShowHuyApiDoc] = useState(false);
  const [copiedNote, setCopiedNote] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const lastDecodeAtRef = useRef<number>(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadTickets = useCallback(async () => {
    const res = await adminApi.searchTickets(debouncedSearch, selectedShowId);
    if (res.ok) setTickets(res.tickets);
  }, [debouncedSearch, selectedShowId]);

  const loadBeverageLogs = useCallback(async () => {
    const res = await adminApi.getBeverageLogs(selectedShowId);
    if (res.ok) setBeverageLogs(res.logs);
  }, [selectedShowId]);

  useEffect(() => {
    void loadTickets();
    if (deskMode === 'beverage' || showBeverageLogs) {
      void loadBeverageLogs();
    }
  }, [loadTickets, loadBeverageLogs, liveTick, deskMode, showBeverageLogs]);

  // Refocus USB barcode gun input whenever mode switches
  useEffect(() => {
    setStatusFilter('all');
    setTimeout(() => scanInputRef.current?.focus(), 60);
  }, [deskMode]);

  const handleGateScan = useCallback(
    async (raw: string, commit = true) => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      const classified = classifyScannedCode(cleaned);
      if (classified.kind === 'beverage') {
        setLastResult({
          mode: 'gate',
          ok: false,
          code: 'BEVERAGE_CODE_AT_GATE',
          rawScanned: cleaned,
          message: `Bạn vừa quét mã VÉ NƯỚC (${classified.beverageCode}) ở tab Cổng vào cửa. Bấm nút bên dưới để chuyển sang Quầy Bar & đổi nước ngay!`,
        });
        if (soundEnabled) playScanTone('error');
        return;
      }

      const res = await adminApi.scanTicket({
        qrRaw: cleaned,
        showId: selectedShowId,
        gateName,
        commit,
      });
      setLastResult({
        mode: 'gate',
        ok: res.ok,
        code: res.code,
        rawScanned: cleaned,
        message: res.message,
        ticket: res.ticket,
      });
      if (soundEnabled) {
        if (res.ok) playScanTone('ok');
        else if (res.code === 'ALREADY_CHECKED_IN' || res.code === 'INVALID_SIGNATURE') playScanTone('duplicate');
        else playScanTone('error');
      }
      if (commit) {
        void loadTickets();
      }
      setTimeout(() => scanInputRef.current?.focus(), 60);
    },
    [selectedShowId, gateName, loadTickets, soundEnabled]
  );

  const handleBeverageScan = useCallback(
    async (raw: string, commit = true) => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      const res = await adminApi.scanBeverage({
        barcodeRaw: cleaned,
        showId: selectedShowId,
        stationName,
        note: drinkNote.trim(),
        commit,
      });
      setLastResult({
        mode: 'beverage',
        ok: res.ok,
        code: res.code,
        rawScanned: cleaned,
        message: res.message,
        ticket: res.ticket,
      });
      if (soundEnabled) {
        if (res.ok) playScanTone('ok');
        else if (res.code === 'BEVERAGE_ALREADY_REDEEMED') playScanTone('duplicate');
        else playScanTone('error');
      }
      if (commit) {
        void loadTickets();
        void loadBeverageLogs();
      }
      setTimeout(() => scanInputRef.current?.focus(), 60);
    },
    [selectedShowId, stationName, drinkNote, loadTickets, loadBeverageLogs, soundEnabled]
  );

  const handleScanValue = useCallback(
    async (raw: string, commit = true) => {
      if (deskMode === 'beverage') {
        await handleBeverageScan(raw, commit);
      } else {
        await handleGateScan(raw, commit);
      }
    },
    [deskMode, handleBeverageScan, handleGateScan]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  useEffect(() => {
    if (!cameraOn) return;
    let rafId = 0;
    let active = true;
    let detecting = false;

    const DetectorCtor = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor })
      .BarcodeDetector;
    let barcodeDetector: NativeBarcodeDetector | null = null;
    if (DetectorCtor) {
      try {
        barcodeDetector = new DetectorCtor({
          formats: ['code_128', 'code_39', 'ean_13', 'qr_code'],
        });
      } catch {
        barcodeDetector = null;
      }
    }

    const emitDecoded = (value: string) => {
      const now = Date.now();
      if (value !== lastScannedRef.current.code || now - lastScannedRef.current.at > 2600) {
        lastScannedRef.current = { code: value, at: now };
        void handleScanValue(value, true);
      }
    };

    const start = async () => {
      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const tick = (ts: number) => {
          if (!active) return;
          if (!detecting && ts - lastDecodeAtRef.current >= 160) {
            lastDecodeAtRef.current = ts;
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
              if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

                if (barcodeDetector) {
                  detecting = true;
                  void barcodeDetector
                    .detect(canvas)
                    .then((found) => {
                      const hit = found.find((f) => f.rawValue)?.rawValue;
                      if (hit && active) {
                        emitDecoded(hit);
                        return;
                      }
                      // Fallback to jsQR if native detector didn't catch a tilted QR
                      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                      const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                        inversionAttempts: 'dontInvert',
                      });
                      if (qr?.data && active) emitDecoded(qr.data);
                    })
                    .catch(() => {
                      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                      const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                        inversionAttempts: 'dontInvert',
                      });
                      if (qr?.data && active) emitDecoded(qr.data);
                    })
                    .finally(() => {
                      detecting = false;
                    });
                } else {
                  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                  const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                    inversionAttempts: 'dontInvert',
                  });
                  if (decoded?.data) emitDecoded(decoded.data);
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Không mở được camera (${err.message}). Dùng súng quét Barcode USB hoặc nhập mã bên phải.`
            : 'Không có quyền truy cập camera.'
        );
        setCameraOn(false);
      }
    };
    void start();

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [cameraOn, handleScanValue, stopCamera]);

  const activeTickets = useMemo(() => tickets.filter((t) => t.status !== 'cancelled'), [tickets]);
  const checkedInCount = useMemo(
    () => activeTickets.filter((t) => t.status === 'checked_in').length,
    [activeTickets]
  );
  const validCount = activeTickets.length;

  const totalDrinksCount = useMemo(
    () => activeTickets.reduce((acc, t) => acc + Math.max(1, t.beverageTotal ?? 1), 0),
    [activeTickets]
  );
  const redeemedDrinksCount = useMemo(
    () => activeTickets.reduce((acc, t) => acc + Math.max(0, t.beverageRedeemed ?? 0), 0),
    [activeTickets]
  );
  const remainingDrinksCount = Math.max(0, totalDrinksCount - redeemedDrinksCount);

  const filteredTickets = useMemo(() => {
    if (statusFilter === 'all') return tickets;
    if (deskMode === 'gate') {
      return statusFilter === 'done'
        ? tickets.filter((t) => t.status === 'checked_in')
        : tickets.filter((t) => t.status === 'valid');
    }
    return statusFilter === 'done'
      ? tickets.filter((t) => (t.beverageRemaining ?? Math.max(0, (t.beverageTotal ?? 1) - (t.beverageRedeemed ?? 0))) === 0)
      : tickets.filter(
          (t) =>
            t.status !== 'cancelled' &&
            (t.beverageRemaining ?? Math.max(0, (t.beverageTotal ?? 1) - (t.beverageRedeemed ?? 0))) > 0
        );
  }, [tickets, statusFilter, deskMode]);

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedNote(`Đã sao chép ${label}`);
    setTimeout(() => setCopiedNote(null), 2500);
  };

  const isBeverageMode = deskMode === 'beverage';

  return (
    <div className="space-y-5">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">
            {isBeverageMode ? 'Quầy Bar — Quản lý Vé Nước (Barcode)' : 'Soát vé tại cổng (QR & Barcode)'}
          </h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            {isBeverageMode
              ? 'Quét mã vạch Code 128 trên cuống Vé Nước (DRK-...) bằng súng quét USB hoặc camera để trừ suất đồ uống chống trùng.'
              : 'Quét mã QR hoặc mã vạch vào cửa (Code 128) bằng camera, súng quét USB — đồng bộ thời gian thực.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 sm:flex-wrap w-full lg:w-auto">
          <select
            value={selectedShowId}
            onChange={(e) => setSelectedShowId(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 text-[13px]"
          >
            <option value="ALL">Tất cả suất diễn</option>
            {shows.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.artist} — {sh.dateLabel}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 sm:contents gap-2">
            {isBeverageMode ? (
              <input
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="Tên quầy Bar"
                className="w-full sm:w-36 px-3 py-2 text-[13px]"
              />
            ) : (
              <input
                value={gateName}
                onChange={(e) => setGateName(e.target.value)}
                placeholder="Tên cổng"
                className="w-full sm:w-36 px-3 py-2 text-[13px]"
              />
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`w-full sm:w-auto px-3 py-2 rounded-[10px] border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                soundEnabled
                  ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857]'
                  : 'bg-white border-[#CBD5E1] text-[#334155]'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 shrink-0" /> : <VolumeX className="w-4 h-4 shrink-0" />}
              <span>{soundEnabled ? 'Âm: Bật' : 'Âm: Tắt'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowHuyApiDoc((v) => !v)}
            className="apple-btn-secondary w-full sm:w-auto px-3.5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#0071E3]" /> API App Mobile
          </button>
        </div>
      </div>

      {/* Prominent 2-Mode Segmented Switcher: Gate Check-in vs Bar Beverage Barcode */}
      <div className="inline-flex flex-wrap p-1 rounded-2xl bg-[#E2E8F0]/80 border border-[#CBD5E1] gap-1 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setDeskMode('gate')}
          className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-[13.5px] font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
            deskMode === 'gate'
              ? 'bg-white text-[#0F172A] shadow-sm border border-[#CBD5E1]'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <QrCode className="w-4 h-4 text-[#0071E3]" />
          <span>Soát vé vào cửa</span>
          <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[11px] font-extrabold tabular-nums">
            {checkedInCount}/{validCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setDeskMode('beverage')}
          className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-[13.5px] font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
            deskMode === 'beverage'
              ? 'bg-[#FFFBEB] text-[#92400E] shadow-sm border border-[#F59E0B]'
              : 'text-[#475569] hover:text-[#92400E]'
          }`}
        >
          <Coffee className="w-4 h-4 text-[#D97706]" />
          <span>Quầy Bar — Quét Vé Nước (Barcode)</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-[#92400E] text-[11px] font-extrabold tabular-nums">
            {redeemedDrinksCount}/{totalDrinksCount}
          </span>
        </button>
      </div>

      {showHuyApiDoc && (
        <div className="apple-card p-5 space-y-3 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-[#0F172A] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#0071E3]" />
              Thông số API quét QR / Barcode vào cửa &amp; đổi Vé Nước
            </div>
            {copiedNote && <span className="text-[#047857] text-[12.5px] font-semibold">{copiedNote}</span>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono text-[12px]">
            {[
              ['POST /api/auth/login', 'Lấy JWT Bearer Token (soatve1 / 123456)'],
              ['POST /api/mobile/tickets/checkin', 'Quét QR / Code 128 xác nhận vào cửa atomic'],
              ['POST /api/mobile/tickets/beverage/redeem', 'Quét Barcode DRK-... xác nhận đổi 01 đồ uống atomic'],
              ['GET /api/checkin/beverage/stats', 'Thống kê tổng vé nước đã đổi & còn lại theo suất diễn'],
              ['POST /api/mobile/tickets/checkin/batch', 'Đồng bộ hàng loạt khi mất sóng 4G'],
              ['GET /api/mobile/shows/:showId/manifest', 'Tải bảng hash vé cho chế độ offline'],
            ].map(([ep, desc]) => (
              <div
                key={ep}
                className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[#0F172A] font-bold truncate">{ep}</div>
                  <div className="text-[#475569] font-sans text-[12px] mt-0.5">{desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`${window.location.origin}${ep.split(' ')[1]}`, ep)}
                  className="p-1.5 rounded-lg text-[#334155] hover:text-[#0071E3] hover:bg-[#EFF6FF] shrink-0 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scanner Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="apple-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-bold text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap">
              {isBeverageMode ? (
                <Barcode className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={2} />
              ) : (
                <QrCode className="w-4 h-4 text-[#0071E3] shrink-0" strokeWidth={2} />
              )}
              <span>Camera {hasNativeBarcodeDetector ? 'Barcode 1D + QR' : 'QR / Vé Nước'}</span>
            </span>
            <button
              type="button"
              onClick={() => (cameraOn ? stopCamera() : setCameraOn(true))}
              className={`px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                cameraOn ? 'bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C]' : 'apple-btn-primary'
              }`}
            >
              {cameraOn ? <CameraOff className="w-3.5 h-3.5 shrink-0" /> : <Camera className="w-3.5 h-3.5 shrink-0" />}
              {cameraOn ? 'Tắt Camera' : 'Bật Camera'}
            </button>
          </div>

          <div className="admin-keep-dark relative aspect-[4/3] rounded-xl bg-[#0B1220] border border-[#1E293B] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraOn ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {!cameraOn && (
              <div className="text-center p-5 space-y-2">
                <Camera className="w-9 h-9 text-slate-400 mx-auto" strokeWidth={1.6} />
                <div className="text-[12.5px] font-medium text-slate-200">
                  {isBeverageMode
                    ? 'Quét Barcode Code 128 hoặc QR Đổi Nước trên cuống vé khách hàng'
                    : 'Bấm "Bật Camera" để quét QR hoặc Barcode Code 128 vé khách hàng'}
                </div>
              </div>
            )}
            {cameraOn && (
              <div
                className={`pointer-events-none absolute inset-6 border-2 rounded-2xl ${
                  isBeverageMode ? 'border-[#F59E0B]' : 'border-[#34C759]'
                }`}
              />
            )}
          </div>

          <div className="text-[11.5px] text-[#475569]">
            {hasNativeBarcodeDetector
              ? 'Trình duyệt hỗ trợ nhận diện trực tiếp Barcode 1D (Code 128) & QR qua camera.'
              : 'Hỗ trợ quét QR Đổi Nước qua camera và quét Barcode 1D siêu tốc bằng súng quét USB/Bluetooth.'}
          </div>

          {cameraError && <div className="text-[12.5px] font-medium text-[#B45309]">{cameraError}</div>}
        </div>

        <div className="lg:col-span-2 apple-card p-5 flex flex-col justify-between gap-4">
          {/* Structured 3-Stat Live Counter (Gate vs Bar) */}
          {isBeverageMode ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
                <div className="text-[11.5px] font-semibold text-[#92400E]">Tổng suất nước</div>
                <div className="text-[22px] font-bold text-[#78350F] tabular-nums mt-0.5">{totalDrinksCount}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#86EFAC]">
                <div className="text-[11.5px] font-semibold text-[#065F46]">Đã đổi đồ uống</div>
                <div className="text-[22px] font-bold text-[#047857] tabular-nums mt-0.5">
                  {redeemedDrinksCount}
                  <span className="text-[12px] font-semibold text-[#059669] ml-1.5">
                    ({totalDrinksCount > 0 ? Math.round((redeemedDrinksCount / totalDrinksCount) * 100) : 0}%)
                  </span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
                <div className="text-[11.5px] font-semibold text-[#1E40AF]">Còn chưa đổi</div>
                <div className="text-[22px] font-bold text-[#1D4ED8] tabular-nums mt-0.5">{remainingDrinksCount}</div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1]">
                <div className="text-[11.5px] font-semibold text-[#475569]">Vé hợp lệ</div>
                <div className="text-[22px] font-bold text-[#0F172A] tabular-nums mt-0.5">{validCount}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#86EFAC]">
                <div className="text-[11.5px] font-semibold text-[#065F46]">Đã vào cửa</div>
                <div className="text-[22px] font-bold text-[#047857] tabular-nums mt-0.5">{checkedInCount}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
                <div className="text-[11.5px] font-semibold text-[#1E40AF]">Chưa vào</div>
                <div className="text-[22px] font-bold text-[#1D4ED8] tabular-nums mt-0.5">
                  {Math.max(0, validCount - checkedInCount)}
                </div>
              </div>
            </div>
          )}

          {/* USB Barcode Gun / Manual Scan Input */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[14.5px] font-bold text-[#0F172A]">
                {isBeverageMode
                  ? 'Quét súng Barcode USB hoặc nhập mã Vé Nước (DRK-...)'
                  : 'Quét súng Barcode / QR USB hoặc nhập mã vé (TKT-...)'}
              </div>
              <span className="text-[11.5px] font-medium text-[#475569]">
                Súng quét tự bấm Enter sau mỗi lần bắn mã
              </span>
            </div>

            {isBeverageMode && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-semibold text-[#475569] mr-1">Món khách chọn (tuỳ chọn):</span>
                {QUICK_DRINK_NOTES.map((item) => {
                  const active = drinkNote === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setDrinkNote(active ? '' : item)}
                      className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border cursor-pointer transition ${
                        active
                          ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                          : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#F59E0B]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleScanValue(scanInput, true);
                setScanInput('');
              }}
              className="flex flex-wrap sm:flex-nowrap gap-2"
            >
              <input
                ref={scanInputRef}
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder={
                  isBeverageMode
                    ? 'Bắn Barcode DRK-TKT-... hoặc mã vé TKT-...'
                    : 'Bắn Barcode/QR TKT-... để soát cổng'
                }
                className="flex-1 px-3.5 py-2.5 font-mono"
              />
              <button
                type="button"
                onClick={() => void handleScanValue(scanInput, false)}
                className="apple-btn-secondary px-4 py-2.5 text-[13px] cursor-pointer shrink-0"
              >
                Kiểm tra
              </button>
              <button
                type="submit"
                className={`px-4 py-2.5 rounded-[10px] text-[13px] font-bold cursor-pointer shrink-0 transition ${
                  isBeverageMode
                    ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                    : 'apple-btn-primary'
                }`}
              >
                {isBeverageMode ? 'Xác nhận đổi nước' : 'Xác nhận vào cửa'}
              </button>
            </form>
          </div>

          {/* Live Scan Result Banner */}
          {lastResult ? (
            <div
              className={`rounded-xl p-4 border flex items-start gap-3 ${
                lastResult.ok
                  ? 'bg-[#ECFDF5] border-[#6EE7B7]'
                  : lastResult.code === 'ALREADY_CHECKED_IN' || lastResult.code === 'BEVERAGE_ALREADY_REDEEMED'
                    ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                    : 'bg-[#FFFBEB] border-[#FCD34D]'
              }`}
            >
              {lastResult.ok ? (
                <CheckCircle2 className="w-6 h-6 text-[#047857] shrink-0 mt-0.5" />
              ) : lastResult.code === 'ALREADY_CHECKED_IN' || lastResult.code === 'BEVERAGE_ALREADY_REDEEMED' ? (
                <XCircle className="w-6 h-6 text-[#B91C1C] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-[#B45309] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[14px] font-bold ${
                      lastResult.ok
                        ? 'text-[#047857]'
                        : lastResult.code === 'ALREADY_CHECKED_IN' || lastResult.code === 'BEVERAGE_ALREADY_REDEEMED'
                          ? 'text-[#B91C1C]'
                          : 'text-[#B45309]'
                    }`}
                  >
                    {lastResult.code}
                  </span>
                  {lastResult.ticket && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#CBD5E1] text-[12px] font-mono font-bold text-[#0F172A]">
                      Ghế {lastResult.ticket.seatId} • {lastResult.ticket.zoneLabel} ({lastResult.ticket.tier})
                    </span>
                  )}
                </div>
                <div className="text-[13.5px] font-medium text-[#0F172A]">{lastResult.message}</div>
                {lastResult.code === 'BEVERAGE_CODE_AT_GATE' && lastResult.rawScanned && (
                  <button
                    type="button"
                    onClick={() => {
                      const codeToRedeem = lastResult.rawScanned!;
                      setDeskMode('beverage');
                      void handleBeverageScan(codeToRedeem, true);
                    }}
                    className="mt-1 px-3.5 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Coffee className="w-3.5 h-3.5" /> Chuyển sang Quầy Bar &amp; Xác nhận đổi nước ngay
                  </button>
                )}
                {lastResult.ticket && (
                  <div className="text-[12.5px] text-[#334155]">
                    Khách: <strong>{lastResult.ticket.customerName}</strong> • {lastResult.ticket.customerPhone} •{' '}
                    <span className="font-mono font-semibold">
                      {lastResult.mode === 'beverage'
                        ? getTicketBeverageCode(lastResult.ticket.ticketCode, lastResult.ticket.beverageCode)
                        : lastResult.ticket.ticketCode}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-5 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-[13px] font-medium text-[#475569]">
              {isBeverageMode ? (
                <>
                  Sẵn sàng quét <strong className="text-[#92400E]">Barcode Vé Nước (DRK-...)</strong> tại{' '}
                  <strong className="text-[#0F172A]">{stationName}</strong> — mỗi vé chỉ đổi đồ uống 01 lần.
                </>
              ) : (
                <>
                  Sẵn sàng soát vé tại <strong className="text-[#0F172A]">{gateName}</strong> — quét QR/Barcode khách
                  hàng hoặc chọn xác nhận ở danh sách bên dưới.
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tickets & Beverage Management Table */}
      <div className="apple-card overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-[15.5px] font-bold text-[#0F172A]">
              {isBeverageMode ? 'Danh sách quản lý Vé Nước' : 'Danh sách vé điện tử'}
            </div>
            <div className="inline-flex p-0.5 rounded-lg bg-[#E2E8F0] text-[12px] font-semibold">
              {(
                [
                  ['all', 'Tất cả'],
                  ['pending', isBeverageMode ? 'Chưa đổi nước' : 'Chưa vào'],
                  ['done', isBeverageMode ? 'Đã đổi nước' : 'Đã vào cửa'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    statusFilter === k ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {isBeverageMode && (
              <button
                type="button"
                onClick={() => setShowBeverageLogs((v) => !v)}
                className="apple-btn-secondary px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-[#D97706]" />
                {showBeverageLogs ? 'Ẩn nhật ký Bar' : `Nhật ký đổi nước (${beverageLogs.length})`}
              </button>
            )}
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm SĐT, mã đơn, mã vé, DRK-..., ghế..."
                className="w-full pl-9 pr-3 py-2"
              />
            </div>
          </div>
        </div>

        {/* Collapsible Beverage Redemption Audit Log */}
        {isBeverageMode && showBeverageLogs && (
          <div className="p-4 bg-[#FFFBEB]/60 border-b border-[#FDE68A] space-y-2">
            <div className="text-[13px] font-bold text-[#92400E] flex items-center gap-1.5">
              <History className="w-4 h-4" /> Nhật ký quét Barcode Vé Nước gần nhất
            </div>
            {beverageLogs.length === 0 ? (
              <div className="text-[12.5px] text-[#78350F]">Chưa có lượt quét vé nước nào cho suất diễn này.</div>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-amber-200/70 rounded-xl bg-white border border-amber-200">
                {beverageLogs.map((log) => (
                  <div key={log.id} className="px-3.5 py-2 text-[12px] flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold mr-2 ${
                          log.result === 'success'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.result === 'already_redeemed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.result === 'success'
                          ? 'Đã đổi'
                          : log.result === 'already_redeemed'
                            ? 'Trùng quét'
                            : log.result === 'undone'
                              ? 'Hoàn tác'
                              : log.result}
                      </span>
                      <span className="font-mono font-bold text-[#0F172A]">{log.beverage_code || log.ticket_code}</span>
                      {log.seat_id && <span className="text-[#475569]"> • Ghế {log.seat_id}</span>}
                      {log.note && <span className="text-[#92400E] font-semibold"> • {log.note}</span>}
                    </div>
                    <div className="text-[11.5px] text-[#475569] shrink-0">
                      {log.staff_name} ({log.station_name}) •{' '}
                      {new Date(log.scanned_at).toLocaleTimeString('vi-VN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {filteredTickets.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
              Không có vé phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            filteredTickets.map((t) => {
              const bevCode = getTicketBeverageCode(t.ticketCode, t.beverageCode);
              const bevTotal = Math.max(1, t.beverageTotal ?? 1);
              const bevRem = t.beverageRemaining ?? Math.max(0, bevTotal - (t.beverageRedeemed ?? 0));
              return (
                <div key={t.ticketCode} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[14.5px] text-[#0F172A]">
                        Ghế {t.seatId} • {t.tier}
                      </div>
                      <div className="text-[11.5px] font-mono text-[#475569] truncate">
                        Vé: {t.ticketCode}
                      </div>
                      <div className="text-[11.5px] font-mono text-[#92400E] truncate">
                        Nước: {bevCode}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {isBeverageMode ? (
                        bevRem > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#F59E0B] text-[#92400E] text-[11px] font-bold">
                            Còn {bevRem}/{bevTotal} nước
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[11px] font-bold">
                            Đã đổi nước
                          </span>
                        )
                      ) : t.status === 'checked_in' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[11px] font-bold">
                          Đã vào cửa
                        </span>
                      ) : t.status === 'cancelled' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] text-[11px] font-bold">
                          Đã hủy
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-bold">
                          Chưa vào
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] truncate">{t.customerName}</div>
                      <div className="text-[#475569] font-mono text-[12px]">{t.customerPhone}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewTicket(t)}
                        className="apple-btn-secondary p-2 cursor-pointer"
                        title="Xem thẻ vé & Barcode"
                      >
                        <Eye className="w-4 h-4 text-[#334155]" />
                      </button>
                      {isBeverageMode ? (
                        t.status !== 'cancelled' && bevRem > 0 ? (
                          <button
                            type="button"
                            onClick={() => void handleBeverageScan(bevCode, true)}
                            className="px-3.5 py-2 rounded-[10px] bg-[#D97706] hover:bg-[#B45309] text-white text-[12px] font-bold cursor-pointer"
                          >
                            Đổi nước
                          </button>
                        ) : bevRem === 0 && user.role === 'admin' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminApi.undoBeverage(t.ticketCode);
                              void loadTickets();
                              void loadBeverageLogs();
                            }}
                            className="apple-btn-secondary px-3 py-2 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Hoàn tác
                          </button>
                        ) : null
                      ) : t.status === 'valid' ? (
                        <button
                          type="button"
                          onClick={() => void handleGateScan(t.ticketCode, true)}
                          className="apple-btn-primary px-3.5 py-2 text-[12px] cursor-pointer"
                        >
                          Xác nhận vào
                        </button>
                      ) : t.status === 'checked_in' && user.role === 'admin' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.undoCheckin(t.ticketCode);
                            void loadTickets();
                          }}
                          className="apple-btn-secondary px-3 py-2 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Hoàn tác
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-[13.5px] text-left">
            <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
              <tr>
                <th className="px-5 py-3">Mã vé &amp; Barcode Vé Nước</th>
                <th className="px-4 py-3">Ghế &amp; Hạng</th>
                <th className="px-4 py-3">Khách hàng</th>
                <th className="px-4 py-3">Cổng vào cửa</th>
                <th className="px-4 py-3">Trạng thái Vé Nước</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-[#475569] font-medium">
                    Không có vé phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => {
                  const bevCode = getTicketBeverageCode(t.ticketCode, t.beverageCode);
                  const bevTotal = Math.max(1, t.beverageTotal ?? 1);
                  const bevRem = t.beverageRemaining ?? Math.max(0, bevTotal - (t.beverageRedeemed ?? 0));
                  return (
                    <tr key={t.ticketCode} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5">
                        <div className="font-mono font-bold text-[#0F172A] text-[12.5px]">{t.ticketCode}</div>
                        <div className="font-mono text-[11.5px] font-semibold text-[#B45309] flex items-center gap-1 mt-0.5">
                          <Coffee className="w-3 h-3 shrink-0" /> {bevCode}
                        </div>
                        <div className="text-[11.5px] text-[#64748B]">Đơn {t.orderCode}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[#0F172A]">
                          Ghế {t.seatId} • {t.tier}
                        </div>
                        <div className="text-[12px] font-medium text-[#475569]">Khu {t.zoneLabel}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#0F172A]">{t.customerName}</div>
                        <div className="text-[12.5px] font-medium text-[#475569]">{t.customerPhone}</div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {t.status === 'checked_in' ? (
                          <div>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[11.5px] font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" /> Đã vào cửa
                            </span>
                            <div className="text-[11px] font-medium text-[#475569] mt-1">
                              {t.checkedInAt ? new Date(t.checkedInAt).toLocaleTimeString('vi-VN') : ''} •{' '}
                              {t.gateName || 'Cổng'}
                            </div>
                          </div>
                        ) : t.status === 'cancelled' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] text-[11.5px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" /> Đã hủy
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11.5px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" /> Chưa vào
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {t.status === 'cancelled' ? (
                          <span className="text-[12px] text-[#94A3B8]">—</span>
                        ) : bevRem > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] text-[11.5px] font-semibold">
                            <Coffee className="w-3 h-3" /> Còn {bevRem}/{bevTotal} đồ uống
                          </span>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[11.5px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Đã đổi nước
                            </span>
                            <div className="text-[11px] text-[#475569] mt-1">
                              {t.beverageRedeemedAt
                                ? new Date(t.beverageRedeemedAt).toLocaleTimeString('vi-VN')
                                : ''}{' '}
                              • {t.beverageStation || 'Quầy Bar'}
                              {t.beverageNote ? ` (${t.beverageNote})` : ''}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewTicket(t)}
                            className="apple-btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                            title="Xem & In thẻ vé chuẩn + Barcode Vé Nước"
                          >
                            <Eye className="w-3.5 h-3.5" /> Vé
                          </button>

                          {isBeverageMode ? (
                            t.status !== 'cancelled' && bevRem > 0 ? (
                              <button
                                type="button"
                                onClick={() => void handleBeverageScan(bevCode, true)}
                                className="px-3.5 py-1.5 rounded-[9px] bg-[#D97706] hover:bg-[#B45309] text-white text-[12.5px] font-bold cursor-pointer"
                              >
                                Xác nhận đổi nước
                              </button>
                            ) : bevRem === 0 && user.role === 'admin' ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminApi.undoBeverage(t.ticketCode);
                                  void loadTickets();
                                  void loadBeverageLogs();
                                }}
                                className="apple-btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Hoàn tác
                              </button>
                            ) : null
                          ) : t.status === 'valid' ? (
                            <button
                              type="button"
                              onClick={() => void handleGateScan(t.ticketCode, true)}
                              className="apple-btn-primary px-3.5 py-1.5 text-[12.5px] cursor-pointer"
                            >
                              Xác nhận vào
                            </button>
                          ) : t.status === 'checked_in' && user.role === 'admin' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.undoCheckin(t.ticketCode);
                                void loadTickets();
                              }}
                              className="apple-btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Hoàn tác
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Official E-Ticket Modal Preview (for Staff Inspection / Reprint) */}
      {previewTicket && (
        <AdminModalPortal onClose={() => setPreviewTicket(null)} zIndexClass="z-[120]">
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/55 backdrop-blur-[2px]"
              onClick={() => setPreviewTicket(null)}
            />
            <div className="admin-sheet-enter relative z-10 w-full sm:max-w-2xl bg-[#F8FAFC] rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
              <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#CBD5E1] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-bold text-[#0F172A] truncate">
                    Thẻ Vé Điện Tử &amp; Vé Nước — Ghế {previewTicket.seatId}
                  </h3>
                  <p className="text-[12px] text-[#475569] truncate">
                    QR vào cửa, Barcode Code 128 &amp; Barcode Vé Nước ({getTicketBeverageCode(previewTicket.ticketCode, previewTicket.beverageCode)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTicket(null)}
                  className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5 overflow-y-auto flex-1">
                {(() => {
                  const sh = shows.find((x) => x.id === previewTicket.showId);
                  return (
                    <MoMangETicketCard
                      ticket={previewTicket}
                      showTitle={previewTicket.showTitle || sh?.title || 'Mơ Màng Show Tam Đảo'}
                      showDate={previewTicket.showDateLabel || sh?.dateLabel || ''}
                      showTime={sh?.timeLabel || '20:00 – 22:30'}
                      venue={sh?.venue}
                      posterImage={sh?.posterImage}
                      showTerms
                      theme="light"
                    />
                  );
                })()}
              </div>
            </div>
          </div>
        </AdminModalPortal>
      )}
    </div>
  );
}
