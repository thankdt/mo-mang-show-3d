import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Edit3,
  ImagePlus,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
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

  const [seatStatuses, setSeatStatuses] = useState<Record<string, SeatStatus>>({});
  const [seatOverrides, setSeatOverrides] = useState<Record<string, SeatOverrideRecord>>({});
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [overrideTier, setOverrideTier] = useState<TicketTier | ''>('');
  const [overridePrice, setOverridePrice] = useState<string>('');
  const [overrideNote, setOverrideNote] = useState<string>('');
  const [savingOverrides, setSavingOverrides] = useState(false);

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

  const [showModalOpen, setShowModalOpen] = useState(false);
  const [editingShowId, setEditingShowId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState({
    title: '',
    artist: '',
    showDate: '',
    dateLabel: '',
    timeLabel: '20:00 – 22:30',
    posterUrl: POSTER_PRESETS[0].url,
    tagline: 'Đêm nhạc acoustic giữa rừng thông Tam Đảo',
    priceVvip: 650000,
    priceVip: 520000,
    priceStandard: 390000,
    priceEconomy: 280000,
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

  const [quickBase, setQuickBase] = useState({
    VVIP: 650000,
    VIP: 520000,
    Standard: 390000,
    Economy: 280000,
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
        if (ov.seat_id) ovMap[ov.seat_id] = ov;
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
      timeLabel: '20:00 – 22:30',
      posterUrl: POSTER_PRESETS[0].url,
      tagline: 'Đêm nhạc acoustic giữa rừng thông Tam Đảo',
      priceVvip: 650000,
      priceVip: 520000,
      priceStandard: 390000,
      priceEconomy: 280000,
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
      flash(editingShowId ? 'Đã lưu cập nhật suất diễn.' : 'Đã tạo suất diễn mới.');
      setShowModalOpen(false);
      if (res.show?.id) setActiveShowId(res.show.id);
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>, targetShowId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      flash('Ảnh poster vượt quá 3.5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setUploadingPoster(true);
      const up = await adminApi.uploadShowPoster(targetShowId, dataUrl);
      setUploadingPoster(false);
      if (up.ok && up.posterImage) {
        flash('Đã cập nhật poster suất diễn.');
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
      flash(`Đã nhân bản suất diễn "${res.show.artist}".`);
      setActiveShowId(res.show.id);
      onShowsChanged();
    } else {
      flash(`Lỗi nhân bản: ${res.error}`);
    }
  };

  const handleDeleteShow = async (sh: ShowEvent) => {
    if (!window.confirm(`Xóa suất diễn "${sh.title}"? (Chỉ xóa được khi chưa có đơn hàng).`)) return;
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
      flash(`Đã lưu bảng giá gốc cho "${activeShow.artist}".`);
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
            ? `Đã mở bán lại ${selectedSeats.length} ghế.`
            : action === 'clear'
              ? `Đã khôi phục mặc định ${selectedSeats.length} ghế.`
              : `Đã lưu hạng/giá riêng cho ${selectedSeats.length} ghế.`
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
      flash(`Đã thêm đợt giá "${phaseForm.name}".`);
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
    <div className="space-y-6">
      {/* Crisp Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">Suất diễn &amp; Bảng giá</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Quản lý lịch diễn, bảng giá gốc 4 hạng, đợt giá theo ngày và điều chỉnh giá riêng trên sơ đồ 876 ghế.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onShowsChanged();
              void loadSeatMap();
            }}
            className="apple-btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-[#334155]" strokeWidth={2} /> Làm mới
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} /> Tạo suất diễn
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* High-Contrast Show Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {shows.map((sh) => {
          const isSelected = activeShow?.id === sh.id;
          return (
            <div
              key={sh.id}
              onClick={() => {
                setActiveShowId(sh.id);
                setSelectedSeats([]);
              }}
              className={`rounded-[14px] p-3.5 transition cursor-pointer flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'bg-[#EFF6FF] border-2 border-[#0071E3] shadow-[0_4px_14px_rgba(0,113,227,0.16)]'
                  : 'bg-white border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:border-[#94A3B8]'
              }`}
            >
              <div className="flex items-start gap-3">
                <img
                  src={assetUrl(sh.posterImage)}
                  alt={sh.artist}
                  className="w-12 h-14 rounded-lg object-cover border border-[#CBD5E1] shrink-0 bg-[#F1F5F9]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        sh.status === 'paused'
                          ? 'text-[#B45309]'
                          : sh.status === 'ended'
                            ? 'text-[#475569]'
                            : 'text-[#047857]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          sh.status === 'paused'
                            ? 'bg-[#F59E0B]'
                            : sh.status === 'ended'
                              ? 'bg-[#64748B]'
                              : 'bg-[#10B981]'
                        }`}
                      />
                      {sh.status === 'paused' ? 'Tạm dừng' : sh.status === 'ended' ? 'Kết thúc' : 'Mở bán'}
                    </span>
                    <span className="text-[#334155] font-semibold tabular-nums">{sh.soldCount ?? 0}/876</span>
                  </div>
                  <div className="text-[14px] font-bold text-[#0F172A] truncate mt-1">{sh.artist}</div>
                  <div className="text-[12px] font-medium text-[#475569] truncate">{sh.dateLabel}</div>
                </div>
              </div>

              <div
                className={`flex items-center justify-between pt-2.5 border-t text-[12px] ${
                  isSelected ? 'border-[#BFDBFE]' : 'border-[#E2E8F0]'
                }`}
              >
                <span className="font-bold text-[#0F172A] tabular-nums">
                  {Math.round(sh.tierPrices.Economy / 1000)}k – {Math.round(sh.tierPrices.VVIP / 1000)}k
                </span>
                {isAdmin && (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(sh);
                      }}
                      className="p-1.5 rounded-md text-[#334155] hover:text-[#0071E3] hover:bg-white cursor-pointer"
                      title="Chỉnh sửa"
                    >
                      <Edit3 className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDuplicateShow(sh);
                      }}
                      className="p-1.5 rounded-md text-[#334155] hover:text-[#0071E3] hover:bg-white cursor-pointer"
                      title="Nhân bản"
                    >
                      <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteShow(sh);
                      }}
                      className="p-1.5 rounded-md text-[#334155] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      title="Xóa suất diễn"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Show Detail Workspace */}
      {activeShow && (
        <div className="apple-card overflow-hidden">
          <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={assetUrl(activeShow.posterImage)}
                alt={activeShow.artist}
                className="w-11 h-11 rounded-lg object-cover border border-[#CBD5E1] shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[16px] font-bold text-[#0F172A] truncate">{activeShow.title}</span>
                  <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-bold text-[#1D4ED8] shrink-0">
                    Đang chọn
                  </span>
                </div>
                <div className="text-[12.5px] font-medium text-[#475569]">
                  {activeShow.dateLabel} • {activeShow.timeLabel}
                  {activeShow.activePricePhase ? ` • Đợt giá: ${activeShow.activePricePhase.name}` : ''}
                </div>
              </div>
            </div>

            <div className="apple-segmented">
              {(
                [
                  ['seats', 'Sơ đồ 2D & Giá từng ghế'],
                  ['phases', `Đợt giá theo ngày (${activeShow.pricePhases?.length ?? 0})`],
                  ['base', 'Giá gốc 4 hạng & Poster'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDetailTab(id)}
                  className={`apple-segment ${detailTab === id ? 'apple-segment-active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5">
            {detailTab === 'seats' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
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

                {/* Right High-Contrast Inspector */}
                <div className="xl:col-span-4 rounded-xl p-5 bg-[#F8FAFC] border border-[#CBD5E1] space-y-5 h-fit">
                  <div>
                    <div className="text-[15.5px] font-bold text-[#0F172A]">
                      Ghế đang chọn ({selectedSeats.length})
                    </div>
                    <p className="text-[12.5px] text-[#475569] mt-1 leading-relaxed">
                      Chọn từng ghế trên sơ đồ hoặc lọc theo Khu rồi bấm &quot;Chọn theo lọc&quot; để thao tác nhanh.
                    </p>
                  </div>

                  {selectedSeats.length > 0 ? (
                    <div className="max-h-24 overflow-y-auto p-2.5 rounded-xl bg-white border border-[#CBD5E1] flex flex-wrap gap-1.5">
                      {selectedSeats.slice(0, 40).map((id) => (
                        <span
                          key={id}
                          className="px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[12px] font-mono font-bold"
                        >
                          {id}
                        </span>
                      ))}
                      {selectedSeats.length > 40 && (
                        <span className="text-[12px] font-semibold text-[#475569] px-1">+{selectedSeats.length - 40} ghế</span>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-white border border-dashed border-[#CBD5E1] text-center text-[13px] font-medium text-[#475569]">
                      Chưa chọn ghế nào trên sơ đồ.
                    </div>
                  )}

                  {isAdmin && (
                    <div className="space-y-4 text-[13px]">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={selectedSeats.length === 0 || savingOverrides}
                          onClick={() => void handleApplySeatOverrides('lock')}
                          className="py-2.5 px-3 rounded-[10px] bg-[#FEF2F2] border border-[#FCA5A5] hover:bg-[#FEE2E2] text-[#B91C1C] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                        >
                          <Lock className="w-4 h-4" strokeWidth={2} /> Khóa ghế
                        </button>
                        <button
                          type="button"
                          disabled={selectedSeats.length === 0 || savingOverrides}
                          onClick={() => void handleApplySeatOverrides('unlock')}
                          className="py-2.5 px-3 rounded-[10px] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-[#D1FAE5] text-[#047857] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                        >
                          <Unlock className="w-4 h-4" strokeWidth={2} /> Mở bán lại
                        </button>
                      </div>

                      <div className="pt-4 border-t border-[#CBD5E1] space-y-3">
                        <div className="text-[13.5px] font-bold text-[#0F172A]">
                          Đổi hạng vé hoặc Đặt giá riêng
                        </div>
                        <div className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[#334155] block">Hạng ghế mới</label>
                          <select
                            value={overrideTier}
                            onChange={(e) => setOverrideTier(e.target.value as TicketTier | '')}
                            className="w-full px-3 py-2"
                          >
                            <option value="">Giữ nguyên mặc định</option>
                            {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                              <option key={t} value={t}>
                                {t} ({fmtVnd(activeShow.tierPrices[t])})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[#334155] block">Giá cố định riêng (VNĐ)</label>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={overridePrice}
                            onChange={(e) => setOverridePrice(e.target.value)}
                            placeholder="Để trống nếu dùng giá hạng"
                            className="w-full px-3 py-2 tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[#334155] block">Ghi chú</label>
                          <input
                            value={overrideNote}
                            onChange={(e) => setOverrideNote(e.target.value)}
                            placeholder="VD: Ghế trung tâm hàng đầu"
                            className="w-full px-3 py-2"
                          />
                        </div>

                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={selectedSeats.length === 0 || savingOverrides || (!overrideTier && !overridePrice)}
                            onClick={() => void handleApplySeatOverrides('price')}
                            className="flex-1 apple-btn-primary py-2.5 text-[13px] inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                          >
                            <Check className="w-4 h-4" /> Áp dụng
                          </button>
                          <button
                            type="button"
                            disabled={selectedSeats.length === 0 || savingOverrides}
                            onClick={() => void handleApplySeatOverrides('clear')}
                            className="apple-btn-secondary px-3.5 py-2.5 text-[13px] inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                            title="Khôi phục mặc định"
                          >
                            <RotateCcw className="w-4 h-4" /> Reset
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {detailTab === 'phases' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <div className="text-[15px] font-bold text-[#0F172A]">Lịch đợt giá theo ngày</div>
                  {(activeShow.pricePhases ?? []).length === 0 ? (
                    <div className="p-8 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-[13.5px] font-medium text-[#475569]">
                      Chưa thiết lập đợt giá theo ngày. Suất diễn đang sử dụng bảng giá gốc 4 hạng.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {(activeShow.pricePhases ?? []).map((ph) => {
                        const isActiveNow = activeShow.activePricePhase?.id === ph.id;
                        return (
                          <div
                            key={ph.id}
                            className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                              isActiveNow ? 'bg-[#ECFDF5] border-[#6EE7B7]' : 'bg-[#F8FAFC] border-[#CBD5E1]'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#0F172A] text-[14.5px]">{ph.name}</span>
                                {isActiveNow && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#047857] text-white text-[11px] font-bold">
                                    Đang áp dụng
                                  </span>
                                )}
                              </div>
                              <div className="text-[12.5px] font-medium text-[#475569] flex items-center gap-1.5 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-[#334155]" />
                                {ph.validFrom} → {ph.validTo}
                              </div>
                              <div className="flex flex-wrap gap-2 pt-1 text-[12.5px]">
                                {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                                  <span
                                    key={t}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] text-[#0F172A] tabular-nums"
                                  >
                                    {t}: <strong>{fmtVnd(ph.tierPrices[t])}</strong>
                                  </span>
                                ))}
                              </div>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDeletePhase(ph)}
                                className="p-2 rounded-lg text-[#475569] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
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
                    className="lg:col-span-5 rounded-xl p-5 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3.5 text-[13px] h-fit"
                  >
                    <div className="text-[15px] font-bold text-[#0F172A]">Thêm đợt giá mới</div>
                    <div className="space-y-1">
                      <label className="text-[12.5px] font-semibold text-[#334155] block">Tên đợt giá *</label>
                      <input
                        required
                        value={phaseForm.name}
                        onChange={(e) => setPhaseForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="VD: Early Bird mở bán sớm"
                        className="w-full px-3 py-2"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[12.5px] font-semibold text-[#334155] block">Từ ngày *</label>
                        <input
                          required
                          type="date"
                          value={phaseForm.validFrom}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, validFrom: e.target.value }))}
                          className="w-full px-3 py-2"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[12.5px] font-semibold text-[#334155] block">Đến hết ngày *</label>
                        <input
                          required
                          type="date"
                          value={phaseForm.validTo}
                          onChange={(e) => setPhaseForm((f) => ({ ...f, validTo: e.target.value }))}
                          className="w-full px-3 py-2"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          ['VVIP', 'priceVvip'],
                          ['VIP', 'priceVip'],
                          ['Standard', 'priceStandard'],
                          ['Economy', 'priceEconomy'],
                        ] as const
                      ).map(([lbl, key]) => (
                        <div key={key} className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[#334155] block">Giá {lbl} (đ)</label>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={phaseForm[key]}
                            onChange={(e) => setPhaseForm((f) => ({ ...f, [key]: Number(e.target.value) }))}
                            className="w-full px-3 py-2 tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="submit"
                      disabled={savingPhase}
                      className="apple-btn-primary w-full py-2.5 text-[13.5px] cursor-pointer"
                    >
                      {savingPhase ? 'Đang lưu...' : 'Lưu đợt giá'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {detailTab === 'base' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form
                  onSubmit={handleSaveQuickBasePrices}
                  className="lg:col-span-7 rounded-xl p-5 bg-[#F8FAFC] border border-[#CBD5E1] space-y-4 text-[13px]"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[15px] font-bold text-[#0F172A]">Bảng giá gốc 4 hạng ghế</div>
                    <select
                      value={quickBase.status}
                      onChange={(e) =>
                        setQuickBase((b) => ({ ...b, status: e.target.value as 'open' | 'paused' | 'ended' }))
                      }
                      className="px-3 py-1.5 text-[13px]"
                    >
                      <option value="open">Đang mở bán</option>
                      <option value="paused">Tạm dừng bán</option>
                      <option value="ended">Đã kết thúc</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                      <div key={t} className="p-3.5 rounded-xl bg-white border border-[#CBD5E1] space-y-1.5">
                        <label className="flex items-center gap-2 font-bold text-[#0F172A]">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: TIER_META[t].color }} />
                          {TIER_META[t].label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={quickBase[t]}
                          onChange={(e) => setQuickBase((b) => ({ ...b, [t]: Number(e.target.value) }))}
                          className="w-full px-3 py-2 font-bold tabular-nums text-[14.5px]"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(activeShow)}
                      className="apple-btn-secondary px-4 py-2 text-[13px] cursor-pointer"
                    >
                      Sửa thông tin chi tiết
                    </button>
                    <button
                      type="submit"
                      className="apple-btn-primary px-5 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-4 h-4" /> Lưu bảng giá
                    </button>
                  </div>
                </form>

                <div className="lg:col-span-5 rounded-xl p-5 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3.5 text-[13px] h-fit">
                  <div className="text-[15px] font-bold text-[#0F172A]">Ảnh poster suất diễn</div>
                  <div className="flex items-center gap-4">
                    <img
                      src={assetUrl(activeShow.posterImage)}
                      alt={activeShow.artist}
                      className="w-24 h-28 rounded-xl object-cover border border-[#CBD5E1] bg-white"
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
                        className="apple-btn-secondary w-full py-2 px-3 text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-[#334155]" />
                        {uploadingPoster ? 'Đang tải lên...' : 'Tải ảnh từ máy tính'}
                      </button>
                      <div className="text-[12px] text-[#475569] leading-relaxed">
                        PNG, JPG hoặc WebP tối đa 3.5MB. Đồng bộ ngay sang trang bán vé.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Show Modal */}
      {showModalOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveShowModal}
            className="w-full max-w-2xl bg-white rounded-2xl border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between">
              <h3 className="text-[16.5px] font-bold text-[#0F172A]">
                {editingShowId ? 'Chỉnh sửa suất diễn' : 'Tạo suất diễn mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModalOpen(false)}
                className="p-1.5 rounded-full text-[#334155] hover:bg-[#E2E8F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-[13px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Tên chương trình *</label>
                  <input
                    required
                    value={showForm.title}
                    onChange={(e) => setShowForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="VD: Đêm nhạc acoustic — Hà Anh Tuấn"
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Nghệ sĩ chính *</label>
                  <input
                    required
                    value={showForm.artist}
                    onChange={(e) => setShowForm((f) => ({ ...f, artist: e.target.value }))}
                    placeholder="VD: Hà Anh Tuấn"
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Ngày diễn</label>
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
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Nhãn ngày hiển thị *</label>
                  <input
                    required
                    value={showForm.dateLabel}
                    onChange={(e) => setShowForm((f) => ({ ...f, dateLabel: e.target.value }))}
                    placeholder="VD: Thứ 7, 30/05/2026"
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Khung giờ</label>
                  <input
                    value={showForm.timeLabel}
                    onChange={(e) => setShowForm((f) => ({ ...f, timeLabel: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Trạng thái</label>
                  <select
                    value={showForm.status}
                    onChange={(e) =>
                      setShowForm((f) => ({ ...f, status: e.target.value as 'open' | 'paused' | 'ended' }))
                    }
                    className="w-full px-3 py-2"
                  >
                    <option value="open">Đang mở bán</option>
                    <option value="paused">Tạm dừng</option>
                    <option value="ended">Kết thúc</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[12.5px] font-semibold text-[#334155] block">Mô tả ngắn</label>
                <input
                  value={showForm.tagline}
                  onChange={(e) => setShowForm((f) => ({ ...f, tagline: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12.5px] font-semibold text-[#334155] block">Poster mẫu</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {POSTER_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setShowForm((f) => ({ ...f, posterUrl: p.url }))}
                      className={`p-1.5 rounded-xl border text-left transition cursor-pointer ${
                        showForm.posterUrl === p.url
                          ? 'border-[#0071E3] ring-2 ring-[#0071E3] bg-[#EFF6FF]'
                          : 'border-[#CBD5E1] hover:border-[#94A3B8]'
                      }`}
                    >
                      <img src={assetUrl(p.url)} alt={p.label} className="w-full h-14 object-cover rounded-lg" />
                      <div className="text-[11px] font-semibold text-[#334155] truncate mt-1">{p.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {(
                  [
                    ['VVIP', 'priceVvip'],
                    ['VIP', 'priceVip'],
                    ['Standard', 'priceStandard'],
                    ['Economy', 'priceEconomy'],
                  ] as const
                ).map(([lbl, key]) => (
                  <div key={key} className="space-y-1">
                    <label className="text-[12.5px] font-semibold text-[#334155] block">Giá {lbl} (đ)</label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={showForm[key]}
                      onChange={(e) => setShowForm((f) => ({ ...f, [key]: Number(e.target.value) }))}
                      className="w-full px-3 py-2 tabular-nums font-semibold"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModalOpen(false)}
                className="apple-btn-secondary px-4 py-2 text-[13px] cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="apple-btn-primary px-5 py-2 text-[13px] cursor-pointer">
                {editingShowId ? 'Lưu thay đổi' : 'Tạo suất diễn'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
