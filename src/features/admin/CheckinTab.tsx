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

/** Crisp WebAudio feedback sound for gate check-in staff (UX-6: eyes-free confirmation!) */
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
      // UX-6 FIX: Auto-refocus USB scanner input box for uninterrupted gate throughput
      setTimeout(() => scanInputRef.current?.focus(), 60);
    },
    [selectedShowId, gateName, loadTickets, soundEnabled]
  );

  // Stop camera stream cleanly on unmount or toggle off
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
          // P1 FIX: Throttle jsQR CPU decoding to ~7fps (150ms interval) -> cuts CPU/battery drain by ~85%!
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
    setCopiedNote(`Đã copy ${label}!`);
    setTimeout(() => setCopiedNote(null), 2500);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Soát vé tại quầy &amp; Đồng bộ App Quét QR</h2>
          <p className="text-xs text-white/60">
            Quét QR bằng camera, súng quét USB hoặc tra cứu SĐT/mã đơn. Tự động đồng bộ real-time với Mobile App quét QR của anh Huy.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedShowId}
            onChange={(e) => setSelectedShowId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0D1522] border border-white/15 text-xs text-white outline-none"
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
            placeholder="Tên cổng (VD: Cổng 1)"
            className="w-36 px-3 py-2 rounded-xl bg-[#0D1522] border border-white/15 text-xs text-white outline-none"
          />
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            title={soundEnabled ? 'Tắt âm thanh báo quét' : 'Bật âm thanh báo quét'}
            className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              soundEnabled
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-white/[0.05] border-white/10 text-white/55'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundEnabled ? 'Âm bíp' : 'Tắt âm'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHuyApiDoc((v) => !v)}
            className="px-3 py-2 rounded-xl bg-sky-500/20 border border-sky-400/45 text-xs font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" /> API cho Mobile App anh Huy
          </button>
        </div>
      </div>

      {/* Dev Huy Mobile Scanner Integration Card */}
      {showHuyApiDoc && (
        <div className="rounded-2xl p-4 bg-[#0B172A] border border-sky-400/45 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-sky-200 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-sky-400" />
              Thông số tích hợp trực tiếp cho Mobile App quét QR (Dev Huy)
            </div>
            {copiedNote && <span className="text-emerald-300 font-semibold">{copiedNote}</span>}
          </div>
          <p className="text-white/75">
            Tài liệu đầy đủ nằm tại <code className="text-[#F9DE91]">docs/MOBILE_CHECKIN_API_HUY.md</code>. App Huy chỉ cần đăng nhập bằng tài khoản <code className="text-[#F9DE91]">soatve1 / 123456</code> để lấy JWT Bearer token, sau đó gửi nguyên chuỗi QR quét được về API — hệ thống tự xác thực chữ ký HMAC-SHA256, chống quét trùng 2 máy song song và đẩy WebSocket nhảy số tức thì lên Dashboard!
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
            {[
              ['POST /api/auth/login', 'Lấy JWT Bearer Token (soatve1 / 123456)'],
              ['GET /api/mobile/shows', 'Danh sách suất diễn + tổng vé bán & đã vào cửa'],
              ['POST /api/mobile/tickets/verify', 'Kiểm tra QR trước (không đổi trạng thái)'],
              ['POST /api/mobile/tickets/checkin', 'Xác thực + Check-in atomic -> nhảy báo cáo real-time'],
              ['POST /api/mobile/tickets/checkin/batch', 'Đồng bộ hàng loạt khi rớt mạng 4G Tam Đảo'],
              ['GET /api/mobile/shows/:showId/manifest', 'Tải bảng hash vé cho chế độ quét offline'],
            ].map(([ep, desc]) => (
              <div
                key={ep}
                className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[#F9DE91] font-bold truncate">{ep}</div>
                  <div className="text-white/60 font-sans text-[10.5px]">{desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`${window.location.origin}${ep.split(' ')[1]}`, ep)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Row: Camera QR Scanner + Manual Scanner + Instant Verification Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Camera QR Scanner Box */}
        <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#E8B951]" /> Quét QR trực tiếp bằng Camera
            </span>
            <button
              type="button"
              onClick={() => (cameraOn ? stopCamera() : setCameraOn(true))}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                cameraOn
                  ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                  : 'gold-cta'
              }`}
            >
              {cameraOn ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              {cameraOn ? 'Tắt Camera' : 'Bật Camera quét QR'}
            </button>
          </div>

          <div className="admin-keep-dark relative aspect-[4/3] rounded-xl bg-slate-900 border border-slate-200 overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraOn ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {!cameraOn && (
              <div className="text-center p-4 space-y-1.5">
                <Camera className="w-8 h-8 text-white/25 mx-auto" />
                <div className="text-[11px] text-white/50">
                  Bấm &quot;Bật Camera quét QR&quot; để soi thẳng vào mã QR vé khách hàng
                </div>
              </div>
            )}
            {cameraOn && (
              <div className="pointer-events-none absolute inset-6 border-2 border-[#E8B951]/75 rounded-2xl shadow-[0_0_24px_rgba(232,185,81,0.3)]" />
            )}
          </div>

          {cameraError && <div className="text-[11px] text-amber-300">{cameraError}</div>}
        </div>

        {/* Manual / USB Scanner Input + Live Scan Verdict */}
        <div className="lg:col-span-2 rounded-2xl p-4 bg-[#0D1522] border border-white/10 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">
                Nhập / Dán chuỗi QR hoặc Mã vé (hỗ trợ súng quét QR USB)
              </span>
              <span className="text-xs font-bold text-emerald-300">
                Đã vào cửa: {checkedInCount} / {validCount} vé
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleScanValue(scanInput, true);
                setScanInput('');
              }}
              className="flex gap-2"
            >
              <input
                ref={scanInputRef}
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder='Quét hoặc dán chuỗi JSON QR {"v":1,"t":"TKT-..."} hoặc nhập mã TKT-...'
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white font-mono focus:border-[#E8B951] outline-none"
              />
              <button
                type="button"
                onClick={() => void handleScanValue(scanInput, false)}
                className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F9DE91] cursor-pointer shrink-0"
              >
                Kiểm tra
              </button>
              <button
                type="submit"
                className="gold-cta px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer shrink-0"
              >
                Xác nhận vào cửa
              </button>
            </form>
          </div>

          {/* Instant Visual Verdict Banner */}
          {lastResult ? (
            <div
              className={`rounded-2xl p-4 border flex items-start gap-3 ${
                lastResult.ok
                  ? 'bg-emerald-500/15 border-emerald-400/50'
                  : lastResult.code === 'ALREADY_CHECKED_IN'
                    ? 'bg-red-500/15 border-red-400/55'
                    : 'bg-amber-500/15 border-amber-400/50'
              }`}
            >
              {lastResult.ok ? (
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5" />
              ) : lastResult.code === 'ALREADY_CHECKED_IN' ? (
                <XCircle className="w-7 h-7 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-sm font-bold ${
                      lastResult.ok
                        ? 'text-emerald-200'
                        : lastResult.code === 'ALREADY_CHECKED_IN'
                          ? 'text-red-200'
                          : 'text-amber-200'
                    }`}
                  >
                    {lastResult.code}
                  </span>
                  {lastResult.ticket && (
                    <span className="px-2 py-0.5 rounded-full bg-black/40 text-xs font-mono font-bold text-[#F9DE91]">
                      Ghế {lastResult.ticket.seatId} • {lastResult.ticket.zoneLabel} ({lastResult.ticket.tier})
                    </span>
                  )}
                </div>
                <div className="text-xs text-white">{lastResult.message}</div>
                {lastResult.ticket && (
                  <div className="text-[11px] text-white/70">
                    Khách: <b>{lastResult.ticket.customerName}</b> • {lastResult.ticket.customerPhone} • Mã vé:{' '}
                    <span className="font-mono">{lastResult.ticket.ticketCode}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl p-5 bg-black/30 border border-white/10 text-center text-xs text-white/45">
              Sẵn sàng soát vé — quét QR khách hàng hoặc bấm &quot;Vào cửa&quot; ở bảng tra cứu bên dưới.
            </div>
          )}
        </div>
      </div>

      {/* Counter Ticket Lookup Table */}
      <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
        <div className="p-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-white">Tra cứu nhanh vé &amp; Xác nhận khách vào cửa tại quầy</div>
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm SĐT, mã đơn, mã vé TKT-, tên khách, số ghế..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none focus:border-[#E8B951]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
              <tr>
                <th className="px-3.5 py-2.5">Mã vé QR / Đơn</th>
                <th className="px-3 py-2.5">Ghế &amp; Hạng</th>
                <th className="px-3 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Trạng thái vào cửa</th>
                <th className="px-3.5 py-2.5 text-right">Xác nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-white/45">
                    Chưa có vé điện tử nào đã phát hành cho suất diễn này.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.ticketCode} className="hover:bg-white/[0.03]">
                    <td className="px-3.5 py-2.5">
                      <div className="font-mono font-bold text-[#F9DE91]">{t.ticketCode}</div>
                      <div className="text-[10px] text-white/50">Đơn: {t.orderCode}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-white">
                        Ghế {t.seatId} • {t.tier}
                      </div>
                      <div className="text-[10px] text-white/55">Khu {t.zoneLabel}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-white">{t.customerName}</div>
                      <div className="text-[10.5px] text-white/60">{t.customerPhone}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      {t.status === 'checked_in' ? (
                        <div>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            ✓ ĐÃ VÀO CỬA
                          </span>
                          <div className="text-[10px] text-white/50 mt-0.5">
                            {t.checkedInAt ? new Date(t.checkedInAt).toLocaleTimeString('vi-VN') : ''} •{' '}
                            {t.gateName || 'Cổng'} ({t.checkedInDevice || 'web'})
                          </div>
                        </div>
                      ) : t.status === 'cancelled' ? (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold">
                          ĐÃ HỦY
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                          HỢP LỆ — CHƯA VÀO
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      {t.status === 'valid' ? (
                        <button
                          type="button"
                          onClick={() => void handleScanValue(t.ticketCode, true)}
                          className="gold-cta px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Xác nhận vào cửa
                        </button>
                      ) : t.status === 'checked_in' && user.role === 'admin' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.undoCheckin(t.ticketCode);
                            void loadTickets();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] text-white/80 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Hoàn tác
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
