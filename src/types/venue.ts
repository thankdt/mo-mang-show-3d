export type TicketTier = 'VVIP' | 'VIP' | 'Standard' | 'Economy';

export type SeatModelType =
  | 'orange-shell'
  | 'white-ornate'
  | 'director-fold'
  | 'bench-cushion'
  | 'hammock-beanbag';

export type SeatStatus = 'available' | 'selected' | 'reserved' | 'sold' | 'unavailable';

export type SeatShelter = 'open-air' | 'covered' | 'flexible-roof' | 'open-flexible';

export type LightingMood = 'night' | 'sunset' | 'day';

export type RenderViewMode = 'realistic' | 'ticket';

export type CameraMode =
  | 'overview'
  | 'free-explore'
  | 'first-person'
  | 'seat-view'
  | 'cinematic-tour';

export type GraphicsQuality = 'ULTRA' | 'HIGH' | 'MOBILE';

export type NavSection = 'home' | 'schedule' | 'seats' | 'my-tickets' | 'about' | 'admin';

export type UserRole = 'admin' | 'agency' | 'sales' | 'ctv' | 'checkin';

export interface AdminUser {
  id: number;
  username: string;
  fullName: string;
  phone: string;
  email: string;
  role: UserRole;
  parentId: number | null;
  agencyId: number | null;
  refCode: string;
  commissionRate: number;
  active: boolean;
  createdAt: string;
  parentName?: string | null;
  paidOrders?: number;
  ticketsSold?: number;
  revenue?: number;
  directRevenue?: number;
  directCommission?: number;
  overrideCommission?: number;
  commission?: number;
  paidOut?: number;
  balanceDue?: number;
}

export interface VoucherRecord {
  id: number;
  code: string;
  label: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  minSeats: number;
  showIds: string[];
  applicableTiers: TicketTier[];
  validFrom: string | null;
  validTo: string | null;
  maxUses: number;
  usedCount: number;
  maxUsesPerPhone: number;
  affiliateUserId: number | null;
  affiliateName?: string | null;
  affiliateRefCode?: string | null;
  active: boolean;
  paidOrdersCount?: number;
  totalDiscountGiven?: number;
  totalRevenueDriven?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CommissionRuleRecord {
  id: number;
  name: string;
  targetRole: 'all' | 'agency' | 'sales' | 'ctv';
  targetUserId: number | null;
  targetUserName?: string | null;
  targetUserRef?: string | null;
  targetUserRole?: UserRole | null;
  showId: string;
  showArtist?: string | null;
  showDateLabel?: string | null;
  tier: 'ALL' | TicketTier;
  ratePercent: number;
  validFrom: string | null;
  validTo: string | null;
  priority: number;
  active: boolean;
  notes: string;
  createdAt: string;
}

export interface CommissionPayoutRecord {
  id: number;
  userId: number;
  userName: string;
  userRole: UserRole;
  userRef: string;
  showId: string;
  showArtist?: string | null;
  periodLabel: string;
  amount: number;
  method: string;
  referenceCode: string;
  notes: string;
  status: 'paid' | 'pending';
  paidByName: string;
  paidAt: string;
}

export interface ShowPricePhase {
  id: number;
  showId: string;
  name: string;
  validFrom: string;
  validTo: string;
  tierPrices: Record<TicketTier, number>;
  active: boolean;
  createdAt?: string;
}

export interface SeatOverrideRecord {
  seat_id: string;
  status: 'unavailable' | 'available';
  tier_override: TicketTier | null;
  price_override: number | null;
  note?: string;
}

export interface AdminAuditLog {
  id: number;
  actor_user_id: number | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  details_json: string;
  created_at: string;
}

export interface IssuedTicket {
  ticketId?: string;
  ticketCode: string;
  beverageCode?: string;
  orderCode: string;
  showId: string;
  seatId: string;
  zoneLabel: string;
  tier: TicketTier;
  price: number;
  admitCount?: number;
  beverageTotal?: number;
  beverageRedeemed?: number;
  beverageRemaining?: number;
  beverageRedeemedAt?: string | null;
  beverageRedeemedByName?: string | null;
  beverageStation?: string | null;
  beverageNote?: string | null;
  pdfUrl?: string;
  pngUrl?: string;
  k80Url?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  qrPayload: string;
  qrSignature: string;
  status: 'valid' | 'checked_in' | 'cancelled';
  rawStatus?: string;
  checkedInAt: string | null;
  checkedInByName: string | null;
  checkedInDevice: string | null;
  gateName: string | null;
  createdAt: string;
}

export interface BeverageScanLogRecord {
  id: number;
  ticket_code: string;
  beverage_code: string;
  order_code: string;
  show_id: string;
  seat_id: string;
  quantity: number;
  result: string;
  message: string;
  staff_name: string;
  station_name: string;
  note: string;
  scanned_at: string;
}

export interface NotificationLogRecord {
  id: number;
  order_code?: string;
  orderCode?: string;
  channel: 'gmail' | 'zalo_oa';
  recipient: string;
  status: 'sent' | 'simulated' | 'failed' | 'pending';
  provider_response?: string;
  providerResponse?: string;
  error_message?: string;
  errorMessage?: string;
  payload_preview?: string;
  payloadPreview?: string;
  created_at?: string;
  createdAt?: string;
}

export interface PayOSPaymentInfo {
  provider: 'payos';
  mode: 'live' | 'sandbox';
  allowSimulation: boolean;
  checkoutUrl: string;
  qrCode: string;
  qrImageUrl: string;
  expiresAt: number;
  bankInfo: {
    bin: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    transferContent: string;
    amount: number;
  };
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SeatRecord {
  /** Unique seat identifier e.g. "A1-10" */
  id: string;
  /** Group code e.g. "A1", "B4", "C", "D3", "E0", "E12" */
  groupCode: string;
  /** Display macro zone for filtering */
  zoneLabel: string;
  /** High-level letter section */
  section: 'A' | 'B' | 'C' | 'D' | 'E';
  /** Seat number within group (exact number printed on official floorplan 2778.png!) */
  seatNumber: number;
  /** Row index inside group */
  rowIndex: number;
  /** Physical 3D chair asset type */
  seatType: SeatModelType;
  /** Official ticket tier matching 2778.png colors */
  tier: TicketTier;
  /** World 3D coordinates (meters, calibrated to 53 real field photos) */
  position: Vec3;
  /** Chair yaw facing stage (radians) */
  yaw: number;
  /** Elevation above promenade datum (meters) */
  elevation: number;
  /** Eye-level camera coordinate when seated */
  eyePosition: Vec3;
  /** Default stage focal point from this seat */
  lookTarget: Vec3;
  /** Simulated straight-line distance to stage center (meters) */
  distanceToStage: number;
  /** Horizontal off-axis angle from stage center line (degrees) */
  viewAngleOffsetDeg: number;
  /** Whether seat is under roof/awning, flexible roof, or open-air */
  shelter: SeatShelter;
  /** Relative proximity to walkway / aisle */
  aisleProximity: 'aisle' | 'near-aisle' | 'middle';
  /** Modeled sightline obstruction note if ray intersects hero pine or structural steel */
  obstructionNote: string | null;
  /** 2D SVG map coordinates (viewBox 0 0 640 460 matching official 2778.png!) */
  map2D: {
    x: number;
    y: number;
  };
  /** Optional authentic beanbag color hex in realistic view */
  realisticAccentHex?: string;
}

export interface ShowEvent {
  id: string;
  slug: string;
  title: string;
  artist: string;
  subtitle: string;
  dateLabel: string;
  showDate?: string;
  timeLabel: string;
  checkInLabel: string;
  venue: string;
  hotline: string;
  isDemoData: boolean;
  /** Show classification configured by Admin: REGULAR (Show thường) or SPECIAL (⭐ Show đặc biệt) */
  showType?: 'REGULAR' | 'SPECIAL';
  /** Official poster path relative to public/ */
  posterImage: string;
  /** Effective tier pricing in VND (reflects active price phase if scheduled) */
  tierPrices: Record<TicketTier, number>;
  /** Admin-configured live hex colors per ticket tier (falls back to TIER_META[tier].color) */
  tierColors?: Partial<Record<TicketTier, string>>;
  /** Configured active tiers on this show (e.g. 2-tier show ['VIP', 'Standard']); defaults to all 4 tiers */
  activeTiers?: TicketTier[];
  /** Base tier pricing configured directly on show */
  baseTierPrices?: Record<TicketTier, number>;
  activePricePhase?: {
    id: number;
    name: string;
    validFrom: string;
    validTo: string;
    tierPrices: Record<TicketTier, number>;
  } | null;
  pricePhases?: ShowPricePhase[];
  overrideCount?: number;
  soldCount?: number;
  lockedCount?: number;
  unavailableCount?: number;
  availableCount?: number;
  status?: 'open' | 'paused' | 'ended';
  effectiveStatus?: 'open' | 'sold_out' | 'all_held' | 'paused' | 'ended';
  statusLabel?: string;
  isSoldOut?: boolean;
  isAllHeld?: boolean;
  isBookable?: boolean;
  endAtIso?: string | null;
  holdDurationSeconds?: number;
  maxSeatsPerOrder?: number;
  backendSource?: 'huy' | 'local' | 'demo';
  /** Initial deterministic availability seed for preview */
  soldSeedOffset: number;
  accentColor: string;
  artistInitials: string;
  genre: string;
  description: string;
}

export interface CameraPreset {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
  thumbnailNote: string;
  accentZone?: string;
}

export interface OrderBeverageVoucher {
  orderId?: string;
  orderNumber: string;
  voucherCode: string;
  scanToken?: string | null;
  totalQuantity: number;
  redeemedQuantity: number;
  remainingQuantity: number;
  status: 'ACTIVE' | 'REDEEMED' | 'CANCELLED' | 'REFUNDED' | 'VOID' | 'NONE';
  redeemedAt: string | null;
  redeemedCounter: string | null;
  seatCount: number;
  seatCodes: string[];
  pdfUrl?: string | null;
  k80Url?: string | null;
}

export interface BookingOrder {
  orderCode: string;
  payosOrderCode?: number;
  viewToken?: string;
  lookupToken?: string;
  orderA4DownloadUrl?: string | null;
  backendSource?: 'huy' | 'local' | 'demo';
  showId: string;
  showTitle: string;
  showDateLabel: string;
  showTimeLabel: string;
  seatIds: string[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  voucherCode: string | null;
  subtotal: number;
  discount: number;
  vatVnd?: number;
  total: number;
  paymentStatus?: 'pending' | 'paid' | 'cancelled' | 'expired';
  paymentMethod?: string;
  paidAt?: string | null;
  refCode?: string | null;
  commissionAmount?: number;
  sellerCommissionAmount?: number;
  agencyOverrideAmount?: number;
  commissionRateApplied?: number;
  agencyRateApplied?: number;
  commissionRuleSummary?: string;
  notes?: string;
  seller?: { id: number; username: string; fullName: string; role: UserRole; refCode: string } | null;
  agency?: { id: number; username: string; fullName: string; role: UserRole; refCode: string } | null;
  createdAt: string;
  isDemoOrder: boolean;
  qrPayload: string;
  tickets?: IssuedTicket[];
  beverageVoucher?: OrderBeverageVoucher | null;
  notifications?: NotificationLogRecord[];
}

export type CustomerCareStatus = 'new' | 'contacted' | 'follow_up' | 'vip' | 'do_not_disturb';
export type CustomerCareChannel = 'call' | 'zalo' | 'email' | 'invite_show' | 'note';

export interface CustomerShowPurchase {
  showId: string;
  artist: string;
  title: string;
  dateLabel: string;
  paidOrders: number;
  totalOrders: number;
  tickets: number;
  spent: number;
  lastOrderAt: string;
}

export interface CustomerCareLog {
  id: number;
  customer_id: number;
  channel: CustomerCareChannel;
  content: string;
  outcome_status: string;
  next_follow_up_at: string | null;
  staff_user_id: number | null;
  staff_name: string;
  created_at: string;
}

export interface CustomerCrmRecord {
  id: number;
  full_name: string;
  phone: string;
  email: string;
  total_orders: number;
  total_orders_all: number;
  pending_orders: number;
  cancelled_orders: number;
  total_tickets: number;
  checked_in_tickets: number;
  total_spent: number;
  shows_count: number;
  shows_bought: CustomerShowPurchase[];
  favorite_tier: TicketTier | null;
  care_status: CustomerCareStatus;
  care_notes: string;
  tags: string;
  assigned_to_user_id: number | null;
  assigned_to_name: string | null;
  last_contacted_at: string | null;
  next_follow_up_at: string | null;
  care_logs_count: number;
  source: string;
  first_order_at: string | null;
  last_order_at: string | null;
  created_at: string;
}

export interface CustomerCrmSummary {
  totalCustomers: number;
  paidCustomers: number;
  repeatCustomers: number;
  vipCustomers: number;
  leadCustomers: number;
  totalPaidTickets: number;
  totalSpentAll: number;
  needCareCount: number;
  overdueFollowUpCount: number;
}
