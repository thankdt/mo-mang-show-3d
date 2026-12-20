import { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Mail,
  MessageSquare,
  RefreshCw,
  Save,
  Search,
  Send,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import type { AdminAuditLog, AdminUser, NotificationLogRecord } from '@/types/venue';

type SubTab = 'integrations' | 'audit';

const ENTITY_LABELS: Record<string, string> = {
  show: 'Suất diễn',
  price_phase: 'Đợt giá',
  seat_override: 'Ghế & Giá riêng',
  voucher: 'Mã giảm giá',
  commission_rule: 'Chính sách HH',
  payout: 'Quyết toán HH',
  order: 'Đơn hàng',
  customer: 'Khách hàng (CRM)',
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
      flash(res.message || 'Đã lưu cấu hình tích hợp.');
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">Cấu hình &amp; Nhật ký</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Thiết lập kết nối PayOS, Gmail SMTP, Zalo OA ZNS và tra cứu lịch sử thao tác quản trị.
          </p>
        </div>

        <div className="apple-segmented">
          <button
            type="button"
            onClick={() => setSubTab('integrations')}
            className={`apple-segment ${subTab === 'integrations' ? 'apple-segment-active' : ''}`}
          >
            <span className="sm:hidden">Thanh toán &amp; Gửi vé</span>
            <span className="hidden sm:inline">Cổng thanh toán &amp; Gửi vé</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`apple-segment ${subTab === 'audit' ? 'apple-segment-active' : ''}`}
            >
              <span className="sm:hidden">Nhật ký ({auditLogs.length})</span>
              <span className="hidden sm:inline">Nhật ký thao tác ({auditLogs.length})</span>
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {subTab === 'integrations' && (
        <div className="space-y-6">
          {isAdmin && (
            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* PayOS */}
              <div className="apple-card p-5 space-y-3 text-[13px]">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
                  <span className="font-bold text-[#0F172A] text-[15px]">PayOS VietQR</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                      statusBadges.payosLive
                        ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                        : 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                    }`}
                  >
                    {statusBadges.payosLive ? 'Live' : 'Sandbox'}
                  </span>
                </div>
                <input
                  value={form.PAYOS_CLIENT_ID}
                  onChange={(e) => setForm((f) => ({ ...f, PAYOS_CLIENT_ID: e.target.value }))}
                  placeholder="PAYOS_CLIENT_ID"
                  className="w-full px-3 py-2 font-mono"
                />
                <input
                  type="password"
                  value={form.PAYOS_API_KEY}
                  onChange={(e) => setForm((f) => ({ ...f, PAYOS_API_KEY: e.target.value }))}
                  placeholder="PAYOS_API_KEY"
                  className="w-full px-3 py-2 font-mono"
                />
                <input
                  type="password"
                  value={form.PAYOS_CHECKSUM_KEY}
                  onChange={(e) => setForm((f) => ({ ...f, PAYOS_CHECKSUM_KEY: e.target.value }))}
                  placeholder="PAYOS_CHECKSUM_KEY"
                  className="w-full px-3 py-2 font-mono"
                />
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-1">
                  <div className="text-[11.5px] font-semibold text-[#475569]">Webhook URL (my.payos.vn)</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#0F172A] truncate">{webhookUrl}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(webhookUrl);
                        flash('Đã sao chép PayOS Webhook URL.');
                      }}
                      className="w-8 h-8 rounded-lg text-[#334155] hover:text-[#0071E3] hover:bg-[#EFF6FF] inline-flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Sao chép Webhook URL"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={form.DEMO_BANK_ACCOUNT}
                    onChange={(e) => setForm((f) => ({ ...f, DEMO_BANK_ACCOUNT: e.target.value }))}
                    placeholder="STK Demo"
                    className="px-3 py-2"
                  />
                  <input
                    value={form.DEMO_BANK_NAME}
                    onChange={(e) => setForm((f) => ({ ...f, DEMO_BANK_NAME: e.target.value }))}
                    placeholder="Ngân hàng"
                    className="px-3 py-2"
                  />
                </div>
              </div>

              {/* Gmail */}
              <div className="apple-card p-5 space-y-3 text-[13px]">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
                  <span className="font-bold text-[#0F172A] text-[15px]">Gmail SMTP</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                      statusBadges.gmailLive
                        ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                        : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    {statusBadges.gmailLive ? 'Đã kết nối' : 'Demo Log'}
                  </span>
                </div>
                <input
                  value={form.GMAIL_USER}
                  onChange={(e) => setForm((f) => ({ ...f, GMAIL_USER: e.target.value }))}
                  placeholder="Địa chỉ Gmail"
                  className="w-full px-3 py-2"
                />
                <input
                  type="password"
                  value={form.GMAIL_APP_PASSWORD}
                  onChange={(e) => setForm((f) => ({ ...f, GMAIL_APP_PASSWORD: e.target.value }))}
                  placeholder="Google App Password (16 ký tự)"
                  className="w-full px-3 py-2 font-mono"
                />
                <input
                  value={form.GMAIL_FROM_NAME}
                  onChange={(e) => setForm((f) => ({ ...f, GMAIL_FROM_NAME: e.target.value }))}
                  placeholder="Tên người gửi"
                  className="w-full px-3 py-2"
                />
                <p className="text-[12.5px] text-[#475569] leading-relaxed">
                  Mỗi ghế sẽ tự động đính kèm 01 ảnh QR riêng biệt cùng thông tin suất diễn và hạng vé.
                </p>
              </div>

              {/* Zalo OA */}
              <div className="apple-card p-5 space-y-3 text-[13px] flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
                    <span className="font-bold text-[#0F172A] text-[15px]">Zalo OA ZNS</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                        statusBadges.zaloLive
                          ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                          : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {statusBadges.zaloLive ? 'Đã kết nối' : 'Demo Log'}
                    </span>
                  </div>
                  <input
                    type="password"
                    value={form.ZALO_OA_ACCESS_TOKEN}
                    onChange={(e) => setForm((f) => ({ ...f, ZALO_OA_ACCESS_TOKEN: e.target.value }))}
                    placeholder="ZALO_OA_ACCESS_TOKEN"
                    className="w-full px-3 py-2 font-mono"
                  />
                  <input
                    type="password"
                    value={form.ZALO_OA_REFRESH_TOKEN}
                    onChange={(e) => setForm((f) => ({ ...f, ZALO_OA_REFRESH_TOKEN: e.target.value }))}
                    placeholder="ZALO_OA_REFRESH_TOKEN"
                    className="w-full px-3 py-2 font-mono"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={form.ZALO_APP_ID}
                      onChange={(e) => setForm((f) => ({ ...f, ZALO_APP_ID: e.target.value }))}
                      placeholder="APP ID"
                      className="px-3 py-2 font-mono"
                    />
                    <input
                      type="password"
                      value={form.ZALO_APP_SECRET}
                      onChange={(e) => setForm((f) => ({ ...f, ZALO_APP_SECRET: e.target.value }))}
                      placeholder="APP SECRET"
                      className="px-3 py-2 font-mono"
                    />
                  </div>
                  <input
                    value={form.ZALO_ZNS_TEMPLATE_ID}
                    onChange={(e) => setForm((f) => ({ ...f, ZALO_ZNS_TEMPLATE_ID: e.target.value }))}
                    placeholder="ZNS TEMPLATE ID"
                    className="w-full px-3 py-2 font-mono"
                  />
                  <input
                    value={form.PUBLIC_BASE_URL}
                    onChange={(e) => setForm((f) => ({ ...f, PUBLIC_BASE_URL: e.target.value }))}
                    placeholder="Domain công khai VPS"
                    className="w-full px-3 py-2"
                  />
                </div>

                <button
                  type="submit"
                  className="apple-btn-primary w-full py-2.5 text-[13.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer mt-2"
                >
                  <Save className="w-4 h-4" /> Lưu cấu hình
                </button>
              </div>
            </form>
          )}

          <div className="apple-card overflow-hidden">
            <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between">
              <div className="text-[15.5px] font-bold text-[#0F172A]">
                Nhật ký gửi vé tự động ({logs.length})
              </div>
              <button
                type="button"
                onClick={() => void load()}
                className="apple-btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#334155]" /> Làm mới
              </button>
            </div>
            {/* Mobile Notification Log Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {logs.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                  Chưa có nhật ký gửi vé nào.
                </div>
              ) : (
                logs.map((l) => {
                  const orderCode = l.order_code || l.orderCode || '';
                  return (
                    <div key={l.id} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-[13.5px] text-[#0F172A]">{orderCode}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A]">
                            {l.channel === 'gmail' ? 'Gmail' : 'Zalo OA'}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            l.status === 'sent'
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                              : l.status === 'simulated'
                                ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                          }`}
                        >
                          {l.status === 'sent' ? 'Đã gửi' : l.status === 'simulated' ? 'Sandbox' : 'Lỗi'}
                        </span>
                      </div>
                      <div className="text-[12px] font-mono text-[#334155] truncate">{l.recipient}</div>
                      <div className="text-[11.5px] text-[#64748B] line-clamp-2">
                        {l.error_message || l.provider_response || l.payload_preview}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.resendTickets(orderCode, l.channel);
                          flash(`Đã gửi lại kênh ${l.channel} cho đơn ${orderCode}.`);
                          void load();
                        }}
                        className="apple-btn-secondary w-full py-2 text-[12px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 text-[#0071E3]" /> Gửi lại {l.channel === 'gmail' ? 'Gmail' : 'Zalo OA'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13.5px] text-left">
                <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                  <tr>
                    <th className="px-5 py-3">Mã đơn</th>
                    <th className="px-4 py-3">Kênh</th>
                    <th className="px-4 py-3">Người nhận</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Phản hồi</th>
                    <th className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-[#475569] font-medium">
                        Chưa có nhật ký gửi vé nào.
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => {
                      const orderCode = l.order_code || l.orderCode || '';
                      return (
                        <tr key={l.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-5 py-3 font-mono font-bold text-[#0F172A]">{orderCode}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] text-[12px] font-semibold">
                              {l.channel === 'gmail' ? (
                                <>
                                  <Mail className="w-3.5 h-3.5 text-[#0071E3]" /> Gmail
                                </>
                              ) : (
                                <>
                                  <MessageSquare className="w-3.5 h-3.5 text-[#0071E3]" /> Zalo OA
                                </>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono font-medium text-[#334155]">{l.recipient}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${
                                l.status === 'sent'
                                  ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                  : l.status === 'simulated'
                                    ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                    : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                              }`}
                            >
                              {l.status === 'sent' ? 'Đã gửi' : l.status === 'simulated' ? 'Sandbox' : 'Lỗi'}
                            </span>
                          </td>
                          <td
                            className="px-4 py-3 text-[12.5px] text-[#475569] max-w-[300px] truncate"
                            title={l.payload_preview || l.provider_response}
                          >
                            {l.error_message || l.provider_response || l.payload_preview}
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.resendTickets(orderCode, l.channel);
                                flash(`Đã gửi lại kênh ${l.channel} cho đơn ${orderCode}.`);
                                void load();
                              }}
                              className="apple-btn-secondary px-3 py-1 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" /> Gửi lại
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

      {subTab === 'audit' && isAdmin && (
        <div className="apple-card overflow-hidden">
          <div className="p-3.5 sm:px-5 sm:py-3.5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
              <input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Tìm thao tác, người thực hiện..."
                className="pl-9 pr-3 py-2 w-full"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={auditEntityFilter}
                onChange={(e) => setAuditEntityFilter(e.target.value)}
                className="flex-1 sm:flex-initial px-3 py-2"
              >
                <option value="ALL">Mọi phân hệ</option>
                {Object.entries(ENTITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void load()}
                className="apple-btn-secondary min-h-[40px] sm:min-h-0 px-3 py-1.5 text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#334155]" /> Làm mới
              </button>
            </div>
          </div>

          {/* Mobile Audit Timeline Cards (< md) */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredAudit.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                Chưa có nhật ký thao tác quản trị nào.
              </div>
            ) : (
              filteredAudit.map((log) => (
                <div key={log.id} className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#1E293B] text-[11px] font-bold">
                      {ENTITY_LABELS[log.entity_type] || log.entity_type}
                    </span>
                    <span className="text-[11.5px] font-medium text-[#64748B] tabular-nums">
                      {new Date(log.created_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12.5px] font-bold text-[#047857] truncate">{log.action}</span>
                    <span className="font-mono text-[11.5px] font-semibold text-[#0F172A] shrink-0">
                      {log.entity_id || '—'}
                    </span>
                  </div>
                  <div className="text-[12.5px] text-[#334155] leading-snug break-words">
                    {log.summary || log.details_json || '—'}
                  </div>
                  <div className="text-[11.5px] font-medium text-[#64748B]">
                    Thực hiện: <strong className="text-[#0F172A]">{log.actor_name}</strong> ({log.actor_role})
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[12.5px] text-left">
              <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                <tr>
                  <th className="px-3.5 py-3">Thời gian</th>
                  <th className="px-3 py-3">Người thực hiện</th>
                  <th className="px-3 py-3">Phân hệ</th>
                  <th className="px-3 py-3">Hành động</th>
                  <th className="px-3 py-3">Mã đối tượng</th>
                  <th className="px-3.5 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredAudit.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-[#475569] font-medium">
                      Chưa có nhật ký thao tác quản trị nào.
                    </td>
                  </tr>
                ) : (
                  filteredAudit.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-3.5 py-3 text-[#475569] font-medium whitespace-nowrap">
                        <div className="font-semibold text-[#0F172A]">
                          {new Date(log.created_at).toLocaleTimeString('vi-VN')}
                        </div>
                        <div className="text-[11px]">{new Date(log.created_at).toLocaleDateString('vi-VN')}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-bold text-[#0F172A] truncate max-w-[135px]">{log.actor_name}</div>
                        <div className="text-[11px] font-semibold text-[#475569] uppercase">{log.actor_role}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#1E293B] text-[11.5px] font-semibold">
                          {ENTITY_LABELS[log.entity_type] || log.entity_type}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-[#047857] font-bold whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] font-semibold text-[#0F172A] max-w-[125px] truncate" title={log.entity_id || ''}>
                        {log.entity_id || '—'}
                      </td>
                      <td
                        className="px-3.5 py-3 text-[12.5px] text-[#334155] max-w-[200px] truncate"
                        title={log.details_json || log.summary}
                      >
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
