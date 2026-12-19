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
          <h1 className="text-[24px] font-semibold text-[#1D1D1F]">Soát vé tại cổng</h1>
          <p className="text-[13px] text-[#6E6E73] mt-0.5">
            Quét QR bằng camera, súng quét USB hoặc tra cứu khách — đồng bộ trực tiếp với Mobile App anh Huy.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedShowId}
            onChange={(e) => setSelectedShowId(e.target.value)}
            className="px-3 py-2 text-[13px]"
          >
            <option value="ALL">Tất cả suất diễn</option>
            {shows.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.artist} — {sh.dateLabel}
              </option>
            ))}
          </select>
          <input
            value={gateName}
            onChange={(e) => setGateName(e.target.value)}
            placeholder="Tên cổng"
            className="w-36 px-3 py-2 text-[13px]"
          />
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className={`px-3 py-2 rounded-[10px] border text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${
              soundEnabled
                ? 'bg-[#EAF8EE] border-[#B6E2C0] text-[#248A3D]'
                : 'bg-white border-[#D2D2D7] text-[#6E6E73]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {soundEnabled ? 'Âm báo' : 'Tắt âm'}
          </button>
          <button
            type="button"
            onClick={() => setShowHuyApiDoc((v) => !v)}
            className="apple-btn-secondary px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#0071E3]" /> API App anh Huy
          </button>
        </div>
      </div>

      {showHuyApiDoc && (
        <div className="apple-card p-5 space-y-3 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-[#1D1D1F] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#0071E3]" />
              Thông số kết nối Mobile App quét QR (Dev Huy)
            </div>
            {copiedNote && <span className="text-[#248A3D] text-[12px] font-medium">{copiedNote}</span>}
          </div>
          <p className="text-[#515154] text-[12.5px] leading-relaxed">
            Tài liệu chi tiết tại{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#F2F2F7] text-[#1D1D1F]">docs/MOBILE_CHECKIN_API_HUY.md</code>.
            Đăng nhập bằng tài khoản{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#F2F2F7] text-[#1D1D1F]">soatve1 / 123456</code> lấy JWT Bearer
            token để gửi mã QR.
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
                className="p-3 rounded-xl bg-[#FAFAFB] border border-black/[0.06] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[#1D1D1F] font-semibold truncate">{ep}</div>
                  <div className="text-[#6E6E73] font-sans text-[11.5px] mt-0.5">{desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`${window.location.origin}${ep.split(' ')[1]}`, ep)}
                  className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] shrink-0 cursor-pointer"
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
            <span className="text-[14px] font-semibold text-[#1D1D1F] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.75} /> Quét bằng Camera
            </span>
            <button
              type="button"
              onClick={() => (cameraOn ? stopCamera() : setCameraOn(true))}
              className={`px-3 py-1.5 rounded-[9px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                cameraOn ? 'bg-[#FFF2F2] text-[#D70015]' : 'apple-btn-primary'
              }`}
            >
              {cameraOn ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              {cameraOn ? 'Tắt Camera' : 'Bật Camera'}
            </button>
          </div>

          <div className="admin-keep-dark relative aspect-[4/3] rounded-xl bg-[#111827] border border-black/[0.08] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraOn ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {!cameraOn && (
              <div className="text-center p-5 space-y-2">
                <Camera className="w-8 h-8 text-white/35 mx-auto" strokeWidth={1.5} />
                <div className="text-[12px] text-white/70">Bấm &quot;Bật Camera&quot; để quét mã QR vé khách hàng</div>
              </div>
            )}
            {cameraOn && (
              <div className="pointer-events-none absolute inset-6 border-2 border-[#34C759] rounded-2xl" />
            )}
          </div>

          {cameraError && <div className="text-[12px] text-[#B25000]">{cameraError}</div>}
        </div>

        <div className="lg:col-span-2 apple-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold text-[#1D1D1F]">
                Quét súng USB hoặc nhập mã vé thủ công
              </span>
              <span className="text-[12.5px] font-medium text-[#248A3D] tabular-nums">
                Đã vào cửa: {checkedInCount} / {validCount}
              </span>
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
                  ? 'bg-[#EAF8EE] border-[#B6E2C0]'
                  : lastResult.code === 'ALREADY_CHECKED_IN'
                    ? 'bg-[#FFECEC] border-[#FFC7C7]'
                    : 'bg-[#FFF4E5] border-[#F5D6A8]'
              }`}
            >
              {lastResult.ok ? (
                <CheckCircle2 className="w-6 h-6 text-[#248A3D] shrink-0 mt-0.5" />
              ) : lastResult.code === 'ALREADY_CHECKED_IN' ? (
                <XCircle className="w-6 h-6 text-[#D70015] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-[#B25000] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[13.5px] font-semibold ${
                      lastResult.ok
                        ? 'text-[#248A3D]'
                        : lastResult.code === 'ALREADY_CHECKED_IN'
                          ? 'text-[#D70015]'
                          : 'text-[#B25000]'
                    }`}
                  >
                    {lastResult.code}
                  </span>
                  {lastResult.ticket && (
                    <span className="px-2 py-0.5 rounded-full bg-white text-[12px] font-mono font-semibold text-[#1D1D1F]">
                      Ghế {lastResult.ticket.seatId} • {lastResult.ticket.zoneLabel} ({lastResult.ticket.tier})
                    </span>
                  )}
                </div>
                <div className="text-[13px] text-[#1D1D1F]">{lastResult.message}</div>
                {lastResult.ticket && (
                  <div className="text-[12px] text-[#515154]">
                    Khách: <strong>{lastResult.ticket.customerName}</strong> • {lastResult.ticket.customerPhone} •{' '}
                    <span className="font-mono">{lastResult.ticket.ticketCode}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-6 bg-[#FAFAFB] border border-black/[0.05] text-center text-[13px] text-[#86868B]">
              Sẵn sàng soát vé — quét QR khách hàng hoặc chọn xác nhận ở danh sách bên dưới.
            </div>
          )}
        </div>
      </div>

      <div className="apple-card overflow-hidden">
        <div className="px-5 py-4 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[15px] font-semibold text-[#1D1D1F]">Danh sách vé điện tử</div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm SĐT, mã đơn, mã vé, số ghế..."
              className="w-full pl-9 pr-3 py-1.5"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-left">
            <thead className="bg-[#FAFAFB] text-[#86868B] uppercase text-[11px] font-medium tracking-[0.04em] border-b border-black/[0.06]">
              <tr>
                <th className="px-5 py-3">Mã vé / Đơn</th>
                <th className="px-4 py-3">Ghế &amp; Hạng</th>
                <th className="px-4 py-3">Khách hàng</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-[#86868B]">
                    Chưa có vé điện tử nào cho suất diễn này.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.ticketCode} className="hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3.5">
                      <div className="font-mono font-semibold text-[#1D1D1F]">{t.ticketCode}</div>
                      <div className="text-[11.5px] text-[#86868B]">Đơn {t.orderCode}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#1D1D1F]">
                        Ghế {t.seatId} • {t.tier}
                      </div>
                      <div className="text-[12px] text-[#86868B]">Khu {t.zoneLabel}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#1D1D1F]">{t.customerName}</div>
                      <div className="text-[12px] text-[#6E6E73]">{t.customerPhone}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      {t.status === 'checked_in' ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EAF8EE] text-[#248A3D] text-[11.5px] font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#34C759]" /> Đã vào cửa
                          </span>
                          <div className="text-[11px] text-[#86868B] mt-1">
                            {t.checkedInAt ? new Date(t.checkedInAt).toLocaleTimeString('vi-VN') : ''} •{' '}
                            {t.gateName || 'Cổng'}
                          </div>
                        </div>
                      ) : t.status === 'cancelled' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFECEC] text-[#D70015] text-[11.5px] font-medium">
                          Đã hủy
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EAF4FF] text-[#0071E3] text-[11.5px] font-medium">
                          Chưa vào cửa
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {t.status === 'valid' ? (
                        <button
                          type="button"
                          onClick={() => void handleScanValue(t.ticketCode, true)}
                          className="apple-btn-primary px-3 py-1.5 text-[12px] cursor-pointer"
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
