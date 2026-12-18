import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  List,
  Map as MapIcon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { ALL_SEATS, MACRO_ZONES } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  formatVnd,
  SHELTER_LABELS_2D,
  TIER_DESIGN_2D,
  TIER_ORDER,
} from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import type { SeatShelterFilter, SeatStatusFilter, TicketTier } from '@/types/venue';

export interface SeatFilterAndToolsBarProps {
  variant?: 'desktop' | 'mobile';
  viewMode: 'map' | 'list';
  onChangeViewMode: (mode: 'map' | 'list') => void;
  filteredCount: number;
  totalCount: number;
}

const STATUS_OPTIONS: Array<{ id: SeatStatusFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả trạng thái' },
  { id: 'available', label: 'Còn trống' },
  { id: 'reserved', label: 'Đang giữ chỗ' },
  { id: 'sold', label: 'Đã bán' },
];

const SHELTER_OPTIONS: Array<{ id: SeatShelterFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả không gian' },
  { id: 'covered', label: 'Có mái che / Trong nhà' },
  { id: 'semi-covered', label: 'Bán mái che' },
  { id: 'open-air', label: 'Ngoài trời' },
];

/**
 * Progressive Disclosure Toolbar (Section 7):
 * - Primary visible controls: Search, Zone select, Filter popover, Single "Tìm ghế liền nhau" popover, View toggle.
 * - Secondary options (Status, Price range, Tier, Shelter, Comparison) live cleanly inside the Filter Popover.
 * - Active filters render as removable pills underneath only when applied.
 */
export function SeatFilterAndToolsBar({
  variant = 'desktop',
  viewMode,
  onChangeViewMode,
  filteredCount,
  totalCount,
}: SeatFilterAndToolsBarProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const filterTier = useVenueStore((s) => s.filterTier);
  const filterZone = useVenueStore((s) => s.filterZone);
  const filterStatus = useVenueStore((s) => s.filterStatus);
  const filterShelter = useVenueStore((s) => s.filterShelter);
  const filterMaxPrice = useVenueStore((s) => s.filterMaxPrice);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);

  const setSearchQuery = useVenueStore((s) => s.setSearchQuery);
  const setFilterTier = useVenueStore((s) => s.setFilterTier);
  const setFilterZone = useVenueStore((s) => s.setFilterZone);
  const setFilterStatus = useVenueStore((s) => s.setFilterStatus);
  const setFilterShelter = useVenueStore((s) => s.setFilterShelter);
  const setFilterMaxPrice = useVenueStore((s) => s.setFilterMaxPrice);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);
  const focusMap2D = useVenueStore((s) => s.focusMap2D);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);

  const [openPopover, setOpenPopover] = useState<'filter' | 'adjacent' | null>(null);
  const [adjacentCount, setAdjacentCount] = useState<2 | 3 | 4>(2);
  const [isFindingAdjacent, setIsFindingAdjacent] = useState(false);

  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const activeShow = useMemo(
    () => DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0],
    [selectedShowId]
  );

  // Price ceiling options derived dynamically from the selected show's real tier prices
  const priceCaps = useMemo(() => {
    const prices = [
      activeShow.tierPrices.Economy,
      activeShow.tierPrices.Standard,
      activeShow.tierPrices.VIP,
    ];
    return Array.from(new Set(prices)).sort((a, b) => a - b);
  }, [activeShow.tierPrices]);

  // Reset invalid max price filter if user switches to a show with different pricing
  useEffect(() => {
    if (filterMaxPrice !== null && filterMaxPrice < activeShow.tierPrices.Economy) {
      setFilterMaxPrice(null);
    }
  }, [activeShow.tierPrices.Economy, filterMaxPrice, setFilterMaxPrice]);

  useEffect(() => {
    if (!openPopover) return;
    const onMouseDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openPopover]);

  const secondaryFilterCount =
    (filterTier !== 'ALL' ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0) +
    (filterShelter !== 'ALL' ? 1 : 0) +
    (filterMaxPrice !== null ? 1 : 0);

  const totalActiveFilterCount =
    secondaryFilterCount + (filterZone !== 'ALL' ? 1 : 0) + (searchQuery.trim() ? 1 : 0);

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterTier('ALL');
    setFilterZone('ALL');
    setFilterStatus('ALL');
    setFilterShelter('ALL');
    setFilterMaxPrice(null);
    focusMap2D(null, null);
  };

  const handleZoneChange = (zone: string) => {
    setFilterZone(zone);
    if (viewMode === 'map') {
      focusMap2D(null, zone === 'ALL' ? null : zone);
    }
  };

  const handleRunAdjacentSearch = async () => {
    if (isFindingAdjacent) return;
    setIsFindingAdjacent(true);
    try {
      await findAdjacentSeats(adjacentCount);
      setOpenPopover(null);
    } finally {
      setIsFindingAdjacent(false);
    }
  };

  const renderActiveFilterChips = () => {
    if (totalActiveFilterCount === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {searchQuery.trim() && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="h-7 px-2.5 rounded-lg bg-[#E9F1ED] text-[#153D33] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DCE9E3] transition"
          >
            <span>Từ khóa: &ldquo;{searchQuery.trim()}&rdquo;</span>
            <X className="w-3 h-3" />
          </button>
        )}
        {filterZone !== 'ALL' && (
          <button
            type="button"
            onClick={() => handleZoneChange('ALL')}
            className="h-7 px-2.5 rounded-lg bg-[#E9F1ED] text-[#153D33] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DCE9E3] transition"
          >
            <span>Khu: {filterZone}</span>
            <X className="w-3 h-3" />
          </button>
        )}
        {filterTier !== 'ALL' && (
          <button
            type="button"
            onClick={() => setFilterTier('ALL')}
            className="h-7 px-2.5 rounded-lg bg-[#E9F1ED] text-[#153D33] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DCE9E3] transition"
          >
            <span>Hạng: {TIER_DESIGN_2D[filterTier].shortLabel}</span>
            <X className="w-3 h-3" />
          </button>
        )}
        {filterStatus !== 'ALL' && (
          <button
            type="button"
            onClick={() => setFilterStatus('ALL')}
            className="h-7 px-2.5 rounded-lg bg-[#E9F1ED] text-[#153D33] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DCE9E3] transition"
          >
            <span>
              {STATUS_OPTIONS.find((s) => s.id === filterStatus)?.label ?? filterStatus}
            </span>
            <X className="w-3 h-3" />
          </button>
        )}
        {filterShelter !== 'ALL' && (
          <button
            type="button"
            onClick={() => setFilterShelter('ALL')}
            className="h-7 px-2.5 rounded-lg bg-[#E9F1ED] text-[#153D33] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DCE9E3] transition"
          >
            <span>{SHELTER_LABELS_2D[filterShelter]}</span>
            <X className="w-3 h-3" />
          </button>
        )}
        {filterMaxPrice !== null && (
          <button
            type="button"
            onClick={() => setFilterMaxPrice(null)}
            className="h-7 px-2.5 rounded-lg bg-[#E9F1ED] text-[#153D33] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DCE9E3] transition tabular-nums"
          >
            <span>Giá ≤ {formatVnd(filterMaxPrice)}</span>
            <X className="w-3 h-3" />
          </button>
        )}

        <button
          type="button"
          onClick={handleResetFilters}
          className="h-7 px-2.5 rounded-lg text-xs font-medium text-[#5B6661] hover:text-[#171B19] inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Xóa tất cả</span>
        </button>
      </div>
    );
  };

  const renderFilterPanelContent = () => (
    <div className="space-y-4 text-[13px]">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E5E8E5]">
        <div>
          <div className="font-semibold text-[#171B19]">Bộ lọc vị trí ngồi</div>
          <div className="text-xs text-[#5B6661] tabular-nums">
            Đang hiển thị {filteredCount}/{totalCount} ghế phù hợp
          </div>
        </div>
        {totalActiveFilterCount > 0 && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-[#153D33] hover:underline cursor-pointer"
          >
            Đặt lại mặc định
          </button>
        )}
      </div>

      {/* Zone Select (inside mobile & <1280px tablet filter panel for full access) */}
      <div className={variant === 'mobile' ? 'space-y-1.5' : 'space-y-1.5 xl:hidden'}>
        <label htmlFor="filter-zone-select" className="block text-xs font-medium text-[#5B6661]">
          Khu vực khán đài
        </label>
        <select
          id="filter-zone-select"
          value={filterZone}
          onChange={(e) => handleZoneChange(e.target.value)}
          className="w-full h-11 px-3 rounded-xl mm-input text-[13px] font-medium"
        >
          <option value="ALL">Tất cả khu vực ({ALL_SEATS.length} ghế)</option>
          {MACRO_ZONES.map((z) => (
            <option key={z.label} value={z.label}>
              Khu {z.label} ({z.count} ghế)
            </option>
          ))}
        </select>
      </div>

      {/* Ticket Tier */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[#5B6661]">Hạng vé</div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterTier('ALL')}
            className={`h-9 px-3 rounded-lg text-xs font-medium border transition cursor-pointer ${
              filterTier === 'ALL'
                ? 'bg-[#153D33] border-[#153D33] text-white'
                : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
            }`}
          >
            Tất cả
          </button>
          {TIER_ORDER.map((t: TicketTier) => {
            const active = filterTier === t;
            const td = TIER_DESIGN_2D[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => setFilterTier(active ? 'ALL' : t)}
                className={`h-9 px-3 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition cursor-pointer tabular-nums ${
                  active
                    ? 'bg-[#E9F1ED] border-[#153D33] text-[#153D33] font-semibold'
                    : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: td.fill }}
                />
                <span>{td.shortLabel}</span>
                <span className="text-[#5B6661]">{formatVnd(activeShow.tierPrices[t])}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Price Budget Ceiling */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[#5B6661]">Khoảng giá</div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMaxPrice(null)}
            className={`h-9 px-3 rounded-lg text-xs font-medium border transition cursor-pointer ${
              filterMaxPrice === null
                ? 'bg-[#153D33] border-[#153D33] text-white'
                : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
            }`}
          >
            Mọi mức giá
          </button>
          {priceCaps.map((cap) => {
            const active = filterMaxPrice === cap;
            return (
              <button
                key={cap}
                type="button"
                onClick={() => setFilterMaxPrice(active ? null : cap)}
                className={`h-9 px-3 rounded-lg text-xs font-medium border transition cursor-pointer tabular-nums ${
                  active
                    ? 'bg-[#E9F1ED] border-[#153D33] text-[#153D33] font-semibold'
                    : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
                }`}
              >
                ≤ {formatVnd(cap)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Seat Status */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[#5B6661]">Trạng thái ghế</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {STATUS_OPTIONS.map((st) => {
            const active = filterStatus === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setFilterStatus(st.id)}
                className={`h-9 px-2.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[#E9F1ED] border-[#153D33] text-[#153D33] font-semibold'
                    : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shelter / Roof Coverage */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[#5B6661]">Không gian &amp; Mái che</div>
        <div className="grid grid-cols-2 gap-1.5">
          {SHELTER_OPTIONS.map((sh) => {
            const active = filterShelter === sh.id;
            return (
              <button
                key={sh.id}
                type="button"
                onClick={() => setFilterShelter(sh.id)}
                className={`h-9 px-2.5 rounded-lg text-xs font-medium border text-left transition cursor-pointer ${
                  active
                    ? 'bg-[#E9F1ED] border-[#153D33] text-[#153D33] font-semibold'
                    : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
                }`}
              >
                {sh.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Comparison & Done Actions */}
      <div className="pt-2.5 border-t border-[#E5E8E5] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setOpenPopover(null);
            openCompareModal(activeSeatId ?? undefined);
          }}
          className="h-10 px-3.5 rounded-xl btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-[#153D33]" />
          <span>So sánh góc nhìn 2 ghế</span>
        </button>

        <button
          type="button"
          onClick={() => setOpenPopover(null)}
          className="h-10 px-4 rounded-xl btn-primary text-xs font-semibold cursor-pointer"
        >
          Áp dụng
        </button>
      </div>
    </div>
  );

  const renderAdjacentPopoverContent = () => (
    <div className="space-y-3.5 text-[13px]">
      <div>
        <div className="font-semibold text-[#171B19]">Tìm ghế liền nhau</div>
        <div className="text-xs text-[#5B6661] mt-0.5 leading-relaxed">
          Chọn số lượng ghế cạnh nhau trong cùng một hàng theo khu vực hoặc hạng vé đang xem.
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {([2, 3, 4] as const).map((n) => {
          const selected = adjacentCount === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => setAdjacentCount(n)}
              className={`h-11 rounded-xl border text-[13.5px] font-semibold transition cursor-pointer tabular-nums ${
                selected
                  ? 'bg-[#E9F1ED] border-[#153D33] text-[#153D33]'
                  : 'bg-white border-[#E5E8E5] text-[#171B19] hover:bg-[#F7F7F4]'
              }`}
            >
              {n} ghế
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={isFindingAdjacent}
        onClick={() => void handleRunAdjacentSearch()}
        className="w-full h-11 rounded-xl btn-primary text-[13.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        <Users className="w-4 h-4" />
        <span>
          {isFindingAdjacent
            ? 'Đang tìm vị trí...'
            : `Tìm & giữ ${adjacentCount} ghế liền nhau`}
        </span>
      </button>
    </div>
  );

  /* ==========================================================================
     MOBILE TOOLBAR (< 1024px) — 44px Touch Targets & Progressive Disclosure
     ========================================================================== */
  if (variant === 'mobile') {
    return (
      <div
        ref={toolbarRef}
        className="relative shrink-0 px-3 py-2 bg-[#F7F7F4] border-b border-[#E5E8E5] z-20"
      >
        <div className="flex items-center gap-2">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#87918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="mobile-seat-search"
              name="seatSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm ghế..."
              aria-label="Tìm mã ghế hoặc khu vực"
              className="w-full h-11 pl-9 pr-8 rounded-xl mm-input text-[13.5px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#87918C] hover:text-[#171B19]"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter Trigger */}
          <button
            type="button"
            onClick={() => setOpenPopover(openPopover === 'filter' ? null : 'filter')}
            aria-expanded={openPopover === 'filter'}
            className={`relative h-11 px-3 rounded-xl text-[13px] font-medium flex items-center gap-1.5 shrink-0 transition ${
              openPopover === 'filter' || totalActiveFilterCount > 0
                ? 'btn-accent-outline font-semibold'
                : 'btn-secondary'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Bộ lọc</span>
            {totalActiveFilterCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#153D33] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums">
                {totalActiveFilterCount}
              </span>
            )}
          </button>

          {/* Adjacent Seats Trigger */}
          <button
            type="button"
            onClick={() => setOpenPopover(openPopover === 'adjacent' ? null : 'adjacent')}
            aria-expanded={openPopover === 'adjacent'}
            aria-label="Tìm ghế liền nhau"
            className={`h-11 px-3 rounded-xl text-[13px] font-medium flex items-center gap-1.5 shrink-0 transition ${
              openPopover === 'adjacent' ? 'btn-accent-outline font-semibold' : 'btn-secondary'
            }`}
          >
            <Users className="w-4 h-4 text-[#153D33]" />
            <span className="hidden sm:inline">Ghế liền</span>
          </button>

          {/* Map / List Switch */}
          <button
            type="button"
            onClick={() => onChangeViewMode(viewMode === 'map' ? 'list' : 'map')}
            className="h-11 w-11 rounded-xl btn-secondary flex items-center justify-center shrink-0 transition"
            aria-label={viewMode === 'map' ? 'Chuyển sang danh sách ghế' : 'Chuyển sang sơ đồ'}
          >
            {viewMode === 'map' ? (
              <List className="w-4 h-4 text-[#171B19]" />
            ) : (
              <MapIcon className="w-4 h-4 text-[#153D33]" />
            )}
          </button>
        </div>

        {renderActiveFilterChips()}

        {openPopover === 'filter' && (
          <div className="mt-2 rounded-2xl bg-white border border-[#E5E8E5] shadow-[0_14px_36px_rgba(23,27,25,0.12)] p-4 mm-popover-anim">
            {renderFilterPanelContent()}
          </div>
        )}

        {openPopover === 'adjacent' && (
          <div className="mt-2 rounded-2xl bg-white border border-[#E5E8E5] shadow-[0_14px_36px_rgba(23,27,25,0.12)] p-4 mm-popover-anim">
            {renderAdjacentPopoverContent()}
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
     DESKTOP TOOLBAR (>= 1024px) — Clean Progressive Disclosure Single Row
     ========================================================================== */
  return (
    <div ref={toolbarRef} className="relative shrink-0 z-20 space-y-1.5">
      <div className="flex items-center justify-between gap-2 flex-nowrap">
        {/* Left & Center Primary Controls — Strictly Single-Row Across 1024px..1920px */}
        <div className="flex items-center gap-1.5 xl:gap-2 flex-1 min-w-0 flex-nowrap">
          {/* 1. Search Input */}
          <div className="relative flex-1 min-w-[104px] max-w-[248px]">
            <Search className="w-4 h-4 text-[#87918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="desktop-seat-search"
              name="seatSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm ghế..."
              aria-label="Tìm mã ghế hoặc khu vực"
              className="w-full h-11 pl-9 pr-7 rounded-xl mm-input text-[13.5px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#87918C] hover:text-[#171B19] cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 2. Zone Select (Visible on xl+; accessible via Quick-Zone Bar & Filter Popover on 1024..1279px) */}
          <div className="hidden xl:block relative shrink-0">
            <select
              aria-label="Chọn khu vực ghế"
              value={filterZone}
              onChange={(e) => handleZoneChange(e.target.value)}
              className="h-11 w-[186px] pl-3 pr-7 rounded-xl mm-input text-[13.5px] font-medium cursor-pointer appearance-none tabular-nums truncate"
            >
              <option value="ALL">Tất cả khu vực ({ALL_SEATS.length})</option>
              {MACRO_ZONES.map((z) => (
                <option key={z.label} value={z.label}>
                  Khu {z.label} ({z.count})
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#5B6661] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* 3. Progressive Disclosure Filter Popover Button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'filter' ? null : 'filter')}
              aria-expanded={openPopover === 'filter'}
              className={`h-11 px-3 xl:px-3.5 rounded-xl text-[13px] xl:text-[13.5px] font-medium inline-flex items-center gap-1.5 xl:gap-2 whitespace-nowrap transition cursor-pointer ${
                openPopover === 'filter' || secondaryFilterCount > 0
                  ? 'btn-accent-outline font-semibold'
                  : 'btn-secondary'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>Bộ lọc</span>
              {secondaryFilterCount > 0 && (
                <span className="min-w-[19px] h-[19px] px-1 rounded-full bg-[#153D33] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                  {secondaryFilterCount}
                </span>
              )}
            </button>

            {openPopover === 'filter' && (
              <div
                role="dialog"
                aria-label="Bộ lọc ghế"
                className="absolute left-0 top-[calc(100%+8px)] w-[408px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-[#E5E8E5] shadow-[0_18px_44px_rgba(23,27,25,0.13)] p-4 mm-popover-anim z-30"
              >
                {renderFilterPanelContent()}
              </div>
            )}
          </div>

          {/* 4. Single "Tìm ghế liền nhau" Popover Button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'adjacent' ? null : 'adjacent')}
              aria-expanded={openPopover === 'adjacent'}
              className={`h-11 px-3 xl:px-3.5 rounded-xl text-[13px] xl:text-[13.5px] font-medium inline-flex items-center gap-1.5 xl:gap-2 whitespace-nowrap transition cursor-pointer ${
                openPopover === 'adjacent' ? 'btn-accent-outline font-semibold' : 'btn-secondary'
              }`}
            >
              <Users className="w-4 h-4 text-[#153D33] shrink-0" />
              <span className="hidden xl:inline">Tìm ghế liền nhau</span>
              <span className="xl:hidden">Ghế liền</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#5B6661] transition-transform shrink-0 ${
                  openPopover === 'adjacent' ? 'rotate-180 text-[#153D33]' : ''
                }`}
              />
            </button>

            {openPopover === 'adjacent' && (
              <div
                role="dialog"
                aria-label="Tìm ghế liền nhau"
                className="absolute left-0 top-[calc(100%+8px)] w-[308px] rounded-2xl bg-white border border-[#E5E8E5] shadow-[0_18px_44px_rgba(23,27,25,0.13)] p-4 mm-popover-anim z-30"
              >
                {renderAdjacentPopoverContent()}
              </div>
            )}
          </div>

          {/* 5. Compare Seats (Shown on 2xl; always accessible inside Filter Popover & Seat Strip) */}
          <button
            type="button"
            onClick={() => openCompareModal(activeSeatId ?? undefined)}
            title="So sánh góc nhìn 2 ghế"
            aria-label="So sánh góc nhìn 2 ghế"
            className="hidden 2xl:inline-flex h-11 px-3.5 rounded-xl btn-secondary text-[13.5px] font-medium items-center justify-center gap-2 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 text-[#153D33] shrink-0" />
            <span>So sánh ghế</span>
          </button>
        </div>

        {/* Right: Segmented Sơ đồ / Danh sách Switch */}
        <div className="flex items-center p-1 h-11 rounded-xl bg-white border border-[#E5E8E5] shrink-0">
          <button
            type="button"
            onClick={() => onChangeViewMode('map')}
            className={`h-full px-3 rounded-lg text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
              viewMode === 'map'
                ? 'bg-[#153D33] text-white font-semibold shadow-sm'
                : 'text-[#5B6661] hover:text-[#171B19]'
            }`}
          >
            <MapIcon className="w-4 h-4 shrink-0" />
            <span>Sơ đồ</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('list')}
            className={`h-full px-3 rounded-lg text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer tabular-nums ${
              viewMode === 'list'
                ? 'bg-[#153D33] text-white font-semibold shadow-sm'
                : 'text-[#5B6661] hover:text-[#171B19]'
            }`}
          >
            <List className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Danh sách ({filteredCount})</span>
            <span className="xl:hidden">DS ({filteredCount})</span>
          </button>
        </div>
      </div>

      {renderActiveFilterChips()}
    </div>
  );
}
