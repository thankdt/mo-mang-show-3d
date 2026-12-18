import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Calendar,
  CalendarClock,
  Check,
  Copy,
  Edit3,
  ImagePlus,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { AdminSeatMap2D } from '@/features/admin/AdminSeatMap2D';
import { adminApi } from '@/services/adminApi';
import { fetchShowSeatStates } from '@/services/bookingApi';
import { assetUrl } from '@/utils/assetUrl';
import type {
  AdminUser,
  SeatOverrideRecord,
  SeatStatus,
  ShowEvent,
  ShowPricePhase,
  TicketTier,
} from '@/types/venue';

const POSTER_PRESETS = [
  { label: 'Thành Vá (19/12)', url: 'images/official/show-thanh-va.webp' },
  { label: 'Khắc Việt & Nam Em (01/01)', url: 'images/official/show-khac-viet.webp' },
  { label: 'Phương Linh (02/01)', url: 'images/official/show-phuong-linh.webp' },
  { label: 'Quốc Thiên (11/02)', url: 'images/official/show-quoc-thien.webp' },
  { label: 'Ưng Hoàng Phúc (13/02)', url: 'images/official/show-ung-hoang-phuc.webp' },
];

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

function isoDateToViLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${days[dt.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

type ShowDetailTab = 'seats' | 'phases' | 'base';

export function ShowsPricingTab({
  shows,
  onShowsChanged,
  liveTick,
  user,
}: {
  shows: Array<ShowEvent & { status?: string }>;
  onShowsChanged: () => void;
  liveTick: number;
  user: AdminUser;
}) {
  const isAdmin = user.role === 'admin';
  const [activeShowId, setActiveShowId] = useState<string>(shows[0]?.id || '');
  const [detailTab, setDetailTab] = useState<ShowDetailTab>('seats');
  const [toast, setToast] = useState<string | null>(null);

  // Live seat statuses & overrides for active show
  const [seatStatuses, setSeatStatuses] = useState<Record<string, SeatStatus>>({});
  const [seatOverrides, setSeatOverrides] = useState<Record<string, SeatOverrideRecord>>({});
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [overrideTier, setOverrideTier] = useState<TicketTier | ''>('');
  const [overridePrice, setOverridePrice] = useState<string>('');
  const [overrideNote, setOverrideNote] = useState<string>('');
  const [savingOverrides, setSavingOverrides] = useState(false);

  // Price Phases form
  const [phaseForm, setPhaseForm] = useState({
    name: '',
    validFrom: '',
    validTo: '',
    priceVvip: 800000,
    priceVip: 650000,
    priceStandard: 500000,
    priceEconomy: 350000,
  });
  const [savingPhase, setSavingPhase] = useState(false);

  // Create/Edit Show Modal
  const [showModalOpen, setShowModalOpen] = useState(false);
  const [editingShowId, setEditingShowId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState({
    title: '',
    artist: '',
    showDate: '',
    dateLabel: '',
    timeLabel: '17:00 – 19:30',
    posterUrl: POSTER_PRESETS[0].url,
    tagline: 'Đêm nhạc acoustic giữa rừng thông Tam Đảo',
    priceVvip: 900000,
    priceVip: 750000,
    priceStandard: 550000,
    priceEconomy: 400000,
    status: 'open' as 'open' | 'paused' | 'ended',
  });
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    if (!activeShowId && shows[0]?.id) {
      setActiveShowId(shows[0].id);
    } else if (activeShowId && shows.length > 0 && !shows.some((s) => s.id === activeShowId)) {
      setActiveShowId(shows[0].id);
    }
  }, [shows, activeShowId]);

  const activeShow = useMemo(
    () => shows.find((s) => s.id === activeShowId) ?? shows[0] ?? null,
    [shows, activeShowId]
  );

  // Sync quick base-price form when activeShow changes
  const [quickBase, setQuickBase] = useState({
    VVIP: 900000,
    VIP: 750000,
    Standard: 550000,
    Economy: 400000,
    status: 'open' as 'open' | 'paused' | 'ended',
  });

  useEffect(() => {
    if (!activeShow) return;
    const base = activeShow.baseTierPrices ?? activeShow.tierPrices;
    setQuickBase({
      VVIP: base.VVIP,
      VIP: base.VIP,
      Standard: base.Standard,
      Economy: base.Economy,
      status: (activeShow.status as 'open' | 'paused' | 'ended') || 'open',
    });
    setPhaseForm((prev) => ({
      ...prev,
      priceVvip: Math.max(0, base.VVIP - 100000),
      priceVip: Math.max(0, base.VIP - 100000),
      priceStandard: Math.max(0, base.Standard - 50000),
      priceEconomy: Math.max(0, base.Economy - 50000),
    }));
  }, [activeShow]);

  const loadSeatMap = useCallback(async () => {
    if (!activeShowId) return;
    const res = await fetchShowSeatStates(activeShowId);
    if (res) {
      setSeatStatuses(res.statuses || {});
      const ovMap: Record<string, SeatOverrideRecord> = {};
      for (const ov of res.overrides || []) {
        const key = ov.seat_id;
        if (key) ovMap[key] = ov;
      }
      setSeatOverrides(ovMap);
    }
  }, [activeShowId]);

  useEffect(() => {
    void loadSeatMap();
  }, [loadSeatMap, liveTick]);

  const openCreateModal = () => {
    setEditingShowId(null);
    setShowForm({
      title: '',
      artist: '',
      showDate: '',
      dateLabel: '',
      timeLabel: '17:00 – 19:30',
      posterUrl: POSTER_PRESETS[0].url,
      tagline: 'Đêm nhạc acoustic giữa rừng thông Tam Đảo',
      priceVvip: 900000,
      priceVip: 750000,
      priceStandard: 550000,
      priceEconomy: 400000,
      status: 'open',
    });
    setShowModalOpen(true);
  };

  const openEditModal = (sh: ShowEvent & { status?: string }) => {
    const base = sh.baseTierPrices ?? sh.tierPrices;
    setEditingShowId(sh.id);
    setShowForm({
      title: sh.title,
      artist: sh.artist,
      showDate: sh.showDate || '',
      dateLabel: sh.dateLabel,
      timeLabel: sh.timeLabel,
      posterUrl: sh.posterImage || POSTER_PRESETS[0].url,
      tagline: sh.subtitle || sh.description || '',
      priceVvip: base.VVIP,
      priceVip: base.VIP,
      priceStandard: base.Standard,
      priceEconomy: base.Economy,
      status: (sh.status as 'open' | 'paused' | 'ended') || 'open',
    });
    setShowModalOpen(true);
  };

  const handleSaveShowModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: showForm.title.trim(),
      artist: showForm.artist.trim(),
      showDate: showForm.showDate || null,
      dateLabel: showForm.dateLabel.trim() || isoDateToViLabel(showForm.showDate) || 'Thứ 7',
      timeLabel: showForm.timeLabel.trim(),
      posterImage: showForm.posterUrl,
      subtitle: showForm.tagline.trim(),
      description: showForm.tagline.trim(),
      status: showForm.status,
      tierPrices: {
        VVIP: Number(showForm.priceVvip),
        VIP: Number(showForm.priceVip),
        Standard: Number(showForm.priceStandard),
        Economy: Number(showForm.priceEconomy),
      },
    };

    const res = editingShowId
      ? await adminApi.updateShow(editingShowId, payload)
      : await adminApi.createShow(payload);

    if (res.ok) {
      flash(editingShowId ? 'Đã cập nhật suất diễn & bảng giá gốc!' : 'Đã tạo suất diễn mới thành công!');
      setShowModalOpen(false);
      if (res.show?.id) setActiveShowId(res.show.id);
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>, targetShowId?: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      flash('Ảnh poster vượt quá 3.5MB — vui lòng nén nhẹ trước khi tải lên.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!targetShowId) {
        // For new show before save, if editing existing show upload immediately; else store preview URL?
        // Actually upload immediately if we have an active/editing show ID
        if (editingShowId) {
          setUploadingPoster(true);
          const up = await adminApi.uploadShowPoster(editingShowId, dataUrl);
          setUploadingPoster(false);
          if (up.ok && up.posterImage) {
            setShowForm((f) => ({ ...f, posterUrl: up.posterImage! }));
            flash('Đã tải ảnh poster lên máy chủ!');
            onShowsChanged();
          } else {
            flash(`Lỗi tải poster: ${up.error}`);
          }
        } else {
          flash('Lưu suất diễn trước rồi tải ảnh poster riêng (hoặc chọn 1 trong 5 mẫu poster chính thức).');
        }
        return;
      }
      setUploadingPoster(true);
      const up = await adminApi.uploadShowPoster(targetShowId, dataUrl);
      setUploadingPoster(false);
      if (up.ok && up.posterImage) {
        flash('Đã cập nhật ảnh poster riêng cho suất diễn!');
        onShowsChanged();
      } else {
        flash(`Lỗi tải poster: ${up.error}`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDuplicateShow = async (sh: ShowEvent) => {
    const res = await adminApi.duplicateShow(sh.id);
    if (res.ok && res.show) {
      flash(`Đã nhân bản suất diễn "${res.show.artist}" thành công!`);
      setActiveShowId(res.show.id);
      onShowsChanged();
    } else {
      flash(`Lỗi nhân bản: ${res.error}`);
    }
  };

  const handleDeleteShow = async (sh: ShowEvent) => {
    if (!window.confirm(`Xóa suất diễn "${sh.title}"? (Chỉ xóa được khi chưa có vé bán).`)) return;
    const res = await adminApi.deleteShow(sh.id);
    if (res.ok) {
      flash(`Đã xóa suất diễn "${sh.title}".`);
      onShowsChanged();
    } else {
      flash(`Không thể xóa: ${res.error}`);
    }
  };

  const handleSaveQuickBasePrices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShow) return;
    const res = await adminApi.updateShow(activeShow.id, {
      status: quickBase.status,
      tierPrices: {
        VVIP: Number(quickBase.VVIP),
        VIP: Number(quickBase.VIP),
        Standard: Number(quickBase.Standard),
        Economy: Number(quickBase.Economy),
      },
    });
    if (res.ok) {
      flash(`Đã lưu bảng giá gốc 4 hạng cho "${activeShow.artist}"!`);
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleApplySeatOverrides = async (action: 'lock' | 'unlock' | 'price' | 'clear') => {
    if (!activeShow || selectedSeats.length === 0) return;
    setSavingOverrides(true);
    let payload: Parameters<typeof adminApi.updateSeatOverrides>[1];
    if (action === 'lock') {
      payload = { seatIds: selectedSeats, status: 'unavailable', note: overrideNote || 'Admin khóa ghế' };
    } else if (action === 'unlock') {
      payload = { seatIds: selectedSeats, status: 'available', note: overrideNote || '' };
    } else if (action === 'clear') {
      payload = { seatIds: selectedSeats, clearOverrides: true };
    } else {
      const parsedPrice = overridePrice.trim() ? Number(overridePrice) : undefined;
      payload = {
        seatIds: selectedSeats,
        tierOverride: overrideTier || undefined,
        priceOverride: parsedPrice !== undefined && !Number.isNaN(parsedPrice) ? parsedPrice : undefined,
        note: overrideNote || undefined,
      };
    }
    const res = await adminApi.updateSeatOverrides(activeShow.id, payload);
    setSavingOverrides(false);
    if (res.ok) {
      flash(
        action === 'lock'
          ? `Đã khóa ${selectedSeats.length} ghế.`
          : action === 'unlock'
            ? `Đã mở khóa ${selectedSeats.length} ghế.`
            : action === 'clear'
              ? `Đã khôi phục mặc định cho ${selectedSeats.length} ghế.`
              : `Đã cập nhật hạng/giá riêng cho ${selectedSeats.length} ghế!`
      );
      setSelectedSeats([]);
      void loadSeatMap();
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleAddPricePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShow) return;
    setSavingPhase(true);
    const res = await adminApi.createPricePhase(activeShow.id, {
      name: phaseForm.name.trim(),
      validFrom: phaseForm.validFrom,
      validTo: phaseForm.validTo,
      tierPrices: {
        VVIP: Number(phaseForm.priceVvip),
        VIP: Number(phaseForm.priceVip),
        Standard: Number(phaseForm.priceStandard),
        Economy: Number(phaseForm.priceEconomy),
      },
    });
    setSavingPhase(false);
    if (res.ok) {
      flash(`Đã thêm đợt giá "${phaseForm.name}"!`);
      setPhaseForm((f) => ({ ...f, name: '' }));
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleDeletePhase = async (phase: ShowPricePhase) => {
    if (!activeShow) return;
    if (!window.confirm(`Xóa đợt giá "${phase.name}"?`)) return;
    const res = await adminApi.deletePricePhase(activeShow.id, phase.id);
    if (res.ok) {
      flash(`Đã xóa đợt giá "${phase.name}".`);
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Suất diễn &amp; Cấu hình Bảng giá 3 tầng</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Thiết lập giá gốc 4 hạng, lịch đợt giá theo ngày (Early Bird / Cao điểm) và đổi giá/khóa từng ghế trực tiếp trên sơ đồ 2D.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onShowsChanged();
              void loadSeatMap();
            }}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs text-[#F9DE91] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="gold-cta px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tạo suất diễn mới
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* Horizontal Selectable Show Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {shows.map((sh) => {
          const isSelected = activeShow?.id === sh.id;
          return (
            <div
              key={sh.id}
              onClick={() => {
                setActiveShowId(sh.id);
                setSelectedSeats([]);
              }}
              className={`rounded-2xl p-3 border transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                isSelected
                  ? 'bg-gradient-to-b from-[#1B170D] to-[#0D1522] border-[#E8B951] shadow-[0_0_20px_rgba(232,185,81,0.18)]'
                  : 'bg-[#0D1522] border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <img
                  src={assetUrl(sh.posterImage)}
                  alt={sh.artist}
                  className="w-12 h-14 rounded-xl object-cover border border-white/15 shrink-0 bg-black/40"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                        sh.status === 'paused'
                          ? 'bg-amber-500/20 text-amber-300'
                          : sh.status === 'ended'
                            ? 'bg-white/10 text-white/50'
                            : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {sh.status === 'paused' ? 'Tạm dừng' : sh.status === 'ended' ? 'Kết thúc' : 'Mở bán'}
                    </span>
                    <span className="text-[10px] text-white/55">{sh.soldCount ?? 0}/876</span>
                  </div>
                  <div className="text-xs font-bold text-white truncate mt-1">{sh.artist}</div>
                  <div className="text-[10.5px] text-white/55 truncate">{sh.dateLabel}</div>
                </div>
              </div>

              {sh.activePricePhase && (
                <div className="px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-[10px] text-sky-200 font-semibold truncate">
                  ⚡ Đợt giá: {sh.activePricePhase.name}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1 text-[10px] bg-black/30 rounded-lg p-1.5">
                <span className="text-pink-300">VVIP: {Math.round(sh.tierPrices.VVIP / 1000)}k</span>
                <span className="text-red-300">VIP: {Math.round(sh.tierPrices.VIP / 1000)}k</span>
                <span className="text-sky-300">STD: {Math.round(sh.tierPrices.Standard / 1000)}k</span>
                <span className="text-amber-300">ECO: {Math.round(sh.tierPrices.Economy / 1000)}k</span>
              </div>

              {isAdmin && (
                <div className="flex items-center justify-end gap-1 pt-1 border-t border-white/8">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(sh);
                    }}
                    className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/80 cursor-pointer"
                    title="Sửa thông tin suất diễn"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDuplicateShow(sh);
                    }}
                    className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-[#F9DE91] cursor-pointer"
                    title="Nhân bản suất diễn"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteShow(sh);
                    }}
                    className="p-1.5 rounded-lg bg-red-500/12 hover:bg-red-500/25 text-red-300 cursor-pointer"
                    title="Xóa suất diễn (khi chưa bán vé)"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Show Deep Pricing & Seat Map Workspace */}
      {activeShow && (
        <div className="rounded-2xl bg-[#0D1522] border border-white/12 overflow-hidden">
          {/* Show Banner & Sub-Tabs */}
          <div className="px-4 py-3 bg-[#09101C] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={assetUrl(activeShow.posterImage)}
                alt={activeShow.artist}
                className="w-11 h-11 rounded-xl object-cover border border-[#E8B951]/40 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F9DE91] truncate">{activeShow.title}</div>
                <div className="text-[11px] text-white/60">
                  {activeShow.dateLabel} • {activeShow.timeLabel}
                  {activeShow.showDate ? ` (${activeShow.showDate})` : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['seats', 'Sơ đồ 2D & Giá từng ghế', Armchair],
                  ['phases', `Đợt giá theo ngày (${activeShow.pricePhases?.length ?? 0})`, CalendarClock],
                  ['base', 'Giá gốc 4 hạng & Poster', Tag],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDetailTab(id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                    detailTab === id
                      ? 'bg-[#E8B951] text-[#141008]'
                      : 'bg-white/[0.05] text-white/75 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4">
            {/* SUB-TAB 1: 2D SEAT MAP & PER-SEAT PRICING / LOCKS */}
            {detailTab === 'seats' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-8">
                  <AdminSeatMap2D
                    show={activeShow}
                    statuses={seatStatuses}
                    overrides={seatOverrides}
                    selectedSeatIds={selectedSeats}
                    onToggleSeat={(id) =>
                      setSelectedSeats((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                    }
                    onReplaceSelection={setSelectedSeats}
                    mode="pricing"
                    maxSelected={200}
                  />
                </div>

                {/* Right Action Inspector for Selected Seats */}
                <div className="xl:col-span-4 rounded-2xl p-4 bg-black/30 border border-white/10 space-y-4">
                  <div>
                    <div className="text-sm font-bold text-[#F9DE91]">
                      Điều chỉnh ghế đã chọn ({selectedSeats.length})
                    </div>
                    <p className="text-[11px] text-white/55 mt-0.5">
                      Click từng ghế trên sơ đồ 2D hoặc lọc theo Khu → bấm &quot;Chọn cả bộ lọc&quot; để thao tác hàng loạt.
                    </p>
                  </div>

                  {selectedSeats.length > 0 ? (
                    <div className="max-h-24 overflow-y-auto p-2 rounded-xl bg-black/40 border border-white/10 flex flex-wrap gap-1">
                      {selectedSeats.slice(0, 40).map((id) => (
                        <span
                          key={id}
                          className="px-2 py-0.5 rounded-md bg-[#E8B951]/20 text-[#F9DE91] text-[10.5px] font-mono font-bold"
                        >
                          {id}
                        </span>
                      ))}
                      {selectedSeats.length > 40 && (
                        <span className="text-[10.5px] text-white/55 px-1">+{selectedSeats.length - 40} ghế khác</span>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-black/30 border border-dashed border-white/15 text-center text-xs text-white/45">
                      Chưa chọn ghế nào trên sơ đồ 2D.
                    </div>
                  )}

                  {isAdmin && (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={selectedSeats.length === 0 || savingOverrides}
                          onClick={() => void handleApplySeatOverrides('lock')}
                          className="py-2 px-3 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" /> Khóa ghế VIP/Nội bộ
                        </button>
                        <button
                          type="button"
                          disabled={selectedSeats.length === 0 || savingOverrides}
                          onClick={() => void handleApplySeatOverrides('unlock')}
                          className="py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" /> Mở bán lại
                        </button>
                      </div>

                      <div className="pt-3 border-t border-white/10 space-y-2.5">
                        <div className="text-[11px] font-bold text-white/80 uppercase tracking-wider">
                          Đổi hạng vé hoặc Đặt giá riêng (VNĐ)
                        </div>
                        <div>
                          <label className="text-[10.5px] text-white/55 block mb-1">Đổi sang hạng vé (tùy chọn)</label>
                          <select
                            value={overrideTier}
                            onChange={(e) => setOverrideTier(e.target.value as TicketTier | '')}
                            className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                          >
                            <option value="">Giữ nguyên hạng mặc định</option>
                            {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                              <option key={t} value={t}>
                                {t} ({fmtVnd(activeShow.tierPrices[t])})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10.5px] text-white/55 block mb-1">
                            Giá riêng cố định VNĐ (để trống nếu dùng giá theo hạng)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={overridePrice}
                            onChange={(e) => setOverridePrice(e.target.value)}
                            placeholder="VD: 1200000"
                            className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] text-white/55 block mb-1">Ghi chú (tùy chọn)</label>
                          <input
                            value={overrideNote}
                            onChange={(e) => setOverrideNote(e.target.value)}
                            placeholder="VD: Hàng đầu trung tâm view đẹp nhất"
                            className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={selectedSeats.length === 0 || savingOverrides || (!overrideTier && !overridePrice)}
                            onClick={() => void handleApplySeatOverrides('price')}
                            className="flex-1 gold-cta py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Áp dụng giá/hạng
                          </button>
                          <button
                            type="button"
                            disabled={selectedSeats.length === 0 || savingOverrides}
                            onClick={() => void handleApplySeatOverrides('clear')}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                            title="Khôi phục hạng & giá mặc định"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Reset
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB 2: SCHEDULED PRICE PHASES (EARLY BIRD / STANDARD / LAST MINUTE) */}
            {detailTab === 'phases' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 space-y-3">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[#E8B951]" /> Danh sách đợt giá theo ngày
                  </div>
                  {(activeShow.pricePhases ?? []).length === 0 ? (
                    <div className="p-6 rounded-2xl bg-black/25 border border-dashed border-white/15 text-center text-xs text-white/50">
                      Suất diễn này chưa cài đợt giá theo ngày — hiện đang bán theo <b>Bảng giá gốc 4 hạng</b>.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {(activeShow.pricePhases ?? []).map((ph) => {
                        const isActiveNow = activeShow.activePricePhase?.id === ph.id;
                        return (
                          <div
                            key={ph.id}
                            className={`rounded-xl p-3.5 border text-xs flex flex-wrap items-center justify-between gap-3 ${
                              isActiveNow
                                ? 'bg-emerald-500/10 border-emerald-400/45'
                                : 'bg-black/30 border-white/10'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white text-sm">{ph.name}</span>
                                {isActiveNow && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 text-[10px] font-bold">
                                    ĐANG ÁP DỤNG HÔM NAY
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-white/60 flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-[#E8B951]" />
                                {ph.validFrom} → {ph.validTo}
                              </div>
                              <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                                {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                                  <span
                                    key={t}
                                    className="px-2 py-0.5 rounded-lg bg-black/45 border border-white/10 text-white/85"
                                  >
                                    <span
                                      className="inline-block w-2 h-2 rounded-full mr-1"
                                      style={{ backgroundColor: TIER_META[t].color }}
                                    />
                                    {t}: <b className="text-[#F9DE91]">{fmtVnd(ph.tierPrices[t])}</b>
                                  </span>
                                ))}
                              </div>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDeletePhase(ph)}
                                className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                                title="Xóa đợt giá"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <form
                    onSubmit={handleAddPricePhase}
                    className="lg:col-span-5 rounded-2xl p-4 bg-black/35 border border-[#E8B951]/35 space-y-3 text-xs"
                  >
                    <div className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" /> Tạo đợt giá mới (Early Bird / Cao điểm)
                    </div>
                    <div>
                      <label className="text-[10.5px] text-white/60 block mb-1">Tên đợt giá *</label>
                      <input
                        required
                        value={phaseForm.name}
                        onChange={(e) => setPhaseForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="VD: Early Bird mở bán sớm / Tuần lễ sát show"
                        className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10.5px] text-white/60 block mb-1">Từ ngày *</label>
                        <input
                          required
                          type="date"
                          value={phaseForm.validFrom}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, validFrom: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] text-white/60 block mb-1">Đến hết ngày *</label>
                        <input
                          required
                          type="date"
                          value={phaseForm.validTo}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, validTo: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10.5px] text-pink-300 block mb-1">Giá VVIP (đ)</label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={phaseForm.priceVvip}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, priceVvip: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] text-red-300 block mb-1">Giá VIP (đ)</label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={phaseForm.priceVip}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, priceVip: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] text-sky-300 block mb-1">Giá Standard (đ)</label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={phaseForm.priceStandard}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, priceStandard: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] text-amber-300 block mb-1">Giá Economy (đ)</label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={phaseForm.priceEconomy}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, priceEconomy: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={savingPhase}
                      className="gold-cta w-full py-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> {savingPhase ? 'Đang lưu...' : 'Lưu đợt giá theo ngày'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* SUB-TAB 3: QUICK BASE TIER PRICES + POSTER UPLOAD */}
            {detailTab === 'base' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <form
                  onSubmit={handleSaveQuickBasePrices}
                  className="lg:col-span-7 rounded-2xl p-4 bg-black/30 border border-white/10 space-y-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-bold text-[#F9DE91]">Bảng giá gốc 4 hạng ghế</div>
                    <select
                      value={quickBase.status}
                      onChange={(e) =>
                        setQuickBase((b) => ({ ...b, status: e.target.value as 'open' | 'paused' | 'ended' }))
                      }
                      className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
                    >
                      <option value="open">Đang mở bán</option>
                      <option value="paused">Tạm dừng bán</option>
                      <option value="ended">Đã kết thúc</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                      <div key={t} className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
                        <label className="flex items-center gap-1.5 font-bold text-white">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: TIER_META[t].color }} />
                          {TIER_META[t].label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={quickBase[t]}
                          onChange={(e) => setQuickBase((b) => ({ ...b, [t]: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-[#F9DE91] font-mono font-bold text-sm"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(activeShow)}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      Sửa tiêu đề / Nghệ sĩ / Ngày giờ...
                    </button>
                    <button
                      type="submit"
                      className="gold-cta px-5 py-2 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-4 h-4" /> Lưu giá gốc &amp; Trạng thái
                    </button>
                  </div>
                </form>

                {/* Poster Upload & Presets Card */}
                <div className="lg:col-span-5 rounded-2xl p-4 bg-black/30 border border-white/10 space-y-3 text-xs">
                  <div className="text-sm font-bold text-white flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-[#E8B951]" /> Ảnh Poster Suất diễn
                  </div>
                  <div className="flex items-center gap-3">
                    <img
                      src={assetUrl(activeShow.posterImage)}
                      alt={activeShow.artist}
                      className="w-24 h-28 rounded-xl object-cover border border-[#E8B951]/40 bg-black/40"
                    />
                    <div className="space-y-2 flex-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handlePosterFileChange(e, activeShow.id)}
                      />
                      <button
                        type="button"
                        disabled={uploadingPoster}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-2 px-3 rounded-xl bg-[#E8B951]/20 hover:bg-[#E8B951]/30 border border-[#E8B951]/50 text-[#F9DE91] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4" /> {uploadingPoster ? 'Đang tải lên...' : 'Tải ảnh từ máy tính'}
                      </button>
                      <div className="text-[10.5px] text-white/50">
                        Hỗ trợ PNG, JPG, WebP (tối đa 3.5MB). Tự động đồng bộ sang trang đặt vé 2D/3D.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE / EDIT SHOW MODAL */}
      {showModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveShowModal}
            className="w-full max-w-2xl rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91]">
                {editingShowId ? 'Chỉnh sửa thông tin suất diễn' : 'Tạo suất diễn mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Tên chương trình *</label>
                  <input
                    required
                    value={showForm.title}
                    onChange={(e) => setShowForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="VD: Đêm nhạc acoustic — Hà Anh Tuấn"
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Ca sĩ / Nghệ sĩ chính *</label>
                  <input
                    required
                    value={showForm.artist}
                    onChange={(e) => setShowForm((f) => ({ ...f, artist: e.target.value }))}
                    placeholder="VD: Hà Anh Tuấn"
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Ngày diễn (Date Picker)</label>
                  <input
                    type="date"
                    value={showForm.showDate}
                    onChange={(e) => {
                      const iso = e.target.value;
                      setShowForm((f) => ({
                        ...f,
                        showDate: iso,
                        dateLabel: iso ? isoDateToViLabel(iso) : f.dateLabel,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Nhãn ngày hiển thị *</label>
                  <input
                    required
                    value={showForm.dateLabel}
                    onChange={(e) => setShowForm((f) => ({ ...f, dateLabel: e.target.value }))}
                    placeholder="VD: Thứ 7, 30/05/2026"
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Khung giờ diễn</label>
                  <input
                    value={showForm.timeLabel}
                    onChange={(e) => setShowForm((f) => ({ ...f, timeLabel: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Trạng thái mở bán</label>
                  <select
                    value={showForm.status}
                    onChange={(e) =>
                      setShowForm((f) => ({ ...f, status: e.target.value as 'open' | 'paused' | 'ended' }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="open">Đang mở bán</option>
                    <option value="paused">Tạm dừng</option>
                    <option value="ended">Kết thúc</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Mô tả ngắn / Tagline</label>
                <input
                  value={showForm.tagline}
                  onChange={(e) => setShowForm((f) => ({ ...f, tagline: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>

              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Chọn Poster có sẵn (hoặc tải riêng sau khi lưu)</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {POSTER_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setShowForm((f) => ({ ...f, posterUrl: p.url }))}
                      className={`p-1.5 rounded-xl border text-left transition cursor-pointer ${
                        showForm.posterUrl === p.url
                          ? 'border-[#E8B951] bg-[#E8B951]/15'
                          : 'border-white/10 bg-black/30 hover:border-white/30'
                      }`}
                    >
                      <img src={assetUrl(p.url)} alt={p.label} className="w-full h-14 object-cover rounded-lg" />
                      <div className="text-[9.5px] text-white/80 truncate mt-1">{p.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div>
                  <label className="text-[10.5px] text-pink-300 block mb-1">Giá VVIP (đ)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={showForm.priceVvip}
                    onChange={(e) => setShowForm((f) => ({ ...f, priceVvip: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-red-300 block mb-1">Giá VIP (đ)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={showForm.priceVip}
                    onChange={(e) => setShowForm((f) => ({ ...f, priceVip: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-sky-300 block mb-1">Giá Standard (đ)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={showForm.priceStandard}
                    onChange={(e) => setShowForm((f) => ({ ...f, priceStandard: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-amber-300 block mb-1">Giá Economy (đ)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={showForm.priceEconomy}
                    onChange={(e) => setShowForm((f) => ({ ...f, priceEconomy: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="gold-cta px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                {editingShowId ? 'Lưu thay đổi' : 'Tạo suất diễn'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
