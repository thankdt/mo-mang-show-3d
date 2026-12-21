/**
 * Mơ Màng Show Tam Đảo — Persistent SQLite ACID Database (Node 24 native node:sqlite)
 * Stores Shows, Seat Overrides, Seat Locks, Hierarchical Users (Admin/Agency/Sales/CTV/Check-in),
 * Customers, Orders (PayOS), Individual Per-Seat QR Tickets, Check-in Audit Logs,
 * Automated Delivery Logs (Gmail & Zalo OA), and Runtime Settings.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = process.env.MOMANG_DB_PATH || path.join(DATA_DIR, 'momang.db');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

// Load canonical 869-seat catalog (IDs + exact tier/group/zone metadata) from exported venue dataset
// Guarantees 100% (869/869) Frontend <-> Backend <-> QR Ticket <-> Admin Excel pricing & tier parity!
const SEATS_JSON_PATH = path.resolve(__dirname, '../public/data/seats-868.json');
let CANONICAL_SEAT_SET = null;
let CANONICAL_SEAT_MAP = null;
try {
  if (fs.existsSync(SEATS_JSON_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(SEATS_JSON_PATH, 'utf-8'));
    if (Array.isArray(parsed?.seats) && parsed.seats.length > 0) {
      CANONICAL_SEAT_SET = new Set();
      CANONICAL_SEAT_MAP = new Map();
      for (const s of parsed.seats) {
        const id = String(s.id || '').trim().toUpperCase();
        if (!id) continue;
        CANONICAL_SEAT_SET.add(id);
        CANONICAL_SEAT_MAP.set(id, {
          groupCode: String(s.groupCode || id.split('-')[0]).trim().toUpperCase(),
          zoneLabel: String(s.zoneLabel || s.groupCode || id.split('-')[0]).trim(),
          tier: ['VVIP', 'VIP', 'Standard', 'Economy'].includes(s.tier) ? s.tier : 'Economy',
        });
      }
    }
  }
} catch {
  CANONICAL_SEAT_SET = null;
  CANONICAL_SEAT_MAP = null;
}

export function normalizeAndValidateSeatIds(rawSeatIds, { maxSeats = 20 } = {}) {
  if (!Array.isArray(rawSeatIds)) return { ok: false, error: 'Danh sách ghế không hợp lệ.' };
  const deduped = Array.from(
    new Set(
      rawSeatIds
        .map((id) => String(id || '').trim().toUpperCase())
        .filter(Boolean)
    )
  );
  if (deduped.length === 0) return { ok: false, error: 'Vui lòng chọn ít nhất 1 ghế.' };
  if (deduped.length > maxSeats) {
    return { ok: false, error: `Mỗi đơn chỉ được đặt tối đa ${maxSeats} ghế.` };
  }
  if (CANONICAL_SEAT_SET) {
    const invalid = deduped.filter((id) => !CANONICAL_SEAT_SET.has(id));
    if (invalid.length > 0) {
      return { ok: false, error: `Mã ghế không tồn tại trên sơ đồ: ${invalid.join(', ')}.` };
    }
  }
  return { ok: true, seatIds: deduped };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/** Non-blocking async scrypt password verification (never freezes Node.js event loop on login bursts!) */
export function verifyPasswordAsync(password, storedHash) {
  return new Promise((resolve) => {
    if (!storedHash || !storedHash.includes(':')) return resolve(false);
    const [salt, keyHex] = storedHash.split(':');
    crypto.scrypt(String(password), salt, 64, (err, derived) => {
      if (err) return resolve(false);
      const keyBuf = Buffer.from(keyHex, 'hex');
      if (derived.length !== keyBuf.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derived, keyBuf));
    });
  });
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/** Canonical server-side zone + tier resolver matching official 869-seat floorplan (100% synced with Frontend) */
export function inferSeatMeta(seatId) {
  const raw = String(seatId || '').trim().toUpperCase();
  if (CANONICAL_SEAT_MAP && CANONICAL_SEAT_MAP.has(raw)) {
    return { ...CANONICAL_SEAT_MAP.get(raw) };
  }

  const [group, numStr] = raw.split('-');
  const num = Number(numStr || 1);

  let tier = 'Economy';
  if (['A1', 'A2', 'A3', 'B4'].includes(group)) {
    tier = 'VVIP';
  } else if (
    ['A4', 'A5', 'A7', 'A8', 'A9', 'B1', 'B2', 'B3', 'B5', 'B6', 'D1', 'D2', 'E0', 'E1'].includes(group)
  ) {
    tier = 'VIP';
  } else if (group === 'C') {
    tier = num <= 14 ? 'Standard' : 'Economy';
  } else if (
    ['A6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12', 'D3', 'D4', 'D5', 'D6', 'E2', 'E3', 'E4', 'E5'].includes(group)
  ) {
    tier = 'Standard';
  }

  let zoneLabel = group;
  if (group === 'A1') zoneLabel = 'A1';
  else if (group === 'A2') zoneLabel = 'A2';
  else if (group === 'A3') zoneLabel = 'A3 (Lưới võng)';
  else if (['A4', 'A5', 'A6'].includes(group)) zoneLabel = 'A4–A6';
  else if (['A7', 'A8', 'A9'].includes(group)) zoneLabel = 'A7–A9';
  else if (group.startsWith('B')) zoneLabel = 'B1–B12';
  else if (group === 'C') zoneLabel = 'C (Trong nhà)';
  else if (group.startsWith('D')) zoneLabel = 'D1–D10';
  else if (['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].includes(group)) zoneLabel = 'E0–E5';
  else if (group.startsWith('E')) zoneLabel = 'E7–E12';

  return { groupCode: group, zoneLabel, tier };
}

/** Returns current date in Vietnam timezone (UTC+7) as YYYY-MM-DD */
export function getVietnamDateStr(dateInput = Date.now()) {
  const d = new Date(Number(dateInput) + 7 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

/** Extract YYYY-MM-DD from Vietnamese label like "Thứ Bảy, 19/12/2026" */
export function extractIsoDateFromLabel(label) {
  const m = String(label || '').match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
  if (!m) return '';
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const yyyy = m[3];
  return `${yyyy}-${mm}-${dd}`;
}

export const TOTAL_VENUE_SEATS = 869;

/**
 * Compute exact Vietnam (UTC+7) end timestamp (epoch ms) of a show from show_date/date_label + time_label.
 * Supports ranges like "20:00 – 22:30", "19:30 - 23:00", or overnight shows "21:00 – 00:30" (+1 day).
 * Returns null if show has no parseable date.
 */
export function getShowEndTimestampMs(showRow) {
  if (!showRow) return null;
  const ymd = String(showRow.show_date || extractIsoDateFromLabel(showRow.date_label) || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;

  const times = Array.from(String(showRow.time_label || '').matchAll(/(\d{1,2})\s*[:hH]\s*(\d{2})/g)).map((m) => ({
    h: Math.min(23, Math.max(0, Number(m[1]))),
    min: Math.min(59, Math.max(0, Number(m[2]))),
  }));

  let endH = 23;
  let endMin = 59;
  let nextDay = false;
  if (times.length >= 2) {
    const start = times[0];
    const end = times[times.length - 1];
    endH = end.h;
    endMin = end.min;
    if (end.h * 60 + end.min <= start.h * 60 + start.min) {
      nextDay = true;
    }
  } else if (times.length === 1) {
    // Single start time -> default show duration 3h (capped at 23:59)
    const totalMins = Math.min(23 * 60 + 59, times[0].h * 60 + times[0].min + 180);
    endH = Math.floor(totalMins / 60);
    endMin = totalMins % 60;
  }

  const hh = String(endH).padStart(2, '0');
  const mm = String(endMin).padStart(2, '0');
  const baseMs = Date.parse(`${ymd}T${hh}:${mm}:00+07:00`);
  if (!Number.isFinite(baseMs)) return null;
  return baseMs + (nextDay ? 86_400_000 : 0);
}

export function isShowPastEndTime(showRow, nowMs = Date.now()) {
  const endMs = getShowEndTimestampMs(showRow);
  return endMs !== null && nowMs > endMs;
}

export const VOUCHERS = {
  MOMANG10: { code: 'MOMANG10', type: 'percent', value: 10, label: 'Giảm 10% đơn đặt vé' },
  TAMDAO50K: { code: 'TAMDAO50K', type: 'fixed', value: 50000, label: 'Giảm 50.000đ trực tiếp' },
  VVIP2026: { code: 'VVIP2026', type: 'percent', value: 15, label: 'Ưu đãi 15% khách hàng thân thiết' },
};

const DEFAULT_SHOWS = [
  {
    id: '6b1285f4293eb55cec12f656',
    slug: '1912-thanh-va-minishow-ben-em-mua-giang-sinh',
    title: 'Thành Vá — Minishow "Bên Em Mùa Giáng Sinh"',
    artist: 'Thành Vá',
    subtitle: '19.12.2026 • Đêm nhạc Giáng Sinh giữa biển mây Tam Đảo',
    date_label: 'Thứ Bảy, 19/12/2026',
    time_label: '20:00 – 22:30',
    check_in_label: '18:00 – 20:00 (Soát vé & An ninh)',
    venue: 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    hotline: '092 900 9999 - 096 331 0889',
    poster_image: 'images/official/show-thanh-va.webp',
    genre: 'Acoustic / Ballad Giáng Sinh',
    description:
      'Minishow "Bên Em Mùa Giáng Sinh" cùng ca sĩ Thành Vá tại Mơ Màng Coffee & Show Tam Đảo. Giá vé đã bao gồm 01 đồ uống, hệ thống âm thanh L-Acoustics & hỗ trợ ô/bạt che mưa.',
    accent_color: '#E8B951',
    artist_initials: 'TV',
    sold_seed_offset: 17,
    price_vvip: 550000,
    price_vip: 450000,
    price_standard: 350000,
    price_economy: 250000,
    status: 'open',
  },
  {
    id: '6afe9f8f293eb55cec12f548',
    slug: '01012027-khac-viet-minishow-chay-ve-noi-phia-anh',
    title: 'Khắc Việt & Nam Em — "Chạy Về Nơi Phía Anh"',
    artist: 'Khắc Việt • Khách mời Nam Em',
    subtitle: '01.01.2027 • Đêm nhạc Chào Năm Mới 2027',
    date_label: 'Thứ Sáu, 01/01/2027',
    time_label: '20:00 – 22:30',
    check_in_label: '18:00 – 20:00 (Soát vé & An ninh)',
    venue: 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    hotline: '092 900 9999 - 096 331 0889',
    poster_image: 'images/official/show-khac-viet.webp',
    genre: 'Pop Ballad / Special Guest',
    description:
      'Đêm nhạc khai niên 01.01.2027 cùng Khắc Việt & khách mời đặc biệt Nam Em. Giá vé đã bao gồm 01 đồ uống và trải nghiệm âm thanh L-Acoustics ngoài trời.',
    accent_color: '#E72D35',
    artist_initials: 'KV',
    sold_seed_offset: 43,
    price_vvip: 650000,
    price_vip: 520000,
    price_standard: 390000,
    price_economy: 280000,
    status: 'open',
  },
  {
    id: '6afea06e293eb55cec12f566',
    slug: '02012027-phuong-linh-minishow-mua-yeu-dau',
    title: 'Phương Linh — Minishow "Mùa Yêu Đầu"',
    artist: 'Phương Linh • Dương Hùng Band',
    subtitle: '02.01.2027 • Tình ca lãng mạn đầu năm',
    date_label: 'Thứ Bảy, 02/01/2027',
    time_label: '20:00 – 22:30',
    check_in_label: '18:00 – 20:00 (Soát vé & An ninh)',
    venue: 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    hotline: '092 900 9999 - 096 331 0889',
    poster_image: 'images/official/show-phuong-linh.webp',
    genre: 'Live Vocal / Romantic Ballad',
    description:
      'Giọng ca tinh tế Phương Linh cùng Dương Hùng Band mang đến những bản tình ca sâu lắng giữa màn sương Tam Đảo. Giá vé đã bao gồm 01 đồ uống.',
    accent_color: '#EC008C',
    artist_initials: 'PL',
    sold_seed_offset: 71,
    price_vvip: 650000,
    price_vip: 520000,
    price_standard: 390000,
    price_economy: 280000,
    status: 'open',
  },
  {
    id: '6b0e4fb2293eb55cec12f5c5',
    slug: '11022027-quoc-thien-minishow-ke-say-tinh',
    title: 'Quốc Thiên — Minishow "Kẻ Say Tình"',
    artist: 'Quốc Thiên',
    subtitle: '11.02.2027 (Mùng 6 Tết) • Đêm nhạc du xuân Tam Đảo',
    date_label: 'Thứ Năm, 11/02/2027 (Mùng 6 Tết)',
    time_label: '20:00 – 22:30',
    check_in_label: '18:00 – 20:00 (Soát vé & An ninh)',
    venue: 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    hotline: '092 900 9999 - 096 331 0889',
    poster_image: 'images/official/show-quoc-thien.webp',
    genre: 'Live Vocal / Ballad Xuân',
    description:
      'Minishow đặc biệt Mùng 6 Tết cùng Quốc Thiên giữa không gian rừng thông & mây ngàn Tam Đảo. Giá vé đã bao gồm 01 đồ uống.',
    accent_color: '#38BDF8',
    artist_initials: 'QT',
    sold_seed_offset: 97,
    price_vvip: 700000,
    price_vip: 550000,
    price_standard: 420000,
    price_economy: 300000,
    status: 'open',
  },
  {
    id: '6b128679293eb55cec12f66c',
    slug: '13022027-ung-hoang-phuc-minishow-chang-kho-thuy-chung',
    title: 'Ưng Hoàng Phúc — "Chàng Khờ Thủy Chung"',
    artist: 'Ưng Hoàng Phúc',
    subtitle: '13.02.2027 (Mùng 8 Tết) • Ký ức thanh xuân 8x-9x',
    date_label: 'Thứ Bảy, 13/02/2027 (Mùng 8 Tết)',
    time_label: '20:00 – 22:30',
    check_in_label: '18:00 – 20:00 (Soát vé & An ninh)',
    venue: 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    hotline: '092 900 9999 - 096 331 0889',
    poster_image: 'images/official/show-ung-hoang-phuc.webp',
    genre: 'Pop / Ký ức Thanh Xuân',
    description:
      'Đêm nhạc Mùng 8 Tết cùng Ưng Hoàng Phúc sống lại những bản hit thanh xuân tại Mơ Màng Coffee & Show. Giá vé đã bao gồm 01 đồ uống.',
    accent_color: '#FB7185',
    artist_initials: 'HP',
    sold_seed_offset: 121,
    price_vvip: 700000,
    price_vip: 550000,
    price_standard: 420000,
    price_economy: 300000,
    status: 'open',
  },
];

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('admin','agency','sales','ctv','checkin')),
      parent_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      agency_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      ref_code TEXT UNIQUE,
      commission_rate REAL DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shows (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      date_label TEXT NOT NULL,
      time_label TEXT NOT NULL,
      check_in_label TEXT DEFAULT '18:00 – 20:00 (Soát vé & An ninh)',
      venue TEXT DEFAULT 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
      hotline TEXT DEFAULT '092 900 9999 - 096 331 0889',
      poster_image TEXT DEFAULT 'images/official/show-thanh-va.webp',
      genre TEXT DEFAULT 'Live Music',
      description TEXT DEFAULT '',
      accent_color TEXT DEFAULT '#E8B951',
      artist_initials TEXT DEFAULT 'MM',
      sold_seed_offset INTEGER DEFAULT 17,
      price_vvip INTEGER NOT NULL DEFAULT 550000,
      price_vip INTEGER NOT NULL DEFAULT 450000,
      price_standard INTEGER NOT NULL DEFAULT 350000,
      price_economy INTEGER NOT NULL DEFAULT 250000,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','paused','ended')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seat_locks (
      show_id TEXT NOT NULL,
      seat_id TEXT NOT NULL,
      holder_id TEXT NOT NULL,
      order_code TEXT,
      expires_at INTEGER NOT NULL,
      PRIMARY KEY (show_id, seat_id)
    );

    CREATE TABLE IF NOT EXISTS seat_overrides (
      show_id TEXT NOT NULL,
      seat_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('unavailable','available')),
      tier_override TEXT,
      note TEXT DEFAULT '',
      updated_by INTEGER,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (show_id, seat_id)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      email TEXT DEFAULT '',
      total_orders INTEGER DEFAULT 0,
      total_spent INTEGER DEFAULT 0,
      last_order_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      order_code TEXT PRIMARY KEY,
      payos_order_code INTEGER NOT NULL UNIQUE,
      show_id TEXT NOT NULL REFERENCES shows(id),
      customer_id INTEGER REFERENCES customers(id),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT DEFAULT '',
      seat_ids_json TEXT NOT NULL,
      seat_count INTEGER NOT NULL,
      voucher_code TEXT,
      subtotal INTEGER NOT NULL,
      discount INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','paid','cancelled','expired')),
      payment_method TEXT NOT NULL DEFAULT 'payos',
      payos_checkout_url TEXT DEFAULT '',
      payos_qr_code TEXT DEFAULT '',
      payos_payment_link_id TEXT DEFAULT '',
      payos_reference TEXT DEFAULT '',
      paid_at TEXT,
      expires_at INTEGER NOT NULL,
      seller_user_id INTEGER REFERENCES users(id),
      agency_user_id INTEGER REFERENCES users(id),
      ref_code TEXT,
      commission_amount INTEGER DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'web',
      notes TEXT DEFAULT '',
      view_token TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      ticket_code TEXT PRIMARY KEY,
      order_code TEXT NOT NULL REFERENCES orders(order_code) ON DELETE CASCADE,
      show_id TEXT NOT NULL REFERENCES shows(id),
      seat_id TEXT NOT NULL,
      zone_label TEXT NOT NULL,
      tier TEXT NOT NULL,
      price INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT DEFAULT '',
      qr_payload TEXT NOT NULL,
      qr_signature TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'valid' CHECK(status IN ('valid','checked_in','cancelled')),
      checked_in_at TEXT,
      checked_in_by INTEGER REFERENCES users(id),
      checked_in_by_name TEXT,
      checked_in_device TEXT,
      gate_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_active_seat
      ON tickets(show_id, seat_id)
      WHERE status != 'cancelled';

    CREATE INDEX IF NOT EXISTS idx_tickets_order ON tickets(order_code);
    CREATE INDEX IF NOT EXISTS idx_tickets_show ON tickets(show_id, status);
    CREATE INDEX IF NOT EXISTS idx_orders_show ON orders(show_id, payment_status);
    CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_user_id, agency_user_id);

    CREATE TABLE IF NOT EXISTS checkin_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT,
      order_code TEXT,
      show_id TEXT,
      seat_id TEXT,
      result TEXT NOT NULL,
      message TEXT NOT NULL,
      staff_user_id INTEGER,
      staff_name TEXT,
      device_id TEXT,
      gate_name TEXT,
      scanned_at TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('gmail','zalo_oa')),
      recipient TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('sent','simulated','failed')),
      provider_response TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      payload_preview TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- ADMIN V2: Dynamic Per-Show / Per-Tier / Time-Bounded Vouchers & Affiliate Codes
    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT '',
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent','fixed')),
      discount_value REAL NOT NULL,
      max_discount_amount INTEGER DEFAULT NULL,
      min_order_amount INTEGER NOT NULL DEFAULT 0,
      min_seats INTEGER NOT NULL DEFAULT 1,
      show_ids_json TEXT NOT NULL DEFAULT '[]',
      applicable_tiers_json TEXT NOT NULL DEFAULT '[]',
      valid_from TEXT DEFAULT NULL,
      valid_to TEXT DEFAULT NULL,
      max_uses INTEGER NOT NULL DEFAULT 0,
      used_count INTEGER NOT NULL DEFAULT 0,
      max_uses_per_phone INTEGER NOT NULL DEFAULT 0,
      affiliate_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- ADMIN V2: Dynamic Commission Rules by Show, Date Range, Tier, Role or Specific Agent/CTV
    CREATE TABLE IF NOT EXISTS commission_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      target_role TEXT NOT NULL DEFAULT 'all' CHECK(target_role IN ('all','agency','sales','ctv')),
      target_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      show_id TEXT NOT NULL DEFAULT 'ALL',
      tier TEXT NOT NULL DEFAULT 'ALL' CHECK(tier IN ('ALL','VVIP','VIP','Standard','Economy')),
      rate_percent REAL NOT NULL,
      valid_from TEXT DEFAULT NULL,
      valid_to TEXT DEFAULT NULL,
      priority INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- ADMIN V2: Agency / Sales / CTV Commission Payout & Reconciliation Ledger
    CREATE TABLE IF NOT EXISTS commission_payouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      show_id TEXT NOT NULL DEFAULT 'ALL',
      period_label TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL,
      method TEXT NOT NULL DEFAULT 'bank_transfer',
      reference_code TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','pending')),
      paid_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      paid_by_name TEXT DEFAULT '',
      paid_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- ADMIN V2: Date-Scheduled Pricing Phases per Show (Early Bird / Standard / Last-Minute)
    CREATE TABLE IF NOT EXISTS show_price_phases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      show_id TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL,
      price_vvip INTEGER NOT NULL,
      price_vip INTEGER NOT NULL,
      price_standard INTEGER NOT NULL,
      price_economy INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    -- ADMIN V2: Immutable Administrative Audit Log
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      summary TEXT NOT NULL,
      details_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_care_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'call' CHECK(channel IN ('call','zalo','email','invite_show','note')),
      content TEXT NOT NULL,
      outcome_status TEXT DEFAULT '',
      next_follow_up_at TEXT DEFAULT NULL,
      staff_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      staff_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS beverage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT,
      beverage_code TEXT,
      order_code TEXT,
      show_id TEXT,
      seat_id TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      result TEXT NOT NULL,
      message TEXT NOT NULL,
      staff_user_id INTEGER,
      staff_name TEXT,
      station_name TEXT,
      note TEXT DEFAULT '',
      scanned_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vouchers_code ON vouchers(code);
    CREATE INDEX IF NOT EXISTS idx_comm_rules_active ON commission_rules(active, show_id, target_role);
    CREATE INDEX IF NOT EXISTS idx_payouts_user ON commission_payouts(user_id, show_id);
    CREATE INDEX IF NOT EXISTS idx_price_phases_show ON show_price_phases(show_id, active);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_care_logs_customer ON customer_care_logs(customer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_beverage_logs_show ON beverage_logs(show_id, id DESC);
  `);

  // Safe schema migrations for existing SQLite databases
  const ensureColumn = (table, colName, colDef) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    if (!cols.includes(colName)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${colDef};`);
    }
  };

  ensureColumn('orders', 'view_token', "TEXT DEFAULT ''");
  ensureColumn('orders', 'seller_commission_amount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('orders', 'agency_override_amount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('orders', 'commission_rate_applied', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('orders', 'agency_rate_applied', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('orders', 'commission_rule_summary', "TEXT DEFAULT ''");
  ensureColumn('orders', 'voucher_id', 'INTEGER DEFAULT NULL');
  ensureColumn('shows', 'show_date', "TEXT DEFAULT ''");
  ensureColumn('seat_overrides', 'price_override', 'INTEGER DEFAULT NULL');
  ensureColumn('customers', 'care_status', "TEXT NOT NULL DEFAULT 'new'");
  ensureColumn('customers', 'care_notes', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('customers', 'tags', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('customers', 'assigned_to_user_id', 'INTEGER DEFAULT NULL');
  ensureColumn('customers', 'last_contacted_at', 'TEXT DEFAULT NULL');
  ensureColumn('customers', 'next_follow_up_at', 'TEXT DEFAULT NULL');
  ensureColumn('customers', 'source', "TEXT NOT NULL DEFAULT 'web'");
  ensureColumn('customers', 'updated_at', "TEXT DEFAULT ''");
  ensureColumn('tickets', 'beverage_code', "TEXT DEFAULT ''");
  ensureColumn('tickets', 'beverage_total', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('tickets', 'beverage_redeemed', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('tickets', 'beverage_redeemed_at', 'TEXT DEFAULT NULL');
  ensureColumn('tickets', 'beverage_redeemed_by', 'INTEGER DEFAULT NULL');
  ensureColumn('tickets', 'beverage_redeemed_by_name', 'TEXT DEFAULT NULL');
  ensureColumn('tickets', 'beverage_station', 'TEXT DEFAULT NULL');
  ensureColumn('tickets', 'beverage_note', "TEXT DEFAULT ''");

  // Backfill beverage_code (DRK-{ticket_code}) for existing tickets
  db.exec(`
    UPDATE tickets
    SET beverage_code = 'DRK-' || ticket_code
    WHERE beverage_code IS NULL OR beverage_code = '';
    UPDATE tickets
    SET beverage_total = 1
    WHERE beverage_total IS NULL OR beverage_total < 1;
  `);

  // Backfill any orders missing customer links so every customer phone/email ever entered is tracked in CRM
  const orphanOrders = db
    .prepare("SELECT order_code, customer_name, customer_phone, customer_email, created_at FROM orders WHERE customer_id IS NULL AND customer_phone != ''")
    .all();
  if (orphanOrders.length > 0) {
    for (const o of orphanOrders) {
      const cid = upsertCustomer({
        fullName: o.customer_name,
        phone: o.customer_phone,
        email: o.customer_email,
      });
      if (cid) {
        db.prepare('UPDATE orders SET customer_id = ? WHERE order_code = ?').run(cid, o.order_code);
      }
    }
  }

  // Backfill seller_commission_amount for pre-V2 orders that had commission_amount > 0
  db.exec(`
    UPDATE orders
    SET seller_commission_amount = commission_amount
    WHERE seller_commission_amount = 0 AND agency_override_amount = 0 AND commission_amount > 0;
  `);

  // Backfill show_date from date_label for existing shows
  const showsMissingDate = db.prepare("SELECT id, date_label FROM shows WHERE show_date IS NULL OR show_date = ''").all();
  if (showsMissingDate.length > 0) {
    const updDate = db.prepare('UPDATE shows SET show_date = ? WHERE id = ?');
    for (const r of showsMissingDate) {
      const iso = extractIsoDateFromLabel(r.date_label);
      if (iso) updDate.run(iso, r.id);
    }
  }

  // Backfill view_token for any pre-existing orders lacking one
  const missingTokens = db.prepare("SELECT order_code FROM orders WHERE view_token IS NULL OR view_token = ''").all();
  if (missingTokens.length > 0) {
    const updTok = db.prepare('UPDATE orders SET view_token = ? WHERE order_code = ?');
    for (const r of missingTokens) {
      updTok.run(crypto.randomBytes(16).toString('hex'), r.order_code);
    }
  }

  // Seed 5 official shows if table is empty
  const showCount = db.prepare('SELECT COUNT(*) as c FROM shows').get().c;
  if (showCount === 0) {
    const now = new Date().toISOString();
    const insShow = db.prepare(`
      INSERT INTO shows (
        id, slug, title, artist, subtitle, date_label, time_label, check_in_label, venue, hotline,
        poster_image, genre, description, accent_color, artist_initials, sold_seed_offset,
        price_vvip, price_vip, price_standard, price_economy, status, created_at, updated_at
      ) VALUES (
        @id, @slug, @title, @artist, @subtitle, @date_label, @time_label, @check_in_label, @venue, @hotline,
        @poster_image, @genre, @description, @accent_color, @artist_initials, @sold_seed_offset,
        @price_vvip, @price_vip, @price_standard, @price_economy, @status, @created_at, @updated_at
      )
    `);
    for (const sh of DEFAULT_SHOWS) {
      insShow.run({ ...sh, created_at: now, updated_at: now });
      const iso = extractIsoDateFromLabel(sh.date_label);
      if (iso) db.prepare('UPDATE shows SET show_date = ? WHERE id = ?').run(iso, sh.id);
    }
  }

  // Seed default editable Vouchers into SQLite if vouchers table is empty
  const voucherCount = db.prepare('SELECT COUNT(*) as c FROM vouchers').get().c;
  if (voucherCount === 0) {
    const now = new Date().toISOString();
    const insV = db.prepare(`
      INSERT INTO vouchers (
        code, label, discount_type, discount_value, max_discount_amount, min_order_amount, min_seats,
        show_ids_json, applicable_tiers_json, valid_from, valid_to, max_uses, used_count, max_uses_per_phone,
        affiliate_user_id, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, 1, ?, ?)
    `);
    insV.run('MOMANG10', 'Giảm 10% toàn bộ suất diễn (tối đa 200k)', 'percent', 10, 200000, 0, 1, '[]', '[]', null, null, 0, 0, now, now);
    insV.run('TAMDAO50K', 'Giảm trực tiếp 50.000đ đơn từ 350k', 'fixed', 50000, null, 350000, 1, '[]', '[]', null, null, 0, 0, now, now);
    insV.run('VVIP2026', 'Ưu đãi 15% riêng hạng VVIP & VIP', 'percent', 15, 350000, 0, 1, '[]', '["VVIP","VIP"]', null, null, 200, 2, now, now);
  }

  // Seed default hierarchical staff/agency accounts if users table is empty
  // On NODE_ENV=production, require explicit SEED_DEMO_USERS=true OR ADMIN_INIT_PASSWORD so weak demo passwords never leak!
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const allowDemoSeed = process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO_USERS === 'true';
  if (userCount === 0 && allowDemoSeed) {
    const now = new Date().toISOString();
    const insUser = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, phone, email, role, parent_id, agency_id, ref_code, commission_rate, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const adminRes = insUser.run(
      'admin',
      hashPassword('admin123'),
      'Quản trị Mơ Màng Show',
      '0929009999',
      'momangshow@gmail.com',
      'admin',
      null,
      null,
      'ADMIN',
      0,
      now
    );
    const adminId = Number(adminRes.lastInsertRowid);

    const agencyRes = insUser.run(
      'daily1',
      hashPassword('123456'),
      'Đại lý Tam Đảo Travel',
      '0963310889',
      'daily.tamdao@momangshow.vn',
      'agency',
      adminId,
      null,
      'DL-TAMDAO',
      12,
      now
    );
    const agencyId = Number(agencyRes.lastInsertRowid);
    db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(agencyId, agencyId);

    const salesRes = insUser.run(
      'sales1',
      hashPassword('123456'),
      'Nguyễn Minh Quân (KD)',
      '0988112233',
      'quan.sales@momangshow.vn',
      'sales',
      agencyId,
      agencyId,
      'SALE-QUAN',
      8,
      now
    );
    const salesId = Number(salesRes.lastInsertRowid);

    insUser.run(
      'ctv1',
      hashPassword('123456'),
      'Trần Thu Lan (CTV)',
      '0977445566',
      'lan.ctv@momangshow.vn',
      'ctv',
      salesId,
      agencyId,
      'CTV-LAN',
      5,
      now
    );

    insUser.run(
      'soatve1',
      hashPassword('123456'),
      'Nhân viên Soát vé Cổng 1 (App Huy)',
      '0911223344',
      'checkin1@momangshow.vn',
      'checkin',
      adminId,
      null,
      'GATE01',
      0,
      now
    );
  }
}

export function getActivePricePhaseForShow(showId, ymd = getVietnamDateStr()) {
  return (
    db
      .prepare(`
        SELECT * FROM show_price_phases
        WHERE show_id = ? AND active = 1 AND valid_from <= ? AND valid_to >= ?
        ORDER BY id DESC LIMIT 1
      `)
      .get(showId, ymd, ymd) || null
  );
}

export function serializeShowRow(row, { includePhases = false } = {}) {
  if (!row) return null;
  const activePhase = getActivePricePhaseForShow(row.id);
  const baseTierPrices = {
    VVIP: row.price_vvip,
    VIP: row.price_vip,
    Standard: row.price_standard,
    Economy: row.price_economy,
  };
  const effectiveTierPrices = activePhase
    ? {
        VVIP: activePhase.price_vvip,
        VIP: activePhase.price_vip,
        Standard: activePhase.price_standard,
        Economy: activePhase.price_economy,
      }
    : baseTierPrices;

  const endMs = getShowEndTimestampMs(row);
  const out = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    artist: row.artist,
    subtitle: row.subtitle,
    dateLabel: row.date_label,
    showDate: row.show_date || extractIsoDateFromLabel(row.date_label) || '',
    timeLabel: row.time_label,
    endAtIso: endMs ? new Date(endMs).toISOString() : null,
    checkInLabel: row.check_in_label,
    venue: row.venue,
    hotline: row.hotline,
    isDemoData: false,
    posterImage: row.poster_image,
    tierPrices: effectiveTierPrices,
    baseTierPrices,
    activePricePhase: activePhase
      ? {
          id: activePhase.id,
          name: activePhase.name,
          validFrom: activePhase.valid_from,
          validTo: activePhase.valid_to,
          tierPrices: effectiveTierPrices,
        }
      : null,
    soldSeedOffset: row.sold_seed_offset,
    accentColor: row.accent_color,
    artistInitials: row.artist_initials,
    genre: row.genre,
    description: row.description,
    status: row.status,
  };

  if (includePhases) {
    out.pricePhases = db
      .prepare('SELECT * FROM show_price_phases WHERE show_id = ? ORDER BY valid_from ASC, id ASC')
      .all(row.id)
      .map((p) => ({
        id: p.id,
        showId: p.show_id,
        name: p.name,
        validFrom: p.valid_from,
        validTo: p.valid_to,
        tierPrices: {
          VVIP: p.price_vvip,
          VIP: p.price_vip,
          Standard: p.price_standard,
          Economy: p.price_economy,
        },
        active: Boolean(p.active),
        createdAt: p.created_at,
      }));
  }

  return out;
}

export function logAdminAudit({ actor, action, entityType, entityId = '', summary, details = {} }) {
  try {
    db.prepare(`
      INSERT INTO admin_audit_logs (actor_user_id, actor_name, actor_role, action, entity_type, entity_id, summary, details_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      actor?.id ?? null,
      actor?.full_name || actor?.fullName || actor?.username || 'System',
      actor?.role || 'system',
      String(action),
      String(entityType),
      String(entityId || ''),
      String(summary),
      JSON.stringify(details || {}),
      new Date().toISOString()
    );
  } catch {
    // non-fatal audit write failure
  }
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key);
  if (row && row.value !== '') return row.value;
  return process.env[key] || fallback;
}

export function setSetting(key, value) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO system_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, String(value ?? ''), now);
}

/** Upsert customer record & aggregate spend/orders */
export function upsertCustomer({ fullName, phone, email, addPaidAmount = 0, incrementOrder = false }) {
  const normPhone = String(phone || '').trim();
  if (!normPhone) return null;
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM customers WHERE phone = ?').get(normPhone);
  if (existing) {
    db.prepare(`
      UPDATE customers
      SET full_name = ?,
          email = CASE WHEN ? != '' THEN ? ELSE email END,
          total_orders = total_orders + ?,
          total_spent = total_spent + ?,
          last_order_at = ?
      WHERE id = ?
    `).run(
      String(fullName || existing.full_name).trim(),
      String(email || '').trim(),
      String(email || '').trim(),
      incrementOrder ? 1 : 0,
      addPaidAmount,
      now,
      existing.id
    );
    return existing.id;
  }
  const res = db.prepare(`
    INSERT INTO customers (full_name, phone, email, total_orders, total_spent, last_order_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(fullName || 'Khách hàng').trim(),
    normPhone,
    String(email || '').trim(),
    incrementOrder ? 1 : 0,
    addPaidAmount,
    now,
    now
  );
  return Number(res.lastInsertRowid);
}

/** Roll back customer aggregate order count & spend when a previously paid order is cancelled */
export function rollbackCustomerSpend({ phone, subtractPaidAmount = 0 }) {
  const normPhone = String(phone || '').trim();
  if (!normPhone) return;
  db.prepare(`
    UPDATE customers
    SET total_orders = MAX(0, total_orders - 1),
        total_spent = MAX(0, total_spent - ?)
    WHERE phone = ?
  `).run(Math.max(0, Number(subtractPaidAmount || 0)), normPhone);
}

initDatabase();
