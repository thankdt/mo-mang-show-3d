export type TicketTier = 'VVIP' | 'VIP' | 'Standard' | 'Economy';

export type SeatTier = TicketTier;

export type SeatModelType =
  | 'orange-shell'
  | 'white-ornate'
  | 'director-fold'
  | 'bench-cushion'
  | 'hammock-beanbag';

export type SeatType = SeatModelType;

export type SeatStatus = 'available' | 'selected' | 'reserved' | 'sold' | 'unavailable';

export type ShelterType = 'covered' | 'semi-covered' | 'open-air';

export type LightingMood = 'night' | 'sunset' | 'day';

export type RenderViewMode = 'realistic' | 'ticket';

export type CameraMode =
  | 'overview'
  | 'free-explore'
  | 'first-person'
  | 'seat-view'
  | 'cinematic-tour';

export type GraphicsQuality = 'ULTRA' | 'HIGH' | 'MOBILE';

export type NavSection = 'home' | 'schedule' | 'seats' | 'my-tickets' | 'about';

export type NavTab = NavSection;

export type ExperienceMode = '2d' | '3d';

export type UiTheme2D = 'dark' | 'light';

export type SeatStatusFilter = 'ALL' | 'available' | 'reserved' | 'sold';

export type SeatShelterFilter = 'ALL' | 'covered' | 'semi-covered' | 'open-air';

export interface SeatFilterState {
  filterZone: string;
  filterTier: TicketTier | 'ALL';
  filterStatus: SeatStatusFilter;
  filterShelter: SeatShelterFilter;
  filterMaxPrice: number | null;
  onlyAvailable: boolean;
  searchQuery: string;
}

export interface Map2DFocusRequest {
  seq: number;
  seatId: string | null;
  zoneLabel?: string | null;
}

export type ScreenId =
  | 'home'
  | 'event-detail'
  | 'seat-selection'
  | 'checkout'
  | 'confirmation'
  | 'my-tickets';

export type CheckoutStep = 'info' | 'payment';

export interface CheckoutCustomer {
  name: string;
  phone: string;
  email: string;
  paymentMethod: 'qr-demo' | 'ewallet-demo';
}

export interface Map2DViewportState {
  zoom: number;
  pan: { x: number; y: number };
  activeQuickPreset: string;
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
  /** Whether seat is under roof/awning or open-air */
  shelter: 'covered' | 'semi-covered' | 'open-air';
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
  timeLabel: string;
  checkInLabel: string;
  venue: string;
  hotline: string;
  isDemoData: boolean;
  /** Official poster path relative to public/ */
  posterImage: string;
  /** Reference tier pricing in VND (includes 01 drink per official show policy) */
  tierPrices: Record<TicketTier, number>;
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

export interface BookingOrder {
  orderCode: string;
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
  total: number;
  createdAt: string;
  isDemoOrder: boolean;
  qrPayload: string;
}
