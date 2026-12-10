export type TicketTier = 'VVIP' | 'VIP' | 'Standard' | 'Economy';

export type SeatModelType =
  | 'orange-shell'
  | 'white-ornate'
  | 'director-fold'
  | 'bench-cushion'
  | 'hammock-beanbag';

export type SeatStatus = 'available' | 'selected' | 'reserved' | 'sold' | 'unavailable';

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
  /** Display macro zone for filtering e.g. "A1 - A2", "A3 (Lưới)", "B1 - B4", "D1 - D10", "E0 - E5", "C" */
  zoneLabel: string;
  /** High-level letter section */
  section: 'A' | 'B' | 'C' | 'D' | 'E';
  /** Seat number within group (1-indexed) */
  seatNumber: number;
  /** Row index inside group */
  rowIndex: number;
  /** Physical 3D chair asset type */
  seatType: SeatModelType;
  /** Ticket tier */
  tier: TicketTier;
  /** World 3D coordinates (meters, simulated) */
  position: Vec3;
  /** Chair yaw facing stage (radians) */
  yaw: number;
  /** Elevation above lower courtyard datum (meters, simulated) */
  elevation: number;
  /** Eye-level camera coordinate when seated */
  eyePosition: Vec3;
  /** Default stage focal point from this seat */
  lookTarget: Vec3;
  /** Simulated straight-line distance to stage center (meters) */
  distanceToStage: number;
  /** Horizontal off-axis angle from stage center line (degrees, simulated) */
  viewAngleOffsetDeg: number;
  /** Whether seat is under roof/awning or open-air */
  shelter: 'covered' | 'semi-covered' | 'open-air';
  /** Relative proximity to walkway / aisle */
  aisleProximity: 'aisle' | 'near-aisle' | 'middle';
  /** Modeled sightline obstruction note if ray intersects hero pine or structural steel */
  obstructionNote: string | null;
  /** 2D SVG map coordinates (viewBox 0 0 600 460) */
  map2D: {
    x: number;
    y: number;
  };
  /** Optional authentic beanbag color hex in realistic view */
  realisticAccentHex?: string;
}

export interface ShowEvent {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
  dateLabel: string;
  timeLabel: string;
  venue: string;
  isDemoData: boolean;
  /** Tier pricing in VND (per-show configurable) */
  tierPrices: Record<TicketTier, number>;
  /** Initial deterministic demo sold/reserved seat seeds for this show */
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
  /** Reference caption clarifying simulated 3D preset view */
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
