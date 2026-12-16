import { useState } from 'react';
import {
  ArrowLeftRight,
  Filter,
  List,
  Map as MapIcon,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, MACRO_ZONES } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { SeatStatusFilter, TicketTier } from '@/types/venue';

export interface SeatFilterAndToolsBarProps {
  variant?: 'desktop' | 'mobile';
  viewMode: 'map' | 'list';
  onChangeViewMode: (mode: 'map' | 'list') => void;
  filteredCount: number;
  totalCount: number;
}

const TIER_OPTIONS: Array<TicketTier | 'ALL'> = ['ALL', 'VVIP', 'VIP', 'Standard', 'Economy'];

const STATUS_OPTIONS: Array<{ id: SeatStatusFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'available', label: 'Còn trống' },
  { id: 'reserved', label: 'Đang giữ' },
  { id: 'sold', label: 'Đã bán' },
];

export function SeatFilterAndToolsBar({
  variant = 'desktop',
  viewMode,
  onChangeViewMode,
  filteredCount,
  totalCount,
}: SeatFilterAndToolsBarProps) {
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const filterTier = useVenueStore((s) => s.filterTier);
  const filterZone = useVenueStore((s) => s.filterZone);
  const filterStatus = useVenueStore((s) => s.filterStatus);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);

  const setSearchQuery = useVenueStore((s) => s.setSearchQuery);
  const setFilterTier = useVenueStore((s) => s.setFilterTier);
  const setFilterZone = useVenueStore((s) => s.setFilterZone);
  const setFilterStatus = useVenueStore((s) => s.setFilterStatus);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);
  const focusMap2D = useVenueStore((s) => s.focusMap2D);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [findingCount, setFindingCount] = useState<number | null>(null);

  const activeFilterCount =
    (filterTier !== 'ALL' ? 1 : 0) +
    (filterZone !== 'ALL' ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterTier('ALL');
    setFilterZone('ALL');
    setFilterStatus('ALL');
    focusMap2D(null, null);
  };

  const handleZoneChange = (zone: string) => {
    setFilterZone(zone);
    if (viewMode === 'map') {
      focusMap2D(null, zone === 'ALL' ? null : zone);
    }
  };

  const handleFindAdjacent = async (count: number) => {
    if (findingCount !== null) return;
    setFindingCount(count);
    try {
      await findAdjacentSeats(count);
    } finally {
      setFindingCount(null);
    }
  };

  if (variant === 'mobile') {
    return (
      <div className="shrink-0 px-2.5 pt-1.5 pb-1.5 space-y-1.5 bg-[#050912]">
        {/* Compact Row 1: Search + Filter Drawer Button + Quick 2 Adjacent + Map/List Toggle */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#E8B951]/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="mobile-seat-search"
              name="seatSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm ghế (A1-10, C-04)..."
              aria-label="Tìm mã ghế hoặc khu vực"
              className="w-full h-8.5 py-1.5 pl-8 pr-7 rounded-xl bg-[#0B1324] border border-white/12 text-xs text-[#F6F1E7] placeholder:text-white/40 focus:border-[#E8B951]/70 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`relative h-8.5 py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 shrink-0 transition active:scale-95 ${
              mobileFiltersOpen || activeFilterCount > 0
                ? 'bg-[#E8B951]/20 border-[#E8B951]/65 text-[#F9DE91]'
                : 'bg-[#0B1324] border-white/12 text-white/85'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#E8B951] text-[#141008] text-[9.5px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={findingCount !== null}
            onClick={() => void handleFindAdjacent(2)}
            className="h-8.5 py-1.5 px-2.5 rounded-xl bg-[#E8B951]/16 border border-[#E8B951]/45 text-[11px] font-bold text-[#F9DE91] flex items-center gap-1 shrink-0 active:scale-95 transition disabled:opacity-50"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{findingCount === 2 ? '...' : '2 ghế liền'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode(viewMode === 'map' ? 'list' : 'map')}
            className="h-8.5 py-1.5 px-2.5 rounded-xl bg-[#0B1324] border border-white/12 text-[11px] font-semibold text-white/90 flex items-center gap-1 shrink-0 active:scale-95 transition"
            aria-label={viewMode === 'map' ? 'Chuyển sang danh sách ghế' : 'Chuyển sang sơ đồ 2D'}
          >
            {viewMode === 'map' ? (
              <>
                <List className="w-3.5 h-3.5 text-[#E8B951]" />
                <span className="hidden sm:inline">Danh sách</span>
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5 text-[#E8B951]" />
                <span className="hidden sm:inline">Sơ đồ</span>
              </>
            )}
          </button>
        </div>

        {/* Collapsible Mobile Filter Panel */}
        {mobileFiltersOpen && (
          <div className="panel-2d rounded-2xl p-2.5 space-y-2.5 text-[11px]">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-white/55 font-semibold uppercase tracking-wider">
                <span>Hạng vé</span>
                <span>
                  Hiển thị {filteredCount}/{totalCount} ghế
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {TIER_OPTIONS.map((t) => {
                  const active = filterTier === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFilterTier(t)}
                      className={`shrink-0 px-2.5 py-1 rounded-full font-semibold border flex items-center gap-1.5 transition ${
                        active
                          ? 'bg-[#E8B951]/22 border-[#E8B951] text-[#F9DE91]'
                          : 'bg-white/[0.05] border-white/10 text-white/75'
                      }`}
                    >
                      {t !== 'ALL' && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: TIER_META[t].color }}
                        />
                      )}
                      <span>{t === 'ALL' ? 'Tất cả hạng' : t}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-white/55 font-semibold uppercase tracking-wider">
                Trạng thái ghế
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {STATUS_OPTIONS.map((st) => {
                  const active = filterStatus === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFilterStatus(st.id)}
                      className={`py-1.5 px-1 rounded-xl font-semibold border text-center transition ${
                        active
                          ? 'bg-[#E8B951]/22 border-[#E8B951] text-[#F9DE91]'
                          : 'bg-white/[0.05] border-white/10 text-white/70'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-white/55 font-semibold uppercase tracking-wider">
                Khu vực khán đài
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => handleZoneChange('ALL')}
                  className={`shrink-0 px-2.5 py-1 rounded-full font-semibold border transition ${
                    filterZone === 'ALL'
                      ? 'bg-[#E8B951] text-[#141008] border-[#F9DE91]'
                      : 'bg-white/[0.05] border-white/10 text-white/75'
                  }`}
                >
                  Tất cả khu
                </button>
                {MACRO_ZONES.map((z) => {
                  const active = filterZone === z.label;
                  return (
                    <button
                      key={z.label}
                      type="button"
                      onClick={() => handleZoneChange(active ? 'ALL' : z.label)}
                      className={`shrink-0 px-2.5 py-1 rounded-full font-medium border transition ${
                        active
                          ? 'bg-[#E8B951]/22 border-[#E8B951] text-[#F9DE91] font-semibold'
                          : 'bg-white/[0.05] border-white/10 text-white/75'
                      }`}
                    >
                      {z.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/10">
              <div className="flex items-center gap-1">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={findingCount !== null}
                    onClick={() => void handleFindAdjacent(n)}
                    className="px-2 py-1 rounded-lg bg-[#E8B951]/15 border border-[#E8B951]/35 text-[#F9DE91] font-semibold text-[10.5px] disabled:opacity-50"
                  >
                    {findingCount === n ? '...' : `${n} ghế liền`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeatId ?? undefined)}
                  className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/12 text-white/90 font-semibold flex items-center gap-1 text-[10.5px]"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[#E8B951]" /> So sánh
                </button>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/12 text-[#F9DE91] font-semibold flex items-center gap-1 text-[10.5px]"
                  >
                    <RotateCcw className="w-3 h-3" /> Đặt lại
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Desktop (>= 1024px) — Sleek Single-Row Studio Command Bar (maximizes vertical height for 2D Map!)
  return (
    <div className="shrink-0 panel-2d rounded-2xl px-3 py-2 flex flex-wrap items-center gap-2">
      {/* Search */}
      <div className="relative flex-1 min-w-[180px] max-w-[300px]">
        <Search className="w-3.5 h-3.5 text-[#E8B951]/75 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="desktop-seat-search"
          name="seatSearch"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm ghế / khu (VD: A1-10, LV-04, Khu C)..."
          aria-label="Tìm mã ghế hoặc khu vực"
          className="w-full h-8.5 py-1.5 pl-8 pr-7 rounded-xl bg-[#050A14]/90 border border-white/12 text-xs text-[#F6F1E7] placeholder:text-white/40 focus:border-[#E8B951]/75 outline-none transition"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white cursor-pointer"
            aria-label="Xóa tìm kiếm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Zone Selector */}
      <select
        aria-label="Chọn khu vực ghế"
        value={filterZone}
        onChange={(e) => handleZoneChange(e.target.value)}
        className="h-8.5 py-1.5 px-2.5 rounded-xl bg-[#050A14]/90 border border-white/12 text-xs font-medium text-[#F6F1E7] focus:border-[#E8B951]/75 outline-none cursor-pointer"
      >
        <option value="ALL">Tất cả khu ({ALL_SEATS.length} ghế)</option>
        {MACRO_ZONES.map((z) => (
          <option key={z.label} value={z.label}>
            Khu {z.label} ({z.count})
          </option>
        ))}
      </select>

      {/* Inline Status Segmented Filter */}
      <div className="hidden xl:flex items-center p-0.5 rounded-xl bg-[#050A14]/90 border border-white/10">
        {STATUS_OPTIONS.map((st) => {
          const active = filterStatus === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setFilterStatus(st.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#E8B951]/22 text-[#F9DE91] border border-[#E8B951]/55'
                  : 'text-white/65 hover:text-white border border-transparent'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* Adjacent Seat Quick Finder (2 / 3 / 4) */}
      <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#050A14]/90 border border-white/10">
        <span className="text-[11px] text-white/60 flex items-center gap-1 pr-0.5 whitespace-nowrap">
          <Users className="w-3.5 h-3.5 text-[#E8B951]" />
          <span className="hidden 2xl:inline">Ghế liền:</span>
        </span>
        {[2, 3, 4].map((count) => (
          <button
            key={count}
            type="button"
            disabled={findingCount !== null}
            onClick={() => void handleFindAdjacent(count)}
            title={`Tự động tìm và chọn ${count} ghế liền nhau còn trống`}
            className="px-2 py-0.5 rounded-lg bg-[#E8B951]/16 hover:bg-[#E8B951]/30 border border-[#E8B951]/40 text-[11px] font-bold text-[#F9DE91] transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {findingCount === count ? '...' : `${count} ghế`}
          </button>
        ))}
      </div>

      {/* Compare 2 seats */}
      <button
        type="button"
        onClick={() => openCompareModal(activeSeatId ?? undefined)}
        className="py-1.5 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/12 text-[11.5px] font-semibold text-[#F6F1E7] flex items-center gap-1.5 transition cursor-pointer shrink-0"
      >
        <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951]" />
        <span>So sánh</span>
      </button>

      {/* Reset Filters */}
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={handleResetFilters}
          className="py-1.5 px-2.5 rounded-xl bg-[#E8B951]/14 hover:bg-[#E8B951]/24 border border-[#E8B951]/45 text-[11.5px] font-semibold text-[#F9DE91] flex items-center gap-1 transition cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Đặt lại ({activeFilterCount})</span>
        </button>
      )}

      {/* Map / List Segmented Switch */}
      <div className="ml-auto flex items-center p-0.5 rounded-xl bg-[#050A14]/90 border border-white/12 shrink-0">
        <button
          type="button"
          onClick={() => onChangeViewMode('map')}
          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
            viewMode === 'map'
              ? 'bg-gradient-to-b from-[#FCE7A8] to-[#E8B951] text-[#141008] shadow-sm'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>Sơ đồ 2D</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeViewMode('list')}
          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
            viewMode === 'list'
              ? 'bg-gradient-to-b from-[#FCE7A8] to-[#E8B951] text-[#141008] shadow-sm'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <span>Danh sách ({filteredCount})</span>
        </button>
      </div>
    </div>
  );
}
