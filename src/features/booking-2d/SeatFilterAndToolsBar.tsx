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

const TIER_DOT_COLOR: Record<TicketTier, string> = {
  VVIP: '#C0267D',
  VIP: '#DC2626',
  Standard: '#2563EB',
  Economy: '#B45309',
};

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
      <div className="shrink-0 px-2.5 py-2 space-y-2 bg-white border-b border-slate-200">
        {/* Compact Row 1: Search + Filter Drawer Button + Quick 2 Adjacent + Map/List Toggle */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="mobile-seat-search"
              name="seatSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm ghế (A1-10, C-04)..."
              aria-label="Tìm mã ghế hoặc khu vực"
              className="w-full h-9 py-1.5 pl-8 pr-7 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`relative h-9 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1 shrink-0 transition active:scale-95 ${
              mobileFiltersOpen || activeFilterCount > 0
                ? 'btn-accent-outline'
                : 'btn-secondary'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Lọc</span>
            {activeFilterCount > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#B45309] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={findingCount !== null}
            onClick={() => void handleFindAdjacent(2)}
            className="h-9 px-2.5 rounded-lg btn-accent-outline text-[11.5px] font-semibold flex items-center gap-1 shrink-0 active:scale-95 transition disabled:opacity-50"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{findingCount === 2 ? '...' : '2 ghế liền'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode(viewMode === 'map' ? 'list' : 'map')}
            className="h-9 px-2.5 rounded-lg btn-secondary text-[11.5px] font-semibold flex items-center gap-1 shrink-0 active:scale-95 transition"
            aria-label={viewMode === 'map' ? 'Chuyển sang danh sách ghế' : 'Chuyển sang sơ đồ 2D'}
          >
            {viewMode === 'map' ? (
              <>
                <List className="w-3.5 h-3.5 text-[#0F172A]" />
                <span className="hidden sm:inline">Danh sách</span>
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5 text-[#0F172A]" />
                <span className="hidden sm:inline">Sơ đồ</span>
              </>
            )}
          </button>
        </div>

        {/* Collapsible Mobile Filter Panel */}
        {mobileFiltersOpen && (
          <div className="surface-card rounded-xl p-3 space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-slate-500 font-semibold uppercase tracking-wider">
                <span>Hạng vé</span>
                <span className="tabular-nums text-slate-700">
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
                      className={`shrink-0 min-h-[34px] px-3 py-1 rounded-full font-semibold border flex items-center gap-1.5 transition ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {t !== 'ALL' && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                          style={{ backgroundColor: TIER_DOT_COLOR[t] }}
                        />
                      )}
                      <span>{t === 'ALL' ? 'Tất cả hạng' : t}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10.5px] text-slate-500 font-semibold uppercase tracking-wider">
                Trạng thái ghế
              </div>
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
                {STATUS_OPTIONS.map((st) => {
                  const active = filterStatus === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFilterStatus(st.id)}
                      className={`min-h-[32px] py-1 px-1 rounded-lg text-[11px] font-semibold text-center transition ${
                        active
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10.5px] text-slate-500 font-semibold uppercase tracking-wider">
                Khu vực khán đài
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => handleZoneChange('ALL')}
                  className={`shrink-0 min-h-[32px] px-3 py-1 rounded-full font-semibold border transition ${
                    filterZone === 'ALL'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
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
                      className={`shrink-0 min-h-[32px] px-3 py-1 rounded-full font-medium border transition ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white font-semibold'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {z.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-1.5">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={findingCount !== null}
                    onClick={() => void handleFindAdjacent(n)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg btn-accent-outline font-semibold text-[11px] disabled:opacity-50"
                  >
                    {findingCount === n ? '...' : `${n} ghế liền`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeatId ?? undefined)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg btn-secondary font-semibold flex items-center gap-1 text-[11px]"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#B45309]" /> So sánh
                </button>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg btn-accent-outline font-semibold flex items-center gap-1 text-[11px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Desktop (>= 1024px) — Clean White Studio Command Bar (Single-row fit at 1440×900)
  return (
    <div className="shrink-0 surface-card rounded-xl px-2.5 py-2 flex flex-wrap items-center gap-1 2xl:gap-1.5">
      {/* Search */}
      <div className="relative flex-1 min-w-[110px] max-w-[140px] 2xl:max-w-[210px]">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="desktop-seat-search"
          name="seatSearch"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm ghế / khu..."
          aria-label="Tìm mã ghế hoặc khu vực"
          className="w-full h-9 py-1.5 pl-7 pr-6 rounded-lg bg-slate-50 border border-slate-300 text-[11.5px] text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white outline-none transition"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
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
        className="h-9 max-w-[132px] 2xl:max-w-[164px] py-1.5 px-1.5 2xl:px-2 rounded-lg bg-slate-50 border border-slate-300 text-[11.5px] font-medium text-slate-900 focus:border-slate-900 focus:bg-white outline-none cursor-pointer tabular-nums"
      >
        <option value="ALL">Tất cả khu ({ALL_SEATS.length} ghế)</option>
        {MACRO_ZONES.map((z) => (
          <option key={z.label} value={z.label}>
            Khu {z.label} ({z.count})
          </option>
        ))}
      </select>

      {/* Inline Status Segmented Filter */}
      <div className="hidden xl:flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
        {STATUS_OPTIONS.map((st) => {
          const active = filterStatus === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setFilterStatus(st.id)}
              className={`px-1.5 2xl:px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white text-[#0F172A] shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* Adjacent Seat Quick Finder (2 / 3 / 4) */}
      <div className="flex items-center gap-0.5 2xl:gap-1 px-1 2xl:px-1.5 py-1 rounded-lg bg-slate-50 border border-slate-200">
        <span className="text-[11px] text-slate-600 flex items-center gap-1 pr-0.5 whitespace-nowrap font-medium">
          <Users className="w-3.5 h-3.5 text-[#B45309]" />
          <span className="hidden 2xl:inline">Ghế liền:</span>
        </span>
        {[2, 3, 4].map((count) => (
          <button
            key={count}
            type="button"
            disabled={findingCount !== null}
            onClick={() => void handleFindAdjacent(count)}
            title={`Tự động tìm và chọn ${count} ghế liền nhau còn trống`}
            className="px-1.5 py-0.5 rounded-md btn-accent-outline text-[10.5px] 2xl:text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap tabular-nums"
          >
            {findingCount === count ? '...' : `${count} ghế`}
          </button>
        ))}
      </div>

      {/* Compare 2 seats */}
      <button
        type="button"
        onClick={() => openCompareModal(activeSeatId ?? undefined)}
        className="py-1.5 px-2 rounded-lg btn-secondary text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
      >
        <ArrowLeftRight className="w-3.5 h-3.5 text-[#B45309]" />
        <span>So sánh</span>
      </button>

      {/* Reset Filters */}
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={handleResetFilters}
          className="py-1.5 px-2 rounded-lg btn-accent-outline text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 tabular-nums whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Đặt lại ({activeFilterCount})</span>
        </button>
      )}

      {/* Map / List Segmented Switch */}
      <div className="ml-auto flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => onChangeViewMode('map')}
          className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
            viewMode === 'map'
              ? 'bg-[#0F172A] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>Sơ đồ 2D</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeViewMode('list')}
          className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer tabular-nums whitespace-nowrap ${
            viewMode === 'list'
              ? 'bg-[#0F172A] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <span>Danh sách ({filteredCount})</span>
        </button>
      </div>
    </div>
  );
}
