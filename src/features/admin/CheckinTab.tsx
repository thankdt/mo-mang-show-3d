import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Copy,
  QrCode,
  RotateCcw,
  Search,
  Smartphone,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import type { AdminUser, IssuedTicket, ShowEvent } from '@/types/venue';

function playScanTone(kind: 'ok' | 'duplicate' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const beep = (freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', gain = 0.14) => {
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
  const [selectedShowId, setSelectedShowId] = useState<string>(shows[0]?.id || 'ALL');
  const [gateName, setGateName] = useState('Quầy cổng chính');
  const [scanInput, setScanInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [tickets, setTickets] = useState<
    Array<IssuedTicket & { paymentStatus?: string; showTitle?: string; showDateLabel?: string }>
  >([]);
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    code: string;
    message: string;
    ticket?: IssuedTicket;
  } | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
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

  useEffect(() => {
    void loadTickets();
  }, [loadTickets, liveTick]);

  const handleScanValue = useCallback(
    async (raw: string, commit = true) => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      const res = await adminApi.scanTicket({
        qrRaw: cleaned,
        showId: selectedShowId,
        gateName,
        commit,
      });
      setLastResult({
        ok: res.ok,
        code: res.code,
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

    const start = async () => {
      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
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
          if (ts - lastDecodeAtRef.current >= 150) {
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
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data) {
                  const now = Date.now();
                  if (
                    decoded.data !== lastScannedRef.current.code ||
                    now - lastScannedRef.current.at > 2800
                  ) {
                    lastScannedRef.current = { code: decoded.data, at: now };
                    void handleScanValue(decoded.data, true);
                  }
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
            ? `Không mở được camera (${err.message}). Dùng ô quét/nhập mã bên phải hoặc App QR của anh Huy.`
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

  const checkedInCount = tickets.filter((t) => t.status === 'checked_in').length;
  const validCount = tickets.filter((t) => t.status !== 'cancelled').length;

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedNote(`Đã sao chép ${label}`);
    setTimeout(() => setCopiedNote(null), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">Soát vé tại cổng</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Quét QR bằng camera, súng quét USB hoặc tra cứu khách — đồng bộ trực tiếp với Mobile App anh Huy.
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
            <input
              value={gateName}
              onChange={(e) => setGateName(e.target.value)}
              placeholder="Tên cổng"
              className="w-full sm:w-36 px-3 py-2 text-[13px]"
            />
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
            <Smartphone className="w-4 h-4 text-[#0071E3]" /> API App anh Huy
          </button>
        </div>
      </div>

      {showHuyApiDoc && (
        <div className="apple-card p-5 space-y-3 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-[#0F172A] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#0071E3]" />
              Thông số kết nối Mobile App quét QR (Dev Huy)
            </div>
            {copiedNote && <span className="text-[#047857] text-[12.5px] font-semibold">{copiedNote}</span>}
          </div>
          <p className="text-[#334155] text-[13px] leading-relaxed">
            Tài liệu chi tiết tại{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] font-semibold">
              docs/MOBILE_CHECKIN_API_HUY.md
            </code>
            . Đăng nhập bằng tài khoản{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] font-semibold">
              soatve1 / 123456
            </code>{' '}
            lấy JWT Bearer token để gửi mã QR.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono text-[12px]">
            {[
              ['POST /api/auth/login', 'Lấy JWT Bearer Token (soatve1 / 123456)'],
              ['GET /api/mobile/shows', 'Danh sách suất diễn + tổng vé bán & vào cửa'],
              ['POST /api/mobile/tickets/verify', 'Kiểm tra QR trước (không đổi trạng thái)'],
              ['POST /api/mobile/tickets/checkin', 'Xác thực + Check-in atomic thời gian thực'],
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="apple-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-bold text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap">
              <QrCode className="w-4 h-4 text-[#0071E3] shrink-0" strokeWidth={2} /> Camera QR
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
                  Bấm &quot;Bật Camera&quot; để quét mã QR vé khách hàng
                </div>
              </div>
            )}
            {cameraOn && (
              <div className="pointer-events-none absolute inset-6 border-2 border-[#34C759] rounded-2xl" />
            )}
          </div>

          {cameraError && <div className="text-[12.5px] font-medium text-[#B45309]">{cameraError}</div>}
        </div>

        <div className="lg:col-span-2 apple-card p-5 flex flex-col justify-between gap-4">
          {/* Structured 3-Stat Live Gate Counter */}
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

          <div className="space-y-2.5">
            <div className="text-[14.5px] font-bold text-[#0F172A]">
              Quét súng USB hoặc nhập mã vé thủ công
            </div>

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
                placeholder="Quét mã QR hoặc nhập mã TKT-..."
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
                className="apple-btn-primary px-4 py-2.5 text-[13px] cursor-pointer shrink-0"
              >
                Xác nhận vào cửa
              </button>
            </form>
          </div>

          {lastResult ? (
            <div
              className={`rounded-xl p-4 border flex items-start gap-3 ${
                lastResult.ok
                  ? 'bg-[#ECFDF5] border-[#6EE7B7]'
                  : lastResult.code === 'ALREADY_CHECKED_IN'
                    ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                    : 'bg-[#FFFBEB] border-[#FCD34D]'
              }`}
            >
              {lastResult.ok ? (
                <CheckCircle2 className="w-6 h-6 text-[#047857] shrink-0 mt-0.5" />
              ) : lastResult.code === 'ALREADY_CHECKED_IN' ? (
                <XCircle className="w-6 h-6 text-[#B91C1C] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-[#B45309] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[14px] font-bold ${
                      lastResult.ok
                        ? 'text-[#047857]'
                        : lastResult.code === 'ALREADY_CHECKED_IN'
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
                {lastResult.ticket && (
                  <div className="text-[12.5px] text-[#334155]">
                    Khách: <strong>{lastResult.ticket.customerName}</strong> • {lastResult.ticket.customerPhone} •{' '}
                    <span className="font-mono font-semibold">{lastResult.ticket.ticketCode}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-5 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-[13px] font-medium text-[#475569]">
              Sẵn sàng soát vé tại <strong className="text-[#0F172A]">{gateName}</strong> — quét QR khách hàng hoặc chọn xác nhận ở danh sách bên dưới.
            </div>
          )}
        </div>
      </div>

      <div className="apple-card overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[15.5px] font-bold text-[#0F172A]">Danh sách vé điện tử</div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm SĐT, mã đơn, mã vé, số ghế..."
              className="w-full pl-9 pr-3 py-2"
            />
          </div>
        </div>
        {/* Mobile Gate Check-in Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
              Chưa có vé điện tử nào cho suất diễn này.
            </div>
          ) : (
            tickets.map((t) => (
              <div key={t.ticketCode} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[14.5px] text-[#0F172A]">
                      Ghế {t.seatId} • {t.tier}
                    </div>
                    <div className="text-[12px] font-mono text-[#475569] truncate">
                      {t.ticketCode} • Đơn {t.orderCode}
                    </div>
                  </div>
                  {t.status === 'checked_in' ? (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[11px] font-bold">
                      Đã vào cửa
                    </span>
                  ) : t.status === 'cancelled' ? (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] text-[11px] font-bold">
                      Đã hủy
                    </span>
                  ) : (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-bold">
                      Chưa vào
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-[12.5px]">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] truncate">{t.customerName}</div>
                    <div className="text-[#475569] font-mono text-[12px]">{t.customerPhone}</div>
                  </div>
                  {t.status === 'valid' ? (
                    <button
                      type="button"
                      onClick={() => void handleScanValue(t.ticketCode, true)}
                      className="apple-btn-primary px-4 py-2 text-[12.5px] shrink-0 cursor-pointer"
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
                      className="apple-btn-secondary px-3 py-2 text-[12px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Hoàn tác
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-[13.5px] text-left">
            <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
              <tr>
                <th className="px-5 py-3">Mã vé / Đơn</th>
                <th className="px-4 py-3">Ghế &amp; Hạng</th>
                <th className="px-4 py-3">Khách hàng</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-[#475569] font-medium">
                    Chưa có vé điện tử nào cho suất diễn này.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.ticketCode} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5">
                      <div className="font-mono font-bold text-[#0F172A]">{t.ticketCode}</div>
                      <div className="text-[12px] font-medium text-[#475569]">Đơn {t.orderCode}</div>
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
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[12px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" /> Đã vào cửa
                          </span>
                          <div className="text-[11.5px] font-medium text-[#475569] mt-1">
                            {t.checkedInAt ? new Date(t.checkedInAt).toLocaleTimeString('vi-VN') : ''} •{' '}
                            {t.gateName || 'Cổng'}
                          </div>
                        </div>
                      ) : t.status === 'cancelled' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] text-[12px] font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" /> Đã hủy
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[12px] font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" /> Chưa vào cửa
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {t.status === 'valid' ? (
                        <button
                          type="button"
                          onClick={() => void handleScanValue(t.ticketCode, true)}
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
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
