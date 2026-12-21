import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, MACRO_ZONES } from '@/data/seatsData';
import { adminApi } from '@/services/adminApi';
import { AdminModalPortal } from './AdminModalPortal';
import { fetchShowSeatStates } from '@/services/bookingApi';
import { assetUrl } from '@/utils/assetUrl';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import { getShowLifecycle } from '@/utils/showLifecycle';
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

const TIERS: TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'];

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

function csvSafeCell(v: unknown): string {
  const raw = String(v ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvSafeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function isoDateToViLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${days[dt.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

type WorkbookSheet = 'matrix' | 'seats' | 'phases';
type SeatSheetMode = 'zones' | 'seats';

interface ShowRowDraft {
  VVIP: number;
  VIP: number;
  Standard: number;
  Economy: number;
  status: 'open' | 'paused' | 'ended';
}

interface ZoneDraft {
  tier: TicketTier | '';
  price: string;
  note: string;
}

interface SeatDraft {
  tier: TicketTier | '';
  price: string;
  note: string;
}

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
  const [sheet, setSheet] = useState<WorkbookSheet>('matrix');
  const [activeShowId, setActiveShowId] = useState<string>(shows[0]?.id || '');
  const [toast, setToast] = useState<string | null>(null);

  // Sheet 1: Master Show Excel Matrix state
  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixStatusFilter, setMatrixStatusFilter] = useState<'ALL' | 'open' | 'sold_out' | 'paused' | 'ended'>('ALL');
  const [rowDrafts, setRowDrafts] = useState<Record<string, ShowRowDraft>>({});
  const [savingShowIds, setSavingShowIds] = useState<Record<string, boolean>>({});
  const [savingAllMatrix, setSavingAllMatrix] = useState(false);

  // Poster upload helper
  const [uploadingPosterShowId, setUploadingPosterShowId] = useState<string | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const posterTargetIdRef = useRef<string | null>(null);

  // Sheet 2: Zone & Seat Excel Pricing state
  const [seatMode, setSeatMode] = useState<SeatSheetMode>('zones');
  const [seatStatuses, setSeatStatuses] = useState<Record<string, SeatStatus>>({});
  const [seatOverrides, setSeatOverrides] = useState<Record<string, SeatOverrideRecord>>({});
  const [loadingSeats, setLoadingSeats] = useState(false);

  // Zone draft edits
  const [zoneDrafts, setZoneDrafts] = useState<Record<string, ZoneDraft>>({});
  const [savingZone, setSavingZone] = useState<string | null>(null);

  // Seat-by-seat Excel filters, selection & drafts
  const [seatSearch, setSeatSearch] = useState('');
  const [seatZoneFilter, setSeatZoneFilter] = useState<string>('ALL');
  const [seatTierFilter, setSeatTierFilter] = useState<TicketTier | 'ALL'>('ALL');
  const [seatStatusFilter, setSeatStatusFilter] = useState<'ALL' | 'available' | 'sold' | 'unavailable' | 'custom'>('ALL');
  const [seatPage, setSeatPage] = useState(1);
  const [seatPageSize, setSeatPageSize] = useState(50);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [seatDrafts, setSeatDrafts] = useState<Record<string, SeatDraft>>({});
  const [bulkTier, setBulkTier] = useState<TicketTier | ''>('');
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const [savingSeatOp, setSavingSeatOp] = useState(false);

  // Sheet 3: Date-based Price Phases Excel
  const [phaseShowFilter, setPhaseShowFilter] = useState<string>('ACTIVE');
  const [phaseForm, setPhaseForm] = useState({
    showId: shows[0]?.id || '',
    name: '',
    validFrom: '',
    validTo: '',
    priceVvip: 600000,
    priceVip: 480000,
    priceStandard: 360000,
    priceEconomy: 250000,
  });
  const [savingPhase, setSavingPhase] = useState(false);

  // Show Create / Edit Modal
  const [showModalOpen, setShowModalOpen] = useState(false);
  const [editingShowId, setEditingShowId] = useState<string | null>(null);
  const [savingShowModal, setSavingShowModal] = useState(false);
  const [pendingPosterDataUrl, setPendingPosterDataUrl] = useState<string | null>(null);
  const [pendingPosterFileName, setPendingPosterFileName] = useState<string | null>(null);
  const [modalPosterError, setModalPosterError] = useState<string | null>(null);
  const [modalPosterDragOver, setModalPosterDragOver] = useState(false);
  const modalPosterInputRef = useRef<HTMLInputElement | null>(null);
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

  // Sync Phase form defaults when active show changes
  useEffect(() => {
    if (!activeShow) return;
    const base = activeShow.baseTierPrices ?? activeShow.tierPrices;
    setPhaseForm((prev) => ({
      ...prev,
      showId: prev.showId || activeShow.id,
      priceVvip: Math.max(0, base.VVIP - 50000),
      priceVip: Math.max(0, base.VIP - 50000),
      priceStandard: Math.max(0, base.Standard - 40000),
      priceEconomy: Math.max(0, base.Economy - 30000),
    }));
  }, [activeShow]);

  // Load Seat states & overrides for active show
  const loadSeatStates = useCallback(async () => {
    if (!activeShowId) return;
    setLoadingSeats(true);
    const res = await fetchShowSeatStates(activeShowId);
    if (res) {
      setSeatStatuses(res.statuses || {});
      const ovMap: Record<string, SeatOverrideRecord> = {};
      for (const ov of res.overrides || []) {
        if (ov.seat_id) ovMap[ov.seat_id] = ov;
      }
      setSeatOverrides(ovMap);
    }
    setLoadingSeats(false);
  }, [activeShowId]);

  useEffect(() => {
    if (sheet === 'seats') {
      void loadSeatStates();
    }
  }, [sheet, loadSeatStates, liveTick]);

  // Helpers for Sheet 1 drafts
  const getShowEffectiveDraft = (sh: ShowEvent & { status?: string }): ShowRowDraft => {
    if (rowDrafts[sh.id]) return rowDrafts[sh.id];
    const base = sh.baseTierPrices ?? sh.tierPrices;
    return {
      VVIP: base.VVIP,
      VIP: base.VIP,
      Standard: base.Standard,
      Economy: base.Economy,
      status: (sh.status as 'open' | 'paused' | 'ended') || 'open',
    };
  };

  const isShowRowDirty = (sh: ShowEvent & { status?: string }): boolean => {
    const d = rowDrafts[sh.id];
    if (!d) return false;
    const base = sh.baseTierPrices ?? sh.tierPrices;
    const origStatus = (sh.status as 'open' | 'paused' | 'ended') || 'open';
    return (
      d.VVIP !== base.VVIP ||
      d.VIP !== base.VIP ||
      d.Standard !== base.Standard ||
      d.Economy !== base.Economy ||
      d.status !== origStatus
    );
  };

  const updateShowDraftField = <K extends keyof ShowRowDraft>(
    sh: ShowEvent & { status?: string },
    field: K,
    val: ShowRowDraft[K]
  ) => {
    setRowDrafts((prev) => ({
      ...prev,
      [sh.id]: {
        ...getShowEffectiveDraft(sh),
        [field]: val,
      },
    }));
  };

  const dirtyShows = useMemo(() => shows.filter((sh) => isShowRowDirty(sh)), [shows, rowDrafts]);

  const filteredMatrixShows = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    return shows.filter((sh) => {
      const lc = getShowLifecycle(sh);
      const st = (sh.status as 'open' | 'paused' | 'ended') || 'open';
      if (matrixStatusFilter === 'sold_out') {
        if (lc.effectiveStatus !== 'sold_out' && lc.effectiveStatus !== 'all_held') return false;
      } else if (matrixStatusFilter !== 'ALL' && st !== matrixStatusFilter) {
        return false;
      }
      if (
        q &&
        !sh.artist.toLowerCase().includes(q) &&
        !sh.title.toLowerCase().includes(q) &&
        !sh.dateLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [shows, matrixSearch, matrixStatusFilter]);

  const handleSaveSingleShowRow = async (sh: ShowEvent & { status?: string }) => {
    const d = getShowEffectiveDraft(sh);
    setSavingShowIds((p) => ({ ...p, [sh.id]: true }));
    const res = await adminApi.updateShow(sh.id, {
      status: d.status,
      tierPrices: {
        VVIP: Number(d.VVIP),
        VIP: Number(d.VIP),
        Standard: Number(d.Standard),
        Economy: Number(d.Economy),
      },
    });
    setSavingShowIds((p) => ({ ...p, [sh.id]: false }));
    if (res.ok) {
      setRowDrafts((prev) => {
        const next = { ...prev };
        delete next[sh.id];
        return next;
      });
      flash(`Đã lưu bảng giá suất "${sh.artist}".`);
      onShowsChanged();
    } else {
      flash(`Lỗi lưu "${sh.artist}": ${res.error}`);
    }
  };

  const handleSaveAllDirtyShows = async () => {
    if (dirtyShows.length === 0) return;
    setSavingAllMatrix(true);
    let okCount = 0;
    for (const sh of dirtyShows) {
      const d = getShowEffectiveDraft(sh);
      const res = await adminApi.updateShow(sh.id, {
        status: d.status,
        tierPrices: {
          VVIP: Number(d.VVIP),
          VIP: Number(d.VIP),
          Standard: Number(d.Standard),
          Economy: Number(d.Economy),
        },
      });
      if (res.ok) okCount++;
    }
    setSavingAllMatrix(false);
    setRowDrafts({});
    flash(`Đã lưu thành công ${okCount}/${dirtyShows.length} suất diễn.`);
    onShowsChanged();
  };

  const handleExportShowsMatrixCsv = () => {
    const headers = [
      'STT',
      'Nghệ sĩ',
      'Tên suất diễn',
      'Ngày diễn',
      'Khung giờ',
      'Trạng thái',
      'Đã bán',
      'Sức chứa',
      'Giá VVIP (VNĐ)',
      'Giá VIP (VNĐ)',
      'Giá Standard (VNĐ)',
      'Giá Economy (VNĐ)',
      'Đợt giá đang áp dụng',
    ];
    const rows = filteredMatrixShows.map((sh, idx) => {
      const d = getShowEffectiveDraft(sh);
      return [
        idx + 1,
        sh.artist,
        sh.title,
        sh.dateLabel,
        sh.timeLabel,
        d.status === 'open' ? 'Đang mở bán' : d.status === 'paused' ? 'Tạm dừng' : 'Kết thúc',
        sh.soldCount ?? 0,
        869,
        d.VVIP,
        d.VIP,
        d.Standard,
        d.Economy,
        sh.activePricePhase?.name || 'Giá gốc',
      ];
    });
    downloadCsv(`bang-gia-suat-dien-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    flash(`Đã xuất bảng giá ${rows.length} suất diễn ra file Excel (CSV).`);
  };

  const triggerPosterUpload = (showId: string) => {
    posterTargetIdRef.current = showId;
    posterInputRef.current?.click();
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetShowId = posterTargetIdRef.current;
    e.target.value = '';
    if (!file || !targetShowId) return;
    if (file.size > 3 * 1024 * 1024) {
      flash('Ảnh poster vượt quá 3MB (hỗ trợ PNG, JPG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setUploadingPosterShowId(targetShowId);
      const up = await adminApi.uploadShowPoster(targetShowId, dataUrl);
      setUploadingPosterShowId(null);
      if (up.ok && up.posterImage) {
        flash('Đã cập nhật poster suất diễn.');
        onShowsChanged();
      } else {
        flash(`Lỗi tải poster: ${up.error}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const processModalPosterFile = (file: File | undefined) => {
    setModalPosterError(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setModalPosterError('Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setModalPosterError('Dung lượng ảnh tối đa 3MB. Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.startsWith('data:image/')) {
        setPendingPosterDataUrl(dataUrl);
        setPendingPosterFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  // Show Modal handlers
  const openCreateModal = () => {
    setEditingShowId(null);
    setPendingPosterDataUrl(null);
    setPendingPosterFileName(null);
    setModalPosterError(null);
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
    setPendingPosterDataUrl(null);
    setPendingPosterFileName(null);
    setModalPosterError(null);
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
    setSavingShowModal(true);
    setModalPosterError(null);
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

    if (!res.ok) {
      setSavingShowModal(false);
      flash(`Lỗi: ${res.error}`);
      return;
    }

    const savedShowId = editingShowId || res.show?.id;
    let posterUploadFailedMsg: string | null = null;
    if (pendingPosterDataUrl && savedShowId) {
      const up = await adminApi.uploadShowPoster(savedShowId, pendingPosterDataUrl);
      if (!up.ok) {
        posterUploadFailedMsg = up.error || 'Không thể tải ảnh poster lên máy chủ.';
      }
    }

    setSavingShowModal(false);
    setPendingPosterDataUrl(null);
    setPendingPosterFileName(null);
    setShowModalOpen(false);
    if (savedShowId) setActiveShowId(savedShowId);
    onShowsChanged();
    if (posterUploadFailedMsg) {
      flash(`Đã lưu suất diễn, nhưng lỗi tải ảnh poster: ${posterUploadFailedMsg}`);
    } else {
      flash(
        editingShowId
          ? pendingPosterDataUrl
            ? 'Đã lưu suất diễn và cập nhật ảnh poster mới.'
            : 'Đã lưu cập nhật suất diễn.'
          : pendingPosterDataUrl
            ? 'Đã tạo suất diễn mới cùng ảnh poster riêng.'
            : 'Đã tạo suất diễn mới.'
      );
    }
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

  // =========================================================================
  // SHEET 2: ZONE SUMMARY & SEAT-BY-SEAT EXCEL DATA
  // =========================================================================
  const zoneSummaries = useMemo(() => {
    if (!activeShow) return [];
    return MACRO_ZONES.map((z) => {
      const seatsInZone = ALL_SEATS.filter((s) => s.zoneLabel === z.label);
      const groups = Array.from(new Set(seatsInZone.map((s) => s.groupCode)));
      const tiers = Array.from(new Set(seatsInZone.map((s) => getEffectiveSeatPricing(activeShow, s, seatOverrides).tier)));
      let available = 0;
      let sold = 0;
      let locked = 0;
      let customCount = 0;
      let minPrice = Infinity;
      let maxPrice = 0;
      for (const s of seatsInZone) {
        const st = seatStatuses[s.id] ?? 'available';
        if (st === 'available') available++;
        else if (st === 'sold') sold++;
        else if (st === 'unavailable') locked++;
        const eff = getEffectiveSeatPricing(activeShow, s, seatOverrides);
        if (eff.hasCustomPrice || eff.hasCustomTier) customCount++;
        if (eff.price < minPrice) minPrice = eff.price;
        if (eff.price > maxPrice) maxPrice = eff.price;
      }
      return {
        zoneLabel: z.label,
        section: z.section,
        groups,
        total: seatsInZone.length,
        available,
        sold,
        locked,
        customCount,
        tiers,
        minPrice: minPrice === Infinity ? 0 : minPrice,
        maxPrice,
        editableSeatIds: seatsInZone.filter((s) => (seatStatuses[s.id] ?? 'available') !== 'sold').map((s) => s.id),
      };
    });
  }, [activeShow, seatStatuses, seatOverrides]);

  const handleZoneAction = async (
    zoneLabel: string,
    editableIds: string[],
    action: 'save' | 'lock' | 'unlock' | 'reset'
  ) => {
    if (!activeShow || editableIds.length === 0) return;
    const draft = zoneDrafts[zoneLabel] ?? { tier: '', price: '', note: '' };
    if (action === 'save' && !draft.tier && !draft.price.trim()) {
      flash(`Chọn hạng mới hoặc nhập giá riêng cho Khu ${zoneLabel} trước khi lưu.`);
      return;
    }
    setSavingZone(zoneLabel);
    let payload: Parameters<typeof adminApi.updateSeatOverrides>[1];
    if (action === 'lock') {
      payload = { seatIds: editableIds, status: 'unavailable', note: draft.note || `Khóa Khu ${zoneLabel}` };
    } else if (action === 'unlock') {
      payload = { seatIds: editableIds, status: 'available', note: '' };
    } else if (action === 'reset') {
      payload = { seatIds: editableIds, clearOverrides: true };
    } else {
      payload = {
        seatIds: editableIds,
        tierOverride: draft.tier || undefined,
        priceOverride: draft.price.trim() ? Number(draft.price) : undefined,
        note: draft.note.trim() || undefined,
      };
    }
    const res = await adminApi.updateSeatOverrides(activeShow.id, payload);
    setSavingZone(null);
    if (res.ok) {
      if (action === 'save' || action === 'reset') {
        setZoneDrafts((prev) => {
          const next = { ...prev };
          delete next[zoneLabel];
          return next;
        });
      }
      flash(
        action === 'lock'
          ? `Đã khóa ${editableIds.length} ghế trống thuộc Khu ${zoneLabel}.`
          : action === 'unlock'
            ? `Đã mở bán lại Khu ${zoneLabel}.`
            : action === 'reset'
              ? `Đã khôi phục giá mặc định Khu ${zoneLabel}.`
              : `Đã cập nhật bảng giá cho ${editableIds.length} ghế Khu ${zoneLabel}.`
      );
      void loadSeatStates();
      onShowsChanged();
    } else {
      flash(`Lỗi Khu ${zoneLabel}: ${res.error}`);
    }
  };

  // Filtered 869-seat Excel rows sorted naturally (A1-01, A1-02, A1-03...)
  const filteredSeats = useMemo(() => {
    if (!activeShow) return [];
    const q = seatSearch.trim().toUpperCase();
    return ALL_SEATS.filter((s) => {
      const st = seatStatuses[s.id] ?? 'available';
      const eff = getEffectiveSeatPricing(activeShow, s, seatOverrides);
      if (seatZoneFilter !== 'ALL' && s.zoneLabel !== seatZoneFilter) return false;
      if (seatTierFilter !== 'ALL' && eff.tier !== seatTierFilter) return false;
      if (seatStatusFilter === 'custom') {
        if (!eff.hasCustomPrice && !eff.hasCustomTier) return false;
      } else if (seatStatusFilter !== 'ALL' && st !== seatStatusFilter) {
        return false;
      }
      if (q && !s.id.toUpperCase().includes(q) && !s.zoneLabel.toUpperCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      if (a.groupCode !== b.groupCode) {
        return a.groupCode.localeCompare(b.groupCode, undefined, { numeric: true });
      }
      return a.seatNumber - b.seatNumber;
    });
  }, [activeShow, seatStatuses, seatOverrides, seatZoneFilter, seatTierFilter, seatStatusFilter, seatSearch]);

  const totalSeatPages = Math.max(1, Math.ceil(filteredSeats.length / seatPageSize));
  const pagedSeats = useMemo(() => {
    const safePage = Math.min(seatPage, totalSeatPages);
    const start = (safePage - 1) * seatPageSize;
    return filteredSeats.slice(start, start + seatPageSize);
  }, [filteredSeats, seatPage, seatPageSize, totalSeatPages]);

  const getSeatDraft = (seatId: string): SeatDraft => {
    if (seatDrafts[seatId]) return seatDrafts[seatId];
    const ov = seatOverrides[seatId];
    return {
      tier: (ov?.tier_override as TicketTier) || '',
      price: ov?.price_override != null ? String(ov.price_override) : '',
      note: ov?.note || '',
    };
  };

  const handleSaveSingleSeat = async (seatId: string) => {
    if (!activeShow) return;
    const d = getSeatDraft(seatId);
    setSavingSeatOp(true);
    const res = await adminApi.updateSeatOverrides(activeShow.id, {
      seatIds: [seatId],
      tierOverride: d.tier || undefined,
      priceOverride: d.price.trim() ? Number(d.price) : undefined,
      note: d.note.trim() || undefined,
    });
    setSavingSeatOp(false);
    if (res.ok) {
      setSeatDrafts((prev) => {
        const next = { ...prev };
        delete next[seatId];
        return next;
      });
      flash(`Đã lưu cấu hình ghế ${seatId}.`);
      void loadSeatStates();
      onShowsChanged();
    } else {
      flash(`Lỗi ghế ${seatId}: ${res.error}`);
    }
  };

  const handleSeatBulkAction = async (
    ids: string[],
    action: 'lock' | 'unlock' | 'price' | 'reset'
  ) => {
    if (!activeShow || ids.length === 0) return;
    setSavingSeatOp(true);
    let payload: Parameters<typeof adminApi.updateSeatOverrides>[1];
    if (action === 'lock') {
      payload = { seatIds: ids, status: 'unavailable', note: bulkNote || 'Admin khóa ghế' };
    } else if (action === 'unlock') {
      payload = { seatIds: ids, status: 'available', note: '' };
    } else if (action === 'reset') {
      payload = { seatIds: ids, clearOverrides: true };
    } else {
      payload = {
        seatIds: ids,
        tierOverride: bulkTier || undefined,
        priceOverride: bulkPrice.trim() ? Number(bulkPrice) : undefined,
        note: bulkNote.trim() || undefined,
      };
    }
    const res = await adminApi.updateSeatOverrides(activeShow.id, payload);
    setSavingSeatOp(false);
    if (res.ok) {
      setSelectedSeatIds([]);
      setBulkTier('');
      setBulkPrice('');
      setBulkNote('');
      flash(`Đã cập nhật thành công ${ids.length} ghế.`);
      void loadSeatStates();
      onShowsChanged();
    } else {
      flash(`Lỗi cập nhật ghế: ${res.error}`);
    }
  };

  const handleExportSeatsCsv = () => {
    if (!activeShow) return;
    const headers = ['Mã ghế', 'Khu vực', 'Nhóm', 'Trạng thái', 'Hạng mặc định', 'Hạng áp dụng', 'Giá gốc hạng', 'Giá riêng', 'Giá thực bán', 'Ghi chú'];
    const rows = filteredSeats.map((s) => {
      const st = seatStatuses[s.id] ?? 'available';
      const eff = getEffectiveSeatPricing(activeShow, s, seatOverrides);
      const ov = seatOverrides[s.id];
      return [
        s.id,
        s.zoneLabel,
        s.groupCode,
        st === 'available' ? 'Còn trống' : st === 'sold' ? 'Đã bán' : st === 'reserved' ? 'Đang giữ' : 'Đang khóa',
        s.tier,
        eff.tier,
        activeShow.tierPrices[eff.tier],
        ov?.price_override ?? '',
        eff.price,
        ov?.note || '',
      ];
    });
    downloadCsv(`bang-ghe-${activeShow.id}-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    flash(`Đã xuất ${rows.length} dòng ghế của "${activeShow.artist}" ra file Excel (CSV).`);
  };

  // =========================================================================
  // SHEET 3: DATE-BASED PRICE PHASES EXCEL
  // =========================================================================
  const allPhasesRows = useMemo(() => {
    const targetShows =
      phaseShowFilter === 'ALL'
        ? shows
        : shows.filter((s) => s.id === (phaseShowFilter === 'ACTIVE' ? activeShow?.id : phaseShowFilter));
    const list: Array<{ show: ShowEvent; phase: ShowPricePhase; isActiveNow: boolean }> = [];
    for (const sh of targetShows) {
      for (const ph of sh.pricePhases ?? []) {
        list.push({
          show: sh,
          phase: ph,
          isActiveNow: sh.activePricePhase?.id === ph.id,
        });
      }
    }
    return list;
  }, [shows, phaseShowFilter, activeShow]);

  const handleAddPricePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetShowId = phaseForm.showId || activeShow?.id;
    if (!targetShowId) return;
    setSavingPhase(true);
    const res = await adminApi.createPricePhase(targetShowId, {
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

  const handleDeletePhase = async (showId: string, phase: ShowPricePhase) => {
    if (!window.confirm(`Xóa đợt giá "${phase.name}"?`)) return;
    const res = await adminApi.deletePricePhase(showId, phase.id);
    if (res.ok) {
      flash(`Đã xóa đợt giá "${phase.name}".`);
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  // Summary stats for bottom Excel status bar
  const matrixStats = useMemo(() => {
    const totalCap = filteredMatrixShows.length * 869;
    const totalSold = filteredMatrixShows.reduce((s, sh) => s + (sh.soldCount ?? 0), 0);
    const avg = (t: TicketTier) =>
      filteredMatrixShows.length === 0
        ? 0
        : Math.round(
            filteredMatrixShows.reduce((s, sh) => s + getShowEffectiveDraft(sh)[t], 0) / filteredMatrixShows.length
          );
    return {
      totalCap,
      totalSold,
      avgVVIP: avg('VVIP'),
      avgVIP: avg('VIP'),
      avgStandard: avg('Standard'),
      avgEconomy: avg('Economy'),
    };
  }, [filteredMatrixShows, rowDrafts]);

  const selectedOnPageCount = pagedSeats.filter((s) => selectedSeatIds.includes(s.id)).length;
  const allPageEditableSelected =
    pagedSeats.length > 0 &&
    pagedSeats
      .filter((s) => (seatStatuses[s.id] ?? 'available') !== 'sold')
      .every((s) => selectedSeatIds.includes(s.id));

  return (
    <div className="space-y-5">
      {/* Hidden poster file input */}
      <input
        ref={posterInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void handlePosterFileChange(e)}
      />

      {/* Top Page Title & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold text-[#0F172A]">Suất diễn &amp; Bảng giá vé</h1>
          <p className="text-[13px] text-[#475569] mt-0.5">
            Bảng tính kiểu Excel: chỉnh giá trực tiếp từng suất diễn, phân khu, từng ghế và đợt giá theo ngày.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onShowsChanged();
              if (sheet === 'seats') void loadSeatStates();
            }}
            className="apple-btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-[#334155] ${loadingSeats ? 'animate-spin' : ''}`} strokeWidth={2} />
            Làm mới
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} /> Thêm suất diễn
            </button>
          )}
        </div>
      </div>

      {/* Excel Workbook Sheet Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="apple-segmented">
          <button
            type="button"
            onClick={() => setSheet('matrix')}
            className={`apple-segment !px-2 sm:!px-3 inline-flex items-center justify-center gap-1.5 ${
              sheet === 'matrix' ? 'apple-segment-active' : ''
            }`}
          >
            <FileSpreadsheet className="hidden sm:inline-block w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Suất diễn ({shows.length})</span>
            <span className="hidden sm:inline">1. Bảng giá Suất diễn ({shows.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSheet('seats')}
            className={`apple-segment !px-2 sm:!px-3 inline-flex items-center justify-center gap-1.5 ${
              sheet === 'seats' ? 'apple-segment-active' : ''
            }`}
          >
            <Layers className="hidden sm:inline-block w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Khu &amp; Ghế</span>
            <span className="hidden sm:inline">2. Giá theo Khu &amp; 869 Ghế</span>
          </button>
          <button
            type="button"
            onClick={() => setSheet('phases')}
            className={`apple-segment !px-2 sm:!px-3 inline-flex items-center justify-center gap-1.5 ${
              sheet === 'phases' ? 'apple-segment-active' : ''
            }`}
          >
            <Calendar className="hidden sm:inline-block w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Đợt giá ({shows.reduce((sum, s) => sum + (s.pricePhases?.length ?? 0), 0)})</span>
            <span className="hidden sm:inline">
              3. Đợt giá theo ngày ({shows.reduce((sum, s) => sum + (s.pricePhases?.length ?? 0), 0)})
            </span>
          </button>
        </div>

        {sheet === 'matrix' && dirtyShows.length > 0 && isAdmin && (
          <button
            type="button"
            disabled={savingAllMatrix}
            onClick={() => void handleSaveAllDirtyShows()}
            className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {savingAllMatrix ? 'Đang lưu...' : `Lưu tất cả thay đổi (${dirtyShows.length} dòng)`}
          </button>
        )}
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* =================================================================== */}
      {/* SHEET 1: MASTER SHOW PRICING EXCEL SPREADSHEET                      */}
      {/* =================================================================== */}
      {sheet === 'matrix' && (
        <div className="apple-card overflow-hidden">
          {/* Excel Toolbar */}
          <div className="px-3.5 sm:px-4 py-3 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
                <input
                  value={matrixSearch}
                  onChange={(e) => setMatrixSearch(e.target.value)}
                  placeholder="Tìm nghệ sĩ, suất diễn, ngày..."
                  className="w-full pl-9 pr-3 py-1.5 text-[13px]"
                />
              </div>
              <select
                value={matrixStatusFilter}
                onChange={(e) => setMatrixStatusFilter(e.target.value as 'ALL' | 'open' | 'sold_out' | 'paused' | 'ended')}
                className="w-full sm:w-auto px-3 py-1.5 text-[13px]"
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="open">Đang mở bán</option>
                <option value="sold_out">Hết vé / Giữ hết chỗ</option>
                <option value="paused">Tạm dừng</option>
                <option value="ended">Đã kết thúc</option>
              </select>
              <span className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11.5px] font-medium text-[#1D4ED8]">
                Tự đóng sau giờ diễn &amp; tự bật Hết vé khi đủ 869 ghế
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportShowsMatrixCsv}
              className="apple-btn-ink w-full sm:w-auto px-3.5 py-2 sm:py-1.5 text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel (.csv)
            </button>
          </div>

          {/* Mobile Touch-First Pricing Cards (< md — ZERO awkward horizontal scrolling!) */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredMatrixShows.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                Chưa có suất diễn nào khớp bộ lọc.
              </div>
            ) : (
              filteredMatrixShows.map((sh) => {
                const draft = getShowEffectiveDraft(sh);
                const dirty = isShowRowDirty(sh);
                const saving = !!savingShowIds[sh.id];
                const sold = sh.soldCount ?? 0;
                const avail = sh.availableCount ?? Math.max(0, 869 - sold);
                const lc = getShowLifecycle(sh, avail);
                const occ = Math.round((sold / 869) * 100);
                return (
                  <div key={sh.id} className={`p-3.5 space-y-3 ${dirty ? 'bg-[#FFFBEB]' : 'bg-white'}`}>
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => isAdmin && triggerPosterUpload(sh.id)}
                        className="relative w-14 h-16 rounded-xl overflow-hidden border border-[#CBD5E1] shrink-0 bg-[#F1F5F9]"
                      >
                        <img src={assetUrl(sh.posterImage)} alt={sh.artist} className="w-full h-full object-cover" />
                        {isAdmin && (
                          <span className="absolute bottom-0 inset-x-0 bg-slate-900/65 text-white text-[9px] font-bold py-0.5 text-center">
                            Đổi ảnh
                          </span>
                        )}
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="font-bold text-[14px] text-[#0F172A] leading-snug truncate">{sh.artist}</div>
                        <div className="text-[12px] text-[#475569] truncate">{sh.dateLabel} • {sh.timeLabel}</div>
                        <div className="flex items-center gap-2 pt-0.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${lc.lightBadgeClass}`}>
                            {lc.label}
                          </span>
                          <span className="text-[11.5px] font-semibold text-[#334155] tabular-nums">
                            {sold}/869 • Còn {avail}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div className={`h-full ${avail === 0 ? 'bg-[#DC2626]' : 'bg-[#0071E3]'}`} style={{ width: `${occ}%` }} />
                        </div>
                      </div>
                    </div>

                    {/* Status + 2x2 Tier Price Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="col-span-2">
                        <label className="text-[11px] font-semibold text-[#475569] block mb-1">Trạng thái suất diễn</label>
                        <select
                          disabled={!isAdmin}
                          value={draft.status}
                          onChange={(e) =>
                            updateShowDraftField(sh, 'status', e.target.value as 'open' | 'paused' | 'ended')
                          }
                          className="w-full px-3 py-2 text-[13px]"
                        >
                          <option value="open">Đang mở bán</option>
                          <option value="paused">Tạm dừng</option>
                          <option value="ended">Đã kết thúc</option>
                        </select>
                      </div>
                      {TIERS.map((t) => (
                        <div key={t} className="space-y-1">
                          <label className="text-[11px] font-semibold text-[#334155] flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_META[t].color }} />
                            Giá {t} (đ)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            disabled={!isAdmin}
                            value={draft[t]}
                            onChange={(e) => updateShowDraftField(sh, t, Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 text-[13px] font-bold tabular-nums"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Quick Mobile Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {dirty && isAdmin && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveSingleShowRow(sh)}
                          className="apple-btn-primary flex-1 py-2 px-3 text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Lưu giá mới'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveShowId(sh.id);
                          setSheet('seats');
                        }}
                        className="apple-btn-secondary flex-1 py-2 px-3 text-[12px] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#0071E3]" /> Giá theo ghế
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(sh)}
                            className="apple-btn-secondary py-2 px-3 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicateShow(sh)}
                            className="apple-btn-secondary p-2 cursor-pointer"
                            title="Nhân bản"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Excel Grid (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="excel-table text-left">
              <thead>
                <tr>
                  <th className="w-8 text-center">#</th>
                  <th className="min-w-[165px]">Suất diễn &amp; Ngày</th>
                  <th className="w-[108px]">Trạng thái</th>
                  <th className="w-[66px] text-right">Đã bán</th>
                  {TIERS.map((t) => (
                    <th key={t} className="w-[96px] text-right">
                      <span className="inline-flex items-center justify-end gap-1">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: TIER_META[t].color }} />
                        {t}
                      </span>
                    </th>
                  ))}
                  <th className="w-[132px] text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredMatrixShows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-[#475569] font-medium">
                      Chưa có suất diễn nào khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredMatrixShows.map((sh, idx) => {
                    const draft = getShowEffectiveDraft(sh);
                    const dirty = isShowRowDirty(sh);
                    const saving = !!savingShowIds[sh.id];
                    const sold = sh.soldCount ?? 0;
                    const avail = sh.availableCount ?? Math.max(0, 869 - sold);
                    const lc = getShowLifecycle(sh, avail);
                    const occ = Math.round((sold / 869) * 100);
                    return (
                      <tr key={sh.id} className={dirty ? 'excel-row-dirty' : ''}>
                        <td className="text-center font-mono text-[12px] font-bold text-[#64748B] bg-[#F8FAFC]">
                          {idx + 1}
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => isAdmin && triggerPosterUpload(sh.id)}
                              title="Bấm để đổi ảnh poster"
                              className="relative w-9 h-11 rounded-md overflow-hidden border border-[#CBD5E1] shrink-0 group cursor-pointer bg-[#F1F5F9]"
                            >
                              <img
                                src={assetUrl(sh.posterImage)}
                                alt={sh.artist}
                                className="w-full h-full object-cover"
                              />
                              {isAdmin && (
                                <span className="absolute inset-0 bg-slate-900/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                  <ImagePlus className="w-3.5 h-3.5 text-white" />
                                </span>
                              )}
                              {uploadingPosterShowId === sh.id && (
                                <span className="absolute inset-0 bg-slate-900/75 text-white text-[9px] font-bold flex items-center justify-center">
                                  ...
                                </span>
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="font-bold text-[#0F172A] text-[12.5px] truncate max-w-[142px]" title={sh.title}>
                                {sh.artist}
                              </div>
                              <div className="text-[11px] font-medium text-[#475569] truncate max-w-[142px]">
                                {sh.dateLabel}
                              </div>
                              {sh.activePricePhase && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#ECFDF5] border border-[#86EFAC] text-[10px] font-bold text-[#047857]">
                                  Đợt: {sh.activePricePhase.name}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <select
                            disabled={!isAdmin}
                            value={draft.status}
                            onChange={(e) =>
                              updateShowDraftField(sh, 'status', e.target.value as 'open' | 'paused' | 'ended')
                            }
                            className={`excel-cell-input !text-[12px] !py-1.5 ${
                              draft.status === 'open'
                                ? '!text-[#047857]'
                                : draft.status === 'paused'
                                  ? '!text-[#B45309]'
                                  : '!text-[#475569]'
                            }`}
                          >
                            <option value="open">Mở bán</option>
                            <option value="paused">Tạm dừng</option>
                            <option value="ended">Kết thúc</option>
                          </select>
                          {(lc.effectiveStatus === 'sold_out' || lc.effectiveStatus === 'all_held') && (
                            <div className={`mt-1 inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${lc.lightBadgeClass}`}>
                              {lc.label}
                            </div>
                          )}
                        </td>
                        <td className="text-right">
                          <div className="font-bold text-[#0F172A] tabular-nums text-[12.5px]">
                            {sold}
                            <span className="text-[#64748B] font-normal">/869</span>
                          </div>
                          <div className="text-[10.5px] font-medium text-[#475569] tabular-nums">
                            Còn {avail}
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] mt-1 overflow-hidden">
                            <div
                              className={`h-full ${avail === 0 ? 'bg-[#DC2626]' : 'bg-[#0071E3]'}`}
                              style={{ width: `${occ}%` }}
                            />
                          </div>
                        </td>
                        {TIERS.map((t) => (
                          <td key={t}>
                            <input
                              type="number"
                              min={0}
                              step={10000}
                              disabled={!isAdmin}
                              value={draft[t]}
                              onChange={(e) => updateShowDraftField(sh, t, Number(e.target.value))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && dirty && isAdmin) {
                                  void handleSaveSingleShowRow(sh);
                                }
                              }}
                              className="excel-cell-input text-right"
                            />
                          </td>
                        ))}
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isAdmin && dirty && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleSaveSingleShowRow(sh)}
                                className="apple-btn-primary px-2.5 py-1.5 text-[11.5px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="Lưu dòng này"
                              >
                                <Check className="w-3.5 h-3.5" /> Lưu
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setActiveShowId(sh.id);
                                setSheet('seats');
                              }}
                              className="p-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#1E293B] hover:border-[#0071E3] hover:text-[#0071E3] cursor-pointer"
                              title="Chỉnh giá Khu / 869 ghế"
                            >
                              <Layers className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(sh)}
                                  className="p-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#0071E3] hover:text-[#0071E3] cursor-pointer"
                                  title="Sửa thông tin suất diễn"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDuplicateShow(sh)}
                                  className="p-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#0071E3] hover:text-[#0071E3] cursor-pointer"
                                  title="Nhân bản"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteShow(sh)}
                                  className="p-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#FCA5A5] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                  title="Xóa suất diễn"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Excel Bottom Summary / Formula Status Bar */}
          <div className="px-4 py-2.5 bg-[#F1F5F9] border-t border-[#CBD5E1] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#334155] font-semibold tabular-nums">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                Tổng: <strong className="text-[#0F172A]">{filteredMatrixShows.length} suất</strong>
              </span>
              <span>
                Đã bán: <strong className="text-[#0071E3]">{matrixStats.totalSold}</strong> / {matrixStats.totalCap} ghế
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3.5 text-[11.5px]">
              <span className="text-[#475569]">Giá TB:</span>
              <span>VVIP <strong className="text-[#0F172A]">{fmtVnd(matrixStats.avgVVIP)}</strong></span>
              <span>VIP <strong className="text-[#0F172A]">{fmtVnd(matrixStats.avgVIP)}</strong></span>
              <span>Standard <strong className="text-[#0F172A]">{fmtVnd(matrixStats.avgStandard)}</strong></span>
              <span>Economy <strong className="text-[#0F172A]">{fmtVnd(matrixStats.avgEconomy)}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SHEET 2: ZONE & 869-SEAT EXCEL SPREADSHEET (NO SVG MAP!)            */}
      {/* =================================================================== */}
      {sheet === 'seats' && activeShow && (
        <div className="space-y-4">
          {/* Show & Mode Toolbar */}
          <div className="apple-card p-3.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[12.5px] font-bold text-[#334155] shrink-0">Suất:</span>
                <select
                  value={activeShow.id}
                  onChange={(e) => {
                    setActiveShowId(e.target.value);
                    setSelectedSeatIds([]);
                    setZoneDrafts({});
                    setSeatDrafts({});
                    setSeatPage(1);
                  }}
                  className="flex-1 sm:flex-initial px-2.5 py-1.5 text-[13px] sm:min-w-[205px] sm:max-w-[240px] font-semibold"
                >
                  {shows.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.artist} — {sh.dateLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="apple-segmented">
                <button
                  type="button"
                  onClick={() => setSeatMode('zones')}
                  className={`apple-segment !py-1.5 sm:!py-1 !px-2.5 !text-[12px] ${seatMode === 'zones' ? 'apple-segment-active' : ''}`}
                >
                  Theo Khu ({MACRO_ZONES.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSeatMode('seats')}
                  className={`apple-segment !py-1.5 sm:!py-1 !px-2.5 !text-[12px] ${seatMode === 'seats' ? 'apple-segment-active' : ''}`}
                >
                  Từng ghế (869)
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportSeatsCsv}
              className="apple-btn-ink w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-[12.5px] sm:text-[12px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel
            </button>
          </div>

          {/* MODE A: ZONE-LEVEL EXCEL MATRIX */}
          {seatMode === 'zones' && (
            <div className="apple-card overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
                <div className="text-[14px] font-bold text-[#0F172A]">
                  Bảng giá &amp; trạng thái theo từng Khu vực — {activeShow.artist}
                </div>
                <span className="text-[12px] font-medium text-[#475569]">
                  Chỉnh giá hoặc khóa/mở nhanh cả khu trong 1 dòng, hoặc bấm <strong>Chi tiết →</strong> để sửa từng ghế
                </span>
              </div>

              {/* Mobile Zone Pricing Cards (< md) */}
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {zoneSummaries.map((z) => {
                  const draft = zoneDrafts[z.zoneLabel] ?? { tier: '', price: '', note: '' };
                  const isDirty = !!(draft.tier || draft.price.trim());
                  const busy = savingZone === z.zoneLabel;
                  return (
                    <div key={z.zoneLabel} className={`p-3.5 space-y-2.5 ${isDirty ? 'bg-[#FFFBEB]' : ''}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[14.5px] text-[#0F172A]">Khu {z.zoneLabel}</div>
                          <div className="text-[11.5px] font-medium text-[#475569]">
                            {z.total} ghế • {z.groups.slice(0, 4).join(', ')}
                            {z.groups.length > 4 ? '…' : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums">
                            {z.minPrice === z.maxPrice
                              ? fmtVnd(z.minPrice)
                              : `${Math.round(z.minPrice / 1000)}k – ${Math.round(z.maxPrice / 1000)}k`}
                          </div>
                          <div className="flex flex-wrap justify-end gap-1 mt-0.5">
                            {z.tiers.map((t) => (
                              <span
                                key={t}
                                className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                                style={{ backgroundColor: TIER_META[t].color }}
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-[11.5px] tabular-nums">
                        <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] font-bold">
                          Trống {z.available}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] font-semibold">
                          Bán {z.sold}
                        </span>
                        {z.locked > 0 && (
                          <span className="px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] font-bold">
                            Khóa {z.locked}
                          </span>
                        )}
                        {z.customCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-bold">
                            {z.customCount} giá riêng
                          </span>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={draft.tier}
                            onChange={(e) =>
                              setZoneDrafts((prev) => ({
                                ...prev,
                                [z.zoneLabel]: { ...draft, tier: e.target.value as TicketTier | '' },
                              }))
                            }
                            className="w-full px-2.5 py-2 text-[12.5px]"
                          >
                            <option value="">Hạng mặc định</option>
                            {TIERS.map((t) => (
                              <option key={t} value={t}>
                                {t} ({Math.round(activeShow.tierPrices[t] / 1000)}k)
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={draft.price}
                            onChange={(e) =>
                              setZoneDrafts((prev) => ({
                                ...prev,
                                [z.zoneLabel]: { ...draft, price: e.target.value },
                              }))
                            }
                            placeholder="Giá riêng (đ)..."
                            className="w-full px-2.5 py-2 text-[12.5px] text-right tabular-nums"
                          />
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              disabled={busy || !isDirty}
                              onClick={() => void handleZoneAction(z.zoneLabel, z.editableSeatIds, 'save')}
                              className="apple-btn-primary flex-1 min-h-[38px] px-3 py-1.5 text-[12.5px] disabled:opacity-35 cursor-pointer"
                            >
                              Lưu khu
                            </button>
                            <button
                              type="button"
                              disabled={busy || z.editableSeatIds.length === 0}
                              onClick={() =>
                                void handleZoneAction(
                                  z.zoneLabel,
                                  z.editableSeatIds,
                                  z.locked >= z.editableSeatIds.length ? 'unlock' : 'lock'
                                )
                              }
                              className={`min-h-[38px] px-3 py-1.5 rounded-[10px] border text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                z.locked > 0
                                  ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                  : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                              }`}
                            >
                              {z.locked >= z.editableSeatIds.length ? (
                                <>
                                  <Unlock className="w-3.5 h-3.5" /> Mở
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3.5 h-3.5" /> Khóa
                                </>
                              )}
                            </button>
                            {z.customCount > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleZoneAction(z.zoneLabel, z.editableSeatIds, 'reset')}
                                className="apple-btn-secondary min-h-[38px] px-2.5 py-1.5 cursor-pointer"
                                title="Reset giá mặc định"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSeatZoneFilter(z.zoneLabel);
                            setSeatPage(1);
                            setSeatMode('seats');
                          }}
                          className="apple-btn-secondary min-h-[38px] px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          Xem ghế <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="excel-table text-left">
                  <thead>
                    <tr>
                      <th className="w-10 text-center">#</th>
                      <th className="min-w-[140px]">Khu vực</th>
                      <th className="w-[155px]">Trống / Bán / Khóa</th>
                      <th className="w-[125px]">Hạng &amp; Giá hiện tại</th>
                      <th className="w-[125px]">Đổi hạng cả khu</th>
                      <th className="w-[130px] text-right">Giá riêng cả khu (đ)</th>
                      <th className="w-[205px] text-right">Thao tác nhanh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {zoneSummaries.map((z, idx) => {
                      const draft = zoneDrafts[z.zoneLabel] ?? { tier: '', price: '', note: '' };
                      const isDirty = !!(draft.tier || draft.price.trim());
                      const busy = savingZone === z.zoneLabel;
                      return (
                        <tr key={z.zoneLabel} className={isDirty ? 'excel-row-dirty' : ''}>
                          <td className="text-center font-mono text-[12px] font-bold text-[#64748B] bg-[#F8FAFC]">
                            {idx + 1}
                          </td>
                          <td>
                            <div className="font-bold text-[#0F172A] text-[13.5px]">Khu {z.zoneLabel}</div>
                            <div className="text-[11.5px] font-medium text-[#475569]">
                              {z.total} ghế • Nhóm {z.groups.slice(0, 4).join(', ')}
                              {z.groups.length > 4 ? '…' : ''}
                            </div>
                          </td>
                          <td className="tabular-nums text-[12px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] font-bold">
                                Trống {z.available}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] font-semibold">
                                Bán {z.sold}
                              </span>
                              {z.locked > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] font-bold">
                                  Khóa {z.locked}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1 mb-1">
                              {z.tiers.map((t) => (
                                <span
                                  key={t}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                                  style={{ backgroundColor: TIER_META[t].color }}
                                >
                                  {t}
                                </span>
                              ))}
                              {z.customCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[10px] font-bold">
                                  {z.customCount} giá riêng
                                </span>
                              )}
                            </div>
                            <div className="text-[12px] font-bold text-[#0F172A] tabular-nums">
                              {z.minPrice === z.maxPrice
                                ? fmtVnd(z.minPrice)
                                : `${Math.round(z.minPrice / 1000)}k – ${Math.round(z.maxPrice / 1000)}k`}
                            </div>
                          </td>
                          <td>
                            <select
                              disabled={!isAdmin}
                              value={draft.tier}
                              onChange={(e) =>
                                setZoneDrafts((prev) => ({
                                  ...prev,
                                  [z.zoneLabel]: { ...draft, tier: e.target.value as TicketTier | '' },
                                }))
                              }
                              className="excel-cell-input !text-[12px]"
                            >
                              <option value="">Mặc định</option>
                              {TIERS.map((t) => (
                                <option key={t} value={t}>
                                  {t} ({Math.round(activeShow.tierPrices[t] / 1000)}k)
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              type="number"
                              min={0}
                              step={10000}
                              disabled={!isAdmin}
                              value={draft.price}
                              onChange={(e) =>
                                setZoneDrafts((prev) => ({
                                  ...prev,
                                  [z.zoneLabel]: { ...draft, price: e.target.value },
                                }))
                              }
                              placeholder="VD: 550000"
                              className="excel-cell-input text-right"
                            />
                          </td>
                          <td className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy || !isDirty}
                                    onClick={() => void handleZoneAction(z.zoneLabel, z.editableSeatIds, 'save')}
                                    className="apple-btn-primary px-2.5 py-1.5 text-[11.5px] disabled:opacity-35 cursor-pointer whitespace-nowrap"
                                    title="Áp dụng cho cả khu"
                                  >
                                    Lưu
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || z.editableSeatIds.length === 0}
                                    onClick={() =>
                                      void handleZoneAction(
                                        z.zoneLabel,
                                        z.editableSeatIds,
                                        z.locked >= z.editableSeatIds.length ? 'unlock' : 'lock'
                                      )
                                    }
                                    className={`p-1.5 rounded-md border cursor-pointer ${
                                      z.locked > 0
                                        ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                        : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                                    }`}
                                    title={z.locked >= z.editableSeatIds.length ? 'Mở bán cả khu' : 'Khóa ghế trống cả khu'}
                                  >
                                    {z.locked >= z.editableSeatIds.length ? (
                                      <Unlock className="w-3.5 h-3.5" />
                                    ) : (
                                      <Lock className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  {z.customCount > 0 && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleZoneAction(z.zoneLabel, z.editableSeatIds, 'reset')}
                                      className="p-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#0071E3] cursor-pointer"
                                      title="Reset giá mặc định cả khu"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSeatZoneFilter(z.zoneLabel);
                                  setSeatPage(1);
                                  setSeatMode('seats');
                                }}
                                className="apple-btn-secondary px-2 py-1.5 text-[11.5px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                Ghế <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODE B: SEAT-BY-SEAT FULL EXCEL SPREADSHEET (869 ROWS) */}
          {seatMode === 'seats' && (
            <div className="apple-card overflow-hidden">
              {/* Filter Bar */}
              <div className="p-3.5 sm:px-4 sm:py-3 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative w-full sm:w-48">
                    <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
                    <input
                      value={seatSearch}
                      onChange={(e) => {
                        setSeatSearch(e.target.value);
                        setSeatPage(1);
                      }}
                      placeholder="Tìm mã ghế (VD: A1-05)..."
                      className="pl-9 pr-3 py-1.5 w-full text-[13px]"
                    />
                  </div>
                  <select
                    value={seatZoneFilter}
                    onChange={(e) => {
                      setSeatZoneFilter(e.target.value);
                      setSeatPage(1);
                    }}
                    className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
                  >
                    <option value="ALL">Tất cả khu (869)</option>
                    {MACRO_ZONES.map((z) => (
                      <option key={z.label} value={z.label}>
                        Khu {z.label} ({z.count})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 sm:contents gap-2">
                    <select
                      value={seatTierFilter}
                      onChange={(e) => {
                        setSeatTierFilter(e.target.value as TicketTier | 'ALL');
                        setSeatPage(1);
                      }}
                      className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
                    >
                      <option value="ALL">Mọi hạng</option>
                      {TIERS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select
                      value={seatStatusFilter}
                      onChange={(e) => {
                        setSeatStatusFilter(e.target.value as typeof seatStatusFilter);
                        setSeatPage(1);
                      }}
                      className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
                    >
                      <option value="ALL">Mọi trạng thái</option>
                      <option value="available">Còn trống</option>
                      <option value="sold">Đã bán</option>
                      <option value="unavailable">Đang khóa</option>
                      <option value="custom">Có giá/hạng riêng</option>
                    </select>
                  </div>
                </div>

                <div className="text-[12.5px] font-semibold text-[#334155] tabular-nums">
                  Hiển thị <strong className="text-[#0F172A]">{filteredSeats.length}</strong> / 869 ghế
                </div>
              </div>

              {/* Bulk Selection Action Bar */}
              {isAdmin && selectedSeatIds.length > 0 && (
                <div className="px-4 py-2.5 bg-[#EFF6FF] border-b border-[#BFDBFE] flex flex-wrap items-center gap-2 text-[12.5px]">
                  <span className="font-bold text-[#1D4ED8] whitespace-nowrap">
                    Đã chọn {selectedSeatIds.length} ghế:
                  </span>
                  <select
                    value={bulkTier}
                    onChange={(e) => setBulkTier(e.target.value as TicketTier | '')}
                    className="px-2.5 py-1 text-[12.5px]"
                  >
                    <option value="">Đổi hạng...</option>
                    {TIERS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={bulkPrice}
                    onChange={(e) => setBulkPrice(e.target.value)}
                    placeholder="Giá riêng (đ)"
                    className="w-32 px-2.5 py-1 text-[12.5px] tabular-nums"
                  />
                  <input
                    value={bulkNote}
                    onChange={(e) => setBulkNote(e.target.value)}
                    placeholder="Ghi chú..."
                    className="w-36 px-2.5 py-1 text-[12.5px]"
                  />
                  <button
                    type="button"
                    disabled={savingSeatOp || (!bulkTier && !bulkPrice.trim())}
                    onClick={() => void handleSeatBulkAction(selectedSeatIds, 'price')}
                    className="apple-btn-primary px-3 py-1 text-[12px] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Áp dụng
                  </button>
                  <button
                    type="button"
                    disabled={savingSeatOp}
                    onClick={() => void handleSeatBulkAction(selectedSeatIds, 'lock')}
                    className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Khóa ghế
                  </button>
                  <button
                    type="button"
                    disabled={savingSeatOp}
                    onClick={() => void handleSeatBulkAction(selectedSeatIds, 'unlock')}
                    className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Mở bán
                  </button>
                  <button
                    type="button"
                    disabled={savingSeatOp}
                    onClick={() => void handleSeatBulkAction(selectedSeatIds, 'reset')}
                    className="apple-btn-secondary px-2.5 py-1 text-[12px] cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSeatIds([])}
                    className="ml-auto text-[#475569] hover:text-[#0F172A] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Bỏ chọn
                  </button>
                </div>
              )}

              {/* Mobile 869-Seat Cards (< md) */}
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {pagedSeats.length === 0 ? (
                  <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                    Không tìm thấy ghế nào khớp bộ lọc.
                  </div>
                ) : (
                  pagedSeats.map((seat) => {
                    const st = seatStatuses[seat.id] ?? 'available';
                    const isSold = st === 'sold';
                    const eff = getEffectiveSeatPricing(activeShow, seat, seatOverrides);
                    const draft = getSeatDraft(seat.id);
                    const hasDraft = !!seatDrafts[seat.id];
                    const checked = selectedSeatIds.includes(seat.id);
                    return (
                      <div key={seat.id} className={`p-3.5 space-y-2.5 ${hasDraft ? 'bg-[#FFFBEB]' : ''}`}>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isSold}
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedSeatIds((p) => [...p, seat.id]);
                                else setSelectedSeatIds((p) => p.filter((x) => x !== seat.id));
                              }}
                              className="w-4 h-4"
                            />
                            <span className="font-mono font-bold text-[14.5px] text-[#0F172A]">{seat.id}</span>
                            <span className="text-[12px] font-medium text-[#475569]">Khu {seat.zoneLabel}</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                st === 'available'
                                  ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                  : st === 'sold'
                                    ? 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                                    : st === 'reserved'
                                      ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                      : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                              }`}
                            >
                              {st === 'available' ? 'Trống' : st === 'sold' ? 'Đã bán' : st === 'reserved' ? 'Đang giữ' : 'Khóa'}
                            </span>
                            <span className="font-bold text-[13.5px] text-[#0F172A] tabular-nums">{fmtVnd(eff.price)}</span>
                          </div>
                        </div>

                        {isAdmin && !isSold && (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={draft.tier}
                                onChange={(e) =>
                                  setSeatDrafts((p) => ({
                                    ...p,
                                    [seat.id]: { ...draft, tier: e.target.value as TicketTier | '' },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-[12.5px]"
                              >
                                <option value="">Gốc ({seat.tier})</option>
                                {TIERS.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                min={0}
                                step={10000}
                                value={draft.price}
                                onChange={(e) =>
                                  setSeatDrafts((p) => ({
                                    ...p,
                                    [seat.id]: { ...draft, price: e.target.value },
                                  }))
                                }
                                placeholder={`Giá (${activeShow.tierPrices[eff.tier]})`}
                                className="w-full px-2.5 py-1.5 text-[12.5px] text-right tabular-nums"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              {hasDraft && (
                                <button
                                  type="button"
                                  disabled={savingSeatOp}
                                  onClick={() => void handleSaveSingleSeat(seat.id)}
                                  className="apple-btn-primary flex-1 min-h-[38px] px-3 py-1.5 text-[12.5px] cursor-pointer"
                                >
                                  Lưu ghế
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={savingSeatOp}
                                onClick={() =>
                                  void handleSeatBulkAction([seat.id], st === 'unavailable' ? 'unlock' : 'lock')
                                }
                                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-[10px] border text-[12px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                                  st === 'unavailable'
                                    ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                    : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                                }`}
                              >
                                {st === 'unavailable' ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" /> Mở bán lại
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5" /> Khóa ghế
                                  </>
                                )}
                              </button>
                              {(eff.hasCustomPrice || eff.hasCustomTier) && (
                                <button
                                  type="button"
                                  disabled={savingSeatOp}
                                  onClick={() => void handleSeatBulkAction([seat.id], 'reset')}
                                  className="apple-btn-secondary min-h-[38px] px-3 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* 869-Seat Excel Grid (Desktop md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="excel-table text-left">
                  <thead>
                    <tr>
                      <th className="w-9 text-center">
                        <input
                          type="checkbox"
                          checked={allPageEditableSelected}
                          onChange={(e) => {
                            const editableOnPage = pagedSeats
                              .filter((s) => (seatStatuses[s.id] ?? 'available') !== 'sold')
                              .map((s) => s.id);
                            if (e.target.checked) {
                              setSelectedSeatIds((prev) => Array.from(new Set([...prev, ...editableOnPage])));
                            } else {
                              const rem = new Set(editableOnPage);
                              setSelectedSeatIds((prev) => prev.filter((id) => !rem.has(id)));
                            }
                          }}
                          title="Chọn tất cả ghế trống trên trang này"
                        />
                      </th>
                      <th className="w-[82px]">Mã ghế</th>
                      <th className="w-[100px]">Khu vực</th>
                      <th className="w-[98px]">Trạng thái</th>
                      <th className="w-[125px]">Hạng áp dụng</th>
                      <th className="w-[115px] text-right">Giá riêng (đ)</th>
                      <th className="w-[105px] text-right">Giá thực bán</th>
                      <th className="min-w-[120px]">Ghi chú</th>
                      <th className="w-[110px] text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedSeats.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-10 text-center text-[#475569] font-medium">
                          Không tìm thấy ghế nào khớp bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      pagedSeats.map((seat) => {
                        const st = seatStatuses[seat.id] ?? 'available';
                        const isSold = st === 'sold';
                        const eff = getEffectiveSeatPricing(activeShow, seat, seatOverrides);
                        const draft = getSeatDraft(seat.id);
                        const hasDraft = !!seatDrafts[seat.id];
                        const checked = selectedSeatIds.includes(seat.id);
                        return (
                          <tr key={seat.id} className={hasDraft ? 'excel-row-dirty' : ''}>
                            <td className="text-center bg-[#F8FAFC]">
                              <input
                                type="checkbox"
                                disabled={isSold}
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) setSelectedSeatIds((p) => [...p, seat.id]);
                                  else setSelectedSeatIds((p) => p.filter((x) => x !== seat.id));
                                }}
                              />
                            </td>
                            <td className="font-mono font-bold text-[#0F172A] whitespace-nowrap">{seat.id}</td>
                            <td className="text-[12px] font-medium text-[#334155] whitespace-nowrap">
                              Khu {seat.zoneLabel}
                            </td>
                            <td className="whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                  st === 'available'
                                    ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                    : st === 'sold'
                                      ? 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                                      : st === 'reserved'
                                        ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                        : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                                }`}
                              >
                                {st === 'available'
                                  ? 'Trống'
                                  : st === 'sold'
                                    ? 'Đã bán'
                                    : st === 'reserved'
                                      ? 'Đang giữ'
                                      : 'Khóa'}
                              </span>
                            </td>
                            <td>
                              <select
                                disabled={!isAdmin || isSold}
                                value={draft.tier}
                                onChange={(e) =>
                                  setSeatDrafts((p) => ({
                                    ...p,
                                    [seat.id]: { ...draft, tier: e.target.value as TicketTier | '' },
                                  }))
                                }
                                className="excel-cell-input !text-[12px]"
                              >
                                <option value="">Gốc ({seat.tier})</option>
                                {TIERS.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <input
                                type="number"
                                min={0}
                                step={10000}
                                disabled={!isAdmin || isSold}
                                value={draft.price}
                                onChange={(e) =>
                                  setSeatDrafts((p) => ({
                                    ...p,
                                    [seat.id]: { ...draft, price: e.target.value },
                                  }))
                                }
                                placeholder={String(activeShow.tierPrices[eff.tier])}
                                className="excel-cell-input text-right"
                              />
                            </td>
                            <td className="text-right font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                              {fmtVnd(eff.price)}
                              {eff.hasCustomPrice && (
                                <div className="text-[10px] font-bold text-[#0071E3]">Giá riêng</div>
                              )}
                            </td>
                            <td>
                              <input
                                disabled={!isAdmin || isSold}
                                value={draft.note}
                                onChange={(e) =>
                                  setSeatDrafts((p) => ({
                                    ...p,
                                    [seat.id]: { ...draft, note: e.target.value },
                                  }))
                                }
                                placeholder="Ghi chú..."
                                className="excel-cell-input !font-normal"
                              />
                            </td>
                            <td className="text-right whitespace-nowrap">
                              {isAdmin && !isSold && (
                                <div className="inline-flex items-center gap-1">
                                  {hasDraft && (
                                    <button
                                      type="button"
                                      disabled={savingSeatOp}
                                      onClick={() => void handleSaveSingleSeat(seat.id)}
                                      className="apple-btn-primary px-2 py-1 text-[11px] cursor-pointer"
                                    >
                                      Lưu
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={savingSeatOp}
                                    onClick={() =>
                                      void handleSeatBulkAction([seat.id], st === 'unavailable' ? 'unlock' : 'lock')
                                    }
                                    className={`p-1.5 rounded-md border cursor-pointer ${
                                      st === 'unavailable'
                                        ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                        : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                                    }`}
                                    title={st === 'unavailable' ? 'Mở bán lại' : 'Khóa ghế'}
                                  >
                                    {st === 'unavailable' ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                  </button>
                                  {(eff.hasCustomPrice || eff.hasCustomTier) && (
                                    <button
                                      type="button"
                                      disabled={savingSeatOp}
                                      onClick={() => void handleSeatBulkAction([seat.id], 'reset')}
                                      className="p-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#0071E3] cursor-pointer"
                                      title="Khôi phục mặc định"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <div className="flex items-center gap-3 text-[#475569] font-medium tabular-nums">
                  <span>
                    Trang <strong className="text-[#0F172A]">{Math.min(seatPage, totalSeatPages)}</strong> / {totalSeatPages}
                    {selectedOnPageCount > 0 ? ` • Đang chọn ${selectedSeatIds.length} ghế` : ''}
                  </span>
                  <select
                    value={seatPageSize}
                    onChange={(e) => {
                      setSeatPageSize(Number(e.target.value));
                      setSeatPage(1);
                    }}
                    className="px-2 py-1 text-[12px]"
                  >
                    <option value={50}>50 dòng / trang</option>
                    <option value={100}>100 dòng / trang</option>
                    <option value={200}>200 dòng / trang</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={seatPage <= 1}
                    onClick={() => setSeatPage((p) => Math.max(1, p - 1))}
                    className="apple-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Trước
                  </button>
                  <button
                    type="button"
                    disabled={seatPage >= totalSeatPages}
                    onClick={() => setSeatPage((p) => Math.min(totalSeatPages, p + 1))}
                    className="apple-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    Sau <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SHEET 3: DATE-BASED PRICE PHASES EXCEL SHEET                        */}
      {/* =================================================================== */}
      {sheet === 'phases' && (
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={handleAddPricePhase} className="apple-card p-4 space-y-3">
              <div className="text-[14px] font-bold text-[#0F172A]">Thêm nhanh đợt giá theo ngày (Early Bird / Cao điểm)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                <div className="lg:col-span-4 space-y-1">
                  <label className="text-[11.5px] font-semibold text-[#334155] block">Suất diễn *</label>
                  <select
                    required
                    value={phaseForm.showId || activeShow?.id || ''}
                    onChange={(e) => setPhaseForm((f) => ({ ...f, showId: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-[13px]"
                  >
                    {shows.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.artist} ({s.dateLabel})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-4 space-y-1">
                  <label className="text-[11.5px] font-semibold text-[#334155] block">Tên đợt giá *</label>
                  <input
                    required
                    value={phaseForm.name}
                    onChange={(e) => setPhaseForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="VD: Early Bird mở bán sớm"
                    className="w-full px-2.5 py-1.5 text-[13px]"
                  />
                </div>
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[11.5px] font-semibold text-[#334155] block">Từ ngày *</label>
                  <input
                    required
                    type="date"
                    value={phaseForm.validFrom}
                    onChange={(e) => setPhaseForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-[12.5px]"
                  />
                </div>
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[11.5px] font-semibold text-[#334155] block">Đến hết ngày *</label>
                  <input
                    required
                    type="date"
                    value={phaseForm.validTo}
                    onChange={(e) => setPhaseForm((f) => ({ ...f, validTo: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-[12.5px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {(
                  [
                    ['VVIP', 'priceVvip'],
                    ['VIP', 'priceVip'],
                    ['Standard', 'priceStandard'],
                    ['Economy', 'priceEconomy'],
                  ] as const
                ).map(([t, key]) => (
                  <div
                    key={key}
                    className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 p-2.5 sm:p-2 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1]"
                  >
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: TIER_META[t].color }} />
                      <span className="text-[12px] font-bold text-[#334155]">{t}</span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={phaseForm[key]}
                      onChange={(e) => setPhaseForm((f) => ({ ...f, [key]: Number(e.target.value) }))}
                      className="excel-cell-input text-right !py-1.5 sm:!py-1"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingPhase}
                  className="apple-btn-primary w-full sm:w-auto min-h-[42px] sm:min-h-0 px-5 py-2 text-[13px] cursor-pointer whitespace-nowrap"
                >
                  {savingPhase ? 'Đang lưu...' : '+ Thêm đợt giá'}
                </button>
              </div>
            </form>
          )}

          <div className="apple-card overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
              <div className="text-[14px] font-bold text-[#0F172A]">Danh sách đợt giá theo ngày</div>
              <select
                value={phaseShowFilter}
                onChange={(e) => setPhaseShowFilter(e.target.value)}
                className="px-3 py-1.5 text-[13px]"
              >
                <option value="ALL">Tất cả suất diễn</option>
                {shows.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.artist} ({s.dateLabel})
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Price Phases Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {allPhasesRows.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                  Chưa có đợt giá theo ngày nào. Hệ thống đang áp dụng bảng giá gốc 4 hạng.
                </div>
              ) : (
                allPhasesRows.map(({ show, phase, isActiveNow }) => (
                  <div key={`${show.id}-${phase.id}`} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[14px] text-[#0F172A] truncate">{phase.name}</div>
                        <div className="text-[12px] font-semibold text-[#0071E3] truncate">{show.artist}</div>
                        <div className="text-[11.5px] font-mono text-[#475569] mt-0.5">
                          {phase.validFrom} → {phase.validTo}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            isActiveNow
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                              : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]'
                          }`}
                        >
                          {isActiveNow ? 'Đang chạy' : 'Lên lịch'}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => void handleDeletePhase(show.id, phase)}
                            className="p-1.5 rounded-lg text-[#DC2626] bg-[#FEF2F2] border border-[#FCA5A5] cursor-pointer"
                            aria-label="Xóa đợt giá"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-[12px] tabular-nums">
                      {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
                        <div key={t} className="flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1 text-[#475569] font-semibold">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: TIER_META[t].color }} />
                            {t}
                          </span>
                          <strong className="text-[#0F172A]">{fmtVnd(phase.tierPrices[t])}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="excel-table text-left">
                <thead>
                  <tr>
                    <th className="w-10 text-center">#</th>
                    <th>Suất diễn</th>
                    <th>Tên đợt giá</th>
                    <th>Khung ngày hiệu lực</th>
                    <th className="text-right">VVIP</th>
                    <th className="text-right">VIP</th>
                    <th className="text-right">Standard</th>
                    <th className="text-right">Economy</th>
                    <th className="text-center">Trạng thái</th>
                    {isAdmin && <th className="text-right">Xóa</th>}
                  </tr>
                </thead>
                <tbody>
                  {allPhasesRows.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 10 : 9} className="p-10 text-center text-[#475569] font-medium">
                        Chưa có đợt giá theo ngày nào. Hệ thống đang áp dụng bảng giá gốc 4 hạng.
                      </td>
                    </tr>
                  ) : (
                    allPhasesRows.map(({ show, phase, isActiveNow }, idx) => (
                      <tr key={`${show.id}-${phase.id}`}>
                        <td className="text-center font-mono text-[12px] font-bold text-[#64748B] bg-[#F8FAFC]">
                          {idx + 1}
                        </td>
                        <td className="font-bold text-[#0F172A] whitespace-nowrap">{show.artist}</td>
                        <td className="font-semibold text-[#0F172A]">{phase.name}</td>
                        <td className="font-mono text-[12px] text-[#334155] whitespace-nowrap">
                          {phase.validFrom} → {phase.validTo}
                        </td>
                        <td className="text-right font-bold tabular-nums">{fmtVnd(phase.tierPrices.VVIP)}</td>
                        <td className="text-right font-bold tabular-nums">{fmtVnd(phase.tierPrices.VIP)}</td>
                        <td className="text-right font-bold tabular-nums">{fmtVnd(phase.tierPrices.Standard)}</td>
                        <td className="text-right font-bold tabular-nums">{fmtVnd(phase.tierPrices.Economy)}</td>
                        <td className="text-center whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                              isActiveNow
                                ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]'
                            }`}
                          >
                            {isActiveNow ? 'Đang chạy' : 'Đã lên lịch'}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeletePhase(show.id, phase)}
                              className="p-1.5 rounded-md text-[#475569] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* CREATE / EDIT SHOW MODAL — Full-Size iOS Bottom Sheet on Mobile     */}
      {/* =================================================================== */}
      {showModalOpen && (
        <AdminModalPortal onClose={() => setShowModalOpen(false)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setShowModalOpen(false)}
            />
            <form
              onSubmit={handleSaveShowModal}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-2xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16.5px] font-bold text-[#0F172A]">
                  {editingShowId ? 'Chỉnh sửa suất diễn' : 'Thêm suất diễn mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-4 text-[13px]">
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

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">
                    Ảnh Poster suất diễn (Tải từ máy tính hoặc chọn mẫu)
                  </label>
                  {pendingPosterDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingPosterDataUrl(null);
                        setPendingPosterFileName(null);
                        setModalPosterError(null);
                      }}
                      className="text-[11.5px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Bỏ ảnh vừa chọn
                    </button>
                  )}
                </div>

                {/* Live Poster Preview + Drag & Drop Upload Box */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setModalPosterDragOver(true);
                  }}
                  onDragLeave={() => setModalPosterDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setModalPosterDragOver(false);
                    processModalPosterFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-xl border-2 border-dashed p-3 transition flex flex-col sm:flex-row items-center gap-3.5 ${
                    modalPosterDragOver
                      ? 'border-[#0071E3] bg-[#EFF6FF]'
                      : pendingPosterDataUrl
                        ? 'border-[#10B981] bg-[#ECFDF5]/60'
                        : 'border-[#CBD5E1] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="w-full sm:w-44 aspect-[16/9] rounded-lg overflow-hidden border border-[#CBD5E1] bg-slate-900 shrink-0">
                    <img
                      src={pendingPosterDataUrl || assetUrl(showForm.posterUrl)}
                      alt="Xem trước poster suất diễn"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                    <div className="text-[12.5px] font-semibold text-[#0F172A] truncate">
                      {pendingPosterFileName
                        ? `Ảnh đã chọn: ${pendingPosterFileName}`
                        : 'Tải ảnh poster riêng của đêm nhạc'}
                    </div>
                    <div className="text-[11.5px] text-[#475569]">
                      Kéo thả ảnh vào đây hoặc bấm nút bên dưới • Định dạng PNG, JPG, WebP (tối đa 3MB, tỷ lệ ngang 16:9 đẹp nhất).
                    </div>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                      <input
                        ref={modalPosterInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          processModalPosterFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => modalPosterInputRef.current?.click()}
                        className="apple-btn-primary px-3.5 py-1.5 text-[12px] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        {pendingPosterDataUrl ? 'Chọn ảnh khác' : 'Tải ảnh poster lên'}
                      </button>
                    </div>
                    {modalPosterError && (
                      <div className="text-[11.5px] font-semibold text-[#DC2626]">{modalPosterError}</div>
                    )}
                  </div>
                </div>

                {/* Preset Quick-Pick Strip */}
                <div className="space-y-1">
                  <div className="text-[11.5px] font-semibold text-[#64748B]">Hoặc chọn nhanh poster mẫu có sẵn:</div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {POSTER_PRESETS.map((p) => {
                      const activePreset = !pendingPosterDataUrl && showForm.posterUrl === p.url;
                      return (
                        <button
                          key={p.url}
                          type="button"
                          onClick={() => {
                            setPendingPosterDataUrl(null);
                            setPendingPosterFileName(null);
                            setModalPosterError(null);
                            setShowForm((f) => ({ ...f, posterUrl: p.url }));
                          }}
                          className={`p-1.5 rounded-xl border text-left transition cursor-pointer ${
                            activePreset
                              ? 'border-[#0071E3] ring-2 ring-[#0071E3] bg-[#EFF6FF]'
                              : 'border-[#CBD5E1] hover:border-[#94A3B8]'
                          }`}
                        >
                          <img src={assetUrl(p.url)} alt={p.label} className="w-full h-12 object-cover rounded-lg" />
                          <div className="text-[11px] font-semibold text-[#334155] truncate mt-1">{p.label}</div>
                        </button>
                      );
                    })}
                  </div>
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

              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModalOpen(false)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingShowModal}
                  className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer disabled:opacity-50"
                >
                  {savingShowModal
                    ? pendingPosterDataUrl
                      ? 'Đang tải poster...'
                      : 'Đang lưu...'
                    : editingShowId
                      ? 'Lưu thay đổi'
                      : 'Tạo suất diễn'}
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}
    </div>
  );
}
