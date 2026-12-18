/**
 * JWT HS256 Authentication & 5-Level RBAC Authorization
 * Roles: admin > agency > sales > ctv | checkin (Counter & Huy's Mobile QR App)
 */
import crypto from 'node:crypto';
import { db } from './db.mjs';

const DEFAULT_JWT_SECRET = 'momang-show-jwt-secret-change-on-vps-2026';
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || JWT_SECRET === DEFAULT_JWT_SECRET || JWT_SECRET.length < 24)) {
  throw new Error('[SECURITY] NODE_ENV=production requires a strong JWT_SECRET (>= 24 chars) in .env!');
}
const TOKEN_TTL_SEC = 7 * 24 * 3600; // 7 days

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf-8');
}

export function signToken(user) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      username: user.username,
      role: user.role,
      fullName: user.full_name,
      agencyId: user.agency_id ?? null,
      refCode: user.ref_code ?? null,
      iat: now,
      exp: now + TOKEN_TTL_SEC,
    })
  );
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    phone: row.phone || '',
    email: row.email || '',
    role: row.role,
    parentId: row.parent_id ?? null,
    agencyId: row.agency_id ?? null,
    refCode: row.ref_code || '',
    commissionRate: Number(row.commission_rate || 0),
    active: Boolean(row.active),
    createdAt: row.created_at,
  };
}

export function extractUserFromTokenString(token) {
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded?.sub) return null;
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(decoded.sub);
  return user || null;
}

export function extractBearerUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  return extractUserFromTokenString(token);
}

export function requireAuth(allowedRoles = null) {
  return (req, res, next) => {
    const user = extractBearerUser(req);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.' });
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      return res.status(403).json({ ok: false, error: 'Tài khoản không có quyền thực hiện thao tác này.' });
    }
    req.user = user;
    next();
  };
}

/**
 * Returns the list of seller user IDs visible to a logged-in user:
 * - admin: null (meaning ALL sellers/orders visible)
 * - agency: self + all sales & CTV under this agency
 * - sales: self + all CTV whose parent_id = self
 * - ctv: [self]
 * - checkin: [] (checkin staff focuses on gate verification, not agency financials)
 */
export function getVisibleSellerIds(user) {
  if (!user) return [];
  if (user.role === 'admin') return null;
  if (user.role === 'agency') {
    const rows = db
      .prepare('SELECT id FROM users WHERE id = ? OR agency_id = ? OR parent_id = ?')
      .all(user.id, user.id, user.id);
    return rows.map((r) => r.id);
  }
  if (user.role === 'sales') {
    const rows = db
      .prepare('SELECT id FROM users WHERE id = ? OR parent_id = ?')
      .all(user.id, user.id);
    return rows.map((r) => r.id);
  }
  if (user.role === 'ctv') return [user.id];
  return [];
}
