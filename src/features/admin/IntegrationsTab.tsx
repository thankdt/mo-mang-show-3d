import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  History,
  Mail,
  MessageSquare,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import type { AdminAuditLog, AdminUser, NotificationLogRecord } from '@/types/venue';

type SubTab = 'integrations' | 'audit';

const ENTITY_LABELS: Record<string, string> = {
  show: 'Suất diễn',
  price_phase: 'Đợt giá',
  seat_override: 'Ghế / Giá riêng',
  voucher: 'Voucher KM',
  commission_rule: 'Chính sách HH',
  payout: 'Quyết toán HH',
  order: 'Đơn hàng',
  user: 'Tài khoản',
  settings: 'Cấu hình',
};

export function IntegrationsTab({ user, liveTick }: { user: AdminUser; liveTick: number }) {
  const isAdmin = user.role === 'admin';
  const [subTab, setSubTab] = useState<SubTab>('integrations');
  const [logs, setLogs] = useState<NotificationLogRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditEntityFilter, setAuditEntityFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [statusBadges, setStatusBadges] = useState({ payosLive: false, gmailLive: false, zaloLive: false });
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    PAYOS_CLIENT_ID: '',
    PAYOS_API_KEY: '',
    PAYOS_CHECKSUM_KEY: '',
    DEMO_BANK_BIN: '970422',
    DEMO_BANK_NAME: 'MB Bank',
    DEMO_BANK_ACCOUNT: '0929009999',
    DEMO_BANK_OWNER: 'MO MANG COFFEE AND SHOW',
    ALLOW_PAYMENT_SIMULATION: 'true',
    GMAIL_USER: '',
    GMAIL_APP_PASSWORD: '',
    GMAIL_FROM_NAME: 'Mơ Màng Show Tam Đảo',
    ZALO_OA_ACCESS_TOKEN: '',
    ZALO_OA_REFRESH_TOKEN: '',
    ZALO_APP_ID: '',
    ZALO_APP_SECRET: '',
    ZALO_ZNS_TEMPLATE_ID: '',
    ZALO_ZNS_MODE: 'development',
    PUBLIC_BASE_URL: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5173',
  });

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const load = useCallback(async () => {
    const nRes = await adminApi.getNotifications();
    if (nRes.ok) setLogs(nRes.logs);

    if (isAdmin) {
      const [sRes, aRes] = await Promise.all([
        adminApi.getSettings(),
        adminApi.getAuditLogs({ entityType: auditEntityFilter }),
      ]);
      if (aRes.ok) setAuditLogs(aRes.logs);
      if (sRes.ok && sRes.settings) {
        const s = sRes.settings;
        setStatusBadges({
          payosLive: s.payos.isLive,
          gmailLive: s.gmail.configured,
          zaloLive: s.zaloOA.configured,
        });
        setForm((prev) => ({
          ...prev,
          PAYOS_CLIENT_ID: s.payos.clientId || '',
          PAYOS_API_KEY: s.payos.hasApiKey ? '********' : '',
          PAYOS_CHECKSUM_KEY: s.payos.hasChecksumKey ? '********' : '',
          DEMO_BANK_BIN: s.payos.bankBin,
          DEMO_BANK_NAME: s.payos.bankName,
          DEMO_BANK_ACCOUNT: s.payos.bankAccount,
          DEMO_BANK_OWNER: s.payos.bankOwner,
          ALLOW_PAYMENT_SIMULATION: s.payos.allowSimulation ? 'true' : 'false',
          GMAIL_USER: s.gmail.gmailUser || '',
          GMAIL_APP_PASSWORD: s.gmail.hasAppPassword ? '********' : '',
          GMAIL_FROM_NAME: s.gmail.fromName || 'Mơ Màng Show Tam Đảo',
          ZALO_OA_ACCESS_TOKEN: s.zaloOA.hasAccessToken ? '********' : '',
          ZALO_OA_REFRESH_TOKEN: s.zaloOA.hasRefreshToken ? '********' : '',
          ZALO_APP_ID: s.zaloOA.appId || '',
          ZALO_APP_SECRET: s.zaloOA.hasAppSecret ? '********' : '',
          ZALO_ZNS_TEMPLATE_ID: s.zaloOA.templateId || '',
          ZALO_ZNS_MODE: s.zaloOA.mode || 'development',
          PUBLIC_BASE_URL: s.publicBaseUrl || prev.PUBLIC_BASE_URL,
        }));
      }
    }
  }, [isAdmin, auditEntityFilter]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApi.saveSettings(form);
    if (res.ok) {
      flash(res.message || 'Đã lưu cấu hình tích hợp!');
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const webhookUrl = `${form.PUBLIC_BASE_URL.replace(/\/$/, '')}/api/payments/payos/webhook`;

  const filteredAudit = auditLogs.filter((l) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.actor_name.toLowerCase().includes(q) ||
      (l.entity_id || '').toLowerCase().includes(q) ||
      (l.summary || '').toLowerCase().includes(q) ||
      (l.details_json || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Cấu hình Hệ thống &amp; Nhật ký Quản trị</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Thiết lập kết nối PayOS VietQR, Gmail SMTP, Zalo OA ZNS và theo dõi đầy đủ lịch sử thay đổi giá, voucher, chiết khấu &amp; đơn hàng.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('integrations')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'integrations'
                ? 'bg-[#E8B951] text-[#141008]'
                : 'bg-white/[0.05] text-white/75 hover:bg-white/10 border border-white/10'
            }`}
          >
            <Settings className="w-4 h-4" /> PayOS / Gmail / Zalo OA
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                subTab === 'audit'
                  ? 'bg-[#E8B951] text-[#141008]'
                  : 'bg-white/[0.05] text-white/75 hover:bg-white/10 border border-white/10'
              }`}
            >
              <History className="w-4 h-4" /> Nhật ký Quản trị ({auditLogs.length})
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* SUB-TAB 1: INTEGRATIONS & DELIVERY LOGS */}
      {subTab === 'integrations' && (
        <div className="space-y-5">
          {isAdmin && (
            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* 1. PayOS Card */}
              <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#E8B951]" /> Cổng PayOS (VietQR tự động)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      statusBadges.payosLive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {statusBadges.payosLive ? 'LIVE' : 'SANDBOX'}
                  </span>
                </div>
                <input
                  value={form.PAYOS_CLIENT_ID}
                  onChange={(e) => setForm((f) => ({ ...f, PAYOS_CLIENT_ID: e.target.value }))}
                  placeholder="PAYOS_CLIENT_ID"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                />
                <input
                  type="password"
                  value={form.PAYOS_API_KEY}
                  onChange={(e) => setForm((f) => ({ ...f, PAYOS_API_KEY: e.target.value }))}
                  placeholder="PAYOS_API_KEY"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                />
                <input
                  type="password"
                  value={form.PAYOS_CHECKSUM_KEY}
                  onChange={(e) => setForm((f) => ({ ...f, PAYOS_CHECKSUM_KEY: e.target.value }))}
                  placeholder="PAYOS_CHECKSUM_KEY"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                />
                <div className="p-2.5 rounded-xl bg-black/35 border border-white/10 space-y-1">
                  <div className="text-[10px] text-white/55">Webhook URL dán vào my.payos.vn:</div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10.5px] text-[#F9DE91] truncate">{webhookUrl}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(webhookUrl);
                        flash('Đã copy PayOS Webhook URL!');
                      }}
                      className="p-1 rounded bg-white/10 text-white shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={form.DEMO_BANK_ACCOUNT}
                    onChange={(e) => setForm((f) => ({ ...f, DEMO_BANK_ACCOUNT: e.target.value }))}
                    placeholder="STK VietQR Demo"
                    className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white"
                  />
                  <input
                    value={form.DEMO_BANK_NAME}
                    onChange={(e) => setForm((f) => ({ ...f, DEMO_BANK_NAME: e.target.value }))}
                    placeholder="Tên ngân hàng"
                    className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white"
                  />
                </div>
              </div>

              {/* 2. Gmail SMTP Card */}
              <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-sky-400" /> Gmail SMTP (Gửi vé QR tự động)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      statusBadges.gmailLive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {statusBadges.gmailLive ? 'ĐÃ KẾT NỐI' : 'DEMO LOG'}
                  </span>
                </div>
                <input
                  value={form.GMAIL_USER}
                  onChange={(e) => setForm((f) => ({ ...f, GMAIL_USER: e.target.value }))}
                  placeholder="Địa chỉ Gmail (VD: momangshow@gmail.com)"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <input
                  type="password"
                  value={form.GMAIL_APP_PASSWORD}
                  onChange={(e) => setForm((f) => ({ ...f, GMAIL_APP_PASSWORD: e.target.value }))}
                  placeholder="Google App Password (16 ký tự)"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                />
                <input
                  value={form.GMAIL_FROM_NAME}
                  onChange={(e) => setForm((f) => ({ ...f, GMAIL_FROM_NAME: e.target.value }))}
                  placeholder="Tên hiển thị người gửi"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <div className="text-[10.5px] text-white/55 leading-relaxed">
                  Mỗi vé trong đơn sẽ được đính kèm <b>01 ảnh QR riêng biệt (inline CID)</b> kèm suất diễn, khu vực, hạng vé và số ghế.
                </div>
              </div>

              {/* 3. Zalo OA ZNS Card */}
              <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-2.5 text-xs flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-blue-400" /> Zalo OA (ZNS Template API)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        statusBadges.zaloLive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {statusBadges.zaloLive ? 'ĐÃ KẾT NỐI' : 'DEMO LOG'}
                    </span>
                  </div>
                  <input
                    type="password"
                    value={form.ZALO_OA_ACCESS_TOKEN}
                    onChange={(e) => setForm((f) => ({ ...f, ZALO_OA_ACCESS_TOKEN: e.target.value }))}
                    placeholder="ZALO_OA_ACCESS_TOKEN (25h)"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                  />
                  <input
                    type="password"
                    value={form.ZALO_OA_REFRESH_TOKEN}
                    onChange={(e) => setForm((f) => ({ ...f, ZALO_OA_REFRESH_TOKEN: e.target.value }))}
                    placeholder="ZALO_OA_REFRESH_TOKEN (tự động gia hạn)"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={form.ZALO_APP_ID}
                      onChange={(e) => setForm((f) => ({ ...f, ZALO_APP_ID: e.target.value }))}
                      placeholder="ZALO_APP_ID"
                      className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono"
                    />
                    <input
                      type="password"
                      value={form.ZALO_APP_SECRET}
                      onChange={(e) => setForm((f) => ({ ...f, ZALO_APP_SECRET: e.target.value }))}
                      placeholder="ZALO_APP_SECRET"
                      className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono"
                    />
                  </div>
                  <input
                    value={form.ZALO_ZNS_TEMPLATE_ID}
                    onChange={(e) => setForm((f) => ({ ...f, ZALO_ZNS_TEMPLATE_ID: e.target.value }))}
                    placeholder="ZALO_ZNS_TEMPLATE_ID"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white font-mono"
                  />
                  <input
                    value={form.PUBLIC_BASE_URL}
                    onChange={(e) => setForm((f) => ({ ...f, PUBLIC_BASE_URL: e.target.value }))}
                    placeholder="Domain công khai VPS (VD: https://ve.momangshow.vn)"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="gold-cta w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer mt-2"
                >
                  <Save className="w-4 h-4" /> Lưu toàn bộ cấu hình PayOS / Gmail / Zalo OA
                </button>
              </div>
            </form>
          )}

          {/* Automated Delivery Logs */}
          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Nhật ký gửi vé tự động qua Gmail &amp; Zalo OA ({logs.length})
              </div>
              <button
                type="button"
                onClick={() => void load()}
                className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-[#F9DE91] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Làm mới
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                  <tr>
                    <th className="px-3.5 py-2.5">Mã đơn</th>
                    <th className="px-3.5 py-2.5">Kênh gửi</th>
                    <th className="px-3.5 py-2.5">Người nhận</th>
                    <th className="px-3.5 py-2.5">Trạng thái</th>
                    <th className="px-3.5 py-2.5">Chi tiết phản hồi / Nội dung</th>
                    <th className="px-3.5 py-2.5 text-right">Gửi lại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-white/45">
                        Chưa có nhật ký gửi vé — khi có đơn thanh toán thành công, hệ thống tự động gửi Gmail &amp; Zalo OA và lưu log tại đây.
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => {
                      const orderCode = l.order_code || l.orderCode || '';
                      return (
                        <tr key={l.id} className="hover:bg-white/[0.03]">
                          <td className="px-3.5 py-2 font-mono font-bold text-[#F9DE91]">{orderCode}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                l.channel === 'gmail' ? 'bg-sky-500/20 text-sky-300' : 'bg-blue-500/20 text-blue-200'
                              }`}
                            >
                              {l.channel === 'gmail' ? '📧 Gmail' : '💬 Zalo OA'}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-white/85">{l.recipient}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                l.status === 'sent'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : l.status === 'simulated'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              {l.status === 'sent' ? 'Đã gửi thật' : l.status === 'simulated' ? 'Sandbox OK' : 'Lỗi gửi'}
                            </span>
                          </td>
                          <td
                            className="px-3 py-2 text-[10.5px] text-white/60 max-w-[300px] truncate"
                            title={l.payload_preview || l.provider_response}
                          >
                            {l.error_message || l.provider_response || l.payload_preview}
                          </td>
                          <td className="px-3.5 py-2 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.resendTickets(orderCode, l.channel);
                                flash(`Đã gửi lại kênh ${l.channel} cho đơn ${orderCode}!`);
                                void load();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] text-[#F9DE91] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3 h-3" /> Gửi lại
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: IMMUTABLE ADMIN AUDIT LOGS */}
      {subTab === 'audit' && isAdmin && (
        <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Tìm thao tác, người thực hiện, mã đối tượng..."
                  className="pl-8 pr-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white w-72 focus:border-[#E8B951] outline-none"
                />
              </div>
              <select
                value={auditEntityFilter}
                onChange={(e) => setAuditEntityFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
              >
                <option value="ALL">Mọi phân hệ</option>
                {Object.entries(ENTITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 text-[#F9DE91] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Làm mới
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-3 py-2.5">Người thực hiện</th>
                  <th className="px-3 py-2.5">Phân hệ</th>
                  <th className="px-3 py-2.5">Hành động</th>
                  <th className="px-3 py-2.5">Đối tượng</th>
                  <th className="px-4 py-2.5">Chi tiết thay đổi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredAudit.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-white/45">
                      Chưa có nhật ký thao tác quản trị nào.
                    </td>
                  </tr>
                ) : (
                  filteredAudit.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5 text-white/60 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString('vi-VN')}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{log.actor_name}</div>
                        <div className="text-[10px] text-[#F9DE91] uppercase">{log.actor_role}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/80 text-[10px] font-semibold">
                          {ENTITY_LABELS[log.entity_type] || log.entity_type}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-emerald-300 font-bold">{log.action}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#F9DE91]">{log.entity_id || '—'}</td>
                      <td className="px-4 py-2.5 text-[10.5px] text-white/65 max-w-[360px] truncate" title={log.details_json || log.summary}>
                        {log.summary || log.details_json || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
